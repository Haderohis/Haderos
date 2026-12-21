// Supabase Edge Function « rest-alarm » : envoie une notification push à la fin du minuteur de repos (Sport).
// Pourquoi côté serveur : quand l'app est en arrière-plan, le téléphone gèle ses minuteurs ; une notification
// push arrive quand même, avec le son et la vibration des notifications Android, sans couper la musique.
//
// Appel depuis l'app : supabase.functions.invoke('rest-alarm', { body: { alarm_id } })
//   L'app a d'abord inséré la ligne rest_alarms (fire_at). La fonction répond tout de suite, attend en tâche
//   de fond jusqu'à fire_at, vérifie que l'alarme existe encore (« Passer » la supprime), puis notifie
//   tous les appareils abonnés de l'utilisateur (push_subscriptions).
// Secrets : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (ex. mailto:…).
// Limite : la tâche de fond doit finir avant la limite d'exécution des Edge Functions (150 s en offre gratuite).
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } })
const MAX_WAIT_MS = 140_000

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const pub = Deno.env.get('VAPID_PUBLIC_KEY'), priv = Deno.env.get('VAPID_PRIVATE_KEY')
    if (!pub || !priv) return json({ error: 'no_vapid' })
    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', pub, priv)

    const asUser = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await asUser.auth.getUser()
    if (!user) return json({ error: 'not_signed_in' })

    const { alarm_id, test } = await req.json()
    const { data: alarm } = await asUser.from('rest_alarms').select('id, fire_at').eq('id', alarm_id).maybeSingle()
    if (!alarm) return json({ error: 'alarm_not_found' })

    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const { count: devices } = await admin.from('push_subscriptions').select('id', { count: 'exact', head: true }).eq('user_id', user.id)
    const wait = Math.max(0, Math.min(MAX_WAIT_MS, new Date(alarm.fire_at).getTime() - Date.now()))

    const task = (async () => {
      await new Promise((r) => setTimeout(r, wait))
      // Annulée entre-temps (« Passer », nouvelle série…) ?
      const { data: still } = await admin.from('rest_alarms').delete().eq('id', alarm.id).select('id')
      if (!still?.length) return
      const { data: subs } = await admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', user.id)
      // test = bouton « Tester » de Paramètres → Notifications : affichée même si l'app est à l'écran
      const payload = JSON.stringify(test
        ? { title: 'Test de notification', body: 'Les notifications de fin de repos marchent ✅', tag: 'rest-test', url: '/tools/settings', kind: 'test' }
        : { title: 'Repos terminé', body: 'C’est reparti pour la série suivante 💪', tag: 'rest-timer', url: '/tools/sport', kind: 'rest' })
      await Promise.all((subs ?? []).map(async (s) => {
        try {
          await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 60, urgency: 'high' })
        } catch (e) {
          console.error('push failed', (e as { statusCode?: number }).statusCode, String(e))
          // Abonnement expiré : on le supprime
          const code = (e as { statusCode?: number }).statusCode
          if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id)
        }
      }))
    })()
    // @ts-ignore EdgeRuntime est fourni par Supabase
    if (typeof EdgeRuntime !== 'undefined') EdgeRuntime.waitUntil(task); else await task
    return json({ scheduled: true, wait, devices: devices ?? 0 })
  } catch (e) {
    return json({ error: String(e) })
  }
})
