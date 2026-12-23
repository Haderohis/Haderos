import { useEffect, useState } from 'react'
import AnimatedNumber from './AnimatedNumber'
import { TipRow } from './ChartKit'
import { supabase } from '../lib/supabase'
import { avg, fmtDuration, fmtTime, sleepTone } from '../lib/health'
import { PHASES, clockAfter, hasPhases, isManualNight, nightSegments, phaseShares, shortDuration } from '../lib/sleep'

/** Déroulé d'une nuit : une ligne par phase, du coucher (gauche) au réveil (droite). */
export function Hypnogram({ detail, height = 120, selected = null, onSelect }) {
  const segs = nightSegments(detail)
  const total = segs.reduce((a, s) => a + s.length, 0)
  if (!total) return null
  const laneH = height / PHASES.length
  const pick = (e) => {
    const box = e.currentTarget.getBoundingClientRect()
    const at = ((e.clientX - box.left) / box.width) * total
    const i = segs.findIndex(s => at < s.start + s.length)
    onSelect(i < 0 ? segs.length - 1 : i)
  }
  return (
    <div
      className="relative w-full touch-pan-y"
      style={{ height }}
      role="img"
      aria-label={`Déroulé de la nuit : ${phaseShares(detail).map(p => `${p.label} ${shortDuration(p.minutes)}`).join(', ')}`}
      onPointerDown={onSelect && pick}
      onPointerMove={onSelect && ((e) => { if (e.buttons || e.pointerType === 'mouse') pick(e) })}
    >
      {PHASES.map((p, i) => (
        <div key={p.key} className="absolute inset-x-0 border-b border-line" style={{ top: laneH * i, height: laneH }} />
      ))}
      {segs.map((s, i) => (
        <span
          key={i}
          data-vbar
          className={`absolute rounded-[3px] transition-opacity ${selected != null && selected !== i ? 'opacity-40' : ''}`}
          style={{
            left: `${(s.start / total) * 100}%`,
            width: `max(2px, calc(${(s.length / total) * 100}% - 1px))`,
            top: laneH * s.lane + laneH * 0.18,
            height: laneH * 0.64,
            background: PHASES[s.lane].color,
          }}
        />
      ))}
    </div>
  )
}


export function SleepDuration({ minutes, className, unit }) {
  return (
    <p className={`leading-none font-semibold tracking-tight ${sleepTone(minutes).text} ${className}`}>
      <AnimatedNumber value={Math.round(minutes)} format={v => {
        const t = fmtDuration(Math.round(v))
        return <>{t.h}<span className={`text-muted font-medium mx-0.5 ${unit}`}>h</span>{t.m}</>
      }} />
    </p>
  )
}

const longDate = (ds) => {
  const s = new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

function Arrow({ dir, disabled, onClick }) {
  return (
    <button onClick={onClick} disabled={disabled} aria-label={dir < 0 ? 'Nuit précédente' : 'Nuit suivante'}
      className="w-11 h-11 shrink-0 rounded-full bg-soft text-dark flex items-center justify-center disabled:opacity-30">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d={dir < 0 ? 'M15 18l-6-6 6-6' : 'M9 18l6-6-6-6'} /></svg>
    </button>
  )
}

/** Vue « Nuit » du récap : une nuit à la fois, la dernière d'abord. */
export function NightView({ logs, todayStr, onChanged, Stat }) {
  const nights = logs.filter(l => l.sleep_minutes != null)
  const [date, setDate] = useState(null) // null = la dernière
  const [sel, setSel] = useState(null)
  const [error, setError] = useState(false)
  const at = date ? nights.findIndex(l => l.log_date === date) : -1
  const i = at < 0 ? nights.length - 1 : at
  const night = nights[i]
  useEffect(() => { setSel(null); setError(false) }, [night?.log_date])

  if (!night) {
    return (
      <section className="rounded-[24px] bg-surface border border-line p-5 text-[13px] text-muted">
        Aucune nuit pour le moment. Connecte ta Fitbit, ou ajoute ta nuit ci-dessous.
      </section>
    )
  }

  const d = night.sleep_detail
  const phases = hasPhases(d)
  const segs = nightSegments(d)
  const total = segs.reduce((a, s) => a + s.length, 0)
  const manual = isManualNight(night) && !!d
  const seg = sel != null ? segs[sel] : null
  const tip = seg && {
    pct: ((seg.start + seg.length / 2) / total) * 100,
    label: `${clockAfter(d.bed, seg.start)} – ${clockAfter(d.bed, seg.start + seg.length)}`,
    value: `${PHASES[seg.lane].label} · ${shortDuration(seg.length)}`,
  }
  // Repère : moyenne des 30 nuits d'avant
  const before = nights.slice(Math.max(0, i - 30), i)
  const mean = avg(before.map(l => l.sleep_minutes))
  const diff = mean != null ? Math.round(night.sleep_minutes - mean) : null
  const usual = (key) => avg(before.filter(l => hasPhases(l.sleep_detail)).map(l => l.sleep_detail[key]))

  const useMeasure = async () => {
    const { error } = await supabase.from('health_logs').update({
      bed_time: d.bed, wake_time: d.wake, sleep_minutes: d.asleep, fitbit_sleep_minutes: d.asleep, updated_at: new Date().toISOString(),
    }).eq('id', night.id)
    if (error) { setError(true); return }
    onChanged()
  }

  return (
    <>
      <section className="rounded-[24px] bg-surface border border-line p-5">
        <div className="flex items-center gap-2 -mx-1">
          <Arrow dir={-1} disabled={i <= 0} onClick={() => setDate(nights[i - 1].log_date)} />
          <div className="flex-1 min-w-0 text-center">
            <p className="text-[14px] font-semibold text-dark">{night.log_date === todayStr ? 'Nuit dernière' : longDate(night.log_date)}</p>
            <p className="text-[12px] text-muted">Couché {fmtTime(night.bed_time)} · levé {fmtTime(night.wake_time)}</p>
          </div>
          <Arrow dir={1} disabled={i >= nights.length - 1} onClick={() => setDate(nights[i + 1].log_date)} />
        </div>

        <div key={night.log_date}>
          <div className="flex items-baseline gap-3 mt-4">
            <SleepDuration minutes={night.sleep_minutes} className="text-[40px]" unit="text-[20px]" />
            {diff != null && (
              <span className="text-[12px] text-muted">{diff === 0 ? 'comme d’habitude' : `${diff > 0 ? '+' : '−'}${shortDuration(Math.abs(diff))} par rapport à d’habitude`}</span>
            )}
          </div>

          {total > 0 ? (
            <>
              <TipRow tip={tip} hint="Touche la nuit pour voir chaque phase" className="mt-2" />
              <Hypnogram detail={d} height={132} selected={sel} onSelect={setSel} />
              <div data-late className="flex justify-between mt-2 text-[10px] text-accent">
                {[0, 1 / 3, 2 / 3, 1].map(f => <span key={f}>{clockAfter(d.bed, total * f)}</span>)}
              </div>
            </>
          ) : (
            <p className="text-[13px] text-muted mt-4">Pas de détail pour cette nuit : les phases viennent de la Fitbit.</p>
          )}

          {phases && (
            <div className="flex flex-col gap-3 mt-5">
              {phaseShares(d).map(p => {
                const u = usual(p.key)
                return (
                  <div key={p.key} className="flex items-center gap-3">
                    <span className="w-2.5 h-2.5 shrink-0 rounded-[3px]" style={{ background: p.color }} />
                    <div className="flex-1 min-w-0">
                      <p className="text-[14px] text-dark">{p.label}</p>
                      {u != null && <p className="text-[11px] text-muted">d’habitude {shortDuration(u)}</p>}
                    </div>
                    <span className="text-[14px] font-semibold text-dark tabular-nums">{shortDuration(p.minutes)}</span>
                    <span className="w-9 text-right text-[12px] text-muted tabular-nums">{Math.round(p.pct)} %</span>
                  </div>
                )
              })}
            </div>
          )}

          {manual && (
            <div className="mt-5 pt-4 border-t border-line flex items-center gap-3">
              <p className="flex-1 text-[12px] text-muted">
                {error ? 'Impossible d’enregistrer. Réessaie.' : `Durée saisie à la main. Ta Fitbit a mesuré ${shortDuration(d.asleep)}.`}
              </p>
              <button onClick={useMeasure} style={{ minWidth: 0, minHeight: 0 }} className="h-9 px-3.5 shrink-0 rounded-full bg-soft border border-line text-dark text-[12px] font-semibold">
                Utiliser la mesure
              </button>
            </div>
          )}
        </div>
      </section>

      {d && (
        <div className="grid grid-cols-2 gap-3">
          <Stat label="Réveils" value={d.wakes ?? '–'} sub={d.awake ? `${shortDuration(d.awake)} éveillé` : null} />
          <Stat label="Temps endormi" value={`${Math.round((d.asleep / ((d.asleep + d.awake) || 1)) * 100)} %`} sub="du temps au lit" />
        </div>
      )}
    </>
  )
}
