import { useEffect, useMemo, useState } from 'react'
import AnimatedNumber from './AnimatedNumber'
import { TipRow, AxisRow, HitZones, Marker } from './ChartKit'
import { supabase } from '../lib/supabase'
import { toDateStr } from '../lib/date'
import { addDays, avg } from '../lib/health'
import { shortDuration } from '../lib/sleep'
import { clockOf, heartPoints, sessionName, sessionSeconds } from '../lib/sessionTime'

// Fréquence cardiaque : courbe d'une séance (encart de Santé et récap) et récap (repos + séances).

const H = 100
const STOPS = ['#7FD4F0', '#B7A9F7', '#F3A6C8', '#FF8A4C']

/** pts : [{ pct, value }] ; échelle calée sur les valeurs. Renvoie la position verticale (%) de chaque point. */
function scale(pts) {
  const lo = Math.min(...pts.map(p => p.value)), hi = Math.max(...pts.map(p => p.value))
  const span = Math.max(hi - lo, 6)
  const mid = (lo + hi) / 2
  return (v) => 50 - ((v - mid) / span) * 84
}

function Line({ id, pts, yOf, height }) {
  return (
    <svg data-line viewBox={`0 0 100 ${H}`} preserveAspectRatio="none" className="block w-full overflow-visible" style={{ height }}>
      <defs>
        <linearGradient id={id} gradientUnits="userSpaceOnUse" x1="0" x2="100" y1="0" y2="0">
          {STOPS.map((c, i) => <stop key={c} offset={i / (STOPS.length - 1)} stopColor={c} />)}
        </linearGradient>
      </defs>
      <path d={pts.map((p, i) => `${i ? 'L' : 'M'}${p.pct.toFixed(2)},${yOf(p.value).toFixed(2)}`).join(' ')}
        fill="none" stroke={`url(#${id})`} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

const curveOf = (session, max) => {
  const total = sessionSeconds(session) || 1
  return heartPoints(session.hr, max).map(p => ({ pct: Math.min(100, (p.sec / total) * 100), value: p.bpm, sec: p.sec }))
}

/** Petite courbe sans interaction (encart). */
export function HeartSpark({ session, height = 56 }) {
  const pts = curveOf(session, 60)
  if (pts.length < 2) return null
  return <Line id="heart-spark" pts={pts} yOf={scale(pts)} height={height} />
}

/** Courbe d'une séance : toucher un point donne l'heure et le pouls. */
function SessionCurve({ session }) {
  const [sel, setSel] = useState(null)
  const pts = useMemo(() => curveOf(session, 40), [session])
  if (pts.length < 2) return null
  const yOf = scale(pts)
  const start = Date.parse(session.started_at)
  const p = sel != null ? pts[sel] : null
  const at = (x) => clockOf(start + x.sec * 1000)
  return (
    <div className="pb-1">
      <TipRow tip={p && { pct: p.pct, label: at(p), value: `${Math.round(p.value)} bpm` }} hint="Touche la courbe pour le détail" />
      <div className="relative h-[110px]">
        <Line id={`heart-${session.id}`} pts={pts} yOf={yOf} height={110} />
        {p && <Marker pctX={p.pct} pctY={yOf(p.value)} />}
        <HitZones points={pts} selected={sel} onSelect={setSel} label={i => `${at(pts[i])} : ${Math.round(pts[i].value)} battements par minute`} />
      </div>
      <AxisRow labels={[0, 50, 100].map(pct => ({ pct, text: clockOf(start + sessionSeconds(session) * 10 * pct) }))} />
    </div>
  )
}

/** Récap plein écran (dans HealthRecap) : repos sur la période, puis les séances chronométrées. */
export function HeartRecap({ user, logs, buckets, range, today, axisLabels, bucketDate, periodLabel, Stat, day }) {
  const [sessions, setSessions] = useState([])
  const [open, setOpen] = useState(null)
  const [sel, setSel] = useState(null)
  const from = toDateStr(addDays(today, -(range.days - 1)))

  useEffect(() => {
    supabase.from('sport_sessions')
      .select('id, session_date, started_at, ended_at, hr, sport_exercises(type, muscle)')
      .eq('user_id', user.id).not('ended_at', 'is', null)
      .gte('session_date', toDateStr(addDays(today, -364)))
      .order('started_at', { ascending: false })
      .then(({ data }) => { setSessions(data ?? []); setOpen(data?.find(s => s.hr)?.id ?? null) })
  }, [user, today])
  useEffect(() => setSel(null), [range.id])

  const resting = logs.filter(l => l.log_date >= from && l.resting_hr != null)
  const mean = avg(resting.map(l => l.resting_hr))
  const n = buckets.length
  const pctOf = (i) => (n > 1 ? 2 + (i / (n - 1)) * 96 : 50)
  const pts = buckets.map((b, i) => ({ b, pct: pctOf(i), value: b.value })).filter(p => p.value != null)
  const yOf = pts.length ? scale(pts) : null
  const p = sel != null ? pts[sel] : null

  const shown = sessions.filter(s => s.session_date >= from)
  const withHr = shown.filter(s => s.hr)

  return (
    <>
      {day && (
        <section className="rounded-[24px] bg-surface border border-line p-5">
          <p className="text-[12px] text-muted">Dernières 24 h</p>
          <SessionCurve session={day} />
        </section>
      )}

      <section className="rounded-[24px] bg-surface border border-line p-5">
        <p className="text-[12px] text-muted">Au repos · {periodLabel(range)}</p>
        <p className={`text-[40px] leading-none font-semibold tracking-tight mt-1 ${mean == null ? 'text-accent' : 'text-dark'}`}>
          <AnimatedNumber value={mean ?? '–'} />{mean != null && <span className="text-[18px] text-muted font-medium ml-1.5">bpm</span>}
        </p>
        {pts.length ? (
          <>
            <TipRow className="mt-3" tip={p && { pct: p.pct, label: bucketDate(p.b, range), value: `${range.weekly ? 'Moy. ' : ''}${Math.round(p.value)} bpm` }} hint="Touche un point pour le détail" />
            <div key={range.id} className="relative h-[130px]">
              <Line id="heart-rest" pts={pts} yOf={yOf} height={130} />
              {p ? <Marker pctX={p.pct} pctY={yOf(p.value)} /> : <Marker pctX={pts.at(-1).pct} pctY={yOf(pts.at(-1).value)} hideLine late />}
              <HitZones points={pts} selected={sel} onSelect={setSel} label={i => `${bucketDate(pts[i].b, range)} : ${Math.round(pts[i].value)} battements par minute`} />
            </div>
            <AxisRow key={`axe-${range.id}`} labels={axisLabels(buckets, range, pctOf)} />
          </>
        ) : (
          <div className="mt-4 h-[110px] rounded-[16px] bg-soft/50 flex items-center justify-center text-[13px] text-muted">Aucune mesure sur cette période</div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Moyenne en séance" value={withHr.length ? `${Math.round(avg(withHr.map(s => s.hr.avg)))} bpm` : '–'} sub={withHr.length ? `sur ${withHr.length} séance${withHr.length > 1 ? 's' : ''}` : null} />
        <Stat label="Durée moyenne" value={shown.length ? shortDuration(avg(shown.map(s => sessionSeconds(s))) / 60) : '–'} sub={shown.length ? 'par séance' : null} />
      </div>

      <section className="rounded-[24px] bg-surface border border-line p-5 flex flex-col">
        <p className="text-[12px] text-muted">Séances</p>
        {!shown.length && <p className="text-[13px] text-muted mt-3">Lance le chrono avec « Commencer une séance » dans Sport : tes séances arriveront ici.</p>}
        {shown.map(s => (
          <div key={s.id} className="border-b border-line last:border-0">
            <button type="button" onClick={() => setOpen(open === s.id ? null : s.id)} disabled={!s.hr} aria-expanded={open === s.id}
              className="w-full py-3 flex items-center justify-between gap-3 text-left">
              <span className="min-w-0">
                <span className="block text-[14px] font-semibold text-dark leading-snug">{sessionName(s.sport_exercises)}</span>
                <span className="block text-[12px] text-muted">
                  {new Date(s.session_date + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')} · {shortDuration(sessionSeconds(s) / 60)}
                </span>
              </span>
              <span className="shrink-0 text-right">
                <span className="block text-[14px] font-semibold text-dark">{s.hr ? `${s.hr.avg} bpm` : '–'}</span>
                <span className="block text-[12px] text-muted">{s.hr ? `max ${s.hr.max}` : 'pas de pouls'}</span>
              </span>
            </button>
            {open === s.id && s.hr && <SessionCurve session={s} />}
          </div>
        ))}
      </section>
    </>
  )
}
