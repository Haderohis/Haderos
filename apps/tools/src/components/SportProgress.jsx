import { useEffect, useMemo, useState } from 'react'
import Pill from './Pill'
import AnimatedNumber from './AnimatedNumber'
import RevealText from './RevealText'
import EmptyState from './EmptyState'
import { TipRow, AxisRow, HitZones, Marker, labelIndices, longDay } from './ChartKit'
import { supabase } from '../lib/supabase'
import { toDateStr } from '../lib/date'
import { useTheme } from '../contexts/ThemeContext'
import { averageLoad, loadSportProfile, LEVELS } from '../lib/strengthStandards'
import { AURORE } from '../lib/palette'
import { useBackClose } from '../hooks/useBackClose'

// Progression des exercices.
// - Petite carte sous la semaine (résumé sur 1 mois)
// - Clic → écran plein écran : période 7 j / 1 m / 6 m / 1 an + une carte par exercice
//   (exercices de la séance du jour d'abord). Mesure par séance : charge max (kg),
//   sinon reps max (poids du corps), minutes totales pour le cardio.

const RANGES = [
  { id: '7d', label: '7 j', days: 7 },
  { id: '1m', label: '1 m', days: 30 },
  { id: '6m', label: '6 m', days: 182 },
  { id: '1y', label: '1 an', days: 365 },
]

const fmt = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })
const addDays = (ds, n) => { const d = new Date(ds + 'T12:00:00'); d.setDate(d.getDate() + n); return toDateStr(d) }
const shortDate = (ds) => new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '')

function metricOf(type, sets) {
  if (!sets?.length) return null
  if (type === 'cardio') {
    const sec = sets.reduce((n, s) => n + (s.duration_seconds || 0), 0)
    return sec ? { value: Math.round(sec / 60), unit: 'min' } : null
  }
  const w = Math.max(...sets.map(s => Number(s.weight_kg) || 0))
  if (w > 0) return { value: w, unit: 'kg' }
  const r = Math.max(...sets.map(s => Number(s.reps) || 0))
  return r > 0 ? { value: r, unit: 'reps' } : null
}

// Points d'un exercice sur une période (garde l'unité la plus récente)
function seriesIn(ex, from, to) {
  const pts = ex.points.filter(p => p.date >= from && p.date <= to)
  const unit = pts.at(-1)?.unit
  return pts.filter(p => p.unit === unit)
}

function deltaOf(pts) {
  return pts.length > 1 ? pts.at(-1).value - pts[0].value : null
}

function useStops() {
  const { dark } = useTheme()
  return dark
    ? AURORE
    : ['rgb(var(--color-primary))', 'rgb(var(--color-primary))']
}

export default function SportProgress({ user, dayExercises, selectedDate, refreshKey, renderIcon, bodyWeight = null, embedded = false }) {
  const [history, setHistory] = useState(null) // [{ name, type, muscle, points: [{date, value, unit}] }]
  const [open, setOpen] = useState(false)
  const stops = useStops()

  useEffect(() => {
    if (!user) return
    let cancelled = false
    supabase
      .from('sport_exercises')
      .select('name, type, muscle, sport_sets(weight_kg, reps, duration_seconds), sport_sessions!inner(session_date, user_id)')
      .eq('sport_sessions.user_id', user.id)
      .gte('sport_sessions.session_date', addDays(selectedDate, -365))
      .lte('sport_sessions.session_date', selectedDate)
      .then(({ data }) => {
        if (cancelled) return
        const byName = new Map()
        for (const r of data ?? []) {
          const date = r.sport_sessions?.session_date
          const m = date && metricOf(r.type, r.sport_sets)
          const ex = byName.get(r.name) ?? { name: r.name, type: r.type, muscle: r.muscle, byDate: new Map() }
          if (r.muscle) ex.muscle = r.muscle
          if (m) {
            const prev = ex.byDate.get(date)
            if (!prev || m.value > prev.value) ex.byDate.set(date, { date, ...m })
          }
          byName.set(r.name, ex)
        }
        setHistory([...byName.values()].map(ex => ({
          name: ex.name, type: ex.type, muscle: ex.muscle,
          points: [...ex.byDate.values()].sort((a, b) => a.date.localeCompare(b.date)),
        })).filter(ex => ex.points.length))
      })
    return () => { cancelled = true }
  }, [user, selectedDate, refreshKey])

  const summary = useMemo(() => {
    if (!history) return null
    const from = addDays(selectedDate, -29)
    const tracked = history.map(ex => seriesIn(ex, from, selectedDate)).filter(p => p.length)
    const up = tracked.filter(p => (deltaOf(p) ?? 0) > 0).length
    return { tracked: tracked.length, up }
  }, [history, selectedDate])

  if (!history || !history.length) return null

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        className={embedded
          ? 'relative w-full rounded-[18px] bg-base/40 border border-line px-3 py-3 flex items-center gap-3 text-left'
          : 'bg-surface border border-line cc-border rounded-[24px] p-4 flex items-center gap-3 text-left hover:border-line-strong transition-colors'}
      >
        <div className="w-11 h-11 rounded-full bg-soft flex items-center justify-center shrink-0">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="url(#prog-ic)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <defs>
              <linearGradient id="prog-ic" x1="0" x2="1" y1="1" y2="0">
                {stops.map((c, i, a) => <stop key={i} offset={i / (a.length - 1)} style={{ stopColor: c }} />)}
              </linearGradient>
            </defs>
            <path d="M3 17l6-6 4 4 8-8" /><path d="M15 7h6v6" />
          </svg>
        </div>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold tracking-tight text-dark">Progression</p>
          <p className="text-[12px] text-muted truncate">
            {summary.tracked
              ? <><span className={summary.up ? 'text-aurora font-medium' : ''}>{summary.up} en hausse</span> sur {summary.tracked} exercice{summary.tracked > 1 ? 's' : ''} ce mois-ci</>
              : 'Aucune séance ce mois-ci'}
          </p>
        </div>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0"><path d="M9 18l6-6-6-6" /></svg>
      </button>

      {open && (
        <ProgressScreen
          history={history}
          dayNames={dayExercises.map(e => e.name)}
          selectedDate={selectedDate}
          renderIcon={renderIcon}
          bodyWeight={bodyWeight}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  )
}

function ProgressScreen({ history, dayNames, selectedDate, renderIcon, bodyWeight, onClose }) {
  const profile = useMemo(loadSportProfile, [])
  const [rangeId, setRangeId] = useState('1m')
  const range = RANGES.find(r => r.id === rangeId)
  const from = addDays(selectedDate, -(range.days - 1))

  useBackClose(true, onClose)
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])

  const rows = history
    .map(ex => ({ ...ex, pts: seriesIn(ex, from, selectedDate) }))
    .filter(ex => ex.pts.length)
  const today = rows.filter(r => dayNames.includes(r.name))
  const others = rows.filter(r => !dayNames.includes(r.name)).sort((a, b) => b.pts.length - a.pts.length)
  const up = rows.filter(r => (deltaOf(r.pts) ?? 0) > 0).length

  return (
    <div className="fixed inset-0 z-50 bg-base flex flex-col" role="dialog" aria-modal="true" aria-label="Progression">
      <header className="absolute top-0 inset-x-0 z-10 h-[76px] flex items-center px-4 glass-header">
        <button onClick={onClose} className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark whitespace-nowrap overflow-hidden"><RevealText text="Progression" /></h1>
      </header>

      <div className="flex-1 overflow-y-auto" data-animate-root>
        <div className="max-w-xl mx-auto px-4 pt-[92px] pb-10 flex flex-col gap-4">
          <div className="relative flex p-1 rounded-full bg-surface border border-line" role="tablist" aria-label="Période">
            <Pill className="inset-y-1 rounded-full bg-primary" />
            {RANGES.map(r => (
              <button
                key={r.id}
                role="tab"
                aria-selected={r.id === rangeId}
                data-on={r.id === rangeId}
                onClick={() => setRangeId(r.id)}
                className={`relative flex-1 h-9 rounded-full text-[13px] font-medium transition-colors ${r.id === rangeId ? 'text-on-primary' : 'text-muted'}`}
              >
                {r.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-[20px] bg-surface border border-line p-4">
              <p className="text-[11px] text-muted">Exercices suivis</p>
              <p className="text-[24px] font-semibold tracking-tight text-dark mt-0.5"><AnimatedNumber value={rows.length} /></p>
            </div>
            <div className="rounded-[20px] bg-surface border border-line p-4">
              <p className="text-[11px] text-muted">En progression</p>
              <p className={`text-[24px] font-semibold tracking-tight mt-0.5 ${up ? 'text-aurora' : 'text-dark'}`}><AnimatedNumber value={up} /></p>
            </div>
          </div>

          {bodyWeight ? (
            <p className="text-[12px] text-muted px-1 -mt-1">
              Charges moyennes pour <span className="text-dark font-medium">{fmt(bodyWeight)} kg</span> · niveau {(LEVELS.find(l => l.id === profile.level) ?? LEVELS[1]).label.toLowerCase()} (réglable dans « Générer une séance »)
            </p>
          ) : (
            <p className="text-[12px] text-muted px-1 -mt-1">Pèse-toi sur l'accueil pour voir les charges moyennes de chaque exercice.</p>
          )}

          {rows.length === 0 && (
            <EmptyState kicker="Progression" title="Aucune séance" subtitle="sur cette période" />
          )}

          {today.length > 0 && <SectionTitle>Séance du jour</SectionTitle>}
          {today.map(r => <ExerciseCard key={r.name} ex={r} renderIcon={renderIcon} bodyWeight={bodyWeight} profile={profile} />)}

          {others.length > 0 && <SectionTitle>{today.length ? 'Autres exercices' : 'Exercices'}</SectionTitle>}
          {others.map(r => <ExerciseCard key={r.name} ex={r} renderIcon={renderIcon} bodyWeight={bodyWeight} profile={profile} />)}
        </div>
      </div>
    </div>
  )
}

function SectionTitle({ children }) {
  return <h2 className="text-[12px] text-muted px-1 -mb-1">{children}</h2>
}

function ExerciseCard({ ex, renderIcon, bodyWeight, profile }) {
  const stops = useStops()
  const pts = ex.pts
  const last = pts.at(-1)
  const delta = deltaOf(pts)
  const best = Math.max(...pts.map(p => p.value))
  // Charge moyenne pour le poids de corps (même unité que la courbe : kg ou reps)
  const a = averageLoad(ex.name, ex.muscle, ex.type, bodyWeight, profile)
  const avg = a && ((a.kind === 'kg' && last.unit === 'kg') || (a.kind === 'reps' && last.unit === 'reps')) ? a : null
  const gap = avg ? last.value - avg.value : null

  const W = 320, H = 110, PAD = 8
  const lo = Math.min(...pts.map(p => p.value), avg?.value ?? Infinity), hi = Math.max(best, avg?.value ?? -Infinity)
  const span = Math.max(hi - lo, 1)
  const x = (i) => pts.length > 1 ? PAD + (i / (pts.length - 1)) * (W - 2 * PAD) : W / 2
  const y = (v) => PAD + (1 - (v - (lo - span * 0.15)) / (span * 1.3)) * (H - 2 * PAD)
  const path = pts.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(p.value).toFixed(1)}`).join(' ')
  const area = pts.length > 1 ? `${path} L${x(pts.length - 1).toFixed(1)},${H} L${x(0).toFixed(1)},${H} Z` : null
  const gid = `pg-${ex.name.replace(/[^a-z0-9]/gi, '')}`
  const [sel, setSel] = useState(null)
  useEffect(() => setSel(null), [pts.length, pts[0]?.date])
  const pctOf = (i) => (x(i) / W) * 100
  const labels = labelIndices(pts.length, 4).map(i => ({ pct: pctOf(i), text: shortDate(pts[i].date) }))
  const selP = sel != null ? pts[sel] : null
  const tip = selP && { pct: pctOf(sel), label: longDay(selP.date), value: `${fmt(selP.value)} ${selP.unit}` }

  return (
    <section className="rounded-[24px] bg-surface border border-line p-4">
      <div className="flex items-center gap-3">
        <div className="w-10 h-10 rounded-full bg-soft flex items-center justify-center shrink-0">{renderIcon(ex.muscle, ex.type)}</div>
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold tracking-tight text-dark truncate">{ex.name}</p>
          <p className="text-[12px] text-muted">{pts.length} séance{pts.length > 1 ? 's' : ''} · record {fmt(best)} {last.unit}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[20px] leading-none font-semibold tracking-tight text-dark"><AnimatedNumber value={last.value} format={v => fmt(Math.round(v * 10) / 10)} /><span className="text-[12px] text-muted font-medium ml-0.5">{last.unit}</span></p>
          <p className={`text-[12px] font-medium mt-1 ${delta == null ? 'text-accent' : delta > 0 ? 'text-aurora' : delta < 0 ? 'text-danger' : 'text-muted'}`}>
            {delta == null ? '–' : `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${fmt(Math.abs(delta))} ${last.unit}`}
          </p>
        </div>
      </div>

      {avg && (
        <div className="mt-3 flex items-center gap-2 rounded-[14px] bg-soft px-3 py-2">
          <span className="w-4 border-t-2 border-dashed border-accent shrink-0" aria-hidden="true" />
          <p className="flex-1 min-w-0 text-[12px] text-muted">
            Moyenne : <span className="text-dark font-medium">{fmt(avg.value)} {avg.kind === 'kg' ? 'kg' : 'reps'}</span>
            {avg.kind === 'kg' && <> × {avg.reps}{avg.perHand ? ' · par haltère' : ''}</>}
          </p>
          <p className={`text-[12px] font-medium shrink-0 ${gap > 0 ? 'text-aurora' : gap < 0 ? 'text-danger' : 'text-dark'}`}>
            {gap === 0 ? 'Dans la moyenne' : `${gap > 0 ? '+' : '−'}${fmt(Math.abs(gap))} ${last.unit}`}
          </p>
        </div>
      )}

      <TipRow tip={tip} className="mt-2" hint="Touche un point pour le détail" />
      <div key={`${pts[0].date}-${pts.length}`} className="relative h-[110px]">
      <svg data-line viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-[110px] overflow-visible" aria-hidden="true">
        <defs>
          <linearGradient id={gid} x1="0" x2="1" y1="0" y2="0">
            {stops.map((c, i) => <stop key={i} offset={i / (stops.length - 1)} style={{ stopColor: c }} />)}
          </linearGradient>
          <linearGradient id={`${gid}-a`} x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" style={{ stopColor: stops[1], stopOpacity: 0.2 }} />
            <stop offset="1" style={{ stopColor: stops[1], stopOpacity: 0 }} />
          </linearGradient>
        </defs>
        {[0.33, 0.66].map(f => <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--c-line)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />)}
        {avg && <line x1="0" x2={W} y1={y(avg.value)} y2={y(avg.value)} stroke="rgb(var(--color-accent))" strokeWidth="1.5" strokeDasharray="5 5" vectorEffect="non-scaling-stroke" />}
        {area && <path d={area} fill={`url(#${gid}-a)`} />}
        {pts.length > 1 && <path d={path} fill="none" stroke={`url(#${gid})`} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
      </svg>
      {pts.map((p, i) => (
        <span key={p.date} data-late className={`absolute rounded-full bg-[rgb(var(--color-dark))] pointer-events-none ${i === pts.length - 1 ? 'w-[7px] h-[7px] -ml-[3.5px] -mt-[3.5px]' : 'w-[5px] h-[5px] -ml-[2.5px] -mt-[2.5px]'}`} style={{ left: `${pctOf(i)}%`, top: `${(y(p.value) / H) * 100}%` }} />
      ))}
      {selP && <Marker pctX={pctOf(sel)} pctY={(y(selP.value) / H) * 100} />}
      <HitZones points={pts.map((_, i) => ({ pct: pctOf(i) }))} selected={sel} onSelect={setSel} label={(k) => `${longDay(pts[k].date)} : ${fmt(pts[k].value)} ${pts[k].unit}`} />
      </div>
      <AxisRow key={`axe-${pts[0].date}-${pts.length}`} labels={labels} className="mt-1" />
    </section>
  )
}
