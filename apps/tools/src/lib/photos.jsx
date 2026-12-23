import { useEffect, useState } from 'react'
import { takenEpoch } from './photoMeta'
import { supabase } from './supabase'

// Photos de l'app (Timeline, Voyage).
// Une photo en base est une référence :
//  - « hd:<id utilisateur>/<uuid>.jpg » : fichier sur le serveur o2switch (server/api/photos.php), espace illimité → par défaut ;
//  - « sb:<id utilisateur>/<uuid>.jpg » : fichier dans le bucket Supabase PRIVÉ « photos » (ancien stockage, 1 Go) ;
//  - « data:image/... » : très anciennes photos en base64 dans les tables.
// Les trois s'affichent. Les nouvelles vont sur le serveur ; si le serveur ne répond pas (ex. en dev local, sans PHP),
// on retombe sur Supabase puis sur le base64 pour ne rien bloquer.
// Affichage : lien signé valable ~1 h, demandé par lots et gardé en mémoire.

export const PHOTO_BUCKET = 'photos'
const SB = 'sb:'
const HD = 'hd:'
// API PHP à la racine du site (même domaine en prod : /api/photos.php). En dev : VITE_PHOTO_API pour viser la prod.
const API = import.meta.env.VITE_PHOTO_API || '/api/photos.php'
export const isServerPhoto = (ref) => typeof ref === 'string' && ref.startsWith(HD)
export const isSupabasePhoto = (ref) => typeof ref === 'string' && ref.startsWith(SB)
export const isStoredPhoto = (ref) => isServerPhoto(ref) || isSupabasePhoto(ref)
export const isInlinePhoto = (ref) => typeof ref === 'string' && ref.startsWith('data:')
const pathOf = (ref) => ref.slice(3)

// Réduit une image (côté le plus long `max` px, JPEG) → data URL
export function resizePhoto(file, max = 1000, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    const url = URL.createObjectURL(file)
    img.onload = () => {
      const ratio = Math.min(1, max / Math.max(img.width, img.height))
      const c = document.createElement('canvas')
      c.width = Math.round(img.width * ratio); c.height = Math.round(img.height * ratio)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      URL.revokeObjectURL(url)
      resolve(c.toDataURL('image/jpeg', quality))
    }
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('image')) }
    img.src = url
  })
}

const dataUrlToBlob = async (dataUrl) => (await fetch(dataUrl)).blob()

async function token() {
  const { data: { session } } = await supabase.auth.getSession()
  if (!session?.access_token) throw new Error('not signed in')
  return session
}

// Appel à l'API photos du serveur (JSON en réponse)
async function api(action, { method = 'GET', body, type, query = '' } = {}) {
  const { access_token } = await token()
  const res = await fetch(`${API}?a=${action}${query}`, {
    method,
    headers: { Authorization: `Bearer ${access_token}`, ...(type ? { 'Content-Type': type } : {}) },
    body,
  })
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error(`serveur photos (${res.status})`)
  return res.json()
}
const apiJson = (action, data) => api(action, { method: 'POST', body: JSON.stringify(data), type: 'application/json' })

// Envoie une image (Blob) sur le serveur → « hd:… »
// mtime (secondes, optionnel) = date de prise de vue : le fichier la garde dans Nextcloud
export async function uploadToServer(blob, mtime) {
  const { ref } = await api('upload', { method: 'POST', body: blob, type: blob.type || 'image/jpeg', query: mtime ? `&mtime=${mtime}` : '' })
  if (!isServerPhoto(ref)) throw new Error('serveur photos')
  return ref
}

// Ancien stockage Supabase → « sb:… »
async function uploadToSupabase(dataUrl) {
  const { user } = await token()
  const path = `${user.id}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, await dataUrlToBlob(dataUrl), { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
  return SB + path
}

// Envoie une photo (data URL) : serveur d'abord, Supabase si le serveur ne répond pas
export async function uploadPhoto(dataUrl) {
  try { return await uploadToServer(await dataUrlToBlob(dataUrl)) } catch { return uploadToSupabase(dataUrl) }
}

// Photo choisie par l'utilisateur : sur le serveur (place illimitée), fichier ORIGINAL gardé tel quel
// (demande utilisateur 2026-12-20). L'affichage passe par un aperçu 2048 px (&d=1 côté serveur).
// Format que le serveur n'accepte pas (HEIC…) ou plus de 20 Mo : version 2048 px.
// Si le serveur ne répond pas : version réduite (1000 px) dans Supabase, sinon en base64, pour ne rien bloquer.
const ORIGINAL_TYPES = ['image/jpeg', 'image/png', 'image/webp']
export async function storePhoto(file) {
  const mtime = await takenEpoch(file)
  if (ORIGINAL_TYPES.includes(file.type) && file.size <= 20 * 1024 * 1024) {
    try { return await uploadToServer(file, mtime) } catch { /* repli */ }
  }
  try { return await uploadToServer(await dataUrlToBlob(await resizePhoto(file, 2048, 0.85)), mtime) } catch { /* repli */ }
  const small = await resizePhoto(file)
  try { return await uploadToSupabase(small) } catch { return small }
}

// Partage d'office mes photos du serveur avec quelqu'un (Play Together) → références faites.
// Celles qui ne sont pas encore dans Nextcloud sont ignorées ; relancer plus tard ne remet pas un partage retiré.
export async function autoSharePhotos(refs, personId) {
  const done = []
  for (let i = 0; i < refs.length; i += 20) {
    const r = await apiJson('share', { paths: refs.slice(i, i + 20).map(pathOf), with: personId })
    done.push(...r.done.map(p => HD + p))
  }
  return done
}

export async function deletePhotos(refs) {
  const hd = refs.filter(isServerPhoto).map(pathOf)
  const sb = refs.filter(isSupabasePhoto).map(pathOf)
  for (const r of hd) cache.delete(HD + r)
  for (const r of sb) cache.delete(SB + r)
  if (hd.length) await apiJson('delete', { paths: hd })
  if (sb.length) await supabase.storage.from(PHOTO_BUCKET).remove(sb)
}

// ─── Liens signés (cache + lots) ───────────────────────────────────────────

const TTL = 3600
const cache = new Map() // ref → { url, exp } | { promise }
let queue = new Map()   // ref → [resolve]
let timer = null

// ref → url (ou absente si refusée), pour un lot de références d'un même stockage
async function signServer(refs) {
  const { urls, exp } = await apiJson('sign', { paths: refs.map(pathOf) })
  const base = new URL(API, location.href)
  return { exp: exp * 1000, urls: Object.fromEntries(refs.filter(r => urls?.[pathOf(r)]).map(r => [r, new URL(urls[pathOf(r)], base).href])) }
}
async function signSupabase(refs) {
  const { data } = await supabase.storage.from(PHOTO_BUCKET).createSignedUrls(refs.map(pathOf), TTL)
  const byPath = Object.fromEntries((data ?? []).map(d => [d.path, d.signedUrl]))
  return { exp: Date.now() + TTL * 1000, urls: Object.fromEntries(refs.filter(r => byPath[pathOf(r)]).map(r => [r, byPath[pathOf(r)]])) }
}

function flush() {
  const batch = queue; queue = new Map(); timer = null
  const refs = [...batch.keys()]
  for (const [group, sign] of [[refs.filter(isServerPhoto), signServer], [refs.filter(isSupabasePhoto), signSupabase]]) {
    if (!group.length) continue
    sign(group).then(({ urls, exp }) => {
      for (const r of group) {
        const url = urls[r] ?? null
        if (url) cache.set(r, { url, exp: exp - 300 * 1000 }); else cache.delete(r)
        batch.get(r).forEach(res => res(url))
      }
    }).catch(() => { for (const r of group) { cache.delete(r); batch.get(r).forEach(res => res(null)) } })
  }
}

export function photoUrlNow(ref) {
  if (!ref) return null
  if (!isStoredPhoto(ref)) return ref
  const hit = cache.get(ref)
  return hit?.url && hit.exp > Date.now() ? hit.url : null
}

export function getPhotoUrl(ref) {
  const now = photoUrlNow(ref)
  if (now || !isStoredPhoto(ref)) return Promise.resolve(now)
  const pending = cache.get(ref)
  if (pending?.promise) return pending.promise
  const promise = new Promise(res => {
    if (!queue.has(ref)) queue.set(ref, [])
    queue.get(ref).push(res)
    timer ??= setTimeout(flush, 30)
  })
  cache.set(ref, { promise })
  return promise
}

// URL affichable d'une photo (data:, http, sb: ou hd:)
export function usePhotoUrl(ref) {
  const [url, setUrl] = useState(() => photoUrlNow(ref))
  useEffect(() => {
    let on = true
    const now = photoUrlNow(ref)
    setUrl(now)
    if (!now && isStoredPhoto(ref)) getPhotoUrl(ref).then(u => on && setUrl(u))
    return () => { on = false }
  }, [ref])
  return url
}

// <img> qui comprend les références « hd:… » et « sb:… » (fond neutre le temps du chargement)
// `thumb` : miniature 512 px (photos du serveur), pour les grilles
export function Img({ src, alt = '', className = '', style, thumb = false, ...rest }) {
  const full = usePhotoUrl(src)
  const url = thumb && isServerPhoto(src) ? full?.replace(/&d=1(?=&|$)/, '&d=1&w=512') : full
  if (!url) return <span aria-hidden="true" className={`block bg-soft ${className}`} style={style} />
  return <img src={url} alt={alt} className={className} style={style} {...rest} />
}

// ─── Déplacement des anciennes photos (base64 et Supabase → serveur) ───────

// Une photo à déplacer ? (base64, ou fichier Supabase qui m'appartient)
const toMove = (userId) => (v) => isInlinePhoto(v) || (isSupabasePhoto(v) && pathOf(v).startsWith(`${userId}/`))

async function moveOne(ref) {
  if (isInlinePhoto(ref)) return uploadPhoto(ref)
  const { data, error } = await supabase.storage.from(PHOTO_BUCKET).download(pathOf(ref))
  if (error) throw error
  return uploadToServer(data)
}

// Mes photos encore en base64 ou dans Supabase : moments de la Timeline, couvertures de voyage, photos des éléments de voyage.
// Elles vont sur le serveur ; les fichiers Supabase déplacés sont ensuite supprimés de Supabase.
// onProgress(fait, total). Renvoie le nombre de photos déplacées. Relançable : reprend où il s'est arrêté.
export async function migratePhotos(userId, onProgress = () => {}) {
  const jobs = []
  const tl = await supabase.from('timeline_moments').select('id').eq('user_id', userId).or('photo.like."data:*",photo.like."sb:*"')
  for (const r of tl.data ?? []) jobs.push({ table: 'timeline_moments', id: r.id, field: 'photo' })
  const tr = await supabase.from('trips').select('id').eq('user_id', userId).or('cover.like."data:*",cover.like."sb:*"')
  for (const r of tr.data ?? []) jobs.push({ table: 'trips', id: r.id, field: 'cover' })
  const its = await supabase.from('trip_items').select('id').eq('user_id', userId)
  for (const r of its.data ?? []) jobs.push({ table: 'trip_items', id: r.id, field: 'photos', array: true })
  const duo = await supabase.from('duo_games').select('id').eq('photo_by', userId).or('photo.like."data:*",photo.like."sb:*"')
  for (const r of duo.data ?? []) jobs.push({ table: 'duo_games', id: r.id, field: 'photo' })
  const more = await supabase.from('duo_photos').select('id').eq('photo_by', userId).or('photo.like."data:*",photo.like."sb:*"')
  for (const r of more.data ?? []) jobs.push({ table: 'duo_photos', id: r.id, field: 'photo' })
  const must = toMove(userId)
  let done = 0, moved = 0
  onProgress(0, jobs.length)
  for (const j of jobs) {
    const { data: row } = await supabase.from(j.table).select(j.field).eq('id', j.id).maybeSingle()
    const val = row?.[j.field]
    const olds = j.array ? (val ?? []).filter(must) : must(val) ? [val] : []
    if (olds.length) {
      const map = new Map()
      try {
        for (const o of olds) map.set(o, await moveOne(o))
      } catch (e) { await deletePhotos([...map.values()]).catch(() => {}); throw e }
      const next = j.array ? val.map(p => map.get(p) ?? p) : map.get(val)
      const { error } = await supabase.from(j.table).update({ [j.field]: next }).eq('id', j.id)
      if (error) { await deletePhotos([...map.values()]).catch(() => {}); throw error }
      await deletePhotos(olds.filter(isSupabasePhoto)).catch(() => {})
      moved += olds.length
    }
    onProgress(++done, jobs.length)
  }
  return moved
}

// Mes photos « hd: » : { files: [{ name, size, created_at, where }], bytes, local_count, nextcloud } (null si le serveur ne répond pas)
// where = 'nextcloud' (Nextcloud relié dans l'onglet Photos) ou 'server' (disque du serveur)
export async function serverPhotoUsage() {
  try { return await api('list') } catch { return null }
}

// Déplace mes photos du disque du serveur vers Nextcloud, par lots. onProgress(déplacées). Renvoie le total déplacé.
export async function moveServerPhotosToNextcloud(onProgress = () => {}) {
  let total = 0
  for (let i = 0; i < 200; i++) {
    const { moved, left } = await apiJson('to_nextcloud', {})
    total += moved; onProgress(total)
    if (!left || !moved) break
  }
  return total
}

// Photos de mes dossiers (serveur et Supabase) qui ne servent plus nulle part (retirées, remplacées, élément supprimé…),
// ajoutées il y a plus d'1 jour
export async function findUnusedPhotos(userId) {
  const files = [] // { ref, size, created_at }
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).list(userId, { limit: 1000, offset })
    if (error) break
    files.push(...(data ?? []).filter(f => f.name && f.id).map(f => ({ ref: `${SB}${userId}/${f.name}`, size: f.metadata?.size ?? 0, created_at: f.created_at })))
    if (!data || data.length < 1000) break
  }
  const server = await serverPhotoUsage()
  files.push(...(server?.files ?? []).map(f => ({ ref: `${HD}${userId}/${f.name}`, size: f.size, created_at: f.created_at })))
  const used = new Set()
  const add = (v) => { if (isStoredPhoto(v)) used.add(v) }
  const tl = await supabase.from('timeline_moments').select('photo').eq('user_id', userId).or('photo.like."sb:*",photo.like."hd:*"')
  if (tl.error) throw tl.error
  ;(tl.data ?? []).forEach(r => add(r.photo))
  const tr = await supabase.from('trips').select('cover').or('cover.like."sb:*",cover.like."hd:*"')
  if (tr.error) throw tr.error
  ;(tr.data ?? []).forEach(r => add(r.cover))
  const its = await supabase.from('trip_items').select('photos')
  if (its.error) throw its.error
  ;(its.data ?? []).forEach(r => (r.photos ?? []).forEach(add))
  for (const table of ['duo_games', 'duo_photos']) {
    const duo = await supabase.from(table).select('photo').not('photo', 'is', null)
    if (duo.error && !['42P01', 'PGRST205'].includes(duo.error.code)) throw duo.error // table pas encore créée : rien à protéger
    ;(duo.data ?? []).forEach(r => add(r.photo))
  }
  const dayAgo = Date.now() - 86400000
  return files
    .filter(f => !used.has(f.ref) && new Date(f.created_at ?? 0).getTime() < dayAgo)
    .map(f => ({ ref: f.ref, size: f.size ?? 0 }))
}
