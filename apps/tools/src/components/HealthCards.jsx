import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AnimatedNumber from './AnimatedNumber'
import StreakAlert from './StreakAlert'
import HealthRecap from './HealthRecap'
import BottomSheet from './BottomSheet'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { toDateStr } from '../lib/date'
import { computeDayStreak, streakAtRisk, STREAK_BREAK_DAYS } from '../lib/streak'
import { useHiddenTabs } from '../lib/tabs'
import { addDays, fmtDuration, fmtTime, fmtKg, fmtSteps, sleepTone, avg } from '../lib/health'
import { hasPhases, phaseShares, shortDuration } from '../lib/sleep'
import { Hypnogram, SleepDuration } from './SleepNight'
import { HeartSpark } from './HeartRate'
import { heartDay, restPulse, sessionName, sessionSeconds, whenText } from '../lib/sessionTime'
import { withings } from '../lib/withings'
import { fitbit } from '../lib/fitbit'
import { AURORE } from '../lib/palette'

// Encarts Sommeil, Poids et Sport de l'accueil ; l'onglet Santé montre Pas, Poids et la dernière nuit en grand.
// useHealthCards charge les données et renvoie { cards, sheets, refresh } :
// `cards` se place dans la page, `sheets` (récaps et saisies plein écran) hors du <main>.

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

/** Heure plausible de coucher (18 h – 6 h) ; une heure en journée = bouton touché par erreur. */
const isNightTime = (t) => { if (!t) return false; const h = Number(String(t).slice(0, 2)); return h >= 18 || h < 6 }

/** Change quand la pesée du jour change (ex. import Withings) : le formulaire du récap reprend les nouvelles valeurs. */
const weighKey = (l) => `${l?.weight_kg}|${l?.muscle_kg}|${l?.fat_kg}`

const MORNING_KEY = 'home_morning_prompt'

// ─── Données et encarts ───────────────────────────────────────────────────────

/** `morning` : propose la modale du matin (accueil seulement). `sport` : encart Sport. `detailed` (Santé) : Pas + Poids, la dernière nuit en grand et la fréquence cardiaque. */
export function useHealthCards({ user, today, firstName, morning = false, sport = true, detailed = false }) {
  const navigate = useNavigate()
  const { isHidden } = useHiddenTabs()
  const todayStr = toDateStr(today)
  const showSport = sport && !isHidden('/sport')

  const [logs, setLogs] = useRemembered('health.logs', [], { persist: true }) // health_logs des 28 derniers jours
  const [healthError, setHealthError] = useState(false)
  const [sessionDates, setSessionDates] = useRemembered('health.sessions', null, { persist: true }) // Set des jours où la séance est finie (tous les exercices ont une série)
  const [todayProgress, setTodayProgress] = useRemembered(`health.progress.${todayStr}`, null, { persist: true }) // { done, total } si la séance du jour est commencée mais pas finie
  const [sheet, setSheet] = useState(null)        // 'sleep-recap' | 'weight-recap' | 'steps-recap' | 'heart-recap' | 'morning' | null
  const [heartSession, setHeartSession] = useRemembered('health.heart', null) // dernière séance avec un pouls (Santé)
  const [sportWindows, setSportWindows] = useRemembered('health.windows', []) // dernières séances chronométrées, même en cours : pas du repos
  const [logsLoaded, setLogsLoaded] = useState(false)
  const [fitbitState, setFitbitState] = useRemembered('health.fitbit', null) // réponse de la dernière synchro Fitbit
  const [recoveryDates, setRecoveryDates] = useRemembered('health.recovery', new Set(), { persist: true }) // jours de récup déclarés
  const [recoveryError, setRecoveryError] = useState(false)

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

  const fetchHeart = () => {
    if (!user || !detailed) return
    supabase
      .from('sport_sessions')
      .select('id, session_date, started_at, ended_at, hr, sport_exercises(type, muscle)')
      .eq('user_id', user.id)
      .not('hr', 'is', null)
      .order('started_at', { ascending: false })
      .limit(1)
      .then(({ data }) => setHeartSession(data?.[0] ?? null)) // data null = sport_heart.sql pas encore lancé
  }

  const fetchWindows = () => {
    if (!user || !detailed) return
    supabase
      .from('sport_sessions')
      .select('started_at, ended_at')
      .eq('user_id', user.id)
      .gte('started_at', addDays(new Date(), -2).toISOString())
      .then(({ data }) => setSportWindows(data ?? []))
  }

  const refresh = () => { fetchLogs(); fetchHeart(); fetchWindows() }
  useEffect(refresh, [user])

  // Balance Withings et Fitbit : nouvelles données à l'ouverture et au retour dans l'app
  // (les fonctions limitent elles-mêmes à une demande toutes les 10 min). Les erreurs s'affichent dans l'onglet Santé.
  useEffect(() => {
    if (!user) return
    const pull = () => {
      if (document.visibilityState !== 'visible') return
      withings.sync().then(r => { if (r?.days > 0) fetchLogs() })
      fitbit.sync().then(r => { if (r?.days > 0) refresh(); setFitbitState(r ?? {}) })
    }
    pull()
    document.addEventListener('visibilitychange', pull)
    return () => document.removeEventListener('visibilitychange', pull)
  }, [user])

  // Modale du matin : à la première ouverture de la journée (entre 4 h et 14 h),
  // tant que la nuit n'est pas renseignée. Avec une Fitbit reliée, la nuit arrive toute seule : pas de modale.
  useEffect(() => {
    if (!morning || !logsLoaded || healthError || !fitbitState || fitbitState.connected) return
    const hour = new Date().getHours()
    if (hour < 4 || hour >= 14) return
    if (localStorage.getItem(MORNING_KEY) === todayStr) return
    const tonight = logs.find(l => l.log_date === todayStr)
    if (tonight?.sleep_minutes != null) return
    localStorage.setItem(MORNING_KEY, todayStr)
    setSheet('morning')
  }, [logsLoaded, fitbitState])

  const fetchRecovery = () => {
    if (!user || !sport) return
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
    if (!user) return // cartes déjà affichées pendant que la session se charge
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
    if (!user || !sport) return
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

  const metrics = (
    <>
      <div className="grid grid-cols-2 gap-3 pc:gap-4 pc:col-span-2">
        {detailed
          ? <StepsCard logs={logs} today={today} onEdit={() => setSheet('steps-recap')} />
          : <SleepCard logs={logs} today={today} onEdit={() => setSheet('sleep-recap')} />}
        <WeightCard logs={logs} today={today} onEdit={() => setSheet('weight-recap')} />
      </div>

      {detailed && <NightCard logs={logs} today={today} onEdit={() => setSheet('sleep-recap')} />}
      {detailed && <HeartCard logs={logs} today={today} session={heartSession} windows={sportWindows} fitbitState={fitbitState} onEdit={() => setSheet('heart-recap')} />}

      {healthError && (
        <p className="text-[11px] text-muted px-1">
          Le suivi sommeil / poids n'est pas encore activé : lance <code className="text-dark">supabase/health_logs_migration.sql</code> dans Supabase.
        </p>
      )}

    </>
  )

  // Sport (masquable dans Réglages → Onglets)
  const sportCard = (
    <>
      {showSport && <SportCard
        sessionDates={sessionDates}
        todayProgress={todayProgress}
        recoveryDates={recoveryDates}
        today={today}
        onGo={() => navigate('/sport')}
        onToggleRecovery={toggleRecovery}
      />}
      {recoveryError && !healthError && showSport && (
        <p className="text-[11px] text-muted px-1">
          Pour les jours de récup, lance <code className="text-dark">supabase/health_logs_add_columns.sql</code> dans Supabase.
        </p>
      )}
    </>
  )

  const cards = <>{metrics}{sportCard}</>

  const sheets = (
    <>
      {(sheet === 'sleep-recap' || sheet === 'weight-recap') && (
        <HealthRecap
          kind={sheet === 'sleep-recap' ? 'sleep' : 'weight'}
          user={user}
          today={today}
          onClose={() => { setSheet(null); fetchLogs() }}
          renderForm={(recapLogs, onSaved) => sheet === 'sleep-recap' ? (
            <SleepSheet
              user={user}
              todayStr={todayStr}
              current={recapLogs.find(l => l.log_date === todayStr)}
              onSaved={onSaved}
            />
          ) : (
            <WeightSheet
              key={weighKey(recapLogs.find(l => l.log_date === todayStr))}
              user={user}
              todayStr={todayStr}
              current={recapLogs.find(l => l.log_date === todayStr)}
              last={[...recapLogs].reverse().find(l => l.weight_kg != null)}
              onSaved={onSaved}
            />
          )}
        />
      )}
      {sheet === 'steps-recap' && (
        <HealthRecap kind="steps" user={user} today={today} onClose={() => setSheet(null)} />
      )}
      {sheet === 'heart-recap' && (
        <HealthRecap kind="heart" user={user} today={today} heartDay={heartDay(fitbitState?.latest)} onClose={() => setSheet(null)} />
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
    </>
  )

  // Après « Actualiser » dans Connexions : l'encart cœur reprend aussi l'état de la synchro (réponse déjà en mémoire)
  return { cards, metrics, sport: sportCard, sheets, refresh: () => { refresh(); fitbit.sync().then(r => setFitbitState(r ?? {})) } }
}

// ─── Cartes ───────────────────────────────────────────────────────────────────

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

function SleepCard({ logs, today, onEdit }) {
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
      <p data-late className="text-[10px] text-accent text-right">7 dernières nuits</p>
    </CardShell>
  )
}

function WeightCard({ logs, today, onEdit }) {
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
                <stop offset="0%" stopColor={AURORE[0]} />
                <stop offset="40%" stopColor={AURORE[1]} />
                <stop offset="70%" stopColor={AURORE[2]} />
                <stop offset="100%" stopColor={AURORE[3]} />
              </linearGradient>
            </defs>
            <path d={path} fill="none" stroke="url(#weight-aurora)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <circle cx={end[0]} cy={end[1]} r="2.6" fill="rgb(var(--color-dark))" vectorEffect="non-scaling-stroke" className="pc:hidden" />
            {/* PC : la carte est large, le cercle serait étiré en ovale */}
            <path d={`M${end[0]},${end[1]} h0`} stroke="rgb(var(--color-dark))" strokeWidth="7" strokeLinecap="round" vectorEffect="non-scaling-stroke" className="hidden pc:block" />
          </svg>
        ) : (
          <div className="h-full flex items-center">
            <div className="h-px w-full bg-line" />
          </div>
        )}
      </div>
      <p data-late className="text-[10px] text-accent text-right">14 derniers jours</p>
    </CardShell>
  )
}

function StepsCard({ logs, today, onEdit }) {
  const byDate = Object.fromEntries(logs.map(l => [l.log_date, l.steps]))
  const days = Array.from({ length: 7 }, (_, i) => byDate[toDateStr(addDays(today, i - 6))] ?? null)
  const hasSteps = logs.some(l => l.steps != null)
  const mean = avg(days.slice(0, 6).filter(v => v != null)) // sans aujourd'hui, pas fini
  const max = Math.max(...days.map(v => v ?? 0), 1)

  return (
    <CardShell onClick={onEdit} label="Voir le récap des pas">
      <p className="text-[12px] text-muted">Pas · aujourd'hui</p>
      {hasSteps ? (
        <p className="text-[26px] leading-none font-semibold tracking-tight text-dark mt-1">
          <AnimatedNumber value={days[6] ?? 0} format={fmtSteps} />
        </p>
      ) : (
        <p className="text-[26px] leading-none font-semibold tracking-tight text-accent mt-1">–</p>
      )}
      <p className="text-[11px] text-muted truncate">
        {!hasSteps ? 'Connecte ta Fitbit' : mean != null ? `Moyenne ${fmtSteps(mean)}` : 'Depuis ta Fitbit'}
      </p>
      <div className="flex items-end gap-[5px] h-[38px] mt-2">
        {days.map((v, i) => (
          <div key={i} data-vbar
            className={`flex-1 rounded-[3px] ${v == null ? 'bg-soft' : i === 6 ? 'bg-aurora-v' : 'bg-primary opacity-50'}`}
            style={{ height: v == null ? 4 : Math.max(6, (v / max) * 38) }} />
        ))}
      </div>
      <p data-late className="text-[10px] text-accent text-right">7 derniers jours</p>
    </CardShell>
  )
}

/** Santé : la dernière nuit en grand, avec ses phases si la Fitbit les a mesurées. */
function NightCard({ logs, today, onEdit }) {
  const last = [...logs].reverse().find(l => l.sleep_minutes != null)
  const detail = last?.sleep_detail
  const isToday = last?.log_date === toDateStr(today)
  const day = last && new Date(last.log_date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <CardShell onClick={onEdit} label="Voir le récap du sommeil">
      <p className="text-[12px] text-muted">Sommeil{last && ` · ${isToday ? 'nuit dernière' : day}`}</p>
      <div className="flex items-end justify-between gap-3 mt-1">
        {last
          ? <SleepDuration minutes={last.sleep_minutes} className="text-[36px]" unit="text-[18px]" />
          : <p className="text-[36px] leading-none font-semibold tracking-tight text-accent">–</p>}
        <p className="text-[12px] text-muted text-right">
          {last ? <>Couché {fmtTime(last.bed_time)}<br />Levé {fmtTime(last.wake_time)}</> : 'Connecte ta Fitbit ou ajoute ta nuit'}
        </p>
      </div>
      {detail?.seg && <div className="mt-4"><Hypnogram detail={detail} height={84} /></div>}
      {hasPhases(detail) && (
        <div data-late className="grid grid-cols-4 gap-2 mt-3">
          {phaseShares(detail).map(p => (
            <div key={p.key} className="min-w-0">
              <p className="flex items-center gap-1.5 text-[11px] text-muted">
                <span className="w-2 h-2 shrink-0 rounded-[2px]" style={{ background: p.color }} />{p.label}
              </p>
              <p className="text-[13px] font-semibold text-dark mt-0.5 whitespace-nowrap">{shortDuration(p.minutes)}</p>
            </div>
          ))}
        </div>
      )}
    </CardShell>
  )
}

/** Ce qui empêche la fréquence cardiaque d'arriver, dans l'ordre où il faut le régler ; null si tout va bien. */
function heartProblem(f) {
  if (!f) return null
  if (f.error) return fitbit.message(f)
  if (!f.connected) return null // déjà dit dans l'encart
  if (!f.version) return 'La fonction fitbit-sync déployée dans Supabase est une ancienne version. Remplace son code par le dernier index.ts, puis redéploie-la.'
  if (f.heart_error === 'sql') return 'Il manque des colonnes dans la base. Lance sport_heart.sql dans Supabase (sans risque à relancer).'
  if (f.heart === false) return 'Google n’a pas encore l’autorisation de partager ta fréquence cardiaque avec HadeTools.'
  if (f.heart_error) return `Google n’a pas donné la fréquence cardiaque. Détail : ${f.heart_error}`
  if (!f.latest?.at) return 'Google n’a envoyé aucun pouls sur les 14 derniers jours. Ouvre l’app de ta montre pour la synchroniser, puis reviens ici.'
  return null
}

/** Santé : deux chiffres (demande utilisateur 2026-12-23), le dernier pouls hors séance = au repos, et celui de la dernière séance. */
function HeartCard({ logs, today, session, windows, fitbitState, onEdit }) {
  const [authError, setAuthError] = useState('')
  const [opening, setOpening] = useState(false)
  const last = [...logs].reverse().find(l => l.resting_hr != null) // valeur du jour de Google, en secours
  const latest = fitbitState?.latest
  const rest = restPulse(latest, windows)
  const problem = authError || heartProblem(fitbitState)
  const day = heartDay(latest)
  const curve = day ?? session // la journée par défaut ; la courbe de chaque séance est dans le récap
  const dayOf = (ds) => ds === toDateStr(today) ? 'aujourd’hui' : new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')

  // Fitbit reliée avant l'ajout de la fréquence cardiaque : Google redemande l'accord
  const authorize = async (e) => {
    e.stopPropagation()
    setOpening(true)
    const res = await fitbit.start()
    if (res?.error) { setAuthError(fitbit.message(res)); setOpening(false) }
  }

  const block = (label, value, sub) => (
    <div className="flex-1 min-w-0">
      <p className="text-[11px] text-muted">{label}</p>
      <p className={`text-[30px] leading-none font-semibold tracking-tight mt-1.5 ${value == null ? 'text-accent' : 'text-dark'}`}>
        <AnimatedNumber value={value ?? '–'} />{value != null && <span className="text-[13px] text-muted font-medium ml-1">bpm</span>}
      </p>
      <p className="text-[11px] text-muted mt-1.5">{sub}</p>
    </div>
  )

  return (
    <CardShell onClick={onEdit} label="Voir le récap de la fréquence cardiaque">
      <p className="text-[12px] text-muted">Fréquence cardiaque</p>
      <div className="flex gap-4 mt-2">
        {rest
          ? block('Au repos', rest.bpm, whenText(rest.at))
          : block('Au repos', last?.resting_hr, last ? dayOf(last.log_date) : !fitbitState ? '' : fitbitState.connected ? 'Pas encore de mesure' : 'Connecte ta Fitbit')}
        <div className="w-px bg-line" />
        {block('Pendant le sport', session?.hr.avg, session ? `max ${session.hr.max} bpm` : 'Lance le chrono dans Sport')}
      </div>
      {curve && (
        <div className="mt-4">
          <HeartSpark session={curve} normal={!!day} />
          <p data-late className="text-[11px] text-muted mt-2">
            {session && `${day ? 'Dernière séance : ' : ''}${sessionName(session.sport_exercises)} · ${dayOf(session.session_date)} · ${shortDuration(sessionSeconds(session) / 60)}`}
          </p>
        </div>
      )}
      {problem && <p role="alert" className="text-[12px] text-danger mt-3 break-words">{problem}</p>}
      {fitbitState?.heart === false && (
        <button onClick={authorize} disabled={opening} className="mt-3 h-11 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-50">
          {opening ? 'Un instant…' : 'Autoriser la fréquence cardiaque'}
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

function SleepSheet({ user, todayStr, current, onSaved }) {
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
    <div className="flex flex-col gap-4">
      <SheetHeader title="Aujourd'hui" subtitle="Ajoute ou corrige ta nuit" />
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
      {error && <p className="text-[12px] text-danger-strong">{error}</p>}
      <SaveButton disabled={!minutes} saving={saving} onClick={save} />
    </div>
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
      {error && <p className="text-[12px] text-danger-strong">{error}</p>}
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

function WeightSheet({ user, todayStr, current, last, onSaved }) {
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
    <div className="flex flex-col gap-4">
      <SheetHeader title="Aujourd'hui" subtitle="Ajoute ou corrige ta pesée" />
      <span className="text-[12px] text-muted -mb-2">Poids</span>
      <div className="relative">
        <input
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
      {error && <p className="text-[12px] text-danger-strong">{error}</p>}
      <SaveButton disabled={!valid || !muscleOk || !fatOk} saving={saving} onClick={save} />
    </div>
  )
}
