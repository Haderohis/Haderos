import { supabase } from './supabase'
import { toDateStr } from './date'

// Billets PDF des vols.
// - Lecture du PDF (texte + affichage) SUR LE TÉLÉPHONE avec pdf.js : le fichier n'est envoyé à aucun service tiers.
// - Stockage : bucket Supabase PRIVÉ « trip-docs » (supabase/travel_docs.sql), chemin <id du voyage>/<uuid>.pdf,
//   lecture réservée aux personnes du voyage (RLS), téléchargement par lien signé valable 60 s.
// - Hors connexion : les billets des vols d'hier à après-demain sont gardés dans le cache du navigateur
//   (Cache Storage, sur l'appareil seulement) et effacés 2 jours après le vol.

export const BUCKET = 'trip-docs'
const CACHE = 'trip-docs-v1'
const cacheKey = (flightDate, path) => `https://trip-docs.local/${flightDate}/${path}`

let pdfjsPromise = null
export function loadPdfjs() {
  pdfjsPromise ??= Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')]).then(([lib, worker]) => {
    lib.GlobalWorkerOptions.workerSrc = worker.default
    return lib
  })
  return pdfjsPromise
}

export async function openPdf(data) {
  const pdfjs = await loadPdfjs()
  const bytes = data instanceof Blob ? new Uint8Array(await data.arrayBuffer()) : data
  return pdfjs.getDocument({ data: bytes, isEvalSupported: false }).promise
}

export function closePdf(pdf) {
  try { (pdf?.destroy ?? (() => pdf?.loadingTask?.destroy()))?.call(pdf) } catch { /* déjà fermé */ }
}

// Texte du PDF ligne par ligne (morceaux regroupés par hauteur, triés de gauche à droite)
export async function pdfLines(file) {
  const pdf = await openPdf(file)
  const lines = []
  for (let p = 1; p <= Math.min(pdf.numPages, 8); p++) {
    const page = await pdf.getPage(p)
    const { items } = await page.getTextContent()
    const rows = []
    for (const it of items) {
      if (!it.str?.trim()) continue
      const y = it.transform[5], x = it.transform[4]
      let row = rows.find(r => Math.abs(r.y - y) < 3)
      if (!row) { row = { y, parts: [] }; rows.push(row) }
      row.parts.push({ x, s: it.str })
    }
    rows.sort((a, b) => b.y - a.y)
    for (const r of rows) lines.push(r.parts.sort((a, b) => a.x - b.x).map(t => t.s).join('  '))
  }
  closePdf(pdf)
  return lines
}

export async function uploadDoc(tripId, file) {
  const path = `${tripId}/${crypto.randomUUID()}.pdf`
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: 'application/pdf', upsert: false })
  if (error) throw error
  return path
}

export async function deleteDocs(paths) {
  if (!paths.length) return
  await supabase.storage.from(BUCKET).remove(paths)
  try { const c = await caches.open(CACHE); for (const k of await c.keys()) if (paths.some(p => k.url.endsWith('/' + p))) await c.delete(k) } catch { /* pas de cache */ }
}

async function fromCache(path) {
  try {
    const c = await caches.open(CACHE)
    for (const k of await c.keys()) if (k.url.endsWith('/' + path)) return await (await c.match(k)).blob()
  } catch { /* pas de cache */ }
  return null
}

async function download(path) {
  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(path, 60)
  if (error) throw error
  const res = await fetch(data.signedUrl)
  if (!res.ok) throw new Error('download')
  return res.blob()
}

// Billet à afficher : réseau d'abord, sinon la copie gardée sur l'appareil
export async function getDoc(path, flightDate) {
  try {
    const blob = await download(path)
    if (flightDate && nearFlight(flightDate)) await keep(path, flightDate, blob)
    return blob
  } catch (e) {
    const cached = await fromCache(path)
    if (cached) return cached
    throw e
  }
}

const nearFlight = (d) => {
  const t = new Date(toDateStr(new Date()) + 'T12:00:00')
  const diff = (new Date(d + 'T12:00:00') - t) / 86400000
  return diff >= -1 && diff <= 2
}

async function keep(path, flightDate, blob) {
  try { const c = await caches.open(CACHE); await c.put(cacheKey(flightDate, path), new Response(blob, { headers: { 'Content-Type': 'application/pdf' } })) } catch { /* pas de cache */ }
}

// À l'ouverture d'un voyage : garde les billets des vols proches pour le jour J (même sans réseau),
// et efface ceux dont le vol date de plus de 2 jours.
export async function syncOfflineDocs(trip) {
  if (typeof caches === 'undefined') return
  try {
    const c = await caches.open(CACHE)
    const limit = new Date(); limit.setDate(limit.getDate() - 2)
    for (const k of await c.keys()) {
      const d = k.url.split('/')[3]
      if (d < toDateStr(limit)) await c.delete(k)
    }
    for (const j of trip.flights ?? []) {
      const d = j.segments?.[0]?.date
      if (!d || !nearFlight(d)) continue
      for (const doc of j.docs ?? []) {
        if (await c.match(cacheKey(d, doc.path))) continue
        try { await keep(doc.path, d, await download(doc.path)) } catch { /* hors ligne : on réessaiera */ }
      }
    }
  } catch { /* pas de cache */ }
}
