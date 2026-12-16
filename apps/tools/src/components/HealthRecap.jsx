import { useCallback, useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { toDateStr } from '../lib/date'
import { useTheme } from '../contexts/ThemeContext'
import { addDays, fmtDuration, fmtTime, fmtKg, sleepTone, avg } from '../lib/health'
import { TipRow, AxisRow, HitZones, Marker, labelIndices, longDay } from './ChartKit'

// Écran récap plein écran pour le sommeil ou le poids :
// sélecteur de période, graphique, chiffres clés, puis formulaire du jour (renderForm).

const RANGES = [
  { id: '7d', label: '7 j', days: 7, weekly: false },
  { id: '1m', label: '1 m', days: 30, weekly: false },
  { id: '6m', label: '6 m', days: 182, weekly: true },
  { id: '1y', label: '1 an', days: 365, weekly: true },
]

const SHORT_DAY = ['D', 'L', 'M', 'M', 'J', 'V', 'S']

export default function HealthRecap({ kind, user, today, onClose, renderForm }) {
  const [logs, setLogs] = useState([])
  const [loaded, setLoaded] = useState(false)
  const [rangeId, setRangeId] = useState('7d')
  const [flash, setFlash] = useState('')
  const range = RANGES.find(r => r.id === rangeId)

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

  const field = kind === 'sleep' ? 'sleep_minutes' : 'weight_kg'
  const buckets = useMemo(() => buildBuckets(logs, today, range, field), [logs, today, range, field])

  return (
    <div className="fixed inset-0 z-50 bg-base flex flex-col" role="dialog" aria-modal="true" aria-label={kind === 'sleep' ? 'Récap du sommeil' : 'Récap du poids'}>
      <header className="absolute top-0 inset-x-0 z-10 h-[76px] flex items-center px-4 glass-header">
        <button
          onClick={onClose}
          className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark"
          aria-label="Retour"
        >
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark">
          {kind === 'sleep' ? 'Sommeil' : 'Poids'}
        </h1>
      </header>

      <div className="flex-1 overflow-y-auto">
        <div className="max-w-xl mx-auto px-4 pt-[92px] pb-10 flex flex-col gap-4">
          <div className="flex p-1 rounded-full bg-surface border border-line" role="tablist" aria-label="Période">
            {RANGES.map(r => (
              <button
                key={r.id}
                role="tab"
                aria-selected={r.id === rangeId}
                onClick={() => setRangeId(r.id)}
                className={`flex-1 h-9 rounded-full text-[13px] font-medium transition-colors ${
                  r.id === rangeId ? 'bg-primary text-on-primary' : 'text-muted'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>

          {!loaded ? (
            <div className="h-[260px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : kind === 'sleep' ? (
            <SleepRecap logs={logs} buckets={buckets} range={range} today={today} />
          ) : (
            <WeightRecap logs={logs} buckets={buckets} range={range} today={today} />
          )}

          {loaded && (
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

function SleepRecap({ logs, buckets, range, today }) {
  const rows = inRange(logs, today, range).filter(l => l.sleep_minutes != null)
  const mins = rows.map(l => l.sleep_minutes)
  const mean = avg(mins)
  const shortest = rows.reduce((a, l) => (!a || l.sleep_minutes < a.sleep_minutes ? l : a), null)
  const longest = rows.reduce((a, l) => (!a || l.sleep_minutes > a.sleep_minutes ? l : a), null)
  const bedMean = avg(rows.map(l => minutesOfDay(l.bed_time)).filter(v => v != null))
  const wakeMean = avg(rows.map(l => l.wake_time && minutesOfDay(l.wake_time) - 24 * 60).filter(v => v != null))
  const good = mins.filter(m => m >= 8 * 60).length
  const short = mins.filter(m => m < 6 * 60).length
  const d = fmtDuration(mean != null ? Math.round(mean) : null)
  const [sel, setSel] = useState(null)
  useEffect(() => setSel(null), [range.id])
  const n = buckets.length
  const pctOf = (i) => ((i + 0.5) / n) * 100
  const labels = axisLabels(buckets, range, pctOf)
  const selB = sel != null ? buckets[sel] : null
  const tip = selB && {
    pct: pctOf(sel),
    label: bucketDate(selB, range),
    value: selB.value == null
      ? 'Pas de donnée'
      : `${range.weekly ? 'Moy. ' : ''}${durText(Math.round(selB.value))}${range.weekly ? ` · ${selB.count} nuit${selB.count > 1 ? 's' : ''}` : ''}`,
    extra: sleepTimes(selB.rows, range.weekly),
  }
  const padX = n > 40 ? 'px-[1px]' : n > 10 ? 'px-[1.5px]' : 'px-1'

  return (
    <>
      <section className="rounded-[24px] bg-surface border border-line p-5">
        <p className="text-[12px] text-muted">Moyenne · {periodLabel(range)}</p>
        {d ? (
          <p className={`text-[40px] leading-none font-semibold tracking-tight mt-1 ${sleepTone(mean).text}`}>
            {d.h}<span className="text-[20px] text-muted font-medium mx-0.5">h</span>{d.m}
          </p>
        ) : (
          <p className="text-[40px] leading-none font-semibold tracking-tight text-accent mt-1">–</p>
        )}

        <TipRow tip={tip} className="mt-3 mr-7" tall />
        <div className="relative h-[150px]">
          {[8, 6].map(h => (
            <div key={h} className="absolute left-0 right-0 border-t border-dashed border-line-strong/70" style={{ bottom: `${(h * 60 / MAX_SLEEP) * 100}%` }}>
              <span className="absolute -top-[9px] right-0 text-[10px] text-accent bg-surface pl-1">{h} h</span>
            </div>
          ))}
          <div className="absolute inset-0 right-7 flex items-end">
            {buckets.map((b, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setSel(sel === i ? null : i)}
                className={`flex-1 h-full flex items-end ${padX}`}
                style={{ minWidth: 0, minHeight: 0 }}
                aria-label={`${bucketDate(b, range)} : ${b.value != null ? durText(Math.round(b.value)) : 'pas de donnée'}`}
              >
                <span
                  className={`block w-full rounded-[3px] transition-opacity ${b.value == null ? 'bg-soft' : sleepTone(b.value).bar} ${sel != null && sel !== i ? 'opacity-35' : ''} ${sel === i ? 'ring-2 ring-dark/80' : ''}`}
                  style={{ height: b.value == null ? 3 : `${Math.min(100, Math.max(4, (b.value / MAX_SLEEP) * 100))}%` }}
                />
              </button>
            ))}
          </div>
        </div>
        <AxisRow labels={labels} className="mr-7" />

        <div className="flex flex-wrap gap-x-4 gap-y-1 mt-4 text-[11px] text-muted">
          <Legend className="bg-aurora" label="8 h et +" />
          <Legend className="bg-primary" label="6 – 8 h" />
          <Legend className="bg-[#FF5A5F]" label="moins de 6 h" />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Coucher moyen" value={fmtClock(bedMean)} />
        <Stat label="Réveil moyen" value={fmtClock(wakeMean)} />
        <Stat label="Nuit la plus courte" value={shortest ? durText(shortest.sleep_minutes) : '–'} sub={shortest && dayText(shortest.log_date)} />
        <Stat label="Nuit la plus longue" value={longest ? durText(longest.sleep_minutes) : '–'} sub={longest && dayText(longest.log_date)} />
        <Stat label="Nuits de 8 h et +" value={rows.length ? `${good}` : '–'} sub={rows.length ? `sur ${rows.length} renseignées` : null} />
        <Stat label="Nuits sous 6 h" value={rows.length ? `${short}` : '–'} sub={rows.length ? `sur ${rows.length} renseignées` : null} critical={short > 0} />
      </div>
    </>
  )
}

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

// ── Poids ───────────────────────────────────────────────────────────────

function WeightRecap({ logs, buckets, range, today }) {
  const { theme } = useTheme()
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

  const pts = buckets.map((b, i) => ({ i, v: b.value })).filter(p => p.v != null)
  const [sel, setSel] = useState(null) // index dans pts
  useEffect(() => setSel(null), [range.id])
  const W = 320; const H = 150; const PAD = 10
  const lo = pts.length ? Math.min(...pts.map(p => p.v)) : 0
  const hi = pts.length ? Math.max(...pts.map(p => p.v)) : 1
  const span = Math.max(hi - lo, 1)
  const x = (i) => buckets.length > 1 ? PAD + (i / (buckets.length - 1)) * (W - 2 * PAD) : W / 2
  const y = (v) => PAD + (1 - (v - (lo - span * 0.15)) / (span * 1.3)) * (H - 2 * PAD)
  const path = pts.map((p, k) => `${k ? 'L' : 'M'}${x(p.i).toFixed(1)},${y(p.v).toFixed(1)}`).join(' ')
  const area = pts.length > 1 ? `${path} L${x(pts[pts.length - 1].i).toFixed(1)},${H} L${x(pts[0].i).toFixed(1)},${H} Z` : null
  const stops = theme === 'kaizen'
    ? ['#7FD4F0', '#B7A9F7', '#F3A6C8', '#FF8A4C']
    : ['rgb(var(--color-primary))', 'rgb(var(--color-primary))']
  const lastPt = pts[pts.length - 1]
  const pctOf = (i) => (x(i) / W) * 100
  const labels = axisLabels(buckets, range, pctOf)
  const selP = sel != null ? pts[sel] : null
  const tip = selP && {
    pct: pctOf(selP.i),
    label: bucketDate(buckets[selP.i], range),
    value: `${range.weekly ? 'Moy. ' : ''}${fmtKg(selP.v)} kg${range.weekly ? ` · ${buckets[selP.i].count} pesée${buckets[selP.i].count > 1 ? 's' : ''}` : ''}`,
    extra: bodyComp(buckets[selP.i].rows),
  }

  return (
    <>
      <section className="rounded-[24px] bg-surface border border-line p-5">
        <p className="text-[12px] text-muted">Moyenne · {periodLabel(range)}</p>
        <div className="flex items-baseline gap-3 mt-1">
          <p className="text-[40px] leading-none font-semibold tracking-tight text-dark">
            {mean != null ? fmtKg(mean) : '–'}<span className="text-[18px] text-muted font-medium ml-1">kg</span>
          </p>
          {delta != null && <DeltaChip delta={delta} />}
        </div>

        <div className="mt-3">
          {pts.length > 0 && <TipRow tip={tip} tall />}
          {pts.length ? (
            <div className="relative h-[150px]">
            <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-[150px] overflow-visible" preserveAspectRatio="none">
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
              <path d={path} fill="none" stroke="url(#wr-line)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            </svg>
            {pts.length <= 31 && pts.map(p => (
              <span key={p.i} className="absolute w-[5px] h-[5px] -ml-[2.5px] -mt-[2.5px] rounded-full bg-[rgb(var(--color-dark))] pointer-events-none" style={{ left: `${pctOf(p.i)}%`, top: `${(y(p.v) / H) * 100}%` }} />
            ))}
            {lastPt && sel == null && <Marker pctX={pctOf(lastPt.i)} pctY={(y(lastPt.v) / H) * 100} hideLine />}
            {selP && <Marker pctX={pctOf(selP.i)} pctY={(y(selP.v) / H) * 100} />}
            <HitZones
              points={pts.map(p => ({ pct: pctOf(p.i) }))}
              selected={sel}
              onSelect={setSel}
              label={(k) => `${bucketDate(buckets[pts[k].i], range)} : ${fmtKg(pts[k].v)} kg`}
            />
            </div>
          ) : (
            <div className="h-[150px] rounded-[16px] bg-soft/50 flex items-center justify-center text-[13px] text-muted">
              Aucune pesée sur cette période
            </div>
          )}
          <AxisRow labels={labels} />
        </div>
      </section>

      <div className="grid grid-cols-2 gap-3">
        <Stat label="Plus bas" value={min != null ? `${fmtKg(min)} kg` : '–'} />
        <Stat label="Plus haut" value={max != null ? `${fmtKg(max)} kg` : '–'} />
        <Stat label="Masse musculaire" value={muscle ? `${fmtKg(muscle.value)} kg` : '–'} chip={muscle?.delta != null ? <DeltaChip delta={muscle.delta} good="up" /> : null} />
        <Stat label="Masse grasse" value={fat ? `${fmtKg(fat.value)} kg` : '–'} chip={fat?.delta != null ? <DeltaChip delta={fat.delta} good="down" /> : null} />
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
    : (good === 'up') === (delta > 0) ? 'text-aurora' : 'text-[#FF5A5F]'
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
      <p className={`text-[20px] font-semibold tracking-tight mt-0.5 truncate ${critical ? 'text-[#FF5A5F]' : 'text-dark'}`}>{value}</p>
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
