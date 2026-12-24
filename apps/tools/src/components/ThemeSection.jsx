import { useTheme, THEMES } from '../contexts/ThemeContext'
import { ETOILES, RAYONS, OMBRE_SOLEIL } from '../lib/cielTraces'
import chromeLiquide from '../assets/chrome-liquide.jpg'
import arriere from '../assets/ciel/arriere.webp'
import devant from '../assets/ciel/devant.webp'
import bassin from '../assets/koi/bassin.webp'

// Vignette = le vrai visuel de chaque thème (indépendant du thème affiché) et son titre.
// Rangée qui défile : deux thèmes et demi visibles d'un coup sur téléphone (demande utilisateur 2026-12-23).
const APERCUS = {
  kaizen: { fond: '#000000', Visuel: VisuelChrome },
  ciel: { fond: '#0A1620', Visuel: VisuelCiel },
  koi: { fond: '#12403A', Visuel: VisuelKoi },
}

function VisuelChrome() {
  return <img src={chromeLiquide} alt="" className="absolute inset-0 w-full h-full object-cover" />
}

function VisuelCiel() {
  return (
    <>
      <svg className="absolute left-0 top-0" width="40" height="46" viewBox="380 0 80 92" fill="#F2C078"><path d={ETOILES} /></svg>
      <svg className="absolute" style={{ right: 26, top: -12 }} width="96" height="96" viewBox="0 0 200 200">
        <path d={RAYONS} fill="#F2C078" />
        <circle cx="100" cy="100" r="21" fill="#F4C27C" />
        <path d={OMBRE_SOLEIL} fill="none" stroke="#6B4420" strokeWidth=".8" />
      </svg>
      <img src={arriere} alt="" className="absolute max-w-none" style={{ width: 98, right: -10, bottom: -8 }} />
      <img src={devant} alt="" className="absolute max-w-none" style={{ width: 58, right: -14, bottom: -8 }} />
    </>
  )
}

function VisuelKoi() {
  return <img src={bassin} alt="" className="absolute max-w-none" style={{ width: 430, right: -8, bottom: -14 }} />
}

export default function ThemeSection() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="bg-surface border border-line rounded-[24px] py-5 overflow-hidden">
      <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em] mb-3 px-5">Thème</p>
      <div className="flex gap-2.5 overflow-x-auto px-5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" role="radiogroup" aria-label="Thème">
        {THEMES.map(t => {
          const on = theme === t.id
          const { fond, Visuel } = APERCUS[t.id]
          return (
            <button key={t.id} role="radio" aria-checked={on} onClick={() => setTheme(t.id)} className="w-[40%] max-w-[150px] shrink-0 text-left">
              <span className={`relative block h-[80px] rounded-[16px] border-2 overflow-hidden transition-colors ${on ? 'border-primary' : 'border-line'}`} style={{ background: fond }} aria-hidden="true">
                <Visuel />
                {on && (
                  <span className="absolute left-1.5 bottom-1.5 w-5 h-5 rounded-full bg-primary text-on-primary flex items-center justify-center">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                  </span>
                )}
              </span>
              <span className={`block mt-2 text-[13px] font-semibold truncate ${on ? 'text-dark' : 'text-muted'}`}>{t.label}</span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
