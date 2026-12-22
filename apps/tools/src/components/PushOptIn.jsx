import { useState } from 'react'
import { pushSupported, enablePush } from '../lib/push'

const DISMISS_KEY = 'push_optin_dismissed'
const NOMIN = { minWidth: 0, minHeight: 0 }

// Activer les notifications du mot du jour sur cet appareil.
// - accueil (home) : une ligne tant que ce n'est ni activé, ni bloqué, ni écarté avec la croix ;
// - Paramètres → Partage : toujours visible, avec l'état.
export default function PushOptIn({ home, name }) {
  const [perm, setPerm] = useState(() => (pushSupported() ? Notification.permission : 'unsupported'))
  const [dismissed, setDismissed] = useState(() => home && localStorage.getItem(DISMISS_KEY) === '1')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState(false)

  if (home && (dismissed || (perm !== 'default' && !failed))) return null

  const enable = async () => {
    setBusy(true)
    const ok = await enablePush()
    setPerm(Notification.permission)
    setFailed(!ok && Notification.permission === 'granted')
    setBusy(false)
  }
  const dismiss = () => { localStorage.setItem(DISMISS_KEY, '1'); setDismissed(true) }

  const text = failed ? 'Cet appareil n’a pas pu être enregistré. Réessaie, ou lance supabase/push_rest_alarm.sql dans Supabase.'
    : perm === 'granted' ? 'Autorisées sur cet appareil'
    : perm === 'denied' ? 'Bloquées. Autorise-les dans les réglages du téléphone, à la page de l’app.'
    : perm === 'unsupported' ? 'Pas disponibles ici. Sur iPhone, installe d’abord l’app sur l’écran d’accueil.'
    : home ? `Quand ${name} t’écrit, même app fermée` : 'Sur ce téléphone, même app fermée'

  return (
    <div className={home ? 'rounded-[24px] border border-line bg-surface p-3 pl-4 flex items-center gap-3' : 'mt-4 pt-4 border-t border-line flex items-center gap-3'}>
      <div className="flex-1 min-w-0">
        <p className="text-[14px] font-medium text-dark">{home ? 'Reçois une notification' : 'Notification à chaque mot reçu'}</p>
        <p className={`text-[12px] ${failed ? 'text-[#FF5A5F]' : 'text-muted'}`} role={failed ? 'alert' : undefined}>{text}</p>
      </div>
      {(perm === 'default' || failed) && (
        <button onClick={enable} disabled={busy} style={NOMIN}
          className="h-9 px-3.5 shrink-0 rounded-full bg-primary text-on-primary text-[12px] font-semibold disabled:opacity-50">
          {busy ? 'Un instant…' : failed ? 'Réessayer' : 'Activer'}
        </button>
      )}
      {home && (
        <button onClick={dismiss} aria-label="Ne plus proposer" style={NOMIN} className="w-8 h-9 shrink-0 flex items-center justify-center text-muted">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      )}
    </div>
  )
}
