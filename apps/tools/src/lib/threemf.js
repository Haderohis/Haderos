// Lecture d'un fichier .3mf de Bambu Studio (une archive ZIP), sur l'appareil : rien n'est envoyé.
// Seuls le résumé de découpe et l'image du plateau sont lus, jamais le G-code (souvent des dizaines de Mo).

const EOCD = 0x06054b50, ENTRY = 0x02014b50

// Table des fichiers de l'archive → Map(nom → { method, size, offset })
async function zipEntries(file) {
  const tailStart = Math.max(0, file.size - 65557)
  const tail = new DataView(await file.slice(tailStart).arrayBuffer())
  let p = tail.byteLength - 22
  while (p >= 0 && tail.getUint32(p, true) !== EOCD) p--
  if (p < 0) throw new Error('not_3mf')
  const size = tail.getUint32(p + 12, true), start = tail.getUint32(p + 16, true)
  const buf = await file.slice(start, start + size).arrayBuffer()
  const dir = new DataView(buf)
  const entries = new Map()
  for (let i = 0; i + 46 <= dir.byteLength && dir.getUint32(i, true) === ENTRY;) {
    const nameLen = dir.getUint16(i + 28, true)
    const name = new TextDecoder().decode(new Uint8Array(buf, i + 46, nameLen))
    entries.set(name, { method: dir.getUint16(i + 10, true), size: dir.getUint32(i + 20, true), offset: dir.getUint32(i + 42, true) })
    i += 46 + nameLen + dir.getUint16(i + 30, true) + dir.getUint16(i + 32, true)
  }
  return entries
}

async function readEntry(file, entry) {
  const head = new DataView(await file.slice(entry.offset, entry.offset + 30).arrayBuffer())
  const start = entry.offset + 30 + head.getUint16(26, true) + head.getUint16(28, true)
  const raw = file.slice(start, start + entry.size)
  if (entry.method === 0) return raw
  return new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()
}

const hex = (c) => (/^#[0-9a-f]{6}/i.test(c ?? '') ? c.slice(0, 7).toUpperCase() : '#808080')

/** Plateaux découpés : [{ index, minutes, filaments: [{ material, color, grams }] }] */
export function parseSliceInfo(xml) {
  const doc = new DOMParser().parseFromString(xml, 'application/xml')
  return [...doc.querySelectorAll('plate')].map(plate => {
    const meta = (key) => plate.querySelector(`metadata[key="${key}"]`)?.getAttribute('value')
    return {
      index: Number(meta('index')) || 1,
      minutes: Math.round((Number(meta('prediction')) || 0) / 60),
      filaments: [...plate.querySelectorAll('filament')].map(f => ({
        material: (f.getAttribute('type') || 'PLA').toUpperCase(),
        color: hex(f.getAttribute('color')),
        grams: Math.round((Number(f.getAttribute('used_g')) || 0) * 10) / 10,
      })).filter(f => f.grams > 0),
    }
  })
}

/** → { title, fileName, date, sliced, plates: [{ index, minutes, filaments, image: Blob|null }] } */
export async function read3mf(file) {
  const entries = await zipEntries(file)
  if (![...entries.keys()].some(n => /^(3D|Metadata)\//i.test(n))) throw new Error('not_3mf')
  const info = entries.get('Metadata/slice_info.config')
  const plates = info ? parseSliceInfo(await (await readEntry(file, info)).text()) : []
  const sliced = plates.length > 0
  if (!sliced) plates.push({ index: 1, minutes: 0, filaments: [] })
  for (const p of plates) {
    const img = entries.get(`Metadata/plate_${p.index}.png`)
    p.image = img ? (await readEntry(file, img)).slice(0, undefined, 'image/png') : null
  }
  const title = file.name.replace(/(\.gcode)?\.3mf$/i, '').replace(/[_+]+/g, ' ').trim() || 'Impression'
  return { title, fileName: file.name, date: new Date(file.lastModified || Date.now()), sliced, plates }
}

/** Miniature (256 px) rangée dans la base avec l'impression. */
export async function thumbnail(blob) {
  const url = URL.createObjectURL(blob)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    const k = Math.min(1, 256 / Math.max(img.width, img.height))
    const c = document.createElement('canvas')
    c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    const ctx = c.getContext('2d')
    ctx.drawImage(img, 0, 0, c.width, c.height)
    const webp = c.toDataURL('image/webp', 0.8)
    if (webp.startsWith('data:image/webp')) return webp
    // Safari n'écrit pas le WebP : JPEG, donc un fond à la place de la transparence
    ctx.globalCompositeOperation = 'destination-over'
    ctx.fillStyle = '#8A8A93'
    ctx.fillRect(0, 0, c.width, c.height)
    return c.toDataURL('image/jpeg', 0.8)
  } finally { URL.revokeObjectURL(url) }
}
