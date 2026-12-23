import { useState } from 'react'
import { pushSupported, enablePush } from '../lib/push'

const DISMISS_KEY = 'push_optin_dismissed'
const DISMISS_MS = 30 * 24 * 3600 * 1000
const NOMIN = { minWidth: 0, minHeight: 0 }

// Accueil : activer les notifications du mot du jour sur cet appareil. Affiché tant que ce n'est ni activé, ni bloqué.
// Écarté avec la croix, il revient un mois après (il n'est plus dans Paramètres).
export default function PushOptIn({ name }) {
  const [perm, setPerm] = useState(() => (pushSupported() ? Notification.permission : 'unsupported'))
  const [dismissed, setDismissed] = useState(() => Date.now() - Number(localStorage.getItem(DISMISS_KEY) ?? 0) < DISMISS_MS)
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  if (dismissed || (perm !== 'default' && !failed)) return null

  const enable = async () => {
    setBusy(true)
    const ok = await enablePush()
    setPerm(Notification.permission)
    setFailed(!ok && Notification.permission === 'granted')
    setBusy(false)
  }
  const dismiss = () => { localStorage.setItem(DISMISS_KEY, String(Date.now())); setDismissed(true) }

  const text = failed ? 'Cet appareil n’a pas pu être enregistré. Réessaie, ou lance supabase/push_rest_alarm.sql dans Supabase.'
    : `Quand ${name} t’écrit, même app fermée`

  return (
    <div className="rounded-[24px] border border-line bg-surface p-3 pl-4 flex items-center gap-3">
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-medium text-dark">Reçois une notification</p>
        <p className={`text-[12px] ${failed ? 'text-danger' : 'text-muted'}`} role={failed ? 'alert' : undefined}>{text}</p>
      </div>
      <button onClick={enable} disabled={busy} style={NOMIN}
        className="h-9 px-3.5 shrink-0 rounded-full bg-primary text-on-primary text-[12px] font-semibold disabled:opacity-50">
        {busy ? 'Un instant…' : failed ? 'Réessayer' : 'Activer'}
      </button>
      <button onClick={dismiss} aria-label="Ne plus proposer" style={NOMIN} className="w-8 h-9 shrink-0 flex items-center justify-center text-muted">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )
}
