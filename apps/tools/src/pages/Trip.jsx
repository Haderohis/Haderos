import { useState, useEffect, useCallback, useRef, useMemo } from 'react'
import { useParams, useNavigate, useSearchParams } from 'react-router-dom'
import AppHeader from '../components/AppHeader'
import BottomSheet from '../components/BottomSheet'
import EmptyState from '../components/EmptyState'
import Globe from '../components/Globe'
import { TextField, FieldLabel } from '../components/FormFields'
import { TripSheet, StatusChip, Icon, SheetTitle, PhotoInput, NOMIN, CORAL, isMissingTable, displayName, firstName, tripWhen } from '../components/TravelParts'
import { PhotoViewer } from './Timeline'
import { useAuth } from '../hooks/useAuth'
import { useProfile } from '../hooks/useProfile'
import { supabase } from '../lib/supabase'
import { toDateStr } from '../lib/date'
import { STATUS, tripStatus, tripDays, itemsOfDay, fmtRange, fmtDayLong, flag, countryName, MODES, MODE, ITEM_KINDS, daysBetween, countriesOfDay, flightItemsOfDay, journeyLabel, journeyTitle, emptySegment, segmentDuration, layoverMinutes, fmtMinutes } from '../lib/travel'

// Détail d'un voyage : en-tête (pays, dates, statut), globe centré sur ses pays,
// puis jour par jour : logement de la nuit, activités et trajets (avec photos).

const MONTHS_SHORT = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc']

export default function Trip() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const me = useProfile(user)
  const [trip, setTrip] = useState(null)
  const [items, setItems] = useState([])
  const [profiles, setProfiles] = useState({})
  const [state, setState] = useState('loading') // loading | ok | missing | notfound
  const [day, setDay] = useState(null)
  const [editTrip, setEditTrip] = useState(false)
  const [itemSheet, setItemSheet] = useState(null) // { kind, item? }
  const [viewer, setViewer] = useState(null)
  const [flightsOpen, setFlightsOpen] = useState(false)
  const [lodgingsOpen, setLodgingsOpen] = useState(null) // null | { add? }
  const [params, setParams] = useSearchParams()
  const stripRef = useRef(null)

  const load = useCallback(async () => {
    if (!user) return
    const { data: t, error } = await supabase.from('trips').select('*').eq('id', id).maybeSingle()
    if (isMissingTable(error)) { setState('missing'); return }
    if (!t) { setState('notfound'); return }
    setTrip(t)
    const { data: its } = await supabase.from('trip_items').select('*').eq('trip_id', id).order('day').order('position')
    setItems(its ?? [])
    const ids = [...new Set([t.user_id, ...(t.shared_with ?? [])].filter(x => x !== user.id))]
    if (ids.length) {
      const { data: ps } = await supabase.from('profiles').select('id, first_name, last_name, display_name').in('id', ids)
      setProfiles(Object.fromEntries((ps ?? []).map(p => [p.id, p])))
    }
    setState('ok')
  }, [id, user])
  useEffect(() => { load() }, [load])

  const days = useMemo(() => (trip ? tripDays(trip) : []), [trip])
  const today = toDateStr(new Date())

  // Jour sélectionné par défaut : aujourd'hui pendant le voyage, sinon le 1er jour
  useEffect(() => {
    if (!days.length) return
    if (!day || !days.includes(day)) setDay(days.includes(today) ? today : days[0])
  }, [days]) // eslint-disable-line react-hooks/exhaustive-deps

  // Juste après la création du voyage (?vols=1) : on ouvre la saisie des vols
  useEffect(() => {
    if (state !== 'ok' || !params.get('vols')) return
    if (trip.user_id === user.id) setFlightsOpen(true)
    setParams({}, { replace: true })
  }, [state, params]) // eslint-disable-line react-hooks/exhaustive-deps

  // Garde le jour sélectionné visible dans la bande
  useEffect(() => {
    const el = stripRef.current?.querySelector(`[data-day="${day}"]`)
    el?.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' })
  }, [day])

  const header = <AppHeader title="Voyage" />

  if (state !== 'ok') {
    return (
      <div className="min-h-dvh bg-base">
        {header}
        <main className="pt-[92px] px-4 pb-10">
          <div className="max-w-xl mx-auto flex flex-col gap-4">
            <BackLink onClick={() => navigate('/travel')} />
            {state === 'loading' ? <div className="h-[260px] rounded-[24px] bg-surface border border-line animate-pulse" />
              : state === 'missing' ? <EmptyState kicker="Configuration" title="Tables à créer" subtitle="Lance le script supabase/travel_migration.sql dans Supabase (SQL Editor)." />
              : <EmptyState kicker="Voyage" title="Introuvable" subtitle="Ce voyage a été supprimé ou ne t’est plus partagé." />}
          </div>
        </main>
      </div>
    )
  }

  const mine = trip.user_id === user.id
  const st = STATUS[tripStatus(trip)]
  const others = mine ? (trip.shared_with ?? []).map(i => profiles[i]).filter(Boolean) : []
  const owner = profiles[trip.user_id]
  // Les segments de vol du jour s'intercalent avec les activités et trajets (par heure)
  const { lodging, rest } = day ? itemsOfDay([...items, ...flightItemsOfDay(trip, day)], day) : { lodging: [], rest: [] }
  const dayIndex = days.indexOf(day)
  const photoCount = items.reduce((n, i) => n + (i.photos?.length ?? 0), 0)

  // Point de départ proposé pour un nouveau trajet : dernier lieu connu du jour
  const lastPlace = () => {
    for (let i = rest.length - 1; i >= 0; i--) {
      const it = rest[i]
      if (it.kind === 'trajet' && it.to_place) return it.to_place
      if (it.kind === 'activite' && (it.place || it.title)) return it.place || it.title
    }
    return lodging[0]?.title ?? ''
  }

  return (
    <div className="min-h-dvh bg-base overflow-x-clip">
      {header}
      <main className="relative pt-[92px] pb-28 px-4">
        <div className="max-w-xl mx-auto flex flex-col gap-4">
          <BackLink onClick={() => navigate('/travel')} />

          {/* En-tête du voyage */}
          <section className="relative overflow-hidden rounded-[24px] bg-surface border border-line">
            {trip.cover && (
              <button onClick={() => setViewer({ src: trip.cover, name: trip.title })} style={NOMIN} className="block w-full" aria-label="Voir la photo">
                <img src={trip.cover} alt="" className="w-full h-[180px] object-cover"
                  style={{ maskImage: 'linear-gradient(to bottom, #000 55%, transparent)', WebkitMaskImage: 'linear-gradient(to bottom, #000 55%, transparent)' }} />
              </button>
            )}
            {!trip.cover && <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(110% 120% at 100% 0%, ${st.color}26, transparent 60%)` }} />}
            <div className={`relative p-4 flex flex-col gap-3 ${trip.cover ? '-mt-10' : ''}`}>
              <div className="flex items-center gap-2">
                <StatusChip trip={trip} />
                <span className="text-[12px] text-muted">{tripWhen(trip)}</span>
                {mine && (
                  <button onClick={() => setEditTrip(true)} style={NOMIN} aria-label="Modifier le voyage"
                    className="ml-auto w-9 h-9 rounded-full bg-elevated border border-line flex items-center justify-center text-dark"><Icon name="edit" size={15} /></button>
                )}
              </div>
              <div>
                <p className="text-[26px] font-semibold tracking-tight text-dark leading-tight">{trip.title}</p>
                <p className="text-[14px] text-muted mt-1">{fmtRange(trip.start_date, trip.end_date)} · {days.length} jour{days.length > 1 ? 's' : ''}</p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {trip.countries.map(c => (
                  <span key={c} className="h-7 px-2.5 rounded-full bg-soft border border-line text-[12px] text-dark flex items-center gap-1.5">
                    <span className="text-[14px] leading-none">{flag(c)}</span>{countryName(c)}
                  </span>
                ))}
                {others.length > 0 && <span className="h-7 px-2.5 rounded-full bg-soft border border-line text-[12px] text-dark flex items-center gap-1.5"><span className="text-muted"><Icon name="people" size={13} /></span>avec {others.map(firstName).join(', ')}</span>}
                {!mine && <span className="h-7 px-2.5 rounded-full bg-soft border border-line text-[12px] text-dark flex items-center gap-1.5"><span className="text-muted"><Icon name="people" size={13} /></span>partagé par {displayName(owner)}</span>}
                {photoCount > 0 && <span className="h-7 px-2.5 rounded-full bg-soft border border-line text-[12px] text-dark flex items-center gap-1.5"><span className="text-muted"><Icon name="photo" size={13} /></span>{photoCount} photo{photoCount > 1 ? 's' : ''}</span>}
              </div>
            </div>
            <div className="border-t border-line">
              <Globe colors={Object.fromEntries(trip.countries.map(c => [c, tripStatus(trip) === 'past' ? 'aurora' : st.color]))} focus={trip.countries} height={220} autoSpin={false} />
            </div>
          </section>

          <FlightsCard trip={trip} canEdit={mine} onEdit={() => setFlightsOpen(true)} />
          <LodgingsCard trip={trip} days={days} items={items} onOpen={() => setLodgingsOpen({})} onAdd={() => setLodgingsOpen({ add: true })} onPhoto={setViewer} />

          {/* Bande des jours */}
          <div className="sticky top-[76px] z-10 -mx-4 px-4 py-2 bg-base/90 backdrop-blur-md">
            <div ref={stripRef} className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {days.map((ds, i) => {
                const active = ds === day
                const n = items.filter(it => it.kind !== 'logement' && it.day === ds).length
                return (
                  <button key={ds} data-day={ds} onClick={() => setDay(ds)} style={NOMIN}
                    className={`shrink-0 w-[54px] h-[62px] rounded-[16px] border flex flex-col items-center justify-center gap-0.5 ${active ? 'bg-primary text-on-primary border-transparent' : 'bg-surface border-line text-dark'}`}>
                    <span className={`text-[10px] font-semibold uppercase tracking-[0.06em] ${active ? '' : 'text-muted'}`}>J{i + 1}{trip.countries.length > 1 && <span className="ml-0.5 normal-case">{countriesOfDay(trip, ds).map(flag).join('')}</span>}</span>
                    <span className="text-[17px] font-semibold leading-none">{Number(ds.slice(8, 10))}</span>
                    <span className={`text-[9px] ${active ? '' : 'text-muted'}`}>{MONTHS_SHORT[Number(ds.slice(5, 7)) - 1]}</span>
                    <span className="h-1 flex gap-0.5">{Array.from({ length: Math.min(n, 3) }, (_, k) => <span key={k} className={`w-1 h-1 rounded-full ${active ? 'bg-on-primary' : 'bg-aurora'}`} style={active ? { background: 'currentColor' } : undefined} />)}</span>
                  </button>
                )
              })}
            </div>
          </div>

          {/* Jour sélectionné */}
          {day && (
            <section className="flex flex-col gap-3">
              <div>
                <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Jour {dayIndex + 1}{ds2Today(day, today)}{trip.countries.length > 1 && countriesOfDay(trip, day).length > 0 && ` · ${countriesOfDay(trip, day).map(countryName).join(' / ')}`}</p>
                <p className="text-[20px] font-semibold tracking-tight text-dark first-letter:uppercase mt-0.5">{fmtDayLong(day)}</p>
              </div>

              {/* Logement de la nuit : rappel discret (la saisie est dans l'étape 2) */}
              {lodging.map(l => (
                <button key={l.id} onClick={() => setLodgingsOpen({})} style={NOMIN}
                  className="self-start h-8 pl-2 pr-3 rounded-full bg-soft border border-line text-[12px] text-dark flex items-center gap-1.5">
                  <span style={{ color: ITEM_KINDS.logement.color }}><Icon name="bed" size={14} /></span>Nuit à {l.title}
                </button>
              ))}

              {rest.length === 0 ? (
                <EmptyState size="sm" kicker={`Jour ${dayIndex + 1}`} title="Journée libre" subtitle="Ajoute des activités et les trajets entre elles." />
              ) : (
                <div className="flex flex-col">
                  {rest.map(it => it.kind === 'trajet'
                    ? <TransferRow key={it.id} item={it} onOpen={() => it.flight ? (mine && setFlightsOpen(true)) : setItemSheet({ kind: 'trajet', item: it })} onPhoto={setViewer} />
                    : <div key={it.id} className="py-1"><ActivityCard item={it} onOpen={() => setItemSheet({ kind: 'activite', item: it })} onPhoto={setViewer} /></div>)}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button onClick={() => setItemSheet({ kind: 'activite' })} className="h-12 rounded-full bg-surface border border-line text-dark text-[14px] font-semibold flex items-center justify-center gap-2">
                  <span style={{ color: ITEM_KINDS.activite.color }}><Icon name="activite" size={16} /></span>Activité
                </button>
                <button onClick={() => setItemSheet({ kind: 'trajet', from: lastPlace() })} className="h-12 rounded-full bg-surface border border-line text-dark text-[14px] font-semibold flex items-center justify-center gap-2">
                  <span style={{ color: ITEM_KINDS.trajet.color }}><Icon name="train" size={16} /></span>Trajet
                </button>
              </div>
            </section>
          )}
        </div>
      </main>

      {editTrip && (
        <TripSheet user={user} me={me} trip={trip} profiles={profiles} onClose={() => setEditTrip(false)}
          onSaved={() => { setEditTrip(false); load() }} onDeleted={() => navigate('/travel', { replace: true })} />
      )}
      {itemSheet && (
        <ItemSheet user={user} trip={trip} days={days} day={itemSheet.day ?? day} kind={itemSheet.kind} item={itemSheet.item} defaultFrom={itemSheet.from}
          nextPosition={Math.max(0, ...items.filter(i => i.day === day).map(i => i.position)) + 1}
          onClose={() => setItemSheet(null)} onSaved={() => { setItemSheet(null); load() }} onPhoto={setViewer} />
      )}
      {lodgingsOpen && <LodgingsSheet user={user} trip={trip} days={days} items={items} addOne={!!lodgingsOpen.add}
        onClose={() => setLodgingsOpen(null)} onSaved={() => { setLodgingsOpen(null); load() }} onPhoto={setViewer} />}
      {flightsOpen && <FlightsSheet trip={trip} onClose={() => setFlightsOpen(false)} onSaved={() => { setFlightsOpen(false); load() }} />}
      {viewer && <PhotoViewer src={viewer.src} name={viewer.name} onClose={() => setViewer(null)} />}
    </div>
  )
}

function ds2Today(day, today) {
  const n = daysBetween(today, day)
  return n === 0 ? ' · aujourd’hui' : n === 1 ? ' · demain' : n === -1 ? ' · hier' : ''
}

function BackLink({ onClick }) {
  return (
    <button onClick={onClick} style={NOMIN} className="self-start h-9 pl-2 pr-3.5 rounded-full bg-surface border border-line text-dark text-[13px] font-semibold flex items-center gap-1">
      <Icon name="back" size={16} />Voyages
    </button>
  )
}

// ─── Éléments d'un jour ────────────────────────────────────────────────────

function PhotoStrip({ photos, name, onPhoto }) {
  if (!photos?.length) return null
  return (
    <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" data-no-animate>
      {photos.map((p, i) => (
        <button key={i} onClick={(e) => { e.stopPropagation(); onPhoto({ src: p, name: `${name}-${i + 1}` }) }} style={NOMIN} className="shrink-0">
          <img src={p} alt="" className="w-[72px] h-[72px] object-cover rounded-[12px] border border-line" />
        </button>
      ))}
    </div>
  )
}

// Étape 2 : les logements du voyage (chacun sur une ou plusieurs nuits)
function LodgingsCard({ trip, days, items, onOpen, onAdd, onPhoto }) {
  const c = ITEM_KINDS.logement.color
  const lodgings = items.filter(i => i.kind === 'logement').sort((a, b) => a.day.localeCompare(b.day))
  // Nuits = tous les jours sauf le dernier (on rentre) ; celles qui n'ont pas de logement
  const nights = days.slice(0, -1)
  const free = nights.filter(ds => !lodgings.some(l => l.day <= ds && (l.end_day ?? l.day) >= ds))
  const short = (ds) => new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
  if (!lodgings.length) {
    return (
      <button onClick={() => onAdd()} style={NOMIN} className="relative overflow-hidden rounded-[24px] border border-line bg-surface p-4 flex items-center gap-3 text-left">
        <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(100% 140% at 100% 0%, ${c}22, transparent 60%)` }} />
        <span className="relative w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: c + '22', color: c }}><Icon name="bed" size={20} /></span>
        <span className="relative flex-1 min-w-0">
          <span className="block text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: c }}>Étape 2</span>
          <span className="block text-[16px] font-semibold tracking-tight text-dark">Ajoute tes logements</span>
          <span className="block text-[12px] text-muted">{nights.length} nuit{nights.length > 1 ? 's' : ''} à couvrir</span>
        </span>
        <span className="relative text-muted"><Icon name="plus" size={18} /></span>
      </button>
    )
  }
  return (
    <section className="rounded-[24px] border border-line bg-surface p-4 flex flex-col gap-3">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] flex items-center gap-1.5" style={{ color: c }}><Icon name="bed" size={13} />Logements</p>
      {lodgings.map(l => {
        const n = daysBetween(l.day, l.end_day ?? l.day) + 1
        return (
          <div key={l.id} role="button" tabIndex={0} onClick={() => onOpen()} className="rounded-[16px] bg-soft border border-line p-3 flex flex-col gap-2 cursor-pointer">
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[15px] font-semibold tracking-tight text-dark leading-snug">{l.title}</p>
                {l.place && <p className="text-[12px] text-muted mt-0.5">{l.place}</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="text-[12px] font-semibold text-dark">{short(l.day)} → {short(addDay(l.end_day ?? l.day))}</p>
                <p className="text-[11px] text-muted">{n} nuit{n > 1 ? 's' : ''}</p>
              </div>
            </div>
            <PhotoStrip photos={l.photos} name={l.title} onPhoto={onPhoto} />
          </div>
        )
      })}
      {free.length > 0 && <p className="text-[12px] text-muted">{free.length} nuit{free.length > 1 ? 's' : ''} sans logement : {free.slice(0, 4).map(short).join(', ')}{free.length > 4 ? '…' : ''}</p>}
      <button onClick={() => onAdd()} className="h-10 rounded-full border border-dashed border-line-strong text-[13px] font-semibold text-muted flex items-center justify-center gap-1.5">
        <Icon name="plus" size={14} />Ajouter un logement
      </button>
    </section>
  )
}

function addDay(ds) { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + 1); return toDateStr(d) }

function ActivityCard({ item, onOpen, onPhoto }) {
  const c = ITEM_KINDS.activite.color
  return (
    <div role="button" tabIndex={0} onClick={onOpen} className="relative overflow-hidden rounded-[20px] border border-line bg-surface p-4 flex flex-col gap-2.5 cursor-pointer">
      <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(100% 120% at 100% 0%, ${c}18, transparent 55%)` }} />
      <div className="relative flex items-start gap-3">
        <div className="w-12 shrink-0 rounded-[14px] bg-elevated border border-line-strong flex flex-col items-center justify-center py-1.5 min-h-[44px]">
          {item.time ? <span className="text-[14px] font-semibold tracking-tight text-dark">{item.time}</span>
            : <span style={{ color: c }}><Icon name="activite" size={18} /></span>}
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: c }}>Activité</p>
          <p className="text-[16px] font-semibold tracking-tight text-dark leading-snug mt-0.5">{item.title}</p>
          {item.place && <p className="text-[13px] text-muted mt-0.5">{item.place}</p>}
        </div>
      </div>
      {item.note && <p className="relative text-[13px] text-dark/80 whitespace-pre-line">{item.note}</p>}
      <div className="relative"><PhotoStrip photos={item.photos} name={item.title} onPhoto={onPhoto} /></div>
    </div>
  )
}

// Trajet entre deux activités : ligne pointillée + mode de transport
function TransferRow({ item, onOpen, onPhoto }) {
  const c = ITEM_KINDS.trajet.color
  const m = MODE[item.mode]
  return (
    <div className="relative pl-[23px] py-1">
      <span className="absolute left-[23px] top-0 bottom-0 border-l-2 border-dashed" style={{ borderColor: c + '66' }} />
      <div role="button" tabIndex={0} onClick={onOpen} className="relative ml-4 rounded-[16px] bg-soft border border-line p-3 flex flex-col gap-2 cursor-pointer">
        <span className="absolute -left-[33px] top-3 w-8 h-8 rounded-full flex items-center justify-center border-2 border-base bg-elevated" style={{ color: c, boxShadow: `inset 0 0 0 1px ${c}66` }}>
          <Icon name={item.mode || 'arrow'} size={15} />
        </span>
        <div className="flex items-center gap-2 text-[12px] text-muted">
          <span className="font-semibold" style={{ color: c }}>{m?.label ?? 'Trajet'}</span>
          {item.duration && <span>· {item.duration}</span>}
          {item.time && <span className="ml-auto flex items-center gap-1"><Icon name="clock" size={12} />{item.time}</span>}
        </div>
        {(item.place || item.to_place) ? (
          <p className="text-[14px] text-dark flex items-center gap-1.5 flex-wrap">
            <span>{item.place || '…'}</span><span className="text-muted"><Icon name="arrow" size={13} /></span><span>{item.to_place || '…'}</span>
          </p>
        ) : <p className="text-[14px] text-dark">{item.title}</p>}
        {item.note && <p className="text-[12px] text-muted whitespace-pre-line">{item.note}</p>}
        <PhotoStrip photos={item.photos} name={item.title} onPhoto={onPhoto} />
      </div>
    </div>
  )
}

// ─── Ajout / modification d'un élément ─────────────────────────────────────

function ItemSheet({ user, trip, days, day, kind, item, defaultFrom = '', nextPosition, onClose, onSaved, onPhoto }) {
  const editing = !!item
  const [title, setTitle] = useState(item?.title ?? '')
  const [place, setPlace] = useState(item?.place ?? (kind === 'trajet' ? defaultFrom : ''))
  const [toPlace, setToPlace] = useState(item?.to_place ?? '')
  const [mode, setMode] = useState(item?.mode ?? 'marche')
  const [time, setTime] = useState(item?.time ?? '')
  const [duration, setDuration] = useState(item?.duration ?? '')
  const [note, setNote] = useState(item?.note ?? '')
  const [photos, setPhotos] = useState(item?.photos ?? [])
  const [itemDay, setItemDay] = useState(item?.day ?? day)
  const [endDay, setEndDay] = useState(item?.end_day ?? item?.day ?? day)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const k = ITEM_KINDS[kind]

  const save = async () => {
    const autoTitle = kind === 'trajet' ? ([place.trim(), toPlace.trim()].filter(Boolean).join(' → ') || MODE[mode]?.label || 'Trajet') : title.trim()
    if (!autoTitle) { setError(kind === 'logement' ? 'Donne le nom du logement.' : 'Donne un nom à l’activité.'); return }
    setSaving(true)
    const row = {
      kind, title: autoTitle, day: itemDay,
      end_day: kind === 'logement' && endDay > itemDay ? endDay : null,
      time: kind !== 'logement' && time ? time : null,
      place: place.trim() || null, to_place: kind === 'trajet' ? toPlace.trim() || null : null,
      mode: kind === 'trajet' ? mode : null, duration: kind === 'trajet' ? duration.trim() || null : null,
      note: note.trim() || null, photos, updated_at: new Date().toISOString(),
    }
    const { error: err } = editing
      ? await supabase.from('trip_items').update(row).eq('id', item.id)
      : await supabase.from('trip_items').insert({ ...row, trip_id: trip.id, user_id: user.id, position: nextPosition })
    if (err) { setSaving(false); setError('Enregistrement impossible : ' + err.message); return }
    onSaved()
  }
  const del = async () => { await supabase.from('trip_items').delete().eq('id', item.id); onSaved() }

  const dayOptions = days.map((ds, i) => ({ value: ds, label: `J${i + 1} · ${new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}` }))

  return (
    <BottomSheet onClose={onClose}>
      <SheetTitle title={editing ? `Modifier ${kind === 'activite' ? 'l’activité' : kind === 'trajet' ? 'le trajet' : 'le logement'}` : kind === 'activite' ? 'Nouvelle activité' : kind === 'trajet' ? 'Nouveau trajet' : 'Logement'} onClose={onClose} />

      {kind === 'trajet' && (
        <div className="flex flex-col gap-1">
          <FieldLabel>Moyen de transport</FieldLabel>
          <div className="grid grid-cols-3 gap-1.5">
            {MODES.map(m => {
              const on = mode === m.key
              return (
                <button key={m.key} onClick={() => setMode(m.key)} style={{ ...NOMIN, color: on ? k.color : undefined, background: on ? k.color + '22' : undefined, borderColor: on ? k.color + '99' : undefined }}
                  className={`h-[54px] rounded-[14px] border flex flex-col items-center justify-center gap-1 ${on ? '' : 'bg-soft border-line text-muted'}`}>
                  <Icon name={m.key} size={17} />
                  <span className={`text-[11px] font-semibold ${on ? 'text-dark' : ''}`}>{m.label}</span>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {kind === 'trajet' ? (
        <>
          <TextField label="Départ" value={place} onChange={e => setPlace(e.target.value)} placeholder="Hôtel, gare, musée…" />
          <TextField label="Arrivée" value={toPlace} onChange={e => setToPlace(e.target.value)} placeholder="Prochaine activité" />
        </>
      ) : (
        <>
          <TextField label={kind === 'logement' ? 'Logement' : 'Activité'} required value={title} onChange={e => { setTitle(e.target.value); setError('') }}
            placeholder={kind === 'logement' ? 'Hôtel, Airbnb, camping…' : 'Visite du temple, plage…'} />
          <TextField label={kind === 'logement' ? 'Adresse' : 'Lieu'} value={place} onChange={e => setPlace(e.target.value)} placeholder="Optionnel" />
        </>
      )}

      {kind === 'logement' ? (
        <div className="grid grid-cols-2 gap-3">
          <DaySelect label="Première nuit" value={itemDay} options={dayOptions} onChange={(v) => { setItemDay(v); if (endDay < v) setEndDay(v) }} />
          <DaySelect label="Dernière nuit" value={endDay} options={dayOptions.filter(o => o.value >= itemDay)} onChange={setEndDay} />
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          <DaySelect label="Jour" value={itemDay} options={dayOptions} onChange={setItemDay} />
          <div className="flex flex-col gap-1 min-w-0">
            <FieldLabel>Heure</FieldLabel>
            <input type="time" value={time} onChange={e => setTime(e.target.value)}
              className="field-picker bg-soft rounded-[12px] h-12 px-4 text-[14px] text-dark outline-none w-full min-w-0" />
          </div>
        </div>
      )}
      {kind === 'trajet' && <TextField label="Durée" value={duration} onChange={e => setDuration(e.target.value)} placeholder="45 min, 2 h…" />}

      <div className="flex flex-col gap-1">
        <FieldLabel>Photos</FieldLabel>
        {photos.length === 0 ? (
          <PhotoInput label="Ajouter des photos" multiple onAdd={(ps) => setPhotos(p => [...p, ...ps])} onError={setError} />
        ) : (
          <div className="grid grid-cols-4 gap-1.5">
            {photos.map((p, i) => (
              <div key={i} className="relative aspect-square">
                <button onClick={() => onPhoto({ src: p, name: `${title || 'photo'}-${i + 1}` })} style={NOMIN} className="block w-full h-full">
                  <img src={p} alt="" className="w-full h-full object-cover rounded-[12px] border border-line" />
                </button>
                <button onClick={() => setPhotos(ps => ps.filter((_, j) => j !== i))} style={NOMIN} aria-label="Retirer la photo"
                  className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 backdrop-blur text-white flex items-center justify-center"><Icon name="close" size={10} /></button>
              </div>
            ))}
            <PhotoInput compact multiple onAdd={(ps) => setPhotos(p => [...p, ...ps])} onError={setError} />
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1">
        <FieldLabel>Note</FieldLabel>
        <textarea value={note} onChange={e => setNote(e.target.value)} rows={2} placeholder={kind === 'trajet' ? 'Ligne, numéro de vol, réservation…' : 'Réservation, souvenir, conseil…'}
          className="bg-soft border border-transparent focus:border-line-strong rounded-[12px] px-4 py-3 text-[14px] text-dark outline-none placeholder:text-accent resize-none" />
      </div>

      {error && <p className="text-[13px]" style={{ color: CORAL }}>{error}</p>}
      <button onClick={save} disabled={saving} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Ajouter'}
      </button>
      {editing && (confirmDel ? (
        <div className="flex gap-2">
          <button onClick={() => setConfirmDel(false)} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
          <button onClick={del} className="flex-1 h-11 rounded-full text-[13px] font-semibold text-white" style={{ background: CORAL }}>Supprimer</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDel(true)} className="h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>Supprimer</button>
      ))}
    </BottomSheet>
  )
}

function DaySelect({ label, value, options, onChange }) {
  return (
    <div className="flex flex-col gap-1 min-w-0">
      <FieldLabel>{label}</FieldLabel>
      <select value={value} onChange={e => onChange(e.target.value)}
        className="field-picker bg-soft rounded-[12px] h-12 px-4 text-[14px] text-dark outline-none w-full min-w-0 appearance-none">
        {options.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </div>
  )
}

// ─── Vols (aller, retour, correspondances ; escales dans chaque vol) ───────────────────────────────────────────────────

const filled = (j) => j.segments.some(sg => sg.from || sg.to || sg.number)

function FlightsCard({ trip, canEdit, onEdit }) {
  const all = trip.flights ?? []
  const flights = all.filter(filled)
  const c = ITEM_KINDS.trajet.color
  if (!flights.length) {
    if (!canEdit) return null
    return (
      <button onClick={onEdit} style={NOMIN} className="relative overflow-hidden rounded-[24px] border border-line bg-surface p-4 flex items-center gap-3 text-left">
        <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(100% 140% at 100% 0%, ${c}22, transparent 60%)` }} />
        <span className="relative w-11 h-11 rounded-full flex items-center justify-center shrink-0" style={{ background: c + '22', color: c }}><Icon name="avion" size={20} /></span>
        <span className="relative flex-1 min-w-0">
          <span className="block text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: c }}>Étape 1</span>
          <span className="block text-[16px] font-semibold tracking-tight text-dark">Ajoute tes vols</span>
          <span className="block text-[12px] text-muted">Aller, retour et correspondances</span>
        </span>
        <span className="relative text-muted"><Icon name="plus" size={18} /></span>
      </button>
    )
  }
  return (
    <section className="rounded-[24px] border border-line bg-surface p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] flex items-center gap-1.5" style={{ color: c }}><Icon name="avion" size={13} />Vols</p>
        {canEdit && <button onClick={onEdit} style={NOMIN} aria-label="Modifier les vols" className="w-8 h-8 rounded-full bg-elevated border border-line flex items-center justify-center text-dark"><Icon name="edit" size={14} /></button>}
      </div>
      {flights.map((j) => {
        const ji = all.indexOf(j)
        const segs = j.segments
        const total = segs.length && segs[0].dep && segs[segs.length - 1].arr
          ? fmtMinutes(segmentDuration({ date: segs[0].date, dep: segs[0].dep, arr_date: segs[segs.length - 1].arr_date || segs[segs.length - 1].date, arr: segs[segs.length - 1].arr })) : ''
        return (
          <div key={ji} className="flex flex-col gap-2">
            <div className="flex items-baseline gap-2">
              <p className="text-[15px] font-semibold tracking-tight text-dark">{journeyTitle(ji, all.length)}</p>
              <p className="text-[12px] text-muted">
                {new Date(segs[0].date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}
                {segs.length > 1 ? ` · ${segs.length - 1} escale${segs.length > 2 ? "s" : ""}` : ' · direct'}{total && ` · ${total}`}
              </p>
            </div>
            {segs.map((sg, si) => (
              <div key={si} className="flex flex-col gap-2">
                {si > 0 && (
                  <p className="text-[12px] text-muted flex items-center gap-1.5 pl-1">
                    <Icon name="clock" size={12} />Escale à {segs[si - 1].to || '…'}{fmtMinutes(layoverMinutes(segs[si - 1], sg)) && ` · ${fmtMinutes(layoverMinutes(segs[si - 1], sg))}`}
                  </p>
                )}
                <div className="rounded-[16px] bg-soft border border-line p-3 flex items-center gap-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-[18px] font-semibold tracking-tight text-dark leading-none">{sg.dep || '--:--'}</p>
                    <p className="text-[12px] text-muted mt-1 truncate">{sg.from || '…'}</p>
                  </div>
                  <div className="flex flex-col items-center gap-0.5 shrink-0" style={{ color: c }}>
                    <span className="flex items-center gap-1"><span className="w-6 h-px" style={{ background: c + '88' }} /><Icon name="avion" size={14} /><span className="w-6 h-px" style={{ background: c + '88' }} /></span>
                    <span className="text-[10px] text-muted">{[sg.number, fmtMinutes(segmentDuration(sg))].filter(Boolean).join(' · ')}</span>
                  </div>
                  <div className="min-w-0 flex-1 text-right">
                    <p className="text-[18px] font-semibold tracking-tight text-dark leading-none">{sg.arr || '--:--'}{sg.arr_date && sg.arr_date > sg.date && <sup className="text-[10px] text-muted ml-0.5">+{daysBetween(sg.date, sg.arr_date)}</sup>}</p>
                    <p className="text-[12px] text-muted mt-1 truncate">{sg.to || '…'}</p>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )
      })}
    </section>
  )
}

function FlightsSheet({ trip, onClose, onSaved }) {
  const [journeys, setJourneys] = useState(() => {
    const js = JSON.parse(JSON.stringify(trip.flights ?? []))
    if (!js.length) js.push({ label: 'aller', segments: [emptySegment(trip.start_date)] })
    if (js.length < 2) js.push({ label: 'retour', segments: [emptySegment(trip.end_date)] })
    return js
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const update = (ji, fn) => setJourneys(js => js.map((j, i) => (i === ji ? fn(JSON.parse(JSON.stringify(j))) : j)))
  const setSeg = (ji, si, key, v) => update(ji, j => {
    const sg = j.segments[si]
    if (key === 'date' && (!sg.arr_date || sg.arr_date === sg.date || sg.arr_date < v)) sg.arr_date = v
    sg[key] = v
    return j
  })

  const save = async () => {
    const clean = journeys
      .map(j => ({ ...j, segments: j.segments.filter(s => s.from.trim() || s.to.trim() || s.number.trim()).map(s => ({ ...s, from: s.from.trim(), to: s.to.trim(), number: s.number.trim() })) }))
      // vols du milieu vides retirés ; l'aller et le retour sont toujours gardés
      .filter((j, i, all) => j.segments.length || i === 0 || i === all.length - 1)
      .map((j, i, all) => ({ ...j, label: journeyLabel(i, all.length), segments: j.segments.length ? j.segments : [emptySegment(i === 0 ? trip.start_date : trip.end_date)] }))
    setSaving(true)
    const { error: err } = await supabase.from('trips').update({ flights: clean, updated_at: new Date().toISOString() }).eq('id', trip.id)
    if (err) {
      setSaving(false)
      setError(/flights/.test(err.message ?? '') ? 'Les vols ne sont pas encore activés : lance supabase/travel_flights.sql dans Supabase.' : 'Enregistrement impossible : ' + err.message)
      return
    }
    onSaved()
  }

  const input = 'bg-elevated border border-line rounded-[10px] h-10 px-3 text-[13px] text-dark outline-none w-full min-w-0 placeholder:text-accent'
  return (
    <BottomSheet onClose={onClose}>
      <SheetTitle title="Vols" subtitle="Aller, retour et correspondances" onClose={onClose} />
      {journeys.map((j, ji) => (
        <div key={ji} className="rounded-[20px] border border-line bg-surface p-3 flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <span className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: ITEM_KINDS.trajet.color + '22', color: ITEM_KINDS.trajet.color }}><Icon name="avion" size={15} /></span>
            <p className="text-[15px] font-semibold tracking-tight text-dark">{journeyTitle(ji, journeys.length)}</p>
            {/* Aller et retour restent toujours ; seuls les vols du milieu se retirent */}
            {ji > 0 && ji < journeys.length - 1 && (
              <button onClick={() => setJourneys(js => js.filter((_, i) => i !== ji))} style={NOMIN} aria-label="Retirer ce trajet"
                className="ml-auto h-8 px-3 rounded-full bg-soft text-[12px] font-semibold" ><span style={{ color: CORAL }}>Retirer</span></button>
            )}
          </div>
          {j.segments.map((sg, si) => (
            <div key={si} className="flex flex-col gap-2">
              {si > 0 && (
                <p className="text-[12px] font-medium flex items-center gap-1.5" style={{ color: ITEM_KINDS.trajet.color }}>
                  <Icon name="clock" size={12} />Escale à {j.segments[si - 1].to || '…'}{fmtMinutes(layoverMinutes(j.segments[si - 1], sg)) && ` · ${fmtMinutes(layoverMinutes(j.segments[si - 1], sg))}`}
                </p>
              )}
              <div className="rounded-[16px] bg-soft p-3 flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <p className="text-[12px] font-semibold text-dark">Vol {si + 1}</p>
                  {j.segments.length > 1 && (
                    <button onClick={() => update(ji, x => { x.segments.splice(si, 1); return x })} style={NOMIN} className="text-[12px] font-semibold" >
                      <span style={{ color: CORAL }}>Retirer</span>
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <input value={sg.from} onChange={e => setSeg(ji, si, 'from', e.target.value)} placeholder="Départ (CDG, Paris)" className={input} />
                  <input value={sg.to} onChange={e => setSeg(ji, si, 'to', e.target.value)} placeholder="Arrivée (LIS…)" className={input} />
                </div>
                <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
                  <label className="flex flex-col gap-0.5 min-w-0"><span className="text-[11px] text-muted">Départ le</span>
                    <input type="date" value={sg.date} onChange={e => setSeg(ji, si, 'date', e.target.value)} className={`field-picker field-picker-sm ${input}`} /></label>
                  <input type="time" value={sg.dep} onChange={e => setSeg(ji, si, 'dep', e.target.value)} aria-label="Heure de départ" className={`field-picker field-picker-sm ${input} w-[110px]`} />
                </div>
                <div className="grid grid-cols-[1fr_auto] gap-2 items-end">
                  <label className="flex flex-col gap-0.5 min-w-0"><span className="text-[11px] text-muted">Arrivée le</span>
                    <input type="date" value={sg.arr_date} onChange={e => setSeg(ji, si, 'arr_date', e.target.value)} className={`field-picker field-picker-sm ${input}`} /></label>
                  <input type="time" value={sg.arr} onChange={e => setSeg(ji, si, 'arr', e.target.value)} aria-label="Heure d'arrivée" className={`field-picker field-picker-sm ${input} w-[110px]`} />
                </div>
                <input value={sg.number} onChange={e => setSeg(ji, si, 'number', e.target.value)} placeholder="N° de vol (TP 433)" className={input} />
              </div>
            </div>
          ))}
          <button onClick={() => update(ji, x => { const last = x.segments[x.segments.length - 1]; x.segments.push(emptySegment(last.arr_date || last.date, last.to)); return x })}
            className="h-10 rounded-full border border-dashed border-line-strong text-[13px] font-semibold text-muted flex items-center justify-center gap-1.5">
            <Icon name="plus" size={14} />Ajouter une escale
          </button>
        </div>
      ))}
      <button onClick={() => setJourneys(js => js.length < 2 ? [...js, { label: 'autre', segments: [emptySegment(trip.end_date)] }]
          // date proposée : départ du pays quitté (dates par pays), sinon la date du vol précédent
          : [...js.slice(0, -1), { label: 'autre', segments: [emptySegment(trip.country_dates?.[trip.countries[js.length - 2]]?.end || js[js.length - 2].segments.at(-1).arr_date || trip.start_date)] }, js[js.length - 1]])}
        className="h-11 rounded-full bg-soft border border-line text-[13px] font-semibold text-dark flex items-center justify-center gap-1.5">
        <Icon name="avion" size={15} />Ajouter une correspondance
      </button>
      {error && <p className="text-[13px]" style={{ color: CORAL }}>{error}</p>}
      <button onClick={save} disabled={saving} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Enregistrement…' : 'Enregistrer les vols'}
      </button>
    </BottomSheet>
  )
}

// ─── Logements : plusieurs dans la même fenêtre (comme les vols) ───────────

function LodgingsSheet({ user, trip, days, items, addOne, onClose, onSaved, onPhoto }) {
  const nights = days.length > 1 ? days.slice(0, -1) : days
  const blank = (from) => ({ key: Math.random().toString(36).slice(2), title: '', place: '', note: '', photos: [], day: from, end_day: nights[nights.length - 1] })
  const [list, setList] = useState(() => {
    const ex = items.filter(i => i.kind === 'logement').sort((a, b) => a.day.localeCompare(b.day))
      .map(i => ({ key: i.id, id: i.id, title: i.title, place: i.place ?? '', note: i.note ?? '', photos: i.photos ?? [], day: i.day, end_day: i.end_day ?? i.day }))
    if (!ex.length) return [blank(nights[0])]
    return addOne ? [...ex, blank(nextNight(ex))] : ex
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  // 1re nuit après le dernier logement (sinon la 1re du voyage)
  function nextNight(ls) {
    const last = ls.reduce((m, l) => (l.end_day > m ? l.end_day : m), '')
    return nights.find(ds => ds > last) ?? nights[0]
  }
  const set = (k, patch) => setList(ls => ls.map(l => (l.key === k ? { ...l, ...patch } : l)))
  const dayOptions = days.map((ds, i) => ({ value: ds, label: `${new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' })}` }))

  const save = async () => {
    const keep = list.filter(l => l.title.trim())
    if (list.some(l => !l.title.trim() && (l.place.trim() || l.photos.length || l.note.trim()))) { setError('Donne un nom à chaque logement.'); return }
    setSaving(true)
    const before = items.filter(i => i.kind === 'logement')
    const removed = before.filter(b => !keep.some(l => l.id === b.id))
    const row = (l) => ({ kind: 'logement', title: l.title.trim(), place: l.place.trim() || null, note: l.note.trim() || null, photos: l.photos,
      day: l.day, end_day: l.end_day > l.day ? l.end_day : null, updated_at: new Date().toISOString() })
    const ops = [
      ...keep.filter(l => l.id).map(l => supabase.from('trip_items').update(row(l)).eq('id', l.id)),
      ...(keep.some(l => !l.id) ? [supabase.from('trip_items').insert(keep.filter(l => !l.id).map(l => ({ ...row(l), trip_id: trip.id, user_id: user.id, position: 0 })))] : []),
      ...(removed.length ? [supabase.from('trip_items').delete().in('id', removed.map(r => r.id))] : []),
    ]
    const res = await Promise.all(ops)
    const err = res.find(r => r.error)?.error
    if (err) { setSaving(false); setError('Enregistrement impossible : ' + err.message); return }
    onSaved()
  }

  const c = ITEM_KINDS.logement.color
  const input = 'bg-elevated border border-line rounded-[10px] h-10 px-3 text-[13px] text-dark outline-none w-full min-w-0 placeholder:text-accent'
  return (
    <BottomSheet onClose={onClose}>
      <SheetTitle title="Logements" subtitle="Un logement par endroit où tu dors, avec ses nuits" onClose={onClose} />
      {list.map((l, i) => {
        const n = daysBetween(l.day, l.end_day) + 1
        return (
          <div key={l.key} className="rounded-[20px] border border-line bg-surface p-3 flex flex-col gap-2.5">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-full flex items-center justify-center" style={{ background: c + '22', color: c }}><Icon name="bed" size={15} /></span>
              <p className="text-[15px] font-semibold tracking-tight text-dark">Logement {i + 1}</p>
              <span className="text-[12px] text-muted">{n} nuit{n > 1 ? 's' : ''}</span>
              {list.length > 1 && (
                <button onClick={() => setList(ls => ls.filter(x => x.key !== l.key))} style={NOMIN}
                  className="ml-auto h-8 px-3 rounded-full bg-soft text-[12px] font-semibold"><span style={{ color: CORAL }}>Retirer</span></button>
              )}
            </div>
            <input value={l.title} onChange={e => { set(l.key, { title: e.target.value }); setError('') }} placeholder="Hôtel, Airbnb, camping…" className={input} />
            <input value={l.place} onChange={e => set(l.key, { place: e.target.value })} placeholder="Adresse (optionnel)" className={input} />
            <div className="grid grid-cols-2 gap-2">
              {[['day', 'Première nuit'], ['end_day', 'Dernière nuit']].map(([k, lab]) => (
                <label key={k} className="flex flex-col gap-0.5 min-w-0"><span className="text-[11px] text-muted">{lab}</span>
                  <select value={l[k]} onChange={e => set(l.key, k === 'day' ? { day: e.target.value, end_day: l.end_day < e.target.value ? e.target.value : l.end_day } : { end_day: e.target.value })}
                    className={`field-picker field-picker-sm appearance-none ${input}`}>
                    {dayOptions.filter(o => k === 'day' || o.value >= l.day).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                  </select>
                </label>
              ))}
            </div>
            {l.photos.length > 0 ? (
              <div className="grid grid-cols-4 gap-1.5">
                {l.photos.map((p, pi) => (
                  <div key={pi} className="relative aspect-square">
                    <button onClick={() => onPhoto({ src: p, name: `${l.title || 'logement'}-${pi + 1}` })} style={NOMIN} className="block w-full h-full">
                      <img src={p} alt="" className="w-full h-full object-cover rounded-[12px] border border-line" />
                    </button>
                    <button onClick={() => set(l.key, { photos: l.photos.filter((_, j) => j !== pi) })} style={NOMIN} aria-label="Retirer la photo"
                      className="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/60 backdrop-blur text-white flex items-center justify-center"><Icon name="close" size={10} /></button>
                  </div>
                ))}
                <PhotoInput compact multiple onAdd={(ps) => set(l.key, { photos: [...l.photos, ...ps] })} onError={setError} />
              </div>
            ) : <PhotoInput label="Ajouter des photos" multiple onAdd={(ps) => set(l.key, { photos: ps })} onError={setError} />}
          </div>
        )
      })}
      <button onClick={() => setList(ls => [...ls, blank(nextNight(ls))])}
        className="h-11 rounded-full border border-dashed border-line-strong text-[13px] font-semibold text-muted flex items-center justify-center gap-1.5">
        <Icon name="plus" size={14} />Ajouter un logement
      </button>
      {error && <p className="text-[13px]" style={{ color: CORAL }}>{error}</p>}
      <button onClick={save} disabled={saving} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Enregistrement…' : 'Enregistrer les logements'}
      </button>
    </BottomSheet>
  )
}
