import { teinte } from './palette'
// Détail d'une nuit mesurée par la Fitbit : health_logs.sleep_detail, écrit par la fonction fitbit-sync.
// { bed, wake, asleep, awake, deep?, light?, rem?, wakes?, seg?: 'L12 D30 A2' } (minutes ; phases absentes si non mesurées)

// Du haut vers le bas du graphique d'une nuit. Couleurs vérifiées pour les daltoniens sur fond sombre :
// une phase garde toujours la sienne, et son nom est toujours affiché à côté.
export const PHASES = [
  { key: 'awake', letters: 'AW', label: 'Éveillé', color: teinte('#EE7538') },
  { key: 'rem', letters: 'R', label: 'Paradoxal', color: teinte('#B96AE0') },
  { key: 'light', letters: 'LS', label: 'Léger', color: teinte('#35AEBE') },
  { key: 'deep', letters: 'D', label: 'Profond', color: teinte('#3F6BE8') },
]

export const hasPhases = (detail) => detail?.deep != null

/** Nuit saisie ou corrigée à la main (l'import n'y touche plus). */
export const isManualNight = (log) => log?.sleep_minutes != null && log.sleep_minutes !== log.fitbit_sleep_minutes

/** 'L12 D30' → [{ lane, start, length }] : lane = rang dans PHASES, start et length en minutes depuis le coucher. */
export function nightSegments(detail) {
  let start = 0
  return (detail?.seg ?? '').split(' ').filter(Boolean).map(part => {
    const length = Number(part.slice(1))
    const seg = { lane: PHASES.findIndex(p => p.letters.includes(part[0])), start, length }
    start += length
    return seg
  })
}

/** 'HH:MM' + minutes → 'H:MM' */
export function clockAfter(time, minutes) {
  const [h, m] = time.split(':').map(Number)
  const v = (h * 60 + m + Math.round(minutes)) % (24 * 60)
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`
}

/** 72 → '1 h 12', 48 → '48 min' */
export function shortDuration(min) {
  const v = Math.round(min)
  return v < 60 ? `${v} min` : `${Math.floor(v / 60)} h ${String(v % 60).padStart(2, '0')}`
}

/** Part de chaque phase dans la nuit, éveil compris (%). */
export function phaseShares(detail) {
  const total = PHASES.reduce((a, p) => a + (detail[p.key] ?? 0), 0) || 1
  return PHASES.map(p => ({ ...p, minutes: detail[p.key] ?? 0, pct: ((detail[p.key] ?? 0) / total) * 100 }))
}
