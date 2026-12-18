import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import { supabase } from '../lib/supabase'
import { useAuth } from '../hooks/useAuth'
import { useProfile } from '../hooks/useProfile'
import { useTheme } from '../contexts/ThemeContext'
import AppHeader from '../components/AppHeader'
import BottomSheet from '../components/BottomSheet'
import { TextField, DateField, SubmitButton } from '../components/FormFields'
import { LeafSmall, LeafBig, Flower, Mushroom } from '../components/CottageDecor'
import { toDateStr } from '../lib/date'
import { KINDS as TL_KINDS, momentKey, isPastEvent } from '../lib/timeline'
import AgendaSwitch from '../components/AgendaSwitch'
import { MomentSheet, MomentCard, MomentDetail, KindIcon } from './Timeline'

const TL_COLOR = Object.fromEntries(TL_KINDS.map(k => [k.key, k.color]))
const DAYS_FR = ['L', 'M', 'M', 'J', 'V', 'S', 'D']
const MONTHS_FR = ['Janvier','Février','Mars','Avril','Mai','Juin','Juillet','Août','Septembre','Octobre','Novembre','Décembre']

const EVENT_COLORS = [
  { key: 'violet', label: 'Neutre', icon: 'neutral',  bar: 'rgba(108,99,255,0.82)',  card: 'rgba(108,99,255,0.10)',   barCC: 'rgba(180,90,70,0.92)',   cardCC: 'rgba(180,90,70,0.14)' },
  { key: 'rose', label: 'Couple', icon: 'couple',    bar: 'rgba(236,72,153,0.82)',   card: 'rgba(236,72,153,0.10)',   barCC: 'rgba(200,100,115,0.92)', cardCC: 'rgba(200,100,115,0.14)' },
  { key: 'red', label: 'Médical', icon: 'medical',     bar: 'rgba(239,68,68,0.82)',    card: 'rgba(239,68,68,0.10)',    barCC: 'rgba(175,65,50,0.92)',   cardCC: 'rgba(175,65,50,0.14)' },
  { key: 'orange', label: 'Concert / festival', icon: 'concert',  bar: 'rgba(249,115,22,0.82)',   card: 'rgba(249,115,22,0.10)',   barCC: 'rgba(200,140,55,0.92)', cardCC: 'rgba(200,140,55,0.14)' },
  { key: 'green', label: 'Autre', icon: 'legacy', legacy: true,   bar: 'rgba(34,197,94,0.82)',    card: 'rgba(34,197,94,0.10)',    barCC: 'rgba(90,135,70,0.92)',  cardCC: 'rgba(90,135,70,0.14)' },
  { key: 'teal', label: 'Voyage', icon: 'travel',    bar: 'rgba(20,184,166,0.82)',   card: 'rgba(20,184,166,0.10)',   barCC: 'rgba(65,125,105,0.92)', cardCC: 'rgba(65,125,105,0.14)' },
  { key: 'blue', label: 'Travail', icon: 'work',    bar: 'rgba(59,130,246,0.82)',   card: 'rgba(59,130,246,0.10)',   barCC: 'rgba(75,100,150,0.92)', cardCC: 'rgba(75,100,150,0.14)' },
]
// Thèmes d'événement : la couleur découle du thème choisi (clé stockée dans calendar_events.color).
// 'green' = ancienne couleur sans thème, gardée pour les événements existants mais plus proposée.
const THEME_ORDER = ['violet', 'blue', 'rose', 'orange', 'teal', 'red']
const EVENT_THEMES = THEME_ORDER.map(k => EVENT_COLORS.find(c => c.key === k))

function ThemeIcon({ icon, size = 20, color = '#fff', strokeWidth = 2.2 }) {
  const p = { fill: 'none', stroke: color, strokeWidth, strokeLinecap: 'round', strokeLinejoin: 'round' }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" {...p}>
      {icon === 'work' && <><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M8.5 7V5.5a2 2 0 0 1 2-2h3a2 2 0 0 1 2 2V7M3 12.5h18" /></>}
      {icon === 'couple' && <path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.3a4.2 4.2 0 0 1 7.5 2.5C19.5 15.4 12 20 12 20z" />}
      {icon === 'concert' && <><path d="M9 18V5.5l11-2V16" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="17.5" cy="16" r="2.5" /></>}
      {icon === 'travel' && <path d="M21.5 2.5L10.5 13.5M21.5 2.5l-7 19-4-8-8-4z" />}
      {icon === 'medical' && <path d="M9.5 3.5h5v6h6v5h-6v6h-5v-6h-6v-5h6z" />}
      {(!icon || icon === 'neutral' || icon === 'legacy') && <><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></>}
    </svg>
  )
}

// Sélecteur de thème (remplace l'ancienne bulle de couleur)
function ThemePicker({ value, onChange, isCottagecore }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label className="text-[12px] font-medium text-muted">Thème</label>
      <div className="grid grid-cols-3 gap-2">
        {EVENT_THEMES.map(t => {
          const bg = isCottagecore ? t.barCC : t.bar
          const on = value === t.key
          return (
            <button key={t.key} type="button" onClick={() => onChange(t.key)} style={{ minWidth: 0, minHeight: 0, ...(on ? { borderColor: bg, background: bg.replace(/[\d.]+\)$/, '0.16)') } : {}) }}
              className={`h-[58px] rounded-[14px] border flex flex-col items-center justify-center gap-1 px-1 transition-colors ${on ? '' : 'bg-soft border-transparent'}`}>
              <span className="w-6 h-6 rounded-full flex items-center justify-center" style={{ background: bg }}>
                <ThemeIcon icon={t.icon} size={13} strokeWidth={2.4} />
              </span>
              <span className={`text-[11px] font-semibold leading-tight text-center ${on ? 'text-dark' : 'text-muted'}`}>{t.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}

function getEventColor(colorKey, isMine, isCottagecore) {
  if (!isMine) return { bar: 'rgba(251,191,36,0.85)', card: 'rgba(251,191,36,0.10)', text: '#78350f' }
  const c = EVENT_COLORS.find(c => c.key === colorKey) ?? EVENT_COLORS[0]
  return {
    bar:  isCottagecore ? c.barCC  : c.bar,
    card: isCottagecore ? c.cardCC : c.card,
    text: 'white',
  }
}

function fmtDateRange(startDate, endDate) {
  const s = new Date(startDate + 'T12:00:00')
  const e = endDate ? new Date(endDate + 'T12:00:00') : null
  if (!e) return s.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
  const sameMonth = s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()
  const sDay = s.toLocaleDateString('fr-FR', { day: 'numeric', month: sameMonth ? undefined : 'long' })
  const eDay = e.toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
  return `${sDay} – ${eDay}`
}

// 0=Lun … 6=Dim
function weekday(date) {
  return (date.getDay() + 6) % 7
}

const STATUS_LABEL = { pending: 'En attente', accepted: 'Accepté', declined: 'Refusé' }
const STATUS_COLOR = { pending: 'text-[#f59e0b]', accepted: 'text-primary', declined: 'text-[#ef4444]' }

// Décorations cottagecore pour les EventCards (4 variantes)
const EVENT_DECOS = [
  <>
    <Mushroom width={22} rotate={-15} style={{ position:'absolute', left:-9, top:-7, zIndex:10, pointerEvents:'none' }} />
    <Flower width={16} rotate={20} style={{ position:'absolute', left:'42%', top:-9, zIndex:10, pointerEvents:'none' }} />
    <LeafBig width={20} rotate={15} style={{ position:'absolute', right:-8, top:-7, zIndex:10, pointerEvents:'none' }} />
    <LeafSmall width={13} rotate={-55} style={{ position:'absolute', right:-6, bottom:-5, zIndex:10, pointerEvents:'none' }} />
  </>,
  <>
    <LeafBig width={22} rotate={30} style={{ position:'absolute', left:-9, top:-8, zIndex:10, pointerEvents:'none' }} />
    <Flower width={18} rotate={-20} style={{ position:'absolute', right:-8, top:-9, zIndex:10, pointerEvents:'none' }} />
    <LeafSmall width={12} rotate={50} style={{ position:'absolute', left:'35%', bottom:-6, zIndex:10, pointerEvents:'none' }} />
    <Mushroom width={20} rotate={10} style={{ position:'absolute', right:-7, bottom:-8, zIndex:10, pointerEvents:'none' }} />
  </>,
  <>
    <Flower width={20} rotate={-15} style={{ position:'absolute', left:-10, top:-9, zIndex:10, pointerEvents:'none' }} />
    <LeafSmall width={14} rotate={40} style={{ position:'absolute', left:'55%', top:-7, zIndex:10, pointerEvents:'none' }} />
    <Mushroom width={22} rotate={-20} style={{ position:'absolute', right:-9, top:-8, zIndex:10, pointerEvents:'none' }} />
    <LeafBig width={18} rotate={-30} style={{ position:'absolute', left:-8, bottom:-7, zIndex:10, pointerEvents:'none' }} />
  </>,
  <>
    <LeafSmall width={14} rotate={-30} style={{ position:'absolute', left:-7, top:-6, zIndex:10, pointerEvents:'none' }} />
    <Mushroom width={24} rotate={15} style={{ position:'absolute', left:'38%', top:-10, zIndex:10, pointerEvents:'none' }} />
    <Flower width={17} rotate={25} style={{ position:'absolute', right:-9, top:-8, zIndex:10, pointerEvents:'none' }} />
    <LeafSmall width={12} rotate={60} style={{ position:'absolute', right:-6, bottom:-5, zIndex:10, pointerEvents:'none' }} />
  </>,
]

// ── CalendarShareSheet ────────────────────────────────────────────────────────
function CalendarShareSheet({ onClose, user }) {
  const [query, setQuery] = useState('')
  const [results, setResults] = useState([])
  const [searching, setSearching] = useState(false)
  const [added, setAdded] = useState([])
  const [saving, setSaving] = useState(false)
  const [ownerProfile, setOwnerProfile] = useState(null)
  const [shares, setShares] = useState([])
  const [loadingShares, setLoadingShares] = useState(true)

  const displayName = (p) => p?.display_name || `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Utilisateur'

  useEffect(() => {
    if (!user) return
    supabase.from('profiles').select('first_name, last_name, display_name').eq('id', user.id).single()
      .then(({ data }) => setOwnerProfile(data))
  }, [user])

  const fetchShares = useCallback(async () => {
    if (!user) return
    setLoadingShares(true)
    const { data } = await supabase
      .from('calendar_shares')
      .select('id, status, shared_with_id, owner_id')
      .or(`owner_id.eq.${user.id},shared_with_id.eq.${user.id}`)
    if (!data?.length) { setShares([]); setLoadingShares(false); return }
    const otherIds = [...new Set(data.map(s => s.owner_id === user.id ? s.shared_with_id : s.owner_id))]
    const { data: profiles } = await supabase.from('profiles').select('id, first_name, last_name, display_name').in('id', otherIds)
    setShares(data.map(s => ({
      ...s,
      isMine: s.owner_id === user.id,
      profile: profiles?.find(p => p.id === (s.owner_id === user.id ? s.shared_with_id : s.owner_id)),
    })))
    setLoadingShares(false)
  }, [user])

  useEffect(() => {
    fetchShares()
    if (!user) return
    const channel = supabase
      .channel(`cal_shares_sheet:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_shares' }, fetchShares)
      .subscribe()
    return () => supabase.removeChannel(channel)
  }, [user, fetchShares])

  useEffect(() => {
    if (!query.trim()) { setResults([]); return }
    const timer = setTimeout(async () => {
      setSearching(true)
      const { data } = await supabase
        .from('profiles')
        .select('id, first_name, last_name, display_name')
        .neq('id', user?.id)
        .or(`display_name.ilike.%${query}%,first_name.ilike.%${query}%,last_name.ilike.%${query}%`)
        .limit(5)
      setResults(data ?? [])
      setSearching(false)
    }, 300)
    return () => clearTimeout(timer)
  }, [query, user])

  const toggle = (profile) => {
    setAdded(prev =>
      prev.find(p => p.id === profile.id)
        ? prev.filter(p => p.id !== profile.id)
        : [...prev, profile]
    )
  }

  const handleDeleteShare = async (share) => {
    const otherId = share.owner_id === user.id ? share.shared_with_id : share.owner_id
    await Promise.all([
      supabase.from('calendar_shares').delete().eq('owner_id', user.id).eq('shared_with_id', otherId),
      supabase.from('calendar_shares').delete().eq('owner_id', otherId).eq('shared_with_id', user.id),
    ])
    setShares(prev => prev.filter(s => {
      const sOther = s.owner_id === user.id ? s.shared_with_id : s.owner_id
      return sOther !== otherId
    }))
  }

  const handleConfirm = async () => {
    if (!added.length) return
    setSaving(true)
    const ownerName = ownerProfile ? displayName(ownerProfile) : 'Un utilisateur'
    for (const profile of added) {
      const { data: share } = await supabase
        .from('calendar_shares')
        .upsert({ owner_id: user.id, shared_with_id: profile.id, status: 'pending' }, { onConflict: 'owner_id,shared_with_id' })
        .select().single()
      if (share) {
        await supabase.from('notifications').insert({
          user_id: profile.id,
          type: 'calendar_share_request',
          message: `${ownerName} souhaite partager son calendrier avec toi.`,
          read: false,
          data: { share_id: share.id, owner_id: user.id, recipient_name: displayName(profile) },
        })
        setShares(prev => [...prev.filter(s => !(s.isMine && s.shared_with_id === profile.id)), {
          id: share.id, status: 'pending', owner_id: user.id, shared_with_id: profile.id,
          isMine: true, profile,
        }])
      }
    }
    setAdded([])
    setSaving(false)
  }

  const uniqueShares = shares.reduce((acc, s) => {
    const otherId = s.owner_id === user.id ? s.shared_with_id : s.owner_id
    if (!acc.find(a => (a.owner_id === user.id ? a.shared_with_id : a.owner_id) === otherId)) acc.push(s)
    return acc
  }, [])

  return (
    <BottomSheet onClose={onClose} innerClassName="overflow-visible overflow-y-auto">
      <h2 className="text-[17px] tracking-tight font-semibold text-dark">Partager le calendrier</h2>

      {loadingShares ? (
        <p className="text-[13px] text-muted">Chargement...</p>
      ) : uniqueShares.length > 0 && (
        <div className="flex flex-col gap-1">
          <p className="text-[12px] font-medium text-muted">Partages en cours</p>
          {uniqueShares.map(s => (
            <div key={s.id} className="flex items-center justify-between bg-soft rounded-[12px] px-3 h-11">
              <div className="flex items-center gap-2">
                <div className="w-7 h-7 rounded-full bg-elevated flex items-center justify-center shrink-0">
                  <span className="text-[11px] font-semibold text-primary">
                    {((s.profile?.first_name?.[0] ?? '') + (s.profile?.last_name?.[0] ?? '')).toUpperCase() || '?'}
                  </span>
                </div>
                <p className="text-[13px] font-medium text-dark">{displayName(s.profile)}</p>
              </div>
              <div className="flex items-center gap-2">
                <span className={`text-[11px] font-medium ${STATUS_COLOR[s.status] ?? 'text-muted'}`}>
                  {STATUS_LABEL[s.status] ?? s.status}
                </span>
                <button
                  onClick={() => handleDeleteShare(s)}
                  className="w-6 h-6 flex items-center justify-center rounded-full bg-elevated text-[#ef4444]"
                >
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round">
                    <path d="M18 6L6 18M6 6l12 12" />
                  </svg>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-2">
        <label className="text-[12px] font-medium text-muted">Inviter quelqu'un</label>
        <div className="relative bg-soft rounded-[12px] min-h-12 px-3 py-2 flex flex-wrap gap-2 items-center">
          {added.map(p => (
            <span key={p.id} className="flex items-center gap-1 text-[12px] font-medium px-2 py-1 rounded-full shrink-0 bg-elevated text-primary">
              {displayName(p)}
              <button onPointerDown={e => { e.preventDefault(); toggle(p) }} className="leading-none min-w-0 min-h-0 w-4 h-4">&times;</button>
            </span>
          ))}
          <input
            type="text"
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder={added.length === 0 ? 'Prénom, nom ou pseudo...' : ''}
            className="bg-transparent text-[14px] text-dark outline-none placeholder:text-accent min-w-[80px] flex-1"
          />
          {searching && <span className="text-[11px] text-accent shrink-0">Recherche...</span>}
          {!searching && results.length > 0 && (
            <ul className="absolute left-0 right-0 bottom-full mb-1 bg-elevated rounded-[10px] shadow-lg z-10 overflow-hidden border border-soft">
              {results.map(p => (
                <li key={p.id}>
                  <button
                    onPointerDown={e => { e.preventDefault(); toggle(p); setQuery('') }}
                    className="w-full flex items-center gap-3 px-4 py-3 text-left hover:bg-soft"
                  >
                    <div className="w-8 h-8 rounded-full bg-soft flex items-center justify-center shrink-0">
                      <span className="text-[12px] font-semibold text-primary">
                        {((p.first_name?.[0] ?? '') + (p.last_name?.[0] ?? '')).toUpperCase() || '?'}
                      </span>
                    </div>
                    <p className="flex-1 text-[13px] font-medium text-dark">{displayName(p)}</p>
                    {added.find(a => a.id === p.id) && (
                      <svg width="14" height="14" viewBox="0 0 24 24" fill="rgb(var(--color-primary))">
                        <path d="M9 16.17L4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41L9 16.17z" />
                      </svg>
                    )}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {added.length > 0 && (
        <button
          onClick={handleConfirm}
          disabled={saving}
          className="h-12 w-full bg-primary text-on-primary font-semibold text-[15px] rounded-full disabled:opacity-60"
        >
          {saving ? 'Envoi...' : `Envoyer ${added.length} invitation${added.length > 1 ? 's' : ''}`}
        </button>
      )}
    </BottomSheet>
  )
}

// ── Page principale ────────────────────────────────────────────────────────────
// Encart du jour sélectionné : juste les muscles ciblés par la séance faite ce jour-là
const MUSCLE_LABELS = { pectoraux: 'Pectoraux', biceps: 'Biceps', triceps: 'Triceps', dos: 'Dos', jambes: 'Jambes', epaules: 'Épaules', abdos: 'Abdos', cardio: 'Cardio' }

function SportDayCard({ muscles, onOpen }) {
  return (
    <button onClick={onOpen} className="relative overflow-hidden w-full mt-3 text-left rounded-[24px] border border-line bg-surface p-4 flex items-center gap-3.5">
      <div className="absolute inset-0 bg-aurora opacity-[0.08] pointer-events-none" />
      <div className="relative w-11 h-11 shrink-0 rounded-full bg-aurora flex items-center justify-center">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6.5 6.5v11M17.5 6.5v11M3.5 9v6M20.5 9v6M6.5 12h11" />
        </svg>
      </div>
      <div className="relative flex-1 min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Séance faite</p>
        <p className="mt-0.5 text-[15px] font-semibold tracking-tight text-dark truncate">
          {muscles.length ? muscles.map(m => MUSCLE_LABELS[m] ?? m).join(' · ') : 'Sport'}
        </p>
      </div>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="relative shrink-0"><path d="M9 18l6-6-6-6" /></svg>
    </button>
  )
}

// Carte d'un événement (thème Kaizen) : même famille que les cartes de l'accueil.
// Pastille ronde à la couleur de l'événement, kicker heure/période, titre, actions discrètes.
function EventCard({ e, color, partnerFirstName, onEdit, onDelete, activity, action }) {
  const theme = EVENT_COLORS.find(c => c.key === e.color)
  const themeLabel = theme && !['violet', 'green'].includes(theme.key) ? theme.label : null
  const when = [activity && 'Activité', themeLabel, e.start_time && e.start_time.slice(0, 5), e.end_date && fmtDateRange(e.event_date, e.end_date)].filter(Boolean).join(' · ')
  const badge = e.isMoment ? null : e.isMine && e.is_shared ? (partnerFirstName ? `${partnerFirstName} participe` : "Partagé") : !e.isMine && e.is_shared ? 'Je participe' : !e.isMine ? e.partnerName : null
  return (
    <div className="relative overflow-hidden rounded-[24px] border border-line bg-surface p-4 flex items-center gap-3.5">
      <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(120% 140% at 0% 50%, ${color.replace(/[\d.]+\)$/, '0.16)')}, transparent 60%)` }} />
      <div className="relative w-11 h-11 shrink-0 rounded-full flex items-center justify-center" style={{ background: color }}>
        <ThemeIcon icon={theme?.icon} size={20} />
      </div>
      <div className="relative flex-1 min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted truncate" style={activity ? { color: TL_COLOR.activite } : undefined}>{when || 'Toute la journée'}</p>
        <p className="mt-0.5 text-[15px] font-semibold tracking-tight text-dark leading-snug">{e.title}</p>
        {badge && <span className="inline-flex mt-1.5 h-6 px-2.5 items-center rounded-full bg-soft border border-line text-[11px] font-medium text-dark">{badge}</span>}
        {action && (
          <button onClick={action.onClick} style={{ minWidth: 0, minHeight: 0, color: TL_COLOR.activite, borderColor: TL_COLOR.activite + '66', background: TL_COLOR.activite + '18' }}
            className="mt-2 h-8 px-3 rounded-full border text-[12px] font-semibold inline-flex items-center gap-1.5">
            {action.plus && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>}
            {action.label}
          </button>
        )}
      </div>
      {e.isMine && !e.isMoment && (
        <div className="relative flex items-center gap-1 shrink-0">
          <button onClick={onEdit} aria-label="Modifier" style={{ minWidth: 0, minHeight: 0 }} className="w-9 h-9 rounded-full bg-elevated border border-line flex items-center justify-center">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
          </button>
          <button onClick={onDelete} aria-label="Supprimer" style={{ minWidth: 0, minHeight: 0 }} className="w-9 h-9 rounded-full bg-elevated border border-line flex items-center justify-center">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
      )}
    </div>
  )
}

// ─── Anniversaires (récurrence annuelle, table calendar_birthdays) ─────────
const BDAY_COLOR = '#F3A6C8'
const BDAY_COLOR_CC = '#c0707a'

function CakeIcon({ size = 20, color = '#000', strokeWidth = 2.2 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <path d="M4 21h16M5 21v-7a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v7" />
      <path d="M5 16.5c1.2 0 1.2 1 2.33 1s1.17-1 2.34-1 1.16 1 2.33 1 1.17-1 2.33-1 1.17 1 2.34 1 1.16-1 2.33-1" />
      <path d="M12 12V8.5M12 6.2c.8-.7.8-1.6 0-2.7-.8 1.1-.8 2 0 2.7z" />
    </svg>
  )
}

// Le 29 février tombe le 28 les années non bissextiles.
function birthdayDayIn(b, year) {
  const last = new Date(year, b.month, 0).getDate()
  return Math.min(b.day, last)
}

function BirthdayCard({ b, color, year, onEdit, onDelete }) {
  const age = b.birth_year ? year - b.birth_year : null
  return (
    <div className="relative overflow-hidden rounded-[24px] border border-line bg-surface p-4 flex items-center gap-3.5">
      <div className="absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(120% 140% at 0% 50%, ${color}2E, transparent 60%)` }} />
      <div className="relative w-11 h-11 shrink-0 rounded-full flex items-center justify-center" style={{ background: color }}>
        <CakeIcon size={20} color="#000" />
      </div>
      <div className="relative flex-1 min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted truncate">
          Anniversaire{age != null && age > 0 ? ` · ${age} an${age > 1 ? 's' : ''}` : ''}
        </p>
        <p className="mt-0.5 text-[15px] font-semibold tracking-tight text-dark leading-snug">{b.name}</p>
        {!b.isMine && b.partnerName && <span className="inline-flex mt-1.5 h-6 px-2.5 items-center rounded-full bg-soft border border-line text-[11px] font-medium text-dark">{b.partnerName}</span>}
      </div>
      {b.isMine && (
        <div className="relative flex items-center gap-1 shrink-0">
          <button onClick={onEdit} aria-label="Modifier" style={{ minWidth: 0, minHeight: 0 }} className="w-9 h-9 rounded-full bg-elevated border border-line flex items-center justify-center">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M12 20h9" /><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
          </button>
          <button onClick={onDelete} aria-label="Supprimer" style={{ minWidth: 0, minHeight: 0 }} className="w-9 h-9 rounded-full bg-elevated border border-line flex items-center justify-center">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
          </button>
        </div>
      )}
    </div>
  )
}

// Formulaire anniversaire (ajout ou modification) : nom, date, année connue ou non.
function BirthdayForm({ initial, defaultDate, userId, onDone }) {
  const pad = (n) => String(n).padStart(2, '0')
  const [name, setName] = useState(initial?.name ?? '')
  const [date, setDate] = useState(() => initial
    ? `${initial.birth_year ?? 2000}-${pad(initial.month)}-${pad(initial.day)}`
    : defaultDate)
  const [knowYear, setKnowYear] = useState(initial ? initial.birth_year != null : false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const save = async () => {
    if (!name.trim() || !date) return
    setError('')
    setSaving(true)
    const [y, m, d] = date.split('-').map(Number)
    const row = { name: name.trim(), day: d, month: m, birth_year: knowYear ? y : null }
    const { error } = initial
      ? await supabase.from('calendar_birthdays').update(row).eq('id', initial.id)
      : await supabase.from('calendar_birthdays').insert({ ...row, user_id: userId })
    setSaving(false)
    if (error) { setError('Impossible d’enregistrer. La table des anniversaires n’existe peut-être pas encore.'); return }
    onDone()
  }

  return (
    <>
      <TextField label="Prénom / nom" required value={name} onChange={e => setName(e.target.value)} placeholder="Ex : Léa" />
      <DateField label={knowYear ? 'Date de naissance' : 'Date (l’année n’est pas utilisée)'} value={date} onChange={e => setDate(e.target.value)} />
      <div className="flex items-center justify-between gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[13px] font-medium text-dark">Je connais l’année</p>
          <p className="text-[11px] text-muted mt-0.5">Pour afficher l’âge le jour J</p>
        </div>
        <div onClick={() => setKnowYear(v => !v)}
          className={`relative w-11 h-6 rounded-full cursor-pointer transition-colors shrink-0 ${knowYear ? 'bg-aurora' : 'bg-accent/40'}`}>
          <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${knowYear ? 'translate-x-5' : 'translate-x-0.5'}`} />
        </div>
      </div>
      <p className="text-[11px] text-accent -mt-1">Revient tous les ans à la même date.</p>
      {error && <p className="text-[12px] text-[#FF5A5F]">{error}</p>}
      <SubmitButton onClick={save} disabled={saving || !name.trim() || !date}>
        {saving ? 'Enregistrement...' : initial ? 'Enregistrer' : 'Ajouter'}
      </SubmitButton>
    </>
  )
}

// Type à ajouter : Activité (= événement du calendrier, avec thème), moments de la Timeline, anniversaire
const ADD_KINDS = [
  { key: 'event', tl: 'activite', label: 'Activité' },
  { key: 'film', tl: 'film', label: 'Film' },
  { key: 'serie', tl: 'serie', label: 'Série' },
  { key: 'jeu', tl: 'jeu', label: 'Jeu vidéo' },
  { key: 'livre', tl: 'livre', label: 'Livre' },
  { key: 'birthday', label: 'Anniversaire' },
]

function KindSwitch({ value, onChange }) {
  return (
    <div className="grid grid-cols-3 gap-1.5">
      {ADD_KINDS.map(k => {
        const color = k.tl ? TL_COLOR[k.tl] : BDAY_COLOR
        const on = value === k.key
        return (
          <button key={k.key} onClick={() => onChange(k.key)}
            style={{ minWidth: 0, minHeight: 0, color: on ? color : undefined, background: on ? color + '22' : undefined, borderColor: on ? color + '99' : undefined }}
            className={`h-[56px] rounded-[16px] border flex flex-col items-center justify-center gap-1 ${on ? '' : 'bg-soft border-line text-muted'}`}>
            {k.tl ? <KindIcon kind={k.tl} size={18} /> : <CakeIcon size={18} color="currentColor" strokeWidth={1.9} />}
            <span className={`text-[11px] font-semibold ${on ? 'text-dark' : ''}`}>{k.label}</span>
          </button>
        )
      })}
    </div>
  )
}

// Choix rapide d'un mois et d'une année (toucher « Mois Année » en haut)
function MonthPicker({ month, year, onClose, onPick, onToday }) {
  const [y, setY] = useState(year)
  const now = new Date()
  const NOMIN = { minWidth: 0, minHeight: 0 }
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center justify-between">
        <button onClick={() => setY(y - 1)} style={NOMIN} className="w-10 h-10 rounded-full bg-soft flex items-center justify-center" aria-label="Année précédente">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-dark))" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <p className="text-[22px] font-semibold tracking-tight text-dark">{y}</p>
        <button onClick={() => setY(y + 1)} style={NOMIN} className="w-10 h-10 rounded-full bg-soft flex items-center justify-center" aria-label="Année suivante">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-dark))" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      </div>
      <div className="grid grid-cols-3 gap-2">
        {MONTHS_FR.map((label, i) => {
          const selected = y === year && i === month
          const current = y === now.getFullYear() && i === now.getMonth()
          return (
            <button key={label} onClick={() => onPick(y, i)} style={NOMIN}
              className={`h-12 rounded-full text-[14px] font-semibold border ${selected ? 'bg-primary text-on-primary border-transparent' : current ? 'bg-soft text-dark border-line-strong' : 'bg-soft text-muted border-transparent'}`}>
              {label}
            </button>
          )
        })}
      </div>
      <button onClick={onToday} className="h-12 rounded-full bg-elevated border border-line-strong text-dark text-[14px] font-semibold">Aujourd’hui</button>
    </BottomSheet>
  )
}

export default function Calendar() {
  const { user } = useAuth()
  const profile = useProfile(user)
  const { theme } = useTheme()
  const isCottagecore = theme === 'cottagecore'

  const today = toDateStr(new Date())

  const [currentMonth, setCurrentMonth] = useState(() => {
    const d = new Date()
    return new Date(d.getFullYear(), d.getMonth(), 1)
  })
  const [selectedDay, setSelectedDay] = useState(today)
  const [events, setEvents] = useState([])
  const [sportDays, setSportDays] = useState({})
  const [sportDetails, setSportDetails] = useState({})
  const [timelineDays, setTimelineDays] = useState({}) // { date: [{ title, kind }] } moments de la Timeline
  const navigate = useNavigate()
  const [presentielDays, setPresentielDays] = useState(new Set())
  const [birthdays, setBirthdays] = useState([]) // anniversaires (tous, récurrence annuelle)
  const [addKind, setAddKind] = useState('event') // 'event' | 'birthday' dans la feuille d'ajout
  const [editingBirthday, setEditingBirthday] = useState(null)
  const [partnerProfiles, setPartnerProfiles] = useState([])
  const [momentView, setMomentView] = useState(null) // { mode: 'detail'|'edit', moment } activité ouverte depuis le panneau du jour
  const [showAddEvent, setShowAddEvent] = useState(false)
  const [showShare, setShowShare] = useState(false)

  // Form
  const [newTitle, setNewTitle] = useState('')
  const [newDate, setNewDate] = useState(today)
  const [newEndDate, setNewEndDate] = useState('')
  const [newTime, setNewTime] = useState('')
  const [newShared, setNewShared] = useState(false)
  const [newColor, setNewColor] = useState('violet')
  const [saving, setSaving] = useState(false)
  const [titleError, setTitleError] = useState('')
  const [editingEvent, setEditingEvent] = useState(null)

  const fetchPartners = useCallback(async () => {
    if (!user) return
    const { data: shareData } = await supabase
      .from('calendar_shares')
      .select('owner_id, shared_with_id')
      .or(`owner_id.eq.${user.id},shared_with_id.eq.${user.id}`)
      .eq('status', 'accepted')
    if (!shareData?.length) { setPartnerProfiles([]); return }
    const partnerIds = [...new Set(shareData.map(s => s.owner_id === user.id ? s.shared_with_id : s.owner_id))]
    const { data: profiles } = await supabase
      .from('profiles')
      .select('id, first_name, last_name, display_name')
      .in('id', partnerIds)
    setPartnerProfiles(profiles ?? [])
  }, [user])

  const fetchSportDates = useCallback(async () => {
    if (!user) return
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const first = `${year}-${String(month + 1).padStart(2, '0')}-01`
    const lastDay = new Date(year, month + 1, 0).getDate()
    const last = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
    const { data: sessions } = await supabase
      .from('sport_sessions')
      .select('id, session_date, name')
      .eq('user_id', user.id)
      .gte('session_date', first)
      .lte('session_date', last)
    if (!sessions?.length) { setSportDays({}); setSportDetails({}); return }
    const sessionIds = sessions.map(s => s.id)
    const { data: exercises } = await supabase
      .from('sport_exercises')
      .select('session_id, type, muscle, sport_sets(id)')
      .in('session_id', sessionIds)
    const byDate = {}
    const details = {}
    for (const s of sessions) {
      const exos = (exercises ?? []).filter(e => e.session_id === s.id)
      // Icône seulement si la séance est finie : chaque exercice a au moins une série
      if (exos.length === 0 || exos.some(e => !(e.sport_sets ?? []).length)) continue
      const hasCardio = exos.some(e => e.type === 'cardio')
      byDate[s.session_date] = hasCardio ? 'cardio' : 'strength'
      // Détail pour l'encart « Séance de sport » du jour sélectionné
      details[s.session_date] = [...new Set(exos.map(e => e.type === 'cardio' ? 'cardio' : e.muscle).filter(Boolean))]
    }
    setSportDays(byDate)
    setSportDetails(details)
  }, [user, currentMonth])

  const fetchPresentiel = useCallback(async () => {
    if (!user) return
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const first = `${year}-${String(month + 1).padStart(2, '0')}-01`
    const lastDay = new Date(year, month + 1, 0).getDate()
    const last = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`
    const { data } = await supabase
      .from('presentiel_days')
      .select('day_date')
      .eq('user_id', user.id)
      .gte('day_date', first)
      .lte('day_date', last)
    setPresentielDays(new Set((data ?? []).map(d => d.day_date)))
  }, [user, currentMonth])

  // Moments de la Timeline (les miens + partagés avec moi) : petit repère discret sur le jour
  const fetchTimeline = useCallback(async () => {
    if (!user) return
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const first = `${year}-${String(month + 1).padStart(2, '0')}-01`
    const last = `${year}-${String(month + 1).padStart(2, '0')}-${String(new Date(year, month + 1, 0).getDate()).padStart(2, '0')}`
    const { data, error } = await supabase
      .from('timeline_moments')
      .select('*')
      .gte('moment_date', first)
      .lte('moment_date', last)
    if (error) { setTimelineDays({}); return } // table pas encore créée
    const by = {}
    for (const m of data ?? []) (by[m.moment_date] ??= []).push(m)
    setTimelineDays(by)
  }, [user, currentMonth])

  const fetchBirthdays = useCallback(async () => {
    if (!user) return
    const { data, error } = await supabase.from('calendar_birthdays').select('id, user_id, name, day, month, birth_year')
    if (error) { setBirthdays([]); return } // table pas encore créée
    const theirIds = [...new Set((data ?? []).filter(b => b.user_id !== user.id).map(b => b.user_id))]
    let names = {}
    if (theirIds.length) {
      const { data: profiles } = await supabase.from('profiles').select('id, first_name, display_name').in('id', theirIds)
      names = Object.fromEntries((profiles ?? []).map(p => [p.id, p.first_name || p.display_name || 'Partenaire']))
    }
    setBirthdays((data ?? []).map(b => ({ ...b, isMine: b.user_id === user.id, partnerName: names[b.user_id] ?? null })))
  }, [user])

  const handleDeleteBirthday = async (id) => {
    setBirthdays(bs => bs.filter(b => b.id !== id))
    await supabase.from('calendar_birthdays').delete().eq('id', id)
  }

  const togglePresentiel = async (ds) => {
    if (presentielDays.has(ds)) {
      setPresentielDays(prev => { const s = new Set(prev); s.delete(ds); return s })
      await supabase.from('presentiel_days').delete().eq('user_id', user.id).eq('day_date', ds)
    } else {
      setPresentielDays(prev => new Set([...prev, ds]))
      await supabase.from('presentiel_days').upsert({ user_id: user.id, day_date: ds }, { onConflict: 'user_id,day_date' })
    }
  }

  const fetchEvents = useCallback(async () => {
    if (!user) return
    const year = currentMonth.getFullYear()
    const month = currentMonth.getMonth()
    const first = `${year}-${String(month + 1).padStart(2, '0')}-01`
    const lastDay = new Date(year, month + 1, 0).getDate()
    const last = `${year}-${String(month + 1).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`

    const { data } = await supabase
      .from('calendar_events')
      .select('id, user_id, title, event_date, end_date, start_time, is_shared, color')
      .lte('event_date', last)
      .or(`end_date.gte.${first},and(end_date.is.null,event_date.gte.${first})`)

    if (!data) return

    const theirIds = [...new Set(data.filter(e => e.user_id !== user.id).map(e => e.user_id))]
    let profileMap = {}
    if (theirIds.length) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id, first_name, display_name')
        .in('id', theirIds)
      profileMap = Object.fromEntries((profiles ?? []).map(p => [p.id, p]))
    }

    setEvents(data.map(e => ({
      ...e,
      isMine: e.user_id === user.id,
      partnerName: e.user_id !== user.id
        ? (profileMap[e.user_id]?.first_name || profileMap[e.user_id]?.display_name || 'Partenaire')
        : null,
    })))
  }, [user, currentMonth])

  useEffect(() => {
    fetchPartners()
    fetchEvents()
    fetchSportDates()
    fetchPresentiel()
    fetchTimeline()
    fetchBirthdays()
  }, [fetchPartners, fetchEvents, fetchSportDates, fetchPresentiel, fetchTimeline, fetchBirthdays])

  useEffect(() => {
    if (!user) return
    const ch = supabase.channel(`cal:${user.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_events' }, fetchEvents)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_birthdays' }, fetchBirthdays)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'calendar_shares' }, () => {
        fetchPartners()
        fetchEvents()
      })
      .subscribe()
    return () => supabase.removeChannel(ch)
  }, [user, fetchEvents, fetchPartners, fetchBirthdays])

  // Calcul grille
  const year = currentMonth.getFullYear()
  const month = currentMonth.getMonth()
  const firstWeekday = weekday(new Date(year, month, 1))
  const daysInMonth = new Date(year, month + 1, 0).getDate()
  const cells = []
  for (let i = 0; i < firstWeekday; i++) cells.push(null)
  for (let d = 1; d <= daysInMonth; d++) cells.push(d)
  while (cells.length % 7 !== 0) cells.push(null)

  // Découpage en semaines pour le rendu des barres multi-jours
  const weeks = useMemo(() => {
    const w = []
    for (let i = 0; i < cells.length; i += 7) w.push(cells.slice(i, i + 7))
    return w
  }, [cells.length, year, month, firstWeekday, daysInMonth]) // eslint-disable-line react-hooks/exhaustive-deps

  // Barres d'événements pré-calculées par semaine
  // Fusion Timeline : les activités de la Timeline s'affichent comme des événements (barre sous la date).
  // Une activité créée depuis un événement passé (même titre + même date) n'est pas doublée : l'événement suffit.
  const calEvents = useMemo(() => {
    const evKeys = new Set(events.map(e => momentKey(e.title, e.event_date)))
    const acts = Object.values(timelineDays).flat()
      .filter(m => m.kind === 'activite' && !evKeys.has(momentKey(m.title, m.moment_date)))
      .map(m => ({ id: 'tl-' + m.id, momentId: m.id, isMoment: true, title: m.title, event_date: m.moment_date, end_date: null, start_time: null, color: 'violet', isMine: true, is_shared: false }))
    return [...events, ...acts]
  }, [events, timelineDays])

  const allBarsPerWeek = useMemo(() => {
    const ds = (d) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
    return weeks.map(week => {
      const firstNonNullIdx = week.findIndex(d => d !== null)
      const lastNonNullIdx = 6 - [...week].reverse().findIndex(d => d !== null)
      if (firstNonNullIdx < 0) return []
      const weekFirstDs = ds(week[firstNonNullIdx])
      const weekLastDs = lastNonNullIdx <= 6 ? ds(week[lastNonNullIdx]) : null
      if (!weekLastDs) return []
      return calEvents
        .filter(e => {
          const endDs = e.end_date ?? e.event_date
          return e.event_date <= weekLastDs && endDs >= weekFirstDs
        })
        .map(e => {
          const endDs = e.end_date ?? e.event_date
          const startsInWeek = e.event_date >= weekFirstDs
          const endsInWeek = endDs <= weekLastDs
          const startCol = startsInWeek
            ? week.findIndex(d => d !== null && ds(d) === e.event_date)
            : firstNonNullIdx
          const endCol = endsInWeek
            ? week.findIndex(d => d !== null && ds(d) === endDs)
            : lastNonNullIdx
          return { ...e, startCol: Math.max(0, startCol), endCol: Math.min(6, endCol), startsInWeek, endsInWeek }
        })
        .reduce((acc, e) => {
          // Assigner la première lane où l'event ne chevauche pas
          const lane = acc.reduce((minLane, other) => {
            if (other.lane === minLane && other.endCol >= e.startCol && other.startCol <= e.endCol) return minLane + 1
            return minLane
          }, 0)
          acc.push({ ...e, lane })
          return acc
        }, [])
    })
  }, [calEvents, weeks, year, month])

  const [showMonthPicker, setShowMonthPicker] = useState(false)
  const [slideDir, setSlideDir] = useState(0) // -1 mois précédent, 1 mois suivant : sens de l'animation de la grille
  const prevMonth = () => { setSlideDir(-1); setCurrentMonth(new Date(year, month - 1, 1)) }
  const nextMonth = () => { setSlideDir(1); setCurrentMonth(new Date(year, month + 1, 1)) }

  // Swipe horizontal sur la grille pour changer de mois (le scroll vertical reste libre)
  const swipeRef = useRef(null)
  const onSwipeStart = (e) => { const t = e.touches[0]; swipeRef.current = { x: t.clientX, y: t.clientY } }
  const onSwipeEnd = (e) => {
    const s0 = swipeRef.current; swipeRef.current = null
    if (!s0) return
    const t = e.changedTouches[0]
    const dx = t.clientX - s0.x, dy = t.clientY - s0.y
    if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return
    if (dx < 0) nextMonth(); else prevMonth()
  }

  // Anniversaires du mois affiché : { 'YYYY-MM-DD': [b] }
  const birthdayDays = useMemo(() => {
    const by = {}
    for (const b of birthdays) {
      if (b.month !== month + 1) continue
      const ds = `${year}-${String(month + 1).padStart(2, '0')}-${String(birthdayDayIn(b, year)).padStart(2, '0')}`
      ;(by[ds] ??= []).push(b)
    }
    return by
  }, [birthdays, year, month])

  const dayStr = (d) => `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`

  const eventCoversDay = (e, ds) =>
    e.event_date <= ds && (e.end_date ? e.end_date >= ds : e.event_date === ds)

  const eventsForDay = (d) => {
    const ds = dayStr(d)
    return calEvents.filter(e => eventCoversDay(e, ds))
  }

  // Fusion avec la Timeline : un événement passé devient une activité (à compléter, ou déjà complétée → voir).
  const momentByKey = Object.fromEntries(Object.values(timelineDays).flat().map(m => [momentKey(m.title, m.moment_date), m]))
  const isActivity = (e) => e.isMoment || (isPastEvent(e, today) && (e.isMine || e.is_shared))
  // Moment affiché pour une activité : le vrai moment de la Timeline, sinon un moment « à compléter » tiré de l'événement
  const momentFor = (e) => {
    const m = e.isMoment
      ? Object.values(timelineDays).flat().find(x => x.id === e.momentId)
      : momentByKey[momentKey(e.title, e.event_date)]
    return m ?? { id: 'ev-' + e.id, fromEvent: e, kind: 'activite', title: e.title, moment_date: e.event_date, user_id: user?.id, shared_with: [] }
  }
  const selectedEvents = selectedDay
    ? calEvents
        .filter(e => eventCoversDay(e, selectedDay))
        .sort((a, b) => (a.start_time ?? '99:99').localeCompare(b.start_time ?? '99:99'))
    : []

  // Ligne « Timeline » du jour : films, séries, jeux, livres (les activités sont des cartes)
  const tlLine = (selectedDay && timelineDays[selectedDay]?.filter(m => m.kind !== 'activite')) || []

  const handleDayTap = (d) => {
    const ds = dayStr(d)
    setSelectedDay(prev => prev === ds ? null : ds)
  }

  const openAddEvent = () => {
    setNewTitle('')
    setNewDate(selectedDay ?? today)
    setNewEndDate('')
    setNewTime('')
    setNewShared(false)
    setNewColor('violet')
    setTitleError('')
    setAddKind('event')
    setShowAddEvent(true)
  }

  const handleAddEvent = async () => {
    if (!newTitle.trim()) { setTitleError('Le titre est requis'); return }
    setSaving(true)
    await supabase.from('calendar_events').insert({
      user_id: user.id,
      title: newTitle.trim(),
      event_date: newDate,
      end_date: (newEndDate && newEndDate > newDate) ? newEndDate : null,
      start_time: newTime || null,
      is_shared: newShared,
      color: newColor,
    })
    if (newShared) await notifyPartner(newTitle.trim(), newDate)
    await fetchEvents()
    setSaving(false)
    setShowAddEvent(false)
  }

  const openEditEvent = (e) => {
    setEditingEvent(e)
    setNewTitle(e.title)
    setNewDate(e.event_date)
    setNewEndDate(e.end_date ?? '')
    setNewTime(e.start_time ? e.start_time.slice(0, 5) : '')
    setNewShared(e.is_shared)
    setNewColor(e.color ?? 'violet')
    setTitleError('')
  }

  const handleSaveEvent = async () => {
    if (!newTitle.trim()) { setTitleError('Le titre est requis'); return }
    setSaving(true)
    await supabase.from('calendar_events').update({
      title: newTitle.trim(),
      event_date: newDate,
      end_date: (newEndDate && newEndDate > newDate) ? newEndDate : null,
      start_time: newTime || null,
      is_shared: newShared,
      color: newColor,
    }).eq('id', editingEvent.id)
    if (newShared) await notifyPartner(newTitle.trim(), newDate, true)
    await fetchEvents()
    setSaving(false)
    setEditingEvent(null)
  }

  const handleDeleteEvent = async (id) => {
    setEvents(prev => prev.filter(e => e.id !== id))
    await supabase.from('calendar_events').delete().eq('id', id)
  }

  const tlProfiles = Object.fromEntries(partnerProfiles.map(p => [p.id, p]))
  const hasPartner = partnerProfiles.length > 0
  const partnerFirstName = partnerProfiles[0]?.first_name || partnerProfiles[0]?.display_name || ''
  const partnerUserId = partnerProfiles[0]?.id ?? null

  const myName = profile?.first_name || profile?.display_name || 'Quelqu\'un'

  const notifyPartner = useCallback(async (title, eventDate, isEdit = false) => {
    if (!partnerUserId) return
    const dateLabel = new Date(eventDate + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
    const message = isEdit
      ? `${myName} a modifié un événement auquel tu participes : "${title}" le ${dateLabel}`
      : `${myName} t'a invité à participer à "${title}" le ${dateLabel}`
    await supabase.from('notifications').insert({
      user_id: partnerUserId,
      type: 'calendar_event_shared',
      message,
      read: false,
    })
  }, [partnerUserId, myName])

  const shareChip = (
    <button
      onClick={() => setShowShare(true)} aria-label="Partager le calendrier" style={{ minWidth: 0, minHeight: 0 }}
      className="w-9 h-9 rounded-full bg-surface border border-line-strong flex items-center justify-center"
    >
      <svg width="17" height="17" viewBox="0 0 24 24" fill="rgb(var(--color-dark))">
        <path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z" />
      </svg>
    </button>
  )

  const selectedDayLabel = selectedDay
    ? new Date(selectedDay + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
    : null

  return (
    <div className="relative min-h-dvh bg-base overflow-hidden">
      {/* Blobs décoratifs */}
      <div className="absolute -top-10 -left-10 w-72 h-72 rounded-full bg-[#c4b5fd] opacity-20 blur-3xl blob pointer-events-none" />
      <div className="absolute top-40 -right-16 w-64 h-64 rounded-full bg-[#a5f3fc] opacity-15 blur-3xl blob pointer-events-none" />

      <AppHeader title={<AgendaSwitch current="/calendar" />} right={shareChip} />

      {showMonthPicker && (
        <MonthPicker month={month} year={year} onClose={() => setShowMonthPicker(false)}
          onPick={(y, m) => { setCurrentMonth(new Date(y, m, 1)); setShowMonthPicker(false) }}
          onToday={() => { const t = new Date(); setCurrentMonth(new Date(t.getFullYear(), t.getMonth(), 1)); setSelectedDay(today); setShowMonthPicker(false) }} />
      )}

      <div className="pt-[76px]">
        {/* Navigation mois */}
        <div className="sticky top-[76px] z-20 bg-base/90 backdrop-blur-sm px-4 py-2 flex items-center justify-between border-b border-line">
          <button onClick={prevMonth} className="w-8 h-8 flex items-center justify-center" style={{ minWidth:0, minHeight:0 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-muted))">
              <path d="M15.41 16.59L10.83 12l4.58-4.59L14 6l-6 6 6 6z"/>
            </svg>
          </button>
          <button onClick={() => setShowMonthPicker(true)} style={{ minWidth: 0, minHeight: 0 }}
            className="h-8 px-3 rounded-full flex items-center gap-1.5 text-[15px] font-semibold text-dark capitalize active:bg-soft">
            {MONTHS_FR[month]} {year}
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6" /></svg>
          </button>
          <button onClick={nextMonth} className="w-8 h-8 flex items-center justify-center" style={{ minWidth:0, minHeight:0 }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-muted))">
              <path d="M8.59 16.59L13.17 12 8.59 7.41 10 6l6 6-6 6z"/>
            </svg>
          </button>
        </div>

        {/* Grille calendrier (swipe gauche/droite = mois suivant/précédent) */}
        <div className="px-3 pt-3" onTouchStart={onSwipeStart} onTouchEnd={onSwipeEnd}>
          <div key={`${year}-${month}`} className={slideDir > 0 ? 'cal-slide-next' : slideDir < 0 ? 'cal-slide-prev' : ''}>
          {/* En-têtes jours */}
          <div className="grid grid-cols-7 mb-1">
            {DAYS_FR.map((d, i) => (
              <div key={i} className="text-center text-[11px] font-semibold text-muted py-1">{d}</div>
            ))}
          </div>

          {/* Semaines */}
          {weeks.map((week, weekIdx) => {
            const firstNonNullIdx = week.findIndex(d => d !== null)
            const allBars = allBarsPerWeek[weekIdx] ?? []

            return (
              <div key={weekIdx}>
                {/* Numéros de jours */}
                <div className="grid grid-cols-7">
                  {week.map((d, di) => {
                    if (!d) return <div key={di} />
                    const ds = dayStr(d)
                    const isSelected = selectedDay === ds
                    const isToday = ds === today
                    const sportType = sportDays[ds]
                    const isPresent = presentielDays.has(ds)
                    const hasBday = !!birthdayDays[ds]
                    return (
                      <div key={di} className="flex flex-col items-center py-1 cursor-pointer" onClick={() => handleDayTap(d)}>
                        <div className={`relative w-8 h-8 flex items-center justify-center rounded-full transition-colors
                          ${isSelected ? 'bg-primary' : isToday ? 'border border-primary' : 'active:bg-soft'}`}
                        >
                          {sportType && (
                            <div className="absolute inset-0 flex items-center justify-center pointer-events-none" style={{ opacity: 0.45 }}>
                              {sportType === 'cardio' ? (
                                <svg width="22" height="22" viewBox="0 0 24 24" fill={isSelected ? 'rgb(var(--color-on-primary))' : isCottagecore ? '#a36252' : 'rgb(var(--color-primary))'}>
                                  <path d="M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z"/>
                                </svg>
                              ) : (
                                <svg width="22" height="22" viewBox="0 0 24 24" fill={isSelected ? 'rgb(var(--color-on-primary))' : isCottagecore ? '#a36252' : 'rgb(var(--color-primary))'}>
                                  <path d="M20.57 14.86L22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29l-1.43-1.43z"/>
                                </svg>
                              )}
                            </div>
                          )}
                          <span className={`relative text-[13px] font-medium leading-none ${isSelected ? 'text-on-primary' : 'text-dark'}`}>
                            {d}
                          </span>
                          {hasBday && (
                            <div className="absolute -top-1 -left-1 w-[13px] h-[13px] rounded-full flex items-center justify-center pointer-events-none"
                              style={{ background: isCottagecore ? BDAY_COLOR_CC : BDAY_COLOR, boxShadow: '0 0 0 1.5px rgb(var(--color-base))' }}>
                              <CakeIcon size={9} strokeWidth={2.8} color="#000" />
                            </div>
                          )}
                          {isPresent && (
                            <div className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full pointer-events-none"
                              style={{ background: isSelected ? 'rgb(var(--color-on-primary) / 0.7)' : isCottagecore ? 'rgba(163,98,82,0.5)' : 'rgb(var(--color-primary) / 0.45)' }}
                            />
                          )}
                        </div>
                        </div>
                    )
                  })}
                </div>

                {/* Barres (tous les events) — hauteur min 20px même sans event */}
                <div className="relative mb-1" style={{ height: Math.max(1, Math.max(...allBars.map(e => e.lane), -1) + 1) * 20 }}>
                    {allBars.map((e) => {
                      const endDs = e.end_date ?? e.event_date
                      return (
                        <div
                          key={e.id}
                          className="absolute h-5 flex items-center cursor-pointer overflow-hidden"
                          style={{
                            top: e.lane * 20,
                            left: `calc(${e.startCol} / 7 * 100% + ${e.startsInWeek ? 3 : 0}px)`,
                            right: `calc((6 - ${e.endCol}) / 7 * 100% + ${e.endsInWeek ? 3 : 0}px)`,
                          }}
                          onClick={() => {
                            const d = week.find(d => d !== null && dayStr(d) >= e.event_date && dayStr(d) <= endDs)
                            if (d) handleDayTap(d)
                          }}
                        >
                          <div
                            className="h-[16px] w-full flex items-center justify-center px-1 overflow-hidden"
                            style={{
                              background: getEventColor(e.color, e.isMine, isCottagecore).bar,
                              borderRadius: `${e.startsInWeek ? 4 : 0}px ${e.endsInWeek ? 4 : 0}px ${e.endsInWeek ? 4 : 0}px ${e.startsInWeek ? 4 : 0}px`,
                            }}
                          >
                            <span className="text-[10px] font-semibold truncate leading-none"
                              style={{ color: getEventColor(e.color, e.isMine, isCottagecore).text }}>
                              {e.title}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                </div>
              </div>
            )
          })}
          </div>
        </div>

        {/* Panel événements du jour sélectionné */}
        {selectedDay && (
          <div className="px-4 pt-4 pb-32">
            <div className="flex items-center justify-between mb-3">
              <p className="text-[13px] font-semibold text-dark capitalize">{selectedDayLabel}</p>
              <div onClick={() => togglePresentiel(selectedDay)} className="flex items-center gap-1.5 cursor-pointer">
                <svg width="13" height="13" viewBox="0 0 24 24"
                  fill={presentielDays.has(selectedDay) ? (isCottagecore ? '#a36252' : 'rgb(var(--color-primary))') : 'none'}
                  stroke={isCottagecore ? '#a36252' : 'rgb(var(--color-primary))'}
                  strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"
                  style={{ opacity: presentielDays.has(selectedDay) ? 1 : 0.4 }}
                >
                  <path d="M3 9l9-7 9 7v11a2 2 0 01-2 2H5a2 2 0 01-2-2z"/>
                  <polyline points="9 22 9 12 15 12 15 22"/>
                </svg>
                <span className="text-[11px] font-medium"
                  style={{ color: isCottagecore ? '#a36252' : 'rgb(var(--color-primary))', opacity: presentielDays.has(selectedDay) ? 1 : 0.4 }}>
                  Présentiel
                </span>
              </div>
            </div>

            {birthdayDays[selectedDay]?.length > 0 && (
              <div className="flex flex-col gap-3 mb-3">
                {birthdayDays[selectedDay].map(b => (
                  <BirthdayCard key={b.id} b={b} year={year} color={isCottagecore ? BDAY_COLOR_CC : BDAY_COLOR}
                    onEdit={() => setEditingBirthday(b)} onDelete={() => handleDeleteBirthday(b.id)} />
                ))}
              </div>
            )}

            {selectedEvents.length === 0 && !birthdayDays[selectedDay]?.length && (
              <EmptyState kicker="Journée libre" title="Aucun événement" className="mt-2" />
            )}

            {tlLine?.length > 0 && (
              <button onClick={() => navigate('/timeline')} style={{ minWidth: 0, minHeight: 0 }}
                className={`${birthdayDays[selectedDay]?.length ? '' : 'mt-3'} w-full flex items-center gap-2 px-1 text-left text-[12px] text-muted`}>
                <span className="shrink-0 uppercase tracking-[0.12em] text-[10px] font-medium leading-none">Timeline</span>
                <span className="flex-1 min-w-0 flex items-center gap-x-2 overflow-hidden">
                  {tlLine.map(m => (
                    <span key={m.id} className="flex items-center gap-1.5 min-w-0 shrink-0 last:shrink">
                      <span className="w-[6px] h-[6px] rounded-full shrink-0" style={{ background: TL_COLOR[m.kind] }} />
                      <span className="truncate leading-none">{m.title}</span>
                    </span>
                  ))}
                </span>
              </button>
            )}

            {sportDetails[selectedDay] && (
              <SportDayCard muscles={sportDetails[selectedDay]} onOpen={() => navigate('/sport')} />
            )}

            {selectedEvents.length > 0 && (
              <div className={`flex flex-col gap-3 ${tlLine?.length || sportDetails[selectedDay] ? 'mt-3' : ''}`}>
                {selectedEvents.map((e) => {
                  // Activité (événement passé ou activité de la Timeline) : même carte que dans la Timeline
                  if (isActivity(e)) {
                    const m = momentFor(e)
                    return (
                      <MomentCard key={e.id} m={m} mine={m.user_id === user?.id} profiles={tlProfiles} noDot
                        onOpen={() => setMomentView({ mode: m.fromEvent ? 'edit' : 'detail', moment: m })} />
                    )
                  }
                  if (!isCottagecore) return (
                    <EventCard key={e.id} e={e} color={getEventColor(e.color, e.isMine, false).bar} partnerFirstName={partnerFirstName}
                      onEdit={() => openEditEvent(e)} onDelete={() => handleDeleteEvent(e.id)} />
                  )
                  const decoIdx = parseInt(String(e.id).replace(/-/g, '').slice(-2), 16) % 4
                  return (
                    <div
                      key={e.id}
                      className={`relative rounded-[16px] px-4 py-3 border ${isCottagecore ? 'cc-border' : 'border-line'}`}
                      style={{ background: getEventColor(e.color, e.isMine, isCottagecore).card }}
                    >
                      {isCottagecore && EVENT_DECOS[decoIdx]}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 flex-wrap">
                            <p className="text-[14px] font-semibold text-dark leading-snug">{e.title}</p>
                            {/* Mon event avec partenaire qui participe */}
                            {e.isMine && e.is_shared && (
                              <span
                                className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 text-[#d97706]"
                                style={{ background: 'rgba(251,191,36,0.3)' }}
                              >
                                {partnerFirstName} participe
                              </span>
                            )}
                            {/* Event du partenaire où je participe */}
                            {!e.isMine && e.is_shared && (
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-primary/10 text-primary shrink-0">
                                Je participe
                              </span>
                            )}
                            {/* Event du partenaire sans participation */}
                            {!e.isMine && !e.is_shared && (
                              <span
                                className="text-[10px] font-semibold px-2 py-0.5 rounded-full shrink-0 text-[#d97706]"
                                style={{ background: 'rgba(251,191,36,0.3)' }}
                              >
                                {e.partnerName}
                              </span>
                            )}
                          </div>
                          {(e.end_date || e.start_time) && (
                            <p className="text-[12px] text-muted mt-0.5">
                              {e.end_date && fmtDateRange(e.event_date, e.end_date)}
                              {e.end_date && e.start_time && ' · '}
                              {e.start_time && e.start_time.slice(0, 5)}
                            </p>
                          )}
                        </div>
                        {e.isMine && !e.isMoment && (
                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              onClick={() => openEditEvent(e)}
                              style={{ minWidth: 0, minHeight: 0 }}
                              className="w-6 h-6 flex items-center justify-center shrink-0"
                            >
                              <svg width="17" height="17" viewBox="0 0 24 24" fill="rgb(var(--color-accent))">
                                <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                              </svg>
                            </button>
                            <button
                              onClick={() => handleDeleteEvent(e.id)}
                              style={{ minWidth: 0, minHeight: 0 }}
                              className="w-6 h-6 flex items-center justify-center shrink-0"
                            >
                              <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                                <path d="M18 6L6 18M6 6l12 12" stroke="rgb(var(--color-accent))" strokeWidth="2" strokeLinecap="round"/>
                              </svg>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bouton fixe */}
      <div className="fixed bottom-4 left-4 right-4 z-10" style={{ height: 48 }}>
        <button
          onClick={openAddEvent}
          className={`w-full h-full bg-primary text-on-primary font-semibold text-[15px] rounded-full ${isCottagecore ? 'cc-border border-2' : ''}`}
        >
          Ajouter
        </button>
        {isCottagecore && <>
          <Mushroom width={26} rotate={-15} style={{ position:'absolute', left:-7, top:-12, zIndex:11, pointerEvents:'none' }} />
          <LeafSmall width={12} rotate={40} style={{ position:'absolute', left:18, top:-7, zIndex:11, pointerEvents:'none' }} />
          <Flower width={17} rotate={-25} style={{ position:'absolute', left:'40%', top:-11, zIndex:11, pointerEvents:'none' }} />
          <LeafBig width={22} rotate={15} style={{ position:'absolute', right:-6, top:-10, zIndex:11, pointerEvents:'none' }} />
          <LeafSmall width={13} rotate={50} style={{ position:'absolute', left:'54%', bottom:-7, zIndex:11, pointerEvents:'none' }} />
          <Flower width={14} rotate={-40} style={{ position:'absolute', right:16, bottom:-6, zIndex:11, pointerEvents:'none' }} />
        </>}
      </div>

      {momentView?.mode === 'detail' && (
        <MomentDetail m={momentView.moment} mine={momentView.moment.user_id === user?.id} profiles={tlProfiles}
          onClose={() => setMomentView(null)} onEdit={() => setMomentView({ mode: 'edit', moment: momentView.moment })} />
      )}
      {momentView?.mode === 'edit' && (
        <MomentSheet user={user} me={profile} moment={momentView.moment} profiles={tlProfiles}
          onClose={() => setMomentView(null)} onSaved={() => { setMomentView(null); fetchTimeline() }} />
      )}

      {/* BottomSheet : Ajouter un événement */}
      {showAddEvent && (
        <BottomSheet onClose={() => setShowAddEvent(false)}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] tracking-tight font-semibold text-dark">Ajouter</h2>
          </div>

          <KindSwitch value={addKind} onChange={setAddKind} />

          {['film', 'serie', 'jeu', 'livre'].includes(addKind) ? (
            // Film, série, jeu, livre → Timeline. Une activité se crée comme événement (avec son thème).
            <MomentSheet key={addKind} embedded user={user} me={profile} moment={{ kind: addKind, moment_date: selectedDay ?? today, user_id: user?.id }}
              kinds={TL_KINDS.filter(k => k.key === addKind)}
              onClose={() => setShowAddEvent(false)} onSaved={() => { setShowAddEvent(false); fetchTimeline() }} />
          ) : addKind === 'birthday' ? (
            <BirthdayForm defaultDate={selectedDay ?? today} userId={user?.id}
              onDone={() => { setShowAddEvent(false); fetchBirthdays() }} />
          ) : <>

          <TextField
            label="Titre"
            required
            value={newTitle}
            onChange={e => { setNewTitle(e.target.value); if (titleError) setTitleError('') }}
            placeholder="Ex : Concert, RDV médecin…"
            error={titleError}
          />

          <ThemePicker value={newColor} onChange={setNewColor} isCottagecore={isCottagecore} />

          <div className="flex gap-3">
            <div className="flex-1 min-w-0">
              <DateField
                label="Date de début"
                value={newDate}
                onChange={e => setNewDate(e.target.value)}
              />
            </div>
            <div className="flex-1 min-w-0">
              <DateField
                label="Date de fin"
                value={newEndDate}
                onChange={e => setNewEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-muted">Heure (optionnelle)</label>
            <input
              type="time"
              value={newTime}
              onChange={e => setNewTime(e.target.value)}
              className="h-12 bg-soft rounded-[12px] px-3 text-[14px] text-dark outline-none"
            />
          </div>

          {hasPartner && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium text-dark">{partnerFirstName} participe</p>
                <p className="text-[11px] text-muted mt-0.5">L'événement apparaît différemment pour {partnerFirstName}</p>
              </div>
              <div
                onClick={() => setNewShared(v => !v)}
                className={`relative w-11 h-6 rounded-full cursor-pointer transition-colors shrink-0 ${newShared ? 'bg-aurora' : 'bg-accent/40'}`}
              >
                <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${newShared ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </div>
            </div>
          )}

          <SubmitButton onClick={handleAddEvent} disabled={saving || !newTitle.trim()}>
            {saving ? 'Ajout...' : 'Ajouter'}
          </SubmitButton>
          </>}
        </BottomSheet>
      )}

      {/* BottomSheet : Modifier un événement */}
      {editingEvent && (
        <BottomSheet onClose={() => setEditingEvent(null)}>
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-[17px] tracking-tight font-semibold text-dark">Modifier l'événement</h2>
          </div>

          <TextField
            label="Titre"
            required
            value={newTitle}
            onChange={e => { setNewTitle(e.target.value); if (titleError) setTitleError('') }}
            placeholder="Ex : Concert, RDV médecin…"
            error={titleError}
          />

          <ThemePicker value={newColor} onChange={setNewColor} isCottagecore={isCottagecore} />

          <div className="flex gap-3">
            <div className="flex-1 min-w-0">
              <DateField
                label="Date de début"
                value={newDate}
                onChange={e => setNewDate(e.target.value)}
              />
            </div>
            <div className="flex-1 min-w-0">
              <DateField
                label="Date de fin"
                value={newEndDate}
                onChange={e => setNewEndDate(e.target.value)}
              />
            </div>
          </div>

          <div className="flex flex-col gap-1">
            <label className="text-[12px] font-medium text-muted">Heure (optionnelle)</label>
            <input
              type="time"
              value={newTime}
              onChange={e => setNewTime(e.target.value)}
              className="h-12 bg-soft rounded-[12px] px-3 text-[14px] text-dark outline-none"
            />
          </div>

          {hasPartner && (
            <div className="flex items-center justify-between gap-3">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-medium text-dark">{partnerFirstName} participe</p>
                <p className="text-[11px] text-muted mt-0.5">L'événement apparaît différemment pour {partnerFirstName}</p>
              </div>
              <div
                onClick={() => setNewShared(v => !v)}
                className={`relative w-11 h-6 rounded-full cursor-pointer transition-colors shrink-0 ${newShared ? 'bg-aurora' : 'bg-accent/40'}`}
              >
                <div className={`absolute top-0.5 w-5 h-5 bg-white rounded-full shadow transition-transform ${newShared ? 'translate-x-5' : 'translate-x-0.5'}`} />
              </div>
            </div>
          )}

          <SubmitButton onClick={handleSaveEvent} disabled={saving || !newTitle.trim()}>
            {saving ? 'Enregistrement...' : 'Enregistrer'}
          </SubmitButton>
        </BottomSheet>
      )}

      {/* BottomSheet : Modifier un anniversaire */}
      {editingBirthday && (
        <BottomSheet onClose={() => setEditingBirthday(null)}>
          <h2 className="text-[17px] tracking-tight font-semibold text-dark">Modifier l’anniversaire</h2>
          <BirthdayForm initial={editingBirthday} userId={user?.id}
            onDone={() => { setEditingBirthday(null); fetchBirthdays() }} />
        </BottomSheet>
      )}

      {/* BottomSheet : Partage */}
      {showShare && (
        <CalendarShareSheet onClose={() => setShowShare(false)} user={user} />
      )}
    </div>
  )
}
