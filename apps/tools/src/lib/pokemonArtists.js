import { useCallback, useEffect, useMemo, useState } from 'react'
import { artistKey, isPaperCard, setOf } from './pokemonArtistRules'

// Objectif « Artiste Pokémon » : toutes les cartes dessinées par un ou plusieurs artistes.
// - Liste des artistes (nombre de cartes par langue, image d'exemple) et extensions (nom, date) :
//   src/data/pokemon-artists.json, généré par scripts/build-pokemon-artists.mjs, chargé à la demande.
// - Les cartes viennent de TCGdex à l'ouverture : une nouvelle carte d'un artiste choisi arrive toute seule.
export { artistKey }
export const ARTIST_KIND = 'pokemon_artist'
export const ARTIST_LANGS = [['fr', 'Françaises'], ['ja', 'Japonaises'], ['en', 'Anglaises']]
export const LANG_ADJ = { fr: 'françaises', ja: 'japonaises', en: 'anglaises' }
const LANG_INDEX = { fr: 0, en: 1, ja: 2 } // ordre de `n` dans le fichier
const API = 'https://api.tcgdex.net/v2'
const ASSETS = 'https://assets.tcgdex.net/'

const getList = async (url) => {
  const r = await fetch(url)
  if (!r.ok) throw new Error(`TCGdex ${r.status}`)
  const d = await r.json()
  if (!Array.isArray(d)) throw new Error('TCGdex : réponse inattendue')
  return d
}

// ── Liste des artistes ──
let basePromise = null
const loadBase = () => (basePromise ??= import('../data/pokemon-artists.json').then(({ default: d }) => {
  const list = d.artists.map(a => ({ key: artistKey(a.names[0]), name: a.names[0], names: a.names, n: a.n, img: a.img ? `${ASSETS}${a.img}/low.webp` : null }))
  return { list, byKey: new Map(list.map(a => [a.key, a])), sets: d.sets }
}).catch(e => { basePromise = null; throw e }))

let artistsPromise = null
const loadArtists = () => (artistsPromise ??= loadBase().then(async base => {
  // Artistes apparus depuis la génération du fichier (leur nombre de cartes n'est pas encore connu)
  const live = (await Promise.all(['fr', 'ja'].map(l => getList(`${API}/${l}/illustrators`).catch(() => [])))).flat()
  const extra = new Map()
  for (const name of live) {
    const key = artistKey(name)
    if (key && name !== 'N/A' && !base.byKey.has(key) && !extra.has(key)) extra.set(key, { key, name, names: [name], n: null, img: null })
  }
  return [...base.list, ...extra.values()]
}).catch(e => { artistsPromise = null; throw e }))

export function useArtists() {
  const [artists, setArtists] = useState(null)
  useEffect(() => {
    let alive = true
    // Le fichier d'abord (immédiat), les nouveaux artistes ensuite
    loadBase().then(b => { if (alive) setArtists(a => a ?? b.list) }).catch(() => {})
    loadArtists().then(l => { if (alive) setArtists(l) }).catch(() => {})
    return () => { alive = false }
  }, [])
  return artists
}

export const artistCount = (artist, lang) => artist?.n?.[LANG_INDEX[lang]] ?? null

// ── Cartes ──
const mem = new Map()
function fetchArtist(name, lang) {
  const id = `${lang}:${artistKey(name)}`
  if (!mem.has(id)) {
    mem.set(id, (async () => {
      const { byKey } = await loadBase()
      const names = byKey.get(artistKey(name))?.names ?? [name]
      const from = async (l) => (await Promise.all(names.map(n => getList(`${API}/${l}/cards?illustrator=eq:${encodeURIComponent(n)}`)))).flat().filter(c => isPaperCard(c, l))
      const cards = await from(lang)
      // Pas d'image française : celle de la même carte en anglais
      const en = lang === 'fr' && cards.some(c => !c.image) ? new Map((await from('en').catch(() => [])).map(c => [c.id, c.image])) : null
      return cards.map(c => ({ id: `${lang}:${c.id}`, name: c.name, num: String(c.localId), set: setOf(c), img: c.image ?? en?.get(c.id) ?? null, lang, artist: artistKey(name) }))
    })().catch(e => { mem.delete(id); throw e }))
  }
  return mem.get(id)
}

const byNum = new Intl.Collator('fr', { numeric: true })

// Toutes les cartes des artistes, par année, de la plus récente à la plus ancienne (par extension, un artiste
// n'a souvent qu'une carte ou deux : la page était presque vide)
async function loadCards(artists, lang) {
  const [{ sets }, ...lists] = await Promise.all([loadBase(), ...artists.map(a => fetchArtist(a, lang))])
  const cards = new Map()
  for (const c of lists.flat()) if (!cards.has(c.id)) cards.set(c.id, c)
  const info = { ...sets[lang] }
  await Promise.all([...new Set([...cards.values()].map(c => c.set))].filter(id => !info[id]).map(async id => {
    const d = await fetch(`${API}/${lang}/sets/${encodeURIComponent(id)}`).then(r => (r.ok ? r.json() : null)).catch(() => null)
    info[id] = [d?.name ?? id, d?.releaseDate ?? '9999'] // extension toute neuve : en premier
  }))
  const list = [...cards.values()].map(c => ({ ...c, setName: info[c.set][0], date: info[c.set][1] }))
    .sort((a, b) => b.date.localeCompare(a.date) || byNum.compare(b.set, a.set) || byNum.compare(a.num, b.num))
  const groups = new Map()
  for (const c of list) {
    const year = c.date.slice(0, 4)
    const id = year === '9999' ? 'Nouveautés' : year || 'Sans date'
    if (!groups.has(id)) groups.set(id, { id, cards: [] })
    groups.get(id).cards.push(c)
  }
  return [...groups.values()]
}

export function useArtistCards(artists, lang) {
  const key = `${lang}|${artists.join('|')}`
  const [state, setState] = useState({ key: null, groups: null, error: false })
  const [tries, setTries] = useState(0)
  useEffect(() => {
    let alive = true
    setState(s => (s.key === key && s.groups ? s : { key, groups: null, error: false }))
    loadCards(artists, lang)
      .then(groups => { if (alive) setState({ key, groups, error: false }) })
      .catch(() => { if (alive) setState({ key, groups: null, error: true }) })
    return () => { alive = false }
  }, [key, tries]) // eslint-disable-line react-hooks/exhaustive-deps
  const ready = state.key === key
  const groups = ready ? state.groups : null
  return {
    groups,
    cards: useMemo(() => groups?.flatMap(g => g.cards) ?? null, [groups]),
    error: ready && state.error,
    retry: useCallback(() => setTries(n => n + 1), []),
  }
}

// Images à essayer dans l'ordre : TCGdex, puis Limitless TCG (cartes japonaises récentes)
const LIMITLESS = 'https://limitlesstcg.nyc3.cdn.digitaloceanspaces.com/tpc'
export function artistCardImage(card, big = false) {
  if (card.img) return `${card.img}/${big ? 'high' : 'low'}.webp`
  if (card.lang !== 'ja') return null
  return `${LIMITLESS}/${card.set}/${card.set}_${card.num.replace(/^0+(?=\d)/, '')}_R_JP_${big ? 'LG' : 'SM'}.png`
}

// Config d'un nouvel objectif. total / have : recopiés à chaque ouverture, pour la carte de l'accueil
export const newArtistConfig = (artists, lang, all) => ({
  artists, lang, owned: [], have: 0,
  total: artists.reduce((n, name) => n + (artistCount(all?.find(a => a.key === artistKey(name)), lang) ?? 0), 0),
})
export const artistNames = (artists = []) => (artists.length <= 2 ? artists.join(' et ') : `${artists.slice(0, 2).join(', ')} et ${artists.length - 2} autre${artists.length > 3 ? 's' : ''}`)
