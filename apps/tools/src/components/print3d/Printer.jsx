import { useState } from 'react'
import BottomSheet from '../BottomSheet'
import { SubmitButton, TextField } from '../FormFields'
import { DeleteButton, FormError, ICON, SheetHeader } from './Parts'
import { bambu, bambuMessage } from '../../lib/bambu'
import { fmtDuration } from '../../lib/print3d'
import { whenText } from '../../lib/sessionTime'

const STATES = { RUNNING: 'Impression en cours', PREPARE: 'Préparation', SLICING: 'Préparation', PAUSE: 'En pause', FINISH: 'Prête', IDLE: 'Prête', FAILED: 'Prête' }

function stateText(p) {
  if (!p) return 'Vérification…'
  if (p.offline) return 'Hors ligne'
  const name = STATES[p.state] ?? 'En ligne'
  if (p.state !== 'RUNNING' && p.state !== 'PAUSE') return name
  return [name, p.percent != null && `${p.percent} %`, p.remaining > 0 && `reste ${fmtDuration(p.remaining)}`].filter(Boolean).join(' · ')
}

/** `account` : dernière réponse de bambu-sync ; `note` : ce que l'import est en train de faire. */
export function PrinterCard({ account, note, syncing, onSync, onConnect, onOpen, onAccount }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const expired = account?.error === 'reconnect'
  if (!account?.connected || expired) {
    return (
      <section className="rounded-[24px] bg-surface border border-line p-4 flex items-center gap-3">
        <div className="flex-1 min-w-0">
          <p className="text-[15px] font-semibold tracking-tight text-dark">{expired ? 'Reconnecte ton imprimante' : 'Relie ton imprimante'}</p>
          <p className="text-[12px] text-muted mt-0.5">{expired ? 'Bambu Lab le demande environ tous les 3 mois' : 'Tes impressions s’ajoutent toutes seules'}</p>
        </div>
        <button onClick={onConnect} className="h-10 px-4 shrink-0 rounded-full bg-primary text-on-primary text-[13px] font-semibold">{expired ? 'Reconnecter' : 'Connecter'}</button>
      </section>
    )
  }
  const { printer } = account
  const lit = printer?.light === 'on' || printer?.light === 'flashing'
  const toggle = async () => {
    setBusy(true); setError(null)
    const res = await bambu('light', { on: !lit })
    setBusy(false)
    if (res.error) setError(bambuMessage(res))
    if (res.connected || res.error === 'reconnect') onAccount(res)
  }
  return (
    <section className="rounded-[24px] bg-surface border border-line p-4">
      <div className="flex items-center gap-3">
        <button onClick={onOpen} className="flex-1 min-w-0 text-left">
          <span className="block text-[15px] font-semibold tracking-tight text-dark truncate">{account.device || 'Imprimante'}</span>
          <span className="block text-[12px] text-muted truncate">{note ?? stateText(printer)}</span>
        </button>
        <button onClick={toggle} disabled={busy} aria-pressed={lit} aria-label={lit ? 'Éteindre la lumière' : 'Allumer la lumière'}
          className={`w-12 h-12 shrink-0 rounded-full flex items-center justify-center border transition-colors disabled:opacity-50 ${lit ? 'bg-primary border-transparent text-on-primary' : 'bg-soft border-line text-muted'}`}>
          <svg width="22" height="22" viewBox="0 0 24 24" {...ICON} className={busy ? 'animate-pulse' : ''}>
            <path d="M9 18h6M10 21h4" /><path d="M8.5 14.5A6 6 0 1 1 15.5 14.5c-.7.6-1 1.3-1 2v1.5h-5v-1.5c0-.7-.3-1.4-1-2z" fill={lit ? 'currentColor' : 'none'} fillOpacity=".25" />
          </svg>
        </button>
      </div>
      {error && <p role="alert" className="text-[12px] text-danger mt-2">{error}</p>}
      {/* Même bouton que « Synchroniser avec Riot » du Challenge TFT (demande utilisateur) */}
      <div className="flex items-center gap-2 mt-3">
        <button onClick={onSync} disabled={syncing} style={{ minWidth: 0, minHeight: 0 }}
          className="h-9 px-3.5 rounded-full bg-black/30 border border-line-strong text-[12px] font-semibold text-dark flex items-center gap-2 disabled:opacity-60">
          <svg width="14" height="14" viewBox="0 0 24 24" {...ICON} strokeWidth={2.2} className={syncing ? 'animate-spin' : ''}><path d="M21 12a9 9 0 1 1-2.6-6.4" /><path d="M21 3v6h-6" /></svg>
          {syncing ? 'Synchro…' : 'Synchroniser'}
        </button>
        {account.synced_at && !syncing && <span className="text-[11px] text-muted truncate">maj {whenText(account.synced_at)}</span>}
      </div>
    </section>
  )
}

/** Résultat d'une synchro ou d'un ajout rapide (`action` : ex. Annuler ; `raised` : au-dessus du bouton du bas) : bulle qui disparaît seule, comme dans le Challenge TFT. */
export function SyncToast({ text, error, raised, action, onAction, onClose }) {
  return (
    <div className={`sync-toast fixed left-4 right-4 ${raised ? 'bottom-[76px]' : 'bottom-6'} pc-bottom z-30 max-w-md mx-auto rounded-[16px] border bg-elevated px-4 py-3 text-[13px] flex items-start gap-3 shadow-[0_12px_30px_-10px_rgb(0_0_0/0.8)] ${error ? 'border-danger/40 text-danger' : 'border-line-strong text-dark'}`}
      style={error ? { animationDuration: '7s' } : undefined} onAnimationEnd={onClose} role="status">
      <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${error ? 'bg-danger' : 'bg-aurora'}`} />
      <span className="flex-1">{text}</span>
      {action && <button onClick={onAction} className="font-semibold underline" style={{ minWidth: 0, minHeight: 0 }}>{action}</button>}
      <button onClick={onClose} className="text-muted" style={{ minWidth: 0, minHeight: 0 }} aria-label="Fermer">×</button>
    </div>
  )
}

export function ConnectSheet({ email: initial, onClose, onConnected }) {
  const [email, setEmail] = useState(initial ?? '')
  const [code, setCode] = useState('')
  const [sent, setSent] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const run = async (action, body) => {
    setBusy(true); setError(null)
    const res = await bambu(action, body)
    setBusy(false)
    if (res.error) { setError(bambuMessage(res)); return null }
    return res
  }
  const sendCode = async () => { if (await run('send_code', { email: email.trim() })) { setSent(true); setCode('') } }
  const submit = async (e) => {
    e.preventDefault()
    if (!sent) { sendCode(); return }
    const res = await run('connect', { email: email.trim(), code: code.trim() })
    if (res) onConnected(res)
  }
  return (
    <BottomSheet onClose={onClose}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <SheetHeader title="Relier ton imprimante" subtitle={sent ? `Bambu Lab a envoyé un code à ${email.trim()}` : 'Bambu Lab t’envoie un code par e-mail. Ton mot de passe n’est pas demandé.'} onClose={onClose} />
        {sent
          ? <TextField key="code" label="Code reçu" value={code} onChange={e => setCode(e.target.value)} inputMode="numeric" autoComplete="one-time-code" autoFocus placeholder="123456" />
          : <TextField key="email" label="E-mail de ton compte Bambu Lab" type="email" autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />}
        <FormError>{error}</FormError>
        <SubmitButton disabled={busy || !(sent ? code : email).trim()}>{busy ? 'Un instant…' : sent ? 'Connecter' : 'Recevoir le code'}</SubmitButton>
        {sent && (
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={sendCode} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold disabled:opacity-40">Renvoyer un code</button>
            <button type="button" disabled={busy} onClick={() => { setSent(false); setError(null) }} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold disabled:opacity-40">Changer d’e-mail</button>
          </div>
        )}
        <p className="text-[12px] text-muted">Cet accès n’est pas officiel : il peut cesser de marcher si Bambu Lab change son service.</p>
      </form>
    </BottomSheet>
  )
}

export function PrinterSheet({ account, onClose, onDisconnected }) {
  const [error, setError] = useState(null)
  const p = account.printer
  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader title={account.device || 'Imprimante'} subtitle={stateText(p)} onClose={onClose} />
      {p?.title && (p.state === 'RUNNING' || p.state === 'PAUSE') && <p className="text-[14px] text-dark break-words">{p.title}</p>}
      {p?.at && <p className="text-[12px] text-muted">État reçu {whenText(p.at)}. L’imprimante le donne au plus toutes les 5 minutes.</p>}
      <FormError>{error ?? (account.error && bambuMessage(account))}</FormError>
      <div className="flex">
        <DeleteButton onDelete={async () => { const res = await bambu('disconnect'); if (res.error) setError(bambuMessage(res)); else onDisconnected() }}>Déconnecter</DeleteButton>
      </div>
      <p className="text-[12px] text-muted">Les impressions déjà importées restent dans l’app.</p>
    </BottomSheet>
  )
}
