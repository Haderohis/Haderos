import { useCallback, useEffect, useState } from 'react'
import { NavLink, Outlet, useParams, useLocation, Link } from 'react-router-dom'
import { supabase, useAuth, appUrl } from '@haderos/auth'
import { Page, Header, BackLink, Icon, Spinner } from '../../lib/ui'

export function inviteUrl(ev) {
  return `${appUrl()}/i/${ev.invite_code}`
}

export async function shareInvite(ev) {
  const url = inviteUrl(ev)
  if (navigator.share) {
    try { await navigator.share({ title: ev.title, text: `Je t'invite à « ${ev.title} » !`, url }); return 'shared' } catch { /* annulé */ }
  }
  try { await navigator.clipboard.writeText(url); return 'copied' } catch { return url }
}

// Charge la soirée + participants, et les passe aux onglets via <Outlet context>
export default function EventLayout() {
  const { id } = useParams()
  const { user } = useAuth()
  const location = useLocation()
  const [event, setEvent] = useState(undefined)
  const [members, setMembers] = useState([])
  const [toast, setToast] = useState('')

  const reload = useCallback(async () => {
    const [{ data: ev }, { data: mem }] = await Promise.all([
      supabase.from('party_events').select('*').eq('id', id).maybeSingle(),
      supabase.from('party_members').select('*').eq('event_id', id).order('created_at'),
    ])
    setEvent(ev ?? null)
    setMembers(mem ?? [])
  }, [id])

  useEffect(() => { reload() }, [reload])

  const flash = (msg) => { setToast(msg); setTimeout(() => setToast(''), 2500) }

  async function onShare() {
    const r = await shareInvite(event)
    if (r === 'copied') flash('Lien d\'invitation copié')
    else if (r !== 'shared') flash(r)
  }

  // Le plein écran du jeu n'a pas d'en-tête ni d'onglets
  const isGameScreen = /\/jeux\/.+/.test(location.pathname)

  if (event === undefined) return <Page><Spinner /></Page>
  if (event === null) {
    return (
      <Page>
        <Header title="Soirée" left={<BackLink to="/" />} />
        <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center px-6">
          <p className="font-semibold">Soirée introuvable</p>
          <p className="text-sm text-muted">Elle a peut-être été supprimée, ou tu n'y es pas inscrit.</p>
          <Link to="/" className="text-primary font-semibold">Mes soirées</Link>
        </div>
      </Page>
    )
  }

  const me = members.find(m => m.user_id === user?.id)
  const isOrga = me?.role === 'organizer'
  const ctx = { event, members, me, isOrga, user, reload, flash, onShare }

  if (isGameScreen) return <Outlet context={ctx} />

  const tabs = [['', 'Infos', true], ['apports', 'Apports', event.opt_items], ['couchage', 'Couchage', event.opt_sleep], ['jeux', 'Jeux', event.opt_games]]
    .filter(t => t[2])

  return (
    <Page>
      <Header
        title={event.title}
        left={<BackLink to="/" />}
        right={<button aria-label="Partager" onClick={onShare} className="w-11 h-11 flex items-center justify-center rounded-xl"><Icon name="share" /></button>}
      />
      {tabs.length > 1 && (
        <div className="px-4 pt-2.5 sticky top-[60px] z-10 bg-[#f6f4f9]">
          <nav aria-label="Sections de la soirée" className="flex gap-1 p-1 bg-soft rounded-xl">
            {tabs.map(([path, label]) => (
              <NavLink key={path} to={path ? `/e/${id}/${path}` : `/e/${id}`} end
                className={({ isActive }) => `flex-1 h-9 flex items-center justify-center rounded-[9px] text-xs font-semibold ${isActive ? 'bg-white shadow-sm text-primary' : 'text-muted'}`}>
                {label}
              </NavLink>
            ))}
          </nav>
        </div>
      )}
      <Outlet context={ctx} />
      {toast && (
        <div className="fixed left-1/2 -translate-x-1/2 bottom-24 z-50 px-4 py-2.5 rounded-xl bg-dark text-white text-sm font-medium shadow-lg">{toast}</div>
      )}
    </Page>
  )
}
