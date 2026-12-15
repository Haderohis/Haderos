import { useEffect, useState } from 'react'

// Données de l'objectif « Master Set Pokémon » : une carte AR japonaise par Pokémon (1025 cases).
// - Cartes AR japonaises + noms FR : src/data/pokemon-ar-ja.json (généré par scripts/build-pokemon-ar.mjs),
//   chargé à la demande, puis complété par les AR que TCGdex connaît en plus (nouveaux sets), en cache 1 jour.
// - Prix de base : Cardmarket (prix tendance en €) via TCGdex, en cache 1 jour par carte.
// - Taux yen → euro : BCE via frankfurter.app, en cache 1 jour (repli sur un taux par défaut, modifiable).
export const MAX_DEX = 1025
const API = 'https://api.tcgdex.net/v2/ja'
const DAY = 86400000

const readCache = (k) => { try { const v = JSON.parse(localStorage.getItem(k) ?? 'null'); return v && Date.now() - v.at < DAY ? v.data : null } catch { return null } }
const writeCache = (k, data) => { try { localStorage.setItem(k, JSON.stringify({ at: Date.now(), data })) } catch { /* quota */ } }

let dataPromise = null
async function loadData() {
  const base = (await import('../data/pokemon-ar-ja.json')).default
  const cards = [...base.cards]
  // Cartes AR apparues depuis la génération du fichier
  let extra = readCache('pkm_ar_extra')
  if (!extra) {
    extra = []
    try {
      const known = new Set(cards.map(c => c.id))
      const list = await fetch(`${API}/cards?rarity=eq:Illustration%20rare`).then(r => r.json())
      const fresh = list.filter(c => !known.has(c.id)).slice(0, 40)
      for (const c of fresh) {
        const d = await fetch(`${API}/cards/${encodeURIComponent(c.id)}`).then(r => r.json()).catch(() => null)
        if (d?.dexId?.length) extra.push({ id: d.id, dex: d.dexId[0], ja: d.name, set: d.set?.id, setName: d.set?.name ?? d.set?.id, num: d.localId, img: d.image ?? null })
      }
      writeCache('pkm_ar_extra', extra)
    } catch { /* hors ligne : on garde le fichier */ }
  }
  cards.push(...extra)
  const byDex = {}
  const byId = {}
  for (const c of cards) { (byDex[c.dex] ??= []).push(c); byId[c.id] = c }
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

export const cardImage = (card, quality = 'low') => (card?.img ? `${card.img}/${quality}.webp` : null)
export const dexLabel = (dex) => `#${String(dex).padStart(3, '0')}`

// ── Prix Cardmarket (via TCGdex) ──
const priceMem = {}
export async function fetchPrice(id) {
  if (priceMem[id] !== undefined) return priceMem[id]
  const cached = readCache(`pkm_price_${id}`)
  if (cached !== null) return (priceMem[id] = cached)
  try {
    const d = await fetch(`${API}/cards/${encodeURIComponent(id)}`).then(r => r.json())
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
