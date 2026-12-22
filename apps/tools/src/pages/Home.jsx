import { useEffect, useMemo, useState } from 'react'
import AnimatedNumber from '../components/AnimatedNumber'
import RevealText from '../components/RevealText'
import GoalsCard from '../components/GoalsCard'
import DailyMessage from '../components/DailyMessage'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useProfile } from '../hooks/useProfile'
import { supabase } from '../lib/supabase'
import { toDateStr } from '../lib/date'
import { computeDayStreak, streakAtRisk, STREAK_BREAK_DAYS } from '../lib/streak'
import StreakAlert from '../components/StreakAlert'
import { useHiddenTabs } from '../lib/tabs'
import { addDays, fmtDuration, fmtTime, fmtKg, sleepTone, avg } from '../lib/health'
import HealthRecap from '../components/HealthRecap'
import AppHeader from '../components/AppHeader'
import BottomSheet from '../components/BottomSheet'
import LiquidShader from '../components/LiquidShader'

// ─── Utilitaires ──────────────────────────────────────────────────────────────

const DAY_LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']


/** Lundi de la semaine de `d` (00:00 local). */
function mondayOf(d) {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate())
  const dow = (x.getDay() + 6) % 7 // 0 = lundi
  return addDays(x, -dow)
}

function minutesBetween(bed, wake) {
  const [bh, bm] = bed.split(':').map(Number)
  const [wh, wm] = wake.split(':').map(Number)
  let diff = (wh * 60 + wm) - (bh * 60 + bm)
  if (diff <= 0) diff += 24 * 60
  return diff
}

function nowHHMM() {
  const d = new Date()
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** Jour du réveil pour un coucher maintenant : demain si après midi, sinon aujourd'hui. */
function wakeDateForBedNow() {
  const d = new Date()
  return toDateStr(d.getHours() >= 12 ? addDays(d, 1) : d)
}

/** Heure plausible de coucher (18 h – 6 h) ; une heure en journée = bouton touché par erreur. */
const isNightTime = (t) => { if (!t) return false; const h = Number(String(t).slice(0, 2)); return h >= 18 || h < 6 }

const MORNING_KEY = 'home_morning_prompt'

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function Home() {
  const { user, loading } = useAuth()
  const navigate = useNavigate()
  const profile = useProfile(user)
  const { isHidden } = useHiddenTabs()

  const today = useMemo(() => new Date(), [])
  const todayStr = toDateStr(today)

  const [logs, setLogs] = useState([])            // health_logs des 28 derniers jours
  const [healthError, setHealthError] = useState(false)
  const [sessionDates, setSessionDates] = useState(null) // Set des jours où la séance est finie (tous les exercices ont une série)
  const [todayProgress, setTodayProgress] = useState(null) // { done, total } si la séance du jour est commencée mais pas finie
  const [sheet, setSheet] = useState(null)        // 'sleep' | 'weight' | 'morning' | null
  const [logsLoaded, setLogsLoaded] = useState(false)
  const [todayEvents, setTodayEvents] = useState(null) // événements du calendrier aujourd'hui (les miens + partagés)
  const [tomorrowEvents, setTomorrowEvents] = useState([]) // événements qui commencent demain → encart de rappel
  const [recoveryDates, setRecoveryDates] = useState(new Set()) // jours de récup déclarés
  const [recoveryError, setRecoveryError] = useState(false)

  useEffect(() => {
    if (!loading && !user) navigate('/login')
  }, [user, loading])

  const fetchLogs = () => {
    if (!user) return
    supabase
      .from('health_logs')
      .select('*') // * : reste valide même si une colonne récente n'est pas encore migrée
      .eq('user_id', user.id)
      .gte('log_date', toDateStr(addDays(today, -27)))
      .order('log_date', { ascending: true })
      .then(({ data, error }) => {
        if (error) { setHealthError(true); return }
        setHealthError(false)
        setLogs(data ?? [])
        setLogsLoaded(true)
      })
  }

  useEffect(fetchLogs, [user])

  // Modale du matin : à la première ouverture de la journée (entre 4 h et 14 h),
  // tant que la nuit n'est pas renseignée.
  useEffect(() => {
    if (!logsLoaded || healthError) return
    const hour = new Date().getHours()
    if (hour < 4 || hour >= 14) return
    if (localStorage.getItem(MORNING_KEY) === todayStr) return
    const tonight = logs.find(l => l.log_date === todayStr)
    if (tonight?.sleep_minutes != null) return
    localStorage.setItem(MORNING_KEY, todayStr)
    setSheet('morning')
  }, [logsLoaded])

  const goToBed = async () => {
    const date = wakeDateForBedNow()
    const bed = nowHHMM()
    setLogs(prev => {
      const others = prev.filter(l => l.log_date !== date)
      const cur = prev.find(l => l.log_date === date) ?? { log_date: date, weight_kg: null }
      return [...others, { ...cur, bed_time: bed + ':00', wake_time: null, sleep_minutes: null }]
        .sort((a, b) => a.log_date.localeCompare(b.log_date))
    })
    const { error } = await supabase.from('health_logs').upsert({
      user_id: user.id, log_date: date, bed_time: bed, wake_time: null, sleep_minutes: null, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,log_date' })
    if (error) { setHealthError(true); fetchLogs() }
  }

  useEffect(() => {
    if (!user) return
    supabase
      .from('calendar_events')
      .select('id, title, event_date, end_date, start_time')
      .lte('event_date', todayStr)
      .or(`end_date.gte.${todayStr},and(end_date.is.null,event_date.eq.${todayStr})`)
      .order('start_time', { ascending: true, nullsFirst: true })
      .then(({ data }) => setTodayEvents(data ?? []))
    supabase
      .from('calendar_events')
      .select('id, title, event_date, end_date, start_time')
      .eq('event_date', toDateStr(addDays(today, 1)))
      .order('start_time', { ascending: true, nullsFirst: true })
      .then(({ data }) => setTomorrowEvents(data ?? []))
  }, [user])

  const fetchRecovery = () => {
    if (!user) return
    supabase
      .from('health_logs')
      .select('log_date')
      .eq('user_id', user.id)
      .eq('is_recovery', true)
      .gte('log_date', toDateStr(addDays(today, -400)))
      .then(({ data, error }) => {
        if (error) { setRecoveryError(true); return }
        setRecoveryError(false)
        setRecoveryDates(new Set((data ?? []).map(r => r.log_date)))
      })
  }

  useEffect(fetchRecovery, [user])

  const toggleRecovery = async () => {
    const isOn = recoveryDates.has(todayStr)
    // Optimiste
    setRecoveryDates(prev => {
      const next = new Set(prev)
      isOn ? next.delete(todayStr) : next.add(todayStr)
      return next
    })
    const { error } = await supabase.from('health_logs').upsert({
      user_id: user.id, log_date: todayStr, is_recovery: !isOn, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,log_date' })
    if (error) { setRecoveryError(true); fetchRecovery() }
  }

  useEffect(() => {
    if (!user) return
    supabase
      .from('sport_sessions')
      .select('session_date, sport_exercises(id, sport_sets(id))')
      .eq('user_id', user.id)
      .gte('session_date', toDateStr(addDays(today, -7 * 53)))
      .then(({ data }) => {
        // Séance faite = au moins un exercice et une série validée pour CHAQUE exercice
        const isComplete = s => (s.sport_exercises ?? []).length > 0 && s.sport_exercises.every(e => (e.sport_sets ?? []).length > 0)
        setSessionDates(new Set((data ?? []).filter(isComplete).map(s => s.session_date)))
        const t = (data ?? []).find(s => s.session_date === toDateStr(today) && (s.sport_exercises ?? []).length > 0 && !isComplete(s))
        setTodayProgress(t ? { done: t.sport_exercises.filter(e => (e.sport_sets ?? []).length > 0).length, total: t.sport_exercises.length } : null)
      })
  }, [user])

  const firstName = profile?.first_name || profile?.display_name || ''
  const dateLabel = today.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-base">
      <AppHeader title="Toolbox" />

      <main className="absolute inset-0 overflow-y-auto">
        <div className="px-4 pt-[92px] pb-10 flex flex-col gap-3 max-w-[720px] mx-auto">

          {/* ── Encart du haut : shader animé + bonjour ── */}
          <section className="relative h-[210px] rounded-[28px] overflow-hidden border border-line">
            <LiquidShader />
            <div className="absolute inset-0 bg-gradient-to-t from-black/60 via-transparent to-transparent" />
            {todayEvents && <TodayEventBadge events={todayEvents} onClick={() => navigate('/calendar')} />}
            <div className="relative h-full flex flex-col justify-end p-5">
              <p className="text-[12px] font-medium text-white/70 first-letter:uppercase">{dateLabel}</p>
              <h2 className="text-[34px] leading-[1.05] font-semibold tracking-tight text-white overflow-hidden pb-1.5 -mb-1.5">
                <RevealText text={firstName ? `Bonjour ${firstName}` : 'Bonjour'} wrap />
              </h2>
            </div>
          </section>

          {/* ── Mot du jour (partage global, Paramètres → Partage) ── */}
          <DailyMessage user={user} profile={profile} />

          {/* ── Rappel : événement(s) demain (n'apparaît que s'il y en a) ── */}
          {tomorrowEvents.length > 0 && <TomorrowCard events={tomorrowEvents} onClick={() => navigate('/calendar')} />}

          {/* ── Sommeil + Poids ── */}
          <div className="grid grid-cols-2 gap-3">
            <SleepCard logs={logs} today={today} onEdit={() => setSheet('sleep-recap')} onBed={goToBed} />
            <WeightCard logs={logs} today={today} onEdit={() => setSheet('weight-recap')} onWeigh={() => setSheet('weight')} />
          </div>

          {healthError && (
            <p className="text-[11px] text-muted px-1">
              Le suivi sommeil / poids n'est pas encore activé : lance <code className="text-dark">supabase/health_logs_migration.sql</code> dans Supabase.
            </p>
          )}

          {/* ── Sport (masquable dans Réglages → Onglets) ── */}
          {!isHidden('/sport') && <SportCard
            sessionDates={sessionDates}
            todayProgress={todayProgress}
            recoveryDates={recoveryDates}
            today={today}
            onGo={() => navigate('/sport')}
            onToggleRecovery={toggleRecovery}
          />}
          {recoveryError && !healthError && !isHidden('/sport') && (
            <p className="text-[11px] text-muted px-1">
              Pour les jours de récup, lance <code className="text-dark">supabase/health_logs_add_columns.sql</code> dans Supabase.
            </p>
          )}

          {/* ── Objectifs (masquable dans Réglages → Onglets) ── */}
          {!isHidden('/goals') && <GoalsCard user={user} />}
        </div>
      </main>

      {(sheet === 'sleep-recap' || sheet === 'weight-recap') && (
        <HealthRecap
          kind={sheet === 'sleep-recap' ? 'sleep' : 'weight'}
          user={user}
          today={today}
          onClose={() => { setSheet(null); fetchLogs() }}
          renderForm={(recapLogs, onSaved) => sheet === 'sleep-recap' ? (
            <SleepSheet
              embedded
              user={user}
              todayStr={todayStr}
              current={recapLogs.find(l => l.log_date === todayStr)}
              onSaved={onSaved}
            />
          ) : (
            <WeightSheet
              embedded
              user={user}
              todayStr={todayStr}
              current={recapLogs.find(l => l.log_date === todayStr)}
              last={[...recapLogs].reverse().find(l => l.weight_kg != null)}
              onSaved={onSaved}
            />
          )}
        />
      )}
      {sheet === 'sleep' && (
        <SleepSheet
          user={user}
          todayStr={todayStr}
          current={logs.find(l => l.log_date === todayStr)}
          onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); fetchLogs() }}
        />
      )}
      {sheet === 'morning' && (
        <MorningSheet
          user={user}
          todayStr={todayStr}
          firstName={firstName}
          current={logs.find(l => l.log_date === todayStr)}
          logs={logs}
          onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); fetchLogs() }}
        />
      )}
      {sheet === 'weight' && (
        <WeightSheet
          user={user}
          todayStr={todayStr}
          current={logs.find(l => l.log_date === todayStr)}
          last={[...logs].reverse().find(l => l.weight_kg != null)}
          onClose={() => setSheet(null)}
          onSaved={() => { setSheet(null); fetchLogs() }}
        />
      )}
    </div>
  )
}

// ─── Événement du jour (verre dépoli, en haut à droite de l'encart) ───────────

function TodayEventBadge({ events, onClick }) {
  const first = events[0]
  const more = events.length - 1
  return (
    <div
      onClick={onClick}
      role="button"
      aria-label="Voir le calendrier"
      className="absolute top-3 right-3 z-10 max-w-[62%] min-h-0 min-w-0 cursor-pointer rounded-[16px] px-3 py-2
                 bg-white/10 backdrop-blur-xl border border-white/20 shadow-[0_8px_24px_rgba(0,0,0,0.25)]
                 text-white"
    >
      <p className="flex items-center gap-1.5 text-[10px] font-medium uppercase tracking-[0.1em] text-white/70">
        <span className={`w-1.5 h-1.5 rounded-full ${first ? 'bg-aurora' : 'bg-white/40'}`} />
        Aujourd'hui
      </p>
      {first ? (
        <p className="text-[13px] font-semibold leading-tight truncate mt-0.5">
          {first.start_time && <span className="text-white/70 font-medium">{fmtTime(first.start_time)} · </span>}
          {first.title}
          {more > 0 && <span className="text-white/70 font-medium"> +{more}</span>}
        </p>
      ) : (
        <p className="text-[13px] font-medium leading-tight mt-0.5 text-white/90">Aucun événement</p>
      )}
    </div>
  )
}

// Rappel des événements de demain, entre l'encart du haut et Sommeil / Poids
function TomorrowCard({ events, onClick }) {
  return (
    <button onClick={onClick} className="relative overflow-hidden w-full text-left rounded-[24px] border border-line bg-surface p-4 flex items-center gap-3.5">
      <div className="absolute inset-0 bg-aurora opacity-[0.08] pointer-events-none" />
      <div className="relative w-11 h-11 shrink-0 rounded-full bg-aurora flex items-center justify-center">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0" />
        </svg>
      </div>
      <div className="relative flex-1 min-w-0">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Demain · n’oublie pas</p>
        <div className="mt-0.5 flex flex-col">
          {events.slice(0, 3).map(e => (
            <p key={e.id} className="text-[15px] font-semibold tracking-tight text-dark truncate">
              {e.start_time && <span className="text-muted font-medium">{fmtTime(e.start_time)} · </span>}
              {e.title}
            </p>
          ))}
          {events.length > 3 && <p className="text-[12px] text-muted">+{events.length - 3} autre{events.length - 3 > 1 ? 's' : ''}</p>}
        </div>
      </div>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="relative shrink-0"><path d="M9 18l6-6-6-6" /></svg>
    </button>
  )
}

// ─── Cartes ───────────────────────────────────────────────────────────────────

// Objectifs : encart en attente de contenu (sera alimenté plus tard)
function CardShell({ children, onClick, label }) {
  return (
    <div
      onClick={onClick}
      role="button"
      aria-label={label}
      className="bg-surface border border-line rounded-[24px] p-4 flex flex-col gap-1 min-w-0 cursor-pointer transition-colors hover:border-line-strong active:scale-[0.99]"
    >
      {children}
    </div>
  )
}

function SleepCard({ logs, today, onEdit, onBed }) {
  const byDate = Object.fromEntries(logs.map(l => [l.log_date, l]))
  const nights = Array.from({ length: 7 }, (_, i) => {
    const ds = toDateStr(addDays(today, i - 6))
    return byDate[ds]?.sleep_minutes ?? null
  })
  const last = [...logs].reverse().find(l => l.sleep_minutes != null)
  const isToday = last?.log_date === toDateStr(today)
  const d = fmtDuration(last?.sleep_minutes)

  return (
    <CardShell onClick={onEdit} label="Voir le récap du sommeil">
      <p className="text-[12px] text-muted">Sommeil</p>
      {d ? (
        <p className={`text-[26px] leading-none font-semibold tracking-tight mt-1 ${sleepTone(last.sleep_minutes).text}`}>
          <AnimatedNumber value={last.sleep_minutes} format={v => {
            const t = fmtDuration(Math.round(v))
            return <>{t.h}<span className="text-[15px] text-muted font-medium mx-0.5">h</span>{t.m}</>
          }} />
        </p>
      ) : (
        <p className="text-[26px] leading-none font-semibold tracking-tight text-accent mt-1">–</p>
      )}
      <p className="text-[11px] text-muted truncate">
        {last
          ? (isToday ? `Couché ${fmtTime(last.bed_time)} · levé ${fmtTime(last.wake_time)}` : 'Nuit dernière à ajouter')
          : 'Ajoute ta nuit'}
      </p>

      <div className="flex items-end gap-[5px] h-[38px] mt-2">
        {nights.map((m, i) => {
          const h = m == null ? 4 : Math.max(6, Math.min(38, (m / 600) * 38))
          const isLast = i === 6
          return (
            <div
              key={i}
              data-vbar
              className={`flex-1 rounded-[3px] ${m == null ? 'bg-soft' : sleepTone(m).bar} ${m != null && !isLast ? 'opacity-50' : ''}`}
              style={{ height: h }}
            />
          )
        })}
      </div>
      <p data-late className="text-[10px] text-accent text-right mb-2">7 dernières nuits</p>

      {(() => {
        // Coucher déjà noté pour la nuit qui vient (ou en cours) ? Seulement une vraie heure de coucher
        // (18 h – 6 h) : une heure notée en pleine journée ne bloque plus le bouton « Je me couche ».
        const pending = logs.find(l => l.log_date === wakeDateForBedNow() && l.sleep_minutes == null && isNightTime(l.bed_time))
        return pending ? (
          <div className="mt-auto h-9 rounded-full bg-soft flex items-center justify-center gap-1.5 text-[12px] text-muted">
            <MoonIcon size={12} color="rgb(var(--color-muted))" />
            Couché à {fmtTime(pending.bed_time)}
          </div>
        ) : (
          <button
            onClick={e => { e.stopPropagation(); onBed() }}
            className="mt-auto h-9 min-h-0 rounded-full bg-primary text-on-primary text-[12px] font-semibold flex items-center justify-center gap-1.5"
          >
            <MoonIcon size={12} color="rgb(var(--color-on-primary))" />
            Je me couche
          </button>
        )
      })()}
    </CardShell>
  )
}

function WeightCard({ logs, today, onEdit, onWeigh }) {
  const todayStr = toDateStr(today)
  const weighedToday = logs.some(l => l.log_date === todayStr && l.weight_kg != null)
  const weights = logs.filter(l => l.weight_kg != null).map(l => ({ date: l.log_date, kg: Number(l.weight_kg) }))
  const since = (n) => toDateStr(addDays(today, -n))
  const last7 = weights.filter(w => w.date > since(7)).map(w => w.kg)
  const prev7 = weights.filter(w => w.date > since(14) && w.date <= since(7)).map(w => w.kg)
  const mean = avg(last7) ?? weights.at(-1)?.kg ?? null
  const delta = avg(last7) != null && avg(prev7) != null ? avg(last7) - avg(prev7) : null

  // Courbe : 14 derniers jours avec une pesée
  const pts = weights.filter(w => w.date > since(14))
  let path = null, end = null
  if (pts.length >= 2) {
    const min = Math.min(...pts.map(p => p.kg)), max = Math.max(...pts.map(p => p.kg))
    const span = Math.max(max - min, 0.6)
    const W = 100, H = 34
    const xy = pts.map((p, i) => [ (i / (pts.length - 1)) * W, H - 3 - ((p.kg - min) / span) * (H - 6) ])
    path = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
    end = xy.at(-1)
  }

  return (
    <CardShell onClick={onEdit} label="Voir le récap du poids">
      <p className="text-[12px] text-muted truncate">Poids · moy. 7 j</p>
      {mean != null ? (
        <p className="text-[26px] leading-none font-semibold tracking-tight text-dark mt-1">
          <AnimatedNumber value={mean} format={fmtKg} /><span className="text-[13px] text-muted font-medium ml-0.5">kg</span>
        </p>
      ) : (
        <p className="text-[26px] leading-none font-semibold tracking-tight text-accent mt-1">–</p>
      )}
      <p className={`text-[11px] truncate ${delta != null ? 'text-aurora font-medium' : 'text-muted'}`}>
        {delta != null
          ? `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${fmtKg(Math.abs(delta))} kg cette semaine`
          : mean != null ? 'Continue de te peser' : 'Ajoute une pesée'}
      </p>

      <div className="h-[38px] mt-2">
        {path ? (
          <svg data-line viewBox="0 0 100 34" preserveAspectRatio="none" className="w-full h-full overflow-visible">
            <defs>
              <linearGradient id="weight-aurora" x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#7FD4F0" />
                <stop offset="40%" stopColor="#B7A9F7" />
                <stop offset="70%" stopColor="#F3A6C8" />
                <stop offset="100%" stopColor="#FF8A4C" />
              </linearGradient>
            </defs>
            <path d={path} fill="none" stroke="url(#weight-aurora)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <circle cx={end[0]} cy={end[1]} r="2.6" fill="rgb(var(--color-dark))" vectorEffect="non-scaling-stroke" />
          </svg>
        ) : (
          <div className="h-full flex items-center">
            <div className="h-px w-full bg-line" />
          </div>
        )}
      </div>
      <p data-late className="text-[10px] text-accent text-right mb-2">14 derniers jours</p>

      {weighedToday ? (
        <div className="mt-auto h-9 rounded-full bg-soft flex items-center justify-center gap-1.5 text-[12px] text-muted">
          <ScaleIcon color="rgb(var(--color-muted))" />
          Pesé aujourd'hui
        </div>
      ) : (
        <button
          onClick={e => { e.stopPropagation(); onWeigh() }}
          className="mt-auto h-9 min-h-0 rounded-full bg-primary text-on-primary text-[12px] font-semibold flex items-center justify-center gap-1.5"
        >
          <ScaleIcon color="rgb(var(--color-on-primary))" />
          Me peser
        </button>
      )}
    </CardShell>
  )
}

function CheckIcon({ size = 12 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </svg>
  )
}

function ScaleIcon({ size = 12, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="3" width="18" height="18" rx="5" />
      <path d="M8.5 9a5 5 0 0 1 7 0M12 9l1.2-1.6" />
    </svg>
  )
}

function MoonIcon({ size = 12, color = 'currentColor' }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
    </svg>
  )
}

function SportCard({ sessionDates, todayProgress, recoveryDates, today, onGo, onToggleRecovery }) {
  const todayStr = toDateStr(today)
  const done = (ds) => sessionDates?.has(ds) ?? false
  const recovery = (ds) => recoveryDates?.has(ds) ?? false
  const doneToday = done(todayStr)
  const recoveryToday = !doneToday && recovery(todayStr)
  const streak = computeDayStreak(done, today)
  const atRisk = streakAtRisk(done, today)

  const monday = mondayOf(today)
  const week = Array.from({ length: 7 }, (_, i) => {
    const ds = toDateStr(addDays(monday, i))
    return { ds, done: done(ds), rest: !done(ds) && recovery(ds), isToday: ds === todayStr, future: ds > todayStr }
  })
  const weekCount = week.filter(d => d.done).length

  const status = doneToday
    ? { label: 'Fait aujourd\'hui', cls: 'bg-primary text-on-primary', dot: 'bg-aurora', icon: <CheckIcon size={11} /> }
    : recoveryToday
      ? { label: 'Jour de récup', cls: 'bg-soft text-dark', dot: 'bg-line-strong', icon: <MoonIcon size={10} color="rgb(var(--color-dark))" /> }
      : todayProgress
        ? { label: `En cours · ${todayProgress.done}/${todayProgress.total} exercices`, cls: 'bg-soft text-dark', dot: 'border border-dashed border-line-strong', icon: null }
      : { label: 'Pas encore aujourd\'hui', cls: 'bg-soft text-muted', dot: 'border border-line-strong', icon: null }

  return (
    <section className={`relative rounded-[24px] p-4 flex flex-col gap-4 overflow-hidden ${doneToday ? 'border-aurora' : 'bg-surface border border-line'}`}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[12px] text-muted">Sport</p>
        <div className={`shrink-0 flex items-center gap-2 h-8 pl-1.5 pr-3 rounded-full text-[12px] font-medium ${status.cls}`}>
          <span className={`w-5 h-5 rounded-full flex items-center justify-center ${status.dot}`}>{status.icon}</span>
          {status.label}
        </div>
      </div>

      {/* Streak, sur une seule ligne */}
      <p className="flex items-baseline gap-2 whitespace-nowrap -mt-1">
        <span className={`text-[40px] leading-none font-semibold tracking-tight ${streak > 0 ? 'text-aurora' : 'text-accent'}`}><AnimatedNumber value={streak} /></span>
        <span className="text-[16px] text-dark font-medium tracking-tight">séance{streak > 1 ? 's' : ''} d'affilée</span>
      </p>

      {atRisk && <StreakAlert streak={streak} className="-mt-1" />}

      {/* Semaine en cours */}
      <div>
        <div className="flex justify-between">
          {week.map((d, i) => (
            <div key={d.ds} data-cell={i} className="flex flex-col items-center gap-1.5 flex-1">
              <span className={`text-[10px] font-medium ${d.isToday ? 'text-dark' : 'text-accent'}`}>{DAY_LETTERS[i]}</span>
              <span className={`w-7 h-7 rounded-full flex items-center justify-center ${
                d.done ? 'bg-aurora'
                  : d.rest ? 'bg-soft border border-line-strong'
                  : d.isToday ? 'border border-dashed border-line-strong'
                  : d.future ? 'bg-soft/40' : 'bg-soft'
              }`}>
                {d.done && <CheckIcon />}
                {d.rest && <MoonIcon size={11} color="rgb(var(--color-muted))" />}
              </span>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-muted mt-2">
          {weekCount === 0 ? 'Aucune séance cette semaine' : `${weekCount} séance${weekCount > 1 ? 's' : ''} cette semaine`}
          {' · '}remise à 0 après {STREAK_BREAK_DAYS} jours sans sport
        </p>
      </div>

      {!doneToday && (
        <div className="flex gap-2">
          {!recoveryToday && (
            <button
              onClick={onGo}
              className="flex-1 h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold flex items-center justify-between pl-5 pr-1.5"
            >
              {todayProgress ? 'Continuer' : "J'y vais"}
              <span className="w-9 h-9 rounded-full bg-on-primary flex items-center justify-center">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-primary))" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M7 17L17 7M9 7h8v8" />
                </svg>
              </span>
            </button>
          )}
          <button
            onClick={onToggleRecovery}
            className={`h-12 rounded-full border border-line bg-soft text-dark text-[14px] font-medium flex items-center justify-center gap-2 px-4 ${recoveryToday ? 'flex-1' : ''}`}
          >
            <MoonIcon size={14} color="rgb(var(--color-muted))" />
            {recoveryToday ? 'Annuler la récup' : 'Récup'}
          </button>
        </div>
      )}
    </section>
  )
}

// ─── Saisie ───────────────────────────────────────────────────────────────────

// Formulaire en modale du bas, ou directement dans un écran (récap) si `embedded`
function SheetWrap({ embedded, onClose, children }) {
  if (embedded) return <div className="flex flex-col gap-4">{children}</div>
  return <BottomSheet onClose={onClose}>{children}</BottomSheet>
}

const inputCls = 'w-full min-w-0 h-12 rounded-[12px] bg-soft border border-transparent focus:border-line-strong px-4 text-[16px] text-dark outline-none'

function SheetHeader({ title, subtitle }) {
  return (
    <div>
      <h2 className="text-[20px] font-semibold tracking-tight text-dark">{title}</h2>
      {subtitle && <p className="text-[12px] text-muted mt-0.5">{subtitle}</p>}
    </div>
  )
}

function SaveButton({ disabled, saving, onClick }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || saving}
      className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40"
    >
      {saving ? 'Enregistrement…' : 'Enregistrer'}
    </button>
  )
}

export function SleepSheet({ user, todayStr, current, onClose, onSaved, embedded = false }) {
  const [bed, setBed] = useState(isNightTime(current?.bed_time) ? current.bed_time.slice(0, 5) : '23:30')
  const [wake, setWake] = useState(current?.wake_time?.slice(0, 5) ?? '07:30')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const minutes = bed && wake ? minutesBetween(bed, wake) : null
  const d = fmtDuration(minutes)

  const save = async () => {
    setSaving(true); setError('')
    const { error } = await supabase.from('health_logs').upsert({
      user_id: user.id, log_date: todayStr, bed_time: bed, wake_time: wake, sleep_minutes: minutes, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,log_date' })
    setSaving(false)
    if (error) { setError('Impossible d\'enregistrer (la table health_logs existe-t-elle ?).'); return }
    onSaved()
  }

  return (
    <SheetWrap embedded={embedded} onClose={onClose}>
      <SheetHeader title={embedded ? "Aujourd'hui" : "Nuit dernière"} subtitle={embedded ? "Corrige ta nuit si besoin" : "Heure de coucher et de lever"} />
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 min-w-0">
          <span className="text-[12px] text-muted">Couché à</span>
          <input type="time" value={bed} onChange={e => setBed(e.target.value)} className={inputCls + ' field-picker'} />
        </label>
        <label className="flex flex-col gap-1 min-w-0">
          <span className="text-[12px] text-muted">Levé à</span>
          <input type="time" value={wake} onChange={e => setWake(e.target.value)} className={inputCls + ' field-picker'} />
        </label>
      </div>
      {d && (
        <p className="text-[13px] text-muted">
          Soit <span className="text-dark font-semibold">{d.h} h {d.m}</span> de sommeil
        </p>
      )}
      {error && <p className="text-[12px] text-[#ef4444]">{error}</p>}
      <SaveButton disabled={!minutes} saving={saving} onClick={save} />
    </SheetWrap>
  )
}

function MorningSheet({ user, todayStr, firstName, current, logs, onClose, onSaved }) {
  // Heure de coucher en pleine journée (bouton touché par erreur) : ignorée
  const [bed, setBed] = useState(isNightTime(current?.bed_time) ? current.bed_time.slice(0, 5) : '')
  const [wake, setWake] = useState(nowHHMM())
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const minutes = bed && wake ? minutesBetween(bed, wake) : null
  const d = fmtDuration(minutes)

  // Moyenne des 7 nuits précédentes pour situer la nuit
  const prev = logs.filter(l => l.log_date < todayStr && l.sleep_minutes != null).slice(-7).map(l => l.sleep_minutes)
  const mean = avg(prev)
  const diff = minutes != null && mean != null ? Math.round(minutes - mean) : null
  const fmtDiff = (m) => {
    const a = Math.abs(m)
    const txt = a >= 60 ? `${Math.floor(a / 60)} h ${String(a % 60).padStart(2, '0')}` : `${a} min`
    return `${m >= 0 ? '+' : '−'}${txt}`
  }
  const verdict = minutes == null ? null
    : minutes >= 7 * 60 ? 'Belle nuit, tu as fait le plein.'
    : minutes >= 6 * 60 ? 'Nuit correcte, un peu juste.'
    : 'Nuit courte, ménage-toi aujourd\'hui.'

  const save = async () => {
    setSaving(true); setError('')
    const { error } = await supabase.from('health_logs').upsert({
      user_id: user.id, log_date: todayStr, bed_time: bed, wake_time: wake, sleep_minutes: minutes, updated_at: new Date().toISOString(),
    }, { onConflict: 'user_id,log_date' })
    setSaving(false)
    if (error) { setError('Impossible d\'enregistrer (la table health_logs existe-t-elle ?).'); return }
    onSaved()
  }

  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title={`Bonjour${firstName ? ` ${firstName}` : ''} ☀️`} subtitle="Ta nuit en un coup d'œil" />

      {/* Récap */}
      <div className="rounded-[20px] bg-surface border border-line p-4 flex flex-col gap-3">
        <div className="flex items-baseline gap-2">
          {d ? (
            <span className={`text-[40px] leading-none font-semibold tracking-tight ${sleepTone(minutes).text}`}>
              {d.h}<span className="text-[20px]"> h </span>{d.m}
            </span>
          ) : (
            <span className="text-[40px] leading-none font-semibold tracking-tight text-accent">–</span>
          )}
          <span className="text-[13px] text-muted">de sommeil</span>
        </div>
        <div className="flex gap-2 text-[12px]">
          <span className="px-2.5 py-1 rounded-full bg-soft text-dark">Couché {bed ? fmtTime(bed) : '?'}</span>
          <span className="px-2.5 py-1 rounded-full bg-soft text-dark">Levé {fmtTime(wake)}</span>
          {diff != null && (
            <span className="px-2.5 py-1 rounded-full bg-soft text-muted">{fmtDiff(diff)} vs moy.</span>
          )}
        </div>
        {verdict && <p className="text-[13px] text-muted">{verdict}</p>}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1 min-w-0">
          <span className="text-[12px] text-muted">Couché à</span>
          <input type="time" value={bed} onChange={e => setBed(e.target.value)} className={inputCls + ' field-picker'} />
        </label>
        <label className="flex flex-col gap-1 min-w-0">
          <span className="text-[12px] text-muted">Réveillé à</span>
          <input type="time" value={wake} onChange={e => setWake(e.target.value)} className={inputCls + ' field-picker'} />
        </label>
      </div>
      {!isNightTime(current?.bed_time) && (
        <p className="text-[11px] text-accent -mt-2">Pense au bouton « Je me couche » ce soir : l'heure sera notée toute seule.</p>
      )}
      {error && <p className="text-[12px] text-[#ef4444]">{error}</p>}
      <div className="flex gap-2">
        <button onClick={onClose} className="h-12 px-5 rounded-full bg-soft text-muted text-[14px] font-medium">Plus tard</button>
        <button
          onClick={save}
          disabled={!minutes || saving}
          className="flex-1 h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40"
        >
          {saving ? 'Enregistrement…' : 'Valider ma nuit'}
        </button>
      </div>
    </BottomSheet>
  )
}

export function WeightSheet({ user, todayStr, current, last, onClose, onSaved, embedded = false }) {
  const initial = current?.weight_kg ?? last?.weight_kg ?? ''
  const [kg, setKg] = useState(initial === '' ? '' : String(initial).replace('.', ','))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const toStr = (v) => (v == null ? '' : String(v).replace('.', ','))
  const [muscle, setMuscle] = useState(toStr(current?.muscle_kg))
  const [fat, setFat] = useState(toStr(current?.fat_kg))
  const [showComp, setShowComp] = useState(current?.muscle_kg != null || current?.fat_kg != null)
  const num = (v) => parseFloat(String(v).replace(',', '.'))
  const value = num(kg)
  const valid = Number.isFinite(value) && value > 20 && value < 400
  const muscleVal = num(muscle), fatVal = num(fat)
  const muscleOk = muscle === '' || (Number.isFinite(muscleVal) && muscleVal > 0 && muscleVal < 200)
  const fatOk = fat === '' || (Number.isFinite(fatVal) && fatVal >= 0 && fatVal < 200)

  const save = async () => {
    setSaving(true); setError('')
    const row = { user_id: user.id, log_date: todayStr, weight_kg: Math.round(value * 100) / 100, updated_at: new Date().toISOString() }
    // Envoyées seulement si remplies (et null si on efface une valeur déjà saisie)
    if (muscle !== '') row.muscle_kg = Math.round(muscleVal * 100) / 100
    else if (current?.muscle_kg != null) row.muscle_kg = null
    if (fat !== '') row.fat_kg = Math.round(fatVal * 100) / 100
    else if (current?.fat_kg != null) row.fat_kg = null
    const { error } = await supabase.from('health_logs').upsert(row, { onConflict: 'user_id,log_date' })
    setSaving(false)
    if (error) { setError(/muscle_kg|fat_kg/.test(error.message ?? '') ? 'Lance health_logs_add_columns.sql dans Supabase pour enregistrer muscle et graisse.' : 'Impossible d\'enregistrer (la table health_logs existe-t-elle ?).'); return }
    onSaved()
  }

  return (
    <SheetWrap embedded={embedded} onClose={onClose}>
      <SheetHeader title={embedded ? "Aujourd'hui" : "Pesée du jour"} subtitle={embedded ? "Corrige ta pesée si besoin" : "La moyenne sur 7 jours lisse les variations"} />
      <span className="text-[12px] text-muted -mb-2">Poids</span>
      <div className="relative">
        <input
          autoFocus={!embedded}
          inputMode="decimal"
          placeholder="72,4"
          value={kg}
          onChange={e => setKg(e.target.value)}
          onKeyDown={e => e.key === 'Enter' && valid && save()}
          className={`${inputCls} pr-12 text-[22px] font-semibold tracking-tight h-14`}
        />
        <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[14px] text-muted">kg</span>
      </div>
      {/* Muscle / graisse : optionnels, repliés par défaut (sauf s'ils sont déjà remplis) */}
      {showComp ? (
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] text-muted">Masse musculaire</span>
            <div className="relative">
              <input inputMode="decimal" placeholder="32,1" value={muscle} onChange={e => setMuscle(e.target.value)} className={`${inputCls} pr-10`} />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[13px] text-muted">kg</span>
            </div>
          </label>
          <label className="flex flex-col gap-1 min-w-0">
            <span className="text-[12px] text-muted">Masse grasse</span>
            <div className="relative">
              <input inputMode="decimal" placeholder="13,5" value={fat} onChange={e => setFat(e.target.value)} className={`${inputCls} pr-10`} />
              <span className="absolute right-4 top-1/2 -translate-y-1/2 text-[13px] text-muted">kg</span>
            </div>
          </label>
        </div>
      ) : (
        <button type="button" onClick={() => setShowComp(true)} style={{ minWidth: 0, minHeight: 0 }}
          className="h-10 rounded-full border border-dashed border-line-strong text-[13px] font-medium text-muted">
          + Masse musculaire / grasse (optionnel)
        </button>
      )}
      {error && <p className="text-[12px] text-[#ef4444]">{error}</p>}
      <SaveButton disabled={!valid || !muscleOk || !fatOk} saving={saving} onClick={save} />
    </SheetWrap>
  )
}
