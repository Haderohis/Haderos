import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTheme } from '../contexts/ThemeContext'

// Historique de progression des exercices de la séance du jour :
// pour chaque exercice, la meilleure charge par séance (ou reps si poids du corps,
// minutes pour le cardio) sur les dernières séances jusqu'au jour affiché.

const fmt = (n) => n.toLocaleString('fr-FR', { maximumFractionDigits: 1 })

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

export default function SportProgress({ user, exercises, selectedDate, refreshKey, renderIcon }) {
  const [rows, setRows] = useState(null)
  const { theme } = useTheme()
  const names = [...new Set(exercises.map(e => e.name))]
  const namesKey = names.join('|')

  useEffect(() => {
    if (!user || !names.length) { setRows(null); return }
    let cancelled = false
    supabase
      .from('sport_exercises')
      .select('name, type, sport_sets(weight_kg, reps, duration_seconds), sport_sessions!inner(session_date, user_id)')
      .eq('sport_sessions.user_id', user.id)
      .lte('sport_sessions.session_date', selectedDate)
      .in('name', names)
      .then(({ data }) => {
        if (cancelled) return
        const out = names.map(name => {
          const exo = exercises.find(e => e.name === name)
          const byDate = new Map()
          for (const r of (data ?? []).filter(r => r.name === name)) {
            const d = r.sport_sessions?.session_date
            if (!d) continue
            const m = metricOf(r.type ?? exo?.type, r.sport_sets)
            if (!m) continue
            const prev = byDate.get(d)
            if (!prev || m.value > prev.value) byDate.set(d, m)
          }
          const points = [...byDate.entries()].sort((a, b) => a[0].localeCompare(b[0])).slice(-8)
            .map(([date, m]) => ({ date, ...m }))
          return { name, type: exo?.type, muscle: exo?.muscle, points }
        })
        setRows(out)
      })
    return () => { cancelled = true }
  }, [user, namesKey, selectedDate, refreshKey])

  if (!names.length) return null

  const stops = theme === 'kaizen'
    ? ['#7FD4F0', '#B7A9F7', '#F3A6C8', '#FF8A4C']
    : ['rgb(var(--color-primary))', 'rgb(var(--color-primary))']

  return (
    <section className="bg-surface border border-line cc-border rounded-[24px] p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[15px] font-semibold tracking-tight text-dark">Progression</h2>
        <p className="text-[11px] text-accent">meilleure perf. par séance</p>
      </div>

      {rows == null ? (
        <div className="h-[56px] mt-3 rounded-[16px] bg-soft animate-pulse" />
      ) : (
        <div className="flex flex-col divide-y divide-line mt-1">
          {rows.map(r => {
            const last = r.points.at(-1)
            const first = r.points[0]
            const delta = r.points.length > 1 && last.unit === first.unit ? last.value - first.value : null
            return (
              <div key={r.name} className="flex items-center gap-3 py-3">
                <div className="w-9 h-9 rounded-full bg-soft flex items-center justify-center shrink-0">
                  {renderIcon(r.muscle, r.type)}
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-[14px] font-medium text-dark truncate">{r.name}</p>
                  <p className="text-[12px] text-muted">
                    {last ? <><span className="text-dark font-medium">{fmt(last.value)} {last.unit}</span> · {r.points.length} séance{r.points.length > 1 ? 's' : ''}</> : 'Pas encore de série'}
                  </p>
                </div>
                <Spark points={r.points} stops={stops} id={r.name} />
                <span className={`w-[64px] text-right text-[12px] font-medium shrink-0 ${
                  delta == null ? 'text-accent' : delta > 0 ? 'text-aurora' : delta < 0 ? 'text-[#FF5A5F]' : 'text-muted'
                }`}>
                  {delta == null ? '–' : `${delta > 0 ? '+' : delta < 0 ? '−' : '±'}${fmt(Math.abs(delta))} ${last.unit}`}
                </span>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}

function Spark({ points, stops, id }) {
  const W = 64, H = 26
  if (points.length < 2) return <div style={{ width: W }} className="shrink-0" />
  const vals = points.map(p => p.value)
  const lo = Math.min(...vals), hi = Math.max(...vals)
  const span = Math.max(hi - lo, 1)
  const xy = points.map((p, i) => [(i / (points.length - 1)) * (W - 4) + 2, H - 3 - ((p.value - lo) / span) * (H - 6)])
  const d = xy.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`).join(' ')
  const gid = `spark-${id.replace(/[^a-z0-9]/gi, '')}`
  const end = xy.at(-1)
  return (
    <svg width={W} height={H} className="shrink-0 overflow-visible" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" x2="1" y1="0" y2="0">
          {stops.map((c, i) => <stop key={i} offset={i / (stops.length - 1)} style={{ stopColor: c }} />)}
        </linearGradient>
      </defs>
      <path d={d} fill="none" stroke={`url(#${gid})`} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={end[0]} cy={end[1]} r="2.5" fill="rgb(var(--color-dark))" />
    </svg>
  )
}
