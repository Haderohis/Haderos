// Rangs TFT et calculs de l'objectif « Challenge TFT » (kind tft_master : monter jusqu'au rang choisi).
// Échelle : chaque tier de Fer à Diamant = 4 divisions × 100 LP ; Master = 2800 sur l'échelle.

export const TIERS = [
  { key: 'IRON', label: 'Fer' },
  { key: 'BRONZE', label: 'Bronze' },
  { key: 'SILVER', label: 'Argent' },
  { key: 'GOLD', label: 'Or' },
  { key: 'PLATINUM', label: 'Platine' },
  { key: 'EMERALD', label: 'Émeraude' },
  { key: 'DIAMOND', label: 'Diamant' },
  { key: 'MASTER', label: 'Master' },
  { key: 'GRANDMASTER', label: 'Grandmaster' },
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

export const tierIndex = (t) => Math.max(0, TIERS.findIndex(x => x.key === t))
export const isApex = (t) => tierIndex(t) >= 7

// Rang visé (config.target). Ancien format : une simple chaîne ('MASTER').
// Grandmaster / Challenger n'ont pas de seuil fixe : on vise un nombre de LP (au-dessus de Master).
export const APEX_TARGET_LP = { GRANDMASTER: 600, CHALLENGER: 1000 }
export const DEFAULT_TARGET = { tier: 'MASTER', division: null, lp: 0 }
export function targetOf(goal) {
  const t = goal?.config?.target
  if (!t) return DEFAULT_TARGET
  if (typeof t === 'string') return { tier: t, division: null, lp: APEX_TARGET_LP[t] ?? 0 }
  return { tier: t.tier, division: isApex(t.tier) ? null : (t.division ?? 'IV'), lp: t.tier === 'MASTER' || !isApex(t.tier) ? 0 : (Number(t.lp) || 0) }
}
export function targetValue(t) {
  if (!t?.tier) return MASTER_VALUE
  return ladder({ ...t, lp: isApex(t.tier) && t.tier !== 'MASTER' ? t.lp : 0 })
}
export function targetLabel(t) {
  if (!t?.tier) return 'Master'
  return rankLabel(t, { lp: false })
}
// Ancien nom du type : l'objectif s'appelait « Master TFT » avant de devenir « Challenge TFT »
export const goalTitle = (goal) => (goal?.title === 'Master TFT' ? 'Challenge TFT' : goal?.title)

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

// Couleurs des emblèmes de rang (dégradé clair → foncé)
export const TIER_COLORS = {
  IRON: ['#B9B4AC', '#5E5A55'],
  BRONZE: ['#E3A57A', '#7A4528'],
  SILVER: ['#E6EEF3', '#7D8D99'],
  GOLD: ['#F6DC8A', '#A87A22'],
  PLATINUM: ['#8FEADB', '#1F7F74'],
  EMERALD: ['#86F0B4', '#13814A'],
  DIAMOND: ['#BCC6FF', '#4453C2'],
  MASTER: ['#EBB8FF', '#8A3FC4'],
  GRANDMASTER: ['#FFA0A0', '#B3242E'],
  CHALLENGER: ['#9FE3F7', '#E3A83A'],
}

// Chaque set TFT remet le classement à zéro. config.set_start (ISO) = début du set en cours :
// les parties d'avant ne comptent plus pour l'objectif (gardées dans « Sets précédents »).
export const setStartOf = (goal) => goal.config?.set_start ?? null
export function currentSetGames(goal, games) {
  const from = setStartOf(goal)
  return from ? games.filter(g => g.played_at >= from) : games
}
// Sets terminés : config.past_sets = [{ number, from, to, final }]
export function pastSets(goal, games) {
  return (goal.config?.past_sets ?? []).map(p => {
    const list = games.filter(g => (!p.from || g.played_at >= p.from) && g.played_at < p.to)
    const top4 = list.filter(g => g.placement <= 4).length
    return { ...p, games: list.length, top4Rate: list.length ? Math.round((top4 / list.length) * 100) : null }
  }).reverse()
}
// Rang au début d'un nouveau set : tout le monde repart de Fer IV
export const SET_RESET_RANK = { tier: 'IRON', division: 'IV', lp: 0 }

// Champions les plus joués (parties importées de Riot : tft_games.units)
export function championStats(list) {
  const map = new Map()
  for (const g of list) {
    for (const u of g.units ?? []) {
      const k = u.id
      if (!k) continue
      const e = map.get(k) ?? { id: k, games: 0, placeSum: 0, top4: 0 }
      e.games++; e.placeSum += g.placement; if (g.placement <= 4) e.top4++
      map.set(k, e)
    }
  }
  return [...map.values()].map(e => ({ ...e, avg: e.placeSum / e.games })).sort((a, b) => b.games - a.games || a.avg - b.avg)
}

export function tftStats(goal, allGames) {
  const games = currentSetGames(goal, allGames)
  const start = goal.config?.start ?? null
  const setFrom = setStartOf(goal)
  const rawLive = goal.config?.live ?? null
  const live = rawLive && (!setFrom || !rawLive.at || rawLive.at >= setFrom) ? rawLive : null
  const list = withDeltas(games, start)
  const lastKnown = [...list].reverse().find(g => g.value != null)
  let current = lastKnown ? { tier: lastKnown.tier, division: lastKnown.division, lp: lastKnown.lp } : start
  if (live?.tier && (!lastKnown || live.at >= lastKnown.played_at)) current = live
  const currentValue = ladder(current)
  const target = targetOf(goal)
  const goalValue = targetValue(target)
  const remaining = currentValue != null ? Math.max(0, goalValue - currentValue) : null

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
  return { list, current, currentValue, remaining, perGame, eta, top4, wins, avgPlace, gained, streak, toReview, target, goalValue, reached: currentValue != null && currentValue >= goalValue }
}

export function tacticsUrl(config) {
  if (!config?.riot_name) return null
  return `https://tactics.tools/player/${config.region || 'euw'}/${encodeURIComponent(config.riot_name)}`
}
