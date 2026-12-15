// Génère src/data/pokemon-ar-ja.json : les cartes japonaises collectionnables par Pokémon
//   AR  = « Illustration rare », SAR = « Special illustration rare »,
//   CHR = « Character Rare » (ancêtre des AR, sets Soleil et Lune / Épée et Bouclier)
//   V   = V full art (« Ultra Rare » / « Character Super Rare » des sets Épée et Bouclier dont le nom finit par V)
// (même règle que RARITIES dans src/lib/pokemon.js)
// avec numéro de Pokédex et nom du set, + les noms français des 1025 Pokémon (le classeur montre tout le Pokédex). À relancer quand un nouveau set sort :
//   node apps/tools/scripts/build-pokemon-ar.mjs
// L'app complète aussi toute seule avec les cartes AR que ce fichier ne connaît pas encore (lib/pokemon.js).
import { writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const API = 'https://api.tcgdex.net/v2'
const get = async (u) => { for (let i = 0; i < 4; i++) { try { const r = await fetch(u); if (r.ok) return r.json() } catch { /* retry */ } await new Promise(r => setTimeout(r, 800 * (i + 1))) } return null }
const pool = async (items, n, fn) => { const out = []; let i = 0; await Promise.all(Array.from({ length: n }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k]) } })); return out }

const SOURCES = [
  { r: 'AR', rarity: 'Illustration rare' },
  { r: 'SAR', rarity: 'Special illustration rare' },
  { r: 'CHR', rarity: 'Character Rare' },
  { r: 'V', rarity: 'Ultra Rare', keep: c => /^S\d/.test(c.id) && /V$/.test(c.name) },
  { r: 'V', rarity: 'Character Super Rare', keep: c => /V$/.test(c.name) },
]
const list = []
for (const s of SOURCES) {
  const l = await get(`${API}/ja/cards?rarity=eq:${encodeURIComponent(s.rarity)}`)
  for (const c of l ?? []) if (!s.keep || s.keep(c)) list.push({ ...c, r: s.r })
}
const cards = (await pool(list, 8, async (c) => {
  const d = await get(`${API}/ja/cards/${encodeURIComponent(c.id)}`)
  if (!d?.dexId?.length) return null
  return { id: d.id, r: c.r, dex: d.dexId[0], ja: d.name, set: d.set?.id, setName: d.set?.name ?? d.set?.id, num: d.localId, img: d.image ?? null }
})).filter(Boolean)

// Noms français par numéro de Pokédex (nom le plus court parmi les cartes FR de ce Pokémon = nom de base)
const MAX_DEX = 1025
const dexes = Array.from({ length: MAX_DEX }, (_, i) => i + 1)
const names = {}
await pool(dexes, 8, async (dex) => {
  const fr = await get(`${API}/fr/cards?dexId=eq:${dex}&pagination:itemsPerPage=20`)
  const base = (fr ?? []).map(c => c.name.replace(/(\s+|-)(ex|EX|GX|V|VMAX|VSTAR|δ)$/u, '').replace(/\s+Cavalier d.(Effroi|u Froid)$/u, '').replace(/^(Méga|Mega)-?\s*/u, '').trim()).filter(Boolean)
  const count = {}; base.forEach(n => { count[n] = (count[n] ?? 0) + 1 })
  names[dex] = Object.entries(count).sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0]?.[0] ?? null
})

// Cartes sans Pokémon (dresseurs…) : gardées à part pour que l'app ne les re-télécharge pas comme « nouvelles »
const skip = list.map(c => c.id).filter(id => !cards.some(c => c.id === id))
const out = { generated: new Date().toISOString().slice(0, 10), names, skip, cards: cards.sort((a, b) => a.dex - b.dex || a.id.localeCompare(b.id)) }
const file = join(dirname(fileURLToPath(import.meta.url)), '../src/data/pokemon-ar-ja.json')
writeFileSync(file, JSON.stringify(out))
console.log(`${out.cards.length} cartes (${['AR','SAR','CHR','V'].map(r => `${out.cards.filter(c => c.r === r).length} ${r}`).join(', ')}), ${new Set(cards.map(c => c.dex)).size} Pokémon avec carte, ${Object.values(names).filter(Boolean).length}/${MAX_DEX} noms, ${out.cards.filter(c => !c.img).length} sans image → ${file}`)
