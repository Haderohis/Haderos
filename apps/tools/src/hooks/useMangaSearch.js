import { useState, useEffect } from 'react'

const ANILIST = 'https://graphql.anilist.co'
const DEBOUNCE_MS = 500
const TIMEOUT_MS = 10000
// Série absente de MyAnimeList : identifiant à part, hors de la plage des vrais mal_id
const NO_MAL_OFFSET = 1_000_000_000

const SEARCH = `query ($q: String) {
  Page(perPage: 8) {
    media(search: $q, type: MANGA, isAdult: false, sort: SEARCH_MATCH) {
      id idMal volumes status format popularity title { romaji english } synonyms coverImage { large }
    }
  }
}`

const plain = s => (s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')

// Nom affiché : celui que la personne a tapé (« L'Attaque des Titans » est dans les synonymes),
// sinon le titre international. Le titre japonais ne sert qu'en dernier recours.
function displayTitle(m, q) {
  const { english, romaji } = m.title ?? {}
  const wanted = plain(q)
  if (english && plain(english).includes(wanted)) return english
  // Sous 5 lettres, un synonyme trouvé est souvent un sigle (« SnK »)
  const typed = wanted.length >= 5 && (m.synonyms ?? []).find(t => plain(t).includes(wanted))
  return (typed || english || romaji || 'Sans titre').trim()
}

export function useMangaSearch(query) {
  const [results, setResults] = useState([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState(null)

  useEffect(() => {
    const q = query.trim()
    setError(null)
    if (!q) {
      setResults([])
      setLoading(false)
      return
    }

    // Une recherche remplacée par une autre ne touche plus à l'affichage
    let stale = false
    let timeout
    const controller = new AbortController()
    setLoading(true)

    const timer = setTimeout(async () => {
      timeout = setTimeout(() => controller.abort(), TIMEOUT_MS)
      try {
        const res = await fetch(ANILIST, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
          body: JSON.stringify({ query: SEARCH, variables: { q } }),
          signal: controller.signal,
        })
        if (!res.ok) throw new Error(`AniList ${res.status}`)
        const json = await res.json()
        if (stale) return
        const wanted = plain(q)
        const found = (json.data?.Page?.media ?? []).map(m => ({ m, title: displayTitle(m, q) }))
        // Les noms qui commencent par le texte tapé d'abord, les plus connus en tête
        const rank = f => (plain(f.title).startsWith(wanted) ? 0 : 1)
        found.sort((a, b) => rank(a) - rank(b) || (rank(a) === 0 ? b.m.popularity - a.m.popularity : 0))
        setResults(found.map(({ m, title }) => ({
          mal_id: m.idMal ?? NO_MAL_OFFSET + m.id,
          title,
          novel: m.format === 'NOVEL',
          volumes: m.volumes ?? null,
          ongoing: m.status === 'RELEASING' || m.status === 'HIATUS',
          cover_url: m.coverImage?.large ?? null,
        })))
      } catch {
        if (stale) return
        setResults([])
        setError('La recherche ne répond pas. Réessaie dans un instant, ou crée la série à la main.')
      } finally {
        clearTimeout(timeout)
        if (!stale) setLoading(false)
      }
    }, DEBOUNCE_MS)

    return () => {
      stale = true
      clearTimeout(timer)
      clearTimeout(timeout)
      controller.abort()
    }
  }, [query])

  return { results, loading, error }
}
