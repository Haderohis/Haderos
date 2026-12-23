import { useTheme, THEMES } from '../contexts/ThemeContext'
import { ETOILES, RAYONS, OMBRE_SOLEIL } from '../lib/cielTraces'
import chromeLiquide from '../assets/chrome-liquide.jpg'
import arriere from '../assets/ciel/arriere.webp'
import devant from '../assets/ciel/devant.webp'

// Vignette = l'accueil en miniature : le vrai visuel du thème, puis une carte avec sa courbe et sa barre.
// Couleurs fixes de chaque thème (elles ne dépendent pas du thème affiché).
const APERCUS = {
  kaizen: { fond: '#000000', carte: '#0E0E10', bord: '#2A2A2E', texte: '#F5F5F7', discret: '#71717A', accent: ['#7FD4F0', '#B7A9F7', '#F3A6C8', '#FF8A4C'], Visuel: VisuelChrome },
  ciel: { fond: '#0A1620', carte: '#10242F', bord: '#1D3B4A', texte: '#F8ECD6', discret: '#7A9298', accent: ['#F2C078', '#F2C078', '#F2C078', '#F2C078'], Visuel: VisuelCiel },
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

function Vignette({ id }) {
  const { fond, carte, bord, texte, discret, accent, Visuel } = APERCUS[id]
  const degrade = `linear-gradient(90deg, ${accent})`
  return (
    <span className="block p-2" style={{ background: fond }} aria-hidden="true">
      <span className="relative block h-[76px] rounded-[12px] border overflow-hidden" style={{ borderColor: bord, background: fond }}>
        <Visuel />
        <span className="absolute left-2.5 bottom-2.5 flex flex-col gap-1">
          <span className="block h-1 w-6 rounded-full" style={{ background: texte, opacity: 0.6 }} />
          <span className="block h-2 w-12 rounded-full" style={{ background: texte }} />
        </span>
      </span>
      <span className="mt-1.5 flex items-center gap-2.5 h-[40px] px-2.5 rounded-[12px] border" style={{ background: carte, borderColor: bord }}>
        <span className="flex-1 flex flex-col gap-1.5">
          <span className="block h-1 w-1/2 rounded-full" style={{ background: discret }} />
          <span className="block h-1.5 rounded-full" style={{ background: bord }}>
            <span className="block h-full w-3/4 rounded-full" style={{ background: degrade }} />
          </span>
        </span>
        <span className="w-5 h-5 shrink-0 rounded-full" style={{ background: degrade }} />
      </span>
    </span>
  )
}

export default function ThemeSection() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="bg-surface border border-line rounded-[24px] p-5">
      <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em] mb-3">Thème</p>
      <div className="grid grid-cols-2 gap-3 max-w-[420px]" role="radiogroup" aria-label="Thème">
        {THEMES.map(t => {
          const on = theme === t.id
          return (
            <button key={t.id} role="radio" aria-checked={on} onClick={() => setTheme(t.id)}
              className={`text-left rounded-[20px] border overflow-hidden transition-colors ${on ? 'border-primary' : 'border-line'}`}>
              <Vignette id={t.id} />
              <span className="flex items-center justify-between h-11 px-3 text-[13px] font-semibold text-dark">
                {t.label}
                <span className={`w-5 h-5 shrink-0 rounded-full flex items-center justify-center ${on ? 'bg-primary text-on-primary' : 'border border-line-strong'}`}>
                  {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
                </span>
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
