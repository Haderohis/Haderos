import { useNavigate } from 'react-router-dom'

// Onglets de l'espace Agenda (Calendrier, Timeline, Voyage, Photos).
// Barre fixée sous le header : ajouter un onglet = une ligne dans AGENDA_TABS.
export const AGENDA_TABS = [
  { path: '/calendar', label: 'Calendrier' },
  { path: '/timeline', label: 'Timeline' },
  { path: '/travel', label: 'Voyage' },
  { path: '/photos', label: 'Photos' },
]
export const AGENDA_TABS_HEIGHT = 48

export default function AgendaTabs({ current }) {
  const navigate = useNavigate()
  return (
    <nav className="fixed top-[76px] inset-x-0 z-20 h-12 glass-header border-b border-line" role="tablist">
      <div className="max-w-xl mx-auto h-full px-4 flex items-stretch gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {AGENDA_TABS.map(it => {
          const active = it.path === current
          return (
            <button key={it.path} role="tab" aria-selected={active}
              onClick={() => !active && navigate(it.path, { replace: true })}
              style={{ minWidth: 0, minHeight: 0 }}
              className={`relative shrink-0 text-[14px] font-semibold tracking-tight transition-colors ${active ? 'text-dark' : 'text-muted'}`}>
              {it.label}
              {active && <span className="absolute left-0 right-0 bottom-0 h-[2px] rounded-full bg-aurora" />}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
