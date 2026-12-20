import { supabase } from './supabase'
import { toDateStr } from './date'
import { addDays } from './health'

/**
 * Streak en jours : du premier au dernier jour de sport (séance finie) de la série en cours.
 * Un jour de récup n'est PAS un jour de sport et ne fait pas monter le compteur (demandes utilisateur
 * 2026-12-20) : il compte comme un jour vide, 3 jours d'affilée sans sport et la série retombe à 0.
 * La journée en cours n'est pas encore comptée comme vide : au 3e jour sans sport la série tient
 * toujours, avec une alerte (`streakAtRisk`), et elle tombe à 0 le lendemain.
 * Utilisé par la carte Sport de l'accueil, l'onglet Sport et la modale de fin de séance (StreakModal).
 */
export const STREAK_BREAK_DAYS = 3

export function computeDayStreak(isSport, today) {
  let gap = 0
  let firstSport = null // jour de sport le plus ancien de la série (en jours avant aujourd'hui)
  let lastActive = null // jour de sport le plus récent
  for (let i = 0; i < 400; i++) {
    const ds = toDateStr(addDays(today, -i))
    if (isSport(ds)) {
      if (lastActive == null) lastActive = i
      firstSport = i
      gap = 0
      continue
    }
    if (i === 0) continue // journée en cours : pas encore un jour vide
    if (++gap >= STREAK_BREAK_DAYS) break
  }
  return firstSport == null ? 0 : firstSport - lastActive + 1
}

// 3e jour sans sport (récup comprise) : si pas de séance aujourd'hui, la série retombe à 0 demain.
export function streakAtRisk(isSport, today) {
  for (let i = 0; i < STREAK_BREAK_DAYS; i++) if (isSport(toDateStr(addDays(today, -i)))) return false
  return computeDayStreak(isSport, today) > 0
}

// Série actuelle + alerte (onglet Sport)
export async function fetchStreakStatus(userId, day = new Date()) {
  const { sport } = await fetchActiveDays(userId, day)
  const isSport = ds => sport.has(ds)
  return { streak: computeDayStreak(isSport, day), atRisk: streakAtRisk(isSport, day) }
}

async function fetchActiveDays(userId, day) {
  const [{ data: sessions }, { data: rec }] = await Promise.all([
    supabase.from('sport_sessions').select('session_date, sport_exercises(id, sport_sets(id))')
      .eq('user_id', userId).gte('session_date', toDateStr(addDays(day, -400))),
    supabase.from('health_logs').select('log_date')
      .eq('user_id', userId).eq('is_recovery', true).gte('log_date', toDateStr(addDays(day, -400))),
  ])
  return {
    sport: new Set((sessions ?? []).filter(isCompleteSession).map(s => s.session_date)),
    rest: new Set((rec ?? []).map(r => r.log_date)),
  }
}

export const isCompleteSession = s => (s.sport_exercises ?? []).length > 0 && s.sport_exercises.every(e => (e.sport_sets ?? []).length > 0)

// Streak avant et après la journée donnée (pour l'animation « +1 jour »)
export async function fetchStreakChange(userId, day = new Date()) {
  const dayStr = toDateStr(day)
  const { sport } = await fetchActiveDays(userId, day)
  const after = computeDayStreak(ds => ds === dayStr || sport.has(ds), day)
  const before = computeDayStreak(ds => ds !== dayStr && sport.has(ds), addDays(day, -1))
  return { before, after }
}
