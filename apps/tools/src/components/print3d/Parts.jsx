import { useState } from 'react'

export const ICON = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }

export function SheetHeader({ title, subtitle, onClose }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[20px] font-semibold tracking-tight text-dark break-words">{title}</p>
        {subtitle && <p className="text-[12px] text-muted mt-0.5">{subtitle}</p>}
      </div>
      <button type="button" onClick={onClose} className="w-9 h-9 shrink-0 rounded-full bg-soft flex items-center justify-center text-muted" style={{ minWidth: 0, minHeight: 0 }} aria-label="Fermer">
        <svg width="16" height="16" viewBox="0 0 24 24" {...ICON} strokeWidth={2.2}><path d="M6 6l12 12M18 6L6 18" /></svg>
      </button>
    </div>
  )
}

export function SectionTitle({ children, right }) {
  return (
    <div className="flex items-center justify-between gap-3 px-1 pt-1">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{children}</p>
      {right}
    </div>
  )
}

export function Dot({ color, size = 12 }) {
  return <span className="inline-block shrink-0 rounded-full border border-line-strong" style={{ width: size, height: size, background: color }} />
}

// Bobine vue de face : le filament enroulé rétrécit avec ce qu'il reste
export function Spool({ color, ratio, size = 48 }) {
  const r = ratio > 0 ? Math.min(1, Math.max(0.12, ratio)) : 0 // presque vide : la couleur reste lisible
  const radius = Math.sqrt(64 + r * (420 - 64)) // surface enroulée proportionnelle au poids
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="shrink-0" aria-hidden="true">
      <circle cx="24" cy="24" r="23" fill="rgb(var(--color-soft))" stroke="var(--c-line-strong)" />
      {r > 0 && <circle cx="24" cy="24" r={radius} fill={color} stroke="var(--c-line-strong)" />}
      <circle cx="24" cy="24" r="7.5" fill="var(--c-surface)" stroke="var(--c-line-strong)" />
      <circle cx="24" cy="24" r="2.5" fill="none" stroke="rgb(var(--color-muted))" strokeWidth="1.4" />
    </svg>
  )
}

/** Suppression en deux touches : la première demande confirmation */
export function DeleteButton({ onDelete, children = 'Supprimer', disabled }) {
  const [sure, setSure] = useState(false)
  return (
    <button type="button" disabled={disabled} onClick={() => (sure ? onDelete() : setSure(true))} onBlur={() => setSure(false)}
      className="flex-1 h-11 px-4 rounded-full border border-danger/40 text-danger text-[13px] font-semibold disabled:opacity-40">
      {sure ? 'Confirmer' : children}
    </button>
  )
}

export function BottomButton({ children, onClick }) {
  return (
    <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto">
      <button onClick={onClick} className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold">{children}</button>
    </div>
  )
}

export function FormError({ children }) {
  return children ? <p role="alert" className="text-[13px] text-danger">{children}</p> : null
}
