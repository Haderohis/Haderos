import { useEffect, useRef, useState } from 'react'
import { useBackClose } from '../hooks/useBackClose'
import { PAGE_EXIT, reducedMotion } from '../lib/motion'

/**
 * Bouton « ⋯ » et son menu d'actions. `actions` : [{ label, onClick, danger }], les valeurs vides sont ignorées.
 * Se ferme au choix, en touchant à côté, avec Échap ou le retour du téléphone.
 */
export default function MoreMenu({ actions, label = 'Actions', className = '' }) {
  const [open, setOpen] = useState(false)
  const menu = useRef(null)
  const button = useRef(null)
  const timer = useRef(null)
  useEffect(() => () => clearTimeout(timer.current), [])

  const close = () => {
    clearTimeout(timer.current)
    if (reducedMotion()) { setOpen(false); return }
    menu.current?.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PAGE_EXIT, easing: 'ease-in', fill: 'forwards' })
    timer.current = setTimeout(() => setOpen(false), PAGE_EXIT)
  }
  useBackClose(open, close)

  return (
    <div
      className={`relative ${open ? 'z-20' : ''} ${className}`}
      onKeyDown={e => { if (open && e.key === 'Escape') { e.stopPropagation(); close(); button.current?.focus() } }}
    >
      <button
        ref={button}
        onClick={() => (open ? close() : setOpen(true))}
        aria-label={label}
        aria-expanded={open}
        className="relative z-10 w-11 h-11 rounded-full bg-soft text-dark flex items-center justify-center"
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="2" /><circle cx="12" cy="12" r="2" /><circle cx="19" cy="12" r="2" /></svg>
      </button>
      {open && (
        <>
          <div className="fixed inset-0" onClick={close} />
          <div ref={menu} className="absolute top-[calc(100%+6px)] right-0 min-w-[210px] z-10 py-1 bg-elevated border border-line-strong rounded-[18px] shadow-lg overflow-hidden">
            {actions.filter(Boolean).map(a => (
              <button
                key={a.label}
                onClick={() => { setOpen(false); a.onClick() }}
                className={`flex items-center w-full px-4 h-12 text-left text-[14px] font-medium whitespace-nowrap active:bg-soft ${a.danger ? 'text-danger' : 'text-dark'}`}
              >
                {a.label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
