import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { supabase, useAuth } from '@haderos/auth'
import { Page, Header, Icon, Segmented, Badge, AvatarStack, Spinner, ErrorBox, themeGradient, formatShort, primaryBtn } from '../lib/ui'
import BottomSheet from '../components/BottomSheet'
import EventSheet from '../components/EventSheet'

export const PENDING_INVITE_KEY = 'party_pending_invite'

export default function Soirees() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()
  const [tab, setTab] = useState('upcoming')
  const [events, setEvents] = useState(null)
  const [error, setError] = useState('')
  const [menu, setMenu] = useState(false)
  const [creating, setCreating] = useState(false)

  // Invitation ouverte avant de se connecter / confirmer son e-mail : on y revient
  useEffect(() => {
    const code = localStorage.getItem(PENDING_INVITE_KEY)
    if (code) {
      localStorage.removeItem(PENDING_INVITE_KEY)
      navigate(`/i/${code}`, { replace: true })
    }
  }, [navigate])

  useEffect(() => {
    if (!user) return
    ;(async () => {
      const { data: mine, error: e1 } = await supabase
        .from('party_members').select('event_id, role, rsvp').eq('user_id', user.id)
      if (e1) { setError(e1.message); setEvents([]); return }
      const ids = mine.map(m => m.event_id)
      if (ids.length === 0) { setEvents([]); return }
      const [{ data: evs, error: e2 }, { data: members }] = await Promise.all([
        supabase.from('party_events').select('*').in('id', ids).order('starts_at', { ascending: true }),
        supabase.from('party_members').select('event_id, user_id, display_name, rsvp').in('event_id', ids),
      ])
      if (e2) { setError(e2.message); setEvents([]); return }
      setEvents(evs.map(ev => ({
        ...ev,
        me: mine.find(m => m.event_id === ev.id),
        members: (members ?? []).filter(m => m.event_id === ev.id && m.rsvp !== 'no'),
      })))
    })()
  }, [user])

  const now = Date.now() - 12 * 3600 * 1000 // une soirée reste « à venir » jusqu'au lendemain
  const list = (events ?? []).filter(ev => {
    const past = ev.starts_at && new Date(ev.starts_at).getTime() < now
    return tab === 'past' ? past : !past
  })
  if (tab === 'past') list.reverse()

  return (
    <Page>
      <Header
        title="Mes soirées"
        left={<button aria-label="Menu" onClick={() => setMenu(true)} className="w-11 h-11 flex items-center justify-center"><Icon name="menu" /></button>}
      />
      <main className="flex-1 flex flex-col gap-3.5 px-4 pt-3 pb-28">
        <Segmented items={[['upcoming', 'À venir'], ['past', 'Passées']]} value={tab} onChange={setTab} />
        <ErrorBox>{error}</ErrorBox>
        {events === null ? <Spinner /> : list.length === 0 ? (
          <div className="flex flex-col items-center text-center gap-2 py-16 text-muted">
            <Icon name="sparkle" size={36} className="text-accent" />
            <p className="font-semibold text-dark">{tab === 'past' ? 'Aucune soirée passée' : 'Aucune soirée prévue'}</p>
            {tab === 'upcoming' && <p className="text-sm">Crée ta première soirée, ou ouvre un lien d'invitation.</p>}
          </div>
        ) : list.map(ev => <EventCard key={ev.id} ev={ev} />)}
      </main>

      <div className="fixed left-0 right-0 bottom-6 px-4 max-w-lg mx-auto">
        <button onClick={() => setCreating(true)} className={`${primaryBtn} w-full`}><Icon name="plus" size={18} />Créer une soirée</button>
      </div>

      {creating && <EventSheet onClose={() => setCreating(false)} />}

      {menu && (
        <BottomSheet onClose={() => setMenu(false)}>
          <p className="text-sm text-muted">Connecté en tant que <span className="font-semibold text-dark">{user?.email}</span></p>
          <Link to="/jeux" onClick={() => setMenu(false)} className="h-12 flex items-center gap-2 px-4 rounded-xl bg-primary text-white font-semibold"><Icon name="dice" size={18} />Jouer sans soirée</Link>
          <a href="/tools/" className="h-12 flex items-center px-4 rounded-xl bg-soft font-semibold text-dark">Aller sur Tools</a>
          <a href="/" className="h-12 flex items-center px-4 rounded-xl bg-soft font-semibold text-dark">Accueil Haderos</a>
          <button onClick={signOut} className="h-12 flex items-center gap-2 px-4 rounded-xl border border-primary text-primary font-semibold">
            <Icon name="logout" size={18} />Se déconnecter
          </button>
        </BottomSheet>
      )}
    </Page>
  )
}

function EventCard({ ev }) {
  const role = ev.me?.role === 'organizer' ? ['Organisateur', 'primary'] : ['Inscrit', 'dark']
  const count = ev.members.filter(m => m.rsvp === 'yes').length
  return (
    <Link to={`/e/${ev.id}`} className="flex flex-col bg-white rounded-2xl overflow-hidden shadow-[0_2px_8px_rgba(33,23,56,0.06)] text-dark">
      <div className="h-[72px] px-3.5 py-3 flex items-end justify-between" style={{ background: themeGradient(ev.theme) }}>
        <span className="inline-flex items-center gap-1 px-2.5 py-[5px] rounded-full bg-white/90 text-primary text-xs font-semibold">
          <Icon name="sparkle" size={12} />{ev.theme || 'Sans thème'}
        </span>
        <Badge tone={role[1]}>{role[0]}</Badge>
      </div>
      <div className="flex flex-col gap-1.5 px-3.5 pt-3 pb-3.5">
        <span className="text-base font-bold">{ev.title}</span>
        <span className="flex items-center gap-1.5 text-xs font-medium text-muted"><Icon name="calendar" size={14} />{formatShort(ev.starts_at)}</span>
        {ev.location && <span className="flex items-center gap-1.5 text-xs font-medium text-muted"><Icon name="pin" size={14} />{ev.location}</span>}
        <div className="flex items-center gap-2 pt-1">
          <AvatarStack members={ev.members} />
          <span className="text-xs font-medium text-muted">{count} inscrit{count > 1 ? 's' : ''}</span>
          {!ev.me?.rsvp && <span className="ml-auto"><Badge tone="amber">À répondre</Badge></span>}
          {ev.me?.rsvp === 'maybe' && <span className="ml-auto"><Badge tone="gray">Peut-être</Badge></span>}
        </div>
      </div>
    </Link>
  )
}
