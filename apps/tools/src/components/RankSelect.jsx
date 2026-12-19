import { useEffect, useRef } from 'react'

// Sélection de rang partagée (Challenge TFT, LoL, Valorant) :
// carrousel de cartes avec l'emblème de chaque rang, divisions en barre segmentée,
// points avec boutons − / +. Les emblèmes sont ceux dessinés pour l'app.
const NOMIN = { minWidth: 0, minHeight: 0 }

// Règles du rang visé : jamais plus bas que (ni égal au) rang de départ.
// tiers : [{ key, apex }] ; valueOf(tier, division, lp) → valeur sur l'échelle (lp = points au-dessus de la base pour un apex) ;
// lpFree(tier) : rang apex sans seuil fixe (points visés). Renvoie les tests + clamp(target) qui ramène au plus petit rang valable.
export function targetRules({ tiers, divisions, start, valueOf, lpFree, defaultLp = () => 0, step = 50 }) {
  const s = start?.tier ? valueOf(start.tier, start.division, Number(start.lp) || 0) : -1
  const isApex = (k) => !!tiers.find(t => t.key === k)?.apex
  const minLp = (k) => {
    if (!lpFree(k)) return 0
    const base = valueOf(k, null, 0)
    return s < base ? 0 : Math.floor((s - base) / step) * step + step
  }
  const divOk = (k, d) => valueOf(k, d, 0) > s
  const tierOk = (k) => isApex(k) ? (lpFree(k) || valueOf(k, null, 0) > s) : divOk(k, divisions[divisions.length - 1])
  const validRank = (t) => !!t?.tier && tierOk(t.tier) && (isApex(t.tier) || divOk(t.tier, t.division))
  const valid = (t) => validRank(t) && (!isApex(t.tier) || (Number(t.lp) || 0) >= minLp(t.tier))
  const fit = (k, cur) => isApex(k)
    ? { tier: k, division: null, lp: lpFree(k) ? Math.max(cur?.tier === k ? Number(cur.lp) || 0 : defaultLp(k), minLp(k)) : 0 }
    : { tier: k, division: (cur?.tier === k && divOk(k, cur.division)) ? cur.division : divisions.find(d => divOk(k, d)), lp: 0 }
  const clamp = (t) => {
    if (valid(t)) return t
    if (t?.tier && tierOk(t.tier)) return fit(t.tier, t)
    const k = tiers.find(x => tierOk(x.key))?.key
    return k ? fit(k, t) : t
  }
  return { tierOk, divOk, minLp, valid, validRank, clamp }
}

// Ramène le rang visé au-dessus du départ dès qu'il ne l'est plus (départ remonté, ancien objectif…).
// Les points tapés à la main ne sont corrigés qu'en quittant le champ (PointsStepper min), sauf si le départ change.
export function useTargetAboveStart(rules, value, onChange, start) {
  const startKey = JSON.stringify(start ?? null)
  const prevStart = useRef(null)
  useEffect(() => {
    const startMoved = prevStart.current !== startKey
    prevStart.current = startKey
    if (!value) return
    if (startMoved ? rules.valid(value) : rules.validRank(value)) return
    const next = rules.clamp(value)
    if (JSON.stringify(next) !== JSON.stringify(value)) onChange(next)
  })
}

export function TierCarousel({ tiers, value, onPick, emblem, disabled }) {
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
        const off = !on && !!disabled?.(t)
        const [light] = t.colors
        return (
          <button
            key={t.key}
            type="button"
            data-on={on ? '1' : '0'}
            disabled={off}
            aria-disabled={off}
            onClick={() => onPick(t)}
            className="snap-center shrink-0 w-[84px] rounded-[18px] border flex flex-col items-center gap-1.5 pt-3 pb-2.5 transition-all duration-300"
            style={{
              ...NOMIN,
              opacity: off ? 0.3 : 1,
              filter: off ? 'grayscale(1)' : 'none',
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

export function DivisionBar({ divisions, value, onChange, color, disabled }) {
  return (
    <div className="flex p-1 rounded-full bg-soft border border-line">
      {divisions.map(d => {
        const on = value === d
        const off = !on && !!disabled?.(d)
        return (
          <button
            key={d}
            type="button"
            disabled={off}
            onClick={() => onChange(d)}
            className={`flex-1 h-8 rounded-full text-[13px] font-semibold transition-colors ${on ? 'text-black' : 'text-muted'}`}
            style={{ ...NOMIN, background: on ? color : 'transparent', opacity: off ? 0.3 : 1 }}
          >
            {d}
          </button>
        )
      })}
    </div>
  )
}

export function PointsStepper({ value, onChange, unit, step = 10, min = 0 }) {
  const n = Number(value) || 0
  const btn = 'w-9 h-9 shrink-0 rounded-full bg-surface border border-line flex items-center justify-center text-dark text-[18px] leading-none'
  return (
    <div className="flex items-center gap-1 p-1 rounded-full bg-soft border border-line">
      <button type="button" onClick={() => onChange(Math.max(min, n - step))} disabled={n <= min} className={`${btn} disabled:opacity-30`} style={NOMIN} aria-label={`Moins de ${unit}`}>−</button>
      <input
        inputMode="numeric"
        value={value ?? ''}
        onChange={e => onChange(e.target.value === '' ? '' : Math.max(0, parseInt(e.target.value.replace(/\D/g, ''), 10) || 0))}
        onBlur={() => { if (min > 0 && n < min) onChange(min) }}
        className="w-14 bg-transparent text-center text-[16px] font-semibold text-dark outline-none"
        aria-label={unit}
      />
      <span className="text-[12px] text-muted pr-1">{unit}</span>
      <button type="button" onClick={() => onChange(n + step)} className={btn} style={NOMIN} aria-label={`Plus de ${unit}`}>+</button>
    </div>
  )
}
