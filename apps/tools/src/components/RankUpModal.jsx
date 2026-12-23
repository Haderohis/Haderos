import { useEffect, useMemo, useState } from 'react'
import { FOND_BAS } from '../lib/visuels'
import { TierEmblem } from './TftParts'
import { TIERS, TIER_COLORS, isApex, targetLabel, tierIndex } from '../lib/tft'
import { AURORE } from '../lib/palette'
import { useBackClose } from '../hooks/useBackClose'

// Célébration d'un passage de palier en Challenge TFT (même famille que StreakModal).
// - Palier normal : l'ancien emblème s'efface, le nouveau arrive en tournant, halo + éclats à sa couleur.
// - Rang visé atteint (Master par défaut) : version renforcée, plein écran, rayons qui tournent, pluie de confettis, titre en dégradé.
export default function RankUpModal({ from, to, target, onClose }) {
  // « master » = palier qui remplit l'objectif (tier visé atteint ; pour un rang visé en II/I, il faut encore monter dans le tier)
  const goalTier = target?.tier ?? 'MASTER'
  const master = tierIndex(to) > tierIndex(goalTier) || (tierIndex(to) === tierIndex(goalTier) && (isApex(goalTier) || (target?.division ?? 'IV') === 'IV'))
  const goalName = target ? targetLabel(target) : 'Master'
  useBackClose(true, onClose)
  const [phase, setPhase] = useState(0) // 0 ancien emblème, 1 transition, 2 nouveau
  useEffect(() => {
    const a = setTimeout(() => setPhase(1), 700)
    const b = setTimeout(() => setPhase(2), 1150)
    navigator.vibrate?.(master ? [80, 60, 80, 60, 300] : [60, 40, 120])
    return () => { clearTimeout(a); clearTimeout(b) }
  }, [master])
  const [light, dark] = TIER_COLORS[to] ?? ['#fff', '#888']
  const label = TIERS[tierIndex(to)]?.label ?? to

  // Éclats / confettis : positions tirées une fois
  const bits = useMemo(() => Array.from({ length: master ? 46 : 18 }, (_, i) => {
    const angle = (i / (master ? 46 : 18)) * Math.PI * 2 + Math.random() * 0.4
    const dist = (master ? 130 : 95) + Math.random() * (master ? 90 : 40)
    const colors = master ? [...AURORE, light, '#fff'] : [light, dark, '#fff']
    return { dx: Math.cos(angle) * dist, dy: Math.sin(angle) * dist, c: colors[i % colors.length], s: 4 + Math.random() * (master ? 6 : 4), d: Math.random() * 0.25, r: Math.random() * 360, sq: i % 3 === 0 }
  }), [master, light, dark])

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-6" role="dialog" aria-modal="true" aria-label={`Passage en ${label}`}>
      <div className="sheet-scrim absolute inset-0 bg-black/80 backdrop-blur-sm" onClick={phase === 2 ? onClose : undefined} />
      <div className={`streak-pop relative w-full ${master ? 'max-w-[400px]' : 'max-w-[360px]'} rounded-[28px] overflow-hidden border bg-surface`} style={{ borderColor: phase === 2 ? light + '66' : 'rgb(var(--color-dark) / 0.08)' }}>
        <img src={FOND_BAS} alt="" className="absolute inset-0 w-full h-full fond-img opacity-50" />
        <div className="voile absolute inset-0 bg-gradient-to-b from-black/30 via-black/70 to-black/95" />
        {master && phase === 2 && (
          <div className="rankup-rays absolute left-1/2 top-[38%] w-[900px] h-[900px] -ml-[450px] -mt-[450px] pointer-events-none opacity-40"
            style={{ background: 'repeating-conic-gradient(from 0deg, rgba(255,255,255,0.22) 0deg 6deg, transparent 6deg 18deg)', maskImage: 'radial-gradient(circle, #000 0%, transparent 60%)', WebkitMaskImage: 'radial-gradient(circle, #000 0%, transparent 60%)' }} />
        )}
        <div className={`relative px-6 ${master ? 'pt-10 pb-7' : 'pt-8 pb-6'} flex flex-col items-center text-center`}>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-aurora w-fit">{master ? 'Objectif atteint' : 'Nouveau palier'}</p>

          <div className={`relative ${master ? 'mt-8 mb-4 w-[190px] h-[190px]' : 'mt-6 mb-3 w-[150px] h-[150px]'} flex items-center justify-center`}>
            <div className={`absolute inset-0 rounded-full blur-2xl transition-opacity duration-700 ${phase === 2 ? 'streak-glow' : ''}`}
              style={{ background: master ? `linear-gradient(135deg,${AURORE})` : light, opacity: phase === 2 ? (master ? 0.75 : 0.5) : 0.1 }} />
            {phase === 2 && <div className="rankup-ring absolute inset-0 rounded-full border-2" style={{ borderColor: light }} />}
            {phase === 2 && master && <div className="rankup-ring absolute inset-0 rounded-full border-2" style={{ borderColor: AURORE[3], animationDelay: '0.25s' }} />}
            {/* Ancien emblème */}
            <div className="absolute transition-all duration-500" style={{ opacity: phase === 0 ? 1 : 0, transform: phase === 0 ? 'scale(1)' : 'scale(0.4) rotate(-40deg)', filter: phase === 0 ? 'none' : 'blur(4px)' }}>
              <TierEmblem tier={from} size={master ? 110 : 96} />
            </div>
            {/* Nouvel emblème */}
            {phase >= 1 && (
              <div className={master ? 'rankup-in-master' : 'rankup-in'}>
                <TierEmblem tier={to} size={master ? 150 : 112} />
              </div>
            )}
            {phase === 2 && bits.map((b, i) => (
              <span key={i} className="rankup-bit absolute left-1/2 top-1/2 pointer-events-none"
                style={{ width: b.s, height: b.sq ? b.s : b.s * 0.45, background: b.c, borderRadius: b.sq ? 2 : 9, animationDelay: `${b.d}s`, '--dx': `${b.dx}px`, '--dy': `${b.dy}px`, '--r': `${b.r}deg` }} />
            ))}
          </div>

          <p className={`font-semibold tracking-tight transition-all duration-500 ${master ? 'text-[34px]' : 'text-[26px]'} ${phase === 2 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2'}`}
            style={master ? { background: `linear-gradient(90deg,${AURORE},${AURORE[0]})`, backgroundSize: '200% 100%', WebkitBackgroundClip: 'text', backgroundClip: 'text', color: 'transparent', animation: phase === 2 ? 'rankup-shimmer 3s linear infinite' : undefined } : { color: light }}>
            {master ? `${label} !` : label}
          </p>
          <p className={`text-[13px] text-white/65 mt-1.5 transition-opacity duration-500 delay-200 ${phase === 2 ? 'opacity-100' : 'opacity-0'}`}>
            {master ? `Tu as atteint ${goalName}. Objectif rempli, bravo !` : `Tu passes de ${TIERS[tierIndex(from)]?.label ?? ''} à ${label}. Prochaine étape : continuer vers ${goalName}.`}
          </p>

          <button onClick={onClose} className={`${master ? 'mt-7' : 'mt-6'} w-full h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold`}>
            {master ? 'Incroyable' : 'Super'}
          </button>
        </div>
      </div>
    </div>
  )
}
