import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { keep, recall } from '../lib/remember'

// Profil de l'utilisateur connecté, chargé une seule fois et partagé entre les composants
// (accueil, menu, calendrier… le demandaient chacun de leur côté).
const cache = new Map() // user id → Promise<profile | null>
const watchers = new Set() // composants affichés, prévenus d'une modification

function loadProfile(id) {
  if (!cache.has(id)) {
    const p = supabase
      .from('profiles')
      .select('first_name, last_name, display_name')
      .eq('id', id)
      .single()
      .then(({ data }) => data ?? null)
    p.then((data) => { if (!data) cache.delete(id) }, () => cache.delete(id)) // réessayer plus tard
    cache.set(id, p)
  }
  return cache.get(id)
}

/** À appeler après une modification du profil (Paramètres) pour que les autres écrans la voient. */
export function setCachedProfile(id, profile) {
  cache.set(id, Promise.resolve(profile))
  keep('profile', profile, { persist: true })
  watchers.forEach(set => set(profile))
}

export function useProfile(user) {
  const id = user?.id
  const [profile, setProfile] = useState(() => recall('profile') ?? null) // connu tout de suite : le prénom n'arrive pas après coup

  useEffect(() => {
    if (!id) return
    let alive = true
    watchers.add(setProfile)
    loadProfile(id).then((data) => { if (!alive || !data) return; setProfile(data); keep('profile', data, { persist: true }) })
    return () => { alive = false; watchers.delete(setProfile) }
  }, [id])

  return profile
}
