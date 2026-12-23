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

// Plage habituelle au repos chez l'adulte, en bande transparente (demande utilisateur). Pas d'alerte en dehors :
// moins de 60 est courant pendant le sommeil et chez les sportifs. Jamais sur une courbe de séance.
const NORMAL = { lo: 60, hi: 100 }

/** pts : [{ pct, value }], `include` : valeurs à garder visibles. Échelle avec 2 à 4 repères ronds : { yOf (position en %), ticks }. */
function scale(pts, include = []) {
  const values = [...pts.map(p => p.value), ...include]
  let lo = Math.min(...values), hi = Math.max(...values)
  if (hi - lo < 4) { lo -= 2; hi += 2 }
  const step = [2, 5, 10, 20, 50].find(s => Math.ceil(hi / s) - Math.floor(lo / s) <= 3) ?? 100
  lo = Math.floor(lo / step) * step
  hi = Math.ceil(hi / step) * step
  const ticks = []
  for (let v = lo; v <= hi; v += step) ticks.push(v)
  return { yOf: (v) => ((hi - v) / (hi - lo)) * 100, ticks }
}

/** Zone d'un graphique : repères en bpm à droite, courbe à gauche. `children(yOf)` se pose par-dessus la courbe. `include` (bpm à garder visibles) ajoute la bande NORMAL. */
function Chart({ id, pts, height, include, children }) {
  const { yOf, ticks } = scale(pts, include)
  const top = Math.max(0, yOf(NORMAL.hi)), bottom = Math.min(100, yOf(NORMAL.lo))
  return (
    <div className="relative" style={{ height }}>
      {include && bottom > top && (
        <div data-late className="absolute left-0 right-9 rounded-[6px] pointer-events-none" style={{ top: `${top}%`, height: `${bottom - top}%`, background: BAND }} />
      )}
      {ticks.map(v => (
        <div key={v} className="absolute left-0 right-0 border-t border-dashed border-line-strong" style={{ top: `${yOf(v)}%` }}>
          <span className="absolute -top-[9px] right-0 text-[10px] text-accent bg-surface pl-1 tabular-nums">{v}</span>
        </div>
      ))}
      <div className="absolute inset-0 right-9">
        <Line id={id} pts={pts} yOf={yOf} height={height} />
        {children?.(yOf)}
      </div>
    </div>
  )
}

const BAND = 'rgba(127, 212, 240, 0.13)'

function NormalLegend() {
  return (
    <p data-late className="flex items-center gap-1.5 text-[11px] text-muted mt-2">
      <span className="w-3 h-2.5 shrink-0 rounded-[3px]" style={{ background: 'rgba(127, 212, 240, 0.35)' }} />
      Plage habituelle au repos : {NORMAL.lo} à {NORMAL.hi} bpm
    </p>
  )
}

/** Heures sous une courbe : heures rondes sur une journée, sinon début, milieu et fin. */
function TimeAxis({ session }) {
  const start = Date.parse(session.started_at), total = sessionSeconds(session) * 1000
  let labels = [0, 50, 100].map(pct => ({ pct, text: clockOf(start + (total * pct) / 100) }))
  if (total > 12 * 3600_000) {
    labels = []
    const t = new Date(start)
    t.setHours(Math.ceil((t.getHours() + t.getMinutes() / 60) / 6) * 6, 0, 0, 0)
    for (; t.getTime() <= start + total; t.setHours(t.getHours() + 6)) labels.push({ pct: ((t - start) / total) * 100, text: `${t.getHours()} h` })
  }
  return <AxisRow labels={labels} className="mr-9" />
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

/** Courbe sans interaction (encart). */
export function HeartSpark({ session, height = 76, normal = false }) {
  const pts = curveOf(session, 60)
  if (pts.length < 2) return null
  return <div><Chart id="heart-spark" pts={pts} height={height} include={normal ? [NORMAL.lo, NORMAL.hi] : undefined} /><TimeAxis session={session} />{normal && <NormalLegend />}</div>
}

/** Courbe d'une séance : toucher un point donne l'heure et le pouls. */
function SessionCurve({ session, normal = false }) {
  const [sel, setSel] = useState(null)
  const pts = useMemo(() => curveOf(session, 40), [session])
  if (pts.length < 2) return null
  const start = Date.parse(session.started_at)
  const p = sel != null ? pts[sel] : null
  const at = (x) => clockOf(start + x.sec * 1000)
  return (
    <div className="pb-1">
      <TipRow className="mr-9" tip={p && { pct: p.pct, label: at(p), value: `${Math.round(p.value)} bpm` }} hint="Touche la courbe pour le détail" />
      <Chart id={`heart-${session.id}`} pts={pts} height={110} include={normal ? [NORMAL.lo, NORMAL.hi] : undefined}>{yOf => <>
        {p && <Marker pctX={p.pct} pctY={yOf(p.value)} />}
        <HitZones points={pts} selected={sel} onSelect={setSel} label={i => `${at(pts[i])} : ${Math.round(pts[i].value)} battements par minute`} />
      </>}</Chart>
      <TimeAxis session={session} />
      {normal && <NormalLegend />}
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
  const p = sel != null ? pts[sel] : null

  const shown = sessions.filter(s => s.session_date >= from)
  const withHr = shown.filter(s => s.hr)

  return (
    <>
      {day && (
        <section className="rounded-[24px] bg-surface border border-line p-5">
          <p className="text-[12px] text-muted">Dans la journée</p>
          <SessionCurve session={day} normal />
        </section>
      )}

      <section className="rounded-[24px] bg-surface border border-line p-5">
        <p className="text-[12px] text-muted">Au repos, calculé par Google · {periodLabel(range)}</p>
        <p className={`text-[40px] leading-none font-semibold tracking-tight mt-1 ${mean == null ? 'text-accent' : 'text-dark'}`}>
          <AnimatedNumber value={mean ?? '–'} />{mean != null && <span className="text-[18px] text-muted font-medium ml-1.5">bpm</span>}
        </p>
        {pts.length ? (
          <>
            <TipRow className="mt-3 mr-9" tip={p && { pct: p.pct, label: bucketDate(p.b, range), value: `${range.weekly ? 'Moy. ' : ''}${Math.round(p.value)} bpm` }} hint="Touche un point pour le détail" />
            <Chart key={range.id} id="heart-rest" pts={pts} height={130} include={[NORMAL.lo]}>{yOf => <>
              {p ? <Marker pctX={p.pct} pctY={yOf(p.value)} /> : <Marker pctX={pts.at(-1).pct} pctY={yOf(pts.at(-1).value)} hideLine late />}
              <HitZones points={pts} selected={sel} onSelect={setSel} label={i => `${bucketDate(pts[i].b, range)} : ${Math.round(pts[i].value)} battements par minute`} />
            </>}</Chart>
            <AxisRow key={`axe-${range.id}`} labels={axisLabels(buckets, range, pctOf)} className="mr-9" />
            <NormalLegend />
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
