import { useId, useState } from 'react'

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
    <div className="pc-full flex items-center justify-between gap-3 px-1 pt-1">
      <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{children}</p>
      {right}
    </div>
  )
}

export function Dot({ color, size = 12 }) {
  return <span className="inline-block shrink-0 rounded-full border border-line-strong" style={{ width: size, height: size, background: color }} />
}

// Bobine debout, vue de trois quarts : deux flasques et le filament enroulé entre elles, plus mince quand il en reste peu
export function Spool({ color, ratio, size = 48 }) {
  const id = useId()
  const r = ratio > 0 ? Math.min(1, Math.max(0.1, ratio)) : 0 // presque vide : la couleur reste lisible
  const h = Math.sqrt(36 + r * (18.5 ** 2 - 36)) // demi-hauteur du filament : surface enroulée proportionnelle au poids
  const w = h * 0.25 // même perspective que les flasques
  const body = (a, b) => `M12 ${24 - a}H36A${b} ${a} 0 0 1 36 ${24 + a}H12Z`
  return (
    <svg width={size} height={size} viewBox="0 0 48 48" className="shrink-0" aria-hidden="true">
      <defs>
        <linearGradient id={`${id}f`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="#777B87" /><stop offset=".55" stopColor="#474A54" /><stop offset="1" stopColor="#2C2E35" /></linearGradient>
        <linearGradient id={`${id}s`} x1="0" y1="0" x2="0" y2="1"><stop stopColor="#fff" stopOpacity=".05" /><stop offset=".22" stopColor="#fff" stopOpacity=".34" /><stop offset=".48" stopColor="#fff" stopOpacity="0" /><stop offset=".6" stopColor="#000" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".42" /></linearGradient>
      </defs>
      <ellipse cx="37.6" cy="24" rx="5.4" ry="22" fill="#1F2026" />
      <ellipse cx="36.4" cy="24" rx="5.4" ry="21.8" fill={`url(#${id}f)`} stroke="#A3A7B3" strokeOpacity=".6" strokeWidth=".6" />
      <path d={body(6, 1.5)} fill="#363840" />
      {r > 0 && (
        <g>
          <path d={body(h, w)} fill={color} />
          {[18.5, 22, 25.5, 29, 32.5].map(x => <path key={x} d={`M${x} ${24 - h}A${w} ${h} 0 0 1 ${x} ${24 + h}`} fill="none" stroke="#000" strokeOpacity=".2" strokeWidth=".7" />)}
          <path d={body(h, w)} fill={`url(#${id}s)`} />
        </g>
      )}
      <ellipse cx="12.4" cy="24" rx="5.4" ry="22" fill="#1F2026" />
      <ellipse cx="11.2" cy="24" rx="5.4" ry="21.8" fill={`url(#${id}f)`} stroke="#A3A7B3" strokeOpacity=".75" strokeWidth=".6" />
      <ellipse cx="11.2" cy="24" rx="1.7" ry="6.2" fill="#101114" stroke="#A3A7B3" strokeOpacity=".45" strokeWidth=".6" />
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
    <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto pc-action">
      <button onClick={onClick} className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold">{children}</button>
    </div>
  )
}

export function FormError({ children }) {
  return children ? <p role="alert" className="text-[13px] text-danger">{children}</p> : null
}
