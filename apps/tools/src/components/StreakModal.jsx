import { useEffect, useState } from 'react'
import { FOND_BAS } from '../lib/visuels'
import { AURORE } from '../lib/palette'
import { useBackClose } from '../hooks/useBackClose'

// Modale de fin de séance : le nombre de séances d'affilée passe de `before` à `after`
// (l'ancien chiffre monte et sort, le nouveau arrive par le bas, puis un halo pulse).
export default function StreakModal({ before, after, onClose }) {
  useBackClose(true, onClose)
  const [rolled, setRolled] = useState(false)
  useEffect(() => {
    const t = setTimeout(() => setRolled(true), 650)
    return () => clearTimeout(t)
  }, [])
  const changed = after !== before
  const days = (n) => `séance${n > 1 ? 's' : ''} d’affilée`

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6" role="dialog" aria-modal="true" aria-label="Séance terminée">
      <div className="sheet-scrim absolute inset-0 bg-black/70 backdrop-blur-sm" onClick={onClose} />
      <div className="streak-pop relative w-full max-w-[360px] rounded-[28px] overflow-hidden border border-line bg-surface">
        <img src={FOND_BAS} alt="" className="absolute inset-0 w-full h-full fond-img opacity-50" />
        <div className="voile absolute inset-0 bg-gradient-to-b from-black/30 via-black/70 to-black/95" />
        <div className="relative px-6 pt-8 pb-6 flex flex-col items-center text-center">
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-aurora w-fit">Séance terminée</p>

          <div className="relative mt-6 mb-2 w-[150px] h-[150px] flex items-center justify-center">
            <div className={`absolute inset-0 rounded-full bg-aurora blur-2xl transition-opacity duration-700 ${rolled ? 'opacity-50 streak-glow' : 'opacity-15'}`} />
            <div className="absolute inset-0 rounded-full border border-white/15" />
            <FlameIcon className="absolute -top-2 right-1" lit={rolled} />
            <div className="relative h-[96px] overflow-hidden">
              <div className="flex flex-col transition-transform duration-[650ms] ease-[cubic-bezier(.2,.9,.25,1.2)]" style={{ transform: rolled && changed ? 'translateY(-96px)' : 'none' }}>
                <span className="h-[96px] leading-[96px] text-[88px] font-semibold tracking-tight text-white tabular-nums">{before}</span>
                {changed && <span className="h-[96px] leading-[96px] text-[88px] font-semibold tracking-tight text-aurora tabular-nums">{after}</span>}
              </div>
            </div>
          </div>

          <p className="text-[18px] font-semibold tracking-tight text-white">{days(rolled ? after : before)}</p>
          <p className={`text-[13px] text-white/60 mt-1 transition-opacity duration-500 ${rolled ? 'opacity-100' : 'opacity-0'}`}>
            {changed ? (after === 1 ? 'Une nouvelle série commence.' : 'Pas plus de 2 jours sans séance pour la garder.') : 'Ta série est déjà à jour aujourd’hui.'}
          </p>

          <button onClick={onClose} className="mt-6 w-full h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold">
            Super
          </button>
        </div>
      </div>
    </div>
  )
}

function FlameIcon({ className = '', lit }) {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" className={`${className} transition-transform duration-500 ${lit ? 'scale-110' : 'scale-90 opacity-60'}`} aria-hidden="true">
      <defs>
        <linearGradient id="streak-flame" x1="0" y1="1" x2="0" y2="0">
          <stop offset="0%" stopColor={AURORE[3]} />
          <stop offset="60%" stopColor={AURORE[1]} />
          <stop offset="100%" stopColor={AURORE[0]} />
        </linearGradient>
      </defs>
      <path fill="url(#streak-flame)" d="M12 2c.6 3.2-1.2 5-2.6 6.6C8 10.2 7 11.7 7 14a5 5 0 0 0 10 0c0-2.1-.9-3.6-1.8-4.7.1 1.4-.4 2.6-1.5 3.1.4-3.6-.6-7.6-1.7-10.4z" />
    </svg>
  )
}
