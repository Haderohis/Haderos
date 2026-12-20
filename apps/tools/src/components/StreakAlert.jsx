// Alerte du 3e jour sans sport : la série tombe à 0 demain si rien n'est fait aujourd'hui
// (séance terminée ou jour de récup). Accueil (carte Sport) et onglet Sport.
export default function StreakAlert({ streak, className = '' }) {
  return (
    <div role="alert" className={`flex items-center gap-3 rounded-[16px] px-3.5 py-3 border ${className}`}
      style={{ background: 'rgba(255,138,76,0.10)', borderColor: 'rgba(255,138,76,0.35)' }}>
      <span className="w-9 h-9 shrink-0 rounded-full flex items-center justify-center" style={{ background: 'rgba(255,138,76,0.18)', color: '#FF8A4C' }}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 3c1 3.5 5 5.5 5 10a5 5 0 0 1-10 0c0-2.2 1-3.6 2-4.6.3 1.6 1 2.6 2 3.1C11 9 11.5 5.5 12 3z" />
        </svg>
      </span>
      <p className="flex-1 min-w-0 text-[13px] leading-snug text-dark">
        <span className="font-semibold">3e jour sans sport.</span>{' '}
        Si tu ne fais pas de sport aujourd'hui, ta série de {streak} jour{streak > 1 ? 's' : ''} s'arrête.
      </p>
    </div>
  )
}
