import { useEffect, useRef, useState } from 'react'
import { toDateStr } from './date'

// Dernières données connues, pour afficher un écran tout de suite pendant qu'il se remet à jour.
// Un onglet rouvert repartait de zéro (cartes vides, puis chiffres) à chaque passage.
// - En mémoire par défaut : le temps que l'app reste ouverte.
// - { persist: true } : gardé aussi sur l'appareil, pour l'ouverture de l'app (accueil). Petites données seulement.
// Toujours relancer la requête derrière : ces valeurs ne servent qu'à l'affichage en attendant.
// Lié au compte connecté : tout est effacé à la déconnexion ou au changement de compte.
const KEY = 'tools_last_seen'
let memory = new Map()
let saved = {}
let owner = null
let timer = null

// Identifiant du compte, lu dans la session Supabase (même clé que packages/auth)
function sessionUser() {
  try {
    const key = Object.keys(localStorage).find(k => /^sb-.+-auth-token$/.test(k))
    return JSON.parse(localStorage.getItem(key) ?? 'null')?.user?.id ?? null
  } catch { return null }
}

const pack = (k, v) => (v instanceof Set ? { __set: [...v] } : v)
const unpack = (k, v) => (v && Array.isArray(v.__set) ? new Set(v.__set) : v)

// Les clés datées (« home.today.2026-12-23 ») ne servent que le jour même
const outdated = (key) => { const d = /\.(\d{4}-\d{2}-\d{2})$/.exec(key)?.[1]; return d && d !== toDateStr(new Date()) }

owner = sessionUser()
try {
  const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null', unpack)
  if (owner && kept?.owner === owner) {
    saved = Object.fromEntries(Object.entries(kept.data).filter(([k]) => !outdated(k)))
    memory = new Map(Object.entries(saved))
  } else if (kept) localStorage.removeItem(KEY)
} catch { /* illisible ou stockage refusé : on repart de zéro */ }

/** À appeler à chaque changement de session (App.jsx) : `id` = compte connecté, ou null. */
export function rememberFor(id) {
  if (id === owner) return
  owner = id
  memory = new Map()
  saved = {}
  clearTimeout(timer)
  try { localStorage.removeItem(KEY) } catch { /* stockage refusé */ }
}

export const recall = (key) => memory.get(key)

/** Oublie toutes les clés (en mémoire) qui commencent par `prefix`. */
export function forget(prefix) {
  for (const key of [...memory.keys()]) if (key.startsWith(prefix)) memory.delete(key)
}

export function keep(key, value, { persist = false } = {}) {
  if (!owner) return
  memory.set(key, value)
  if (!persist) return
  saved[key] = value
  clearTimeout(timer)
  timer = setTimeout(() => {
    try { localStorage.setItem(KEY, JSON.stringify({ owner, data: saved }, pack)) } catch { /* quota */ }
  }, 500)
}

/** useState dont la valeur est retrouvée à la prochaine ouverture de l'écran. */
export function useRemembered(key, initial, options) {
  const [value, setValue] = useState(() => recall(key) ?? initial)
  const first = useRef(value)
  useEffect(() => {
    if (value === first.current) return
    first.current = undefined
    keep(key, value, options)
  }, [value]) // eslint-disable-line react-hooks/exhaustive-deps
  return [value, setValue]
}
