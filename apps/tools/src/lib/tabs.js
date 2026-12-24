import { useEffect, useState } from 'react'

// Onglets affichables / masquables par l'utilisateur (Réglages → Onglets).
// Accueil et Agenda (Calendrier, Timeline, Voyage) sont obligatoires. Masquer Sport ou Objectifs retire aussi leur carte de l'accueil.
// Choix enregistré sur l'appareil (localStorage tools_hidden_tabs).
export const REQUIRED_TABS = [
  { path: '/', label: 'Accueil' },
  { path: '/calendar', label: 'Agenda' },
]
export const OPTIONAL_TABS = [
  { path: '/photos', label: 'Photos' },
  { path: '/games', label: 'Jeux' },
  { path: '/collection', label: 'Collection' },
  { path: '/health', label: 'Santé' },
  { path: '/sport', label: 'Sport', home: true },
  { path: '/kitchen', label: 'Cuisine' },
  { path: '/impression-3d', label: 'Impression 3D' },
  { path: '/langues', label: 'Langues' },
  { path: '/goals', label: 'Objectifs', home: true },
]
const KEY = 'tools_hidden_tabs'
const EVENT = 'tools-tabs-change'
const read = () => { try { return new Set(JSON.parse(localStorage.getItem(KEY) ?? '[]')) } catch { return new Set() } }

export function useHiddenTabs() {
  const [hidden, setHidden] = useState(read)
  useEffect(() => {
    const sync = () => setHidden(read())
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => { window.removeEventListener(EVENT, sync); window.removeEventListener('storage', sync) }
  }, [])
  const toggle = (path) => {
    const next = read()
    if (next.has(path)) next.delete(path); else next.add(path)
    try { localStorage.setItem(KEY, JSON.stringify([...next])) } catch { /* quota */ }
    window.dispatchEvent(new Event(EVENT))
  }
  return { hidden, isHidden: (path) => hidden.has(path), toggle }
}
