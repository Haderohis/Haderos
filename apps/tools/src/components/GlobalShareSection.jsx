import { useCallback, useEffect, useState } from 'react'
import { useProfile } from '../hooks/useProfile'
import { fetchGlobalShares, inviteGlobal, acceptGlobal, stopGlobal, personName } from '../lib/globalShare'
import { SharePanel } from './Share'

// Paramètres → Partage : une seule invitation ouvre l'agenda, la collection (deux sens) et le mot du jour.
// Volontairement réduit à la recherche et aux partages en cours (demande utilisateur 2026-12-23).
export default function GlobalShareSection({ user }) {
  const me = useProfile(user)
  const [shares, setShares] = useState(null) // null = chargement
  const [state, setState] = useState('ok')   // ok | missing | error

  const load = useCallback(async () => {
    if (!user) return
    const { shares, error, missing } = await fetchGlobalShares(user.id)
    setState(missing ? 'missing' : error ? 'error' : 'ok')
    setShares(shares)
  }, [user])

  useEffect(() => {
    load()
    const onVisible = () => { if (!document.hidden) load() }
    window.addEventListener('global-share-change', load)
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      window.removeEventListener('global-share-change', load)
      document.removeEventListener('visibilitychange', onVisible)
    }
  }, [load])

  const run = async (action) => { const error = await action; await load(); return error }

  return (
    <div className="bg-surface border border-line rounded-[24px] p-5">
      <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em] mb-3">Partage</p>
      {state === 'missing' ? (
        <p className="text-[13px] text-muted">Lance <span className="text-dark font-semibold">supabase/global_share.sql</span> dans Supabase (SQL Editor) pour activer le partage.</p>
      ) : (
        <SharePanel userId={user?.id} shares={shares} failed={state === 'error'} onRetry={load} addLabel="Inviter"
          stopNote="L’Agenda et la Collection ne seront plus partagés non plus."
          onAdd={p => run(inviteGlobal(user.id, personName(me), p))}
          onAccept={s => run(acceptGlobal(s.id, s.person.id, personName(me)))}
          onStop={s => run(stopGlobal(s.id))} />
      )}
    </div>
  )
}
