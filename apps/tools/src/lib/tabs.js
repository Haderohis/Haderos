import { useSyncExternalStore } from 'react'
import { useAuth } from '../hooks/useAuth'
import { supabase } from './supabase'

// Onglets affichables / masquables par l'utilisateur (Réglages → Onglets).
// Accueil et Agenda (Calendrier, Timeline, Voyage) sont obligatoires. Masquer Sport ou Objectifs retire aussi leur carte de l'accueil.
// `off` : masqué tant que l'utilisateur ne l'a pas affiché lui-même.
// Choix enregistré dans le compte, donc le même sur téléphone et PC (demande utilisateur 2026-12-24).
export const REQUIRED_TABS = [
  { path: '/', label: 'Accueil' },
  { path: '/calendar', label: 'Agenda' },
]
export const OPTIONAL_TABS = [
  { path: '/photos', label: 'Photos' },
  { path: '/games', label: 'Jeux', off: true },
  { path: '/collection', label: 'Collection' },
  { path: '/health', label: 'Santé', off: true },
  { path: '/sport', label: 'Sport', home: true },
  { path: '/kitchen', label: 'Cuisine', off: true },
  { path: '/impression-3d', label: 'Impression 3D', off: true },
  { path: '/langues', label: 'Langues', off: true },
  { path: '/goals', label: 'Objectifs', home: true },
]

// user_metadata.tabs = { '/photos': false, '/health': true } : seulement les onglets touchés à la main, les autres
// suivent `off`. Copie sur l'appareil pour que le menu soit juste dès l'ouverture, avant la réponse du serveur.
const CACHE = 'tools_tabs'
const LEGACY = 'tools_hidden_tabs' // ancien choix par appareil (liste des masqués), versé une fois dans le compte
const NONE = {}
const load = (key) => { try { return JSON.parse(localStorage.getItem(key)) } catch { return null } }
const readLegacy = () => {
  const list = load(LEGACY)
  return Array.isArray(list) ? Object.fromEntries(list.map(path => [path, false])) : NONE
}

let known = load(CACHE) // { uid, tabs }
let legacy = readLegacy()
let saved = null // dernier état confirmé par le serveur, pour revenir en arrière si un envoi échoue
let pending = 0
let queue = Promise.resolve()
const listeners = new Set()
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l) }
const getKnown = () => known
const tabsOf = (user) => user?.user_metadata?.tabs ?? NONE

function publish(uid, tabs) {
  if (known?.uid === uid && JSON.stringify(known.tabs) === JSON.stringify(tabs)) return
  known = { uid, tabs }
  try { localStorage.setItem(CACHE, JSON.stringify(known)) } catch { /* quota */ }
  listeners.forEach(l => l())
}

// Les envois passent un par un : chacun relit le compte avant d'écrire, deux touches rapides ne s'écrasent pas.
function save(change) {
  pending++
  const run = async () => {
    let ok = false
    try {
      const { data, error } = await supabase.auth.getUser()
      if (!error) {
        const tabs = { ...legacy, ...tabsOf(data.user), ...change }
        const res = await supabase.auth.updateUser({ data: { tabs } })
        if (!res.error) {
          ok = true
          saved = { uid: data.user.id, tabs }
          legacy = NONE
          try { localStorage.removeItem(LEGACY) } catch { /* stockage bloqué */ }
        }
      }
    } catch { /* hors ligne */ }
    pending--
    if (!pending && saved) publish(saved.uid, saved.tabs)
    return ok
  }
  queue = queue.then(run)
  return queue
}

/** Relit le choix du compte (fait sur un autre appareil). Sans réseau, on garde ce qu'on sait. */
export async function refreshTabs() {
  if (pending) return
  const { data } = await supabase.auth.getUser().catch(() => ({ data: null }))
  if (!data?.user || pending) return
  if (legacy !== NONE) { save(NONE); return }
  publish(data.user.id, tabsOf(data.user))
}

export function useHiddenTabs() {
  const { user, loading } = useAuth()
  const cache = useSyncExternalStore(subscribe, getKnown)
  const account = cache && (loading || cache.uid === user?.id) ? cache.tabs : tabsOf(user)
  const tabs = { ...legacy, ...account }
  const isHidden = (path) => !(tabs[path] ?? !OPTIONAL_TABS.find(t => t.path === path)?.off)
  /** Affiche ou masque un onglet. Renvoie false si ce n'est pas enregistré (l'affichage revient alors en arrière). */
  const toggle = (path) => {
    if (!user) return Promise.resolve(false)
    const change = { [path]: isHidden(path) }
    if (!pending) saved = { uid: user.id, tabs: account }
    publish(user.id, { ...account, ...change })
    return save(change)
  }
  return { isHidden, toggle }
}
