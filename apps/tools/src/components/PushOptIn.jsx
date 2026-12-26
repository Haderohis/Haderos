import { useEffect, useState } from 'react'
import BottomSheet from './BottomSheet'
import { pushSupported, enablePush, ensurePushSubscription } from '../lib/push'
import { isStandalone, installPlatform } from '../lib/pwa'

// L'app installée et le navigateur partagent le localStorage, mais pas l'autorisation de notifier
// (Android 13+ : l'app installée a la sienne). Écarter la carte dans l'un ne la cache donc pas dans l'autre.
const dismissKey = () => (isStandalone() ? 'push_optin_dismissed_app' : 'push_optin_dismissed')
const DISMISS_MS = 30 * 24 * 3600 * 1000
const NOMIN = { minWidth: 0, minHeight: 0 }

const readPerm = () => (pushSupported() ? Notification.permission : 'unsupported')

// Accueil : activer les notifications (mot du jour, veille d'un événement) sur cet appareil. Affiché tant que ce n'est pas activé.
// Bloqué : rien dans le navigateur (c'est un refus), mais dans l'app installée le téléphone peut bloquer sans
// avoir jamais posé la question, et le site ne peut pas la reposer → étapes pour le régler dans le téléphone.
// Écarté avec la croix, il revient un mois après (il n'est plus dans Paramètres).
export default function PushOptIn({ name }) {
  const [perm, setPerm] = useState(readPerm)
  const [dismissed, setDismissed] = useState(() => Date.now() - Number(localStorage.getItem(dismissKey()) ?? 0) < DISMISS_MS)
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState(null) // 'device' (enregistrement raté) | 'unanswered' (demande fermée ou jamais affichée)
  const [help, setHelp] = useState(false)

  // Autorisation changée dans les réglages du téléphone : relue au retour dans l'app
  useEffect(() => {
    if (!pushSupported()) return
    let status = null, gone = false
    const sync = () => { if (!document.hidden) setPerm(readPerm()) }
    document.addEventListener('visibilitychange', sync)
    navigator.permissions?.query({ name: 'notifications' }).then(s => {
      if (gone) return
      status = s
      s.addEventListener('change', sync)
    }).catch(() => {})
    return () => { gone = true; document.removeEventListener('visibilitychange', sync); status?.removeEventListener('change', sync) }
  }, [])

  // Autorisé : enregistrer l'appareil, et le dire si ça rate (hors connexion, on réessaiera à la prochaine ouverture)
  useEffect(() => {
    if (perm !== 'granted') return
    let gone = false
    setHelp(false)
    ensurePushSubscription().then(ok => { if (!gone) setProblem(ok || !navigator.onLine ? null : 'device') })
    return () => { gone = true }
  }, [perm])

  const blocked = perm === 'denied' && isStandalone()
  if (dismissed || !(perm === 'default' || blocked || (perm === 'granted' && problem === 'device'))) return null

  const enable = async () => {
    setBusy(true)
    const ok = await enablePush()
    const now = readPerm()
    setPerm(now)
    setProblem(ok ? null : now === 'granted' ? 'device' : now === 'default' ? 'unanswered' : null)
    setBusy(false)
  }
  const dismiss = () => { localStorage.setItem(dismissKey(), String(Date.now())); setDismissed(true) }

  const text = blocked ? 'Ton téléphone les bloque pour l’app'
    : problem === 'device' ? 'Cet appareil n’a pas pu être enregistré. Vérifie ta connexion et réessaie.'
    : problem === 'unanswered' ? 'L’autorisation n’a pas été donnée. Réessaie et choisis « Autoriser ».'
    : `Quand ${name} t’écrit et la veille d’un événement`
  const alert = !blocked && !!problem

  return (
    <>
      <div className="rounded-[24px] border border-line bg-surface p-3 pl-4 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[14px] font-medium text-dark">{blocked ? 'Notifications bloquées' : 'Reçois une notification'}</p>
          <p className={`text-[12px] ${alert ? 'text-danger' : 'text-muted'}`} role={alert ? 'alert' : undefined}>{text}</p>
        </div>
        <button onClick={blocked ? () => setHelp(true) : enable} disabled={busy} style={NOMIN}
          className="h-9 px-3.5 shrink-0 rounded-full bg-primary text-on-primary text-[12px] font-semibold disabled:opacity-50">
          {busy ? 'Un instant…' : blocked ? 'Débloquer' : problem ? 'Réessayer' : 'Activer'}
        </button>
        <button onClick={dismiss} aria-label="Ne plus proposer" style={NOMIN} className="w-8 h-9 shrink-0 flex items-center justify-center text-muted">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {help && <UnblockHelp onClose={() => setHelp(false)} />}
    </>
  )
}

// Le téléphone ne prévient l'app installée du changement qu'à son lancement : il faut la fermer vraiment.
const REOPEN = 'Ferme complètement HadeTools (retire-la des applis récentes), puis rouvre-la.'
const STEPS = {
  ios: ['Ouvre Réglages, puis Notifications.', 'Choisis HadeTools et active « Autoriser les notifications ».', REOPEN],
  android: ['Sur l’écran d’accueil, reste appuyé sur l’icône HadeTools et touche « Infos sur l’appli » (ou ⓘ).', 'Ouvre Notifications et active-les.', REOPEN],
  desktop: ['Ouvre les réglages de notifications de ton ordinateur ou du navigateur.', 'Autorise HadeTools.', REOPEN],
}

function UnblockHelp({ onClose }) {
  const platform = installPlatform()
  const steps = STEPS[platform.startsWith('ios') ? 'ios' : platform === 'desktop' ? 'desktop' : 'android']
  return (
    <BottomSheet onClose={onClose}>
      <div>
        <p className="text-[20px] font-semibold tracking-tight text-dark">Débloquer les notifications</p>
        <p className="text-[13px] text-muted mt-1">L’app installée a sa propre autorisation, à part du navigateur. Elle se change dans les réglages :</p>
      </div>
      <ol className="flex flex-col gap-2.5">
        {steps.map((t, i) => (
          <li key={i} className="flex items-start gap-3 rounded-[16px] bg-soft/60 border border-line p-3">
            <span className="w-7 h-7 shrink-0 rounded-full bg-aurora text-black text-[13px] font-bold flex items-center justify-center">{i + 1}</span>
            <span className="text-[14px] text-dark leading-snug pt-0.5">{t}</span>
          </li>
        ))}
      </ol>
      <button onClick={onClose} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold">J’ai compris</button>
    </BottomSheet>
  )
}
