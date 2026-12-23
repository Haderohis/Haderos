import { supabase } from './supabase'

// Chrono et pouls d'une séance : sport_sessions.started_at / ended_at (horodatages) et
// hr = { avg, max, min, step, bpm: [128, null, …] }, écrit par la fonction fitbit-sync (un point toutes les `step` secondes).

const STALE = 8 * 3600_000 // sans activité depuis plus longtemps : séance oubliée

/** Secondes écoulées (jusqu'à maintenant si la séance est en cours). */
export function sessionSeconds(s, now = Date.now()) {
  if (!s?.started_at) return null
  return Math.max(0, Math.round(((s.ended_at ? Date.parse(s.ended_at) : now) - Date.parse(s.started_at)) / 1000))
}

/** 754 → '12:34', 4354 → '1:12:34' */
export function fmtChrono(sec) {
  const p = (n) => String(n).padStart(2, '0')
  const h = Math.floor(sec / 3600)
  return `${h ? `${h}:` : ''}${h ? p(Math.floor((sec % 3600) / 60)) : p(Math.floor(sec / 60))}:${p(sec % 60)}`
}

/** 'HH:MM' local */
export const clockOf = (t) => new Date(t).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })

/** 'aujourd’hui à 10:31', 'hier à 22:04', 'le 18 déc à 9:12' */
export function whenText(iso) {
  const d = new Date(iso), y = new Date()
  y.setDate(y.getDate() - 1)
  const day = d.toDateString() === new Date().toDateString() ? 'aujourd’hui'
    : d.toDateString() === y.toDateString() ? 'hier'
    : `le ${d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '')}`
  return `${day} à ${clockOf(iso)}`
}

/** Pouls des dernières 24 h (réponse de fitbit-sync) sous la même forme qu'une séance, pour les mêmes courbes. */
export const heartDay = (latest) => (latest?.points ? { id: 'day', started_at: latest.start, ended_at: latest.end, hr: { step: latest.step, bpm: latest.points } } : null)

/** Dernier pouls hors séance { at, bpm }, considéré comme le pouls au repos (demande utilisateur). `windows` : séances récentes. */
export function restPulse(latest, windows = []) {
  if (!latest?.at) return null
  const inSport = (t) => windows.some(s => t >= Date.parse(s.started_at) && t <= (s.ended_at ? Date.parse(s.ended_at) : Infinity))
  if (!inSport(Date.parse(latest.at))) return { at: latest.at, bpm: latest.bpm }
  const start = Date.parse(latest.start)
  for (let i = (latest.points?.length ?? 0) - 1; i >= 0; i--) {
    const t = start + i * latest.step * 1000
    // Tranche entière hors séance
    if (latest.points[i] != null && !inSport(t) && !inSport(t + latest.step * 1000)) return { at: new Date(t).toISOString(), bpm: latest.points[i] }
  }
  return null
}

const LABELS = { pectoraux: 'Pectoraux', biceps: 'Biceps', triceps: 'Triceps', dos: 'Dos', jambes: 'Jambes', epaules: 'Épaules', abdos: 'Abdos' }
/** Muscles travaillés : 'Pectoraux · Triceps · Cardio' */
export function sessionName(exercises) {
  const names = (exercises ?? []).map(e => (e.type === 'cardio' ? 'Cardio' : LABELS[e.muscle])).filter(Boolean)
  return [...new Set(names)].join(' · ') || 'Séance'
}

/** Courbe allégée : au plus `max` points { sec, bpm } (moyenne de chaque tranche, trous sautés). */
export function heartPoints(hr, max = 60) {
  const bpm = hr?.bpm ?? []
  const size = Math.max(1, Math.ceil(bpm.length / max))
  const out = []
  for (let i = 0; i < bpm.length; i += size) {
    const vals = bpm.slice(i, i + size).filter(v => v != null)
    if (vals.length) out.push({ sec: (i + Math.min(size, bpm.length - i) / 2) * hr.step, bpm: vals.reduce((a, b) => a + b, 0) / vals.length })
  }
  return out
}

/**
 * Séances jamais terminées : fermées à leur dernière série validée, ou remises à zéro si aucune série n'a été faite.
 * Renvoie true si quelque chose a changé.
 */
export async function closeForgottenSessions(userId) {
  const { data } = await supabase.from('sport_sessions')
    .select('id, started_at, sport_exercises(sport_sets(created_at))')
    .eq('user_id', userId).not('started_at', 'is', null).is('ended_at', null)
  let changed = false
  for (const s of data ?? []) { // data null = colonnes pas encore créées
    const start = Date.parse(s.started_at)
    const sets = (s.sport_exercises ?? []).flatMap(e => e.sport_sets ?? []).map(x => Date.parse(x.created_at)).filter(t => t > start)
    const last = Math.max(start, ...sets)
    if (Date.now() - last < STALE) continue
    await supabase.from('sport_sessions')
      .update(sets.length ? { ended_at: new Date(last).toISOString() } : { started_at: null }).eq('id', s.id)
    changed = true
  }
  return changed
}
