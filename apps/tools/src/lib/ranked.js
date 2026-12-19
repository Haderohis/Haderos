// Objectifs « Challenge LoL » et « Challenge Valorant » : même principe que Challenge TFT
// (rang de départ → rang visé, une review obligatoire par partie), avec le classement propre à chaque jeu.
// Échelle : chaque tier à divisions = nb de divisions × 100 points ; les rangs « apex » (Master+ sur LoL,
// Radiant sur Valorant) partagent une même base et ne se distinguent que par les points au-dessus.

const LOL_TIERS = [
  { key: 'IRON', label: 'Fer', colors: ['#B9B4AC', '#5E5A55'] },
  { key: 'BRONZE', label: 'Bronze', colors: ['#E3A57A', '#7A4528'] },
  { key: 'SILVER', label: 'Argent', colors: ['#E6EEF3', '#7D8D99'] },
  { key: 'GOLD', label: 'Or', colors: ['#F6DC8A', '#A87A22'] },
  { key: 'PLATINUM', label: 'Platine', colors: ['#8FEADB', '#1F7F74'] },
  { key: 'EMERALD', label: 'Émeraude', colors: ['#86F0B4', '#13814A'] },
  { key: 'DIAMOND', label: 'Diamant', colors: ['#BCC6FF', '#4453C2'] },
  { key: 'MASTER', label: 'Master', colors: ['#EBB8FF', '#8A3FC4'], apex: true },
  { key: 'GRANDMASTER', label: 'Grandmaster', colors: ['#FFA0A0', '#B3242E'], apex: true, targetLp: 300 },
  { key: 'CHALLENGER', label: 'Challenger', colors: ['#9FE3F7', '#E3A83A'], apex: true, targetLp: 800 },
]

const VALORANT_TIERS = [
  { key: 'IRON', label: 'Fer', colors: ['#B9B4AC', '#5E5A55'] },
  { key: 'BRONZE', label: 'Bronze', colors: ['#E3A57A', '#7A4528'] },
  { key: 'SILVER', label: 'Argent', colors: ['#E6EEF3', '#7D8D99'] },
  { key: 'GOLD', label: 'Or', colors: ['#F6DC8A', '#A87A22'] },
  { key: 'PLATINUM', label: 'Platine', colors: ['#8FD8EA', '#2A7F93'] },
  { key: 'DIAMOND', label: 'Diamant', colors: ['#E3B5FF', '#8A4FC4'] },
  { key: 'ASCENDANT', label: 'Ascendant', colors: ['#8FF0B0', '#1E8A4E'] },
  { key: 'IMMORTAL', label: 'Immortel', colors: ['#FF9AA8', '#B3243E'] },
  { key: 'RADIANT', label: 'Radiant', colors: ['#FFF4C2', '#D9A93A'], apex: true },
]

export const RANKED = {
  lol_challenge: {
    kind: 'lol_challenge', game: 'lol', title: 'Challenge LoL', name: 'League of Legends',
    text: 'Monter jusqu’au rang de ton choix en classée sur League of Legends, avec une review de chaque partie.',
    unit: 'LP', tiers: LOL_TIERS, divisions: ['IV', 'III', 'II', 'I'],
    defaultStart: { tier: 'GOLD', division: 'IV', lp: 0 }, defaultTarget: { tier: 'EMERALD', division: 'IV', lp: 0 },
    pickLabel: 'Champion', pickPlaceholder: 'Ex. Ahri, Lee Sin…',
    roles: [{ key: 'top', label: 'Top' }, { key: 'jungle', label: 'Jungle' }, { key: 'mid', label: 'Mid' }, { key: 'adc', label: 'ADC' }, { key: 'support', label: 'Support' }],
    regions: [{ key: 'euw', label: 'EUW' }, { key: 'eune', label: 'EUNE' }, { key: 'na', label: 'NA' }, { key: 'kr', label: 'KR' }],
    link: (c) => c?.riot_name ? `https://www.op.gg/summoners/${c.region || 'euw'}/${encodeURIComponent(c.riot_name)}${c.riot_tag ? '-' + encodeURIComponent(c.riot_tag) : ''}` : null,
    linkLabel: 'Voir sur op.gg',
    sync: 'lol-sync', // Edge Function d'import des parties (clé Riot RIOT_API_KEY)
    syncKey: 'RIOT_API_KEY',
    draws: false,
  },
  valorant_challenge: {
    kind: 'valorant_challenge', game: 'valorant', title: 'Challenge Valorant', name: 'Valorant',
    text: 'Monter jusqu’au rang de ton choix en compétition sur Valorant, avec une review de chaque partie.',
    unit: 'RR', tiers: VALORANT_TIERS, divisions: ['1', '2', '3'],
    defaultStart: { tier: 'SILVER', division: '1', lp: 0 }, defaultTarget: { tier: 'PLATINUM', division: '1', lp: 0 },
    pickLabel: 'Agent', pickPlaceholder: 'Ex. Jett, Sova…',
    mapLabel: 'Carte', mapPlaceholder: 'Ex. Ascent, Bind…',
    regions: [{ key: 'eu', label: 'EU' }, { key: 'na', label: 'NA' }, { key: 'ap', label: 'AP' }, { key: 'kr', label: 'KR' }],
    link: (c) => c?.riot_name && c?.riot_tag ? `https://tracker.gg/valorant/profile/riot/${encodeURIComponent(c.riot_name + '#' + c.riot_tag)}/overview` : null,
    linkLabel: 'Voir sur tracker.gg',
    sync: 'valorant-sync', // Edge Function via l'API non officielle HenrikDev (secret HENRIKDEV_API_KEY)
    syncKey: 'HENRIKDEV_API_KEY',
    draws: true,
  },
}
export const RANKED_KINDS = Object.keys(RANKED)
export const isRankedKind = (k) => k in RANKED

export const tierIdx = (def, t) => Math.max(0, def.tiers.findIndex(x => x.key === t))
export const tierDef = (def, t) => def.tiers[tierIdx(def, t)]
export const isApexTier = (def, t) => !!tierDef(def, t)?.apex
const firstApex = (def) => def.tiers.findIndex(t => t.apex)
const tierSpan = (def) => def.divisions.length * 100
export const apexBase = (def) => firstApex(def) * tierSpan(def)

// Rang → valeur sur l'échelle
export function rankValue(def, r) {
  if (!r?.tier) return null
  const ti = tierIdx(def, r.tier)
  const lp = Number(r.lp) || 0
  if (def.tiers[ti].apex) return apexBase(def) + lp
  const d = def.divisions.indexOf(r.division ?? def.divisions[0])
  return ti * tierSpan(def) + Math.max(0, d) * 100 + lp
}

export function rankName(def, r, { lp = true } = {}) {
  if (!r?.tier) return '–'
  const t = tierDef(def, r.tier)
  const base = t.apex ? t.label : `${t.label} ${r.division ?? def.divisions[0]}`
  return lp ? `${base} · ${r.lp ?? 0} ${def.unit}` : base
}

// Rang visé : les rangs apex au-delà du premier n'ont pas de seuil fixe → points visés (target.lp)
export function targetFor(def, goal) {
  const t = goal?.config?.target
  if (!t?.tier) return def.defaultTarget
  const td = tierDef(def, t.tier)
  const fixed = !td.apex || tierIdx(def, t.tier) === firstApex(def)
  return { tier: t.tier, division: td.apex ? null : (t.division ?? def.divisions[0]), lp: fixed ? 0 : (Number(t.lp) || 0) }
}
export const targetName = (def, t) => rankName(def, t, { lp: false })
export function targetPoints(def, t) {
  const td = tierDef(def, t.tier)
  const fixed = !td.apex || tierIdx(def, t.tier) === firstApex(def)
  return rankValue(def, { ...t, lp: fixed ? 0 : t.lp })
}
export const needsTargetLp = (def, tier) => isApexTier(def, tier) && tierIdx(def, tier) !== firstApex(def)

export function rankedStats(def, goal, games) {
  const start = goal.config?.start ?? null
  const sorted = [...games].sort((a, b) => a.played_at.localeCompare(b.played_at))
  // Une partie importée de Riot peut ne pas avoir de rang : l'écart est alors porté par la suivante qui en a un
  let prev = rankValue(def, start)
  const list = sorted.map(g => {
    const v = g.tier ? rankValue(def, g) : null
    const delta = prev != null && v != null ? v - prev : null
    if (v != null) prev = v
    return { ...g, value: v, delta }
  })
  const lastKnown = [...list].reverse().find(g => g.value != null)
  let current = lastKnown ? { tier: lastKnown.tier, division: lastKnown.division, lp: lastKnown.lp } : start
  // Rang actuel lu par la synchro Riot (config.live), s'il est plus récent que la dernière partie classée connue
  const live = goal.config?.live
  if (live?.tier && (!lastKnown || (live.at ?? '') >= lastKnown.played_at)) current = live
  const currentValue = rankValue(def, current)
  const target = targetFor(def, goal)
  const goalValue = targetPoints(def, target)
  const remaining = currentValue != null ? Math.max(0, goalValue - currentValue) : null

  // Points par partie sur les 20 dernières : écart entre le premier et le dernier rang connus de la fenêtre
  const win = list.slice(-20)
  const offset = list.length - win.length
  const known = win.map((g, i) => ({ i: offset + i, v: g.value })).filter(x => x.v != null)
  if (offset === 0 && rankValue(def, start) != null) known.unshift({ i: -1, v: rankValue(def, start) })
  let perGame = null
  if (known.length >= 2) {
    const f = known[0], l = known[known.length - 1]
    perGame = (l.v - f.v) / (l.i - f.i)
  }
  const eta = remaining > 0 && perGame > 0 ? Math.ceil(remaining / perGame) : null
  const wins = list.filter(g => g.result === 'win').length
  const losses = list.filter(g => g.result === 'loss').length
  const startValue = rankValue(def, start)
  const gained = currentValue != null && startValue != null ? currentValue - startValue : null
  let streak = 0
  for (let i = list.length - 1; i >= 0; i--) {
    const r = list[i].result
    if (r === 'draw') break
    const w = r === 'win'
    if (streak === 0) streak = w ? 1 : -1
    else if (w === streak > 0) streak += w ? 1 : -1
    else break
  }
  const withKda = list.filter(g => g.kills != null && g.deaths != null)
  const kda = withKda.length
    ? withKda.reduce((n, g) => n + ((g.kills ?? 0) + (g.assists ?? 0)) / Math.max(1, g.deaths ?? 0), 0) / withKda.length
    : null
  // Champions / agents les plus joués
  const picks = new Map()
  for (const g of list) {
    const k = g.pick?.trim()
    if (!k) continue
    const e = picks.get(k.toLowerCase()) ?? { name: k, games: 0, wins: 0 }
    e.games++; if (g.result === 'win') e.wins++
    picks.set(k.toLowerCase(), e)
  }
  const topPicks = [...picks.values()].sort((a, b) => b.games - a.games || b.wins - a.wins).slice(0, 5)
  return {
    list, current, currentValue, target, goalValue, remaining, perGame, eta, wins, losses,
    winRate: list.length ? Math.round((wins / list.length) * 100) : null,
    gained, streak, kda, topPicks, toReview: list.filter(g => !g.comment?.trim()).length,
    reached: currentValue != null && currentValue >= goalValue,
  }
}

// Valeurs déjà saisies (autocomplétion), les plus fréquentes d'abord
export function pastValues(games, field) {
  const m = new Map()
  for (const g of games) {
    const v = g[field]?.trim()
    if (v) m.set(v, (m.get(v) ?? 0) + 1)
  }
  return [...m.entries()].sort((a, b) => b[1] - a[1]).map(([v]) => v)
}
