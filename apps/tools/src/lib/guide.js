import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'

// Données du guide « Lancer une game » (pages/GameGuide.jsx), lues par server/api/guide.php chez OP.GG
// et gardées quelques heures sur le serveur. En dev (pas de PHP) : VITE_GUIDE_API pour viser un serveur PHP.
const API = import.meta.env.VITE_GUIDE_API || '/api/guide.php'
const FRESH = 30 * 60000 // ms avant de redemander au serveur une donnée déjà en mémoire
const memo = new Map()

async function fetchGuide(query) {
  const hit = memo.get(query)
  if (hit && Date.now() - hit.got < FRESH) return hit
  const { data: { session } } = await supabase.auth.getSession()
  const res = await fetch(`${API}?${query}`, { headers: { Authorization: `Bearer ${session?.access_token ?? ''}` } })
  if (!res.ok || !(res.headers.get('content-type') ?? '').includes('json')) throw new Error(`guide (${res.status})`)
  const out = { ...(await res.json()), got: Date.now() }
  memo.set(query, out)
  return out
}

/** { data, at, stale } du serveur + failed, retry. data = null tant que rien n'est arrivé. query = null : ne charge rien. */
export function useGuide(query) {
  const [state, setState] = useState({ query, ...(memo.get(query) ?? null) })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!query) return
    let alive = true
    setState({ query, ...(memo.get(query) ?? null) })
    fetchGuide(query)
      .then(r => { if (alive) setState({ query, ...r }) })
      .catch(() => { if (alive) setState(s => ({ ...s, failed: !s.data })) })
    return () => { alive = false }
  }, [query, attempt])
  const retry = useCallback(() => setAttempt(n => n + 1), [])
  const own = state.query === query ? state : {}
  return { data: own.data ?? null, at: own.at, stale: own.stale, failed: !!own.failed, retry }
}

/** Champions qui portent le plus chaque objet : { id: [ids de champions] }. Un objet pas encore chargé (ou raté) est absent. */
export function useCarriers(ids, top = 5) {
  const [found, setFound] = useState({})
  const key = [...new Set(ids)].sort().join()
  useEffect(() => {
    let alive = true
    for (const id of key ? key.split(',') : []) {
      fetchGuide(`action=tft-item&id=${id}`)
        .then(({ data }) => { if (alive) setFound(f => ({ ...f, [id]: data.slice(0, top).map(c => c.characterId) })) })
        .catch(() => { /* le tri se passe de cet objet */ })
    }
    return () => { alive = false }
  }, [key, top])
  return found
}

// Recherche sans accents, majuscules ni ponctuation : « epee » trouve « Épée », « kaisa » trouve « Kai'Sa »
export const plain = (s) => String(s ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9+]/g, '')
/** Correspond au nom français OU anglais (demande utilisateur 2026-12-23) */
export const matches = (q, ...names) => { const p = plain(q); return !p || names.some(n => plain(n).includes(p)) }

/** Descriptions de Riot : « <br> » → saut de ligne, autres balises retirées */
export const cleanDesc = (s) => String(s ?? '').replace(/(<br\s*\/?>\s*)+/gi, '\n').replace(/<[^>]*>/g, '').trim()
