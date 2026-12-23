// Supabase Edge Function « lol-sync » : importe les parties classées solo/duo d'un objectif Challenge LoL.
// Même clé que tft-sync : secret RIOT_API_KEY (jamais dans le code ni dans l'app).
// Appel depuis l'app : supabase.functions.invoke('lol-sync', { body: { goal_id } })
// Réponse toujours en 200 : { imported, live } ou { error: 'no_key' | 'key_invalid' | 'account_not_found' | 'rate_limited' | ... }
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } })

const ROUTES: Record<string, { platform: string; regional: string }> = {
  euw: { platform: 'euw1', regional: 'europe' },
  eune: { platform: 'eun1', regional: 'europe' },
  na: { platform: 'na1', regional: 'americas' },
  kr: { platform: 'kr', regional: 'asia' },
}
const SOLO_QUEUE = 420
const ROLES: Record<string, string> = { TOP: 'top', JUNGLE: 'jungle', MIDDLE: 'mid', BOTTOM: 'adc', UTILITY: 'support' }

// Objets de fin de partie (sans la relique, item6), dans ranked_games.details (migration ranked_games_details.sql)
const detailsOf = (p: any) => ({ items: [0, 1, 2, 3, 4, 5].map(i => p?.[`item${i}`]).filter(Boolean) })

class RiotError extends Error { constructor(public status: number) { super(`riot ${status}`) } }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const key = Deno.env.get('RIOT_API_KEY')
    if (!key) return json({ error: 'no_key' })

    const supabase = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await supabase.auth.getUser()
    if (!user) return json({ error: 'not_signed_in' })

    const { goal_id } = await req.json()
    const { data: goal } = await supabase.from('goals').select('*').eq('id', goal_id).maybeSingle()
    if (!goal || goal.kind !== 'lol_challenge') return json({ error: 'goal_not_found' })

    const cfg = goal.config ?? {}
    const name = (cfg.riot_name ?? '').trim()
    const tag = (cfg.riot_tag ?? '').trim().replace(/^#/, '')
    if (!name || !tag) return json({ error: 'missing_riot_id' })
    const route = ROUTES[cfg.region ?? 'euw'] ?? ROUTES.euw

    const riot = async (host: string, path: string) => {
      const r = await fetch(`https://${host}.api.riotgames.com${path}`, { headers: { 'X-Riot-Token': key } })
      if (!r.ok) throw new RiotError(r.status)
      return r.json()
    }

    // 1. PUUID (mis en cache dans la config tant que le Riot ID ne change pas)
    const riotId = `${name}#${tag}`
    let puuid = cfg.puuid_for === riotId ? cfg.puuid : null
    if (!puuid) {
      const acc = await riot(route.regional, `/riot/account/v1/accounts/by-riot-id/${encodeURIComponent(name)}/${encodeURIComponent(tag)}`)
      puuid = acc.puuid
    }

    // 2. Rang actuel en solo/duo
    const entries = await riot(route.platform, `/lol/league/v4/entries/by-puuid/${puuid}`)
    const e = (entries ?? []).find((x: any) => x.queueType === 'RANKED_SOLO_5x5')
    const apex = e && ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(e.tier)
    const live = e ? { tier: e.tier, division: apex ? null : e.rank, lp: e.leaguePoints, at: new Date().toISOString() } : null

    // 3. Parties classées solo/duo depuis la création de l'objectif (− 3 jours)
    const since = Math.floor(new Date(goal.created_at).getTime() / 1000) - 3 * 86400
    const ids: string[] = await riot(route.regional, `/lol/match/v5/matches/by-puuid/${puuid}/ids?queue=${SOLO_QUEUE}&type=ranked&count=20&startTime=${since}`)
    const { data: existing } = await supabase.from('ranked_games').select('match_id').eq('goal_id', goal.id).not('match_id', 'is', null)
    const known = new Set((existing ?? []).map((g: any) => g.match_id))
    const fresh = ids.filter(id => !known.has(id))

    const rows: any[] = []
    for (const id of fresh) {
      const m = await riot(route.regional, `/lol/match/v5/matches/${id}`)
      if (m?.info?.queueId !== SOLO_QUEUE) continue
      const me = m.info.participants?.find((p: any) => p.puuid === puuid)
      if (!me) continue
      // Partie annulée (remake) : pas de LP en jeu
      if (me.gameEndedInEarlySurrender || (m.info.gameDuration ?? 0) < 300) continue
      rows.push({
        goal_id: goal.id,
        user_id: user.id,
        game: 'lol',
        match_id: id,
        source: 'riot',
        played_at: new Date(m.info.gameEndTimestamp ?? m.info.gameCreation).toISOString(),
        result: me.win ? 'win' : 'loss',
        pick: me.championName ?? null,
        role: ROLES[me.teamPosition] ?? null,
        kills: me.kills ?? null,
        deaths: me.deaths ?? null,
        assists: me.assists ?? null,
        details: detailsOf(me),
        comment: null,
        tier: null,
        division: null,
        lp: null,
      })
    }
    rows.sort((a, b) => a.played_at.localeCompare(b.played_at))
    // La plus récente reçoit le rang actuel (l'API ne donne pas les LP partie par partie)
    if (rows.length && live && ids[0] === rows[rows.length - 1].match_id) {
      Object.assign(rows[rows.length - 1], { tier: live.tier, division: live.division, lp: live.lp })
    }
    if (rows.length) {
      let { error } = await supabase.from('ranked_games').insert(rows)
      // Migration ranked_games_details.sql pas encore lancée : on importe sans les objets
      if (error && /details/.test(error.message)) {
        ({ error } = await supabase.from('ranked_games').insert(rows.map(({ details, ...r }) => r)))
      }
      if (error) return json({ error: 'db', message: error.message })
    }

    await supabase.from('goals').update({ config: { ...cfg, puuid, puuid_for: riotId, live, last_sync: new Date().toISOString() } }).eq('id', goal.id)

    // 4. Parties importées avant les objets : complétées 20 par synchro (sans bloquer l'import si Riot refuse)
    const { data: old } = await supabase.from('ranked_games').select('id, match_id').eq('goal_id', goal.id).not('match_id', 'is', null).is('details', null).order('played_at', { ascending: false }).limit(20)
    for (const g of old ?? []) {
      try {
        const m = await riot(route.regional, `/lol/match/v5/matches/${g.match_id}`)
        const me = m?.info?.participants?.find((p: any) => p.puuid === puuid)
        await supabase.from('ranked_games').update({ details: detailsOf(me) }).eq('id', g.id)
      } catch (err) {
        if (!(err instanceof RiotError) || err.status !== 404) break
        await supabase.from('ranked_games').update({ details: {} }).eq('id', g.id) // partie effacée chez Riot
      }
    }
    return json({ imported: rows.length, live })
  } catch (err) {
    if (err instanceof RiotError) {
      if (err.status === 401 || err.status === 403) return json({ error: 'key_invalid' })
      if (err.status === 404) return json({ error: 'account_not_found' })
      if (err.status === 429) return json({ error: 'rate_limited' })
      return json({ error: 'riot', status: err.status })
    }
    return json({ error: 'internal', message: String(err) })
  }
})
