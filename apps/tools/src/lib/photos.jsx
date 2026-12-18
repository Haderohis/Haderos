import { useEffect, useState } from 'react'
import { supabase } from './supabase'

// Photos de l'app (Timeline, Voyage) : fichiers JPEG dans le bucket Supabase PRIVÉ « photos »
// (supabase/photos_storage.sql), plus du base64 dans les tables (qui remplissait la base).
// Une photo en base = « sb:<id utilisateur>/<uuid>.jpg » ; les anciennes « data:image/... » s'affichent toujours.
// Affichage : lien signé valable 1 h, demandé par lots et gardé en mémoire.

export const PHOTO_BUCKET = 'photos'
const PREFIX = 'sb:'
export const isStoredPhoto = (ref) => typeof ref === 'string' && ref.startsWith(PREFIX)
export const isInlinePhoto = (ref) => typeof ref === 'string' && ref.startsWith('data:')
const pathOf = (ref) => ref.slice(PREFIX.length)

// Réduit une image (côté le plus long 1000 px, JPEG) → data URL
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

// Envoie une photo (data URL) dans le stockage → « sb:… »
export async function uploadPhoto(dataUrl) {
  const { data: { session } } = await supabase.auth.getSession()
  const uid = session?.user?.id
  if (!uid) throw new Error('not signed in')
  const path = `${uid}/${crypto.randomUUID()}.jpg`
  const { error } = await supabase.storage.from(PHOTO_BUCKET).upload(path, await dataUrlToBlob(dataUrl), { contentType: 'image/jpeg', upsert: false })
  if (error) throw error
  return PREFIX + path
}

// Photo choisie par l'utilisateur : réduite puis envoyée dans le stockage.
// Si le stockage n'est pas encore prêt (SQL pas lancé), on garde l'ancien format pour ne rien bloquer.
export async function storePhoto(file) {
  const dataUrl = await resizePhoto(file)
  try { return await uploadPhoto(dataUrl) } catch { return dataUrl }
}

export async function deletePhotos(refs) {
  const paths = refs.filter(isStoredPhoto).map(pathOf)
  if (paths.length) await supabase.storage.from(PHOTO_BUCKET).remove(paths)
}

// ─── Liens signés (cache + lots) ───────────────────────────────────────────

const TTL = 3600
const cache = new Map() // path → { url, exp } | { promise }
let queue = new Map()   // path → [resolve]
let timer = null

function flush() {
  const batch = queue; queue = new Map(); timer = null
  const paths = [...batch.keys()]
  supabase.storage.from(PHOTO_BUCKET).createSignedUrls(paths, TTL).then(({ data }) => {
    const byPath = Object.fromEntries((data ?? []).map(d => [d.path, d.signedUrl]))
    for (const p of paths) {
      const url = byPath[p] ?? null
      if (url) cache.set(p, { url, exp: Date.now() + (TTL - 300) * 1000 }); else cache.delete(p)
      batch.get(p).forEach(r => r(url))
    }
  }).catch(() => { for (const p of paths) { cache.delete(p); batch.get(p).forEach(r => r(null)) } })
}

export function photoUrlNow(ref) {
  if (!ref) return null
  if (!isStoredPhoto(ref)) return ref
  const hit = cache.get(pathOf(ref))
  return hit?.url && hit.exp > Date.now() ? hit.url : null
}

export function getPhotoUrl(ref) {
  const now = photoUrlNow(ref)
  if (now || !isStoredPhoto(ref)) return Promise.resolve(now)
  const p = pathOf(ref)
  const pending = cache.get(p)
  if (pending?.promise) return pending.promise
  const promise = new Promise(res => {
    if (!queue.has(p)) queue.set(p, [])
    queue.get(p).push(res)
    timer ??= setTimeout(flush, 30)
  })
  cache.set(p, { promise })
  return promise
}

// URL affichable d'une photo (data:, http ou sb:)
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

// <img> qui comprend les références « sb:… » (fond neutre le temps du chargement)
export function Img({ src, alt = '', className = '', style, ...rest }) {
  const url = usePhotoUrl(src)
  if (!url) return <span aria-hidden="true" className={`block bg-soft ${className}`} style={style} />
  return <img src={url} alt={alt} className={className} style={style} {...rest} />
}

// ─── Déplacement des anciennes photos (base64 → stockage) ──────────────────

// Mes photos encore en base64 : moments de la Timeline, couvertures de voyage, photos des éléments de voyage.
// onProgress(fait, total). Renvoie le nombre de photos déplacées.
export async function migrateInlinePhotos(userId, onProgress = () => {}) {
  const jobs = []
  const tl = await supabase.from('timeline_moments').select('id').eq('user_id', userId).like('photo', 'data:%')
  for (const r of tl.data ?? []) jobs.push({ table: 'timeline_moments', id: r.id, field: 'photo' })
  const tr = await supabase.from('trips').select('id').eq('user_id', userId).like('cover', 'data:%')
  for (const r of tr.data ?? []) jobs.push({ table: 'trips', id: r.id, field: 'cover' })
  const its = await supabase.from('trip_items').select('id').eq('user_id', userId)
  for (const r of its.data ?? []) jobs.push({ table: 'trip_items', id: r.id, field: 'photos', array: true })
  let done = 0, moved = 0
  onProgress(0, jobs.length)
  for (const j of jobs) {
    const { data: row } = await supabase.from(j.table).select(j.field).eq('id', j.id).maybeSingle()
    const val = row?.[j.field]
    if (j.array) {
      if ((val ?? []).some(isInlinePhoto)) {
        const next = []
        for (const p of val) { if (isInlinePhoto(p)) { next.push(await uploadPhoto(p)); moved++ } else next.push(p) }
        const { error } = await supabase.from(j.table).update({ [j.field]: next }).eq('id', j.id)
        if (error) throw error
      }
    } else if (isInlinePhoto(val)) {
      const ref = await uploadPhoto(val)
      const { error } = await supabase.from(j.table).update({ [j.field]: ref }).eq('id', j.id)
      if (error) { await deletePhotos([ref]); throw error }
      moved++
    }
    onProgress(++done, jobs.length)
  }
  return moved
}

// Photos de mon dossier qui ne servent plus nulle part (retirées, remplacées, élément supprimé…), ajoutées il y a plus d'1 jour
export async function findUnusedPhotos(userId) {
  const files = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.storage.from(PHOTO_BUCKET).list(userId, { limit: 1000, offset })
    if (error) throw error
    files.push(...(data ?? []))
    if (!data || data.length < 1000) break
  }
  const used = new Set()
  const add = (v) => { if (isStoredPhoto(v)) used.add(pathOf(v)) }
  const tl = await supabase.from('timeline_moments').select('photo').eq('user_id', userId).like('photo', 'sb:%')
  ;(tl.data ?? []).forEach(r => add(r.photo))
  const tr = await supabase.from('trips').select('cover').like('cover', 'sb:%')
  ;(tr.data ?? []).forEach(r => add(r.cover))
  const its = await supabase.from('trip_items').select('photos')
  ;(its.data ?? []).forEach(r => (r.photos ?? []).forEach(add))
  const dayAgo = Date.now() - 86400000
  return files
    .filter(f => f.name && !used.has(`${userId}/${f.name}`) && new Date(f.created_at ?? 0).getTime() < dayAgo)
    .map(f => ({ ref: `${PREFIX}${userId}/${f.name}`, size: f.metadata?.size ?? 0 }))
}
