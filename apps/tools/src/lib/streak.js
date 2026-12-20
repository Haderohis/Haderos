import { supabase } from './supabase'
import { toDateStr } from './date'
import { addDays } from './health'

/**
 * Streak en jours : du premier au dernier jour actif de la série en cours.
 * Un jour « actif » = séance de sport finie (chaque exercice a ≥ 1 série) ou jour de récup déclaré.
 * La série se casse dès qu'il y a 3 jours d'affilée sans jour actif. Aujourd'hui n'est pas encore
 * compté comme vide tant qu'il n'est pas fini : au 3e jour sans sport la série tient toujours,
 * avec une alerte (`streakAtRisk`), et elle tombe à 0 le lendemain.
 * Utilisé par la carte Sport de l'accueil et la modale de fin de séance (StreakModal).
 */
export const STREAK_BREAK_DAYS = 3

export function computeDayStreak(isActive, today) {
  let gap = 0
  let firstActive = null // jour actif le plus ancien de la série (en jours avant aujourd'hui)
  let lastActive = null  // jour actif le plus récent
  for (let i = 0; i < 400; i++) {
    const ds = toDateStr(addDays(today, -i))
    if (isActive(ds)) {
      if (lastActive == null) lastActive = i
      firstActive = i
      gap = 0
    } else if (i === 0) continue // journée en cours : pas encore un jour vide
    else if (++gap >= STREAK_BREAK_DAYS) break
  }
  // On compte du premier au dernier jour actif : aujourd'hui ne compte
  // qu'une fois la séance (ou la récup) faite.
  return firstActive == null ? 0 : firstActive - lastActive + 1
}

// 3e jour sans sport : si rien n'est fait aujourd'hui, la série retombe à 0 demain.
export function streakAtRisk(isActive, today) {
  if (isActive(toDateStr(today))) return false
  for (let i = 1; i < STREAK_BREAK_DAYS; i++) if (isActive(toDateStr(addDays(today, -i)))) return false
  return computeDayStreak(isActive, today) > 0
}

// Série actuelle + alerte (onglet Sport)
export async function fetchStreakStatus(userId, day = new Date()) {
  const active = await fetchActiveDays(userId, day)
  const isActive = ds => active.has(ds)
  return { streak: computeDayStreak(isActive, day), atRisk: streakAtRisk(isActive, day) }
}

async function fetchActiveDays(userId, day) {
  const [{ data: sessions }, { data: rec }] = await Promise.all([
    supabase.from('sport_sessions').select('session_date, sport_exercises(id, sport_sets(id))')
      .eq('user_id', userId).gte('session_date', toDateStr(addDays(day, -400))),
    supabase.from('health_logs').select('log_date')
      .eq('user_id', userId).eq('is_recovery', true).gte('log_date', toDateStr(addDays(day, -400))),
  ])
  return new Set([
    ...(sessions ?? []).filter(isCompleteSession).map(s => s.session_date),
    ...(rec ?? []).map(r => r.log_date),
  ])
}

export const isCompleteSession = s => (s.sport_exercises ?? []).length > 0 && s.sport_exercises.every(e => (e.sport_sets ?? []).length > 0)

// Streak avant et après la journée donnée (pour l'animation « +1 jour »)
export async function fetchStreakChange(userId, day = new Date()) {
  const dayStr = toDateStr(day)
  const active = await fetchActiveDays(userId, day)
  const after = computeDayStreak(ds => ds === dayStr || active.has(ds), day)
  const before = computeDayStreak(ds => ds !== dayStr && active.has(ds), addDays(day, -1))
  return { before, after }
}
