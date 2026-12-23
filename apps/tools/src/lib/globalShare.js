import { supabase } from './supabase'
import { toDateStr } from './date'

// Partage global (Paramètres → Partage) : agenda + collection dans les deux sens, et mot du jour.
// Tables et fonctions : supabase/global_share.sql

export const personName = (p) =>
  p?.display_name || `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Utilisateur'
export const personFirstName = (p) => p?.first_name || p?.display_name || 'Quelqu’un'
export const personInitials = (p) =>
  (((p?.first_name?.[0] ?? '') + (p?.last_name?.[0] ?? '')) || p?.display_name?.slice(0, 2) || '?').toUpperCase()

export const PROFILE_COLS = 'id, first_name, last_name, display_name'

const loadProfiles = async (ids) => {
  if (!ids.length) return []
  const { data } = await supabase.from('profiles').select(PROFILE_COLS).in('id', ids)
  return data ?? []
}

/** Mes partages globaux : { shares: [{ id, status, incoming, person }], missing } (missing = SQL pas encore lancé). */
export async function fetchGlobalShares(userId) {
  const { data, error } = await supabase
    .from('global_shares')
    .select('id, owner_id, shared_with_id, status')
    .or(`owner_id.eq.${userId},shared_with_id.eq.${userId}`)
    .order('created_at')
  if (error) return { shares: [], error, missing: ['42P01', 'PGRST205'].includes(error.code) }
  const other = (s) => (s.owner_id === userId ? s.shared_with_id : s.owner_id)
  const profiles = await loadProfiles(data.map(other))
  return {
    missing: false,
    shares: data.map(s => ({
      id: s.id,
      status: s.status,
      incoming: s.shared_with_id === userId, // invitation reçue
      person: profiles.find(p => p.id === other(s)) ?? { id: other(s) },
    })),
  }
}

/** Personnes avec qui l'agenda ou la collection sont déjà partagés (à proposer en premier). */
export async function fetchTabPartners(userId) {
  const rows = await Promise.all(['calendar_shares', 'collection_shares'].map(t =>
    supabase.from(t).select('owner_id, shared_with_id')
      .or(`owner_id.eq.${userId},shared_with_id.eq.${userId}`).eq('status', 'accepted')))
  const ids = rows.flatMap(r => r.data ?? []).map(s => (s.owner_id === userId ? s.shared_with_id : s.owner_id))
  return loadProfiles([...new Set(ids)])
}

export async function searchPeople(userId, term) {
  const safe = term.trim().replace(/[%,()"\\]/g, '')
  if (!safe) return []
  const { data } = await supabase.from('profiles').select(PROFILE_COLS)
    .neq('id', userId)
    .or(`display_name.ilike.%${safe}%,first_name.ilike.%${safe}%,last_name.ilike.%${safe}%`)
    .limit(5)
  return data ?? []
}

export const notify = (userId, type, message, data) =>
  supabase.from('notifications').insert({ user_id: userId, type, message, read: false, ...(data ? { data } : {}) })

export async function inviteGlobal(userId, myName, person) {
  // L'autre a pu m'inviter entre-temps : l'index unique par paire renvoie alors une erreur, la liste est rechargée.
  const { data: share, error } = await supabase.from('global_shares')
    .insert({ owner_id: userId, shared_with_id: person.id }).select('id').single()
  if (error) return error
  await notify(person.id, 'global_share_request',
    `${myName} souhaite tout partager avec toi : agenda, collection et mot du jour.`,
    { share_id: share.id, owner_id: userId, recipient_name: personName(person) })
  return null
}

export async function acceptGlobal(shareId, ownerId, myName) {
  const { data, error } = await supabase.rpc('accept_global_share', { p_share: shareId })
  if (error) return error
  if (data && ownerId) await notify(ownerId, 'global_share_accepted', `${myName} a accepté de tout partager avec toi.`)
  return null
}

/** Arrêter un partage, refuser ou annuler une invitation. */
export async function stopGlobal(shareId) {
  const { error } = await supabase.rpc('stop_global_share', { p_share: shareId })
  return error
}

// ─── Mot du jour ────────────────────────────────────────────────────────────

export const MESSAGE_MAX = 160

/** Mots d'aujourd'hui : { received, sent }. Ceux des jours passés ne sont plus affichés, puis effacés. */
export async function fetchDailyMessages(userId) {
  const now = new Date()
  const { data, error } = await supabase.from('daily_messages')
    .select('id, from_id, to_id, body, visual, created_at')
    .eq('day', toDateStr(now)).order('created_at', { ascending: false })
  if (error) return { received: [], sent: [], error }
  // Un jour de marge : l'autre personne peut être dans un fuseau en retard sur le mien.
  const limit = toDateStr(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1))
  supabase.from('daily_messages').delete().lt('day', limit).then(() => {})
  return { received: data.filter(m => m.to_id === userId), sent: data.filter(m => m.from_id === userId) }
}

/** → { error } ou { push } : push = promesse du résultat de la notification, null pour une simple modification. */
export async function sendDailyMessage({ userId, myName, toId, body, visual, isNew }) {
  const { data, error } = await supabase.from('daily_messages').upsert(
    { from_id: userId, to_id: toId, day: toDateStr(new Date()), body, visual },
    { onConflict: 'from_id,to_id,day' }).select('id').single()
  if (error) return { error }
  if (!isNew) return { push: null }
  await notify(toId, 'daily_message', `${myName} t’a laissé un mot sur ton accueil.`)
  return { push: pushDailyMessage(data.id) }
}

/** Notification sur le téléphone du destinataire → 'sent' | 'no_device' | 'failed' (le mot, lui, est déjà envoyé). */
async function pushDailyMessage(messageId) {
  try {
    const { data, error } = await supabase.functions.invoke('daily-message', { body: { message_id: messageId } })
    if (error || data?.error) { console.warn('daily-message', data?.error ?? error); return 'failed' }
    return data.sent > 0 ? 'sent' : data.devices > 0 ? 'failed' : 'no_device'
  } catch { return 'failed' }
}

export async function deleteDailyMessage(id) {
  const { error } = await supabase.from('daily_messages').delete().eq('id', id)
  return error
}
