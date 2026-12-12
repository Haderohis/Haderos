import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams, useLocation } from 'react-router-dom'
import { supabase, useAuth } from '@haderos/auth'
import { Page, Header, Icon, Avatar, Spinner, ErrorBox, themeGradient, formatLong } from '../lib/ui'
import { PENDING_INVITE_KEY } from './Soirees'

export const RSVPS = [['yes', 'Je viens'], ['maybe', 'Peut-être'], ['no', 'Je ne peux pas']]

export default function Invite() {
  const { code } = useParams()
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [ev, setEv] = useState(undefined)
  const [answer, setAnswer] = useState('yes')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (authLoading) return
    if (user) localStorage.removeItem(PENDING_INVITE_KEY)
    supabase.rpc('party_invite_preview', { code }).then(({ data, error }) => {
      if (error) { setError(error.message); setEv(null); return }
      setEv(data?.[0] ?? null)
    })
  }, [code, authLoading, user])

  async function respond() {
    if (!user) {
      localStorage.setItem(PENDING_INVITE_KEY, code)
      navigate('/login', { state: { from: location } })
      return
    }
    setBusy(true); setError('')
    const { data, error } = await supabase.rpc('party_join', { code, answer })
    setBusy(false)
    if (error) { setError(error.message); return }
    navigate(`/e/${data}`, { replace: true })
  }

  if (ev === undefined) return <Page><Spinner /></Page>

  if (!ev) {
    return (
      <Page>
        <Header title="Invitation" />
        <div className="flex-1 flex flex-col items-center justify-center text-center gap-3 px-6">
          <p className="font-semibold">Cette invitation n'existe pas ou plus.</p>
          <ErrorBox>{error}</ErrorBox>
          <Link to="/" className="text-primary font-semibold">Mes soirées</Link>
        </div>
      </Page>
    )
  }

  return (
    <Page>
      <Header title="Invitation" />
      <main className="flex-1 flex flex-col gap-3.5 px-4 pt-3 pb-8">
        <div className="flex items-center gap-2.5">
          <Avatar name={ev.organizer_name ?? '?'} id={ev.organizer_name ?? ''} size={34} ring={false} />
          <p className="text-sm"><strong>{ev.organizer_name}</strong> t'invite à sa soirée</p>
        </div>

        <div className="rounded-[18px] p-4 text-white flex flex-col gap-2.5" style={{ background: themeGradient(ev.theme) }}>
          <div className="flex justify-between items-center gap-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-[5px] rounded-full bg-white/90 text-primary text-xs font-semibold">
              <Icon name="sparkle" size={13} />Thème : {ev.theme || 'Sans thème'}
            </span>
          </div>
          <div className="text-2xl font-bold leading-tight">{ev.title}</div>
          <div className="flex flex-col gap-1 text-[13px] font-medium">
            <span className="flex items-center gap-1.5"><Icon name="calendar" size={15} />{formatLong(ev.starts_at)}</span>
            {ev.location && <span className="flex items-center gap-1.5"><Icon name="pin" size={15} />{ev.location}</span>}
          </div>
        </div>

        {ev.message && (
          <section className="flex flex-col gap-1.5 p-3.5 bg-white rounded-2xl">
            <h2 className="text-base font-bold">Le mot de {ev.organizer_name}</h2>
            <p className="text-sm leading-relaxed text-muted whitespace-pre-line">{ev.message}</p>
            <span className="text-xs text-muted pt-1">{ev.member_count} personne{ev.member_count > 1 ? 's' : ''} vien{ev.member_count > 1 ? 'nent' : 't'} déjà</span>
          </section>
        )}

        {ev.is_member ? (
          <Link to={`/e/${ev.id}`} className="flex items-center justify-center h-[52px] rounded-[14px] bg-primary text-white font-semibold">Voir la soirée</Link>
        ) : (
          <section aria-label="Ta réponse" className="flex flex-col gap-3 p-3.5 bg-white rounded-2xl">
            <h2 className="text-base font-bold">Tu viens ?</h2>
            <div className="flex gap-2">
              {RSVPS.map(([id, label]) => (
                <button key={id} aria-pressed={answer === id} onClick={() => setAnswer(id)}
                  className={`flex-1 h-11 rounded-xl text-[13px] font-semibold border-[1.5px] ${answer === id ? 'bg-primary text-white border-primary' : 'bg-white text-muted border-[#ece6f7]'}`}>
                  {label}
                </button>
              ))}
            </div>
            <ErrorBox>{error}</ErrorBox>
            <button onClick={respond} disabled={busy} className="h-[52px] rounded-[14px] bg-primary text-white font-semibold disabled:opacity-60">
              {busy ? '…' : user ? 'Envoyer ma réponse' : 'Me connecter pour répondre'}
            </button>
            {!user && <p className="text-xs text-center text-muted">Pas de compte ? Tu en crées un en 30 secondes.</p>}
          </section>
        )}
      </main>
    </Page>
  )
}
