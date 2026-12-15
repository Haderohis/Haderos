import { useEffect, useState } from 'react'

// Données de l'objectif « Master Set Pokémon » : une carte japonaise (AR, SAR ou V full art) par Pokémon (1025 cases).
// - Cartes japonaises + noms FR : src/data/pokemon-ar-ja.json (généré par scripts/build-pokemon-ar.mjs),
//   chargé à la demande, puis complété par les AR que TCGdex connaît en plus (nouveaux sets), en cache 1 jour.
// - Prix de base : Cardmarket (prix tendance en €) via TCGdex, en cache 1 jour par carte.
// - Taux yen → euro : BCE via frankfurter.app, en cache 1 jour (repli sur un taux par défaut, modifiable).
export const MAX_DEX = 1025
const API = 'https://api.tcgdex.net/v2/ja'
const DAY = 86400000

// Raretés proposées dans le classeur (même règle que scripts/build-pokemon-ar.mjs)
export const RARITIES = [
  { r: 'AR', label: 'AR', rarity: 'Illustration rare' },
  { r: 'SAR', label: 'SAR', rarity: 'Special illustration rare' },
  { r: 'CHR', label: 'CHR', rarity: 'Character Rare' },
  { r: 'V', label: 'V full art', rarity: 'Ultra Rare', keep: c => /^S\d/.test(c.id) && /V$/.test(c.name) },
  { r: 'V', label: 'V full art', rarity: 'Character Super Rare', keep: c => /V$/.test(c.name) },
]
export const RARITY_LABEL = { AR: 'AR', SAR: 'SAR', CHR: 'CHR', V: 'V full art', FR: 'FR' }

const readCache = (k) => { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return v && Date.now() - v.at < DAY ? v.data : null } catch { return null } }
const writeCache = (k, data) => { try { localStorage.setItem(k, JSON.stringify({ at: Date.now(), data })) } catch { /* quota */ } }

let dataPromise = null
async function loadData() {
  const base = (await import('../data/pokemon-ar-ja.json')).default
  const cards = [...base.cards]
  // Cartes AR apparues depuis la génération du fichier
  let extra = readCache('pkm_cards_extra')
  if (!extra) {
    extra = []
    try {
      const known = new Set([...cards.map(c => c.id), ...(base.skip ?? [])])
      const fresh = []
      for (const src of RARITIES) {
        const list = await fetch(`${API}/cards?rarity=eq:${encodeURIComponent(src.rarity)}`).then(r => r.json())
        for (const c of list) if (!known.has(c.id) && (!src.keep || src.keep(c))) { known.add(c.id); fresh.push({ ...c, r: src.r }) }
      }
      for (const c of fresh.slice(0, 40)) {
        const d = await fetch(`${API}/cards/${encodeURIComponent(c.id)}`).then(r => r.json()).catch(() => null)
        if (d?.dexId?.length) extra.push({ id: d.id, r: c.r, dex: d.dexId[0], ja: d.name, set: d.set?.id, setName: d.set?.name ?? d.set?.id, num: d.localId, img: d.image ?? null })
      }
      writeCache('pkm_cards_extra', extra)
    } catch { /* hors ligne : on garde le fichier */ }
  }
  cards.push(...extra)
  const byDex = {}
  const byId = {}
  for (const c of cards) { c.r ??= 'AR'; (byDex[c.dex] ??= []).push(c); byId[c.id] = c }
  const order = { SAR: 0, AR: 1, CHR: 2, V: 3 }
  for (const list of Object.values(byDex)) list.sort((a, b) => order[a.r] - order[b.r])
  return { names: base.names, byDex, byId, count: cards.length }
}

export function usePokemonData() {
  const [data, setData] = useState(null)
  useEffect(() => {
    let alive = true
    dataPromise ??= loadData()
    dataPromise.then(d => { if (alive) setData(d) })
    return () => { alive = false }
  }, [])
  return data
}

// Image : TCGdex quand il l'a, sinon Limitless TCG (couvre les sets japonais récents absents de TCGdex ;
// format tpc/<SET>/<SET>_<numéro sans zéros>_R_JP_<SM|LG>.png)
const LIMITLESS = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc'
export const cardImage = (card, quality = 'low') => {
  if (!card) return null
  if (card.img) return `${card.img}/${quality}.webp`
  if (!card.set || !card.num || card.lang) return null
  const num = String(card.num).replace(/^0+(?=\d)/, '')
  return `${LIMITLESS}/${card.set}/${card.set}_${num}_R_JP_${quality === 'high' ? 'LG' : 'SM'}.png`
}
export const dexLabel = (dex) => `#${String(dex).padStart(3, '0')}`

// ── Cartes hors liste (autres langues) ──
// Une carte qui n'est pas dans la liste japonaise (ex. promo française) peut être choisie dans la feuille
// d'une case : son id est préfixé par la langue (« fr:svp-207 ») et l'objet carte est copié dans
// slot.custom (il n'est pas dans pokemon-ar-ja.json).
export const splitId = (id) => { const m = /^([a-z]{2}):(.+)$/.exec(id ?? ''); return m ? { lang: m[1], raw: m[2] } : { lang: 'ja', raw: id } }
export const slotCard = (slot, data) => (slot?.card ? (slot.custom?.id === slot.card ? slot.custom : data.byId[slot.card]) ?? null : null)

const otherMem = {}
export async function fetchOtherCards(dex, lang = 'fr') {
  const key = `${lang}:${dex}`
  if (otherMem[key]) return otherMem[key]
  const list = await fetch(`https://api.tcgdex.net/v2/${lang}/cards?dexId=eq:${dex}`).then(r => r.json()).catch(() => [])
  const cards = (Array.isArray(list) ? list : [])
    .filter(c => c.image)
    .map(c => ({ id: `${lang}:${c.id}`, r: 'FR', lang, dex, ja: c.name, set: c.id.replace(/-[^-]+$/, ''), setName: c.id.replace(/-[^-]+$/, '').toUpperCase(), num: c.localId, img: c.image }))
    .reverse() // les plus récentes d'abord
  return (otherMem[key] = cards)
}

// ── Prix Cardmarket (via TCGdex) ──
const priceMem = {}
export async function fetchPrice(id) {
  if (priceMem[id] !== undefined) return priceMem[id]
  const cached = readCache(`pkm_price_${id}`)
  if (cached !== null) return (priceMem[id] = cached)
  try {
    const { lang, raw } = splitId(id)
    const d = await fetch(`https://api.tcgdex.net/v2/${lang}/cards/${encodeURIComponent(raw)}`).then(r => r.json())
    const cm = d?.pricing?.cardmarket
    const p = cm ? { trend: cm.trend || cm.avg || null, avg30: cm.avg30 ?? null, low: cm.low ?? null } : { trend: null }
    writeCache(`pkm_price_${id}`, p)
    return (priceMem[id] = p)
  } catch {
    return { trend: null }
  }
}

export function usePrices(ids) {
  const key = ids.join(',')
  const [prices, setPrices] = useState({})
  useEffect(() => {
    let alive = true
    const list = key ? key.split(',') : []
    let i = 0
    const worker = async () => {
      while (i < list.length && alive) {
        const id = list[i++]
        const p = await fetchPrice(id)
        if (alive) setPrices(prev => (prev[id] === p ? prev : { ...prev, [id]: p }))
      }
    }
    Promise.all([worker(), worker(), worker(), worker()])
    return () => { alive = false }
  }, [key])
  return prices
}

// ── Taux yen → euro ──
export const DEFAULT_JPY_EUR = 0.0058
export function useJpyRate() {
  const [rate, setRate] = useState(() => readCache('pkm_jpy_eur'))
  useEffect(() => {
    if (rate) return
    fetch('https://api.frankfurter.app/latest?from=JPY&to=EUR')
      .then(r => r.json())
      .then(d => { const r = d?.rates?.EUR; if (r) { const v = { rate: r, date: d.date }; writeCache('pkm_jpy_eur', v); setRate(v) } })
      .catch(() => {})
  }, [rate])
  return rate
}

export const fmtEur = (v) => (v == null ? '–' : `${v.toLocaleString('fr-FR', { minimumFractionDigits: v < 100 ? 2 : 0, maximumFractionDigits: v < 100 ? 2 : 0 })} €`)
export const fmtYen = (v) => (v == null ? '–' : `${Math.round(v).toLocaleString('fr-FR')} ¥`)
