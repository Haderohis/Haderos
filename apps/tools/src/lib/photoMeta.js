// Lieu et date de prise de vue d'une photo, d'après ses métadonnées (EXIF : GPS + DateTimeOriginal).
// Lu sur le fichier d'origine, AVANT la réduction (le canvas retire les métadonnées).
// Attention : sur Android, le navigateur retire souvent la position GPS des photos choisies dans la galerie.

const pad = (n) => String(n).padStart(2, '0')

// → { lat, lng, day: 'YYYY-MM-DD', time: 'HH:MM' } (chaque champ peut manquer) ou null
export async function readPhotoMeta(file) {
  try {
    const exifr = (await import('exifr/dist/lite.esm.mjs')).default
    const d = await exifr.parse(file, { ifd0: true, exif: true, gps: true, ifd1: false, interop: false, xmp: false, icc: false, iptc: false, jfif: false })
    if (!d) return null
    const out = {}
    if (Number.isFinite(d.latitude) && Number.isFinite(d.longitude) && !(d.latitude === 0 && d.longitude === 0)) {
      out.lat = d.latitude; out.lng = d.longitude
    }
    // exifr donne une Date construite avec l'heure locale de l'appareil photo : on la relit telle quelle
    const t = d.DateTimeOriginal ?? d.CreateDate
    if (t instanceof Date && !isNaN(t)) {
      out.day = `${t.getFullYear()}-${pad(t.getMonth() + 1)}-${pad(t.getDate())}`
      out.time = `${pad(t.getHours())}:${pad(t.getMinutes())}`
    }
    return Object.keys(out).length ? out : null
  } catch {
    return null
  }
}

// Date de prise de vue en secondes (EXIF DateTimeOriginal, sinon date du fichier) : envoyée au serveur pour que
// le fichier garde cette date dans Nextcloud (tri et filtres par date dans l'onglet Photos). null si inconnue.
export async function takenEpoch(file) {
  let ms = null
  try {
    const exifr = (await import('exifr/dist/lite.esm.mjs')).default
    const d = await exifr.parse(file, { ifd0: true, exif: true, gps: false, ifd1: false, interop: false, xmp: false, icc: false, iptc: false, jfif: false })
    const t = d?.DateTimeOriginal ?? d?.CreateDate
    if (t instanceof Date && !isNaN(t)) ms = t.getTime()
  } catch { /* pas d'EXIF */ }
  if (ms == null && file.lastModified > 0) ms = file.lastModified
  return ms != null && ms > 946684800000 && ms < Date.now() + 864e5 ? Math.round(ms / 1000) : null
}

// Coordonnées → nom du lieu en français (« Temple Sensō-ji, Tokyo »), via OpenStreetMap (Nominatim).
const geoCache = new Map()
export async function placeName(lat, lng) {
  const key = `${lat.toFixed(4)},${lng.toFixed(4)}`
  if (geoCache.has(key)) return geoCache.get(key)
  try {
    const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&zoom=18&addressdetails=1&accept-language=fr&lat=${lat}&lon=${lng}`)
    if (!res.ok) return null
    const j = await res.json()
    const a = j.address ?? {}
    const city = a.city ?? a.town ?? a.village ?? a.municipality ?? a.county ?? a.state ?? ''
    const name = j.name && j.name !== city ? j.name : ''
    const street = !name && a.road ? a.road : ''
    const label = [name || street, city].filter(Boolean).join(', ') || a.country || null
    geoCache.set(key, label)
    return label
  } catch {
    return null
  }
}

// Premier fichier qui a des infos (position et/ou date), avec le nom du lieu si possible
export async function metaFromFiles(files) {
  for (const f of files) {
    const m = await readPhotoMeta(f)
    if (!m) continue
    if (m.lat != null) m.place = await placeName(m.lat, m.lng)
    return m
  }
  return null
}
