// Supabase Edge Function « withings-sync » : récupère les pesées de la balance Withings dans health_logs.
// Secrets : WITHINGS_CLIENT_ID et WITHINGS_CLIENT_SECRET (jamais dans le code ni dans l'app).
// Appel depuis l'app : supabase.functions.invoke('withings-sync', { body: { action, … } })
//   start      { redirect_uri, state } → { url } (page d'autorisation Withings)
//   connect    { redirect_uri, code }  → relie le compte puis importe 1 an de pesées
//   sync       { force? }              → importe les nouvelles pesées
//   disconnect
// Réponse toujours en 200 : { connected, last_sync, days } ou { error: 'no_key' | 'no_table' | 'reconnect' | … }
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } })

const API = 'https://wbsapi.withings.net'
const FIELDS: Record<number, 'weight_kg' | 'muscle_kg' | 'fat_kg'> = { 1: 'weight_kg', 76: 'muscle_kg', 8: 'fat_kg' }
const HISTORY_DAYS = 365
const AUTO_EVERY = 10 * 60 * 1000 // Withings demande de ne pas interroger plus souvent
const FORCED_EVERY = 60 * 1000    // bouton « Actualiser »

class WithingsError extends Error { constructor(public status: number) { super(`withings ${status}`) } }
class AppError extends Error { constructor(public code: string, public detail?: string) { super(code) } }

// Withings répond en HTTP 200 avec son propre « status » (0 = réussi)
async function withings(path: string, params: Record<string, string>, token?: string) {
  const r = await fetch(API + path, {
    method: 'POST',
    headers: token ? { Authorization: `Bearer ${token}` } : {},
    body: new URLSearchParams(params),
  })
  if (!r.ok) throw new WithingsError(r.status)
  const data = await r.json()
  if (data.status !== 0) throw new WithingsError(data.status)
  return data.body
}

const isBusy = (s: number) => s === 601 || s === 429 || (s >= 500 && s < 600)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const clientId = Deno.env.get('WITHINGS_CLIENT_ID')?.trim()
    const clientSecret = Deno.env.get('WITHINGS_CLIENT_SECRET')?.trim()
    if (!clientId || !clientSecret) return json({ error: 'no_key' })

    // `db` agit au nom de la personne (RLS) ; `admin` ne sert qu'à la table des jetons
    const url = Deno.env.get('SUPABASE_URL')!
    const db = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await db.auth.getUser()
    if (!user) return json({ error: 'not_signed_in' })
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const { action, code, redirect_uri, state, force } = await req.json()

    const { data: account, error: accountErr } = await admin.from('withings_accounts').select('*').eq('user_id', user.id).maybeSingle()
    if (accountErr) return json({ error: 'no_table' })

    const requestToken = (params: Record<string, string>) =>
      withings('/v2/oauth2', { action: 'requesttoken', client_id: clientId, client_secret: clientSecret, ...params })
    const tokenRow = (t: any) => ({
      access_token: t.access_token,
      refresh_token: t.refresh_token,
      expires_at: new Date(Date.now() + t.expires_in * 1000).toISOString(),
    })

    if (action === 'start') {
      if (!redirect_uri || !state) return json({ error: 'bad_request' })
      const q = new URLSearchParams({ response_type: 'code', client_id: clientId, scope: 'user.metrics', redirect_uri, state })
      return json({ url: `https://account.withings.com/oauth2_user/authorize2?${q}` })
    }

    if (action === 'disconnect') {
      const { error } = await admin.from('withings_accounts').delete().eq('user_id', user.id)
      if (error) throw new AppError('db', error.message)
      return json({ connected: false })
    }

    let current = account
    if (action === 'connect') {
      if (!code || !redirect_uri) return json({ error: 'bad_request' })
      let t
      try {
        t = await requestToken({ grant_type: 'authorization_code', code, redirect_uri })
      } catch (err) {
        if (err instanceof WithingsError && !isBusy(err.status)) return json({ error: 'code_refused', status: err.status })
        throw err
      }
      const { data, error } = await admin.from('withings_accounts')
        .upsert({ user_id: user.id, ...tokenRow(t), last_update: null, last_sync: null }, { onConflict: 'user_id' })
        .select().single()
      if (error) throw new AppError('db', error.message)
      current = data
    } else if (action !== 'sync') {
      return json({ error: 'bad_request' })
    }

    if (!current) return json({ connected: false })
    const age = current.last_sync ? Date.now() - new Date(current.last_sync).getTime() : Infinity
    if (age < (force ? FORCED_EVERY : AUTO_EVERY)) return json({ connected: true, last_sync: current.last_sync, days: 0 })

    // Jeton d'accès : 3 h. Le jeton de renouvellement change à chaque fois, on garde toujours le dernier.
    let access = current.access_token
    const refresh = async () => {
      let t
      try {
        t = await requestToken({ grant_type: 'refresh_token', refresh_token: current.refresh_token })
      } catch (err) {
        if (err instanceof WithingsError && !isBusy(err.status)) throw new AppError('reconnect')
        throw err
      }
      const { error } = await admin.from('withings_accounts').update(tokenRow(t)).eq('user_id', user.id)
      if (error) throw new AppError('db', error.message)
      current.refresh_token = t.refresh_token
      access = t.access_token
    }
    let refreshed = false
    if (new Date(current.expires_at).getTime() < Date.now() + 60_000) { await refresh(); refreshed = true }

    const measure = async (params: Record<string, string>) => {
      try {
        return await withings('/measure', params, access)
      } catch (err) {
        if (!(err instanceof WithingsError) || refreshed || ![401, 343].includes(err.status)) throw err
        await refresh(); refreshed = true
        return withings('/measure', params, access)
      }
    }

    // Première fois : 1 an d'historique. Ensuite : seulement ce qui est nouveau.
    const first = current.last_update == null
    const since: Record<string, string> = first
      ? { startdate: String(Math.floor(Date.now() / 1000) - HISTORY_DAYS * 86400), enddate: String(Math.floor(Date.now() / 1000)) }
      : { lastupdate: String(current.last_update) }
    const groups: any[] = []
    let updatetime: number | null = null
    let timezone = 'Europe/Paris'
    let offset: number | null = null
    do {
      const body: any = await measure({
        action: 'getmeas', meastypes: Object.keys(FIELDS).join(','), category: '1', ...since,
        ...(offset != null ? { offset: String(offset) } : {}),
      })
      updatetime ??= body.updatetime
      if (body.timezone) timezone = body.timezone
      groups.push(...(body.measuregrps ?? []))
      offset = body.more ? body.offset : null
    } while (offset != null)

    const byDay = groupByDay(groups, timezone)
    const days = Object.keys(byDay).sort()
    if (days.length) {
      const { data: existing, error: readErr } = await db.from('health_logs').select('*')
        .eq('user_id', user.id).gte('log_date', days[0]).lte('log_date', days[days.length - 1])
      if (readErr) throw new AppError('db', readErr.message)
      const old = Object.fromEntries((existing ?? []).map((l: any) => [l.log_date, l]))
      const now = new Date().toISOString()
      const rows = days.map((d) => {
        const row: any = { user_id: user.id, log_date: d, updated_at: now }
        // Historique : une valeur déjà saisie à la main est gardée. Ensuite : la nouvelle pesée remplace.
        for (const f of Object.values(FIELDS)) row[f] = (first ? old[d]?.[f] ?? byDay[d][f] : byDay[d][f] ?? old[d]?.[f]) ?? null
        return row
      })
      const { error } = await db.from('health_logs').upsert(rows, { onConflict: 'user_id,log_date' })
      if (error) throw new AppError('db', error.message)
    }

    const last_sync = new Date().toISOString()
    const { error: saveErr } = await admin.from('withings_accounts')
      .update({ last_sync, last_update: updatetime ?? current.last_update }).eq('user_id', user.id)
    if (saveErr) throw new AppError('db', saveErr.message)
    return json({ connected: true, last_sync, days: days.length })
  } catch (err) {
    if (err instanceof AppError) return json({ error: err.code, message: err.detail })
    if (err instanceof WithingsError) return json({ error: isBusy(err.status) ? 'busy' : 'withings', status: err.status })
    return json({ error: 'internal', message: String(err) })
  }
})

// Une ligne par jour (heure locale) : la dernière pesée du jour gagne, mesure par mesure.
function groupByDay(groups: any[], timezone: string) {
  const out: Record<string, Partial<Record<'weight_kg' | 'muscle_kg' | 'fat_kg', number>>> = {}
  for (const g of [...groups].sort((a, b) => a.date - b.date)) {
    if (g.attrib === 1) continue // la balance hésite entre deux personnes
    const day = new Intl.DateTimeFormat('en-CA', { timeZone: g.timezone || timezone, year: 'numeric', month: '2-digit', day: '2-digit' })
      .format(new Date(g.date * 1000))
    for (const m of g.measures ?? []) {
      const field = FIELDS[m.type]
      const kg = Math.round(m.value * 10 ** m.unit * 100) / 100
      if (field && kg > 0) (out[day] ??= {})[field] = kg
    }
  }
  return out
}
