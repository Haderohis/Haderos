import { useSyncExternalStore } from 'react'
import { supabase } from './supabase'

// Objectifs désactivés (demande utilisateur 2026-12-24) : grisés, en dernier, et fermés tant qu'on ne les réactive pas.
// Gardé dans le compte (user_metadata.goals_off = liste d'ids), pas dans goals.config : la synchro Riot réécrit
// `config` en entier et effacerait le choix. Et pour un objectif à deux, chacun ne désactive que chez lui.
let known = null // { uid, ids } : dernière réponse du serveur, plus à jour que la session de cet appareil
let writes = 0
const listeners = new Set()
const NONE = []

const publish = (uid, ids) => { known = { uid, ids }; listeners.forEach(l => l()) }
const subscribe = (l) => { listeners.add(l); return () => listeners.delete(l) }
const idsOf = (user) => user?.user_metadata?.goals_off ?? NONE

export const goalsOff = (user) => (user && known?.uid === user.id ? known.ids : idsOf(user))
export const useGoalsOff = (user) => useSyncExternalStore(subscribe, () => goalsOff(user))

/** Relit le choix sur le serveur (fait sur un autre appareil). Sans réseau, on garde ce qu'on sait. */
export async function refreshGoalsOff() {
  const before = writes
  const { data } = await supabase.auth.getUser().catch(() => ({ data: null }))
  if (data?.user && before === writes) publish(data.user.id, idsOf(data.user))
}

/** Désactive (`off` = true) ou réactive un objectif. Renvoie true si c'est enregistré. */
export async function setGoalOff(goalId, off) {
  try {
    const { data, error } = await supabase.auth.getUser()
    if (error) return false
    const ids = idsOf(data.user).filter(id => id !== goalId)
    if (off) ids.push(goalId)
    const saved = await supabase.auth.updateUser({ data: { goals_off: ids } })
    if (saved.error) return false
    writes++
    publish(data.user.id, ids)
    return true
  } catch { return false }
}
