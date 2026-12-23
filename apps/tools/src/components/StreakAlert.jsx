import { AURORE, teinte } from '../lib/palette'
// Alerte du 3e jour sans sport (récup comprise) : la série tombe à 0 demain sans séance aujourd'hui.
// Accueil (carte Sport) et onglet Sport.
export default function StreakAlert({ streak, className = '' }) {
  return (
    <div role="alert" className={`flex items-center gap-2 rounded-full pl-2 pr-3 py-1.5 border text-[12px] text-dark ${className}`}
      style={{ background: teinte('rgba(255,138,76,0.10)'), borderColor: teinte('rgba(255,138,76,0.35)') }}>
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={AURORE[3]} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0">
        <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.6.3 1.6 1 2.6 2 3.1C11 9 11.5 5.5 12 3z" />
      </svg>
      <span className="min-w-0">Sans sport aujourd'hui, ta série de {streak} séance{streak > 1 ? 's' : ''} s'arrête</span>
    </div>
  )
}
