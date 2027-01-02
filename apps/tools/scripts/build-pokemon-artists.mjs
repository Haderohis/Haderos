// Génère src/data/pokemon-artists.json : la liste des artistes Pokémon (objectif « Artiste Pokémon »)
// avec leur nombre de cartes par langue et une image d'exemple, plus le nom et la date de chaque extension.
// À relancer quand un set sort (l'app trouve déjà seule les nouvelles cartes d'un artiste connu) :
//   NODE_USE_ENV_PROXY=1 NODE_EXTRA_CA_CERTS=$HOME/.ccr/ca-bundle.crt node apps/tools/scripts/build-pokemon-artists.mjs
import { writeFile } from 'node:fs/promises'
import { artistKey, isPaperCard, setOf } from '../src/lib/pokemonArtistRules.js'

const API = 'https://api.tcgdex.net/v2'
const LANGS = ['fr', 'en', 'ja']
const get = async (url) => {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url)
      if (!r.ok) throw new Error(`${r.status} ${url}`)
      return await r.json()
    } catch (e) { if (i >= 4) throw e; await new Promise(r => setTimeout(r, 500 * 2 ** i)) }
  }
}
const pool = async (list, n, fn) => {
  let i = 0
  await Promise.all(Array.from({ length: n }, async () => { while (i < list.length) await fn(list[i++]) }))
}

const artists = {} // clé → { names: { nom: nb }, cards: { fr: Map, en, ja } }
const jobs = []
await Promise.all(LANGS.map(async lang => {
  for (const name of await get(`${API}/${lang}/illustrators`)) if (artistKey(name) && name !== 'N/A') jobs.push({ lang, name })
}))
await pool(jobs, 24, async ({ lang, name }) => {
  const cards = (await get(`${API}/${lang}/cards?illustrator=eq:${encodeURIComponent(name)}`)).filter(c => isPaperCard(c, lang))
  if (!cards.length) return
  const a = (artists[artistKey(name)] ??= { names: {}, cards: { fr: new Map(), en: new Map(), ja: new Map() } })
  a.names[name] = (a.names[name] ?? 0) + cards.length
  for (const c of cards) a.cards[lang].set(c.id, c)
})

// Extensions : nom + date de sortie (pour ranger les cartes de la plus récente à la plus ancienne)
const sets = { fr: {}, en: {}, ja: {} }
const setJobs = []
await Promise.all(LANGS.map(async lang => { for (const s of await get(`${API}/${lang}/sets`)) setJobs.push({ lang, id: s.id }) }))
await pool(setJobs, 24, async ({ lang, id }) => {
  const d = await get(`${API}/${lang}/sets/${encodeURIComponent(id)}`)
  if (isPaperCard({ id: `${id}-1` }, lang)) sets[lang][id] = [d.name ?? id, d.releaseDate ?? '']
})

const dateOf = (c) => sets.fr[setOf(c)]?.[1] ?? sets.en[setOf(c)]?.[1] ?? ''
const out = Object.values(artists).map(a => {
  const names = Object.entries(a.names).sort((x, y) => y[1] - x[1]).map(x => x[0])
  const withImg = [...a.cards.fr.values(), ...a.cards.en.values()].filter(c => c.image).sort((x, y) => dateOf(y).localeCompare(dateOf(x)))
  const sample = withImg[0]?.image ?? [...a.cards.ja.values()].find(c => c.image)?.image
  return { names, n: LANGS.map(l => a.cards[l].size), ...(sample ? { img: sample.replace('https://assets.tcgdex.net/', '') } : {}) }
}).sort((a, b) => Math.max(...b.n) - Math.max(...a.n))

const sortKeys = (o) => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)))
await writeFile(new URL('../src/data/pokemon-artists.json', import.meta.url),
  JSON.stringify({ artists: out, sets: { fr: sortKeys(sets.fr), en: sortKeys(sets.en), ja: sortKeys(sets.ja) } }))
console.log(`${out.length} artistes, ${Object.values(sets).map(s => Object.keys(s).length).join(' / ')} extensions`)
