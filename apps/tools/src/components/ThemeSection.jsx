import { useTheme, THEMES } from '../contexts/ThemeContext'
import { LeafSmall, LeafBig, Flower, Mushroom } from './CottageDecor'

// Retiré de Paramètres le 2026-12-21 (« pour le moment », demande utilisateur). Pour le remettre :
// l'afficher dans Settings.jsx et passer THEME_CHOICE à true dans ThemeContext.jsx.
export default function ThemeSection() {
  const { theme, setTheme } = useTheme()
  const isCottagecore = theme === 'cottagecore'
  return (
    <div className={`bg-surface border backdrop-blur-md rounded-[24px] p-5 relative ${isCottagecore ? 'cc-border' : 'border-line'}`}>
      {isCottagecore && <>
        <LeafBig   width={28} rotate={-30} style={{ position:'absolute', left:0,    top:0,      zIndex:10, pointerEvents:'none', transform:'translate(-50%, -50%)' }} />
        <Flower    width={18} rotate={20}  style={{ position:'absolute', left:'40%',top:0,      zIndex:10, pointerEvents:'none', transform:'translateY(-50%)' }} />
        <LeafSmall width={14} rotate={-50} style={{ position:'absolute', right:0,   top:0,      zIndex:10, pointerEvents:'none', transform:'translate(50%, -50%)' }} />
        <Mushroom  width={24} rotate={15}  style={{ position:'absolute', left:0,    top:'40%',  zIndex:10, pointerEvents:'none', transform:'translateX(-50%)' }} />
        <LeafSmall width={14} rotate={-40} style={{ position:'absolute', left:0,    top:'65%',  zIndex:10, pointerEvents:'none', transform:'translateX(-50%)' }} />
        <Flower    width={18} rotate={-25} style={{ position:'absolute', right:0,   top:'35%',  zIndex:10, pointerEvents:'none', transform:'translateX(50%)' }} />
        <LeafSmall width={16} rotate={60}  style={{ position:'absolute', left:'42%',bottom:0,   zIndex:10, pointerEvents:'none', transform:'translateY(50%)' }} />
        <LeafBig   width={20} rotate={30}  style={{ position:'absolute', right:0,   top:'60%',  zIndex:10, pointerEvents:'none', transform:'translateX(50%)' }} />
        <Mushroom  width={18} rotate={-10} style={{ position:'absolute', right:0,   bottom:0,   zIndex:10, pointerEvents:'none', transform:'translate(50%, 50%)' }} />
      </>}
      <p className="text-[11px] font-medium text-muted uppercase tracking-[0.12em] mb-4">Thème</p>

      <div className="flex gap-3 overflow-x-auto pb-1 -mx-1 px-1">
        {THEMES.map(t => {
          const active = theme === t.id
          return (
            <div
              key={t.id}
              onClick={() => setTheme(t.id)}
              className={`relative rounded-[12px] overflow-hidden cursor-pointer transition-all border-2 shrink-0 w-[110px] ${
                active ? 'border-primary shadow-md' : 'border-transparent'
              }`}
            >
              {/* Preview */}
              <div
                className="h-[68px] flex flex-col justify-between p-2.5"
                style={{ backgroundColor: t.dark ? '#0E0E10' : `rgb(${t.preview} / 0.1)` }}
              >
                <div className="flex items-center gap-1">
                  <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: `rgb(${t.preview})` }} />
                  <div className="h-1.5 rounded-full flex-1" style={{ backgroundColor: `rgb(${t.preview} / 0.3)` }} />
                </div>
                <div className="flex flex-col gap-1">
                  <div className="h-1.5 rounded-full w-3/4" style={{ backgroundColor: `rgb(${t.preview} / 0.25)` }} />
                  <div className="h-1.5 rounded-full w-1/2" style={{ backgroundColor: `rgb(${t.preview} / 0.15)` }} />
                </div>
                <div className="h-4 rounded-full flex items-center justify-center" style={t.dark ? { backgroundImage: 'linear-gradient(90deg, #7FD4F0, #B7A9F7, #F3A6C8, #FF8A4C)' } : { backgroundColor: `rgb(${t.preview})` }}>
                  <div className="w-6 h-1 rounded-full bg-white/60" />
                </div>
              </div>

              {/* Label */}
              <div className="px-2.5 py-1.5 flex items-center justify-between bg-elevated">
                <span className="text-[12px] font-semibold" style={{ color: `rgb(${t.preview})` }}>
                  {t.label}
                </span>
                {active && (
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none">
                    <circle cx="12" cy="12" r="10" fill={`rgb(${t.preview})`} />
                    <path d="M8 12l3 3 5-5" stroke={t.dark ? "#000" : "white"} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
                  </svg>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
