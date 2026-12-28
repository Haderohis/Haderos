import { supabase } from './supabase'
import { rankValue } from './ranked'
import { partnerIdOf } from './duo'

// Challenge à deux (Valorant seulement pour le moment, demande utilisateur 2026-12-27) : supabase/valorant_duo.sql.
// Un seul objectif et un rang visé commun ; chacun a son compte Riot, son rang de départ et ses parties.
// Compte du créateur : racine de goal.config. Compte de la 2e personne : goal.config.duo.
// Elle a un compte Haderos (goal.partner_id), ou elle est ajoutée avec son seul tag Riot (config.duo.guest,
// demande utilisateur 2026-12-28) : ses parties sont alors chez le créateur, avec ranked_games.guest.

export const canDuo = (kind) => kind === 'valorant_challenge'

export const GUEST = 'guest'
export const hasGuest = (goal) => canDuo(goal.kind) && !goal.partner_id && !!goal.config?.duo?.guest
/** L'autre personne : son id, GUEST si elle n'a pas de compte Haderos, ou null si l'objectif est seul. */
export const otherOf = (goal, userId) =>
  !canDuo(goal.kind) ? null : goal.partner_id ? partnerIdOf(goal, userId) : hasGuest(goal) ? GUEST : null
/** À qui est une partie (même valeurs que otherOf). */
export const playerOf = (game) => (game.guest ? GUEST : game.user_id)
/** « Pseudo#TAG » → { riot_name, riot_tag }, ou null si c'est incomplet. */
export function parseRiotId(text) {
  const i = text.lastIndexOf('#')
  const riot_name = text.slice(0, i).trim(), riot_tag = text.slice(i + 1).trim()
  return i > 0 && riot_name && riot_tag ? { riot_name, riot_tag } : null
}

/** L'objectif vu du côté d'une personne : même forme qu'un objectif seul, donc mêmes calculs (rankedStats). */
export function sideOf(goal, personId) {
  if (personId === goal.user_id) return goal
  const duo = goal.config?.duo
  return { ...goal, config: { ...((duo?.guest ? GUEST : duo?.user_id) === personId ? duo : null), target: goal.config?.target } }
}

const MISSING = ['PGRST202', '42883', '42703', 'PGRST204']
export const duoSqlError = (error) =>
  MISSING.includes(error?.code) ? 'Lance (ou relance) d’abord supabase/valorant_duo.sql dans Supabase.' : error?.message ?? 'Une erreur est survenue.'

const call = async (fn, args) => {
  const { data, error } = await supabase.rpc(fn, args)
  if (error) return duoSqlError(error)
  return data ? null : 'Impossible de modifier cet objectif.'
}
/** Ajoute quelqu'un, ou arrête / quitte avec null. Renvoie un texte d'erreur ou null. */
export const setDuoPartner = (goalId, partnerId) => call('set_valorant_partner', { p_goal: goalId, p_partner: partnerId })
/** Compte Riot et rang de départ de la 2e personne. Renvoie un texte d'erreur ou null. */
export const setDuoAccount = (goalId, account) => call('set_valorant_duo_account', { p_goal: goalId, p_account: account })
/** Personne ajoutée avec son seul tag Riot ({ riot_name, riot_tag, region }), retirée avec null. */
export const setDuoGuest = (goalId, account) => call('set_valorant_guest', { p_goal: goalId, p_account: account })

// ── Comparaison ──

const mean = (list, field) => {
  const known = list.filter(g => g[field] != null)
  return known.length ? known.reduce((n, g) => n + g[field], 0) / known.length : null
}
const kdaOf = (g) => (g.kills == null || g.deaths == null ? null : (g.kills + (g.assists ?? 0)) / Math.max(1, g.deaths))
const winRate = (list) => (list.length ? Math.round((list.filter(g => g.result === 'win').length / list.length) * 100) : null)

const DUELS = [
  { key: 'winRate', label: 'Victoires', suffix: ' %' },
  { key: 'kda', label: 'KDA moyen', digits: 2 },
  { key: 'kills', label: 'Kills par partie', digits: 1 },
  { key: 'deaths', label: 'Morts par partie', digits: 1, low: true },
  { key: 'assists', label: 'Assists par partie', digits: 1 },
  { key: 'gained', label: 'gagnés', unit: true, signed: true },
  { key: 'games', label: 'Parties', neutral: true },
]
const round = (v, digits = 0) => (v == null ? null : Math.round(v * 10 ** digits) / 10 ** digits)

/** a, b : résultats de rankedStats pour les deux personnes. */
export function compareSides(def, a, b) {
  const values = (s) => ({
    winRate: s.winRate, kda: s.kda, gained: s.gained, games: s.list.length,
    kills: mean(s.list, 'kills'), deaths: mean(s.list, 'deaths'), assists: mean(s.list, 'assists'),
  })
  const va = values(a), vb = values(b)
  const duels = DUELS.map(d => {
    // Comparés tels qu'affichés : deux chiffres identiques à l'écran = égalité
    const x = round(va[d.key], d.digits), y = round(vb[d.key], d.digits)
    const lead = d.neutral || x == null || y == null || x === y ? null : (x > y) !== !!d.low ? 'a' : 'b'
    return { ...d, label: d.unit ? `${def.unit} ${d.label}` : d.label, a: x, b: y, lead }
  })

  // Parties jouées ensemble : même partie et même résultat (sinon ils étaient l'un contre l'autre)
  const byMatch = new Map(b.list.filter(g => g.match_id).map(g => [g.match_id, g]))
  const pairs = a.list.flatMap(g => {
    const o = g.match_id && byMatch.get(g.match_id)
    return o && o.result === g.result ? [[g, o]] : []
  })
  const shared = new Set(pairs.map(([g]) => g.match_id))
  const best = { a: 0, b: 0 }
  for (const [g, o] of pairs) {
    const x = kdaOf(g), y = kdaOf(o)
    if (x != null && y != null && x !== y) best[x > y ? 'a' : 'b']++
  }
  const together = {
    games: pairs.length,
    wins: pairs.filter(([g]) => g.result === 'win').length,
    winRate: winRate(pairs.map(([g]) => g)),
    aloneA: winRate(a.list.filter(g => !shared.has(g.match_id))),
    aloneB: winRate(b.list.filter(g => !shared.has(g.match_id))),
    best,
  }

  const maps = new Map()
  for (const [who, list] of [['a', a.list], ['b', b.list]]) for (const g of list) {
    const name = g.map?.trim()
    if (!name) continue
    const row = maps.get(name.toLowerCase()) ?? { key: name.toLowerCase(), name, a: [], b: [] }
    row[who].push(g)
    maps.set(row.key, row)
  }
  return {
    duels, together,
    score: { a: duels.filter(d => d.lead === 'a').length, b: duels.filter(d => d.lead === 'b').length },
    gap: a.currentValue != null && b.currentValue != null ? a.currentValue - b.currentValue : null,
    maps: [...maps.values()]
      .map(m => ({ ...m, total: m.a.length + m.b.length, rateA: winRate(m.a), rateB: winRate(m.b), a: m.a.length, b: m.b.length }))
      .sort((x, y) => y.total - x.total),
  }
}

/** Points des deux courbes de rang, placés selon la date → { pts: [{ who, game, x, v }], lo, hi } (x de 0 à 1) */
export function rankCurves(def, a, b) {
  const pts = [['a', a], ['b', b]]
    .flatMap(([who, s]) => s.list.filter(g => g.value != null).map(game => ({ who, game, t: +new Date(game.played_at), v: rankValue(def, game) })))
    .sort((p, q) => p.t - q.t)
  if (!pts.length) return { pts, lo: 0, hi: 0 }
  const from = pts[0].t, span = pts[pts.length - 1].t - from
  const vs = pts.map(p => p.v)
  const lo = Math.max(0, Math.floor((Math.min(...vs) - 10) / 100) * 100)
  return { pts: pts.map(p => ({ ...p, x: span ? (p.t - from) / span : 0.5 })), lo, hi: Math.max(Math.ceil((Math.max(...vs) + 10) / 100) * 100, lo + 200) }
}
