// Supabase Edge Function « tft-sync » : importe les parties classées TFT d'un objectif Master TFT.
// La clé Riot est lue dans le secret RIOT_API_KEY (jamais dans le code ni dans l'app).
// Appel depuis l'app : supabase.functions.invoke('tft-sync', { body: { goal_id } })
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
const RANKED_QUEUE = 1100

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
    if (!goal || goal.kind !== 'tft_master') return json({ error: 'goal_not_found' })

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

    // 2. Rang actuel en classé
    const entries = await riot(route.platform, `/tft/league/v1/by-puuid/${puuid}`)
    const e = (entries ?? []).find((x: any) => x.queueType === 'RANKED_TFT')
    const apex = e && ['MASTER', 'GRANDMASTER', 'CHALLENGER'].includes(e.tier)
    const live = e ? { tier: e.tier, division: apex ? null : e.rank, lp: e.leaguePoints, at: new Date().toISOString() } : null

    // 3. Parties depuis la création de l'objectif
    // Depuis « Repartir de maintenant » (config.history_from) sinon depuis la création de l'objectif (− 3 jours)
    const since = cfg.history_from
      ? Math.floor(new Date(cfg.history_from).getTime() / 1000)
      : Math.floor(new Date(goal.created_at).getTime() / 1000) - 3 * 86400
    const ids: string[] = await riot(route.regional, `/tft/match/v1/matches/by-puuid/${puuid}/ids?count=20&startTime=${since}`)
    const { data: existing } = await supabase.from('tft_games').select('match_id').eq('goal_id', goal.id).not('match_id', 'is', null)
    const known = new Set((existing ?? []).map((g: any) => g.match_id))
    const fresh = ids.filter(id => !known.has(id))

    // Parties déjà importées sans champions (importées avant la migration) : on les complète (10 max par synchro)
    // + celles dont la « compo » était le trait propre à un seul champion (corrigé dans mainComp)
    const { data: noUnits, error: noUnitsErr } = await supabase.from('tft_games').select('id, match_id, comp').eq('goal_id', goal.id).not('match_id', 'is', null).or('units.is.null,comp.ilike.*unique*').limit(10)
    if (!noUnitsErr) {
      for (const g of noUnits ?? []) {
        const m = await riot(route.regional, `/tft/match/v1/matches/${g.match_id}`)
        const me = m?.info?.participants?.find((p: any) => p.puuid === puuid)
        if (!me) continue
        await supabase.from('tft_games').update({
          units: (me.units ?? []).map((u: any) => ({ id: u.character_id, tier: u.tier, rarity: u.rarity, items: u.itemNames ?? [] })),
          set_number: m.info.tft_set_number ?? null,
          ...(/unique/i.test(g.comp ?? '') ? { comp: mainComp(me.traits) } : {}),
        }).eq('id', g.id)
      }
    }

    const rows: any[] = []
    for (const id of fresh) {
      const m = await riot(route.regional, `/tft/match/v1/matches/${id}`)
      if (m?.info?.queue_id !== RANKED_QUEUE) continue
      const me = m.info.participants?.find((p: any) => p.puuid === puuid)
      if (!me) continue
      rows.push({
        goal_id: goal.id,
        user_id: user.id,
        match_id: id,
        source: 'riot',
        placement: me.placement,
        played_at: new Date(m.info.game_datetime).toISOString(),
        comp: mainComp(me.traits),
        set_number: m.info.tft_set_number ?? null,
        units: (me.units ?? []).map((u: any) => ({ id: u.character_id, tier: u.tier, rarity: u.rarity, items: u.itemNames ?? [] })),
        comment: null,
        tier: null,
        division: null,
        lp: null,
      })
    }
    rows.sort((a, b) => a.played_at.localeCompare(b.played_at))
    // La plus récente reçoit le rang actuel (l'API ne donne pas les LP partie par partie)
    if (rows.length && live && fresh[0] === rows[rows.length - 1].match_id) {
      Object.assign(rows[rows.length - 1], { tier: live.tier, division: live.division, lp: live.lp })
    }
    if (rows.length) {
      let { error } = await supabase.from('tft_games').insert(rows)
      // Migration goals_sets_champions.sql pas encore lancée : on importe sans set ni champions
      if (error && /set_number|units/.test(error.message)) {
        ({ error } = await supabase.from('tft_games').insert(rows.map(({ set_number, units, ...r }) => r)))
      }
      if (error) return json({ error: 'db', message: error.message })
    }

    // Nouveau set détecté → le classement repart de zéro (Fer IV), l'ancien set passe dans past_sets
    const next: Record<string, unknown> = { ...cfg, puuid, puuid_for: riotId, live, last_sync: new Date().toISOString() }
    const maxSet = Math.max(0, ...rows.map(r => r.set_number ?? 0))
    let newSet = false
    if (maxSet) {
      if (!cfg.set_number) next.set_number = maxSet
      else if (maxSet > cfg.set_number) {
        const first = rows.find(r => r.set_number === maxSet)
        next.past_sets = [...(cfg.past_sets ?? []), { number: cfg.set_number, from: cfg.set_start ?? goal.created_at, to: first.played_at, final: cfg.live ?? null }]
        next.set_start = first.played_at
        next.set_number = maxSet
        next.start = { tier: 'IRON', division: 'IV', lp: 0 }
        newSet = true
      }
    }
    await supabase.from('goals').update({ config: next }).eq('id', goal.id)
    return json({ imported: rows.length, live, new_set: newSet ? maxSet : null })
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

// Trait principal de la compo (hors traits propres à un seul champion) : meilleur palier actif, puis nombre d'unités. « TFT14_Sniper » → « Sniper »
function mainComp(traits: any[] = []) {
  const t = [...traits].filter(x => x.tier_current > 0 && !/unique/i.test(x.name)).sort((a, b) => (b.style - a.style) || (b.num_units - a.num_units))[0]
  if (!t) return null
  const label = String(t.name).replace(/^(TFT\d+_|Set\d+_|DA_)/i, '').replace(/\d+$/, '').replace(/([a-z])([A-Z])/g, '$1 $2')
  return `${t.num_units} ${label}`
}
