import { useState } from 'react'
import { diagnosePush, pushSupported } from '../lib/push'

// Retiré de Paramètres le 2026-12-21 (« pour le moment », demande utilisateur). Gardé pour le remettre.
// Teste la chaîne des notifications de fin de repos (Sport)
// et dit quel maillon casse (autorisation, tables, fonction, secrets).
export default function PushCheck() {
  const [steps, setSteps] = useState(null)
  const [running, setRunning] = useState(false)
  const perm = pushSupported() ? Notification.permission : 'unsupported'

  const run = async () => {
    setRunning(true); setSteps(null)
    try { setSteps(await diagnosePush()) } catch (e) { setSteps([{ id: 'x', label: 'Test', ok: false, detail: String(e?.message ?? e) }]) }
    setRunning(false)
  }

  return (
    <div className="bg-surface border border-line rounded-[24px] p-5 flex flex-col gap-4">
      <div>
        <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em]">Notifications</p>
        <p className="text-[12px] text-muted mt-1">
          Fin du repos en Sport, même app fermée. État : <span className="text-dark font-medium">
            {perm === 'granted' ? 'autorisées' : perm === 'denied' ? 'bloquées' : perm === 'unsupported' ? 'non disponibles ici' : 'pas encore autorisées'}
          </span>
        </p>
      </div>

      {steps && (
        <ul className="flex flex-col gap-2">
          {steps.map(s => (
            <li key={s.id} className="flex gap-2.5">
              <span className={`mt-0.5 w-5 h-5 shrink-0 rounded-full flex items-center justify-center ${s.ok ? 'bg-aurora' : 'bg-[#FF5A5F]'}`}>
                {s.ok
                  ? <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  : <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>}
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] text-dark font-medium">{s.label}</span>
                {s.detail && <span className={`block text-[12px] ${s.ok ? 'text-muted' : 'text-[#FF5A5F]'}`}>{s.detail}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}

      <button onClick={run} disabled={running}
        className="h-12 w-full rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-50">
        {running ? 'Test en cours…' : 'Tester les notifications'}
      </button>
    </div>
  )
}
