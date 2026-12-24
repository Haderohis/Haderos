import { useState } from 'react'
import { setGoalOff } from '../lib/goalsOff'
import { teinte } from '../lib/palette'

const NOMIN = { minWidth: 0, minHeight: 0 }

// Réglages d'un objectif : le désactiver. `onDone` quitte sa page.
export function DisableGoal({ goal, onDone }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const disable = async () => {
    setBusy(true); setFailed(false)
    if (await setGoalOff(goal.id, true)) onDone()
    else { setFailed(true); setBusy(false) }
  }
  return (
    <div className="rounded-[18px] bg-soft/60 border border-line p-3.5 flex flex-col gap-2">
      <p className="text-[14px] font-semibold text-dark">Désactiver</p>
      <p className="text-[12px] text-muted leading-snug">L’objectif passe en dernier, grisé, et ne s’ouvre plus tant que tu ne l’as pas réactivé. Rien n’est effacé.</p>
      {failed && <p role="alert" className="text-[12px]" style={{ color: teinte('#FF5A5F') }}>Impossible de désactiver l’objectif. Vérifie ta connexion et réessaie.</p>}
      <button onClick={disable} disabled={busy} className="h-10 rounded-full bg-surface border border-line-strong text-dark text-[13px] font-semibold disabled:opacity-50">
        {busy ? 'Désactivation…' : 'Désactiver l’objectif'}
      </button>
    </div>
  )
}

export function EnableGoalButton({ goal, onDone, className = '' }) {
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)
  const enable = async () => {
    setBusy(true); setFailed(false)
    const ok = await setGoalOff(goal.id, false)
    setBusy(false); setFailed(!ok)
    if (ok) onDone?.()
  }
  return (
    <button onClick={enable} disabled={busy} className={`h-10 px-5 rounded-full bg-primary text-on-primary text-[13px] font-semibold disabled:opacity-60 ${className}`} style={NOMIN}>
      {busy ? 'Réactivation…' : failed ? 'Échec, réessayer' : 'Réactiver'}
    </button>
  )
}

// Carte d'un objectif désactivé : la carte normale en transparence, intouchable, avec son étiquette
export function DisabledGoal({ goal, children }) {
  return (
    <div className="relative w-full h-full" role="group" aria-label={`${goal.title}, désactivé`}>
      <div inert="" aria-hidden="true" className="h-full opacity-35 grayscale pointer-events-none">{children}</div>
      <span className="absolute top-4 right-4 px-2.5 py-1 rounded-full bg-elevated border border-line-strong text-[11px] font-medium text-dark">Désactivé</span>
      <EnableGoalButton goal={goal} className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" />
    </div>
  )
}
