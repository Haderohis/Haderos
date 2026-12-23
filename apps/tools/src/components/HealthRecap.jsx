import { useCallback, useEffect, useMemo, useState } from 'react'
import Pill from './Pill'
import RevealText from './RevealText'
import { supabase } from '../lib/supabase'
import { toDateStr } from '../lib/date'
import { useTheme } from '../contexts/ThemeContext'
import { addDays, fmtDuration, fmtTime, fmtKg, fmtSteps, sleepTone, avg } from '../lib/health'
import { PHASES, hasPhases, phaseShares, shortDuration } from '../lib/sleep'
import { NightView, SleepDuration } from './SleepNight'
import { HeartRecap } from './HeartRate'
import AnimatedNumber from './AnimatedNumber'
import { TipRow, AxisRow, HitZones, Marker, labelIndices, longDay } from './ChartKit'
import { AURORE, teinte } from '../lib/palette'
import { useBackClose } from '../hooks/useBackClose'

// Écran récap plein écran pour le sommeil, le poids, les pas ou la fréquence cardiaque :
// sélecteur de période, graphique, chiffres clés, puis formulaire du jour (renderForm, sauf pour les pas et le cœur).

const RANGES = [
  { id: '7d', label: '7 j', days: 7, weekly: false },
  { id: '1m', label: '1 m', days: 30, weekly: false },
  { id: '6m', label: '6 m', days: 182, weekly: true },
  { id: '1y', label: '1 an', days: 365, weekly: true },
]

const NIGHT = { id: 'night', label: 'Nuit' } // sommeil seulement : une nuit à la fois, vue par défaut

const TITLES = { sleep: 'Sommeil', weight: 'Poids', steps: 'Pas', heart: 'Fréquence cardiaque' }
const FIELDS = { sleep: 'sleep_minutes', weight: 'weight_kg', steps: 'steps', heart: 'resting_hr' }

const SHORT_DAY = ['D', 'L', 'M', 'M', 'J', 'V', 'S']

export default function HealthRecap({ kind, user, today, onClose, renderForm, heartDay }) {
  const [logs, setLogs] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [rangeId, setRangeId] = useState(kind === 'sleep' ? NIGHT.id : '7d')
  const [flash, setFlash] = useState('')
  const ranges = kind === 'sleep' ? [NIGHT, ...RANGES] : RANGES
  const range = RANGES.find(r => r.id === rangeId) ?? RANGES[0]

  const fetchLogs = useCallback(async () => {
    if (!user) return
    const { data } = await supabase
      .from('health_logs')
      .select('*')
      .eq('user_id', user.id)
      .gte('log_date', toDateStr(addDays(today, -365)))
      .order('log_date', { ascending: true })
    setLogs(data ?? [])
    setLoaded(true)
  }, [user, today])

  useEffect(() => { fetchLogs() }, [fetchLogs])

  useBackClose(true, onClose)
  // Bloque le scroll de la page en dessous + Échap pour fermer
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = prev; window.removeEventListener('keydown', onKey) }
  }, [onClose])

  useEffect(() => {
    if (!flash) return
    const t = setTimeout(() => setFlash(''), 2200)
    return () => clearTimeout(t)
  }, [flash])

  const onSaved = () => { setFlash('Enregistré'); fetchLogs() }

  const field = FIELDS[kind]
  const buckets = useMemo(() => buildBuckets(logs, today, range, field), [logs, today, range, field])

  return (
    <div className="fixed inset-0 z-50 bg-base flex flex-col" role="dialog" aria-modal="true" aria-label={`Récap : ${TITLES[kind]}`}>
      <header className="absolute top-0 inset-x-0 z-10 h-[76px] flex items-center px-4 glass-header">
        <button
          onClick={onClose}
          className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark"
          aria-label="Retour"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark whitespace-nowrap overflow-hidden">
          <RevealText text={TITLES[kind]} />
        </h1>
      </header>

      <div className="flex-1 overflow-y-auto" data-animate-root>
        <div className="max-w-xl mx-auto px-4 pt-[92px] pb-10 flex flex-col gap-4">
          <div className="relative flex p-1 rounded-full bg-surface border border-line" role="tablist" aria-label="Période">
            <Pill className="inset-y-1 rounded-full bg-primary" />
            {ranges.map(r => (
              <button
                key={r.id}
                role="tab"
                aria-selected={r.id === rangeId}
                data-on={r.id === rangeId}
                onClick={() => setRangeId(r.id)}
                className={`relative flex-1 h-9 rounded-full text-[13px] font-medium transition-colors ${
                  r.id === rangeId ? 'text-on-primary' : 'text-muted'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {!loaded ? (
            <div className="h-[260px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : rangeId === NIGHT.id ? (
            <NightView logs={logs} todayStr={toDateStr(today)} onChanged={onSaved} Stat={Stat} />
          ) : kind === 'sleep' ? (
            <SleepRecap logs={logs} buckets={buckets} range={range} today={today} />
          ) : kind === 'steps' ? (
            <StepsRecap logs={logs} buckets={buckets} range={range} today={today} />
          ) : kind === 'heart' ? (
            <HeartRecap user={user} logs={logs} buckets={buckets} range={range} today={today}
              axisLabels={axisLabels} bucketDate={bucketDate} periodLabel={periodLabel} Stat={Stat} day={heartDay} />
          ) : (
            <WeightRecap logs={logs} buckets={buckets} range={range} today={today} />
          )}

          {loaded && renderForm && (
            <section className="rounded-[24px] bg-surface border border-line p-5">
              {renderForm(logs, onSaved)}
            </section>
          )}
        </div>
      </div>

      {flash && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-[60] px-4 h-10 rounded-full bg-elevated border border-line-strong text-[13px] text-dark flex items-center gap-2 shadow-lg">
          <span className="w-2 h-2 rounded-full bg-aurora" />
          {flash}
        </div>
      )}
    </div>
  )
}

// ── Données ─────────────────────────────────────────────────────────────

// Découpe la période en points : un par jour (7 j, 1 m) ou par semaine (6 m, 1 an).
function buildBuckets(logs, today, range, field) {
  const byDate = Object.fromEntries(logs.map(l => [l.log_date, l]))
  const start = addDays(today, -(range.days - 1))
  const step = range.weekly ? 7 : 1
  const out = []
  for (let d = new Date(start); d <= today; d = addDays(d, step)) {
    const days = []
    for (let i = 0; i < step; i++) {
      const day = addDays(d, i)
      if (day > today) break
      days.push(toDateStr(day))
    }
    const values = days.map(ds => byDate[ds]?.[field]).filter(v => v != null).map(Number)
    out.push({ date: new Date(d), value: avg(values), count: values.length, rows: days.map(ds => byDate[ds]).filter(Boolean) })
  }
  return out
}

function inRange(logs, today, range) {
  const from = toDateStr(addDays(today, -(range.days - 1)))
  return logs.filter(l => l.log_date >= from)
}

function periodLabel(range) {
  return {
    '7d': '7 derniers jours',
    '1m': '30 derniers jours',
    '6m': '6 derniers mois · moyenne par semaine',
    '1y': '12 derniers mois · moyenne par semaine',
  }[range.id]
}

// Libellés de l'axe X, placés sous la barre / le point correspondant.
// pctOf(i) = position horizontale (%) du point i dans la zone du graphique.
function axisLabels(buckets, range, pctOf) {
  if (!buckets.length) return []
  const fmt = (d) => range.id === '7d'
    ? SHORT_DAY[d.getDay()]
    : range.weekly
      ? d.toLocaleDateString('fr-FR', { month: 'short' }).replace('.', '')
      : d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '')
  let idx
  if (range.id === '7d') idx = buckets.map((_, i) => i)
  else if (range.weekly) {
    // Un libellé au début de chaque mois (une semaine sur ~4), au plus 6
    idx = buckets.map((b, i) => i).filter(i => i === 0 || buckets[i].date.getMonth() !== buckets[i - 1].date.getMonth())
    if (range.id === '1y') idx = idx.filter((_, k) => k % 2 === 0)
  } else idx = labelIndices(buckets.length, 5)
  return idx.map(i => ({ pct: pctOf(i), text: fmt(buckets[i].date) }))
}

// Texte de la bulle : date exacte (jour) ou semaine
function bucketDate(b, range) {
  if (!range.weekly) return longDay(toDateStr(b.date))
  const end = addDays(b.date, 6)
  const f = (d) => d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '')
  return `Semaine du ${f(b.date)} au ${f(end)}`
}

// ── Sommeil ─────────────────────────────────────────────────────────────

const MAX_SLEEP = 10 * 60

function minutesOfDay(t) {
  if (!t) return null
  const [h, m] = t.split(':').map(Number)
  // On compte après minuit comme « tard » : 1 h → 25 h, pour une moyenne correcte
  const v = h * 60 + m
  return v < 12 * 60 ? v + 24 * 60 : v
}

function fmtClock(min) {
  if (min == null) return '–'
  const v = Math.round(min) % (24 * 60)
  return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`
}

const SLEEP_VIEWS = [
  { id: 'duration', label: 'Durée' },
  { id: 'phases', label: 'Phases' },
  { id: 'times', label: 'Horaires' },
]

// Heures de coucher et de réveil d'une nuit, en minutes sur une échelle continue (1 h du matin = 25 h)
function nightSpan(l) {
  const bed = minutesOfDay(l.bed_time)
  let wake = minutesOfDay(l.wake_time)
  if (bed == null || wake == null) return null
  if (wake <= bed) wake += 24 * 60
  return { bed, wake }
}

function SleepRecap({ logs, buckets, range, today }) {
  const [view, setView] = useState('duration')
  const rows = inRange(logs, today, range).filter(l => l.sleep_minutes != null)
  const mins = rows.map(l => l.sleep_minutes)
  const mean = avg(mins)
  const shortest = rows.reduce((a, l) => (!a || l.sleep_minutes < a.sleep_minutes ? l : a), null)
  const longest = rows.reduce((a, l) => (!a || l.sleep_minutes > a.sleep_minutes ? l : a), null)
  const spans = rows.map(nightSpan).filter(Boolean)
  const good = mins.filter(m => m >= 8 * 60).length
  const short = mins.filter(m => m < 6 * 60).length
  const [sel, setSel] = useState(null)
  useEffect(() => setSel(null), [range.id, view])
  const n = buckets.length
  const pctOf = (i) => ((i + 0.5) / n) * 100
  const labels = axisLabels(buckets, range, pctOf)

  const points = buckets.map(b => {
    const nights = b.rows.filter(l => l.sleep_minutes != null)
    const s = nights.map(nightSpan).filter(Boolean)
    return {
      ...b,
      phases: meanPhases(nights),
      span: s.length ? { bed: avg(s.map(x => x.bed)), wake: avg(s.map(x => x.wake)) } : null,
    }
  })
  const phases = view === 'phases' ? meanPhases(rows) : null

  // Échelle : durées de 0 à 10 h (plus si besoin) ; horaires du coucher le plus tôt au réveil le plus tard, à l'heure ronde
  const shown = points.map(p => p.span).filter(Boolean)
  const top = shown.length ? Math.floor(Math.min(...shown.map(s => s.bed)) / 60) * 60 : 22 * 60
  const bottom = shown.length ? Math.ceil(Math.max(...shown.map(s => s.wake)) / 60) * 60 : 32 * 60
  const maxH = Math.max(MAX_SLEEP, ...points.map(p => (p.phases ? sumPhases(p.phases) : 0)))
  const lines = view === 'times'
    ? Array.from({ length: Math.floor((bottom - top) / 180) + 1 }, (_, k) => top + k * 180).map(m => ({ pct: ((bottom - m) / (bottom - top)) * 100, text: `${(m / 60) % 24} h` }))
    : [8, 6].map(h => ({ pct: ((h * 60) / (view === 'phases' ? maxH : MAX_SLEEP)) * 100, text: `${h} h` }))

  const selB = sel != null ? points[sel] : null
  const nightsText = range.weekly && selB ? ` · ${selB.count} nuit${selB.count > 1 ? 's' : ''}` : ''
  const moy = range.weekly ? 'Moy. ' : ''
  const tip = selB && {
    pct: pctOf(sel),
    label: bucketDate(selB, range),
    value: selB.value == null ? 'Pas de donnée' : `${moy}${durText(Math.round(selB.value))}${nightsText}`,
    extra: view === 'phases'
      ? selB.phases && PHASES.filter(p => p.key !== 'awake').map(p => `${p.label} ${shortDuration(selB.phases[p.key])}`).join(' · ')
      : sleepTimes(selB.rows, range.weekly),
  }
  const padX = n > 40 ? 'px-[1px]' : n > 10 ? 'px-[1.5px]' : 'px-1'
  const dim = (i) => (sel != null && sel !== i ? 'opacity-35' : '')
  const empty = <span className="block w-full h-[3px] rounded-[3px] bg-soft" />

  const bar = (p, i) => {
    if (view === 'phases') {
      return p.phases ? (
        <span data-vbar className={`w-full flex flex-col gap-[1px] rounded-[3px] overflow-hidden transition-opacity ${dim(i)}`} style={{ height: `${(sumPhases(p.phases) / maxH) * 100}%` }}>
          {PHASES.map(ph => p.phases[ph.key] > 0 && <span key={ph.key} style={{ flex: `${p.phases[ph.key]} 0 0`, background: ph.color }} />)}
        </span>
      ) : empty
    }
    if (view === 'times') {
      return p.span ? (
        <span data-vbar className={`absolute inset-x-0 mx-auto rounded-[3px] transition-opacity ${sleepTone(p.value).bar} ${dim(i)}`}
          style={{ top: `${((p.span.bed - top) / (bottom - top)) * 100}%`, height: `${((p.span.wake - p.span.bed) / (bottom - top)) * 100}%`, width: n > 40 ? 'calc(100% - 2px)' : n > 10 ? 'calc(100% - 3px)' : 'calc(100% - 8px)' }} />
      ) : null
    }
    return (
      <span
        data-vbar
        className={`block w-full rounded-[3px] transition-opacity ${p.value == null ? 'bg-soft' : sleepTone(p.value).bar} ${dim(i)} ${sel === i ? 'ring-2 ring-dark/80' : ''}`}
        style={{ height: p.value == null ? 3 : `${Math.min(100, Math.max(4, (p.value / MAX_SLEEP) * 100))}%` }}
      />
    )
  }

  return (
    <>
      <section className="rounded-[24px] bg-surface border border-line p-5">
        <div className="relative flex p-1 rounded-full bg-soft mb-5" role="tablist" aria-label="Façon de voir">
          <Pill className="inset-y-1 rounded-full bg-elevated border border-line-strong" />
          {SLEEP_VIEWS.map(v => (
            <button key={v.id} role="tab" aria-selected={v.id === view} data-on={v.id === view} onClick={() => setView(v.id)} style={{ minWidth: 0, minHeight: 0 }}
              className={`relative flex-1 h-8 rounded-full text-[12px] font-medium transition-colors ${v.id === view ? 'text-dark' : 'text-muted'}`}>
              {v.label}
            </button>
          ))}
        </div>

        <p className="text-[12px] text-muted">Moyenne · {periodLabel(range)}</p>
        {mean != null
          ? <SleepDuration minutes={mean} className="text-[40px] mt-1" unit="text-[20px]" />
          : <p className="text-[40px] leading-none font-semibold tracking-tight text-accent mt-1">–</p>}

        <TipRow tip={tip} className="mt-3 mr-7" tall />
        <div className="relative h-[150px]">
          {lines.map(l => (
            <div key={l.text} className="absolute left-0 right-0 border-t border-dashed border-line-strong/70" style={{ bottom: `${l.pct}%` }}>
              <span className="absolute -top-[9px] right-0 text-[10px] text-accent bg-surface pl-1">{l.text}</span>
            </div>
          ))}
          <div key={`${range.id}-${view}`} className="absolute inset-0 right-7 flex items-end">
            {points.map((p, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSel(sel === i ? null : i)}
                className={`relative flex-1 h-full flex items-end ${padX}`}
                style={{ minWidth: 0, minHeight: 0 }}
                aria-label={`${bucketDate(p, range)} : ${p.value != null ? durText(Math.round(p.value)) : 'pas de donnée'}`}
              >
                {bar(p, i)}
              </button>
            ))}
          </div>
        </div>
        <AxisRow key={`axe-${range.id}-${view}`} labels={labels} className="mr-7" />

        {view === 'phases' ? (
          phases ? (
            <div className="grid grid-cols-2 gap-x-6 gap-y-3 mt-5">
              {phaseShares(phases).map(p => (
                <div key={p.key} className="flex items-center gap-2 text-[12px]">
                  <span className="w-2.5 h-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} />
                  <span className="flex-1 text-muted">{p.label}</span>
                  <span className="font-semibold text-dark tabular-nums">{shortDuration(p.minutes)}</span>
                </div>
              ))}
            </div>
          ) : <p className="text-[12px] text-muted mt-4">Pas de phases sur cette période : elles viennent de la Fitbit.</p>
        ) : (
          <div data-late className="flex flex-wrap gap-x-4 gap-y-1 mt-4 text-[11px] text-muted">
            <Legend className="bg-aurora" label="8 h et +" />
            <Legend className="bg-primary" label="6 – 8 h" />
            <Legend className="bg-danger" label="moins de 6 h" />
          </div>
        )}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Coucher moyen" value={fmtClock(avg(spans.map(s => s.bed)))} />
        <Stat label="Réveil moyen" value={fmtClock(avg(spans.map(s => s.wake)))} />
        <Stat label="Nuit la plus courte" value={shortest ? durText(shortest.sleep_minutes) : '–'} sub={shortest && dayText(shortest.log_date)} />
        <Stat label="Nuit la plus longue" value={longest ? durText(longest.sleep_minutes) : '–'} sub={longest && dayText(longest.log_date)} />
        <Stat label="Nuits de 8 h et +" value={rows.length ? `${good}` : '–'} sub={rows.length ? `sur ${rows.length} renseignées` : null} />
        <Stat label="Nuits sous 6 h" value={rows.length ? `${short}` : '–'} sub={rows.length ? `sur ${rows.length} renseignées` : null} critical={short > 0} />
      </div>
    </>
  )
}

// Minutes moyennes par phase, sur les nuits où la Fitbit les a mesurées
function meanPhases(rows) {
  const d = rows.map(l => l.sleep_detail).filter(hasPhases)
  return d.length ? Object.fromEntries(PHASES.map(p => [p.key, avg(d.map(x => x[p.key] ?? 0))])) : null
}
const sumPhases = (d) => PHASES.reduce((a, p) => a + d[p.key], 0)

// Détail d'un point : heures de coucher / réveil (moyennes si semaine)
function sleepTimes(rows, weekly) {
  const r = rows.filter(l => l.sleep_minutes != null)
  const bed = avg(r.map(l => minutesOfDay(l.bed_time)).filter(v => v != null))
  const wake = avg(r.map(l => l.wake_time && minutesOfDay(l.wake_time) - 24 * 60).filter(v => v != null))
  if (bed == null && wake == null) return null
  return `${weekly ? 'Moy. ' : ''}Couché ${fmtClock(bed)} · Réveil ${fmtClock(wake)}`
}

// Détail d'un point : masse grasse / musculaire (moyennes si semaine)
function bodyComp(rows) {
  const m = avg(rows.map(l => l.muscle_kg).filter(v => v != null).map(Number))
  const f = avg(rows.map(l => l.fat_kg).filter(v => v != null).map(Number))
  if (m == null && f == null) return null
  return [m != null && `Muscle ${fmtKg(m)} kg`, f != null && `Graisse ${fmtKg(f)} kg`].filter(Boolean).join(' · ')
}

function durText(min) {
  const d = fmtDuration(min)
  return `${d.h} h ${d.m}`
}

function dayText(ds) {
  return new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }).replace(/\./g, '')
}

// ── Pas ─────────────────────────────────────────────────────────────────

function StepsRecap({ logs, buckets, range, today }) {
  const rows = inRange(logs, today, range).filter(l => l.steps != null)
  const mean = avg(rows.map(l => l.steps))
  const total = rows.reduce((a, l) => a + l.steps, 0)
  const best = rows.reduce((a, l) => (!a || l.steps > a.steps ? l : a), null)
  const [sel, setSel] = useState(null)
  useEffect(() => setSel(null), [range.id])
  const n = buckets.length
  const top = Math.max(...buckets.map(b => b.value ?? 0))
  // Échelle : repères ronds, deux lignes au plus
  const unit = [1000, 2500, 5000, 10000, 20000].find(u => top <= u * 2.4) ?? 50000
  const max = Math.max(top, unit * 1.1)
  const lines = [unit, unit * 2].filter(v => v <= max)
  const pctOf = (i) => ((i + 0.5) / n) * 100
  const selB = sel != null ? buckets[sel] : null
  const tip = selB && {
    pct: pctOf(sel),
    label: bucketDate(selB, range),
    value: selB.value == null ? 'Pas de donnée' : `${range.weekly ? 'Moy. ' : ''}${fmtSteps(selB.value)} pas`,
  }
  const padX = n > 40 ? 'px-[1px]' : n > 10 ? 'px-[1.5px]' : 'px-1'

  return (
    <>
      <section className="rounded-[24px] bg-surface border border-line p-5">
        <p className="text-[12px] text-muted">Moyenne par jour · {periodLabel(range).replace(' · moyenne par semaine', '')}</p>
        {mean != null ? (
          <p className="text-[40px] leading-none font-semibold tracking-tight text-dark mt-1">
            <AnimatedNumber value={Math.round(mean)} format={fmtSteps} /><span className="text-[18px] text-muted font-medium ml-1.5">pas</span>
          </p>
        ) : (
          <p className="text-[40px] leading-none font-semibold tracking-tight text-accent mt-1">–</p>
        )}

        <TipRow tip={tip} className="mt-3 mr-10" />
        <div className="relative h-[150px]">
          {lines.map(v => (
            <div key={v} className="absolute left-0 right-0 border-t border-dashed border-line-strong/70" style={{ bottom: `${(v / max) * 100}%` }}>
              <span className="absolute -top-[9px] right-0 text-[10px] text-accent bg-surface pl-1">{fmtSteps(v)}</span>
            </div>
          ))}
          <div key={range.id} className="absolute inset-0 right-10 flex items-end">
            {buckets.map((b, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSel(sel === i ? null : i)}
                className={`flex-1 h-full flex items-end ${padX}`}
                style={{ minWidth: 0, minHeight: 0 }}
                aria-label={`${bucketDate(b, range)} : ${b.value != null ? `${fmtSteps(b.value)} pas` : 'pas de donnée'}`}
              >
                <span
                  data-vbar
                  className={`block w-full rounded-[3px] transition-opacity ${b.value == null ? 'bg-soft' : b.value === top ? 'bg-aurora-v' : 'bg-primary'} ${sel != null && sel !== i ? 'opacity-35' : ''} ${sel === i ? 'ring-2 ring-dark/80' : ''}`}
                  style={{ height: b.value == null ? 3 : `${Math.max(2, (b.value / max) * 100)}%` }}
                />
              </button>
            ))}
          </div>
        </div>
        <AxisRow key={`axe-${range.id}`} labels={axisLabels(buckets, range, pctOf)} className="mr-10" />
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Meilleur jour" value={best ? fmtSteps(best.steps) : '–'} sub={best && dayText(best.log_date)} />
        <Stat label="Total" value={rows.length ? fmtSteps(total) : '–'} sub={rows.length ? `sur ${rows.length} jour${rows.length > 1 ? 's' : ''}` : null} />
      </div>
    </>
  )
}

// ── Poids ───────────────────────────────────────────────────────────────

const SERIES = [
  { key: 'weight_kg', label: 'Poids', short: 'Poids', color: teinte('#B7A9F7') },
  { key: 'muscle_kg', label: 'Masse musculaire', short: 'Muscle', color: teinte('#7FD4F0') },
  { key: 'fat_kg', label: 'Masse grasse', short: 'Graisse', color: teinte('#FF8A4C') },
]

function WeightRecap({ logs, buckets, range, today }) {
  const { dark } = useTheme()
  const rows = inRange(logs, today, range).filter(l => l.weight_kg != null)
  const weights = rows.map(l => Number(l.weight_kg))
  const mean = avg(weights)
  const first = rows[0]
  const last = rows[rows.length - 1]
  const delta = first && last && first !== last ? Number(last.weight_kg) - Number(first.weight_kg) : null
  const min = weights.length ? Math.min(...weights) : null
  const max = weights.length ? Math.max(...weights) : null

  const comp = (key) => {
    const r = rows.filter(l => l[key] != null)
    if (!r.length) return null
    const a = Number(r[0][key]); const b = Number(r[r.length - 1][key])
    return { value: b, delta: r.length > 1 ? b - a : null }
  }
  const muscle = comp('muscle_kg')
  const fat = comp('fat_kg')

  // Trois courbes sur le même graphique (poids, muscle, graisse), masquables une à une, sur une échelle commune.
  const avail = Object.fromEntries(SERIES.map(sr => [sr.key, logs.some(l => l[sr.key] != null)]))
  const [shown, setShown] = useState(() => { try { return JSON.parse(localStorage.getItem('weight_series')) ?? ['weight_kg'] } catch { return ['weight_kg'] } })
  useEffect(() => { try { localStorage.setItem('weight_series', JSON.stringify(shown)) } catch { /* quota */ } }, [shown])
  const visible = SERIES.filter(sr => shown.includes(sr.key) && avail[sr.key])
  const toggle = (k) => setShown(cur => cur.includes(k) ? (cur.filter(x => avail[x]).length > 1 ? cur.filter(x => x !== k) : cur) : [...cur, k])
  const single = visible.length === 1 && visible[0].key === 'weight_kg'

  const W = 320; const H = 150; const PAD = 10
  const x = (i) => buckets.length > 1 ? PAD + (i / (buckets.length - 1)) * (W - 2 * PAD) : W / 2
  // Une seule échelle pour toutes les courbes (demande utilisateur : une valeur plus haute est plus haut)
  const series = visible.map(sr => ({ ...sr, pts: buckets.map((bk, i) => ({ i, v: avg(bk.rows.map(r => r[sr.key]).filter(v => v != null).map(Number)) })).filter(q => q.v != null) }))
  const allV = series.flatMap(sr => sr.pts.map(q => q.v))
  const lo0 = allV.length ? Math.min(...allV) : 0
  const hi0 = allV.length ? Math.max(...allV) : 1
  const span = Math.max(hi0 - lo0, 1)
  const lo = (lo0 + hi0) / 2 - span / 2
  const yOf = (v) => PAD + (1 - (v - (lo - span * 0.15)) / (span * 1.3)) * (H - 2 * PAD)
  const vAt = (py) => (lo - span * 0.15) + (1 - (py - PAD) / (H - 2 * PAD)) * span * 1.3
  const lines = series.map(sr => ({ ...sr, y: yOf, path: sr.pts.map((q, k) => `${k ? 'L' : 'M'}${x(q.i).toFixed(1)},${yOf(q.v).toFixed(1)}`).join(' ') }))
  const idxs = [...new Set(lines.flatMap(l => l.pts.map(q => q.i)))].sort((m, n) => m - n)
  const [sel, setSel] = useState(null) // index dans idxs
  useEffect(() => setSel(null), [range.id, visible.length])
  const main = lines[0]
  const area = single && main.pts.length > 1 ? `${main.path} L${x(main.pts[main.pts.length - 1].i).toFixed(1)},${H} L${x(main.pts[0].i).toFixed(1)},${H} Z` : null
  const stops = dark
    ? AURORE
    : ['rgb(var(--color-primary))', 'rgb(var(--color-primary))']
  const pctOf = (i) => (x(i) / W) * 100
  const labels = axisLabels(buckets, range, pctOf)
  const selI = sel != null ? idxs[sel] : null
  const tip = selI != null && {
    pct: pctOf(selI),
    label: bucketDate(buckets[selI], range) + (range.weekly ? ' · moyenne' : ''),
    value: lines.map(l => { const q = l.pts.find(q => q.i === selI); return q ? `${lines.length > 1 ? l.short + ' ' : ''}${fmtKg(q.v)} kg` : null }).filter(Boolean).join(' · '),
    extra: lines.length === 1 && single ? bodyComp(buckets[selI].rows) : null,
  }
  const pts = idxs

  return (
    <>
      <section className="rounded-[24px] bg-surface border border-line p-5">
        <p className="text-[12px] text-muted">Moyenne · {periodLabel(range)}</p>
        <div className="flex items-baseline gap-3 mt-1">
          <p className="text-[40px] leading-none font-semibold tracking-tight text-dark">
            <AnimatedNumber value={mean ?? '–'} format={fmtKg} /><span className="text-[18px] text-muted font-medium ml-1">kg</span>
          </p>
          {delta != null && <DeltaChip delta={delta} />}
        </div>

        <div className="mt-3">
          {SERIES.some(sr => sr.key !== 'weight_kg' && avail[sr.key]) && (
            <div className="flex flex-wrap gap-1.5 mb-1">
              {SERIES.filter(sr => avail[sr.key]).map(sr => {
                const on = shown.includes(sr.key)
                return (
                  <button key={sr.key} type="button" onClick={() => toggle(sr.key)} aria-pressed={on}
                    style={{ minWidth: 0, minHeight: 0, ...(on ? { borderColor: sr.color + '88', background: sr.color + '1A' } : null) }}
                    className={`h-8 px-3 rounded-full border text-[12px] font-semibold flex items-center gap-1.5 transition-colors ${on ? 'text-dark' : 'border-line text-muted'}`}>
                    <span className="w-2 h-2 rounded-full" style={{ background: on ? sr.color : 'rgb(var(--color-muted) / 0.5)' }} />
                    {sr.short}
                  </button>
                )
              })}
            </div>
          )}
          {pts.length > 0 && <TipRow tip={tip} tall={single}  />}
          {pts.length ? (
            <div key={range.id} className="relative h-[150px]">
            <svg data-line viewBox={`0 0 ${W} ${H}`} className="w-full h-[150px] overflow-visible" preserveAspectRatio="none">
              <defs>
                <linearGradient id="wr-line" x1="0" x2="1" y1="0" y2="0">
                  {stops.map((c, i) => <stop key={i} offset={i / (stops.length - 1)} style={{ stopColor: c }} />)}
                </linearGradient>
                <linearGradient id="wr-area" x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0" style={{ stopColor: stops[1], stopOpacity: 0.22 }} />
                  <stop offset="1" style={{ stopColor: stops[1], stopOpacity: 0 }} />
                </linearGradient>
              </defs>
              {[0.25, 0.5, 0.75].map(f => (
                <line key={f} x1="0" x2={W} y1={H * f} y2={H * f} stroke="var(--c-line)" strokeDasharray="3 4" vectorEffect="non-scaling-stroke" />
              ))}
              {area && <path d={area} fill="url(#wr-area)" />}
              {lines.map(l => (
                <path key={l.key} d={l.path} fill="none" stroke={single ? 'url(#wr-line)' : l.color} strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
              ))}
            </svg>
            {lines.length > 1 && [0.25, 0.5, 0.75].map(f => (
              <span key={f} className="absolute left-0 -translate-y-full text-[9px] text-accent pointer-events-none tabular-nums" style={{ top: `${f * 100}%` }}>{Math.round(vAt(H * f))} kg</span>
            ))}
            {lines.map(l => l.pts.length <= 31 && l.pts.map(q => (
              <span key={l.key + q.i} data-late className="absolute w-[5px] h-[5px] -ml-[2.5px] -mt-[2.5px] rounded-full pointer-events-none" style={{ left: `${pctOf(q.i)}%`, top: `${(l.y(q.v) / H) * 100}%`, background: single ? 'rgb(var(--color-dark))' : l.color }} />
            )))}
            {sel == null && lines.map(l => { const q = l.pts[l.pts.length - 1]; return q && <Marker key={l.key} pctX={pctOf(q.i)} pctY={(l.y(q.v) / H) * 100} hideLine late /> })}
            {selI != null && <Marker pctX={pctOf(selI)} pctY={null} />}
            {selI != null && lines.map(l => { const q = l.pts.find(q => q.i === selI); return q && <Marker key={l.key} pctX={pctOf(selI)} pctY={(l.y(q.v) / H) * 100} hideLine /> })}
            <HitZones
              points={idxs.map(i => ({ pct: pctOf(i) }))}
              selected={sel}
              onSelect={setSel}
              label={(k) => bucketDate(buckets[idxs[k]], range)}
            />
            </div>
          ) : (
            <div className="h-[150px] rounded-[16px] bg-soft/50 flex items-center justify-center text-[13px] text-muted">
              Aucune pesée sur cette période
            </div>
          )}
          <AxisRow key={`axe-${range.id}`} labels={labels} />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Plus bas" value={min != null ? `${fmtKg(min)} kg` : '–'} />
        <Stat label="Plus haut" value={max != null ? `${fmtKg(max)} kg` : '–'} />
        {avail.muscle_kg && <Stat label="Masse musculaire" value={muscle ? `${fmtKg(muscle.value)} kg` : '–'} chip={muscle?.delta != null ? <DeltaChip delta={muscle.delta} good="up" /> : null} />}
        {avail.fat_kg && <Stat label="Masse grasse" value={fat ? `${fmtKg(fat.value)} kg` : '–'} chip={fat?.delta != null ? <DeltaChip delta={fat.delta} good="down" /> : null} />}
        <Stat label="Pesées" value={`${rows.length}`} sub={last ? `dernière ${dayText(last.log_date)}` : null} />
        <Stat label="Écart sur la période" value={delta != null ? `${delta > 0 ? '+' : delta < 0 ? '−' : ''}${fmtKg(Math.abs(delta))} kg` : '–'} />
      </div>
    </>
  )
}

function DeltaChip({ delta, good }) {
  const sign = delta > 0 ? '+' : delta < 0 ? '−' : '±'
  const tone = !good || Math.abs(delta) < 0.05
    ? 'text-muted'
    : (good === 'up') === (delta > 0) ? 'text-aurora' : 'text-danger'
  return (
    <span className={`inline-flex items-center h-6 px-2 rounded-full border border-line text-[11px] font-medium ${tone}`}>
      {sign}{fmtKg(Math.abs(delta))} kg
    </span>
  )
}

// ── Communs ─────────────────────────────────────────────────────────────

function Stat({ label, value, sub, chip, critical }) {
  return (
    <div className="rounded-[20px] bg-surface border border-line p-4 min-w-0">
      <p className="text-[11px] text-muted truncate">{label}</p>
      <p className={`text-[20px] font-semibold tracking-tight mt-0.5 truncate ${critical ? 'text-danger' : 'text-dark'}`}>{value}</p>
      {chip && <div className="mt-1">{chip}</div>}
      {sub && <p className="text-[11px] text-accent mt-0.5 truncate">{sub}</p>}
    </div>
  )
}

function Legend({ className, label }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className={`w-2.5 h-2.5 rounded-[3px] ${className}`} />
      {label}
    </span>
  )
}
