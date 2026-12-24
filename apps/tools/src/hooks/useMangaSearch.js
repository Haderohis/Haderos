import { useState, useEffect } from 'react'

const ANILIST = 'https://graphql.anilist.co'
const DEBOUNCE_MS = 500
const TIMEOUT_MS = 10000
// Série absente de MyAnimeList : identifiant à part, hors de la plage des vrais mal_id
const NO_MAL_OFFSET = 1_000_000_000

const SEARCH = `query ($q: String) {
  Page(perPage: 8) {
    media(search: $q, type: MANGA, sort: SEARCH_MATCH) {
      id idMal volumes status title { romaji english } coverImage { large }
    }
  }
}`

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
        setResults((json.data?.Page?.media ?? []).map(m => ({
          mal_id: m.idMal ?? NO_MAL_OFFSET + m.id,
          title: m.title?.romaji ?? m.title?.english ?? 'Sans titre',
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
