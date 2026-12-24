import { useState, useEffect, useRef } from 'react'
import Pill from '../components/Pill'
import EmptyState from '../components/EmptyState'
import AppHeader from '../components/AppHeader'
import BottomSheet from '../components/BottomSheet'
import { startRest, primeRestAudio } from '../components/RestTimer'
import StreakModal from '../components/StreakModal'
import { fetchStreakChange, fetchStreakStatus } from '../lib/streak'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { toDateStr } from '../lib/date'
import { useTheme } from '../contexts/ThemeContext'
import { LeafSmall, LeafBig, Flower, Mushroom } from '../components/CottageDecor'
import MuscleFigure, { MUSCLE_FIGURES } from '../components/MuscleFigure'
import { CATALOG } from '../lib/exerciseGuide'
import SessionGenerator from '../components/SessionGenerator'
import StreakAlert from '../components/StreakAlert'
import { TemplatesSheet, TemplateEditor, DEFAULT_TEMPLATES, templatesFromHistory, defaultPlan } from '../components/SportTemplates'
import ExerciseSuggestions from '../components/ExerciseSuggestions'
import SportProgress from '../components/SportProgress'
import { exerciseGuide } from '../lib/exerciseGuide'
import { SessionRunningBar, SessionTimeRow } from '../components/SessionTime'
import { closeForgottenSessions } from '../lib/sessionTime'
import { fitbit } from '../lib/fitbit'
import { teinte } from '../lib/palette'

function getWeekStart(date) {
  const d = new Date(date)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  d.setDate(d.getDate() + diff)
  d.setHours(0, 0, 0, 0)
  return d
}

function addDays(date, n) {
  const d = new Date(date)
  d.setDate(d.getDate() + n)
  return d
}

function formatDuration(secs) {
  if (secs == null) return '—'
  const m = Math.floor(secs / 60)
  const s = secs % 60
  return s === 0 ? `${m}` : `${m},${s.toString().padStart(2, '0')}`
}

function parseDuration(str) {
  if (!str) return null
  const parts = str.split(',')
  if (parts.length === 2) return parseInt(parts[0]) * 60 + parseInt(parts[1])
  return parseInt(str) * 60
}

function getPrecText(lastPerf, setNumber, type) {
  if (!lastPerf?.sets) return '—'
  const prev = lastPerf.sets.find(s => s.set_number === setNumber)
  if (!prev) return '—'
  return type === 'strength'
    ? `${prev.weight_kg ?? '?'}×${prev.reps ?? '?'}`
    : formatDuration(prev.duration_seconds)
}

// Lignes de séries ouvertes automatiquement : nombre de séries et reps de la séance type,
// sinon ceux de la dernière fois ; poids / durée repris de la dernière fois.
function plannedRows(type, perf, plan) {
  const last = perf?.sets ?? []
  const fallback = defaultPlan(type)
  const count = plan?.sets ?? (last.length || fallback.sets)
  return Array.from({ length: count }, (_, i) => {
    const prev = last[i] ?? last[last.length - 1]
    if (type === 'strength') {
      const w = prev?.weight_kg ?? plan?.weight
      return { weight: w != null ? String(w) : '', reps: String(plan?.reps ?? prev?.reps ?? fallback.reps ?? ''), duration: '' }
    }
    return { weight: '', reps: '', duration: prev?.duration_seconds != null ? formatDuration(prev.duration_seconds) : '', kcal: prev?.kcal != null ? String(prev.kcal) : '' }
  })
}

const TODAY = toDateStr(new Date())
const CURRENT_WEEK_START = toDateStr(getWeekStart(new Date()))
const DAY_LABELS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

const S = { fill: 'none', strokeWidth: '1.8', strokeLinecap: 'round', strokeLinejoin: 'round' }
const MUSCLES = [
  { key: 'pectoraux', label: 'Pectoraux', icon: (color = 'white') => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...S} stroke={color}>
      {/* Pec gauche */}
      <path d="M3 9 Q3 6 6 5 L11 5 Q12 6.5 12 9 Q11 16 7 18 Q4 17 3 14 Z"/>
      {/* Pec droit */}
      <path d="M21 9 Q21 6 18 5 L13 5 Q12 6.5 12 9 Q13 16 17 18 Q20 17 21 14 Z"/>
    </svg>
  )},
  { key: 'biceps', label: 'Biceps', icon: (color = 'white') => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...S} stroke={color}>
      {/* Bras fléchi vu de face, bosse bicep visible */}
      <path d="M9 21 L9 15 Q6 13 6 9 Q6 4 12 4 Q18 4 18 9 Q18 13 15 15 L15 21 Z"/>
    </svg>
  )},
  { key: 'triceps', label: 'Triceps', icon: (color = 'white') => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...S} stroke={color}>
      {/* Bras tendu vu de derrière, tricep marqué en arc */}
      <path d="M8 4 L16 4 Q19 5 19 8 L19 12 Q19 16 15.5 17.5 L15.5 21 L8.5 21 L8.5 17.5 Q5 16 5 12 L5 8 Q5 5 8 4 Z"/>
      <path d="M8 9 Q12 7 16 9"/>
    </svg>
  )},
  { key: 'dos', label: 'Dos', icon: (color = 'white') => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...S} stroke={color}>
      {/* V-taper dos, large en haut, effilé en bas */}
      <path d="M3 4 L21 4 L17 15 Q15.5 20 12 20 Q8.5 20 7 15 Z"/>
      <line x1="12" y1="4" x2="12" y2="20"/>
      <path d="M6 8 Q12 11 18 8"/>
    </svg>
  )},
  { key: 'jambes', label: 'Jambes', icon: (color = 'white') => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...S} stroke={color}>
      {/* Deux cuisses / jambes vues de face */}
      <path d="M4 3 L10 3 L11 13 L10 21 L7 21 L6 13 L5 21 L2 21 L3 13 Z"/>
      <path d="M14 3 L20 3 L21 13 L20 21 L17 21 L16 13 L15 21 L12 21 L13 13 Z"/>
    </svg>
  )},
  { key: 'epaules', label: 'Épaules', icon: (color = 'white') => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...S} stroke={color}>
      {/* Deltoïdes — dômes arrondis sur les épaules */}
      <path d="M12 7 Q8 7 5 10 L3 14 L7 14 L8.5 12 Q10 10 12 10 Q14 10 15.5 12 L17 14 L21 14 L19 10 Q16 7 12 7 Z"/>
      <path d="M7 14 L7 21 L17 21 L17 14"/>
    </svg>
  )},
  { key: 'abdos', label: 'Abdos', icon: (color = 'white') => (
    <svg width="18" height="18" viewBox="0 0 24 24" {...S} stroke={color}>
      {/* Grille abdominale — 3 rangées de 2 blocs */}
      <rect x="5" y="3" width="5" height="4" rx="1"/>
      <rect x="14" y="3" width="5" height="4" rx="1"/>
      <rect x="5" y="10" width="5" height="4" rx="1"/>
      <rect x="14" y="10" width="5" height="4" rx="1"/>
      <rect x="5" y="17" width="5" height="4" rx="1"/>
      <rect x="14" y="17" width="5" height="4" rx="1"/>
    </svg>
  )},
]

function CardioIcon({ color = 'white', size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <path d="M13.49 5.48c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm-3.6 13.9l1-4.4 2.1 2v6h2v-7.5l-2.1-2 .6-3c1.3 1.5 3.3 2.5 5.5 2.5v-2c-1.9 0-3.5-1-4.3-2.4l-1-1.6c-.4-.6-1-1-1.7-1-.3 0-.5.1-.8.1l-5.2 2.2v4.7h2v-3.4l1.8-.7-1.6 8.1-4.9-1-.4 2 7 1.4z"/>
    </svg>
  )
}

function MuscleIcon({ muscleKey, type, size = 18, color = 'white' }) {
  if (type === 'cardio') return <MuscleFigure muscle="cardio" size={Math.round(size * 1.6)} />
  const m = MUSCLES.find(m => m.key === muscleKey)
  if (!m) return <DumbbellIcon size={size} color={color} />
  return <MuscleFigure muscle={m.key} size={Math.round(size * 1.6)} />
}

function DumbbellIcon({ size = 18, color = 'white' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <path d="M20.57 14.86L22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29l-1.43-1.43z" />
    </svg>
  )
}


function CheckCircleFilled({ onClick }) {
  return (
    <button onClick={onClick} className="shrink-0 min-w-0 min-h-0">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="rgb(var(--color-primary))">
        <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
      </svg>
    </button>
  )
}

function CheckCircleOutline({ onClick, disabled }) {
  return (
    <button onClick={onClick} disabled={disabled} className={`shrink-0 min-w-0 min-h-0 transition-opacity ${disabled ? 'opacity-25' : ''}`}>
      <svg width="22" height="22" viewBox="0 0 24 24">
        <path
          d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 18c-4.41 0-8-3.59-8-8s3.59-8 8-8 8 3.59 8 8-3.59 8-8 8zm3.88-11.71L10 14.17l-1.88-1.88a.996.996 0 10-1.41 1.41l2.59 2.59c.39.39 1.02.39 1.41 0L17.3 9.7a.996.996 0 000-1.41c-.39-.39-1.03-.39-1.42 0z"
          fill="rgb(var(--color-primary))"
        />
      </svg>
    </button>
  )
}

// Ligne de série : glisser vers la gauche pour la supprimer (remplace la croix)
// Glisser une ligne vers la gauche révèle « Supprimer » ; seul le toucher du bouton supprime
// (demande utilisateur 2026-12-22). Glisser vers la droite ou toucher la ligne referme.
const SWIPE_OPEN = -116
function SwipeToDelete({ children, onDelete, disabled = false }) {
  const [dx, setDx] = useState(0)
  const [gone, setGone] = useState(false)
  const start = useRef(null)
  if (disabled) return children
  const onStart = (e) => { const t = e.touches[0]; start.current = { x: t.clientX, y: t.clientY, lock: null, base: dx } }
  const onMove = (e) => {
    const s0 = start.current; if (!s0) return
    const t = e.touches[0], mx = t.clientX - s0.x, my = t.clientY - s0.y
    if (s0.lock === null && (Math.abs(mx) > 8 || Math.abs(my) > 8)) s0.lock = Math.abs(mx) > Math.abs(my) ? 'x' : 'y'
    if (s0.lock === 'x') { e.stopPropagation(); s0.cur = Math.max(-170, Math.min(0, s0.base + mx)); setDx(s0.cur) }
  }
  const onEnd = (e) => {
    const s0 = start.current; start.current = null
    if (s0?.lock === 'x') e.stopPropagation()
    if (s0?.lock === 'x') setDx((s0.cur ?? s0.base) < SWIPE_OPEN / 2 ? SWIPE_OPEN : 0)
  }
  const remove = () => { setGone(true); setDx(-480); setTimeout(onDelete, 180) }
  return (
    <div className="relative overflow-hidden group" style={gone ? { maxHeight: 0, transition: 'max-height .18s ease .1s' } : { maxHeight: 80 }}>
      <button type="button" onClick={remove} tabIndex={dx ? 0 : -1} aria-hidden={!dx}
        className="absolute inset-y-0 right-0 flex items-center justify-center gap-1.5 bg-danger text-white text-[12px] font-semibold"
        style={{ width: -SWIPE_OPEN, opacity: Math.min(1, -dx / 60), minHeight: 0 }}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 7h16M9 7V4.5h6V7M6.5 7l1 13h9l1-13" /></svg>
        Supprimer
      </button>
      <div onTouchStart={onStart} onTouchMove={onMove} onTouchEnd={onEnd}
        onClickCapture={(e) => { if (dx) { e.stopPropagation(); e.preventDefault(); setDx(0) } }}
        className="relative"
        style={{ transform: `translateX(${dx}px)`, transition: start.current ? 'none' : 'transform .2s ease', touchAction: 'pan-y' }}>
        {children}
      </div>
      {/* PC : pas de glissement à la souris, une croix prend la place du numéro au survol */}
      <button type="button" onClick={remove} aria-label="Supprimer" style={{ minWidth: 0, minHeight: 0 }}
        className="hidden pc:flex absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-elevated border border-line-strong items-center justify-center text-dark opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )
}

// Jour de récupération déclaré (health_logs.is_recovery) : différent d'une journée vide
function RecoveryCard({ onRemove }) {
  return (
    <div className="relative overflow-hidden rounded-[24px] border border-line bg-surface p-5 flex items-center gap-4">
      <div className="voile absolute inset-0 pointer-events-none" style={{ background: teinte('radial-gradient(90% 120% at 100% 0%, rgba(127,212,240,0.20), transparent 60%), radial-gradient(80% 100% at 0% 100%, rgba(183,169,247,0.16), transparent 60%)') }} />
      <div className="relative w-14 h-14 shrink-0 rounded-full flex items-center justify-center" style={{ background: teinte('rgba(127,212,240,0.16)'), color: teinte('#7FD4F0') }}>
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
      </div>
      <div className="relative flex-1 min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color: teinte('#7FD4F0') }}>Récupération</p>
        <p className="text-[20px] font-semibold tracking-tight text-dark leading-tight mt-0.5">Jour de repos</p>
        <p className="text-[13px] text-muted mt-1">Le corps se reconstruit. Un jour de repos ne compte pas dans ta série.</p>
        {onRemove && (
          <button onClick={onRemove} className="mt-2 text-[12px] font-medium text-muted underline underline-offset-2" style={{ minHeight: 0 }}>
            Ce n'était pas un jour de repos
          </button>
        )}
      </div>
    </div>
  )
}

export default function Sport() {
  const { user } = useAuth()
  const { theme } = useTheme()
  const isCottagecore = theme === 'cottagecore'
  const [weekStart, setWeekStart] = useState(() => getWeekStart(new Date()))
  const [selectedDate, setSelectedDate] = useState(TODAY)
  const [weekSessions, setWeekSessions] = useRemembered('sport.week', [])
  const [weekRecovery, setWeekRecovery] = useRemembered('sport.recovery', new Set())
  const [recoveryError, setRecoveryError] = useState(false)
  const [streakStatus, setStreakStatus] = useState(null) // { streak, atRisk } : alerte du 3e jour sans sport
  const [dayExercises, setDayExercises] = useState([])
  const [daySessionId, setDaySessionId] = useState(null)
  const [timing, setTiming] = useState(null) // { started_at, ended_at, hr } de la séance du jour affiché
  const [timingError, setTimingError] = useState('')
  const [heartNote, setHeartNote] = useState('')
  const justFinished = useRef(false)
  const [showAddExercise, setShowAddExercise] = useState(false)
  const [newExerciseName, setNewExerciseName] = useState('')
  const [newExerciseType, setNewExerciseType] = useState('strength')
  const [newExerciseMuscle, setNewExerciseMuscle] = useState(null)
  const [filterMuscle, setFilterMuscle] = useState(null)
  const [editingExercise, setEditingExercise] = useState(null) // { id, name, muscle }
  const [infoExercise, setInfoExercise] = useState(null) // fiche d'aide de l'exercice (toucher l'icône ou le nom)
  const [lastPerfs, setLastPerfs] = useState({})
  const [addingSet, setAddingSet] = useState({}) // { [exoId]: Array<{weight, reps, duration}> }
  const [editingSet, setEditingSet] = useState({}) // { [setId]: {weight, reps, duration} }
  const [allExercises, setAllExercises] = useState([]) // { name, muscle, type }
  const [saving, setSaving] = useState(false)
  const [loading, setLoading] = useState(false)
  const [showTemplates, setShowTemplates] = useState(false)
  const [showGenerator, setShowGenerator] = useState(false)
  const [bodyWeight, setBodyWeight] = useState(null) // dernier poids saisi (health_logs) : charges moyennes
  const [templates, setTemplates] = useState(null)
  const [templatesError, setTemplatesError] = useState(false)
  const [editingTemplate, setEditingTemplate] = useState(null) // null | { id?, name, exercises }
  const [applying, setApplying] = useState(false)
  const [importing, setImporting] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const plans = useRef(new Map()) // nom (minuscule) → { sets, reps } de la séance type copiée
  // Séries saisies mais pas encore validées : gardées dans localStorage par jour, pour les retrouver
  // si on quitte l'app (clé sport_pending_<date>). pendingReady = jour dont le brouillon est déjà restauré.
  const pendingReady = useRef(null)
  const [streakModal, setStreakModal] = useState(null) // { before, after } après la dernière série du jour

  const weekStartStr = toDateStr(weekStart)
  const isCurrentWeek = weekStartStr === CURRENT_WEEK_START
  const canGoNext = !isCurrentWeek

  // Fetch sessions for week (calendar dots)
  useEffect(() => {
    if (!user) return
    const weekEnd = addDays(weekStart, 6)
    supabase
      .from('sport_sessions')
      .select('id, session_date, sport_exercises(type)')
      .eq('user_id', user.id)
      .gte('session_date', toDateStr(weekStart))
      .lte('session_date', toDateStr(weekEnd))
      .then(({ data }) => setWeekSessions(data ?? []))
    // Jours de récup déclarés (accueil → bouton « Récup ») : icône lune dans la semaine
    supabase
      .from('health_logs')
      .select('log_date')
      .eq('user_id', user.id)
      .eq('is_recovery', true)
      .gte('log_date', toDateStr(weekStart))
      .lte('log_date', toDateStr(weekEnd))
      .then(({ data }) => setWeekRecovery(new Set((data ?? []).map(r => r.log_date))))
  }, [user, weekStartStr])

  // Dernier poids de corps connu (accueil → Poids) pour les charges moyennes et le générateur
  useEffect(() => {
    if (!user) return
    supabase
      .from('health_logs')
      .select('log_date, weight_kg')
      .eq('user_id', user.id)
      .not('weight_kg', 'is', null)
      .order('log_date', { ascending: false })
      .limit(1)
      .then(({ data }) => { const w = Number(data?.[0]?.weight_kg); if (w > 0) setBodyWeight(w) })
  }, [user])

  // Chronos oubliés (app fermée sans terminer) : refermés à l'ouverture de Sport
  useEffect(() => {
    if (!user) return
    closeForgottenSessions(user.id).then(changed => { if (changed) setReloadKey(k => k + 1) }).catch(() => {})
  }, [user])

  // Séance finie depuis peu et sans pouls : on le demande à la Fitbit (il arrive quand la montre s'est synchronisée)
  useEffect(() => {
    setHeartNote('')
    if (!daySessionId || !timing?.ended_at || timing.hr || Date.now() - Date.parse(timing.ended_at) > 3 * 86400_000) return
    let gone = false
    const force = justFinished.current
    justFinished.current = false
    fitbit.sync(force).then(async r => {
      if (gone || !r?.connected) return
      if (r.heart === false) { setHeartNote('Pour voir ton pouls ici, autorise la fréquence cardiaque dans Santé.'); return }
      const { data } = await supabase.from('sport_sessions').select('hr').eq('id', daySessionId).maybeSingle()
      if (gone) return
      if (data?.hr) setTiming(t => ({ ...t, hr: data.hr }))
      else if (r.heart) setHeartNote('Ton pouls arrivera après la synchro de ta montre.')
    }).catch(() => {})
    return () => { gone = true }
  }, [daySessionId, timing?.ended_at])

  // Fetch exercises for selected day + their last perfs
  useEffect(() => {
    if (!user) return
    setLoading(true)
    pendingReady.current = null
    setDayExercises([])
    setDaySessionId(null)
    setTiming(null)
    setTimingError('')
    setLastPerfs({})
    setAddingSet({})
    setEditingSet({})

    supabase
      .from('sport_sessions')
      // * : reste valide tant que sport_heart.sql n'est pas lancé
      .select('*, sport_exercises(id, name, type, muscle, position, sport_sets(id, set_number, reps, weight_kg, duration_seconds, kcal))')
      .eq('user_id', user.id)
      .eq('session_date', selectedDate)
      .order('created_at')
      .limit(1)
      .then(async ({ data: sessions }) => {
        if (!sessions?.length) { setLoading(false); return }
        const { sport_exercises: exercises, ...session } = sessions[0]
        const sid = session.id
        setDaySessionId(sid)
        setTiming(session)

        const list = (exercises ?? []).sort((a, b) => (a.position ?? 0) - (b.position ?? 0)).map(e => ({
          ...e,
          sport_sets: (e.sport_sets ?? []).sort((a, b) => a.set_number - b.set_number),
        }))
        setDayExercises(list)
        setLoading(false)

        // Load last perfs for all exercises — one query per unique name, then pick most recent
        const uniqueNames = [...new Set(list.map(e => e.name))]
        const { data: perfRows } = await supabase
          .from('sport_exercises')
          .select('name, type, sport_sets(set_number, reps, weight_kg, duration_seconds, kcal), sport_sessions!inner(id, session_date, user_id)')
          .eq('sport_sessions.user_id', user.id)
          .neq('sport_sessions.id', sid)
          .in('name', uniqueNames)
          .order('sport_sessions(session_date)', { ascending: false })

        const perfs = {}
        for (const name of uniqueNames) {
          const rows = (perfRows ?? []).filter(r => r.name === name)
          if (!rows.length) { perfs[name] = null; continue }
          // pick the row with the most recent session_date
          const best = rows.reduce((a, b) =>
            (a.sport_sessions?.session_date ?? '') >= (b.sport_sessions?.session_date ?? '') ? a : b
          )
          const exo = list.find(e => e.name === name)
          perfs[name] = {
            date: best.sport_sessions?.session_date,
            sets: best.sport_sets,
            type: exo?.type,
          }
        }
        setLastPerfs(perfs)
        // Exercices sans série : on ouvre directement les séries prévues
        const open = {}
        for (const e of list) {
          if (e.sport_sets.length) continue
          const key = e.name.toLowerCase()
          open[e.id] = plannedRows(e.type, perfs[e.name], plans.current.get(key))
          plans.current.delete(key)
        }
        let saved = {}
        try { saved = JSON.parse(localStorage.getItem(`sport_pending_${selectedDate}`) ?? '{}') } catch { /* brouillon illisible */ }
        const restored = {}
        for (const e of list) if (Array.isArray(saved[e.id]) && saved[e.id].length) restored[e.id] = saved[e.id]
        pendingReady.current = selectedDate
        setAddingSet(prev => ({ ...open, ...restored, ...prev }))
      })
  }, [user, selectedDate, reloadKey])

  // Sauvegarde du brouillon de séries à chaque modification
  useEffect(() => {
    if (pendingReady.current !== selectedDate) return
    const key = `sport_pending_${selectedDate}`
    const kept = Object.fromEntries(Object.entries(addingSet).filter(([, rows]) => rows?.length))
    try {
      if (Object.keys(kept).length) localStorage.setItem(key, JSON.stringify(kept))
      else localStorage.removeItem(key)
    } catch { /* quota */ }
  }, [addingSet, selectedDate])

  // ── Séances types (sport_templates) ──
  const fetchTemplates = async () => {
    const { data, error } = await supabase
      .from('sport_templates')
      .select('id, name, exercises, position')
      .eq('user_id', user.id)
      .order('position')
      .order('created_at')
    if (error) { setTemplatesError(true); return }
    setTemplatesError(false)
    // Première utilisation : on crée les séances types de base (une seule fois)
    const seededKey = `sport_templates_seeded_${user.id}`
    if (!data?.length && !localStorage.getItem(seededKey)) {
      localStorage.setItem(seededKey, '1')
      // D'abord d'après les séances déjà faites, sinon des séances de base
      const fromHistory = templatesFromHistory(await fetchPastSessions())
      const base = fromHistory.length ? fromHistory : DEFAULT_TEMPLATES
      const { data: seeded } = await supabase
        .from('sport_templates')
        .insert(base.map((t, i) => ({ ...t, user_id: user.id, position: i })))
        .select('id, name, exercises, position')
      setTemplates(seeded ?? [])
      return
    }
    setTemplates(data ?? [])
  }

  const fetchPastSessions = async () => {
    const { data } = await supabase
      .from('sport_sessions')
      .select('session_date, sport_exercises(name, type, muscle, position)')
      .eq('user_id', user.id)
      .order('session_date', { ascending: false })
      .limit(120)
    return (data ?? []).map(s => ({ ...s, sport_exercises: [...(s.sport_exercises ?? [])].sort((a, b) => (a.position ?? 0) - (b.position ?? 0)) }))
  }

  // Crée / met à jour des séances types à partir des séances passées (même nom = mis à jour)
  const importFromHistory = async () => {
    setImporting(true)
    const fromHistory = templatesFromHistory(await fetchPastSessions())
    const byName = new Map((templates ?? []).map(t => [t.name.toLowerCase(), t]))
    let pos = templates?.length ?? 0
    for (const t of fromHistory) {
      const existing = byName.get(t.name.toLowerCase())
      if (existing) await supabase.from('sport_templates').update({ exercises: t.exercises }).eq('id', existing.id)
      else await supabase.from('sport_templates').insert({ ...t, user_id: user.id, position: pos++ })
    }
    setImporting(false)
    fetchTemplates()
  }

  const openTemplates = () => {
    setShowTemplates(true)
    if (user) fetchTemplates()
  }

  // Déclare / retire un jour de repos (même champ que le bouton « Récup » de l'accueil)
  const setRecovery = async (date, on) => {
    if (!user) return
    setRecoveryError(false)
    setWeekRecovery(prev => { const next = new Set(prev); on ? next.add(date) : next.delete(date); return next })
    const { error } = await supabase.from('health_logs').upsert({
      user_id: user.id, log_date: date, is_recovery: on, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,log_date' })
    if (error) {
      setRecoveryError(true)
      setWeekRecovery(prev => { const next = new Set(prev); on ? next.delete(date) : next.add(date); return next })
    }
  }

  const applyTemplate = async (tpl) => {
    setApplying(true)
    const sid = await ensureSession()
    if (!sid) { setApplying(false); return }
    const existing = new Set(dayExercises.map(e => e.name.toLowerCase()))
    tpl.exercises.forEach(e => plans.current.set(e.name.toLowerCase(), { sets: e.sets, reps: e.reps, weight: e.weight ?? null }))
    const rows = tpl.exercises
      .filter(e => !existing.has(e.name.toLowerCase()))
      .map((e, i) => ({ session_id: sid, name: e.name, type: e.type ?? 'strength', muscle: e.muscle ?? null, position: dayExercises.length + i }))
    if (rows.length) await supabase.from('sport_exercises').insert(rows)
    setApplying(false)
    setShowTemplates(false)
    setShowGenerator(false)
    setReloadKey(k => k + 1)
    setWeekSessions(prev => prev.map(s => s.id === sid ? { ...s, sport_exercises: [...(s.sport_exercises ?? []), ...rows.map(r => ({ type: r.type }))] } : s))
  }

  const saveTemplate = async ({ name, exercises }) => {
    if (editingTemplate?.id) {
      await supabase.from('sport_templates').update({ name, exercises }).eq('id', editingTemplate.id)
    } else {
      await supabase.from('sport_templates').insert({ user_id: user.id, name, exercises, position: templates?.length ?? 0 })
    }
    setEditingTemplate(null)
    fetchTemplates()
  }

  const deleteTemplate = async (tpl) => {
    await supabase.from('sport_templates').delete().eq('id', tpl.id)
    setEditingTemplate(null)
    fetchTemplates()
  }

  // Autocomplete
  useEffect(() => {
    if (!user) return
    supabase
      .from('sport_exercises')
      .select('name, muscle, type, sport_sessions!inner(user_id)')
      .eq('sport_sessions.user_id', user.id)
      .then(({ data }) => {
        if (data) {
          const seen = new Map()
          data.forEach(e => { if (!seen.has(e.name)) seen.set(e.name, e) })
          setAllExercises([...seen.values()].map(({ name, muscle, type }) => ({ name, muscle, type })).sort((a, b) => a.name.localeCompare(b.name)))
        }
      })
  }, [user, daySessionId])

  const ensureSession = async () => {
    if (daySessionId) return daySessionId
    const { data } = await supabase
      .from('sport_sessions')
      .insert({ user_id: user.id, session_date: selectedDate })
      .select().single()
    if (data) {
      setDaySessionId(data.id)
      setTiming(data)
      setWeekSessions(prev => [...prev, data])
      return data.id
    }
    return null
  }

  // ── Chrono de la séance ──
  const saveTiming = async (patch) => {
    const before = timing
    setTimingError('')
    setTiming(t => ({ ...t, ...patch })) // le chrono part tout de suite
    const { error } = await supabase.from('sport_sessions').update(patch).eq('id', daySessionId)
    if (!error) return
    setTiming(before)
    setTimingError(/started_at|ended_at|'hr'/.test(error.message ?? '')
      ? 'Pour activer le chrono, lance supabase/sport_heart.sql dans Supabase.'
      : 'Le chrono n’a pas pu être enregistré. Réessaie.')
  }
  const startSession = () => saveTiming({ started_at: new Date().toISOString(), ended_at: null, hr: null })
  const resumeSession = () => saveTiming({ ended_at: null, hr: null })
  const finishSession = () => { justFinished.current = true; return saveTiming({ ended_at: new Date().toISOString() }) }

  const handleAddExercise = async (picked) => {
    const name = (picked?.name ?? newExerciseName).trim()
    if (!name) return
    const type = picked ? (picked.type ?? 'strength') : newExerciseType
    const muscle = picked ? (type === 'cardio' ? null : picked.muscle ?? null) : newExerciseMuscle
    setSaving(true)
    const sid = await ensureSession()
    if (!sid) { setSaving(false); return }
    const { data: exo } = await supabase
      .from('sport_exercises')
      .insert({ session_id: sid, name, type, muscle, position: dayExercises.length })
      .select().single()
    setSaving(false)
    if (exo) {
      const newExo = { ...exo, sport_sets: [] }
      setDayExercises(prev => [...prev, newExo])
      setShowAddExercise(false)
      setNewExerciseName('')
      setNewExerciseType('strength')
      setNewExerciseMuscle(null)
      setFilterMuscle(null)
      // Ouvre tout de suite les séries (affinées dès que la dernière perf. est connue)
      setAddingSet(prev => ({ ...prev, [exo.id]: plannedRows(exo.type, null, null) }))
      supabase
        .from('sport_sessions')
        .select(`id, session_date, sport_exercises!inner(name, type, sport_sets(set_number, reps, weight_kg, duration_seconds, kcal))`)
        .eq('user_id', user.id)
        .eq('sport_exercises.name', exo.name)
        .neq('id', sid)
        .order('session_date', { ascending: false })
        .limit(1)
        .then(({ data }) => {
          const perf = data?.length
            ? { date: data[0].session_date, sets: [...(data[0].sport_exercises[0].sport_sets ?? [])].sort((a, b) => a.set_number - b.set_number), type: exo.type }
            : null
          setLastPerfs(prev => ({ ...prev, [exo.name]: perf }))
          if (perf) setAddingSet(prev => {
            const rows = prev[exo.id] ?? []
            const untouched = rows.every(r => !r.touched)
            return untouched ? { ...prev, [exo.id]: plannedRows(exo.type, perf, null) } : prev
          })
        })
    }
  }

  const handleDeleteSet = async (exo, setId) => {
    await supabase.from('sport_sets').delete().eq('id', setId)
    setDayExercises(prev => prev.map(e =>
      e.id === exo.id ? { ...e, sport_sets: e.sport_sets.filter(s => s.id !== setId) } : e
    ))
  }

  const handleUncheckSet = (exo, set) => {
    const row = exo.type === 'strength'
      ? { weight: set.weight_kg ?? '', reps: set.reps ?? '', duration: '' }
      : { weight: '', reps: '', duration: set.duration_seconds != null ? formatDuration(set.duration_seconds) : '', kcal: set.kcal ?? '' }
    setEditingSet(prev => ({ ...prev, [set.id]: row }))
  }

  const handleUpdateSet = async (exo, set) => {
    const inputs = editingSet[set.id] ?? {}
    const patch = {}
    if (exo.type === 'strength') {
      patch.reps = parseInt(inputs.reps) || null
      patch.weight_kg = parseFloat(inputs.weight) || null
    } else {
      patch.duration_seconds = parseDuration(inputs.duration)
      patch.kcal = parseInt(inputs.kcal) || null
    }
    await supabase.from('sport_sets').update(patch).eq('id', set.id)
    setDayExercises(prev => prev.map(e =>
      e.id === exo.id ? { ...e, sport_sets: e.sport_sets.map(s => s.id === set.id ? { ...s, ...patch } : s) } : e
    ))
    setEditingSet(prev => { const n = { ...prev }; delete n[set.id]; return n })
  }

  const handleSaveExercise = async () => {
    if (!editingExercise || !editingExercise.name.trim()) return
    await supabase.from('sport_exercises').update({ name: editingExercise.name.trim(), muscle: editingExercise.muscle }).eq('id', editingExercise.id)
    setDayExercises(prev => prev.map(e => e.id === editingExercise.id ? { ...e, name: editingExercise.name.trim(), muscle: editingExercise.muscle } : e))
    setEditingExercise(null)
  }

  const handleDeleteExercise = async (exoId) => {
    await supabase.from('sport_exercises').delete().eq('id', exoId)
    setDayExercises(prev => prev.filter(e => e.id !== exoId))
    setAddingSet(prev => { const n = { ...prev }; delete n[exoId]; return n })
  }

  const handleAddSet = async (exo, pendingIndex) => {
    // Débloque le son de fin de repos pendant le toucher (le navigateur l'exige), avant tout await
    if (exo.type === 'strength') primeRestAudio()
    const rows = addingSet[exo.id] ?? []
    const inputs = rows[pendingIndex] ?? {}
    const setNumber = Math.max(0, ...(exo.sport_sets ?? []).map(s => s.set_number ?? 0)) + 1
    const payload = { exercise_id: exo.id, set_number: setNumber }
    if (exo.type === 'strength') {
      payload.reps = parseInt(inputs.reps) || null
      payload.weight_kg = parseFloat(inputs.weight) || null
    } else {
      payload.duration_seconds = parseDuration(inputs.duration)
      payload.kcal = parseInt(inputs.kcal) || null
    }
    setSaving(true)
    const { data: newSet } = await supabase.from('sport_sets').insert(payload).select().single()
    setSaving(false)
    if (newSet) {
      // Dernière série de la journée : tous les exercices ont une série et plus aucune série en attente
      const pendingLeft = Object.entries(addingSet).reduce((n, [id, r]) => n + (r?.length ?? 0) - (id === String(exo.id) ? 1 : 0), 0)
      const wasDone = dayExercises.every(e => e.sport_sets.length > 0) && Object.values(addingSet).every(r => !r?.length)
      const nowDone = pendingLeft === 0 && dayExercises.every(e => e.id === exo.id || e.sport_sets.length > 0)
      setDayExercises(prev => prev.map(e =>
        e.id === exo.id ? { ...e, sport_sets: [...e.sport_sets, newSet] } : e
      ))
      setAddingSet(prev => {
        const next = [...(prev[exo.id] ?? [])]
        next.splice(pendingIndex, 1)
        return { ...prev, [exo.id]: next }
      })
      if (nowDone) {
        if (running) finishSession() // dernière série validée : le chrono s'arrête tout seul
        // Pas de récup après la dernière série ; on fête la série de jours si c'est aujourd'hui
        if (!wasDone && selectedDate === TODAY) fetchStreakChange(user.id).then(setStreakModal).catch(() => {})
      } else if (exo.type === 'strength') startRest()
    }
  }

  const running = !!timing?.started_at && !timing.ended_at
  const timed = !!timing?.started_at && !!timing.ended_at

  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i))

  const selectedLabel = selectedDate === TODAY
    ? "Aujourd'hui"
    : new Date(selectedDate + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  const weekLabel = isCurrentWeek
    ? 'Cette semaine'
    : `${weekStart.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })} – ${addDays(weekStart, 6).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })}`

  const carouselRef = useRef(null)
  const [activeExo, setActiveExo] = useState(0)
  useEffect(() => { carouselRef.current?.scrollTo({ left: 0 }); setActiveExo(0) }, [selectedDate])
  const onCarouselScroll = (ev) => {
    const el = ev.currentTarget
    setActiveExo(Math.round(el.scrollLeft / (el.clientWidth - 20)))
  }
  const sessionDone = dayExercises.length > 0 && dayExercises.every(e => e.sport_sets.length > 0 && !(addingSet[e.id]?.length))

  // Alerte « 3e jour sans sport » (recalculée quand la séance du jour se termine ou qu'une récup est déclarée)
  const restToday = weekRecovery.has(TODAY)
  const todayDone = selectedDate === TODAY && sessionDone
  useEffect(() => {
    if (!user) return
    fetchStreakStatus(user.id).then(setStreakStatus).catch(() => {})
  }, [user, restToday, todayDone])

  return (
    <div className="relative min-h-dvh bg-base overflow-hidden">
      {/* Blobs décoratifs */}
      <div className="absolute top-[-80px] left-[-60px] w-[320px] h-[320px] rounded-full bg-[#c4b5fd] opacity-20 blur-3xl blob pointer-events-none" />
      <div className="absolute top-[200px] right-[-80px] w-[260px] h-[260px] rounded-full bg-[#a5f3fc] opacity-15 blur-3xl blob pointer-events-none" />
      <div className="absolute top-[460px] left-[40px] w-[240px] h-[240px] rounded-full bg-[#fde68a] opacity-15 blur-3xl blob pointer-events-none" />


      <AppHeader title="Sport" />

      <main className="relative pt-[92px] pb-28 px-4 pc:px-8 pc:pb-10">
      <div className="max-w-xl mx-auto flex flex-col gap-4 pc-page pc:grid pc:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] pc:items-start pc:[grid-template-rows:auto_auto_1fr]">
      {/* ── Semaine ── */}
      <div className="bg-surface border border-line cc-border rounded-[24px] p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <button onClick={() => setWeekStart(prev => addDays(prev, -7))} className="w-9 h-9 rounded-full bg-soft flex items-center justify-center" aria-label="Semaine précédente">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="rgb(var(--color-dark))"><path d="M15.41 7.41L14 6l-6 6 6 6 1.41-1.41L10.83 12z" /></svg>
          </button>
          <span className="text-[14px] font-semibold text-dark">{weekLabel}</span>
          <button
            onClick={() => canGoNext && setWeekStart(prev => addDays(prev, 7))}
            disabled={!canGoNext}
            className={`w-9 h-9 rounded-full bg-soft flex items-center justify-center ${!canGoNext ? 'opacity-20' : ''}`}
            aria-label="Semaine suivante"
          >
            <svg width="24" height="24" viewBox="0 0 24 24" fill="rgb(var(--color-dark))"><path d="M10 6L8.59 7.41 13.17 12l-4.58 4.59L10 18l6-6z" /></svg>
          </button>
        </div>

        <div className="flex gap-[2px] items-center">
          {weekDays.map((day, i) => {
            const dateStr = toDateStr(day)
            const isSelected = dateStr === selectedDate
            const isToday = dateStr === TODAY
            const session = weekSessions.find(s => s.session_date === dateStr)
            const exoTypes = session?.sport_exercises ?? []
            const hasSession = exoTypes.length > 0
            const hasCardio = exoTypes.some(e => e.type === 'cardio')
            const sessionType = hasSession ? (hasCardio ? 'cardio' : 'strength') : null
            const isFuture = dateStr > TODAY
            return (
              <button
                key={dateStr}
                onClick={() => !isFuture && setSelectedDate(dateStr)}
                disabled={isFuture}
                style={{ minWidth: 0, minHeight: 0 }}
                className={`flex flex-1 min-w-0 flex-col h-[56px] items-center justify-center gap-[6px] overflow-hidden px-[2px] rounded-full transition-colors ${
                  isSelected ? 'bg-primary' : isToday ? 'border border-line-strong' : ''
                } ${isFuture ? 'cursor-default' : ''}`}
              >
                <span className={`text-[12px] font-semibold leading-none ${isSelected ? 'text-on-primary' : isFuture ? 'text-accent' : 'text-muted'}`}>
                  {DAY_LABELS[i]}
                </span>
                <div className="h-[14px] flex items-center justify-center">
                  {hasSession && (sessionType === 'cardio'
                    ? <CardioIcon size={12} color={isSelected ? 'rgb(var(--color-on-primary))' : 'rgb(var(--color-primary))'} />
                    : <DumbbellIcon size={12} color={isSelected ? 'rgb(var(--color-on-primary))' : 'rgb(var(--color-primary))'} />
                  )}
                  {!hasSession && weekRecovery.has(dateStr) && (
                    <MoonIcon size={11} color={isSelected ? 'rgb(var(--color-on-primary))' : 'rgb(var(--color-muted))'} />
                  )}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Content. PC : alertes et bilan sous la semaine, exercices (ou journée vide) dans la colonne de droite */}
      <div className="flex flex-col gap-3 pc:contents">

        <div className="contents pc:flex pc:flex-col pc:gap-3 pc:min-w-0 pc:empty:hidden">
        {selectedDate === TODAY && streakStatus?.atRisk && !sessionDone && (
          <StreakAlert streak={streakStatus.streak} />
        )}

        </div>

        <div className="contents pc:flex pc:flex-col pc:gap-3 pc:min-w-0 pc:empty:hidden pc:col-start-2 pc:row-start-1 pc:row-span-3">
        {loading && (
          <div className="h-[120px] rounded-[24px] bg-surface border border-line animate-pulse" />
        )}

        {!loading && dayExercises.length === 0 && (weekRecovery.has(selectedDate)
          ? <RecoveryCard onRemove={selectedDate < TODAY ? () => setRecovery(selectedDate, false) : null} />
          : <EmptyState kicker="Rien de prévu" title="Aucun exercice" />
        )}

        {/* Jour vide passé : on peut le déclarer jour de repos (compte dans la série) */}
        {!loading && dayExercises.length === 0 && selectedDate < TODAY && !weekRecovery.has(selectedDate) && (
          <button
            onClick={() => setRecovery(selectedDate, true)}
            className="h-12 w-full rounded-full bg-elevated border border-line-strong text-[14px] font-semibold text-dark flex items-center justify-center gap-2"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke={teinte('#7FD4F0')} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" /></svg>
            C'était un jour de repos
          </button>
        )}
        {recoveryError && <p className="text-[12px] text-danger text-center -mt-1">Impossible d'enregistrer le jour de repos. Réessaie.</p>}

        </div>

        <div className="contents pc:flex pc:flex-col pc:gap-3 pc:min-w-0 pc:empty:hidden">
        {!loading && sessionDone && (
          <SessionDoneCard exercises={dayExercises}>
            {timed && <SessionTimeRow session={timing} note={heartNote} />}
            {/* Progression : seulement sur la carte de séance validée */}
            {user && (
              <SportProgress
                embedded
                user={user}
                dayExercises={dayExercises}
                selectedDate={selectedDate}
                bodyWeight={bodyWeight}
                refreshKey={dayExercises.reduce((n, e) => n + e.sport_sets.length, 0)}
                renderIcon={(muscle, type) => <MuscleIcon muscleKey={muscle} type={type} size={14} color="rgb(var(--color-dark))" />}
              />
            )}
          </SessionDoneCard>
        )}

        {/* Séance arrêtée avant la fin : son temps reste visible */}
        {!loading && timed && !sessionDone && dayExercises.length > 0 && (
          <div className="rounded-[24px] border border-line bg-surface p-4">
            <SessionTimeRow session={timing} note={heartNote} />
          </div>
        )}
        {timingError && <p role="alert" className="text-[12px] text-danger text-center">{timingError}</p>}

        </div>

        {!loading && dayExercises.length > 0 && (
        <div className="flex flex-col gap-3 pc:col-start-2 pc:row-start-1 pc:row-span-3 pc:min-w-0">
        {/* Carrousel : un exercice par écran, glisser pour passer au suivant */}
        <div ref={carouselRef} onScroll={onCarouselScroll}
          className="flex items-start pc:grid pc:grid-cols-1 xl:grid-cols-2 pc:gap-4 pc:mx-0 pc:px-0 pc:overflow-visible overflow-x-auto snap-x snap-mandatory -mx-4 px-4 gap-3 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {dayExercises.map((exo, exoIdx) => {
          const perf = lastPerfs[exo.name]
          const pendingRows = addingSet[exo.id] ?? []
          const hasSets = exo.sport_sets.length > 0
          const isDone = hasSets && pendingRows.length === 0
          const showHeaders = hasSets || pendingRows.length > 0
          const col2Label = exo.type === 'strength' ? 'KG' : 'Kcal'
          const col3Label = exo.type === 'strength' ? 'REPS' : 'Durée'

          const Z = { zIndex: 20 }
          const DECO = [
            // champignon en haut à gauche, fleur centrée en haut, feuille en bas à droite
            <>
              <Mushroom   key="a1" width={22} rotate={-15}  style={{ position:'absolute', left:-9,    top:-6,    ...Z }} />
              <Flower     key="a2" width={18} rotate={20}   style={{ position:'absolute', left:'42%', top:-10,   ...Z }} />
              <LeafBig    key="a4" width={20} rotate={15}   style={{ position:'absolute', right:-8,   top:-7,    ...Z }} />
              <LeafSmall  key="a3" width={15} rotate={-60}  style={{ position:'absolute', right:-7,   bottom:10, ...Z }} />
              <Flower     key="a5" width={14} rotate={-30}  style={{ position:'absolute', left:'35%', bottom:-8, ...Z }} />
            </>,
            // feuille en haut à droite, petite feuille centrée en bas, fleur en bas à gauche
            <>
              <LeafBig    key="b1" width={26} rotate={200}  style={{ position:'absolute', right:-10,  top:-8,    ...Z }} />
              <Mushroom   key="b4" width={20} rotate={-8}   style={{ position:'absolute', left:-8,    top:-7,    ...Z }} />
              <LeafSmall  key="b2" width={14} rotate={130}  style={{ position:'absolute', left:'38%', bottom:-7, ...Z }} />
              <Flower     key="b3" width={17} rotate={-25}  style={{ position:'absolute', left:-8,    bottom:4,  ...Z }} />
              <LeafSmall  key="b5" width={13} rotate={70}   style={{ position:'absolute', right:-5,   bottom:-6, ...Z }} />
            </>,
            // fleur en haut à gauche, champignon centré en bas, feuille en haut à droite
            <>
              <Flower     key="c1" width={18} rotate={30}   style={{ position:'absolute', left:-8,    top:6,     ...Z }} />
              <LeafSmall  key="c4" width={13} rotate={55}   style={{ position:'absolute', left:'46%', top:-7,    ...Z }} />
              <Mushroom   key="c2" width={24} rotate={8}    style={{ position:'absolute', left:'62%', bottom:-12,...Z }} />
              <LeafBig    key="c3" width={22} rotate={-20}  style={{ position:'absolute', right:-9,   top:-6,    ...Z }} />
              <Flower     key="c5" width={14} rotate={-40}  style={{ position:'absolute', left:-6,    bottom:-7, ...Z }} />
            </>,
            // feuille petite en haut à gauche, grande feuille centrée en haut, champignon en bas à droite
            <>
              <LeafSmall  key="d1" width={16} rotate={-80}  style={{ position:'absolute', left:-7,    top:8,     ...Z }} />
              <LeafBig    key="d2" width={24} rotate={-10}  style={{ position:'absolute', left:'30%', top:-12,   ...Z }} />
              <Flower     key="d4" width={16} rotate={25}   style={{ position:'absolute', right:-7,   top:-8,    ...Z }} />
              <Mushroom   key="d3" width={22} rotate={12}   style={{ position:'absolute', right:-9,   bottom:4,  ...Z }} />
              <LeafSmall  key="d5" width={13} rotate={-45}  style={{ position:'absolute', left:'50%', bottom:-7, ...Z }} />
            </>,
            // fleur en bas à droite, petite feuille en haut centré, champignon en haut à gauche
            <>
              <Mushroom   key="e1" width={20} rotate={-5}   style={{ position:'absolute', left:-9,    top:-8,    ...Z }} />
              <LeafSmall  key="e2" width={15} rotate={40}   style={{ position:'absolute', left:'58%', top:-8,    ...Z }} />
              <LeafBig    key="e4" width={22} rotate={30}   style={{ position:'absolute', left:-8,    bottom:-8, ...Z }} />
              <Flower     key="e3" width={19} rotate={-20}  style={{ position:'absolute', right:-8,   bottom:6,  ...Z }} />
              <LeafSmall  key="e5" width={13} rotate={-60}  style={{ position:'absolute', right:-6,   top:'40%', ...Z }} />
            </>,
          ]

          return (
            <div key={exo.id} className="relative snap-center shrink-0 basis-full" style={{ zIndex: dayExercises.length - exoIdx }}>
              {isCottagecore && DECO[exoIdx % DECO.length]}
            <div className="bg-surface border border-line cc-border rounded-[24px] overflow-hidden">

              {/* Exercise header */}
              <div className="flex items-center justify-between gap-3 p-4">
                <button type="button" onClick={() => setInfoExercise(exo)} aria-label={`Conseils pour ${exo.name}`} style={{ minWidth: 0, minHeight: 0 }}
                  className="flex items-center gap-3 min-w-0 text-left">
                  <div className="flex flex-col gap-[3px] min-w-0">
                    <p className="text-[16px] font-semibold tracking-tight text-dark leading-tight break-words">{exo.name}</p>
                    <p className="text-[12px] text-muted">
                      {exo.muscle ? MUSCLES.find(m => m.key === exo.muscle)?.label : (exo.type === 'strength' ? 'Musculation' : 'Cardio')}
                      <span className="text-accent"> · Conseils ›</span>
                    </p>
                  </div>
                </button>
                {!sessionDone && <div className="flex items-center gap-2 shrink-0">
                  <button aria-label="Modifier l'exercice" onClick={() => setEditingExercise({ id: exo.id, name: exo.name, muscle: exo.muscle ?? null })} className="shrink-0 w-9 h-9 rounded-full bg-soft flex items-center justify-center min-w-0 min-h-0">
                    <svg width="16" height="17" viewBox="0 0 24 24" fill="rgb(var(--color-accent))">
                      <path d="M3 17.25V21h3.75L17.81 9.94l-3.75-3.75L3 17.25zM20.71 7.04a1 1 0 000-1.41l-2.34-2.34a1 1 0 00-1.41 0l-1.83 1.83 3.75 3.75 1.83-1.83z"/>
                    </svg>
                  </button>
                  <button aria-label="Supprimer l'exercice" onClick={() => handleDeleteExercise(exo.id)} className="shrink-0 w-9 h-9 rounded-full bg-soft flex items-center justify-center min-w-0 min-h-0">
                    <svg width="18" height="20" viewBox="0 0 24 24" fill="rgb(var(--color-accent))">
                      <path d="M19 6.41L17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z" />
                    </svg>
                  </button>
                </div>}
              </div>

              {/* Visuel de l'exercice (toucher = conseils) */}
              <button type="button" onClick={() => setInfoExercise(exo)} aria-label={`Conseils pour ${exo.name}`} style={{ minWidth: 0, minHeight: 0 }}
                className="relative mx-4 h-[190px] w-[calc(100%-2rem)] rounded-[20px] bg-elevated border border-line overflow-hidden flex items-center justify-center">
                <div className="voile absolute inset-0 pointer-events-none" style={{ background: teinte('radial-gradient(60% 70% at 50% 45%, rgba(183,169,247,0.18), transparent 70%)') }} />
                {exo.type === 'cardio' || MUSCLE_FIGURES[exo.muscle]
                  ? <MuscleFigure muscle={exo.type === 'cardio' ? 'cardio' : exo.muscle} full size={176} className="relative" />
                  : <DumbbellIcon size={64} color="rgb(var(--color-muted))" />}
                <span className="absolute bottom-2.5 right-3 text-[11px] text-muted">{exoIdx + 1} / {dayExercises.length}</span>
              </button>

              <div className="h-3" />

              {/* Column headers */}
              {showHeaders && (
                <div className="flex items-center px-4 pb-1.5">
                  <span className="w-6 shrink-0" />
                  <span className="flex-1 text-center text-[11px] text-muted font-medium tracking-wide">PREC</span>
                  <span className="flex-1 text-center text-[11px] text-muted font-medium tracking-wide">{col2Label}</span>
                  <span className="flex-1 text-center text-[11px] text-muted font-medium tracking-wide">{col3Label}</span>
                  {!sessionDone && <span className="w-[22px] shrink-0" />}
                </div>
              )}

              {/* Saved set rows */}
              {exo.sport_sets.map((set, idx) => {
                const precText = getPrecText(perf, set.set_number, exo.type)
                const editing = editingSet[set.id]
                return (
                  <SwipeToDelete key={set.id} disabled onDelete={() => handleDeleteSet(exo, set.id)}>
                  <div className="flex items-center gap-1 px-4 py-[6px] bg-surface" style={{ backgroundImage: 'linear-gradient(rgb(var(--color-primary) / 0.08), rgb(var(--color-primary) / 0.08))' }}>
                    <span className="w-6 text-[14px] font-semibold text-dark shrink-0">{idx + 1}</span>
                    <div className="flex-1 flex justify-center">
                      <div className="bg-surface border border-line cc-border rounded-[10px] px-1 h-9 w-[60px] flex items-center justify-center">
                        <span className="text-[12px] text-muted">{precText}</span>
                      </div>
                    </div>
                    <div className="flex-1 flex justify-center">
                      {editing ? (
                        exo.type === 'strength' ? (
                          <input
                            type="number" inputMode="decimal" min="0" placeholder="—"
                            value={editing.weight ?? ''}
                            onChange={e => setEditingSet(prev => ({ ...prev, [set.id]: { ...prev[set.id], weight: e.target.value } }))}
                            className="w-[60px] bg-surface border border-line-strong cc-border rounded-[10px] text-[13px] text-dark text-center outline-none h-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        ) : (
                          <input
                            type="number" inputMode="numeric" min="0" placeholder="—"
                            value={editing.kcal ?? ''}
                            onChange={e => setEditingSet(prev => ({ ...prev, [set.id]: { ...prev[set.id], kcal: e.target.value } }))}
                            className="w-[60px] bg-surface border border-line-strong cc-border rounded-[10px] text-[13px] text-dark text-center outline-none h-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        )
                      ) : (
                        <div className="bg-surface border border-line cc-border rounded-[10px] px-1 h-9 w-[60px] flex items-center justify-center">
                          <span className="text-[13px] font-medium text-dark">
                            {exo.type === 'strength' ? (set.weight_kg ?? '—') : (set.kcal ?? '—')}
                          </span>
                        </div>
                      )}
                    </div>
                    <div className="flex-1 flex justify-center">
                      {editing ? (
                        exo.type === 'strength' ? (
                          <input
                            type="number" inputMode="numeric" min="0" placeholder="—"
                            value={editing.reps ?? ''}
                            onChange={e => setEditingSet(prev => ({ ...prev, [set.id]: { ...prev[set.id], reps: e.target.value } }))}
                            className="w-[60px] bg-surface border border-line-strong cc-border rounded-[10px] text-[13px] text-dark text-center outline-none h-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        ) : (
                          <input
                            type="text" placeholder="min"
                            value={editing.duration ?? ''}
                            onChange={e => setEditingSet(prev => ({ ...prev, [set.id]: { ...prev[set.id], duration: e.target.value } }))}
                            className="w-[60px] bg-surface border border-line-strong cc-border rounded-[10px] text-[13px] text-dark text-center outline-none h-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        )
                      ) : (
                        <div className="bg-surface border border-line cc-border rounded-[10px] px-1 h-9 w-[60px] flex items-center justify-center">
                          <span className="text-[13px] font-medium text-dark">
                            {exo.type === 'strength' ? (set.reps ?? '—') : formatDuration(set.duration_seconds)}
                          </span>
                        </div>
                      )}
                    </div>
                    {!sessionDone && (
                      <div className="w-[22px] shrink-0 flex justify-center">
                        {editing
                          ? <CheckCircleOutline onClick={() => handleUpdateSet(exo, set)} disabled={false} />
                          : <CheckCircleFilled onClick={() => handleUncheckSet(exo, set)} />
                        }
                      </div>
                    )}
                  </div>
                  </SwipeToDelete>
                )
              })}

              {/* Lignes en attente */}
              {pendingRows.map((pending, pi) => {
                const displayNum = exo.sport_sets.length + pi + 1
                return (
                  <SwipeToDelete key={pi} onDelete={() => setAddingSet(prev => ({ ...prev, [exo.id]: (prev[exo.id] ?? []).filter((_, j) => j !== pi) }))}>
                  <div className="flex items-center gap-1 px-4 py-[6px] bg-surface">
                    <span className="w-6 text-[14px] font-semibold text-dark shrink-0">{displayNum}</span>
                    <div className="flex-1 flex justify-center">
                      <div className="bg-surface border border-line cc-border rounded-[10px] px-1 h-9 w-[60px] flex items-center justify-center">
                        <span className="text-[12px] text-muted">
                          {getPrecText(perf, displayNum, exo.type)}
                        </span>
                      </div>
                    </div>
                    {exo.type === 'strength' ? (
                      <>
                        <div className="flex-1 flex justify-center">
                          <input
                            type="number" inputMode="decimal" min="0" placeholder="—"
                            value={pending.weight ?? ''}
                            onChange={e => setAddingSet(prev => {
                              const rows = [...(prev[exo.id] ?? [])]
                              if (pi === 0) {
                                return { ...prev, [exo.id]: rows.map(r => ({ ...r, touched: true, weight: e.target.value })) }
                              }
                              rows[pi] = { ...rows[pi], touched: true, weight: e.target.value }
                              return { ...prev, [exo.id]: rows }
                            })}
                            className="w-[60px] bg-surface border border-line-strong cc-border rounded-[10px] text-[13px] text-dark text-center outline-none h-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </div>
                        <div className="flex-1 flex justify-center">
                          <input
                            type="number" inputMode="numeric" min="0" placeholder="—"
                            value={pending.reps ?? ''}
                            onChange={e => setAddingSet(prev => {
                              const rows = [...(prev[exo.id] ?? [])]
                              rows[pi] = { ...rows[pi], touched: true, reps: e.target.value }
                              return { ...prev, [exo.id]: rows }
                            })}
                            className="w-[60px] bg-surface border border-line-strong cc-border rounded-[10px] text-[13px] text-dark text-center outline-none h-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="flex-1 flex justify-center">
                          <input
                            type="number" inputMode="numeric" min="0" placeholder="—"
                            value={pending.kcal ?? ''}
                            onChange={e => setAddingSet(prev => {
                              const rows = [...(prev[exo.id] ?? [])]
                              rows[pi] = { ...rows[pi], touched: true, kcal: e.target.value }
                              return { ...prev, [exo.id]: rows }
                            })}
                            className="w-[60px] bg-surface border border-line-strong cc-border rounded-[10px] text-[13px] text-dark text-center outline-none h-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </div>
                        <div className="flex-1 flex justify-center">
                          <input
                            type="text" placeholder="min"
                            value={pending.duration ?? ''}
                            onChange={e => setAddingSet(prev => {
                              const rows = [...(prev[exo.id] ?? [])]
                              rows[pi] = { ...rows[pi], touched: true, duration: e.target.value }
                              return { ...prev, [exo.id]: rows }
                            })}
                            className="w-[60px] bg-surface border border-line-strong cc-border rounded-[10px] text-[13px] text-dark text-center outline-none h-9 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />
                        </div>
                      </>
                    )}
                    <div className="w-[22px] shrink-0 flex items-center justify-center">
                      <CheckCircleOutline
                        onClick={() => handleAddSet(exo, pi)}
                        disabled={exo.type === 'strength'
                          ? !pending.weight || !pending.reps
                          : !pending.duration}
                      />
                    </div>
                  </div>
                  </SwipeToDelete>
                )
              })}

              {/* Ajouter une serie — sauf séance terminée */}
              {sessionDone ? <div className="h-3" /> : <button
                onClick={() => setAddingSet(prev => ({
                  ...prev,
                  [exo.id]: [...(prev[exo.id] ?? []), { weight: '', reps: '', duration: '' }]
                }))}
                className="mx-4 mt-2 mb-4 w-[calc(100%-2rem)] h-10 rounded-full border border-dashed border-line-strong flex items-center justify-center gap-2 text-dark text-[13px] font-medium"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-dark))"><path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6v2z" /></svg>
                Ajouter une série
              </button>}
            </div>
            </div>
          )
        })}
        </div>
        {dayExercises.length > 1 && (
          <div className="flex items-center justify-center gap-1.5 pc:hidden" aria-hidden="true">
            {dayExercises.map((e, i) => (
              <span key={e.id} className={`h-1.5 rounded-full transition-all ${i === activeExo ? 'w-5 bg-dark' : 'w-1.5 bg-line-strong'}`} />
            ))}
          </div>
        )}
        </div>
        )}
      </div>
      </div>
      </main>

      {/* Séance : ajouter → commencer → chrono (pas sur un jour passé, sauf chrono encore en cours) */}
      {((selectedDate >= TODAY && !sessionDone) || running) && (
      <div className="fixed bottom-4 left-4 right-4 z-10 pc-action" style={{ height: 48 }}>
        <div className="flex gap-2 h-full">
          {running ? (
            <SessionRunningBar key={daySessionId} session={timing} unfinished={!sessionDone} onFinish={finishSession} />
          ) : (
          <button
            onClick={!dayExercises.length ? openTemplates : timed ? resumeSession : startSession}
            disabled={loading}
            className={`flex-1 h-full bg-primary rounded-full text-on-primary text-[14px] font-semibold${isCottagecore ? ' border-2 cc-border' : ''}`}
          >
            {loading ? '' : !dayExercises.length ? 'Ajouter une séance' : timed ? 'Reprendre la séance' : 'Commencer la séance'}
          </button>
          )}
          {!sessionDone && <button
            onClick={() => setShowAddExercise(true)}
            className={`relative h-full aspect-square shrink-0 rounded-full bg-elevated/80 backdrop-blur-md border border-line-strong flex items-center justify-center${isCottagecore ? ' border-2 cc-border' : ''}`}
            aria-label="Ajouter un exercice seul"
            title="Ajouter un exercice"
          >
            <DumbbellIcon size={22} color="rgb(var(--color-dark))" />
            <span className="absolute -top-0.5 -right-0.5 w-[18px] h-[18px] rounded-full bg-aurora flex items-center justify-center ring-2 ring-base">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            </span>
          </button>}
        </div>
        {isCottagecore && <>
          <LeafBig    width={24} rotate={-30} style={{ position:'absolute', left:-6,    top:-10,    zIndex:11, pointerEvents:'none' }} />
          <LeafSmall  width={16} rotate={140} style={{ position:'absolute', left:14,    top:-12,    zIndex:11, pointerEvents:'none' }} />
          <Flower     width={18} rotate={20}  style={{ position:'absolute', left:'35%', top:-11,    zIndex:11, pointerEvents:'none' }} />
          <LeafSmall  width={14} rotate={-20} style={{ position:'absolute', left:'55%', top:-9,     zIndex:11, pointerEvents:'none' }} />
          <Mushroom   width={26} rotate={10}  style={{ position:'absolute', right:-6,   top:-14,    zIndex:11, pointerEvents:'none' }} />
          <Flower     width={18} rotate={-15} style={{ position:'absolute', right:18,   top:-10,    zIndex:11, pointerEvents:'none' }} />
          <LeafSmall  width={14} rotate={60}  style={{ position:'absolute', left:'45%', bottom:-8,  zIndex:11, pointerEvents:'none' }} />
        </>}
      </div>
      )}

      {infoExercise && <ExerciseInfoSheet exo={infoExercise} onClose={() => setInfoExercise(null)} />}
      {streakModal && <StreakModal before={streakModal.before} after={streakModal.after} onClose={() => setStreakModal(null)} />}
      {showGenerator && (
        <SessionGenerator
          bodyWeight={bodyWeight}
          exclude={dayExercises.map(e => e.name)}
          applying={applying}
          onApply={applyTemplate}
          onClose={() => setShowGenerator(false)}
          renderIcon={(muscle, type) => <MuscleIcon muscleKey={muscle} type={type} size={16} color="rgb(var(--color-dark))" />}
        />
      )}
      {showTemplates && !editingTemplate && !showGenerator && (
        <TemplatesSheet
          templates={templates}
          error={templatesError}
          dayLabel={selectedDate === TODAY ? "aujourd'hui" : selectedLabel}
          canSaveDay={dayExercises.length > 0}
          applying={applying}
          importing={importing}
          onImport={importFromHistory}
          onDelete={deleteTemplate}
          onApply={applyTemplate}
          onEdit={tpl => setEditingTemplate(tpl)}
          onNew={() => setEditingTemplate({ name: '', exercises: [] })}
          onGenerate={() => setShowGenerator(true)}
          onSaveDay={() => setEditingTemplate({ name: '', exercises: dayExercises.map(e => ({ name: e.name, type: e.type, muscle: e.muscle ?? null, sets: e.sport_sets.length || defaultPlan(e.type).sets, reps: e.type === 'cardio' ? null : (e.sport_sets[0]?.reps ?? 10) })) })}
          onClose={() => setShowTemplates(false)}
          renderIcon={(muscle, type) => <MuscleIcon muscleKey={muscle} type={type} size={16} color="rgb(var(--color-dark))" />}
        />
      )}
      {editingTemplate && (
        <TemplateEditor
          template={editingTemplate}
          muscles={MUSCLES}
          suggestions={[...allExercises, ...CATALOG.filter(c => !allExercises.some(e => e.name.toLowerCase() === c.name.toLowerCase()))]}
          onSave={saveTemplate}
          onDelete={deleteTemplate}
          onClose={() => setEditingTemplate(null)}
          renderIcon={(muscle, type) => <MuscleIcon muscleKey={muscle} type={type} size={16} color="rgb(var(--color-dark))" />}
        />
      )}

      {/* BottomSheet — Nouvel exercice */}
      {showAddExercise && (
        <BottomSheet onClose={() => { setShowAddExercise(false); setNewExerciseName(''); setNewExerciseType('strength'); setNewExerciseMuscle(null); setFilterMuscle(null) }}>
          <h2 className="text-[17px] tracking-tight font-semibold text-dark">Nouvel exercice</h2>

          <input
            type="text"
            placeholder="Chercher ou créer un exercice"
            value={newExerciseName}
            onChange={e => setNewExerciseName(e.target.value)}
            className="h-12 w-full px-4 bg-soft rounded-[12px] text-[14px] text-dark placeholder-accent outline-none"
          />

          {/* Filtre muscle */}
          <div className="flex gap-2 overflow-x-auto pb-1">
            {MUSCLES.map(m => {
              const active = filterMuscle === m.key
              return (
                <button
                  key={m.key}
                  onPointerDown={e => { e.preventDefault(); setFilterMuscle(active ? null : m.key); if (!active) setNewExerciseMuscle(m.key); else setNewExerciseMuscle(null) }}
                  className={`shrink-0 flex items-center gap-1.5 px-3 h-9 rounded-[20px] text-[12px] font-semibold transition-colors ${active ? 'bg-soft text-dark ring-1 ring-dark' : 'bg-soft text-muted'}`}
                >
                  <MuscleFigure muscle={m.key} size={22} />
                  {m.label}
                </button>
              )
            })}
          </div>

          {/* Exercices déjà faits : un toucher = sélectionné, puis « Ajouter » */}
          <ExerciseSuggestions
            items={allExercises}
            query={newExerciseName}
            muscle={filterMuscle}
            exclude={dayExercises.map(e => e.name)}
            selected={allExercises.some(e => e.name === newExerciseName) ? newExerciseName : null}
            onPick={e => {
              if (newExerciseName === e.name) { setNewExerciseName(''); return }
              setNewExerciseName(e.name)
              setNewExerciseType(e.type ?? 'strength')
              setNewExerciseMuscle(e.type === 'cardio' ? null : e.muscle ?? null)
            }}
            renderIcon={(muscle, type) => <span className="text-primary"><MuscleFigure muscle={type === 'cardio' ? 'cardio' : (muscle ?? 'biceps')} size={22} /></span>}
            muscleLabel={key => MUSCLES.find(m => m.key === key)?.label}
          />

          {/* Toggle muscu / cardio (seulement pour un nouvel exercice) */}
          <div className={`relative flex p-1 rounded-full bg-soft border border-line gap-1 ${allExercises.some(e => e.name === newExerciseName) ? 'hidden' : ''}`}>
            <Pill className="inset-y-1 rounded-full bg-surface border border-line-strong" />
            {[
              ['strength', 'Musculation', 'biceps'],
              ['cardio', 'Cardio', 'cardio'],
            ].map(([val, label, fig]) => (
              <button key={val} data-on={newExerciseType === val} onClick={() => setNewExerciseType(val)}
                className={`relative flex-1 h-11 rounded-full text-[13px] font-semibold transition-colors flex items-center justify-center gap-2 ${newExerciseType === val ? 'text-dark' : 'text-muted'}`}>
                <MuscleFigure muscle={fig} size={26} />
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={() => handleAddExercise()}
            disabled={!newExerciseName.trim() || saving}
            className="h-12 w-full bg-primary disabled:opacity-50 text-on-primary font-semibold rounded-full">
            {saving ? 'Ajout…' : 'Ajouter'}
          </button>
        </BottomSheet>
      )}

      {/* BottomSheet — Édition exercice */}
      {editingExercise && (
        <BottomSheet onClose={() => setEditingExercise(null)} innerClassName="overflow-visible">
          <h2 className="text-[17px] tracking-tight font-semibold text-dark">Modifier l'exercice</h2>
          <input
            type="text"
            placeholder="Nom de l'exercice"
            value={editingExercise.name}
            onChange={e => setEditingExercise(prev => ({ ...prev, name: e.target.value }))}
            autoFocus
            className="h-12 w-full px-4 bg-soft rounded-[12px] text-[14px] text-dark placeholder-accent outline-none"
          />
          <div className="flex flex-wrap gap-2">
            {MUSCLES.map(m => {
              const active = editingExercise.muscle === m.key
              return (
                <button
                  key={m.key}
                  onPointerDown={e => { e.preventDefault(); setEditingExercise(prev => ({ ...prev, muscle: active ? null : m.key })) }}
                  className={`shrink-0 flex items-center gap-1.5 px-3 h-9 rounded-[20px] text-[12px] font-semibold transition-colors ${active ? 'bg-soft text-dark ring-1 ring-dark' : 'bg-soft text-muted'}`}
                >
                  <MuscleFigure muscle={m.key} size={22} />
                  {m.label}
                </button>
              )
            })}
          </div>
          <button
            onClick={handleSaveExercise}
            disabled={!editingExercise.name.trim()}
            className="h-12 w-full bg-primary disabled:opacity-50 text-on-primary font-semibold rounded-full">
            Enregistrer
          </button>
        </BottomSheet>
      )}

    </div>
  )
}

// Toutes les séries de tous les exercices sont faites → séance validée
function SessionDoneCard({ exercises, children }) {
  const sets = exercises.reduce((n, e) => n + e.sport_sets.length, 0)
  const volume = exercises.reduce((n, e) => n + e.sport_sets.reduce((m, st) => m + (st.weight_kg ?? 0) * (st.reps ?? 0), 0), 0)
  const minutes = Math.round(exercises.reduce((n, e) => n + e.sport_sets.reduce((m, st) => m + (st.duration_seconds ?? 0), 0), 0) / 60)
  return (
    <div className="relative overflow-hidden rounded-[24px] border border-line bg-surface p-4 flex flex-col gap-3">
      <div className="absolute inset-0 bg-aurora opacity-[0.12] pointer-events-none" />
      <div className="relative flex items-center gap-4">
      <div className="relative w-12 h-12 shrink-0 rounded-full bg-aurora flex items-center justify-center">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      </div>
      <div className="relative min-w-0">
        <p className="text-[17px] font-semibold tracking-tight text-dark">Séance validée</p>
        <p className="text-[12px] text-muted">
          {exercises.length} exercice{exercises.length > 1 ? 's' : ''} · {sets} série{sets > 1 ? 's' : ''}
          {volume > 0 && <> · {Math.round(volume).toLocaleString('fr-FR')} kg soulevés</>}
          {minutes > 0 && <> · {minutes} min de cardio</>}
        </p>
      </div>
      </div>
      {children}
    </div>
  )
}

// Jour de récupération (même icône que sur l'accueil)
function MoonIcon({ size = 12, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color} aria-label="Jour de récup">
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  )
}

// Fiche d'aide d'un exercice : bien l'exécuter, erreurs courantes, équipement adapté (lib/exerciseGuide.js)
function ExerciseInfoSheet({ exo, onClose }) {
  const g = exerciseGuide(exo.name, exo.muscle, exo.type)
  const label = exo.muscle ? MUSCLES.find(m => m.key === exo.muscle)?.label : (exo.type === 'cardio' ? 'Cardio' : 'Musculation')
  const Section = ({ title, items, color, numbered }) => (
    <section className="rounded-[20px] bg-soft/60 border border-line p-4 flex flex-col gap-2.5">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em]" style={{ color }}>{title}</p>
      {items.map((t, i) => (
        <div key={i} className="flex gap-2.5">
          {numbered
            ? <span className="w-5 h-5 shrink-0 rounded-full bg-aurora text-black text-[11px] font-semibold flex items-center justify-center mt-px">{i + 1}</span>
            : <span className="w-1.5 h-1.5 shrink-0 rounded-full mt-[7px]" style={{ background: color }} />}
          <p className="text-[14px] text-dark leading-snug">{t}</p>
        </div>
      ))}
    </section>
  )
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-start gap-3">
        <div className="w-12 h-12 shrink-0 rounded-full bg-aurora flex items-center justify-center">
          <MuscleIcon muscleKey={exo.muscle} type={exo.type} size={22} color="#000" />
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{label}</p>
          <p className="text-[20px] font-semibold tracking-tight text-dark leading-tight">{exo.name}</p>
          {!g.generic && g.name !== exo.name && <p className="text-[12px] text-muted mt-0.5">Fiche : {g.name}</p>}
        </div>
        <button onClick={onClose} style={{ minWidth: 0, minHeight: 0 }} className="w-9 h-9 rounded-full bg-soft flex items-center justify-center text-muted shrink-0" aria-label="Fermer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {g.generic && <p className="text-[12px] text-accent -mt-1">Pas de fiche précise pour cet exercice : voici les conseils généraux pour {exo.type === 'cardio' ? 'le cardio' : (label ?? 'la musculation').toLowerCase()}.</p>}
      <Section title="Bien l’exécuter" items={g.steps} color="rgb(var(--color-dark))" numbered />
      <Section title="Erreurs à éviter" items={g.mistakes} color={teinte('#FF5A5F')} />
      <Section title="Équipement adapté" items={g.gear} color={teinte('#7FD4F0')} />
    </BottomSheet>
  )
}
