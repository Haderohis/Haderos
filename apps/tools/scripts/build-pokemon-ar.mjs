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

// Sets japonais Épée et Bouclier / Écarlate et Violet / Méga où TCGdex n'a pas renseigné la rareté des cartes secrètes (SV3, SV7…) :
// on la déduit de l'ordre des numéros, toujours AR (Pokémon non-ex) → SR (ex puis dresseurs) → SAR (idem) → UR.
// Vérifié sur les sets où la rareté est connue (100 % de correspondance). SV8a (Festival Terastal) n'a pas d'AR : ses ex 200-226 sont des SAR.
const PHASES = ['AR', 'SR', 'SAR', 'UR']
function guessRarities(secret) {
  let ph = 0, sawTrainer = false, seen = new Set()
  return secret.map(c => {
    const poke = !!c.dexId?.length || /ex$/.test(c.name)
    const ex = /ex$/.test(c.name)
    if (ph === 0 && !(poke && !ex)) { ph = 1; sawTrainer = false; seen = new Set() }
    else if (ph > 0 && poke && (sawTrainer || seen.has(c.name))) { ph = Math.min(3, ph + 1); sawTrainer = false; seen = new Set() }
    if (!poke) sawTrainer = true; else seen.add(c.name)
    return PHASES[ph]
  })
}
const known = new Set(cards.map(c => c.id))
const jaDex = {}
for (const c of cards) jaDex[c.ja.replace(/(ex|V)$/, '')] ??= c.dex
const sets = ((await get(`${API}/ja/sets`)) ?? []).filter(s => /^(SV\d|M\d|S\d)/.test(s.id) && s.cardCount.total > s.cardCount.official)
const guessed = []
for (const s of sets) {
  const d = await get(`${API}/ja/sets/${s.id}`)
  const secret = (d?.cards ?? []).filter(c => +c.localId > s.cardCount.official).sort((a, b) => +a.localId - +b.localId)
  const det = (await pool(secret, 8, c => get(`${API}/ja/cards/${encodeURIComponent(c.id)}`))).map(x => x ?? { name: '' })
  if (det.every(x => x.rarity && x.rarity !== 'None')) continue
  for (const x of det) if (x.dexId?.length) jaDex[x.name.replace(/(ex|V)$/, '')] ??= x.dexId[0]
  // Épée et Bouclier (S…) : les cartes secrètes dont le nom finit par V sont des V full art (SR ou alternatives)
  const sword = /^S\d/.test(s.id)
  const g = sword ? det.map(x => (/V$/.test(x.name) ? 'V' : null)) : guessRarities(det)
  det.forEach((x, i) => {
    if (!x.id || known.has(x.id) || (x.rarity && x.rarity !== 'None')) return
    let r = g[i]
    if (r === 'V') { guessed.push({ x, r }); return }
    if (s.id === 'SV8a' && +x.localId >= 200 && +x.localId <= 226) r = 'SAR'
    if (r !== 'AR' && r !== 'SAR') return
    if (!x.dexId?.length && !/ex$/.test(x.name)) return // dresseurs, objets
    guessed.push({ x, r })
  })
}
for (const { x, r } of guessed) {
  const base = x.name.replace(/(ex|V)$/, '')
  let dex = x.dexId?.[0] ?? jaDex[base] ?? base.split(/\s+/).map(t => jaDex[t]).find(Boolean)
  // Pas encore connu : on cherche une autre carte de ce Pokémon sur TCGdex (nom exact, puis chaque mot)
  for (const q of dex ? [] : [base, ...base.split(/\s+/)]) {
    const hits = ((await get(`${API}/ja/cards?name=eq:${encodeURIComponent(q)}&pagination:itemsPerPage=5`)) ?? [])
    for (const h of hits) { const hd = await get(`${API}/ja/cards/${encodeURIComponent(h.id)}`); if (hd?.dexId?.length) { dex = hd.dexId[0]; break } }
    if (dex) { jaDex[base] = dex; break }
  }
  if (!dex) { console.log('sans numéro :', x.id, x.name); continue }
  cards.push({ id: x.id, r, dex, ja: x.name, set: x.set?.id, setName: x.set?.name ?? x.set?.id, num: x.localId, img: x.image ?? null })
  known.add(x.id)
}
console.log(`${guessed.length} cartes à rareté déduite`)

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
