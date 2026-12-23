import { useState, useEffect, useMemo, useCallback, useRef, Fragment } from 'react'
import { createPortal } from 'react-dom'
import AppHeader from '../components/AppHeader'
import BottomSheet from '../components/BottomSheet'
import EmptyState from '../components/EmptyState'
import AnimatedNumber from '../components/AnimatedNumber'
import { TextField, DateField, FieldLabel } from '../components/FormFields'
import { useAuth } from '../hooks/useAuth'
import { useProfile } from '../hooks/useProfile'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { toDateStr } from '../lib/date'
import { Img, usePhotoUrl, storePhoto, resizePhoto } from '../lib/photos'
import { KINDS, momentKey, isPastEvent } from '../lib/timeline'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { TripCard } from '../components/TravelParts'
import { countryName } from '../lib/travel'
import AgendaSwitch from '../components/AgendaSwitch'
import { ThemePicker, themeKey } from '../lib/eventThemes'
import { teinte } from '../lib/palette'

// Timeline : moments de vie (film, série, activité, jeu vidéo, livre), partageables.
// Inspiré de la maquette Figma « timelife » (heatmap de l'année, compteurs par type,
// frise par année, recherche + filtre par type) mais au style Kaizen de l'app.

const NOMIN = { minWidth: 0, minHeight: 0 }
const CORAL = teinte('#FF5A5F')

const KIND = Object.fromEntries(KINDS.map(k => [k.key, k]))

// Note 0 → 10 dans la palette de l'app : corail (critique) → orange → rose → lavande → bleu aurore
const RATING_STOPS = ['#FF5A5F', '#FF8A4C', '#F3A6C8', '#B7A9F7', '#7FD4F0'].map(teinte)
const ratingColor = (n) => {
  const t = (Math.max(0, Math.min(10, n)) / 10) * (RATING_STOPS.length - 1)
  const i = Math.min(RATING_STOPS.length - 2, Math.floor(t)); const f = t - i
  const hex = (h) => [1, 3, 5].map(j => parseInt(h.slice(j, j + 2), 16))
  const a = hex(RATING_STOPS[i]); const b = hex(RATING_STOPS[i + 1])
  return `rgb(${a.map((v, j) => Math.round(v + (b[j] - v) * f)).join(' ')})`
}
const isPlatinum = (m) => m.kind === 'jeu' && /^platin/i.test(m.detail ?? '')

const PLATFORM_HINT = { film: 'Cinéma, Netflix…', serie: 'Netflix, Prime…', activite: '', jeu: 'PlayStation, Switch…', livre: 'Papier, Kindle…' }

const displayName = (p) => p?.display_name || `${p?.first_name ?? ''} ${p?.last_name ?? ''}`.trim() || 'Utilisateur'
const firstName = (p) => p?.first_name || p?.display_name || 'Quelqu’un'
const norm = (s) => (s ?? '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

function isMissingTable(error) {
  if (!error) return false
  return error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? '')
}

// Photos : fichiers dans le stockage privé (lib/photos.js) ; resizePhoto ré-exporté pour les anciens imports
export { resizePhoto }

function fmtDay(ds) {
  return new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'long' })
}

// ─── Icônes ─────────────────────────────────────────────────────────────────

const STROKE = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinecap: 'round', strokeLinejoin: 'round' }

export function KindIcon({ kind, size = 16 }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', ...STROKE }
  switch (kind) {
    case 'film': return <svg {...p}><rect x="4" y="3" width="16" height="18" rx="2" /><path d="M8 3v18M16 3v18M4 8h4M4 12h4M4 16h4M16 8h4M16 12h4M16 16h4" /></svg>
    case 'serie': return <svg {...p}><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M8.5 3L12 7l3.5-4" /><path d="M10.5 11v5l4-2.5z" /></svg>
    case 'activite': return <svg {...p}><rect x="3" y="4" width="18" height="16" rx="2.5" /><path d="M3 16l5-5 4 4 3-3 6 6" /><circle cx="15.5" cy="8.5" r="1.5" /></svg>
    case 'jeu': return <svg {...p}><path d="M7 8h10a4 4 0 0 1 4 4l.6 4.2a2 2 0 0 1-3.5 1.6L16 15H8l-2.1 2.8a2 2 0 0 1-3.5-1.6L3 12a4 4 0 0 1 4-4z" /><path d="M8 10.5v3M6.5 12h3M15.5 11.5h.01M17.5 13h.01" /></svg>
    case 'livre': return <svg {...p}><path d="M5 4.5A1.5 1.5 0 0 1 6.5 3H19v15H6.5A1.5 1.5 0 0 0 5 19.5z" /><path d="M5 19.5A1.5 1.5 0 0 0 6.5 21H19v-3" /><path d="M9 7h6" /></svg>
    default: return <svg {...p}><path d="M7 9a3 3 0 1 0 0 6c3 0 7-6 10-6a3 3 0 1 1 0 6c-3 0-7-6-10-6z" /></svg> // ∞ = tout
  }
}

const Star = ({ size = 13 }) => <svg width={size} height={size} viewBox="0 0 24 24" fill={teinte('#FFC23D')}><path d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.6L12 17.3l-5.9 3.3 1.3-6.6-4.9-4.6 6.6-.8z" /></svg>
const Heart = ({ size = 13, filled }) => <svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round"><path d="M12 20s-7.5-4.6-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.4-7.5 10-7.5 10z" /></svg>
const Pin = ({ size = 13 }) => <svg width={size} height={size} viewBox="0 0 24 24" {...STROKE} strokeWidth={2}><path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></svg>
const Bubble = ({ size = 13 }) => <svg width={size} height={size} viewBox="0 0 24 24" {...STROKE} strokeWidth={2}><path d="M21 12a8 8 0 0 1-11.6 7.1L4 20.5l1.4-4.9A8 8 0 1 1 21 12z" /></svg>
const Photo = ({ size = 13 }) => <svg width={size} height={size} viewBox="0 0 24 24" {...STROKE} strokeWidth={2}><rect x="3" y="4.5" width="18" height="15" rx="2.5" /><path d="M3 15.5l5-4.5 4 3.5 3-2.5 6 5" /><circle cx="15.5" cy="9" r="1.5" /></svg>
const Trophy = ({ size = 13 }) => <svg width={size} height={size} viewBox="0 0 24 24" {...STROKE} strokeWidth={2}><path d="M8 4h8v5a4 4 0 0 1-8 0z" /><path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7M9.5 17h5" /></svg>
const People = ({ size = 13 }) => <svg width={size} height={size} viewBox="0 0 24 24" {...STROKE} strokeWidth={2}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.6-3.4 3-5.5 6-5.5s5.4 2.1 6 5.5" /><path d="M16 4.8a3.2 3.2 0 0 1 0 6.4M18.5 14.8c1.4.8 2.3 2.6 2.5 5.2" /></svg>

// ─── Page ───────────────────────────────────────────────────────────────────

export default function Timeline() {
  const { user } = useAuth()
  const me = useProfile(user)
  const [moments, setMoments] = useRemembered('timeline.moments', [])
  const [profiles, setProfiles] = useRemembered('timeline.profiles', {})
  const [loading, setLoading] = useState(true)
  const [missing, setMissing] = useState(false)
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState('all')
  const [day, setDay] = useState(null)
  const [year, setYear] = useState(new Date().getFullYear())
  const [sheet, setSheet] = useState(null) // null | { mode: 'detail'|'edit', moment? }
  const [pastEvents, setPastEvents] = useRemembered('timeline.events', []) // événements passés du calendrier (deviennent des activités)
  const [trips, setTrips] = useRemembered('timeline.trips', []) // voyages (onglet Voyage) : un seul bloc par voyage, sans ses activités
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()

  const load = useCallback(async () => {
    if (!user) return
    const today = toDateStr(new Date())
    const [{ data, error }, { data: evs }, { data: ts, error: te }] = await Promise.all([
      supabase
        .from('timeline_moments')
        .select('*')
        .order('moment_date', { ascending: false })
        .order('created_at', { ascending: false }),
      supabase
        .from('calendar_events')
        .select('id, user_id, title, event_date, end_date, start_time, is_shared, color')
        .lt('event_date', today),
      supabase.from('trips').select('*'),
    ])
    if (isMissingTable(error)) { setMissing(true); setLoading(false); return }
    setMissing(false)
    const list = data ?? []
    setMoments(list)
    // Calendrier fusionné : mes événements passés (ou ceux où je participe) deviennent des activités
    setPastEvents((evs ?? []).filter(e => isPastEvent(e, today) && (e.user_id === user.id || e.is_shared)))
    const tripList = te ? [] : ts ?? [] // table pas encore créée : pas de voyages
    setTrips(tripList)
    const ids = [...new Set([...list.flatMap(m => [m.user_id, ...(m.shared_with ?? [])]), ...tripList.flatMap(t => [t.user_id, ...(t.shared_with ?? [])])].filter(id => id !== user.id))]
    if (ids.length) {
      const { data: ps } = await supabase.from('profiles').select('id, first_name, last_name, display_name').in('id', ids)
      setProfiles(Object.fromEntries((ps ?? []).map(p => [p.id, p])))
    }
    setLoading(false)
  }, [user])

  useEffect(() => { load() }, [load])

  // Activités « à compléter » : événements passés qui n'ont pas encore leur moment (même titre + même date)
  const allMoments = useMemo(() => {
    const done = new Set(moments.map(m => momentKey(m.title, m.moment_date)))
    const virtual = pastEvents
      .filter(e => !done.has(momentKey(e.title, e.event_date)))
      .map(e => ({ id: 'ev-' + e.id, fromEvent: e, kind: 'activite', title: e.title, moment_date: e.event_date, user_id: user?.id, shared_with: [], created_at: '' }))
    // Voyages : un bloc à la date de départ (pas les activités du voyage)
    const tripMoments = trips.map(t => ({ id: 'trip-' + t.id, isTrip: true, trip: t, kind: 'voyage', title: t.title, moment_date: t.start_date, end_date: t.end_date, user_id: t.user_id, shared_with: t.shared_with ?? [], created_at: t.created_at ?? '' }))
    return [...moments, ...virtual, ...tripMoments].sort((a, b) => b.moment_date.localeCompare(a.moment_date) || String(b.created_at).localeCompare(String(a.created_at)))
  }, [moments, pastEvents, trips, user])

  // Ouverture directe depuis le calendrier : /timeline?from=<id de l'événement>
  useEffect(() => {
    const from = params.get('from'), mid = params.get('moment')
    if ((!from && !mid) || loading) return
    const v = from ? allMoments.find(m => m.fromEvent?.id === from) : allMoments.find(m => m.id === mid)
    if (v) {
      setSheet({ mode: from ? 'edit' : 'detail', moment: v })
      setYear(Number(v.moment_date.slice(0, 4)))
    }
    setParams({}, { replace: true })
  }, [params, loading, allMoments, setParams])

  const filtered = useMemo(() => {
    const q = norm(query.trim())
    return allMoments.filter(m => {
      if (m.isTrip) {
        // un voyage compte pour chaque année qu'il touche, et pour chacun de ses jours
        if (m.moment_date.slice(0, 4) > String(year) || m.end_date.slice(0, 4) < String(year)) return false
        if (kind !== 'all') return false
        if (day && (day < m.moment_date || day > m.end_date)) return false
        return !q || [m.title, ...(m.trip.countries ?? []).map(countryName)].some(t => norm(t).includes(q))
      }
      if (!m.moment_date.startsWith(String(year))) return false // seulement l'année affichée
      if (kind !== 'all' && m.kind !== kind) return false
      if (day && m.moment_date !== day) return false
      if (!q) return true
      const who = [m.user_id, ...(m.shared_with ?? [])].map(id => profiles[id]).filter(Boolean).map(displayName)
      return [m.title, m.detail, m.platform, m.location, m.comment, KIND[m.kind]?.label, ...who].some(t => norm(t).includes(q))
    })
  }, [allMoments, kind, day, query, profiles, year])

  const byYear = useMemo(() => {
    const groups = []
    for (const m of filtered) {
      const y = m.moment_date.slice(0, 4)
      if (!groups.length || groups[groups.length - 1].year !== y) groups.push({ year: y, items: [] })
      groups[groups.length - 1].items.push(m)
    }
    return groups
  }, [filtered])

  const yearMoments = allMoments.filter(m => !m.isTrip && m.moment_date.startsWith(String(year)))
  const counts = Object.fromEntries(KINDS.map(k => [k.key, yearMoments.filter(m => m.kind === k.key).length]))

  return (
    <div className="min-h-dvh bg-base overflow-x-clip">
      <AppHeader title="Agenda" />
      <AgendaSwitch current="/timeline" />

      <main className="relative pt-[140px] pb-28 px-4">
        <div className="max-w-xl mx-auto flex flex-col gap-4">
          {missing ? (
            <EmptyState kicker="Configuration" title="Table à créer"
              subtitle="Lance le script supabase/timeline_migration.sql dans Supabase (SQL Editor) pour activer la Timeline." />
          ) : loading && !allMoments.length ? (
            <div className="h-[220px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : (
            <>
              <YearCard year={year} onYear={(y) => { setYear(y); setDay(null) }} moments={yearMoments} counts={counts} day={day}
                onDay={(d) => setDay(d === day ? null : d)} onKind={(k) => setKind(kind === k ? 'all' : k)} kind={kind} />

              {/* Recherche + filtre par type, collants */}
              <div className="sticky top-[132px] z-10 flex flex-col gap-2">
                <div className="flex items-center gap-2 bg-elevated border border-line-strong rounded-full pl-4 pr-3 h-11 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)]">
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-accent))" className="shrink-0"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" /></svg>
                  <input value={query} onChange={e => setQuery(e.target.value)} placeholder="Titre, lieu, personne…"
                    className="flex-1 min-w-0 bg-transparent text-[14px] text-dark placeholder:text-accent outline-none" />
                  {query && (
                    <button onClick={() => setQuery('')} style={NOMIN} className="w-6 h-6 flex items-center justify-center text-muted" aria-label="Effacer">
                      <svg width="14" height="14" viewBox="0 0 24 24" {...STROKE} strokeWidth={2.4}><path d="M6 6l12 12M18 6L6 18" /></svg>
                    </button>
                  )}
                </div>
                {day && (
                  <button onClick={() => setDay(null)} style={NOMIN}
                    className="self-start h-8 pl-3 pr-2 rounded-full bg-primary text-on-primary text-[12px] font-semibold flex items-center gap-1.5">
                    {fmtDay(day)}
                    <svg width="14" height="14" viewBox="0 0 24 24" {...STROKE} strokeWidth={2.4}><path d="M6 6l12 12M18 6L6 18" /></svg>
                  </button>
                )}
              </div>

              {allMoments.length === 0 ? (
                <EmptyState kicker="Timeline" title="Aucun moment" subtitle="Ajoute un film, une série, une activité… ils s’aligneront ici, année par année." />
              ) : filtered.length === 0 ? (
                <EmptyState kicker={String(year)} title="Aucun moment" subtitle={query || kind !== 'all' || day ? 'Rien ne correspond à ta recherche ou à ce filtre.' : 'Rien cette année. Change d’année avec les flèches.'} />
              ) : (
                byYear.map(g => (
                  <section key={g.year} className="flex flex-col gap-3">
                    <div className="flex items-center gap-3">
                      <span className="h-9 px-4 rounded-full border border-line-strong bg-surface text-[17px] font-semibold tracking-tight text-dark flex items-center">{g.year}</span>
                      <span className="flex-1 h-px bg-line" />
                      <span className="text-[12px] text-muted">{g.items.length} moment{g.items.length > 1 ? 's' : ''}</span>
                    </div>
                      <div className="relative flex flex-col gap-3 pl-4">
                        <span className="absolute left-[5px] top-2 bottom-2 w-px bg-line-strong" />
                        {g.items.map(m => m.isTrip ? (
                          <TripCard key={m.id} t={m.trip} mine={m.user_id === user.id} profiles={profiles} onOpen={() => navigate(`/travel/${m.trip.id}`)} />
                        ) : (
                          <MomentCard key={m.id} m={m} mine={m.user_id === user.id} profiles={profiles}
                            onOpen={() => setSheet({ mode: m.fromEvent ? 'edit' : 'detail', moment: m })} />
                        ))}
                      </div>
                  </section>
                ))
              )}
            </>
          )}
        </div>
      </main>

      {!missing && (
        <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto">
          <button onClick={() => setSheet({ mode: 'edit' })} className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold flex items-center justify-center gap-2">
            <svg width="16" height="16" viewBox="0 0 24 24" {...STROKE} strokeWidth={2.4}><path d="M12 5v14M5 12h14" /></svg>
            Ajouter un moment
          </button>
        </div>
      )}

      {sheet?.mode === 'detail' && (
        <MomentDetail m={sheet.moment} mine={sheet.moment.user_id === user.id} profiles={profiles}
          onClose={() => setSheet(null)} onEdit={() => setSheet({ mode: 'edit', moment: sheet.moment })} />
      )}
      {sheet?.mode === 'edit' && (
        <MomentSheet user={user} me={me} moment={sheet.moment} profiles={profiles}
          onClose={() => setSheet(null)} onSaved={() => { setSheet(null); load() }} />
      )}
    </div>
  )
}

// ─── Encart de l'année : compteurs par type + heatmap ───────────────────────

const MONTHS_SHORT = ['janv', 'févr', 'mars', 'avr', 'mai', 'juin', 'juil', 'août', 'sept', 'oct', 'nov', 'déc']
const MONTHS = ['Jan', 'Fév', 'Mar', 'Avr', 'Mai', 'Juin', 'Juil', 'Août', 'Sep', 'Oct', 'Nov', 'Déc']
const HEAT = ['rgb(var(--color-dark) / 0.06)', teinte('rgba(127,212,240,0.35)'), teinte('rgba(127,212,240,0.6)'), teinte('rgba(183,169,247,0.85)'), teinte('#FF8A4C')]

function YearCard({ year, onYear, moments, counts, day, onDay, kind, onKind }) {
  const thisYear = new Date().getFullYear()
  const todayStr = toDateStr(new Date())
  const perDay = {}
  for (const m of moments) perDay[m.moment_date] = (perDay[m.moment_date] ?? 0) + 1

  // Colonnes = semaines (lundi → dimanche), depuis le lundi qui précède le 1er janvier
  const jan1 = new Date(year, 0, 1)
  const start = new Date(jan1); start.setDate(jan1.getDate() - ((jan1.getDay() + 6) % 7))
  const weeks = []
  const dec31 = new Date(year, 11, 31)
  for (let d = new Date(start); d <= dec31; ) {
    const col = []
    for (let i = 0; i < 7; i++) {
      col.push(d.getFullYear() === year ? toDateStr(d) : null)
      d = new Date(d); d.setDate(d.getDate() + 1)
    }
    weeks.push(col)
  }

  return (
    <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-4">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Timeline · {year}</p>
          <p className="text-[34px] leading-none font-semibold tracking-tight text-dark mt-1.5">
            <AnimatedNumber value={moments.length} /><span className="text-[15px] text-muted font-medium ml-1.5">moment{moments.length > 1 ? 's' : ''}</span>
          </p>
        </div>
        <div className="flex items-center gap-1">
          <button onClick={() => onYear(year - 1)} style={NOMIN} className="w-9 h-9 rounded-full bg-elevated border border-line flex items-center justify-center text-dark" aria-label="Année précédente">
            <svg width="16" height="16" viewBox="0 0 24 24" {...STROKE} strokeWidth={2.2}><path d="M15 18l-6-6 6-6" /></svg>
          </button>
          <button onClick={() => year < thisYear && onYear(year + 1)} disabled={year >= thisYear} style={NOMIN} className="w-9 h-9 rounded-full bg-elevated border border-line flex items-center justify-center text-dark disabled:opacity-30" aria-label="Année suivante">
            <svg width="16" height="16" viewBox="0 0 24 24" {...STROKE} strokeWidth={2.2}><path d="M9 18l6-6-6-6" /></svg>
          </button>
        </div>
      </div>

      {/* Compteurs par type (touche = filtre) */}
      <div className="grid grid-cols-5 gap-1.5">
        {KINDS.map(k => (
          <button key={k.key} onClick={() => onKind(k.key)} style={{ ...NOMIN, color: k.color, background: k.color + (kind === k.key ? '33' : '14'), borderColor: k.color + (kind === k.key ? 'AA' : '40') }}
            className="h-11 rounded-[14px] border flex items-center justify-center gap-1.5">
            <KindIcon kind={k.key} size={15} />
            <span className="text-[14px] font-semibold text-dark">{counts[k.key]}</span>
          </button>
        ))}
      </div>

      {/* Heatmap de l'année */}
      <div>
        {/* Mois à positions fixes (ne bougent pas d'une année à l'autre) */}
        <div className="grid grid-cols-12 h-4 ml-3">
          {MONTHS.map(m => <span key={m} className="text-[9px] text-muted">{m}</span>)}
        </div>
        <div className="flex gap-1">
          <div className="flex flex-col justify-between py-[1px] text-[8px] text-muted w-2">
            {['L', '', 'M', '', 'V', '', 'D'].map((l, i) => <span key={i} className="leading-none h-[5px] flex items-center">{l}</span>)}
          </div>
          <div className="flex-1 grid gap-[2px]" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
            {weeks.map((col, ci) => (
              <div key={ci} className="flex flex-col gap-[2px]">
                {col.map((ds, ri) => {
                  if (!ds) return <span key={ri} className="aspect-square" />
                  const n = perDay[ds] ?? 0
                  const sel = ds === day
                  return (
                    <button key={ri} onClick={() => n && onDay(ds)} disabled={!n} style={{ ...NOMIN, background: HEAT[Math.min(n, 4)] }}
                      aria-label={`${fmtDay(ds)} : ${n} moment${n > 1 ? 's' : ''}`}
                      className={`aspect-square rounded-[2px] ${sel ? 'ring-[1.5px] ring-dark' : ''} ${ds === todayStr ? 'outline outline-1 outline-[#FF8A4C]' : ''}`} />
                  )
                })}
              </div>
            ))}
          </div>
        </div>
        <div className="flex items-center justify-end gap-1 mt-2 text-[10px] text-muted">
          <span className="mr-1">Moins</span>
          {HEAT.map((c, i) => <span key={i} className="w-2.5 h-2.5 rounded-[2px]" style={{ background: c }} />)}
          <span className="ml-1">Plus</span>
        </div>
      </div>
    </section>
  )
}


// ─── Carte d'un moment ─────────────────────────────────────────────────────

function Chip({ children, style, className = '' }) {
  return <span style={style} className={`h-7 px-2.5 rounded-full bg-soft border border-line text-[12px] text-dark flex items-center gap-1.5 shrink-0 ${className}`}>{children}</span>
}

export function MomentCard({ m, mine, profiles, onOpen, noDot = false }) {
  const k = KIND[m.kind] ?? KIND.activite
  const others = mine ? (m.shared_with ?? []).map(id => profiles[id]).filter(Boolean) : [profiles[m.user_id]].filter(Boolean)
  return (
    <div className="relative">
      {/* point sur la frise */}
      {!noDot && <span className="absolute -left-[15px] top-1/2 -mt-[4.5px] w-[9px] h-[9px] rounded-full border-2 border-base" style={{ background: k.color }} />}
      <div className="relative overflow-hidden rounded-[24px] border border-line bg-surface">
        {m.photo ? (
          <Img src={m.photo} alt="" className="absolute inset-y-0 right-0 w-[48%] h-full object-cover pointer-events-none"
            style={{ maskImage: 'linear-gradient(to left, rgba(0,0,0,.75), transparent)', WebkitMaskImage: 'linear-gradient(to left, rgba(0,0,0,.75), transparent)' }} />
        ) : (
          <div className="voile absolute inset-0 pointer-events-none" style={{ background: `radial-gradient(110% 120% at 100% 0%, ${k.color}1F, transparent 55%)` }} />
        )}
        <button onClick={onOpen} className="relative w-full text-left p-4 pl-5 flex flex-col gap-2.5" style={NOMIN}>
          <div className="flex items-start gap-3">
            {/* Date bien visible : jour en grand + mois */}
            <div className="w-12 shrink-0 rounded-[14px] bg-elevated border border-line-strong flex flex-col items-center justify-center py-1.5">
              <span className="text-[20px] font-semibold leading-none tracking-tight text-dark">{Number(m.moment_date.slice(8, 10))}</span>
              <span className="text-[10px] font-semibold uppercase tracking-[0.08em] text-muted mt-0.5">{MONTHS_SHORT[Number(m.moment_date.slice(5, 7)) - 1]}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: k.color }}>{k.label}</p>
              <p className="text-[17px] font-semibold tracking-tight text-dark leading-snug mt-0.5">
                {m.title}
              </p>
            </div>
            {!m.photo && (
              <span className="w-10 h-10 rounded-full flex items-center justify-center shrink-0" style={{ background: k.color + '26', color: k.color }}>
                <KindIcon kind={m.kind} size={18} />
              </span>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5">
            {m.fromEvent && <Chip style={{ color: k.color, borderColor: k.color + '55', background: k.color + '14' }}>À compléter</Chip>}
            {m.rating != null && m.kind !== 'activite' && <Chip><Star /><span className="font-semibold" style={{ color: ratingColor(m.rating) }}>{m.rating}</span>/10</Chip>}
            {isPlatinum(m) && <Chip style={{ color: teinte('#9FD8F0'), borderColor: teinte('#9FD8F055'), background: teinte('#9FD8F014') }}><Trophy />Platine</Chip>}
            {m.loved && <Chip style={{ color: teinte('#F0508C'), borderColor: teinte('#F0508C55'), background: teinte('#F0508C14') }}><Heart filled />Love</Chip>}
            {m.platform && <Chip>{m.platform}</Chip>}
            {m.location && <Chip><span className="text-muted"><Pin /></span>{m.location}</Chip>}
            {m.photo && <Chip><span className="text-muted"><Photo /></span>Photo</Chip>}
            {others.length > 0 && <Chip><span className="text-muted"><People /></span>{mine ? 'avec ' : 'par '}{others.map(firstName).join(', ')}</Chip>}
          </div>
        </button>
      </div>
    </div>
  )
}

// ─── Détail d'un moment (toucher une carte) ───────────────────────────────

// Photo plein écran (au-dessus de la feuille) + téléchargement du fichier JPEG.
// onDelete (optionnel) : bouton Supprimer, avec une 2e touche pour confirmer ; deleteNote = précision affichée à ce moment-là ;
// deleteLabels = { idle, confirm, busy } pour renommer le bouton (ex. retirer un partage)
// onPrev / onNext (optionnels) : swipe gauche/droite (et flèches du clavier) pour changer de photo ; preload = liens des voisines
export function PhotoViewer({ src, name, onClose, onDelete, deleteNote, deleteLabels, onShare, shareLabel, onPrev, onNext, preload }) {
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)
  // Swipe : la photo suit le doigt, puis glisse hors de l'écran et la suivante arrive du côté opposé
  const [dx, setDx] = useState(0)
  const [anim, setAnim] = useState(false)
  const touch = useRef(null)
  const go = useCallback((dir) => {
    const fn = dir > 0 ? onNext : onPrev
    if (!fn) return
    const w = window.innerWidth
    setAnim(true); setDx(-dir * w)
    setTimeout(() => {
      fn()
      setAnim(false); setDx(dir * w * 0.35)
      requestAnimationFrame(() => requestAnimationFrame(() => { setAnim(true); setDx(0) }))
    }, 180)
  }, [onNext, onPrev])
  useEffect(() => { setConfirmDel(false) }, [src])
  useEffect(() => { for (const u of preload ?? []) if (u) { const i = new Image(); i.src = u } }, [preload])
  const zoomed = () => (window.visualViewport?.scale ?? 1) > 1.05
  const onTouchStart = (e) => {
    if (e.touches.length !== 1 || zoomed() || (!onPrev && !onNext)) { touch.current = null; return }
    touch.current = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: Date.now(), dir: null }
    setAnim(false)
  }
  const onTouchMove = (e) => {
    const t = touch.current
    if (!t || e.touches.length !== 1) { touch.current = null; setAnim(true); setDx(0); return }
    const mx = e.touches[0].clientX - t.x, my = e.touches[0].clientY - t.y
    if (!t.dir && Math.hypot(mx, my) > 8) t.dir = Math.abs(mx) > Math.abs(my) ? 'h' : 'v'
    if (t.dir !== 'h') return
    const blocked = (mx > 0 && !onPrev) || (mx < 0 && !onNext)
    setDx(blocked ? mx * 0.25 : mx) // pas de photo de ce côté : petit effet élastique
  }
  const onTouchEnd = () => {
    const t = touch.current
    touch.current = null
    if (!t || t.dir !== 'h') { setAnim(true); setDx(0); return }
    const fast = Math.abs(dx) / Math.max(1, Date.now() - t.t) > 0.5
    if ((Math.abs(dx) > window.innerWidth * 0.22 || (fast && Math.abs(dx) > 30)) && (dx < 0 ? onNext : onPrev)) go(dx < 0 ? 1 : -1)
    else { setAnim(true); setDx(0) }
  }
  const fileName = `${name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9-]+/g, '-').replace(/^-|-$/g, '') || 'photo'}.jpg`
  const url = usePhotoUrl(src) // photo du stockage : lien signé
  const download = async () => {
    // lien signé = autre domaine : on passe par un blob pour que le téléchargement garde son nom
    // « &d=1 » = aperçu d'affichage : sans lui, le serveur renvoie la photo originale
    const src = url?.replace(/&d=1(?=&|$)/, '')
    let href = src, tmp = null
    if (src && !src.startsWith('data:')) { try { tmp = URL.createObjectURL(await (await fetch(src)).blob()); href = tmp } catch { /* lien direct */ } }
    const a = document.createElement('a')
    a.href = href
    a.download = fileName
    document.body.appendChild(a)
    a.click()
    a.remove()
    if (tmp) setTimeout(() => URL.revokeObjectURL(tmp), 2000)
  }
  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose()
      else if (e.key === 'ArrowRight') go(1)
      else if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, go])
  return createPortal(
    <div className="fixed inset-0 z-[70] bg-black flex items-center justify-center sheet-scrim" onClick={onClose}
      onTouchStart={onTouchStart} onTouchMove={onTouchMove} onTouchEnd={onTouchEnd} onTouchCancel={onTouchEnd}>
      {url && <img src={url} alt="" draggable={false} className="max-w-full max-h-full object-contain select-none" onClick={e => e.stopPropagation()}
        style={{ touchAction: 'pinch-zoom', transform: dx ? `translateX(${dx}px)` : undefined, opacity: 1 - Math.min(0.5, Math.abs(dx) / window.innerWidth), transition: anim ? 'transform .18s ease-out, opacity .18s ease-out' : 'none' }} />}
      <div className="absolute top-0 inset-x-0 flex items-center justify-between p-4" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
        <button onClick={onClose} style={NOMIN} className="w-11 h-11 rounded-full bg-white/10 backdrop-blur flex items-center justify-center" aria-label="Fermer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round"><path d="M18 6L6 18M6 6l12 12" /></svg>
        </button>
        <button onClick={e => { e.stopPropagation(); download() }} style={NOMIN} className="h-11 px-4 rounded-full bg-white text-black text-[14px] font-semibold flex items-center gap-2">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M12 4v11M7 10l5 5 5-5M5 20h14" /></svg>
          Télécharger
        </button>
      </div>
      {(onDelete || onShare) && (
        <div className="absolute bottom-0 inset-x-0 flex flex-col items-center gap-2 p-4" style={{ paddingBottom: 'max(20px, env(safe-area-inset-bottom))' }} onClick={e => e.stopPropagation()}>
          {confirmDel && deleteNote && <p className="text-[12px] text-white/80 text-center max-w-[320px]">{deleteNote}</p>}
          <div className="flex items-center gap-2">
          {onShare && !confirmDel && (
            <button onClick={onShare} className="h-11 px-5 rounded-full backdrop-blur text-white text-[14px] font-semibold flex items-center gap-2" style={{ ...NOMIN, background: 'rgba(255,255,255,0.12)' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19a5.5 5.5 0 0 1 11 0M16 5.5a3 3 0 0 1 0 5.8M18 14.5a5 5 0 0 1 3 4.5" /></svg>
              {shareLabel || 'Partager'}
            </button>
          )}
          {onDelete && <button disabled={deleting}
            onClick={async () => {
              if (!confirmDel) { setConfirmDel(true); return }
              setDeleting(true)
              try { await onDelete() } finally { setDeleting(false); setConfirmDel(false) }
            }}
            className="h-11 px-5 rounded-full backdrop-blur text-white text-[14px] font-semibold flex items-center gap-2 disabled:opacity-60"
            style={{ ...NOMIN, background: confirmDel ? teinte('#FF6B5E') : 'rgba(255,255,255,0.12)' }}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></svg>
            {deleting ? (deleteLabels?.busy ?? 'Suppression…') : confirmDel ? (deleteLabels?.confirm ?? 'Confirmer la suppression') : (deleteLabels?.idle ?? 'Supprimer')}
          </button>}
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}

export function MomentDetail({ m, mine, profiles, onClose, onEdit }) {
  const k = KIND[m.kind] ?? KIND.activite
  const others = mine ? (m.shared_with ?? []).map(id => profiles[id]).filter(Boolean) : []
  const owner = profiles[m.user_id]
  const [viewer, setViewer] = useState(false)
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: k.color }}>{k.label} · {fmtDay(m.moment_date)} {m.moment_date.slice(0, 4)}</p>
          <p className="text-[22px] font-semibold tracking-tight text-dark leading-tight mt-1">{m.title}</p>
          {!mine && <p className="text-[12px] text-muted mt-0.5">Partagé par {displayName(owner)}</p>}
        </div>
        <button onClick={onClose} className="w-9 h-9 rounded-full bg-soft flex items-center justify-center text-muted shrink-0" style={NOMIN} aria-label="Fermer">
          <svg width="16" height="16" viewBox="0 0 24 24" {...STROKE} strokeWidth={2.2}><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      {m.photo && (
        <button onClick={() => setViewer(true)} style={NOMIN} className="relative block w-full" aria-label="Voir la photo en grand">
          <Img src={m.photo} alt="" className="w-full max-h-[50dvh] object-cover rounded-[20px] border border-line" />
          <span className="absolute bottom-2.5 right-2.5 w-9 h-9 rounded-full bg-black/55 backdrop-blur flex items-center justify-center">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" /></svg>
          </span>
        </button>
      )}
      {viewer && m.photo && <PhotoViewer src={m.photo} name={`${m.title}-${m.moment_date}`} onClose={() => setViewer(false)} />}

      {m.rating != null && m.kind !== 'activite' && (
        <div className="flex items-center gap-3">
          <p className="text-[34px] font-semibold leading-none tracking-tight" style={{ color: ratingColor(m.rating) }}>{m.rating}<span className="text-[16px] text-muted font-medium">/10</span></p>
          <div className="flex-1 h-2 rounded-full bg-soft overflow-hidden">
            <div className="bar-fill h-full rounded-full" style={{ width: `${m.rating * 10}%`, background: `linear-gradient(90deg, ${ratingColor(0)}, ${ratingColor(m.rating)})` }} />
          </div>
        </div>
      )}

      {(m.loved || isPlatinum(m) || m.platform || m.location || others.length > 0) && (
        <div className="flex flex-wrap gap-1.5">
          {m.loved && <Chip style={{ color: teinte('#F0508C'), borderColor: teinte('#F0508C55'), background: teinte('#F0508C14') }}><Heart filled />Coup de cœur</Chip>}
          {isPlatinum(m) && <Chip style={{ color: teinte('#9FD8F0'), borderColor: teinte('#9FD8F055'), background: teinte('#9FD8F014') }}><Trophy />Platine</Chip>}
          {m.platform && <Chip>{m.platform}</Chip>}
          {m.location && <Chip><span className="text-muted"><Pin /></span>{m.location}</Chip>}
          {others.length > 0 && <Chip><span className="text-muted"><People /></span>avec {others.map(firstName).join(', ')}</Chip>}
        </div>
      )}

      <div className="rounded-[20px] bg-surface border border-line p-4">
        <p className="text-[12px] text-muted flex items-center gap-1.5 mb-1.5"><Bubble />Commentaire</p>
        <p className={`text-[14px] leading-relaxed whitespace-pre-line ${m.comment ? 'text-dark' : 'text-accent'}`}>{m.comment || 'Pas de commentaire.'}</p>
      </div>

      {mine && (
        <button onClick={onEdit} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold">Modifier</button>
      )}
    </BottomSheet>
  )
}

// ─── Ajout / édition ───────────────────────────────────────────────────────

// embedded : contenu seul (sans feuille ni titre), pour le formulaire d'ajout du Calendrier ; kinds : types proposés
export function MomentSheet({ user, me, moment, profiles = {}, onClose, onSaved, embedded = false, kinds = KINDS }) {
  const editing = !!moment?.id && !moment.fromEvent
  const mine = !moment || moment.user_id === user.id
  const [kind, setKind] = useState(moment?.kind ?? 'film')
  const [title, setTitle] = useState(moment?.title ?? '')
  // Thème (couleur dans le calendrier) : activités seulement, stocké dans detail
  const [theme, setTheme] = useState(() => themeKey(moment?.fromEvent?.color ?? (moment?.kind === 'activite' ? moment?.detail : null)))
  const [date, setDate] = useState(moment?.moment_date ?? toDateStr(new Date()))
  const [rating, setRating] = useState(moment?.rating ?? null)
  const [platinum, setPlatinum] = useState(moment ? isPlatinum(moment) : false)
  const lockPlatform = kind === 'jeu' && platinum
  const [platform, setPlatform] = useState(moment?.platform ?? '')
  const [location, setLocation] = useState(moment?.location ?? '')
  const [comment, setComment] = useState(moment?.comment ?? '')
  const [loved, setLoved] = useState(moment?.loved ?? false)
  const [photo, setPhoto] = useState(moment?.photo ?? null)
  const [photoBusy, setPhotoBusy] = useState(false)
  const [shared, setShared] = useState(() => (moment?.shared_with ?? []).map(id => profiles[id] ?? { id }))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)

  if (!mine) {
    // Moment partagé par quelqu'un d'autre : lecture seule
    const owner = profiles[moment.user_id]
    return (
      <BottomSheet onClose={onClose}>
        <SheetTitle title={moment.title} subtitle={`Partagé par ${displayName(owner)}`} onClose={onClose} />
        {moment.photo && <Img src={moment.photo} alt="" className="w-full rounded-[20px] border border-line" />}
        <MomentCard m={moment} mine={false} profiles={profiles} onOpen={() => {}} />
      </BottomSheet>
    )
  }

  const save = async () => {
    if (!title.trim()) { setError('Donne un titre à ce moment.'); return }
    setSaving(true)
    const row = {
      kind, title: title.trim(), moment_date: date, rating: kind === 'activite' ? null : rating, // pas de note pour une activité
      detail: kind === 'jeu' && platinum ? 'Platine' : kind === 'activite' ? theme : null, platform: lockPlatform ? 'PlayStation' : platform.trim() || null, location: location.trim() || null,
      comment: comment.trim() || null, loved, shared_with: shared.map(p => p.id), updated_at: new Date().toISOString(),
    }
    // Photo seulement pour une activité ; la colonne n'est envoyée que si besoin (migration timeline_photo.sql)
    const keepPhoto = kind === 'activite' ? photo : null
    if (keepPhoto || moment?.photo) row.photo = keepPhoto
    const { error: err } = editing
      ? await supabase.from('timeline_moments').update(row).eq('id', moment.id)
      : await supabase.from('timeline_moments').insert({ ...row, user_id: user.id })
    if (err) {
      setSaving(false)
      setError(/photo/.test(err.message ?? '') ? 'La colonne photo n’existe pas encore : lance supabase/timeline_photo.sql dans Supabase.' : 'Enregistrement impossible : ' + err.message)
      return
    }
    // Notifie les personnes nouvellement ajoutées
    const before = new Set(moment?.shared_with ?? [])
    const added = shared.filter(p => !before.has(p.id))
    if (added.length) {
      await supabase.from('notifications').insert(added.map(p => ({
        user_id: p.id, type: 'timeline_shared', read: false,
        message: `${me ? displayName(me) : 'Quelqu’un'} a partagé un moment avec toi : ${title.trim()}`,
      })))
    }
    onSaved()
  }

  const del = async () => {
    await supabase.from('timeline_moments').delete().eq('id', moment.id)
    onSaved()
  }

  const Wrap = embedded ? Fragment : BottomSheet
  return (
    <Wrap {...(embedded ? {} : { onClose })}>
      {!embedded && <SheetTitle title={editing ? 'Modifier le moment' : moment?.fromEvent ? 'Compléter l’activité' : 'Nouveau moment'} onClose={onClose} />}

      {kinds.length > 1 && <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${kinds.length}, minmax(0, 1fr))` }}>
        {kinds.map(k => (
          <button key={k.key} onClick={() => setKind(k.key)} style={{ ...NOMIN, color: kind === k.key ? k.color : undefined, background: kind === k.key ? k.color + '22' : undefined, borderColor: kind === k.key ? k.color + '99' : undefined }}
            className={`h-[60px] rounded-[16px] border flex flex-col items-center justify-center gap-1 ${kind === k.key ? '' : 'bg-soft border-line text-muted'}`}>
            <KindIcon kind={k.key} size={18} />
            <span className={`text-[10px] font-semibold ${kind === k.key ? 'text-dark' : ''}`}>{k.label}</span>
          </button>
        ))}
      </div>}

      <TextField label="Titre" required value={title} onChange={e => { setTitle(e.target.value); setError('') }} placeholder={kind === 'activite' ? 'Astérix avec Minou' : 'Blue Eye Samurai'} />

      {kind === 'activite' && <ThemePicker value={theme} onChange={setTheme} />}

      <DateField label="Date" value={date} onChange={e => setDate(e.target.value)} />

      {kind === 'jeu' && (
        <button onClick={() => { const on = !platinum; setPlatinum(on); if (on) setPlatform('PlayStation') }} style={{ color: platinum ? teinte('#9FD8F0') : undefined, borderColor: platinum ? teinte('#9FD8F088') : undefined, background: platinum ? teinte('#9FD8F014') : undefined }}
          className={`h-12 rounded-[14px] border px-4 flex items-center gap-3 text-[14px] font-semibold ${platinum ? '' : 'bg-soft border-line text-muted'}`}>
          <Trophy size={18} />
          <span className="flex-1 text-left">Platiné</span>
          <span className={`w-6 h-6 rounded-full border-2 flex items-center justify-center ${platinum ? 'border-current bg-current' : 'border-line-strong'}`}>
            {platinum && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
          </span>
        </button>
      )}

      {kind !== 'activite' && <div className="flex flex-col gap-1">
        <FieldLabel>Note</FieldLabel>
        <div className="flex gap-1">
          {Array.from({ length: 11 }, (_, n) => (
            <button key={n} onClick={() => setRating(rating === n ? null : n)}
              className={`flex-1 h-10 rounded-[10px] text-[13px] font-semibold ${rating != null && n <= rating ? 'text-black' : 'bg-soft text-muted'} ${rating === n ? 'ring-2 ring-dark/80' : ''}`}
              style={{ ...NOMIN, background: rating != null && n <= rating ? ratingColor(n) : undefined }}>{n}</button>
          ))}
        </div>
        <p className="text-[11px] text-accent">{rating == null ? 'Pas de note (touche un chiffre)' : `${rating}/10 · retouche pour enlever`}</p>
      </div>}

      <div className="grid grid-cols-2 gap-3">
        {/* Platine = trophée PlayStation : plateforme imposée */}
        <TextField label="Plateforme" value={lockPlatform ? 'PlayStation' : platform} onChange={e => setPlatform(e.target.value)}
          disabled={lockPlatform} placeholder={PLATFORM_HINT[kind] || 'Optionnel'} style={lockPlatform ? { opacity: 0.6 } : undefined} />
        <TextField label="Lieu" value={location} onChange={e => setLocation(e.target.value)} placeholder="Optionnel" />
      </div>

      {kind === 'activite' && (
        <div className="flex flex-col gap-1">
          <FieldLabel>Photo</FieldLabel>
          {photo ? (
            <div className="relative">
              <Img src={photo} alt="" className="w-full max-h-[260px] object-cover rounded-[16px] border border-line" />
              <button onClick={() => setPhoto(null)} style={NOMIN} aria-label="Retirer la photo"
                className="absolute top-2 right-2 w-9 h-9 rounded-full bg-black/60 backdrop-blur text-white flex items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 24 24" {...STROKE} strokeWidth={2.6}><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
          ) : (
            <label className="h-[88px] rounded-[16px] border border-dashed border-line-strong bg-soft flex flex-col items-center justify-center gap-1.5 text-muted cursor-pointer">
              <Photo size={22} />
              <span className="text-[13px] font-medium">{photoBusy ? 'Préparation…' : 'Ajouter une photo'}</span>
              <input type="file" accept="image/*" className="hidden" onChange={async e => {
                const f = e.target.files?.[0]; e.target.value = ''
                if (!f) return
                setPhotoBusy(true)
                try { setPhoto(await storePhoto(f)) } catch { setError('Impossible de lire cette image.') }
                setPhotoBusy(false)
              }} />
            </label>
          )}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <FieldLabel>Commentaire</FieldLabel>
        <textarea value={comment} onChange={e => setComment(e.target.value)} rows={3} placeholder="Ce que tu en as pensé, un souvenir…"
          className="bg-soft border border-transparent focus:border-line-strong rounded-[12px] px-4 py-3 text-[14px] text-dark outline-none placeholder:text-accent resize-none" />
      </div>

      <button onClick={() => setLoved(l => !l)} style={{ color: loved ? teinte('#F0508C') : undefined, borderColor: loved ? teinte('#F0508C88') : undefined, background: loved ? teinte('#F0508C14') : undefined }}
        className={`h-12 rounded-full border flex items-center justify-center gap-2 text-[14px] font-semibold ${loved ? '' : 'bg-soft border-line text-muted'}`}>
        <Heart size={16} filled={loved} />{loved ? 'Coup de cœur' : 'Marquer comme coup de cœur'}
      </button>

      <SharePicker user={user} shared={shared} onChange={setShared} />

      {error && <p className="text-[13px]" style={{ color: CORAL }}>{error}</p>}

      <button onClick={save} disabled={saving || photoBusy} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Enregistrement…' : editing ? 'Enregistrer' : 'Ajouter à la timeline'}
      </button>
      {editing && (confirmDel ? (
        <div className="flex gap-2">
          <button onClick={() => setConfirmDel(false)} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
          <button onClick={del} className="flex-1 h-11 rounded-full text-[13px] font-semibold text-white" style={{ background: CORAL }}>Supprimer</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDel(true)} className="h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>Supprimer le moment</button>
      ))}
    </Wrap>
  )
}

function SheetTitle({ title, subtitle, onClose }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[20px] font-semibold tracking-tight text-dark">{title}</p>
        {subtitle && <p className="text-[12px] text-muted mt-0.5">{subtitle}</p>}
      </div>
      <button onClick={onClose} className="w-9 h-9 rounded-full bg-soft flex items-center justify-center text-muted shrink-0" style={NOMIN} aria-label="Fermer">
        <svg width="16" height="16" viewBox="0 0 24 24" {...STROKE} strokeWidth={2.2}><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )
}

// Partage avec d'autres utilisateurs (recherche par nom dans profiles)
export function SharePicker({ user, shared, onChange }) {
  const [q, setQ] = useState('')
  const [results, setResults] = useState([])
  useEffect(() => {
    const term = q.trim()
    if (!term) { setResults([]); return }
    const t = setTimeout(async () => {
      const safe = term.replace(/[%,()]/g, '')
      const { data } = await supabase.from('profiles').select('id, first_name, last_name, display_name')
        .neq('id', user.id)
        .or(`display_name.ilike.%${safe}%,first_name.ilike.%${safe}%,last_name.ilike.%${safe}%`)
        .limit(5)
      setResults((data ?? []).filter(p => !shared.some(s => s.id === p.id)))
    }, 300)
    return () => clearTimeout(t)
  }, [q, user, shared])

  return (
    <div className="flex flex-col gap-2">
      <FieldLabel>Partager avec</FieldLabel>
      {shared.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {shared.map(p => (
            <span key={p.id} className="h-8 pl-3 pr-1.5 rounded-full bg-soft border border-line text-[12px] font-medium text-dark flex items-center gap-1.5">
              {p.first_name || p.display_name ? displayName(p) : 'Utilisateur'}
              <button onClick={() => onChange(shared.filter(s => s.id !== p.id))} style={NOMIN} className="w-5 h-5 rounded-full bg-elevated flex items-center justify-center text-muted" aria-label="Retirer">
                <svg width="10" height="10" viewBox="0 0 24 24" {...STROKE} strokeWidth={3}><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </span>
          ))}
        </div>
      )}
      <div className="bg-soft rounded-[12px] h-12 flex items-center gap-2 px-4">
        <span className="text-muted"><People size={16} /></span>
        <input value={q} onChange={e => setQ(e.target.value)} placeholder="Chercher une personne"
          className="flex-1 min-w-0 bg-transparent text-[14px] text-dark outline-none placeholder:text-accent" />
      </div>
      {results.length > 0 && (
        <div className="rounded-[16px] border border-line overflow-hidden">
          {results.map(p => (
            <button key={p.id} onClick={() => { onChange([...shared, p]); setQ('') }}
              className="w-full h-12 px-4 flex items-center justify-between text-left border-b border-line last:border-0 bg-surface">
              <span className="text-[14px] text-dark">{displayName(p)}</span>
              <span className="text-[12px] font-semibold text-accent">Ajouter</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
