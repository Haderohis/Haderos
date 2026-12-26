// Notifications push (PWA) : abonnement de l'appareil, enregistré dans push_subscriptions.
// Utilisé pour la fin du minuteur de repos (Sport), le mot du jour (accueil) et la veille d'un événement (calendrier) : la notification arrive même app fermée.
// Clé VAPID publique (la clé privée est uniquement dans les secrets Supabase, communs à rest-alarm, daily-message et event-reminder).
import { supabase } from './supabase'

export const VAPID_PUBLIC_KEY = 'BJYakykJaVv-uGXqqsDb18I5p0t6-9h8XUN7XtSc-9jk3fMXVMm_NxEU5vEsptRdrTKKHSJ1xYRJQ2U-_O_fVIg'

export const pushSupported = () =>
  typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window

function b64ToUint8(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4)
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

// À appeler pendant un toucher : demande l'autorisation une seule fois (le navigateur l'exige dans un geste).
export function askPushPermission() {
  if (!pushSupported() || Notification.permission !== 'default') return
  try { Notification.requestPermission().then((p) => { if (p === 'granted') ensurePushSubscription() }) } catch { /* rien */ }
}

// Activer depuis un bouton : demande l'autorisation puis enregistre l'appareil. → true si tout est prêt.
export async function enablePush() {
  if (!pushSupported()) return false
  if (Notification.permission === 'default') { try { await Notification.requestPermission() } catch { /* rien */ } }
  return ensurePushSubscription()
}

let ensured = null
// Abonne l'appareil (si autorisé) et enregistre l'abonnement. Renvoie true si les push sont prêtes.
export function ensurePushSubscription() {
  if (!pushSupported() || Notification.permission !== 'granted') return Promise.resolve(false)
  if (ensured) return ensured
  ensured = (async () => {
    try {
      // `ready` n'aboutit jamais si le service worker n'a pas pu s'enregistrer : ne pas rester bloqué sur « Un instant… »
      const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(() => r(null), 10000))])
      if (!reg) return false
      let sub = await reg.pushManager.getSubscription()
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(VAPID_PUBLIC_KEY) })
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return false
      const j = sub.toJSON()
      const { error } = await supabase.from('push_subscriptions').upsert(
        { user_id: user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth },
        { onConflict: 'endpoint' },
      )
      return !error
    } catch { return false }
  })()
  ensured.then((ok) => { if (!ok) ensured = null })
  return ensured
}

// Diagnostic (Paramètres → Notifications) : vérifie chaque maillon et dit lequel casse.
// → [{ id, label, ok, detail }] ; s'arrête à la première étape en échec.
export async function diagnosePush({ sendTest = true } = {}) {
  const steps = []
  const step = (id, label, ok, detail = '') => { steps.push({ id, label, ok, detail }); return ok }

  if (!step('support', 'Navigateur compatible', pushSupported(),
    'Ce navigateur ne gère pas les notifications push. Sur iPhone, il faut ouvrir l’app installée sur l’écran d’accueil.')) return steps

  let perm = Notification.permission
  if (perm === 'default') { try { perm = await Notification.requestPermission() } catch { /* rien */ } }
  if (!step('permission', 'Autorisation des notifications', perm === 'granted',
    perm === 'denied'
      ? 'Bloquées pour ce site. Android : appui long sur l’icône de l’app → Infos → Notifications → Autoriser (ou réglages du site dans Chrome).'
      : 'Autorisation pas encore donnée.')) return steps

  const reg = await Promise.race([navigator.serviceWorker.getRegistration(), new Promise(r => setTimeout(() => r(null), 3000))])
  if (!step('sw', 'Service worker actif', !!reg?.active, 'Pas de service worker : recharge l’app (il n’existe que sur le site en ligne, pas en développement).')) return steps

  let sub
  try {
    sub = await reg.pushManager.getSubscription()
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64ToUint8(VAPID_PUBLIC_KEY) })
  } catch (e) { sub = null; steps.push({ id: 'sub', label: 'Abonnement de l’appareil', ok: false, detail: `Le navigateur refuse l’abonnement (${e?.message ?? e}).` }); return steps }
  step('sub', 'Abonnement de l’appareil', true)

  const { data: { user } } = await supabase.auth.getUser()
  if (!step('user', 'Connecté', !!user, 'Reconnecte-toi.')) return steps
  const j = sub.toJSON()
  const { error: subErr } = await supabase.from('push_subscriptions').upsert(
    { user_id: user.id, endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth }, { onConflict: 'endpoint' })
  if (!step('table', 'Appareil enregistré dans Supabase', !subErr,
    `${subErr?.message ?? ''} → lance supabase/push_rest_alarm.sql dans Supabase (SQL Editor).`)) return steps
  ensured = Promise.resolve(true)

  if (!sendTest) return steps
  const { data: alarm, error: alarmErr } = await supabase.from('rest_alarms')
    .insert({ user_id: user.id, fire_at: new Date(Date.now() + 8000).toISOString() }).select('id').single()
  if (!step('alarm', 'Table des alarmes', !alarmErr && !!alarm,
    `${alarmErr?.message ?? ''} → lance supabase/push_rest_alarm.sql dans Supabase (SQL Editor).`)) return steps

  const { data, error } = await supabase.functions.invoke('rest-alarm', { body: { alarm_id: alarm.id, test: true } })
  if (error) {
    const status = error.context?.status
    step('fn', 'Fonction rest-alarm', false, status === 404
      ? 'La fonction n’est pas déployée : supabase functions deploy rest-alarm.'
      : `La fonction répond en erreur (${status ?? error.message}). Regarde ses logs dans Supabase → Edge Functions → rest-alarm.`)
    return steps
  }
  if (data?.error) {
    const why = {
      no_vapid: 'Les secrets VAPID_PUBLIC_KEY / VAPID_PRIVATE_KEY / VAPID_SUBJECT manquent (Supabase → Edge Functions → Secrets).',
      not_signed_in: 'La fonction ne te reconnaît pas : reconnecte-toi.',
      alarm_not_found: 'La fonction ne voit pas l’alarme (table rest_alarms ou ses droits).',
    }[data.error] ?? `Erreur : ${data.error}`
    step('fn', 'Fonction rest-alarm', false, why)
    return steps
  }
  step('fn', 'Fonction rest-alarm', true, data?.devices != null ? `${data.devices} appareil${data.devices > 1 ? 's' : ''} abonné${data.devices > 1 ? 's' : ''}` : '')
  step('sent', 'Notification de test programmée', true, 'Elle arrive dans 8 secondes. Si rien n’arrive : l’envoi lui-même échoue (logs de la fonction rest-alarm dans Supabase), ou l’ancienne version de la fonction est déployée et cache la notification quand l’app est ouverte : quitte l’app pour voir.')
  return steps
}
