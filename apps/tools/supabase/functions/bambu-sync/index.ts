// Supabase Edge Function « bambu-sync » : relie le compte Bambu Lab (historique des impressions, état et lumière de l'imprimante).
// Aucun secret à ajouter. Connexion par code reçu par e-mail : le mot de passe n'est jamais demandé.
// Accès NON officiel (d'après github.com/Doridian/OpenBambuAPI et github.com/greghesp/ha-bambulab) : peut casser sans prévenir.
// Appel depuis l'app : supabase.functions.invoke('bambu-sync', { body: { action, … } })
//   send_code  { email }        → Bambu Lab envoie un code par e-mail
//   connect    { email, code }  → relie le compte et la première imprimante
//   tasks      { since? }       → { tasks: [...] } : impressions terminées, jusqu'à celle déjà connue (`since`), sinon tout l'historique
//   cover      { url }          → { type, data } : image d'une impression (base64)
//   status                      → { printer: { light, state, percent, remaining, at } }
//   light      { on }           → { printer }
//   disconnect
// Réponse toujours en 200 : { connected, device, … } ou { error: 'no_table' | 'reconnect' | 'blocked' | 'offline' | … }
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } })

const API = 'https://api.bambulab.com'
const MQTT_HOST = 'us.mqtt.bambulab.com'
const PUSHALL_EVERY = 5 * 60 * 1000 // une P1 peut ralentir si on lui demande son état complet plus souvent
const MAX_COVER = 4 * 1024 * 1024

class AppError extends Error { constructor(public code: string, public detail?: string) { super(code) } }

async function bambu(path: string, { token, body }: { token?: string; body?: unknown } = {}) {
  const r = await fetch(API + path, {
    method: body ? 'POST' : 'GET',
    headers: { Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body ? JSON.stringify(body) : undefined,
    signal: AbortSignal.timeout(15000),
  })
  const text = await r.text()
  if (!r.ok) {
    if ((r.status === 403 || r.status === 429) && /cloudflare/i.test(text)) throw new AppError('blocked', String(r.status))
    if (r.status === 429) throw new AppError('busy')
    if (token && (r.status === 401 || r.status === 403)) throw new AppError('reconnect')
    let code: unknown
    try { code = JSON.parse(text).code } catch { /* pas du JSON */ }
    if (path.endsWith('/user/login') && r.status === 400) throw new AppError(code === 1 ? 'code_expired' : 'code_refused')
    throw new AppError('bambu', String(r.status))
  }
  try { return text ? JSON.parse(text) : {} } catch { throw new AppError('bambu', 'réponse illisible') }
}

// Identifiant MQTT « u_<id> » : dans le jeton quand c'est un JWT, sinon demandé à Bambu Lab
async function mqttUser(token: string) {
  try {
    const name = JSON.parse(atob(token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).username
    if (name) return String(name)
  } catch { /* pas un JWT */ }
  const { uid } = await bambu('/v1/design-user-service/my/preference', { token })
  if (!uid) throw new AppError('bambu', 'compte sans identifiant')
  return `u_${uid}`
}

// ─── Historique ────────────────────────────────────────────────────────────

const hex = (c: unknown) => (/^#?[0-9a-f]{6}/i.test(String(c ?? '')) ? '#' + String(c).replace('#', '').slice(0, 6).toUpperCase() : '#808080')
const round1 = (n: number) => Math.round(n * 10) / 10

// Impression terminée (status 2) ou arrêtée (3) → ce dont l'app a besoin ; en cours ou inconnue → null
// `ams` = numéro d'emplacement à plat (AMS × 4 + emplacement). `amsId` / `slotId` restent souvent à 0 : ne pas s'y fier.
// → 1 à 16 = emplacement (1 à 4 sur le premier AMS), 0 = support externe (254 / 255), null = inconnu
const slotOf = (ams: unknown) => typeof ams !== 'number' ? null : ams >= 0 && ams < 16 ? ams + 1 : ams === 254 || ams === 255 ? 0 : null

function simplify(t: any) {
  if (t.status !== 2 && t.status !== 3) return null
  const start = Date.parse(t.startTime), end = Date.parse(t.endTime)
  if (!Number.isFinite(end)) return null
  const planned = Math.max(0, Number(t.costTime) || 0) / 60
  const real = Number.isFinite(start) ? Math.max(0, (end - start) / 60000) : planned
  const failed = t.status === 3
  // Poids et durée prévus viennent de la découpe. Arrêtée : on compte la part du temps passé.
  // Réussie : temps réel, plafonné pour ne pas compter une longue pause comme de l'impression.
  const minutes = !planned ? real : failed ? Math.min(real, planned) : real >= 2 ? Math.min(real, planned * 1.5) : planned
  const share = failed && planned ? Math.min(1, real / planned) : 1
  const used = (t.amsDetailMapping ?? []).filter((f: any) => Number(f.weight) > 0)
  const filaments = used.length
    ? used.map((f: any) => ({ material: (f.targetFilamentType || f.filamentType) ? String(f.targetFilamentType || f.filamentType).toUpperCase() : 'Inconnu', color: hex(f.targetColor || f.sourceColor), grams: round1(Number(f.weight) * share), slot: slotOf(f.ams) }))
    : Number(t.weight) > 0 ? [{ material: 'Inconnu', color: '#808080', grams: round1(Number(t.weight) * share) }] : []
  return {
    id: String(t.id), title: String(t.title || t.designTitle || 'Impression').trim() || 'Impression', cover: t.cover || null,
    started_at: new Date(Number.isFinite(start) ? start : end).toISOString(), ended_at: new Date(end).toISOString(),
    minutes: Math.round(minutes), failed, filaments, link: Number(t.designId) > 0 ? `https://makerworld.com/models/${t.designId}` : null,
  }
}

async function history(token: string, since?: string) {
  const seen = new Map<string, any>()
  let after = ''
  for (let page = 0; page < 60; page++) {
    const { hits = [], total = 0 } = await bambu(`/v1/user-service/my/tasks?limit=50${after && `&after=${after}`}`, { token })
    const before = seen.size
    for (const t of hits) seen.set(String(t.id), t)
    if (seen.size === before || seen.size >= total || (since && seen.has(since))) break // plus rien de nouveau
    after = String(hits[hits.length - 1].id)
  }
  return [...seen.values()].map(simplify).filter(Boolean)
}

async function cover(address: string) {
  let u: URL
  try { u = new URL(address) } catch { throw new AppError('bad_request') }
  // Images de Bambu Lab et de ses hébergeurs seulement : la fonction ne doit pas servir à lire n'importe quelle adresse
  if (u.protocol !== 'https:' || !/\.(bambulab\.com|bambulab\.cn|bblmw\.com|makerworld\.com|aliyuncs\.com|amazonaws\.com)$/.test(u.hostname)) throw new AppError('cover', u.hostname)
  const r = await fetch(u, { redirect: 'error', signal: AbortSignal.timeout(15000) })
  const type = r.headers.get('content-type') ?? ''
  if (!r.ok || Number(r.headers.get('content-length') ?? 0) > MAX_COVER) { await r.body?.cancel(); throw new AppError('cover', String(r.status)) }
  const bytes = new Uint8Array(await r.arrayBuffer())
  if (bytes.length > MAX_COVER) throw new AppError('cover', 'taille')
  let bin = ''
  for (let i = 0; i < bytes.length; i += 32768) bin += String.fromCharCode(...bytes.subarray(i, i + 32768))
  return { type: type.startsWith('image/') ? type : 'image/png', data: btoa(bin) }
}

// ─── Imprimante : MQTT 3.1.1, juste ce qu'il faut (connexion, abonnement, un message, réponses) ───

const enc = new TextEncoder(), dec = new TextDecoder()
const field = (s: string) => { const b = enc.encode(s); return [b.length >> 8, b.length & 255, ...b] }
function packet(head: number, body: number[]) {
  const len: number[] = []
  let n = body.length
  do { len.push((n % 128) | (n > 127 ? 128 : 0)); n = Math.floor(n / 128) } while (n)
  return new Uint8Array([head, ...len, ...body])
}

/** Envoie `message` à l'imprimante et lit ses rapports jusqu'à ce que `done(rapport)` dise vrai, ou null après `wait` ms. */
async function ask(account: any, message: unknown, done: (report: any) => boolean, wait = 8000) {
  const conn = await Deno.connectTls({ hostname: MQTT_HOST, port: 8883 })
  let over = false
  const timer = setTimeout(() => { over = true; try { conn.close() } catch { /* déjà fermée */ } }, wait)
  const send = async (p: Uint8Array) => { for (let i = 0; i < p.length;) i += await conn.write(p.subarray(i)) }
  let buf = new Uint8Array(0)
  const chunk = new Uint8Array(16384)
  // Un paquet MQTT complet : { type, body }
  const read = async () => {
    for (;;) {
      let len = 0, i = 1, shift = 0, ready = false
      while (i < buf.length && i < 5) { const b = buf[i++]; len += (b & 127) << shift; shift += 7; if (!(b & 128)) { ready = true; break } }
      if (ready && buf.length >= i + len) {
        const p = { head: buf[0], body: buf.slice(i, i + len) }
        buf = buf.slice(i + len)
        return p
      }
      const n = await conn.read(chunk)
      if (n === null) throw new AppError('mqtt', 'connexion fermée')
      const next = new Uint8Array(buf.length + n)
      next.set(buf); next.set(chunk.subarray(0, n), buf.length)
      buf = next
    }
  }
  try {
    await send(packet(0x10, [...field('MQTT'), 4, 0xc2, 0, 30, ...field(`print-${crypto.randomUUID()}`), ...field(account.mqtt_user), ...field(account.access_token)]))
    const ack = await read()
    if (ack.head >> 4 !== 2) throw new AppError('mqtt', 'réponse inattendue')
    if (ack.body[1] === 4 || ack.body[1] === 5) throw new AppError('reconnect')
    if (ack.body[1]) throw new AppError('mqtt', `refus ${ack.body[1]}`)
    await send(packet(0x82, [0, 1, ...field(`device/${account.device_id}/report`), 0]))
    for (;;) { // attendre l'abonnement avant d'écrire, sinon la réponse peut être perdue
      const p = await read()
      if (p.head >> 4 !== 9) continue
      if (p.body[2] === 0x80) throw new AppError('mqtt', 'abonnement refusé')
      break
    }
    await send(packet(0x30, [...field(`device/${account.device_id}/request`), ...enc.encode(JSON.stringify(message))]))
    for (;;) {
      const p = await read()
      if (p.head >> 4 !== 3) continue
      const topic = (p.body[0] << 8) + p.body[1]
      let report
      try { report = JSON.parse(dec.decode(p.body.subarray(2 + topic + ((p.head >> 1) & 3 ? 2 : 0)))) } catch { continue }
      if (done(report)) return report
    }
  } catch (err) {
    if (over) return null // pas de réponse à temps : imprimante éteinte ou hors ligne
    throw err
  } finally {
    clearTimeout(timer)
    if (!over) try { conn.close() } catch { /* déjà fermée */ }
  }
}

const lightOf = (r: any) => r?.print?.lights_report?.find((l: any) => l.node === 'chamber_light')?.mode

// ─────────────────────────────────────────────────────────────────────────────

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  let linked: { connected?: boolean; device?: string; printer?: unknown } = {} // compte déjà relié : l'app le sait même en cas d'erreur
  try {
    // `db` dit qui appelle ; `admin` ne sert qu'à la table des comptes
    const url = Deno.env.get('SUPABASE_URL')!
    const db = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } } })
    const { data: { user } } = await db.auth.getUser()
    if (!user) return json({ error: 'not_signed_in' })
    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { action, email, code, since, url: address, on } = await req.json()

    const { data: account, error: accountErr } = await admin.from('bambu_accounts').select('*').eq('user_id', user.id).maybeSingle()
    if (accountErr) return json({ error: 'no_table' })
    const save = async (values: Record<string, unknown>) => {
      const { error } = await admin.from('bambu_accounts').update(values).eq('user_id', user.id)
      if (error) throw new AppError('db', error.message)
    }

    if (action === 'send_code') {
      if (!/^\S+@\S+\.\S+$/.test(email ?? '')) return json({ error: 'bad_email' })
      await bambu('/v1/user-service/user/sendemail/code', { body: { email, type: 'codeLogin' } })
      return json({ sent: true })
    }

    if (action === 'connect') {
      if (!email || !code) return json({ error: 'bad_request' })
      const login = await bambu('/v1/user-service/user/login', { body: { account: email, code: String(code).trim() } })
      if (!login.accessToken) return json({ error: login.loginType === 'tfa' ? 'tfa' : 'code_refused' })
      const token = login.accessToken
      const { devices = [] } = await bambu('/v1/iot-service/api/user/bind', { token })
      const device = devices[0]
      const { error } = await admin.from('bambu_accounts').upsert({
        user_id: user.id, access_token: token, mqtt_user: await mqttUser(token),
        device_id: device?.dev_id ?? null, device_name: device?.name ?? null, printer: null, asked_at: null,
        expires_at: new Date(Date.now() + (Number(login.expiresIn) || 90 * 86400) * 1000).toISOString(),
      }, { onConflict: 'user_id' })
      if (error) throw new AppError('db', error.message)
      return json({ connected: true, device: device?.name ?? null })
    }

    if (action === 'disconnect') {
      const { error } = await admin.from('bambu_accounts').delete().eq('user_id', user.id)
      if (error) throw new AppError('db', error.message)
      return json({ connected: false })
    }

    if (!account) return json({ connected: false })
    const state = linked = { connected: true, device: account.device_name, printer: account.printer }
    if (account.expires_at && Date.parse(account.expires_at) < Date.now()) throw new AppError('reconnect')

    if (action === 'tasks') return json({ ...state, tasks: await history(account.access_token, since) })
    if (action === 'cover') return json(await cover(String(address)))

    if (action === 'status' || action === 'light') {
      if (!account.device_id) return json({ ...state, error: 'no_printer' })
      const now = new Date().toISOString()
      if (action === 'light') {
        const mode = on ? 'on' : 'off'
        const report = await ask(account, { system: { sequence_id: '0', command: 'ledctrl', led_node: 'chamber_light', led_mode: mode, led_on_time: 500, led_off_time: 500, loop_times: 0, interval_time: 0 } },
          (r) => lightOf(r) === mode || r.system?.command === 'ledctrl')
        if (!report) return json({ ...state, error: 'offline' })
        const result = report.system?.result
        if (result && String(result).toLowerCase() !== 'success') return json({ ...state, error: 'refused', message: String(report.system.reason ?? result).slice(0, 200) })
        const printer = { ...account.printer, offline: false, light: mode, at: account.printer?.offline ? now : account.printer?.at ?? now }
        await save({ printer })
        return json({ ...state, printer })
      }
      if (account.asked_at && Date.now() - Date.parse(account.asked_at) < PUSHALL_EVERY) return json(state)
      await save({ asked_at: now })
      const report = await ask(account, { pushing: { sequence_id: '0', command: 'pushall', version: 1, push_target: 1 } }, (r) => !!lightOf(r) && !!r.print?.gcode_state)
      const printer = report
        ? { light: lightOf(report), state: report.print.gcode_state, percent: report.print.mc_percent ?? null, remaining: report.print.mc_remaining_time ?? null, title: report.print.subtask_name ?? null, at: now }
        : { offline: true, at: now }
      await save({ printer })
      return json({ ...state, printer })
    }
    return json({ error: 'bad_request' })
  } catch (err) {
    if (err instanceof AppError) return json({ ...linked, error: err.code, message: err.detail })
    return json({ ...linked, error: 'internal', message: String(err).slice(0, 300) })
  }
})
