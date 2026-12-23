// Supabase Edge Function « fitbit-sync » : récupère les pas, le sommeil et la fréquence cardiaque d'une Google Fitbit
// (health_logs, et sport_sessions.hr pour les séances chronométrées),
// par l'API Google Health (https://developers.google.com/health), qui remplace l'ancienne API Fitbit.
// Secrets : GOOGLE_HEALTH_CLIENT_ID et GOOGLE_HEALTH_CLIENT_SECRET (jamais dans le code ni dans l'app).
// Appel depuis l'app : supabase.functions.invoke('fitbit-sync', { body: { action, … } })
//   start      { redirect_uri, state }       → { url } (page d'autorisation Google)
//   connect    { redirect_uri, code, today } → relie le compte puis importe 1 an d'historique
//   sync       { today, force? }             → relit les derniers jours
//   disconnect
// `today` = date locale de la personne (AAAA-MM-JJ). Réponse toujours en 200 :
// { version, connected, last_sync, days, heart, latest, heart_error? } (days = jours et séances ajoutés ou modifiés ;
// heart = false si la personne n'a pas autorisé la fréquence cardiaque ; latest = pouls des dernières 24 h ;
// heart_error = 'sql' tant que sport_heart.sql n'est pas lancé, sinon la cause donnée par Google) ou { error: 'no_key' | 'reconnect' | … }
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } })

const API = 'https://health.googleapis.com/v4/users/me/dataTypes'
const scope = (s: string) => `https://www.googleapis.com/auth/googlehealth.${s}.readonly`
const REQUIRED = ['activity_and_fitness', 'sleep'].map(scope)
const HEART_SCOPE = scope('health_metrics_and_measurements') // facultatif : pas et sommeil marchent sans
const SCOPES = [...REQUIRED, HEART_SCOPE]
const VERSION = 2 // l'app s'en sert pour dire qu'une ancienne fonction est encore déployée
const HISTORY_DAYS = 365
const REREAD_DAYS = 3  // la montre envoie parfois ses données en retard, et Google recalcule les nuits
const ROLLUP_DAYS = 90 // période maximale d'une demande de pas
const AUTO_EVERY = 10 * 60 * 1000
const HR_STEP = 15       // secondes entre deux points du pouls d'une séance
const HR_POINTS = 720    // au plus : une séance de plus de 3 h a des points plus espacés
const FORCED_EVERY = 60 * 1000 // bouton « Actualiser »

class GoogleError extends Error { constructor(public status: number, public reason: string) { super(`google ${status} ${reason}`) } }
class AppError extends Error { constructor(public code: string, public detail?: string) { super(code) } }

const isBusy = (s: number) => s === 429 || s >= 500

async function google(url: string, init: RequestInit) {
  const r = await fetch(url, init)
  const data = await r.json().catch(() => null)
  if (r.ok) return data
  // Jetons : { error: 'invalid_grant' } ; API : { error: { status, message, details: [{ reason }] } }
  const e = data?.error
  const reason = typeof e === 'string' ? e : e?.details?.find((d: any) => d.reason)?.reason ?? e?.message ?? ''
  throw new GoogleError(r.status, reason)
}

const addDays = (day: string, n: number) => new Date(Date.parse(day) + n * 86400_000).toISOString().slice(0, 10)
const toCivil = (day: string) => {
  const [year, month, date] = day.split('-').map(Number)
  return { date: { year, month, day: date } }
}
// Google n'envoie pas les valeurs à zéro (minuit = pas de « hours »)
const pad = (n = 0) => String(n).padStart(2, '0')
// Heure locale d'un début ou d'une fin de nuit ; recalculée avec le décalage horaire si Google ne la donne pas
const localTime = (interval: any, side: 'start' | 'end') => {
  const civil = interval[`civil${side === 'start' ? 'Start' : 'End'}Time`]
  if (civil?.date) return civil
  const d = new Date(Date.parse(interval[`${side}Time`]) + parseFloat(interval[`${side}UtcOffset`] ?? '0') * 1000)
  return { date: { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1, day: d.getUTCDate() }, time: { hours: d.getUTCHours(), minutes: d.getUTCMinutes() } }
}
const civilDay = (c: any) => `${c.date.year}-${pad(c.date.month)}-${pad(c.date.day)}`
const civilTime = (c: any) => `${pad(c.time?.hours)}:${pad(c.time?.minutes)}`

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const clientId = Deno.env.get('GOOGLE_HEALTH_CLIENT_ID')?.trim()
    const clientSecret = Deno.env.get('GOOGLE_HEALTH_CLIENT_SECRET')?.trim()
    if (!clientId || !clientSecret) return json({ error: 'no_key' })

    // `db` agit au nom de la personne (RLS) ; `admin` ne sert qu'à la table des jetons
    const url = Deno.env.get('SUPABASE_URL')!
    const db = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await db.auth.getUser()
    if (!user) return json({ error: 'not_signed_in' })
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const { action, code, redirect_uri, state, force, today } = await req.json()

    const { data: account, error: accountErr } = await admin.from('fitbit_accounts').select('*').eq('user_id', user.id).maybeSingle()
    if (accountErr) return json({ error: 'no_table' })

    const requestToken = (params: Record<string, string>) =>
      google('https://oauth2.googleapis.com/token', {
        method: 'POST',
        body: new URLSearchParams({ client_id: clientId, client_secret: clientSecret, ...params }),
      })
    const expiry = (t: any) => new Date(Date.now() + t.expires_in * 1000).toISOString()

    if (action === 'start') {
      if (!redirect_uri || !state) return json({ error: 'bad_request' })
      // offline + consent : Google ne donne un jeton de renouvellement qu'avec les deux
      const q = new URLSearchParams({
        response_type: 'code', client_id: clientId, scope: SCOPES.join(' '), redirect_uri, state,
        access_type: 'offline', prompt: 'consent',
      })
      return json({ url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` })
    }

    if (action === 'disconnect') {
      const { error } = await admin.from('fitbit_accounts').delete().eq('user_id', user.id)
      if (error) throw new AppError('db', error.message)
      // Retire aussi l'accès côté Google ; sans conséquence si ça échoue (accès déjà retiré)
      if (account) {
        await fetch('https://oauth2.googleapis.com/revoke', { method: 'POST', body: new URLSearchParams({ token: account.refresh_token }) }).catch(() => {})
      }
      return json({ connected: false })
    }

    if (action !== 'connect' && action !== 'sync') return json({ error: 'bad_request' })
    if (!/^\d{4}-\d{2}-\d{2}$/.test(today ?? '')) return json({ error: 'bad_request' })

    let current = account
    if (action === 'connect') {
      if (!code || !redirect_uri) return json({ error: 'bad_request' })
      let t
      try {
        t = await requestToken({ grant_type: 'authorization_code', code, redirect_uri })
      } catch (err) {
        if (err instanceof GoogleError && !isBusy(err.status)) return json({ error: 'code_refused', message: err.reason })
        throw err
      }
      // L'écran de Google laisse décocher chaque accès
      const granted = String(t.scope ?? '').split(' ')
      if (!REQUIRED.every((s) => granted.includes(s))) return json({ error: 'missing_scope' })
      if (!t.refresh_token) return json({ error: 'code_refused', message: 'no refresh_token' })
      const { error: noHeart } = await admin.from('fitbit_accounts').select('heart, latest').limit(1)
      const heartReady = !noHeart
      const { data, error } = await admin.from('fitbit_accounts')
        .upsert({ user_id: user.id, access_token: t.access_token, refresh_token: t.refresh_token, expires_at: expiry(t), last_sync: null, ...(heartReady ? { heart: granted.includes(HEART_SCOPE), latest: null } : {}) }, { onConflict: 'user_id' })
        .select().single()
      if (error) throw new AppError('db', error.message)
      current = data
    }

    // Colonnes de sport_heart.sql absentes : pas et sommeil continuent sans la fréquence cardiaque
    const heartState = (c: any) => 'latest' in c
      ? { version: VERSION, heart: c.heart, latest: c.latest, heart_error: c.latest?.error }
      : { version: VERSION, heart_error: 'sql' }

    if (!current) return json({ connected: false })
    const age = current.last_sync ? Date.now() - new Date(current.last_sync).getTime() : Infinity
    if (age < (force ? FORCED_EVERY : AUTO_EVERY)) return json({ connected: true, last_sync: current.last_sync, days: 0, ...heartState(current) })

    // Jeton d'accès : 1 h. Le jeton de renouvellement reste le même, sauf si Google en envoie un nouveau.
    if (new Date(current.expires_at).getTime() < Date.now() + 5 * 60_000) {
      let t
      try {
        t = await requestToken({ grant_type: 'refresh_token', refresh_token: current.refresh_token })
      } catch (err) {
        if (err instanceof GoogleError && err.reason === 'invalid_grant') throw new AppError('reconnect')
        throw err
      }
      current = { ...current, access_token: t.access_token, refresh_token: t.refresh_token ?? current.refresh_token }
      const { error } = await admin.from('fitbit_accounts')
        .update({ access_token: current.access_token, refresh_token: current.refresh_token, expires_at: expiry(t) }).eq('user_id', user.id)
      if (error) throw new AppError('db', error.message)
    }
    const auth = { Authorization: `Bearer ${current.access_token}` }

    // Première fois : 1 an. Ensuite : depuis la dernière synchro, avec quelques jours relus.
    // Tant qu'aucune nuit n'a son détail (colonne ajoutée après coup), on relit aussi 1 an.
    const { data: detailed, error: detailErr } = await db.from('health_logs').select('log_date')
      .eq('user_id', user.id).not('sleep_detail', 'is', null).limit(1)
    if (detailErr) throw new AppError('db', detailErr.message)
    const from = current.last_sync && detailed.length ? addDays(current.last_sync.slice(0, 10), -REREAD_DAYS) : addDays(today, -HISTORY_DAYS)
    const [steps, nights, pulse] = await Promise.all([fetchSteps(auth, from, today), fetchNights(auth, from), fetchHeart(auth, db, user.id, current.heart ? from : addDays(today, -HISTORY_DAYS), current)])
    const resting = pulse.resting
    const heartReady = 'latest' in current

    const days = [...new Set([...Object.keys(steps), ...Object.keys(nights), ...Object.keys(resting)])].sort()
    let changed = 0
    if (days.length) {
      const { data: existing, error: readErr } = await db.from('health_logs')
        .select('log_date, steps, bed_time, wake_time, sleep_minutes, fitbit_sleep_minutes, sleep_detail' + (heartReady ? ', resting_hr' : ''))
        .eq('user_id', user.id).gte('log_date', days[0]).lte('log_date', days[days.length - 1])
      if (readErr) throw new AppError('db', readErr.message)
      const old = Object.fromEntries((existing ?? []).map((l: any) => [l.log_date, l]))
      const now = new Date().toISOString()
      const rows = days.flatMap((d) => {
        const o = old[d]
        const byHand = o?.sleep_minutes != null && o.sleep_minutes !== o.fitbit_sleep_minutes
        const night = !byHand && nights[d]
        const row = {
          steps: steps[d] ?? o?.steps ?? null,
          bed_time: night ? night.bed : o?.bed_time ?? null,
          wake_time: night ? night.wake : o?.wake_time ?? null,
          sleep_minutes: night ? night.minutes : o?.sleep_minutes ?? null,
          fitbit_sleep_minutes: night ? night.minutes : o?.fitbit_sleep_minutes ?? null,
          sleep_detail: nights[d]?.detail ?? o?.sleep_detail ?? null, // gardé aussi pour une nuit saisie à la main
          ...(heartReady ? { resting_hr: resting[d] ?? o?.resting_hr ?? null } : {}),
        }
        const same = o && o.steps === row.steps && o.resting_hr === row.resting_hr && o.sleep_minutes === row.sleep_minutes
          && o.fitbit_sleep_minutes === row.fitbit_sleep_minutes && sameDetail(o.sleep_detail, row.sleep_detail)
          && o.bed_time?.slice(0, 5) === row.bed_time?.slice(0, 5) && o.wake_time?.slice(0, 5) === row.wake_time?.slice(0, 5)
        return same ? [] : [{ user_id: user.id, log_date: d, updated_at: now, ...row }]
      })
      changed = rows.length
      if (changed) {
        const { error } = await db.from('health_logs').upsert(rows, { onConflict: 'user_id,log_date' })
        if (error) throw new AppError('db', error.message)
      }
    }

    const last_sync = new Date().toISOString()
    const { error: saveErr } = await admin.from('fitbit_accounts').update({ last_sync, ...(heartReady ? { heart: pulse.heart, latest: pulse.latest } : {}) }).eq('user_id', user.id)
    if (saveErr) throw new AppError('db', saveErr.message)
    return json({ connected: true, last_sync, days: changed + pulse.sessions, ...heartState(heartReady ? { heart: pulse.heart, latest: pulse.latest } : {}) })
  } catch (err) {
    console.error(err) // visible dans Supabase → Edge Functions → fitbit-sync → Logs
    if (err instanceof AppError) return json({ error: err.code, message: err.detail })
    if (err instanceof GoogleError) {
      const error = isBusy(err.status) ? 'busy'
        : err.status === 401 ? 'reconnect' // accès retiré depuis le compte Google
        : err.reason === 'SERVICE_DISABLED' ? 'api_disabled'
        : 'google'
      return json({ error, status: err.status, message: err.reason })
    }
    return json({ error: 'internal', message: String(err) })
  }
})

// { 'AAAA-MM-JJ': pas }, total par jour calculé par Google (sources dédoublonnées)
async function fetchSteps(auth: Record<string, string>, from: string, today: string) {
  const out: Record<string, number> = {}
  const end = addDays(today, 1) // fin exclue
  for (let start = from; start < end; start = addDays(start, ROLLUP_DAYS)) {
    const stop = addDays(start, ROLLUP_DAYS)
    const data = await google(`${API}/steps/dataPoints:dailyRollUp`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({ range: { start: toCivil(start), end: toCivil(stop < end ? stop : end) }, windowSizeDays: 1 }),
    })
    for (const p of data.rollupDataPoints ?? []) {
      const count = Number(p.steps?.countSum ?? 0)
      if (count > 0) out[civilDay(p.civilStartTime)] = count
    }
  }
  return out
}

// { 'AAAA-MM-JJ': nuit }, au jour du réveil. Une nuit par jour : le sommeil principal, sans les siestes.
async function fetchNights(auth: Record<string, string>, from: string) {
  const out: Record<string, { bed: string; wake: string; minutes: number; main: boolean; detail: any }> = {}
  let pageToken = ''
  do {
    const q = new URLSearchParams({ filter: `sleep.interval.civil_end_time >= "${from}"`, pageSize: '25', ...(pageToken ? { pageToken } : {}) })
    const data = await google(`${API}/sleep/dataPoints:reconcile?${q}`, { headers: auth })
    for (const { sleep } of data.dataPoints ?? []) {
      const minutes = Number(sleep?.summary?.minutesAsleep ?? 0)
      if (!minutes || sleep.metadata?.nap) continue // sieste, ou nuit encore en cours de calcul
      const main = !!sleep.metadata?.mainSleep
      const day = civilDay(localTime(sleep.interval, 'end'))
      const kept = out[day]
      if (kept && (kept.main !== main ? kept.main : kept.minutes >= minutes)) continue
      const bed = civilTime(localTime(sleep.interval, 'start'))
      const wake = civilTime(localTime(sleep.interval, 'end'))
      out[day] = { bed, wake, minutes, main, detail: { bed, wake, asleep: minutes, ...phases(sleep) } }
    }
    pageToken = data.nextPageToken ?? ''
  } while (pageToken)
  return out
}

// Phases d'une nuit : minutes par phase, nombre de réveils, et le déroulé en texte court (`seg`) :
// « L12 D30 A2 » = 12 min de léger, 30 de profond, 2 éveillé. S / W = endormi / agité (nuits sans phases).
const LETTERS: Record<string, string> = { DEEP: 'D', LIGHT: 'L', REM: 'R', AWAKE: 'A', ASLEEP: 'S', RESTLESS: 'W' }
function phases(sleep: any) {
  const start = Date.parse(sleep.interval.startTime)
  const minute = (t: string) => Math.round((Date.parse(t) - start) / 60_000)
  const seg: [string, number][] = []
  const total: Record<string, number> = {}
  for (const s of [...(sleep.stages ?? [])].sort((a, b) => Date.parse(a.startTime) - Date.parse(b.startTime))) {
    const letter = LETTERS[s.type]
    const length = minute(s.endTime) - minute(s.startTime)
    if (!letter || length <= 0) continue
    total[letter] = (total[letter] ?? 0) + length
    const last = seg[seg.length - 1]
    if (last?.[0] === letter) last[1] += length
    else seg.push([letter, length])
  }
  // Totaux de Google quand il les donne (plus justes que nos minutes arrondies)
  for (const s of sleep.summary?.stagesSummary ?? []) if (LETTERS[s.type] && s.minutes != null) total[LETTERS[s.type]] = Number(s.minutes)
  const staged = ['D', 'L', 'R'].some((l) => total[l])
  return {
    awake: total.A ?? Number(sleep.summary?.minutesAwake ?? 0),
    ...(staged ? { deep: total.D ?? 0, light: total.L ?? 0, rem: total.R ?? 0 } : {}),
    ...(seg.length ? { wakes: seg.filter(([l]) => l === 'A').length, seg: seg.map(([l, n]) => l + n).join(' ') } : {}),
  }
}

// Fréquence cardiaque : dernières 24 h, au repos par jour, et pendant les séances chronométrées (sport_sessions.hr).
// Chaque lecture est indépendante, et une erreur ne bloque jamais les pas ni le sommeil : elle est gardée dans latest.error.
async function fetchHeart(auth: Record<string, string>, db: any, userId: string, from: string, account: any) {
  const out = { resting: {} as Record<string, number>, sessions: 0, heart: account.heart ?? null as boolean | null, latest: account.latest ?? null as any }
  if (!('latest' in account) || account.heart === false) return out // SQL pas lancé, ou nouvelle autorisation nécessaire
  let error: string | undefined
  let denied = false
  const attempt = async (job: () => Promise<void>) => {
    try {
      await job()
    } catch (err) {
      if (err instanceof GoogleError && err.status === 403 && err.reason !== 'SERVICE_DISABLED') { denied = true; return }
      console.error('heart', err)
      error ??= err instanceof GoogleError ? `${err.status} ${err.reason}` : String((err as any)?.message ?? err)
    }
  }
  let day: any = null
  await Promise.all([
    attempt(async () => { day = await fetchDay(auth) }),
    attempt(async () => { out.resting = await fetchResting(auth, from) }),
    attempt(async () => { out.sessions = await fillSessions(auth, db, userId, from) }),
  ])
  if (denied) return { ...out, heart: false, latest: null }
  const { error: _old, ...kept } = out.latest ?? {}
  out.latest = { ...(day ?? kept), ...(error ? { error } : {}) }
  if (!error) out.heart = true
  return out
}

// Pouls des dernières 24 h par tranches de 5 min : { at, bpm (dernière mesure), start, end, step, points }.
// Rien depuis 24 h (montre pas synchronisée) : seulement la date de la dernière mesure, sur 14 jours. {} = rien du tout.
async function fetchDay(auth: Record<string, string>) {
  const end = Date.now()
  const read = async (hours: number, step: number) => {
    const start = end - hours * 3600_000
    const points: (number | null)[] = Array((hours * 3600) / step).fill(null)
    let at = 0
    for (const w of await rollUpHeart(auth, start, end, step)) {
      const t = Date.parse(w.startTime)
      const i = Math.round((t - start) / 1000 / step)
      const v = Number(w.heartRate?.beatsPerMinuteAvg ?? 0)
      if (!(v > 0) || !(i >= 0 && i < points.length)) continue
      points[i] = Math.round(v)
      at = Math.max(at, t)
    }
    const last = points.findLast((v) => v != null)
    return at ? { at: new Date(at).toISOString(), bpm: last, start: new Date(start).toISOString(), end: new Date(end).toISOString(), step, points } : null
  }
  const day = await read(24, 300)
  if (day) return day
  const older = await read(14 * 24, 3600)
  return older ? { at: older.at, bpm: older.bpm } : {}
}

async function rollUpHeart(auth: Record<string, string>, start: number, end: number, step: number) {
  const out: any[] = []
  let pageToken = ''
  do {
    const data = await google(`${API}/heart-rate/dataPoints:rollUp`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        range: { startTime: new Date(start).toISOString(), endTime: new Date(end).toISOString() },
        windowSize: `${step}s`, pageSize: 2000, ...(pageToken ? { pageToken } : {}),
      }),
    })
    out.push(...(data.rollupDataPoints ?? []))
    pageToken = data.nextPageToken ?? ''
  } while (pageToken)
  return out
}

async function fetchResting(auth: Record<string, string>, from: string) {
  const out: Record<string, number> = {}
  let pageToken = ''
  do {
    const q = new URLSearchParams({ filter: `daily_resting_heart_rate.date >= "${from}"`, pageSize: '1000', ...(pageToken ? { pageToken } : {}) })
    const data = await google(`${API}/daily-resting-heart-rate/dataPoints:reconcile?${q}`, { headers: auth })
    for (const { dailyRestingHeartRate: r } of data.dataPoints ?? []) {
      const bpm = Math.round(Number(r?.beatsPerMinute ?? 0))
      if (r?.date && bpm > 0) out[civilDay(r)] = bpm
    }
    pageToken = data.nextPageToken ?? ''
  } while (pageToken)
  return out
}

// Séances terminées depuis `from`. Les récentes sont relues : la montre envoie parfois la fin plus tard.
async function fillSessions(auth: Record<string, string>, db: any, userId: string, from: string) {
  const { data, error } = await db.from('sport_sessions').select('id, started_at, ended_at, hr')
    .eq('user_id', userId).not('started_at', 'is', null).gte('ended_at', from)
    .order('ended_at', { ascending: false }).limit(60)
  if (error) throw new Error(error.message)
  const recent = Date.now() - REREAD_DAYS * 86400_000
  let changed = 0
  for (const s of data ?? []) {
    if (s.hr && Date.parse(s.ended_at) < recent) continue
    const hr = await fetchPulse(auth, s.started_at, s.ended_at)
    if (!hr || (s.hr && s.hr.avg === hr.avg && s.hr.max === hr.max && String(s.hr.bpm) === String(hr.bpm))) continue
    // Même début et même fin : la séance a pu être reprise pendant la lecture
    const { error: saveErr } = await db.from('sport_sessions').update({ hr }).eq('id', s.id).eq('started_at', s.started_at).eq('ended_at', s.ended_at)
    if (saveErr) throw new Error(saveErr.message)
    changed++
  }
  return changed
}

// Pouls entre deux instants, moyenné par tranches ; null si la montre n'a rien mesuré
async function fetchPulse(auth: Record<string, string>, started: string, ended: string) {
  const start = Date.parse(started), end = Date.parse(ended)
  const seconds = (end - start) / 1000
  if (!(seconds >= HR_STEP)) return null
  const step = Math.max(HR_STEP, Math.ceil(seconds / HR_POINTS))
  const bpm: (number | null)[] = Array(Math.ceil(seconds / step)).fill(null)
  let sum = 0, count = 0, max = 0, min = Infinity
  for (const p of await rollUpHeart(auth, start, end, step)) {
    const v = Number(p.heartRate?.beatsPerMinuteAvg ?? 0)
    const i = Math.round((Date.parse(p.startTime) - start) / 1000 / step)
    if (!(v > 0) || !(i >= 0 && i < bpm.length)) continue
    bpm[i] = Math.round(v)
    sum += v
    count++
    max = Math.max(max, Number(p.heartRate.beatsPerMinuteMax ?? v))
    min = Math.min(min, Number(p.heartRate.beatsPerMinuteMin ?? v))
  }
  return count ? { avg: Math.round(sum / count), max: Math.round(max), min: Math.round(min), step, bpm } : null
}

// Postgres ne garde pas l'ordre des clés : on compare valeur par valeur
function sameDetail(a: any, b: any) {
  if (!a || !b) return a == b
  return Object.keys({ ...a, ...b }).every((k) => a[k] === b[k])
}
