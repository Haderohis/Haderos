// Rangs TFT et calculs de l'objectif « Master TFT ».
// Échelle : chaque tier de Fer à Diamant = 4 divisions × 100 LP ; Maître = 2800 sur l'échelle.

export const TIERS = [
  { key: 'IRON', label: 'Fer' },
  { key: 'BRONZE', label: 'Bronze' },
  { key: 'SILVER', label: 'Argent' },
  { key: 'GOLD', label: 'Or' },
  { key: 'PLATINUM', label: 'Platine' },
  { key: 'EMERALD', label: 'Émeraude' },
  { key: 'DIAMOND', label: 'Diamant' },
  { key: 'MASTER', label: 'Maître' },
  { key: 'GRANDMASTER', label: 'Grand maître' },
  { key: 'CHALLENGER', label: 'Challenger' },
]
export const DIVISIONS = ['IV', 'III', 'II', 'I']
export const REGIONS = [
  { key: 'euw', label: 'EUW' },
  { key: 'eune', label: 'EUNE' },
  { key: 'na', label: 'NA' },
  { key: 'kr', label: 'KR' },
]
export const MASTER_VALUE = 7 * 400

const tierIndex = (t) => Math.max(0, TIERS.findIndex(x => x.key === t))
export const isApex = (t) => tierIndex(t) >= 7

export function ladder(r) {
  if (!r?.tier) return null
  const ti = tierIndex(r.tier)
  const lp = Number(r.lp) || 0
  if (ti >= 7) return MASTER_VALUE + lp
  const d = DIVISIONS.indexOf(r.division ?? 'IV')
  return ti * 400 + Math.max(0, d) * 100 + lp
}

export function rankLabel(r, { lp = true } = {}) {
  if (!r?.tier) return '–'
  const t = TIERS[tierIndex(r.tier)].label
  const base = isApex(r.tier) ? t : `${t} ${r.division ?? 'IV'}`
  return lp ? `${base} · ${r.lp ?? 0} LP` : base
}

// Valeur sur l'échelle → libellé court (ex. pour l'axe du graphique)
export function tierAt(value) {
  if (value >= MASTER_VALUE) return TIERS[7].label
  return TIERS[Math.floor(value / 400)]?.label ?? ''
}

// Parties triées + écart de LP depuis le dernier rang connu.
// Une partie importée de Riot peut ne pas avoir de rang (value = null) : l'écart est alors inconnu,
// et la partie suivante dont le rang est connu porte l'écart cumulé (gap = nombre de parties couvertes).
export function withDeltas(games, start) {
  const sorted = [...games].sort((a, b) => a.played_at.localeCompare(b.played_at))
  let prev = ladder(start)
  let gap = 0
  return sorted.map(g => {
    const v = g.tier ? ladder(g) : null
    gap++
    let delta = null
    if (v != null) {
      if (prev != null) delta = v - prev
      prev = v
      const out = { ...g, value: v, delta, gap }
      gap = 0
      return out
    }
    return { ...g, value: null, delta: null, gap: 0 }
  })
}

export function tftStats(goal, games) {
  const start = goal.config?.start ?? null
  const live = goal.config?.live ?? null
  const list = withDeltas(games, start)
  const lastKnown = [...list].reverse().find(g => g.value != null)
  let current = lastKnown ? { tier: lastKnown.tier, division: lastKnown.division, lp: lastKnown.lp } : start
  if (live?.tier && (!lastKnown || live.at >= lastKnown.played_at)) current = live
  const currentValue = ladder(current)
  const remaining = currentValue != null ? Math.max(0, MASTER_VALUE - currentValue) : null

  // LP par partie sur les 20 dernières : écart entre le premier et le dernier rang connus de la fenêtre
  const win = list.slice(-20)
  const offset = list.length - win.length
  const known = win.map((g, i) => ({ i: offset + i, v: g.value })).filter(x => x.v != null)
  if (offset === 0 && ladder(start) != null) known.unshift({ i: -1, v: ladder(start) })
  let perGame = null
  if (known.length >= 2) {
    const f = known[0], l = known[known.length - 1]
    perGame = (l.v - f.v) / (l.i - f.i)
  }
  const eta = remaining > 0 && perGame > 0 ? Math.ceil(remaining / perGame) : null
  const top4 = list.filter(g => g.placement <= 4).length
  const wins = list.filter(g => g.placement === 1).length
  const avgPlace = list.length ? list.reduce((n, g) => n + g.placement, 0) / list.length : null
  const startValue = ladder(start)
  const gained = currentValue != null && startValue != null ? currentValue - startValue : null
  const toReview = list.filter(g => !g.comment?.trim()).length
  // Série en cours : top 4 d'affilée (positif) ou bot 4 d'affilée (négatif)
  let streak = 0
  for (let i = list.length - 1; i >= 0; i--) {
    const top = list[i].placement <= 4
    if (streak === 0) streak = top ? 1 : -1
    else if (top === streak > 0) streak += top ? 1 : -1
    else break
  }
  return { list, current, currentValue, remaining, perGame, eta, top4, wins, avgPlace, gained, streak, toReview, reached: currentValue != null && currentValue >= MASTER_VALUE }
}

export function tacticsUrl(config) {
  if (!config?.riot_name) return null
  return `https://tactics.tools/player/${config.region || 'euw'}/${encodeURIComponent(config.riot_name)}`
}
