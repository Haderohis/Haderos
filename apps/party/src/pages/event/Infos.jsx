import { useEffect, useState } from 'react'
import { useNavigate, useOutletContext, useLocation } from 'react-router-dom'
import { supabase } from '@haderos/auth'
import { Icon, Avatar, Badge, themeGradient, formatLong } from '../../lib/ui'
import { RSVPS } from '../Invite'
import { inviteUrl } from './EventLayout'
import EventSheet from '../../components/EventSheet'

const rsvpLabel = { yes: 'Tu viens', maybe: 'Tu viens peut-être', no: 'Tu ne viens pas' }

export default function Infos() {
  const { event, members, me, isOrga, user, reload, onShare } = useOutletContext()
  const navigate = useNavigate()
  const { state } = useLocation()
  const [editing, setEditing] = useState(!me?.rsvp)
  const [items, setItems] = useState([])
  const [spots, setSpots] = useState([])
  const [showAll, setShowAll] = useState(false)
  const [editingEvent, setEditingEvent] = useState(false)

  useEffect(() => {
    supabase.from('party_items').select('name, taken_by').eq('event_id', event.id).not('taken_by', 'is', null).then(({ data }) => setItems(data ?? []))
    supabase.from('party_bed_spots').select('user_id').eq('event_id', event.id).then(({ data }) => setSpots(data ?? []))
  }, [event.id])

  async function setRsvp(rsvp) {
    await supabase.from('party_members').update({ rsvp }).eq('event_id', event.id).eq('user_id', user.id)
    setEditing(false)
    reload()
  }

  async function leave() {
    if (!confirm('Quitter cette soirée ?')) return
    await supabase.from('party_members').delete().eq('event_id', event.id).eq('user_id', user.id)
    navigate('/', { replace: true })
  }

  async function remove() {
    if (!confirm(`Supprimer « ${event.title} » pour tout le monde ?`)) return
    await supabase.from('party_events').delete().eq('id', event.id)
    navigate('/', { replace: true })
  }

  const organizer = members.find(m => m.role === 'organizer')
  const yes = members.filter(m => m.rsvp === 'yes').length
  const maybe = members.filter(m => m.rsvp === 'maybe').length
  const order = { yes: 0, maybe: 1, null: 2, no: 3 }
  const sorted = [...members].sort((a, b) => (a.role === 'organizer' ? -1 : b.role === 'organizer' ? 1 : order[a.rsvp] - order[b.rsvp]))
  const visible = showAll ? sorted : sorted.slice(0, 6)

  return (
    <main className="flex-1 flex flex-col gap-3.5 px-4 pt-3.5 pb-8">
      {state?.justCreated && (
        <div className="flex flex-col gap-2 p-3.5 rounded-2xl bg-soft">
          <p className="text-sm font-semibold">Ta soirée est créée ! Envoie le lien à tes invités :</p>
          <code className="text-xs break-all text-muted">{inviteUrl(event)}</code>
        </div>
      )}

      <div className="rounded-[18px] p-4 text-white flex flex-col gap-2.5" style={{ background: themeGradient(event.theme) }}>
        <div className="flex justify-between items-center gap-2">
          <span className="inline-flex items-center gap-1 px-2.5 py-[5px] rounded-full bg-white/90 text-primary text-xs font-semibold">
            <Icon name="sparkle" size={13} />Thème : {event.theme || 'Sans thème'}
          </span>
          {organizer && <Badge tone="dark">Orga : {organizer.display_name}</Badge>}
        </div>
        <div className="text-2xl font-bold leading-tight">{event.title}</div>
        <div className="flex flex-col gap-1 text-[13px] font-medium">
          <span className="flex items-center gap-1.5"><Icon name="calendar" size={15} />{formatLong(event.starts_at)}</span>
          {event.location && <span className="flex items-center gap-1.5"><Icon name="pin" size={15} />{event.location}</span>}
        </div>
      </div>

      {!isOrga && (editing ? (
        <div className="flex flex-col gap-2.5 p-3.5 bg-white rounded-[14px]">
          <span className="text-sm font-semibold">Tu viens ?</span>
          <div className="flex gap-2">
            {RSVPS.map(([id, label]) => (
              <button key={id} onClick={() => setRsvp(id)} aria-pressed={me?.rsvp === id}
                className={`flex-1 h-11 rounded-xl text-[13px] font-semibold border-[1.5px] ${me?.rsvp === id ? 'bg-primary text-white border-primary' : 'bg-white text-muted border-[#ece6f7]'}`}>
                {label}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-2.5 px-3.5 py-3 bg-white rounded-[14px]">
          <span className={`w-7 h-7 rounded-full flex items-center justify-center ${me?.rsvp === 'yes' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
            <Icon name={me?.rsvp === 'no' ? 'x' : 'check'} size={16} />
          </span>
          <span className="flex-1 text-sm font-semibold">{rsvpLabel[me?.rsvp] ?? 'Pas encore répondu'}</span>
          <button onClick={() => setEditing(true)} className="text-[13px] font-semibold text-primary">Modifier</button>
        </div>
      ))}

      {event.message && (
        <section className="flex flex-col gap-1.5 p-3.5 bg-white rounded-2xl">
          <h2 className="text-base font-bold">Le mot de {organizer?.display_name ?? "l'orga"}</h2>
          <p className="text-sm leading-relaxed text-muted whitespace-pre-line">{event.message}</p>
        </section>
      )}

      <section className="flex flex-col px-3.5 pt-3.5 pb-1.5 bg-white rounded-2xl">
        <div className="flex justify-between items-baseline">
          <h2 className="text-base font-bold">Participants</h2>
          <span className="text-xs text-muted">{yes} oui{maybe ? ` · ${maybe} peut-être` : ''}</span>
        </div>
        <ul className="mt-1.5">
          {visible.map(m => {
            const myItems = items.filter(i => i.taken_by === m.user_id)
            const sleeps = spots.some(s => s.user_id === m.user_id)
            return (
              <li key={m.user_id} className="flex items-center gap-2.5 py-2">
                <Avatar name={m.display_name} id={m.user_id} />
                <span className="flex-1 min-w-0 text-sm font-semibold truncate">{m.display_name}{m.user_id === user.id ? ' (toi)' : ''}</span>
                <span className="flex gap-1 flex-wrap justify-end">
                  {m.role === 'organizer' && <Badge>Orga</Badge>}
                  {sleeps && <Badge tone="blue">Dort sur place</Badge>}
                  {myItems.slice(0, 2).map(i => <Badge key={i.name} tone="amber">{i.name}</Badge>)}
                  {m.rsvp === 'maybe' && <Badge tone="gray">Peut-être</Badge>}
                  {m.rsvp === 'no' && <Badge tone="gray">Ne vient pas</Badge>}
                  {!m.rsvp && <Badge tone="gray">En attente</Badge>}
                </span>
              </li>
            )
          })}
        </ul>
        {sorted.length > 6 && (
          <button onClick={() => setShowAll(!showAll)} className="py-2.5 text-[13px] font-semibold text-primary">
            {showAll ? 'Réduire' : `Voir les ${sorted.length} réponses`}
          </button>
        )}
      </section>

      <button onClick={onShare} className="flex items-center justify-center gap-2 h-12 rounded-xl bg-soft text-primary text-sm font-semibold">
        <Icon name="link" size={18} />Inviter avec un lien
      </button>

      {isOrga ? (
        <div className="flex gap-2">
          <button onClick={() => setEditingEvent(true)} className="flex-1 flex items-center justify-center gap-2 h-11 rounded-xl bg-white text-dark text-sm font-semibold"><Icon name="edit" size={16} />Modifier</button>
          <button onClick={remove} className="flex-1 flex items-center justify-center gap-2 h-11 rounded-xl bg-white text-red-600 text-sm font-semibold"><Icon name="trash" size={16} />Supprimer</button>
        </div>
      ) : (
        <button onClick={leave} className="h-11 text-sm font-semibold text-muted">Quitter la soirée</button>
      )}
      {editingEvent && <EventSheet event={event} onClose={() => setEditingEvent(false)} onSaved={reload} />}
    </main>
  )
}
