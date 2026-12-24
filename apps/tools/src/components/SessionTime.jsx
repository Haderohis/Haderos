import { useEffect, useState } from 'react'
import { fmtChrono, sessionSeconds, clockOf } from '../lib/sessionTime'
import { shortDuration } from '../lib/sleep'

// Séance en cours : barre du bas de Sport. L'heure de début est en base, le chrono survit donc à la fermeture de l'app.
export function SessionRunningBar({ session, unfinished, onFinish }) {
  const [now, setNow] = useState(Date.now)
  const [confirm, setConfirm] = useState(false)
  useEffect(() => {
    const tick = () => setNow(Date.now())
    const id = setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', tick) }
  }, [])
  useEffect(() => {
    if (!confirm) return
    const id = setTimeout(() => setConfirm(false), 4000)
    return () => clearTimeout(id)
  }, [confirm])

  return (
    <div className="flex-1 min-w-0 h-full rounded-full bg-elevated/90 backdrop-blur-md border border-line-strong pl-4 pr-1 flex items-center gap-2.5 pc:gap-4">
      <span className="w-2.5 h-2.5 shrink-0 rounded-full bg-aurora animate-pulse" />
      <span role="timer" aria-label="Temps de la séance" className="flex-1 text-[18px] font-semibold tracking-tight tabular-nums text-dark">
        {fmtChrono(sessionSeconds(session, now))}
      </span>
      {/* S'il reste des séries, un 2e toucher confirme */}
      <button type="button" onClick={() => (unfinished && !confirm ? setConfirm(true) : onFinish())} style={{ minHeight: 0 }}
        className="h-10 px-4 shrink-0 rounded-full bg-primary text-on-primary text-[13px] font-semibold">
        {confirm ? 'Oui, terminer' : 'Terminer'}
      </button>
    </div>
  )
}

// Temps (et pouls s'il est arrivé) d'une séance terminée
export function SessionTimeRow({ session, note }) {
  const { hr } = session
  const items = [
    { label: 'Durée', value: shortDuration(sessionSeconds(session) / 60), sub: `${clockOf(session.started_at)} – ${clockOf(session.ended_at)}` },
    ...(hr ? [{ label: 'Pouls moyen', value: hr.avg, sub: 'bpm' }, { label: 'Pouls max', value: hr.max, sub: 'bpm' }] : []),
  ]
  return (
    <div className="relative flex flex-col gap-2">
      <div className="flex gap-2">
        {items.map(i => (
          <div key={i.label} className="flex-1 min-w-0 rounded-[14px] bg-soft/70 px-3 py-2.5">
            <p className="text-[11px] text-muted truncate">{i.label}</p>
            <p className="text-[17px] font-semibold tracking-tight text-dark whitespace-nowrap">{i.value}</p>
            <p className="text-[11px] text-muted whitespace-nowrap">{i.sub}</p>
          </div>
        ))}
      </div>
      {!hr && note && <p className="text-[12px] text-muted">{note}</p>}
    </div>
  )
}
