import { useState } from 'react'
import BottomSheet from '../BottomSheet'
import { useBackClose } from '../../hooks/useBackClose'
import { teinte } from '../../lib/palette'

// Pièces du guide « Lancer une game » (TFT ; LoL et Valorant plus tard)
export const NOMIN = { minWidth: 0, minHeight: 0 }
export const CORAL = teinte('#FF5A5F')
export const pct = (n, digits = 0) => `${(n * 100).toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })} %`
export const dec = (n) => n.toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function Section({ title, note, right, children }) {
  return (
    <section className="rounded-[24px] bg-surface border border-line p-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-[15px] font-semibold tracking-tight text-dark">{title}</h2>
        {right}
      </div>
      {note && <p className="text-[12px] text-muted mt-0.5 leading-snug">{note}</p>}
      {children}
    </section>
  )
}

export function GuideIcon({ url, name, size = 40, round = false, className = '', style }) {
  const [broken, setBroken] = useState(false)
  return (
    <span className={`shrink-0 overflow-hidden bg-soft border border-line flex items-center justify-center ${round ? 'rounded-full' : 'rounded-[10px]'} ${className}`} style={{ width: size, height: size, ...style }}>
      {url && !broken
        ? <img src={url} alt="" loading="lazy" onError={() => setBroken(true)} className="w-full h-full object-cover" />
        : <span className="text-[10px] font-semibold text-muted">{String(name).slice(0, 2)}</span>}
    </span>
  )
}

export function SearchField({ value, onChange, placeholder, autoFocus }) {
  return (
    <input
      type="search" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} autoFocus={autoFocus}
      autoComplete="off" autoCorrect="off" spellCheck={false}
      className="h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[16px] text-dark placeholder:text-muted/60 outline-none"
    />
  )
}

export function GuideSheet({ title, subtitle, icon, onClose, fill = false, children }) {
  useBackClose(true, onClose)
  return (
    <BottomSheet onClose={onClose} innerClassName={fill ? 'overflow-hidden h-[85dvh]' : undefined}>
      <div className="flex items-center gap-3">
        {icon}
        <div className="flex-1 min-w-0">
          <p className="text-[20px] font-semibold tracking-tight text-dark leading-tight">{title}</p>
          {subtitle && <p className="text-[12px] text-muted mt-0.5">{subtitle}</p>}
        </div>
        <button onClick={onClose} className="w-9 h-9 shrink-0 self-start rounded-full bg-soft flex items-center justify-center text-muted" style={NOMIN} aria-label="Fermer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      {children}
    </BottomSheet>
  )
}

export function GuideLoading() {
  return <div className="h-[200px] rounded-[24px] bg-surface border border-line animate-pulse" />
}

export function GuideFailed({ onRetry, links }) {
  return (
    <Section title="Guide indisponible" note="Les données d’OP.GG n’ont pas pu être chargées.">
      <button onClick={onRetry} className="mt-3 h-11 w-full rounded-full bg-primary text-on-primary text-[13px] font-semibold">Réessayer</button>
      <Links links={links} />
    </Section>
  )
}

function Links({ links }) {
  return (
    <p className="mt-2 text-[12px] text-muted text-center">
      {links.map(([label, url], i) => (
        <span key={url}>{i > 0 && ' · '}<a href={url} target="_blank" rel="noreferrer" className="text-accent underline underline-offset-2">{label}</a></span>
      ))}
    </p>
  )
}

// D'où viennent les chiffres : patch, échantillon et heure, toujours affichés
export function GuideSource({ text, at, stale, links }) {
  const when = at ? new Date(at * 1000).toLocaleString('fr-FR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }) : null
  return (
    <footer className="px-1 pt-1 flex flex-col gap-1">
      {stale && <p className="text-[12px] font-semibold text-center" style={{ color: CORAL }}>OP.GG ne répond pas : données du {when}, peut-être dépassées.</p>}
      <p className="text-[11px] text-muted text-center leading-snug">{text}{when && !stale ? ` · relevé le ${when}` : ''}</p>
      <Links links={links} />
    </footer>
  )
}
