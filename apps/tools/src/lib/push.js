// Notifications push (PWA) : abonnement de l'appareil, enregistré dans push_subscriptions.
// Utilisé pour la fin du minuteur de repos (Sport) : la notification arrive même app fermée.
// Clé VAPID publique (la clé privée est uniquement dans les secrets Supabase de la fonction rest-alarm).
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

let ensured = null
// Abonne l'appareil (si autorisé) et enregistre l'abonnement. Renvoie true si les push sont prêtes.
export function ensurePushSubscription() {
  if (!pushSupported() || Notification.permission !== 'granted') return Promise.resolve(false)
  if (ensured) return ensured
  ensured = (async () => {
    try {
      const reg = await navigator.serviceWorker.ready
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
