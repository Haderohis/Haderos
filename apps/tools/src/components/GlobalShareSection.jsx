import { useCallback, useEffect, useState } from 'react'
import PushOptIn from './PushOptIn'
import { useProfile } from '../hooks/useProfile'
import {
  fetchGlobalShares, fetchTabPartners, searchPeople, inviteGlobal, acceptGlobal, stopGlobal,
  personName, personFirstName, personInitials,
} from '../lib/globalShare'

const NOMIN = { minWidth: 0, minHeight: 0 }

function Person({ person, sub, children }) {
  return (
    <div className="flex items-center gap-3 min-h-[52px] py-1.5">
      <div className="w-9 h-9 shrink-0 rounded-full bg-elevated border border-line-strong flex items-center justify-center">
        <span className="text-[12px] font-semibold text-dark">{personInitials(person)}</span>
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-medium text-dark truncate">{personName(person)}</p>
        {sub && <p className="text-[12px] text-muted">{sub}</p>}
      </div>
      {children}
    </div>
  )
}

const Pill = ({ primary, danger, ...props }) => (
  <button {...props} style={NOMIN}
    className={`h-9 px-3.5 shrink-0 rounded-full text-[12px] font-semibold disabled:opacity-50 ${
      primary ? 'bg-primary text-on-primary' : danger ? 'bg-[#FF5A5F]/15 text-[#FF5A5F]' : 'bg-soft border border-line text-dark'}`} />
)

// Paramètres → Partage : une seule invitation ouvre l'agenda, la collection (deux sens) et le mot du jour.
export default function GlobalShareSection({ user }) {
  const me = useProfile(user)
  const [shares, setShares] = useState(null) // null = chargement
  const [state, setState] = useState('ok')   // ok | missing | error
  const [suggested, setSuggested] = useState([])
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  const [busy, setBusy] = useState(null)     // id de la ligne en cours
  const [confirm, setConfirm] = useState(null)
  const [msg, setMsg] = useState('')

  const load = useCallback(async () => {
    if (!user) return
    const { shares, error, missing } = await fetchGlobalShares(user.id)
    setState(missing ? 'missing' : error ? 'error' : 'ok')
    setShares(shares)
    if (!error) setSuggested(await fetchTabPartners(user.id))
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

  useEffect(() => {
    if (!q.trim() || !user) { setResults([]); return }
    let alive = true
    const t = setTimeout(async () => {
      const r = await searchPeople(user.id, q)
      if (alive) setResults(r)
    }, 300)
    return () => { alive = false; clearTimeout(t) }
  }, [q, user])

  const run = async (id, action) => {
    setBusy(id); setMsg('')
    const error = await action()
    if (error) setMsg('Ça n’a pas marché. Vérifie ta connexion et réessaie.')
    else setQ('')
    setConfirm(null)
    await load()
    setBusy(null)
  }

  const myName = personName(me)
  const known = new Set((shares ?? []).map(s => s.person.id))
  const people = (q.trim() ? results : suggested).filter(p => !known.has(p.id))

  return (
    <div className="bg-surface border border-line rounded-[24px] p-5">
      <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em]">Partage</p>
      <p className="text-[12px] text-muted mt-1 mb-3">Une seule invitation pour partager l’Agenda et la Collection dans les deux sens, et se laisser un mot chaque jour sur l’accueil.</p>

      {state === 'missing' ? (
        <p className="text-[13px] text-muted">Lance <span className="text-dark font-semibold">supabase/global_share.sql</span> dans Supabase (SQL Editor) pour activer le partage.</p>
      ) : state === 'error' ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-[13px] text-muted">Les partages n’ont pas pu être chargés.</p>
          <Pill onClick={load}>Réessayer</Pill>
        </div>
      ) : shares === null ? (
        <div className="h-[52px] rounded-[16px] bg-elevated animate-pulse" />
      ) : (
        <>
          {shares.map(s => (
            <Person key={s.id} person={s.person}
              sub={s.status === 'accepted' ? 'Partage actif' : s.incoming ? 'Veut tout partager avec toi' : 'Invitation envoyée'}>
              {s.incoming && s.status === 'pending' ? (
                <>
                  <Pill disabled={busy === s.id} onClick={() => run(s.id, () => stopGlobal(s.id))}>Refuser</Pill>
                  <Pill primary disabled={busy === s.id} onClick={() => run(s.id, () => acceptGlobal(s.id, s.person.id, myName))}>Accepter</Pill>
                </>
              ) : s.status === 'pending' ? (
                <Pill disabled={busy === s.id} onClick={() => run(s.id, () => stopGlobal(s.id))}>Annuler</Pill>
              ) : confirm !== s.id ? (
                <Pill onClick={() => setConfirm(s.id)}>Arrêter</Pill>
              ) : null}
            </Person>
          ))}

          {confirm && shares.some(s => s.id === confirm) && (
            <div className="my-2 rounded-[16px] bg-soft border border-line p-3.5">
              <p className="text-[13px] text-dark">
                Arrêter avec {personFirstName(shares.find(s => s.id === confirm).person)} ? L’Agenda et la Collection ne seront plus partagés non plus.
              </p>
              <div className="flex gap-2 mt-3">
                <Pill onClick={() => setConfirm(null)}>Garder</Pill>
                <Pill danger disabled={busy === confirm} onClick={() => run(confirm, () => stopGlobal(confirm))}>Arrêter le partage</Pill>
              </div>
            </div>
          )}

          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Inviter : prénom, nom ou pseudo" aria-label="Inviter quelqu’un"
            className="mt-2 w-full h-12 px-4 rounded-[14px] bg-soft border border-line text-[14px] text-dark outline-none focus:border-line-strong placeholder:text-accent" />
          {people.length > 0 && (
            <div className="mt-2">
              {people.map(p => (
                <Person key={p.id} person={p} sub={suggested.some(x => x.id === p.id) ? 'Partage déjà un onglet avec toi' : null}>
                  <Pill primary disabled={busy === p.id} onClick={() => run(p.id, () => inviteGlobal(user.id, myName, p))}>Inviter</Pill>
                </Person>
              ))}
            </div>
          )}
        </>
      )}
      {shares?.some(s => s.status === 'accepted') && <PushOptIn />}
      {msg && <p className="mt-2 text-[12px] text-[#FF5A5F]" role="alert">{msg}</p>}
    </div>
  )
}
