import { useEffect, useRef } from 'react'
import { CIEL, KOI, selon } from '../lib/palette'
import { ETOILES_MOT, OMBRE_SOLEIL } from '../lib/cielTraces'

// Décors du mot du jour (fond animé en CSS, classes .dm-* dans styles/index.css).
export const MESSAGE_VISUALS = [
  { id: 'aurore', label: 'Aurore' },
  { id: 'nuit', label: 'Nuit' },
  { id: 'soleil', label: 'Coucher de soleil' },
  { id: 'petales', label: 'Pétales' },
  { id: 'coeurs', label: 'Cœurs' },
]

// Positions fixes (pas d'aléatoire : le décor ne saute pas quand on tape)
const spread = (n, a, b, mod) => Array.from({ length: n }, (_, i) => (i * a + b) % mod)
const STARS = spread(34, 37, 11, 100).map((x, i) => ({ x, y: (i * 23 + 7) % 78, r: 1 + (i % 3) * 0.6, d: (i % 7) * 0.6 }))
const PETALS = spread(12, 29, 6, 100).map((x, i) => ({ x, s: 12 + (i % 4) * 5, d: -i * 1.3, t: 11 + (i % 5) * 1.6, o: 0.55 + (i % 3) * 0.2 }))
const HEARTS = spread(11, 31, 9, 100).map((x, i) => ({ x, s: 12 + (i % 4) * 8, d: -i * 1.1, t: 10 + (i % 4) * 2, o: 0.2 + (i % 3) * 0.18 }))

// « Nuit » dans le thème Bassin de koï : minimaliste mais reconnaissable (demande utilisateur 2026-12-24), comme
// la lune et les montagnes des autres thèmes. Une carpe et des feuilles de nénuphar en aplats, sans texture ni ombre.
const Feuille = ({ x, y, r, tour, fond, nervure }) => (
  <g transform={`translate(${x} ${y}) rotate(${tour}) scale(${r / 50})`}>
    <path d="M0 0 L47 -17 A50 50 0 1 0 47 17 Z" fill={fond} />
    <path d="M-38 0 H0 M-25 -28 L0 0 L-25 28 M9 -37 L0 0 L9 37" stroke={nervure} strokeWidth="2.4" strokeLinecap="round" />
  </g>
)

function NuitBassin() {
  return (
    <div className="absolute inset-0" style={{ background: '#12342D' }}>
      <svg className="absolute left-0 bottom-0" width="300" height="60" viewBox="0 0 300 60" fill="none">
        <Feuille x={197} y={44} r={33} tour={-58} fond="#2C6B4A" nervure="#4C8E62" />
      </svg>
      <svg className="absolute right-0 top-0" width="230" height="150" viewBox="0 0 230 150" fill="none">
        <Feuille x={198} y={36} r={40} tour={128} fond="#357A50" nervure="#5BA06C" />
        <g transform="translate(46 30) rotate(9)">
          <path d="M27 -10 C29 -21 37 -27 47 -27 C47 -19 42 -12 36 -9 Z M27 10 C29 21 37 27 47 27 C47 19 42 12 36 9 Z" fill="#D9CDB6" />
          <path d="M84 -2 C93 -4 101 -11 109 -15 C105 -5 105 5 110 14 C101 11 93 5 84 3 Z" fill="#FF7A4A" />
          <clipPath id="koi-mot"><path d="M0 0 C7 -12 27 -15 46 -11 C62 -8 76 -4 89 -2.5 V3 C76 5 62 9 46 11.5 C27 14 7 12 0 0 Z" /></clipPath>
          <g clipPath="url(#koi-mot)">
            <path d="M-2 -20 H92 V20 H-2 Z" fill="#F8F0E2" />
            <path d="M14 -2 C15 -9 25 -9 26 -2 C27 6 16 7 14 -2 Z M32 -16 C44 -20 58 -14 55 -3 C52 6 42 8 35 1 C31 -4 29 -11 32 -16 Z M62 14 C58 6 64 -1 72 0 C79 1 80 9 74 14 Z" fill="#FF7A4A" />
          </g>
          <circle cx="10" cy="-5.8" r="1.6" fill="#12342D" /><circle cx="10" cy="5.8" r="1.6" fill="#12342D" />
        </g>
      </svg>
    </div>
  )
}

function Decor({ visual, small }) {
  if (small && !['nuit', 'soleil', 'petales', 'coeurs'].includes(visual)) return <div className="absolute inset-0 bg-aurora" /> // flou trop large pour une vignette
  if (visual === 'nuit' && KOI) return <NuitBassin />
  if (visual === 'nuit') return (
    <div className="absolute inset-0" style={{ background: selon('linear-gradient(180deg, #070B24 0%, #1B1F4E 60%, #45397A 100%)', '#132F3E') }}>
      {CIEL ? (
        <svg className="absolute right-0 top-0" width="358" height="200" viewBox="0 0 358 200" fill="#F2C078"><path d={ETOILES_MOT} /></svg>
      ) : STARS.map((s, i) => (
        <span key={i} className="dm-star absolute rounded-full bg-white" style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.r, height: s.r, animationDelay: `${s.d}s` }} />
      ))}
      {CIEL ? (
        <svg className="absolute right-6 top-5" width="44" height="44" viewBox="78 78 44 44"><circle cx="100" cy="100" r="21" fill="#F4C27C" /><path d={OMBRE_SOLEIL} fill="none" stroke="#6B4420" strokeWidth=".55" /></svg>
      ) : (
        <span className="absolute right-6 top-5 w-11 h-11 rounded-full" style={{ background: 'radial-gradient(circle at 38% 38%, #FFFDF2, #F1E4B8 70%)', boxShadow: '0 0 44px 12px rgba(255,240,190,.28)' }} />
      )}
      <svg className="absolute inset-x-0 bottom-0 w-full h-[38%]" viewBox="0 0 400 90" preserveAspectRatio="none">
        <path d="M0 62 L60 30 L110 56 L180 14 L250 58 L310 32 L400 66 V90 H0Z" fill={selon('#15153A', '#2B5A6C')} opacity={selon(0.7, 1)} />
        <path d="M0 78 Q90 48 190 74 T400 68 V90 H0Z" fill={selon('#0A0B24', '#0A1620')} />
      </svg>
    </div>
  )
  if (visual === 'soleil') return (
    <div className="absolute inset-0" style={{ background: selon('linear-gradient(180deg, #4B2A6B 0%, #B8456E 42%, #F07A4C 68%, #F9B263 100%)', '#A8593F') }}>
      <span className="dm-sun absolute right-[9%] bottom-[20%] w-20 h-20 rounded-full" style={{ background: selon('linear-gradient(180deg, #FFE9A8, #FF9A5A)', '#F2C078'), boxShadow: selon('0 0 60px 16px rgba(255,190,110,.35)', 'none') }} />
      <svg className="absolute inset-x-0 bottom-0 w-full h-[34%]" viewBox="0 0 400 80" preserveAspectRatio="none">
        <path d="M0 26 Q50 14 100 26 T200 26 T300 26 T400 26 V80 H0Z" fill={selon('#8E3A68', '#7E3F33')} opacity={selon(0.75, 1)} />
        <path d="M0 42 Q50 30 100 42 T200 42 T300 42 T400 42 V80 H0Z" fill={selon('#6A2C62', '#17394A')} />
        <path d="M0 60 Q50 50 100 60 T200 60 T300 60 T400 60 V80 H0Z" fill={selon('#48204F', '#0A1620')} />
      </svg>
    </div>
  )
  if (visual === 'petales') return (
    <div className="absolute inset-0" style={{ background: selon('linear-gradient(150deg, #35506B 0%, #6E6496 48%, #B8708F 100%)', '#2B5A6C') }}>
      {PETALS.map((p, i) => (
        <span key={i} className="dm-petal absolute -top-8" style={{ left: `${p.x}%`, width: p.s, height: p.s * 0.72, opacity: p.o, animationDelay: `${p.d}s`, animationDuration: `${p.t}s`, background: 'linear-gradient(135deg, #FFF1F5, #F5A9C4)', borderRadius: '100% 0 100% 0' }} />
      ))}
    </div>
  )
  if (visual === 'coeurs') return (
    <div className="absolute inset-0" style={{ background: selon('linear-gradient(160deg, #3A0F2E 0%, #9C2455 55%, #E3566B 100%)', '#7A3A34') }}>
      {HEARTS.map((h, i) => (
        <svg key={i} className="dm-heart absolute -bottom-12" style={{ left: `${h.x}%`, opacity: h.o, animationDelay: `${h.d}s`, animationDuration: `${h.t}s` }} width={h.s} height={h.s} viewBox="0 0 24 24" fill="#FFD3DC">
          <path d="M12 21s-7.5-4.7-9.6-9.2C.7 8 2.8 4 6.7 4c2.3 0 4.1 1.3 5.3 3.2C13.2 5.3 15 4 17.3 4c3.9 0 6 4 4.3 7.8C19.5 16.3 12 21 12 21z" />
        </svg>
      ))}
    </div>
  )
  // aurore (par défaut)
  return (
    <div className="absolute inset-0" style={{ background: selon('#0B1020', '#17394A') }}>
      <span className="dm-blob absolute -left-[10%] -top-[30%] w-[70%] h-[120%] rounded-full" style={{ background: selon('#7FD4F0', '#2B5A6C') }} />
      <span className="dm-blob absolute left-[25%] top-[20%] w-[60%] h-[110%] rounded-full" style={{ background: selon('#B7A9F7', '#17394A'), animationDelay: '-5s' }} />
      <span className="dm-blob absolute left-[55%] -top-[20%] w-[60%] h-[100%] rounded-full" style={{ background: selon('#F3A6C8', '#E2B77E'), animationDelay: '-9s' }} />
      <span className="dm-blob absolute left-[60%] top-[55%] w-[55%] h-[80%] rounded-full" style={{ background: selon('#FF8A4C', '#F2C078'), animationDelay: '-13s' }} />
    </div>
  )
}

export const messageTextClass = (text) =>
  `${text.length <= 45 ? 'text-[26px] leading-[1.15]' : text.length <= 95 ? 'text-[21px] leading-[1.2]' : 'text-[17px] leading-[1.3]'} font-semibold tracking-tight text-white`

/** Carte décorée : le contenu est posé sur un voile sombre pour rester lisible sur tous les décors. */
export default function MessageVisual({ visual, small, className = '', children }) {
  const decor = useRef(null)
  // Hors de l'écran, le décor s'arrête : ses grands flous animés occupent le téléphone pour rien
  useEffect(() => {
    const el = decor.current
    if (!el || !('IntersectionObserver' in window)) return
    const io = new IntersectionObserver(([e]) => el.classList.toggle('dm-pause', !e.isIntersecting))
    io.observe(el)
    return () => io.disconnect()
  }, [])
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div ref={decor} className="absolute inset-0" aria-hidden="true"><Decor visual={visual} small={small} /></div>
      {!small && <div className="voile absolute inset-0 pointer-events-none bg-gradient-to-t from-black/60 via-black/30 to-black/15" />}
      {children}
    </div>
  )
}
