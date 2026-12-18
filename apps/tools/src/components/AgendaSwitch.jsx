import { useNavigate } from 'react-router-dom'

// Sélecteur du titre de l'onglet fusionné Calendrier / Timeline
export default function AgendaSwitch({ current }) {
  const navigate = useNavigate()
  const items = [
    { path: '/calendar', label: 'Calendrier' },
    { path: '/timeline', label: 'Timeline' },
  ]
  return (
    <div className="shrink-0 flex items-center h-9 p-1 rounded-full bg-surface border border-line-strong" role="tablist">
      {items.map(it => {
        const active = it.path === current
        return (
          <button key={it.path} role="tab" aria-selected={active}
            onClick={() => !active && navigate(it.path, { replace: true })}
            style={{ minWidth: 0, minHeight: 0 }}
            className={`h-full px-2.5 rounded-full text-[12.5px] font-semibold tracking-tight transition-colors ${active ? 'bg-primary text-on-primary' : 'text-muted'}`}>
            {it.label}
          </button>
        )
      })}
    </div>
  )
}
