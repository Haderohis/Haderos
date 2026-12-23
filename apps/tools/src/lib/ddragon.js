import { useEffect, useState } from 'react'

// Noms français et images de Riot (Data Dragon : données statiques officielles, sans clé) pour l'écran
// « Plus de stats ». Chaque fichier est réduit à { clé: { name, url, … } } et gardé 1 jour dans localStorage.
// `en: true` : garde aussi le nom anglais (recherche dans les deux langues, guide « Lancer une game »).
// Hors ligne ou fichier absent → {} : l'écran affiche alors les identifiants lisibles, sans image.
const BASE = 'https://ddragon.leagueoflegends.com'
const DAY = 86400000

// Identifiant sans préfixe ni numéro de set, pour rapprocher les formats :
// « DA_Arcanist19 », « TFT14_Arcanist » et « Arcanist » (déjà raccourci en base) → « arcanist »
export const shortId = (id) => String(id ?? '')
  .replace(/^(TFT\d*[a-z]?_|TFTSet\d+_|Set\d+_|DA_)(Item_)?/i, '')
  .replace(/^\d+_/, '')
  .replace(/\d+$/, '')
  .replace(/[\s_]/g, '')
  .toLowerCase()

const image = (ver, img, file = img?.full) => (file ? `${BASE}/cdn/${ver}/img/${img.group}/${file}` : null)
const FILES = {
  'tft-item': { key: c => c.id.toLowerCase(), value: (c, ver) => ({ name: c.name, url: image(ver, c.image) }) },
  'tft-trait': { key: c => shortId(c.id), value: (c, ver) => ({ name: c.name, url: image(ver, c.image) }) },
  'tft-champion': { en: true, key: c => c.id.toLowerCase(), value: (c, ver) => ({ name: c.name, cost: c.cost, url: image(ver, c.image, c.image?.icon) }) },
  'tft-augments': { key: c => c.id.toLowerCase(), value: (c, ver) => ({ name: c.name, url: image(ver, c.image) }) },
  champion: { key: c => c.id.toLowerCase(), value: (c, ver) => ({ name: c.name, url: image(ver, c.image) }) },
  // final = objet terminé (ni composant, ni consommable, ni objet de départ)
  item: {
    key: (c, id) => id,
    value: (c, ver) => ({
      name: c.name, url: image(ver, c.image),
      final: !c.consumed && !c.tags?.includes('Consumable') && !c.tags?.includes('Trinket') && !/Doran/.test(c.name)
        && (c.tags?.includes('Boots') ? c.gold?.total > 500 : !c.into?.length),
    }),
  },
}

const memo = {}
const pending = {}
let version = null

async function load(file) {
  if (memo[file]) return memo[file]
  const store = `ddragon_${file}_v${FILES[file].en ? 2 : 1}`
  try {
    const cached = JSON.parse(localStorage.getItem(store) ?? 'null')
    if (cached && Date.now() - cached.at < DAY) return (memo[file] = cached.map)
  } catch { /* cache illisible */ }
  pending[file] ??= (async () => {
    version ??= fetch(`${BASE}/api/versions.json`).then(r => r.json()).then(v => v[0])
    const ver = await version
    const { key, value, en } = FILES[file]
    const read = async (lang) => (await fetch(`${BASE}/cdn/${ver}/data/${lang}/${file}.json`).then(r => r.json())).data ?? {}
    const [data, english] = await Promise.all([read('fr_FR'), en ? read('en_US') : null])
    const map = {}
    for (const [id, c] of Object.entries(data)) map[key(c, id)] = { ...value(c, ver), ...(en ? { en: english[id]?.name } : null) }
    try { localStorage.setItem(store, JSON.stringify({ at: Date.now(), map })) } catch { /* quota */ }
    return (memo[file] = map)
  })().catch(() => { version = null; delete pending[file]; return {} }) // réessayé à la prochaine ouverture
  return pending[file]
}

/** { 'tft-item': map, … } pour les fichiers demandés ; null tant que tout n'est pas arrivé. */
export function useDdragon(files) {
  const id = files.join()
  const [maps, setMaps] = useState(() => (files.every(f => memo[f]) ? Object.fromEntries(files.map(f => [f, memo[f]])) : null))
  useEffect(() => {
    let alive = true
    const list = id ? id.split(',') : []
    Promise.all(list.map(load)).then(r => { if (alive) setMaps(Object.fromEntries(list.map((f, i) => [f, r[i]]))) })
    return () => { alive = false }
  }, [id])
  return maps
}
