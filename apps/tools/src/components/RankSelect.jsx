import { useEffect, useRef } from 'react'

// Sélection de rang partagée (Challenge TFT, LoL, Valorant) :
// carrousel de cartes avec l'emblème de chaque rang, divisions en barre segmentée,
// points avec boutons − / +. Les emblèmes sont ceux dessinés pour l'app.
const NOMIN = { minWidth: 0, minHeight: 0 }

export function TierCarousel({ tiers, value, onPick, emblem }) {
  const rowRef = useRef(null)
  const first = useRef(true)
  useEffect(() => {
    // Centre la carte choisie (sans animation à l'ouverture)
    const row = rowRef.current
    const el = row?.querySelector('[data-on="1"]')
    if (!el) return
    const left = el.offsetLeft - row.clientWidth / 2 + el.clientWidth / 2
    row.scrollTo({ left, behavior: first.current ? 'auto' : 'smooth' })
    first.current = false
  }, [value])
  return (
    <div ref={rowRef} className="flex gap-2 overflow-x-auto snap-x snap-mandatory -mx-4 px-4 py-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      {tiers.map(t => {
        const on = value === t.key
        const [light] = t.colors
        return (
          <button
            key={t.key}
            type="button"
            data-on={on ? '1' : '0'}
            onClick={() => onPick(t)}
            className="snap-center shrink-0 w-[84px] rounded-[18px] border flex flex-col items-center gap-1.5 pt-3 pb-2.5 transition-all duration-300"
            style={{
              ...NOMIN,
              borderColor: on ? light : 'var(--c-line)',
              background: on ? `radial-gradient(120% 90% at 50% 0%, ${light}38, ${light}0A 70%)` : 'rgba(255,255,255,0.03)',
              boxShadow: on ? `0 6px 24px -10px ${light}` : 'none',
            }}
          >
            <span className="transition-transform duration-300" style={{ transform: on ? 'scale(1.08)' : 'scale(0.86)', opacity: on ? 1 : 0.6 }}>
              {emblem(t.key, 46)}
            </span>
            <span className="text-[11.5px] font-semibold tracking-tight whitespace-nowrap" style={{ color: on ? light : undefined }}>
              <span className={on ? '' : 'text-muted'}>{t.label}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

export function DivisionBar({ divisions, value, onChange, color }) {
  return (
    <div className="flex p-1 rounded-full bg-soft border border-line">
      {divisions.map(d => {
        const on = value === d
        return (
          <button
            key={d}
            type="button"
            onClick={() => onChange(d)}
            className={`flex-1 h-8 rounded-full text-[13px] font-semibold transition-colors ${on ? 'text-black' : 'text-muted'}`}
            style={{ ...NOMIN, background: on ? color : 'transparent' }}
          >
            {d}
          </button>
        )
      })}
    </div>
  )
}

export function PointsStepper({ value, onChange, unit, step = 10 }) {
  const n = Number(value) || 0
  const btn = 'w-9 h-9 shrink-0 rounded-full bg-surface border border-line flex items-center justify-center text-dark text-[18px] leading-none'
  return (
    <div className="flex items-center gap-1 p-1 rounded-full bg-soft border border-line">
      <button type="button" onClick={() => onChange(Math.max(0, n - step))} className={btn} style={NOMIN} aria-label={`Moins de ${unit}`}>−</button>
      <input
        inputMode="numeric"
        value={value ?? ''}
        onChange={e => onChange(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))}
        className="w-14 bg-transparent text-center text-[16px] font-semibold text-dark outline-none"
        aria-label={unit}
      />
      <span className="text-[12px] text-muted pr-1">{unit}</span>
      <button type="button" onClick={() => onChange(n + step)} className={btn} style={NOMIN} aria-label={`Plus de ${unit}`}>+</button>
    </div>
  )
}
