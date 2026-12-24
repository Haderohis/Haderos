import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Pill from './Pill'

// Onglets de l'espace Agenda (Calendrier, Timeline, Voyage).
// Barre fixée sous le header : ajouter un onglet = une ligne dans AGENDA_TABS.
export const AGENDA_TABS = [
  { path: '/calendar', label: 'Calendrier' },
  { path: '/timeline', label: 'Timeline' },
  { path: '/travel', label: 'Voyage' },
]
export const AGENDA_TABS_HEIGHT = 48

export default function AgendaTabs({ current }) {
  const navigate = useNavigate()
  const [sel, setSel] = useState(current) // la pastille part au toucher, sans attendre la page
  return (
    <nav className="fixed top-[76px] inset-x-0 pc:left-side z-20 h-12 glass-header border-b border-line" role="tablist">
      <div className="relative max-w-xl mx-auto h-full px-4 pc:max-w-none pc:px-gut flex items-stretch gap-6 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <Pill remember="agenda" className="bottom-0 h-[2px] rounded-full bg-aurora" />
        {AGENDA_TABS.map(it => {
          const active = it.path === sel
          return (
            <button key={it.path} role="tab" aria-selected={active} data-on={active}
              onClick={() => { if (active) return; setSel(it.path); navigate(it.path, { replace: true }) }}
              style={{ minWidth: 0, minHeight: 0 }}
              className={`relative shrink-0 text-[14px] font-semibold tracking-tight transition-colors ${active ? 'text-dark' : 'text-muted'}`}>
              {it.label}
            </button>
          )
        })}
      </div>
    </nav>
  )
}
