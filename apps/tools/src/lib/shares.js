import { useCallback, useEffect, useState } from 'react'
import { supabase } from './supabase'
import { useProfile } from '../hooks/useProfile'
import { knownPerson, loadProfiles, notify, personName } from './globalShare'

// Données de la fenêtre de partage commune (components/Share.jsx). Deux familles :
// - par invitation, dans les deux sens : agenda et collection (useTabShares) ;
// - direct, élément par élément, colonne shared_with : moments et voyages (useItemShares).

const TABS = {
  calendar_shares: { type: 'calendar_share', what: 'son calendrier' },
  collection_shares: { type: 'collection_share', what: 'sa collection' },
}

/** Accepte une invitation d'onglet et crée le partage dans l'autre sens. */
export async function acceptTabShare(table, { shareId, ownerId, userId, myName }) {
  const { type, what } = TABS[table]
  const results = await Promise.all([
    supabase.from(table).update({ status: 'accepted' }).eq('id', shareId),
    ownerId ? supabase.from(table).upsert(
      { owner_id: userId, shared_with_id: ownerId, status: 'accepted' },
      { onConflict: 'owner_id,shared_with_id' },
    ) : {},
  ])
  const error = results.find(r => r.error)?.error
  if (error) return error
  if (ownerId) await notify(ownerId, `${type}_accepted`, `${myName} a accepté de partager ${what} avec toi.`)
  return null
}

const inviteTab = async (table, userId, myName, person) => {
  const { type, what } = TABS[table]
  const { data: share, error } = await supabase.from(table)
    .upsert({ owner_id: userId, shared_with_id: person.id, status: 'pending' }, { onConflict: 'owner_id,shared_with_id' })
    .select().single()
  if (error) return error
  await notify(person.id, `${type}_request`, `${myName} souhaite partager ${what} avec toi.`,
    { share_id: share.id, owner_id: userId, recipient_name: personName(person) })
  return null
}

// Deux appels séparés (RLS : propriétaire ou destinataire)
const stopTab = async (table, userId, otherId) => {
  const results = await Promise.all([
    supabase.from(table).delete().eq('owner_id', userId).eq('shared_with_id', otherId),
    supabase.from(table).delete().eq('owner_id', otherId).eq('shared_with_id', userId),
  ])
  return results.find(r => r.error)?.error ?? null
}

// Une ligne par personne, même si le partage existe dans les deux sens : la plus utile gagne
const rank = (s) => (s.status === 'accepted' ? 0 : s.status === 'pending' ? (s.incoming ? 1 : 2) : 3)

/** Partages de l'agenda (`calendar_shares`) ou de la collection (`collection_shares`), pour <ShareSheet>. */
export function useTabShares(table, user, onChange) {
  const me = useProfile(user)
  const userId = user?.id
  const [shares, setShares] = useState(null)
  const [failed, setFailed] = useState(false)

  const load = useCallback(async () => {
    if (!userId) return
    const { data, error } = await supabase.from(table).select('id, status, shared_with_id, owner_id')
      .or(`owner_id.eq.${userId},shared_with_id.eq.${userId}`)
    setFailed(!!error)
    if (error) return
    const rows = data
      .map(s => ({ id: s.id, status: s.status, incoming: s.shared_with_id === userId, other: s.owner_id === userId ? s.shared_with_id : s.owner_id }))
      .filter(s => !(s.incoming && s.status === 'declined')) // refusée par moi : je peux toujours inviter cette personne
      .sort((a, b) => rank(a) - rank(b))
    const list = rows.filter((s, i) => rows.findIndex(r => r.other === s.other) === i)
    const profiles = await loadProfiles(list.map(s => s.other))
    setShares(list.map(s => ({ ...s, person: profiles.find(p => p.id === s.other) ?? { id: s.other } })))
  }, [table, userId])

  useEffect(() => {
    load()
    if (!userId) return
    const channel = supabase.channel(`share_sheet:${table}:${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table }, load).subscribe()
    return () => supabase.removeChannel(channel)
  }, [table, userId, load])

  const run = async (action) => {
    const error = await action
    await load()
    if (!error) onChange?.()
    return error
  }
  // Réponse donnée ici : la demande n'a plus à attendre dans la cloche
  const clearRequest = (s) => supabase.from('notifications').delete()
    .eq('user_id', userId).eq('type', `${TABS[table].type}_request`).eq('data->>share_id', s.id).then(() => {}, () => {})

  return {
    shares, failed, onRetry: load,
    onAdd: (person) => run(inviteTab(table, userId, personName(me), person)),
    onStop: (s) => { if (s.incoming && s.status === 'pending') clearRequest(s); return run(stopTab(table, userId, s.other)) },
    onAccept: (s) => { clearRequest(s); return run(acceptTabShare(table, { shareId: s.id, ownerId: s.other, userId, myName: personName(me) })) },
  }
}

/** Profils des personnes d'une liste d'ids, au format attendu par la fenêtre (null pendant le chargement). */
export function useSharePeople(ids) {
  const key = ids.join(',')
  const [loaded, setLoaded] = useState(null) // key des profils déjà demandés
  useEffect(() => {
    let on = true
    const done = () => { if (on) setLoaded(key) }
    loadProfiles(key ? key.split(',') : []).then(done, done)
    return () => { on = false }
  }, [key])
  if (loaded !== key && ids.some(id => !knownPerson(id))) return null
  return ids.map(id => ({ id, status: 'accepted', person: knownPerson(id) ?? { id } }))
}

const ITEMS = {
  timeline_moments: { type: 'timeline_shared', what: 'un moment' },
  trips: { type: 'trip_shared', what: 'un voyage' },
}

/** Prévient les personnes à qui on vient d'ouvrir un moment ou un voyage. */
export async function notifyItemShared(table, people, me, title) {
  if (!people.length) return
  const { type, what } = ITEMS[table]
  const by = me ? personName(me) : 'Quelqu’un'
  await Promise.all(people.map(p => notify(p.id, type, `${by} a partagé ${what} avec toi : ${title}`)))
}

/** Partage d'un moment ou d'un voyage déjà enregistré : effet immédiat. onChange(ids) après chaque changement. */
export function useItemShares(table, item, me, onChange) {
  const ids = item.shared_with ?? []
  const shares = useSharePeople(ids)
  const save = async (next) => {
    const { error } = await supabase.from(table).update({ shared_with: next, updated_at: new Date().toISOString() })
      .eq('id', item.id).select('id').single()
    if (!error) onChange(next)
    return error
  }
  return {
    shares,
    onAdd: async (person) => {
      const error = await save([...ids, person.id])
      if (!error) await notifyItemShared(table, [person], me, item.title)
      return error
    },
    onStop: (s) => save(ids.filter(id => id !== s.id)),
  }
}
