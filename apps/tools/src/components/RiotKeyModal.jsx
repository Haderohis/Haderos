import { useState } from 'react'
import { FOND_BAS } from '../lib/visuels'
import { AURORE, teinte } from '../lib/palette'
import { useBackClose } from '../hooks/useBackClose'

// Modale « clé API Riot expirée » (Challenge TFT) : visuel animé (clé + compte à rebours qui se vide),
// explications et liens pour renouveler la clé. La clé n'est jamais saisie dans l'app : elle vit
// seulement dans le secret Supabase RIOT_API_KEY.
export default function RiotKeyModal({ onClose, onRetry, kicker = 'Challenge TFT' }) {
  const [retrying, setRetrying] = useState(false)
  useBackClose(true, onClose)
  const retry = async () => { setRetrying(true); await onRetry(); setRetrying(false) }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-5" role="dialog" aria-modal="true" aria-label="Clé API Riot expirée">
      <div className="sheet-scrim absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="streak-pop relative w-full max-w-[380px] max-h-[90dvh] overflow-y-auto rounded-[28px] border border-line bg-surface">
        <div className="relative h-[170px] overflow-hidden">
          <img src={FOND_BAS} alt="" className="absolute inset-0 w-full h-full fond-img opacity-60" />
          <div className="voile absolute inset-0 bg-gradient-to-b from-black/10 via-black/40 to-surface" />
          <div className="absolute inset-0 flex items-center justify-center">
            <ExpiredKeyVisual />
          </div>
        </div>
        <div className="relative px-6 pb-6 -mt-2 flex flex-col gap-4">
          <div className="text-center">
            <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-aurora w-fit mx-auto">{kicker} · synchro en pause</p>
            <p className="text-[22px] font-semibold tracking-tight text-dark mt-1">Ta clé API Riot a expiré</p>
            <p className="text-[13px] text-muted mt-1">La clé de développeur Riot ne dure que 24 h. Renouvelle-la pour que tes parties s’importent de nouveau. La saisie manuelle marche toujours.</p>
          </div>
          <ol className="flex flex-col gap-2">
            <Step n={1}>Sur le portail Riot, connecte-toi puis touche <b>Regenerate API Key</b> et copie la clé.</Step>
            <Step n={2}>Dans Supabase → Edge Functions → Secrets, remplace la valeur de <b>RIOT_API_KEY</b> par la nouvelle clé.</Step>
            <Step n={3}>Reviens ici et touche <b>Réessayer</b>.</Step>
          </ol>
          <div className="grid grid-cols-2 gap-2">
            <a href="https://developer.riotgames.com" target="_blank" rel="noreferrer" className="h-11 rounded-full bg-soft border border-line text-[13px] font-semibold text-dark flex items-center justify-center">Portail Riot ↗</a>
            <a href="https://supabase.com/dashboard/project/_/functions/secrets" target="_blank" rel="noreferrer" className="h-11 rounded-full bg-soft border border-line text-[13px] font-semibold text-dark flex items-center justify-center">Secrets Supabase ↗</a>
          </div>
          <div className="flex gap-2">
            <button onClick={onClose} className="h-12 px-5 rounded-full bg-soft text-muted text-[14px] font-medium">Plus tard</button>
            <button onClick={retry} disabled={retrying} className="flex-1 h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-50">
              {retrying ? 'Vérification…' : 'Réessayer'}
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

function Step({ n, children }) {
  return (
    <li className="flex items-start gap-3 rounded-[16px] bg-soft/60 border border-line p-3">
      <span className="w-6 h-6 shrink-0 rounded-full bg-aurora text-black text-[12px] font-bold flex items-center justify-center">{n}</span>
      <span className="text-[13px] text-dark leading-snug">{children}</span>
    </li>
  )
}

// Clé qui tremble dans un anneau de compte à rebours vide, avec une pastille « 24 h » barrée
function ExpiredKeyVisual() {
  return (
    <div className="relative w-[112px] h-[112px]">
      <svg viewBox="0 0 112 112" className="absolute inset-0">
        <defs>
          <linearGradient id="riot-ring" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={AURORE[0]} /><stop offset="0.5" stopColor={AURORE[2]} /><stop offset="1" stopColor={AURORE[3]} />
          </linearGradient>
        </defs>
        <circle cx="56" cy="56" r="50" fill="rgba(0,0,0,.45)" stroke="rgba(255,255,255,.12)" strokeWidth="5" />
        <circle cx="56" cy="56" r="50" fill="none" stroke="url(#riot-ring)" strokeWidth="5" strokeLinecap="round"
          strokeDasharray="314" className="riot-ring" transform="rotate(-90 56 56)" />
      </svg>
      <svg viewBox="0 0 24 24" className="riot-key absolute left-1/2 top-1/2 w-[46px] h-[46px] -translate-x-1/2 -translate-y-1/2" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <circle cx="8" cy="15" r="4.2" />
        <path d="M11 12l8.5-8.5M16.5 6.5l2.5 2.5M14.5 8.5l2 2" />
      </svg>
      <span className="riot-badge absolute -right-2 -bottom-1 px-2 py-0.5 rounded-full text-[11px] font-bold text-black" style={{ background: teinte('#FF5A5F') }}>24 h</span>
    </div>
  )
}
