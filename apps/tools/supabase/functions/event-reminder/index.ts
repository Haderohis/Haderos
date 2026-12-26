// Supabase Edge Function « event-reminder » : la veille d'un événement du calendrier, prévient sur leur téléphone
// les personnes qui y participent (l'auteur, plus celles qui partagent son agenda si « participe » est coché).
//
// Appelée par la tâche planifiée de supabase/event_reminder.sql, pas par l'app. Elle n'agit qu'entre 19 h et 21 h,
// heure de Paris : la tâche tourne en UTC, trop large, pour tomber juste été comme hiver. Le 2e passage (20 h)
// rattrape les événements ajoutés entre-temps.
// calendar_reminders garde ce qui est déjà parti : la relancer n'envoie jamais deux fois le même rappel,
// et un événement déplacé à une autre date a droit à un nouveau rappel.
// Réponse : { events, people, sent } ou { skipped } ou { error }.
// Mêmes secrets que rest-alarm : VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
import { createClient } from 'npm:@supabase/supabase-js@2'
import webpush from 'npm:web-push@3.6.7'

const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' } })
const FIRST_HOUR = 19, LAST_HOUR = 20

type Event = { id: string; user_id: string; title: string; event_date: string; start_time: string | null; is_shared: boolean }

// Heure et date de demain à Paris
function parisNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Paris', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23',
  }).formatToParts(new Date())
  const get = (type: string) => Number(parts.find((p) => p.type === type)!.value)
  const tomorrow = new Date(Date.UTC(get('year'), get('month') - 1, get('day') + 1)).toISOString().slice(0, 10)
  return { hour: get('hour'), tomorrow }
}

const listNames = (names: string[]) =>
  names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0]

Deno.serve(async () => {
  try {
    const { hour, tomorrow } = parisNow()
    if (hour < FIRST_HOUR || hour > LAST_HOUR) return json({ skipped: 'hour', hour })

    const pub = Deno.env.get('VAPID_PUBLIC_KEY'), priv = Deno.env.get('VAPID_PRIVATE_KEY')
    if (!pub || !priv) return json({ error: 'no_vapid' })
    webpush.setVapidDetails(Deno.env.get('VAPID_SUBJECT') ?? 'mailto:admin@example.com', pub, priv)
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!)

    const { data: events, error: eventsError } = await admin.from('calendar_events')
      .select('id, user_id, title, event_date, start_time, is_shared')
      .eq('event_date', tomorrow).order('start_time', { ascending: true, nullsFirst: true })
    if (eventsError) return json({ error: eventsError.message })
    if (!events?.length) return json({ events: 0, people: 0, sent: 0 })

    // Qui participe : la même règle que « Je participe » dans le calendrier
    const { data: shares, error: sharesError } = await admin.from('calendar_shares')
      .select('owner_id, shared_with_id').eq('status', 'accepted')
      .in('owner_id', [...new Set(events.map((e: Event) => e.user_id))])
    if (sharesError) return json({ error: sharesError.message })
    const people = new Map<string, string[]>(events.map((e: Event) => [e.id, [
      e.user_id,
      ...(e.is_shared ? (shares ?? []).filter((s) => s.owner_id === e.user_id).map((s) => s.shared_with_id) : []),
    ]]))

    // Réserver les rappels avant d'envoyer : seules les lignes nouvelles reviennent
    const { data: claimed, error: claimError } = await admin.from('calendar_reminders')
      .upsert(events.flatMap((e: Event) => people.get(e.id)!.map((user_id) => ({ event_id: e.id, user_id, event_date: e.event_date }))),
        { onConflict: 'event_id,user_id,event_date', ignoreDuplicates: true })
      .select('event_id, user_id')
    if (claimError) return json({ error: claimError.message })
    if (!claimed?.length) return json({ events: events.length, people: 0, sent: 0 })

    const userIds = [...new Set(claimed.map((c) => c.user_id as string))]
    const [{ data: profiles }, { data: subs }] = await Promise.all([
      admin.from('profiles').select('id, first_name, display_name').in('id', [...new Set([...people.values()].flat())]),
      admin.from('push_subscriptions').select('id, user_id, endpoint, p256dh, auth').in('user_id', userIds),
    ])
    const nameOf = (id: string) => {
      const p = profiles?.find((x) => x.id === id)
      return p?.first_name || p?.display_name
    }

    // Une seule notification par personne, même avec plusieurs événements
    const messages = userIds.map((userId) => {
      const mine = events.filter((e: Event) => claimed.some((c) => c.event_id === e.id && c.user_id === userId))
      const time = (e: Event) => e.start_time?.slice(0, 5)
      if (mine.length > 1) {
        return { userId, tag: `event-reminder-${mine[0].id}`, title: `Demain : ${mine.length} événements`, body: mine.map((e: Event) => [time(e), e.title].filter(Boolean).join(' ')).join(', ') }
      }
      const e: Event = mine[0]
      const others = people.get(e.id)!.filter((id) => id !== userId).map(nameOf).filter(Boolean) as string[]
      const details = [time(e) && `À ${time(e)}`, others.length && `${time(e) ? 'avec' : 'Avec'} ${listNames(others)}`].filter(Boolean)
      return { userId, tag: `event-reminder-${mine[0].id}`, title: `Demain : ${e.title}`, body: details.join(' ') || 'C’est noté dans ton calendrier.' }
    })

    // Dans la cloche aussi : c'est tout ce que voit une personne sans notifications sur son téléphone
    const { error: bellError } = await admin.from('notifications').insert(messages.map((m) => ({
      user_id: m.userId, type: 'calendar_reminder', message: `${m.title}. ${m.body}`, read: false,
    })))
    if (bellError) console.error('bell failed', bellError.message)

    const results = await Promise.all(messages.flatMap((m) => (subs ?? []).filter((s) => s.user_id === m.userId).map(async (s) => {
      const payload = JSON.stringify({ title: m.title, body: m.body, tag: m.tag, url: '/tools/calendar', kind: 'event' })
      try {
        // Gardée 12 h par le service push si le téléphone est éteint
        await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 12 * 3600, urgency: 'high' })
        return true
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode
        console.error('push failed', code, String(e))
        if (code === 404 || code === 410) await admin.from('push_subscriptions').delete().eq('id', s.id) // abonnement expiré
        return false
      }
    })))
    return json({ events: events.length, people: messages.length, sent: results.filter(Boolean).length })
  } catch (e) {
    return json({ error: String(e) })
  }
})
