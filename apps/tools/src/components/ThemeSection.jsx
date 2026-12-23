import { useTheme, THEMES } from '../contexts/ThemeContext'
import { ETOILES, RAYONS } from '../lib/cielTraces'

// Aperçus : couleurs fixes de chaque thème (ils ne dépendent pas du thème affiché)
const APERCUS = {
  kaizen: { fond: '#000000', carte: '#0E0E10', bord: '#1C1C1F', texte: '#F5F5F7', accent: 'linear-gradient(90deg, #7FD4F0, #B7A9F7 38%, #F3A6C8 68%, #FF8A4C)' },
  ciel: { fond: '#0A1620', carte: '#10242F', bord: '#1D3B4A', texte: '#F8ECD6', accent: '#F2C078' },
}

export default function ThemeSection() {
  const { theme, setTheme } = useTheme()
  return (
    <div className="bg-surface border border-line rounded-[24px] p-5">
      <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em] mb-3">Thème</p>
      <div className="grid grid-cols-2 gap-3" role="radiogroup" aria-label="Thème">
        {THEMES.map(t => {
          const on = theme === t.id
          const a = APERCUS[t.id]
          return (
            <button key={t.id} role="radio" aria-checked={on} onClick={() => setTheme(t.id)}
              className={`text-left rounded-[16px] border overflow-hidden transition-colors ${on ? 'border-primary' : 'border-line'}`}>
              <span className="relative block h-[84px] overflow-hidden" style={{ background: a.fond }} aria-hidden="true">
                {t.id === 'ciel' && (
                  <svg className="absolute right-0 top-0" width="150" height="84" viewBox="520 40 150 84" fill="#F2C078">
                    <path d={ETOILES} />
                    <g transform="translate(550 26) scale(.6)"><path d={RAYONS} /><circle cx="100" cy="100" r="21" /></g>
                  </svg>
                )}
                <span className="absolute left-3 right-3 bottom-3 rounded-[10px] border p-2.5 flex flex-col gap-1.5" style={{ background: a.carte, borderColor: a.bord }}>
                  <span className="block h-1.5 w-1/2 rounded-full" style={{ background: a.texte }} />
                  <span className="block h-1.5 w-4/5 rounded-full" style={{ background: a.accent }} />
                </span>
              </span>
              <span className="flex items-center justify-between h-11 px-3 text-[13px] font-semibold text-dark">
                {t.label}
                {on && (
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                )}
              </span>
            </button>
          )
        })}
      </div>
    </div>
  )
}
