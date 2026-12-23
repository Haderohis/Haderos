// Supabase Edge Function « valorant-sync » : importe les parties compétitives d'un objectif Challenge Valorant.
// Passe par l'API non officielle HenrikDev (api.henrikdev.xyz) : l'API Valorant de Riot n'est pas ouverte
// aux clés de développeur. Clé lue dans le secret HENRIKDEV_API_KEY (jamais dans le code ni dans l'app).
// Appel depuis l'app : supabase.functions.invoke('valorant-sync', { body: { goal_id } })
// Réponse toujours en 200 : { imported, live } ou { error: 'no_key' | 'key_invalid' | 'account_not_found' | 'rate_limited' | ... }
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

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const key = Deno.env.get('HENRIKDEV_API_KEY')
    if (!key) return json({ error: 'no_key' })

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return json({ error: 'not_signed_in' })

    const { goal_id } = await req.json()
    const { data: goal } = await supabase.from('goals').select('*').eq('id', goal_id).maybeSingle()
    if (!goal || goal.kind !== 'valorant_challenge') return json({ error: 'goal_not_found' })

    const cfg = goal.config ?? {}
    const name = (cfg.riot_name ?? '').trim()
    const tag = (cfg.riot_tag ?? '').trim().replace(/^#/, '')
    if (!name || !tag) return json({ error: 'missing_riot_id' })
    const region = ['eu', 'na', 'ap', 'kr', 'br', 'latam'].includes(cfg.region) ? cfg.region : 'eu'
    const who = `${encodeURIComponent(name)}/${encodeURIComponent(tag)}`

    const api = async (path: string) => {
      const r = await fetch(`${API}${path}`, { headers: { Authorization: key } })
      if (!r.ok) throw new ApiError(r.status)
      return (await r.json())?.data
    }

    // 1. Rang actuel
    const mmr = await api(`/v3/mmr/${region}/pc/${who}`)
    const cur = parseTier(mmr?.current?.tier?.name)
    const live = cur ? { ...cur, lp: mmr.current.rr ?? 0, at: new Date().toISOString() } : null

    // 2. Rang après chaque partie compétitive récente (RR gagnés / perdus partie par partie)
    const history: any[] = (await api(`/v2/mmr-history/${region}/pc/${who}`))?.history ?? []
    const rankOf = new Map(history.map(h => [h.match_id, h]))

    // 3. Dernières parties compétitives : résultat, agent, carte, KDA
    const matches: any[] = (await api(`/v4/matches/${region}/pc/${who}?mode=competitive&size=10`)) ?? []
    const since = new Date(new Date(goal.created_at).getTime() - 3 * 86400000).toISOString()
    const { data: existing } = await supabase.from('ranked_games').select('match_id').eq('goal_id', goal.id).not('match_id', 'is', null)
    const known = new Set((existing ?? []).map((g: any) => g.match_id))

    const findMe = (m: any) => (m?.players ?? []).find((p: any) => p.name?.toLowerCase() === name.toLowerCase() && p.tag?.toLowerCase() === tag.toLowerCase())
    const rows: any[] = []
    for (const m of Array.isArray(matches) ? matches : []) {
      const md = m?.metadata ?? {}
      const id = md.match_id
      if (!id || known.has(id)) continue
      if (md.queue?.id && md.queue.id !== 'competitive') continue
      if (md.is_completed === false) continue
      const playedAt = md.started_at ? new Date(md.started_at).toISOString() : null
      if (!playedAt || playedAt < since) continue
      const me = findMe(m)
      if (!me) continue
      const myTeam = (m.teams ?? []).find((t: any) => t.team_id === me.team_id)
      const other = (m.teams ?? []).find((t: any) => t.team_id !== me.team_id)
      const result = myTeam?.won ? 'win' : other?.won ? 'loss' : 'draw'
      const h = rankOf.get(id)
      const rank = parseTier(h?.tier?.name)
      rows.push({
        goal_id: goal.id,
        user_id: user.id,
        game: 'valorant',
        match_id: id,
        source: 'riot',
        played_at: playedAt,
        result,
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
    if (rows.length) {
      let { error } = await supabase.from('ranked_games').insert(rows)
      // Migration ranked_games_details.sql pas encore lancée : on importe sans les armes
      if (error && /details/.test(error.message)) {
        ({ error } = await supabase.from('ranked_games').insert(rows.map(({ details, ...r }) => r)))
      }
      if (error) return json({ error: 'db', message: error.message })
    }

    await supabase.from('goals').update({ config: { ...cfg, live, last_sync: new Date().toISOString() } }).eq('id', goal.id)

    // 4. Parties importées avant les armes : complétées 10 par synchro (sans bloquer l'import si l'API refuse)
    const { data: old } = await supabase.from('ranked_games').select('id, match_id').eq('goal_id', goal.id).not('match_id', 'is', null).is('details', null).order('played_at', { ascending: false }).limit(10)
    for (const g of old ?? []) {
      try {
        const m = await api(`/v4/match/${region}/${g.match_id}`)
        await supabase.from('ranked_games').update({ details: detailsOf(m, findMe(m)) }).eq('id', g.id)
      } catch (err) {
        if (!(err instanceof ApiError) || err.status !== 404) break
        await supabase.from('ranked_games').update({ details: {} }).eq('id', g.id) // partie introuvable
      }
    }
    return json({ imported: rows.length, live })
  } catch (err) {
    if (err instanceof ApiError) {
      if (err.status === 401 || err.status === 403) return json({ error: 'key_invalid' })
      if (err.status === 404) return json({ error: 'account_not_found' })
      if (err.status === 429) return json({ error: 'rate_limited' })
      return json({ error: 'api', status: err.status })
    }
    return json({ error: 'internal', message: String(err) })
  }
})
