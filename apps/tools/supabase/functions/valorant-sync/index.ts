// Supabase Edge Function « valorant-sync » : importe les parties compétitives d'un objectif Challenge Valorant.
// Passe par l'API non officielle HenrikDev (api.henrikdev.xyz) : l'API Valorant de Riot n'est pas ouverte
// aux clés de développeur. Clé lue dans le secret HENRIKDEV_API_KEY (jamais dans le code ni dans l'app).
// Appel depuis l'app : supabase.functions.invoke('valorant-sync', { body: { goal_id } })
// À deux (supabase/valorant_duo.sql) : importe les parties des deux personnes, que l'une ou l'autre l'appelle ;
// le résultat de l'autre personne est dans « duo ».
// Réponse toujours en 200 : { imported, live, duo? } ou { error: 'no_key' | 'key_invalid' | 'account_not_found' | 'rate_limited' | ... }
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } })
const API = 'https://api.henrikdev.xyz/valorant'
const TIERS = ['IRON', 'BRONZE', 'SILVER', 'GOLD', 'PLATINUM', 'DIAMOND', 'ASCENDANT', 'IMMORTAL', 'RADIANT']

// Kills par arme, dans ranked_games.details (migration ranked_games_details.sql)
function detailsOf(m: any, me: any) {
  const count = new Map<string, number>()
  for (const k of m?.kills ?? []) {
    if (k.killer?.puuid !== me?.puuid || k.victim?.puuid === me?.puuid || !k.weapon?.name) continue
    count.set(k.weapon.name, (count.get(k.weapon.name) ?? 0) + 1)
  }
  return { weapons: [...count].map(([name, kills]) => ({ name, kills })) }
}

class ApiError extends Error { constructor(public status: number) { super(`henrikdev ${status}`) } }

// « Gold 2 » → { tier: 'GOLD', division: '2' } ; « Radiant » → { tier: 'RADIANT', division: null } ; « Unrated » → null
function parseTier(name?: string | null) {
  if (!name) return null
  const [word, num] = String(name).trim().split(/\s+/)
  const tier = word?.toUpperCase()
  if (!TIERS.includes(tier)) return null
  return { tier, division: tier === 'RADIANT' ? null : (num && ['1', '2', '3'].includes(num) ? num : '1') }
}

type Account = { riot_name?: string; riot_tag?: string; region?: string }
// guest : personne sans compte Haderos, ses parties sont rangées chez le créateur (ranked_games.guest)
type Side = { userId: string; account: Account; since: string; guest?: boolean }

/** Erreur rendue à l'app pour un compte, sans bloquer l'autre. */
function errorOf(err: unknown) {
  if (err instanceof ApiError) {
    if (err.status === 401 || err.status === 403) return { error: 'key_invalid' }
    if (err.status === 404) return { error: 'account_not_found' }
    if (err.status === 429) return { error: 'rate_limited' }
    return { error: 'api', status: err.status }
  }
  return { error: 'internal', message: String(err) }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const key = Deno.env.get('HENRIKDEV_API_KEY')
    if (!key) return json({ error: 'no_key' })

    const url = Deno.env.get('SUPABASE_URL')!
    const mine = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await mine.auth.getUser()
    if (!user) return json({ error: 'not_signed_in' })

    // Lu avec le jeton de la personne : seuls le créateur et la 2e personne voient l'objectif (RLS)
    const { goal_id } = await req.json()
    const { data: goal } = await mine.from('goals').select('*').eq('id', goal_id).maybeSingle()
    if (!goal || goal.kind !== 'valorant_challenge') return json({ error: 'goal_not_found' })
    if (user.id !== goal.user_id && user.id !== goal.partner_id) return json({ error: 'goal_not_found' })

    // Ensuite avec la clé de service : à deux, chaque synchro met à jour les parties des deux personnes
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const cache = new Map<string, any>() // une partie jouée ensemble n'est demandée qu'une fois
    const api = async (path: string) => {
      if (cache.has(path)) return cache.get(path)
      const r = await fetch(`${API}${path}`, { headers: { Authorization: key } })
      if (!r.ok) throw new ApiError(r.status)
      const data = (await r.json())?.data
      cache.set(path, data)
      return data
    }

    const prepare = ({ account }: Side) => {
      const name = (account.riot_name ?? '').trim()
      const tag = (account.riot_tag ?? '').trim().replace(/^#/, '')
      const region = ['eu', 'na', 'ap', 'kr', 'br', 'latam'].includes(account.region ?? '') ? account.region : 'eu'
      const findMe = (m: any) => (m?.players ?? []).find((p: any) => p.name?.toLowerCase() === name.toLowerCase() && p.tag?.toLowerCase() === tag.toLowerCase())
      return { name, tag, region, who: `${encodeURIComponent(name)}/${encodeURIComponent(tag)}`, findMe }
    }

    // La colonne guest n'est lue que s'il y a une personne ajoutée par tag : sans le SQL à deux, elle n'existe pas
    const hasGuest = !goal.partner_id && !!goal.config?.duo?.guest

    const syncSide = async (side: Side) => {
      const { name, tag, region, who, findMe } = prepare(side)
      if (!name || !tag) return { error: 'missing_riot_id' }

      // 1. Rang actuel
      const mmr = await api(`/v3/mmr/${region}/pc/${who}`)
      const cur = parseTier(mmr?.current?.tier?.name)
      const live = cur ? { ...cur, lp: mmr.current.rr ?? 0, at: new Date().toISOString() } : null

      // 2. Rang après chaque partie compétitive récente (RR gagnés / perdus partie par partie)
      const history: any[] = (await api(`/v2/mmr-history/${region}/pc/${who}`))?.history ?? []
      const rankOf = new Map(history.map(h => [h.match_id, h]))

      // 3. Dernières parties compétitives : résultat, agent, carte, KDA.
      // Page suivante seulement si les 10 sont nouvelles (premier import, longue absence), 3 pages au plus.
      let seen = admin.from('ranked_games').select('match_id').eq('goal_id', goal.id).eq('user_id', side.userId).not('match_id', 'is', null)
      if (hasGuest) seen = seen.eq('guest', !!side.guest)
      const { data: existing } = await seen
      const known = new Set((existing ?? []).map((g: any) => g.match_id))
      const rows: any[] = []
      for (let page = 0; page < 3; page++) {
        let matches: any
        try {
          matches = await api(`/v4/matches/${region}/pc/${who}?mode=competitive&size=10${page ? `&start=${page * 10}` : ''}`)
        } catch (err) {
          if (page) break // les parties déjà lues sont gardées
          throw err
        }
        let fresh = 0
        for (const m of Array.isArray(matches) ? matches : []) {
          const md = m?.metadata ?? {}
          const id = md.match_id
          if (!id || known.has(id)) continue
          if (md.queue?.id && md.queue.id !== 'competitive') continue
          if (md.is_completed === false) continue
          const playedAt = md.started_at ? new Date(md.started_at).toISOString() : null
          if (!playedAt || playedAt < side.since) continue
          const me = findMe(m)
          if (!me) continue
          known.add(id); fresh++
          const myTeam = (m.teams ?? []).find((t: any) => t.team_id === me.team_id)
          const other = (m.teams ?? []).find((t: any) => t.team_id !== me.team_id)
          const h = rankOf.get(id)
          const rank = parseTier(h?.tier?.name)
          rows.push({
            goal_id: goal.id,
            user_id: side.userId,
            ...(side.guest ? { guest: true } : null),
            game: 'valorant',
            match_id: id,
            source: 'riot',
            played_at: playedAt,
            result: myTeam?.won ? 'win' : other?.won ? 'loss' : 'draw',
            pick: me.agent?.name ?? null,
            map: md.map?.name ?? null,
            kills: me.stats?.kills ?? null,
            deaths: me.stats?.deaths ?? null,
            assists: me.stats?.assists ?? null,
            details: m.kills ? detailsOf(m, me) : null, // absent de la liste : complété plus bas
            comment: null,
            tier: rank?.tier ?? null,
            division: rank?.division ?? null,
            lp: rank ? (h.rr ?? 0) : null,
          })
        }
        if (fresh < 10) break
      }
      if (rows.length) {
        let { error } = await admin.from('ranked_games').insert(rows)
        // Migration ranked_games_details.sql pas encore lancée : on importe sans les armes
        if (error && /details/.test(error.message)) {
          ({ error } = await admin.from('ranked_games').insert(rows.map(({ details, ...r }) => r)))
        }
        if (error) return { error: 'db', message: error.message }
      }
      return { imported: rows.length, live }
    }

    // Le compte du créateur est à la racine de config, celui de la 2e personne dans config.duo (valorant_duo.sql)
    const cfg = goal.config ?? {}
    const since = new Date(new Date(goal.created_at).getTime() - 3 * 86400000).toISOString()
    const sides: Side[] = [{ userId: goal.user_id, account: cfg, since }]
    if (goal.partner_id) sides.push({ userId: goal.partner_id, account: cfg.duo?.user_id === goal.partner_id ? cfg.duo : {}, since })
    else if (hasGuest) sides.push({ userId: goal.user_id, account: cfg.duo, since, guest: true })
    if (user.id !== goal.user_id) sides.reverse() // la personne connectée d'abord

    const results: any[] = []
    for (const side of sides) results.push(await syncSide(side).catch(errorOf))

    // Rang actuel de chacun : config relue juste avant, les réglages ont pu changer entre-temps
    const { data: now } = await admin.from('goals').select('config, partner_id').eq('id', goal.id).maybeSingle()
    if (now) {
      const config = now.config ?? {}
      const last_sync = new Date().toISOString()
      const same = (a: Account, b: Account) => a?.riot_name === b?.riot_name && a?.riot_tag === b?.riot_tag
      sides.forEach((side, i) => {
        if (results[i].error) return
        if (side.guest) { if (config.duo?.guest && same(config.duo, side.account)) Object.assign(config.duo, { live: results[i].live, last_sync }) }
        else if (side.userId === goal.user_id) { if (same(config, side.account)) Object.assign(config, { live: results[i].live, last_sync }) }
        else if (now.partner_id === side.userId && config.duo && same(config.duo, side.account)) Object.assign(config.duo, { live: results[i].live, last_sync })
      })
      await admin.from('goals').update({ config }).eq('id', goal.id)
    }

    // 4. Parties importées avant les armes : complétées 10 par synchro (sans bloquer l'import si l'API refuse)
    const { data: old } = await admin.from('ranked_games').select(hasGuest ? 'id, match_id, user_id, guest' : 'id, match_id, user_id').eq('goal_id', goal.id).in('user_id', sides.map(s => s.userId)).not('match_id', 'is', null).is('details', null).order('played_at', { ascending: false }).limit(10)
    for (const g of old ?? []) {
      const { region, findMe } = prepare(sides.find(s => s.userId === g.user_id && !!s.guest === !!g.guest)!)
      try {
        const m = await api(`/v4/match/${region}/${g.match_id}`)
        await admin.from('ranked_games').update({ details: detailsOf(m, findMe(m)) }).eq('id', g.id)
      } catch (err) {
        if (!(err instanceof ApiError) || err.status !== 404) break
        await admin.from('ranked_games').update({ details: {} }).eq('id', g.id) // partie introuvable
      }
    }

    // La personne connectée à la racine (comme avant), l'autre dans duo
    return json({ ...results[0], ...(results[1] ? { duo: results[1] } : null) })
  } catch (err) {
    return json(errorOf(err))
  }
})
