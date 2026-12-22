// Supabase Edge Function « daily-message » : prévient sur son téléphone la personne qui reçoit un mot du jour.
//
// Appel depuis l'app, juste après l'envoi : supabase.functions.invoke('daily-message', { body: { message_id } })
//   La fonction vérifie que le mot vient bien de la personne connectée et qu'il vient d'être écrit, puis notifie
//   tous les appareils abonnés du destinataire (push_subscriptions).
// Réponse : { devices, sent } ou { error }. Le texte du mot n'est pas mis dans la notification (écran verrouillé).
// Mêmes secrets que rest-alarm : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { ...CORS, 'Content-Type': 'application/json' } })
const FRESH_MS = 5 * 60_000 // un mot plus ancien ne déclenche plus rien (pas de relance en boucle)

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS })
  try {
    const pub = Deno.env.get('VAPID_PUBLIC_KEY'), priv = Deno.env.get('VAPID_PRIVATE_KEY')
    if (!pub || !priv) return json({ error: 'no_vapid' })
    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', pub, priv)

    const url = Deno.env.get('SUPABASE_URL')!
    const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
      global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    })
    const { data: { user } } = await asUser.auth.getUser()
    if (!user) return json({ error: 'not_signed_in' })

    const { message_id } = await req.json()
    // Lu avec les droits de la personne, et seulement si elle en est l'auteur
    const { data: msg } = await asUser.from('daily_messages').select('id, to_id, created_at')
      .eq('id', message_id).eq('from_id', user.id).maybeSingle()
    if (!msg) return json({ error: 'message_not_found' })
    if (Date.now() - new Date(msg.created_at).getTime() > FRESH_MS) return json({ error: 'too_old' })

    const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)
    const [{ data: author }, { data: subs, error: subsError }] = await Promise.all([
      admin.from('profiles').select('first_name, display_name').eq('id', user.id).maybeSingle(),
      admin.from('push_subscriptions').select('id, endpoint, p256dh, auth').eq('user_id', msg.to_id),
    ])
    if (subsError) return json({ error: 'no_subscriptions_table' })

    const name = author?.first_name || author?.display_name
    const payload = JSON.stringify({
      title: name ? `${name} t’a laissé un mot` : 'Un mot t’attend',
      body: 'Ouvre l’accueil pour le lire. Il s’efface à minuit.',
      tag: `daily-message-${user.id}`, url: '/tools/', kind: 'message',
    })
    const results = await Promise.all((subs ?? []).map(async (s) => {
      try {
        // Gardée 6 h par le service push si le téléphone est éteint
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 6 * 3600, urgency: 'high' })
        return 'sent'
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        console.error('push failed', code, String(e))
        if (code !== 404 && code !== 410) return 'failed'
        await admin.from('push_subscriptions').delete().eq('id', s.id) // abonnement expiré
        return 'expired'
      }
    }))
    return json({ devices: results.filter((r) => r !== 'expired').length, sent: results.filter((r) => r === 'sent').length })
  } catch (e) {
    return json({ error: String(e) })
  }
})
