// Petits morceaux communs aux graphiques (récap sommeil / poids, progression sport) :
// - TipRow   : ligne au-dessus du graphique ; bulle « date · valeur » placée au-dessus
//              de la barre / du point touché (sinon une aide discrète).
// - AxisRow  : libellés de l'axe des X placés exactement sous chaque barre / point.
// - HitZones : zones cliquables invisibles autour de chaque point d'un graphique en courbe.
//
// Les positions sont en % de la largeur de la zone du graphique.

export function TipRow({ tip, hint = 'Touche une barre ou un point pour le détail', className = '', tall = false }) {
  return (
    <div className={`relative ${tall ? 'h-[66px]' : 'h-12'} ${className}`}>
      {tip ? (
        <div
          className="absolute top-0 flex flex-col items-start px-3 py-1.5 rounded-[12px] bg-elevated border border-line-strong shadow-lg whitespace-nowrap pointer-events-none"
          style={{ left: `${tip.pct}%`, transform: `translateX(-${Math.min(100, Math.max(0, tip.pct))}%)` }}
        >
          <span className="text-[11px] text-muted leading-tight">{tip.label}</span>
          <span className="text-[14px] font-semibold text-dark leading-tight">{tip.value}</span>
          {tip.extra && <span className="text-[12px] text-muted leading-tight mt-0.5">{tip.extra}</span>}
        </div>
      ) : (
        <p className="absolute bottom-1 left-0 text-[11px] text-accent">{hint}</p>
      )}
    </div>
  )
}

// labels : [{ pct, text }]
export function AxisRow({ labels, className = '', minGap = 11 }) {
  // Écarte les libellés trop proches (ils se chevaucheraient), en gardant le dernier
  const kept = []
  labels.forEach((l, i) => {
    const isLast = i === labels.length - 1
    while (isLast && kept.length && l.pct - kept[kept.length - 1].pct < minGap) kept.pop()
    if (!kept.length || l.pct - kept[kept.length - 1].pct >= minGap) kept.push(l)
  })
  labels = kept
  return (
    <div data-late className={`relative h-4 mt-2 text-[10px] text-accent ${className}`}>
      {labels.map((l, i) => (
        <span
          key={i}
          className="absolute top-0 whitespace-nowrap"
          style={{ left: `${l.pct}%`, transform: `translateX(${l.pct < 4 ? '0' : l.pct > 96 ? '-100%' : '-50%'})` }}
        >
          {l.text}
        </span>
      ))}
    </div>
  )
}

// points : [{ pct }] dans l'ordre ; onSelect(index)
export function HitZones({ points, selected, onSelect, label }) {
  return (
    <div className="absolute inset-0">
      {points.map((p, i) => {
        const prev = i > 0 ? points[i - 1].pct : 0
        const next = i < points.length - 1 ? points[i + 1].pct : 100
        const left = i > 0 ? (prev + p.pct) / 2 : 0
        const right = i < points.length - 1 ? (p.pct + next) / 2 : 100
        return (
          <button
            key={i}
            type="button"
            onClick={() => onSelect(selected === i ? null : i)}
            className="absolute top-0 bottom-0"
            style={{ left: `${left}%`, width: `${right - left}%`, minWidth: 0, minHeight: 0 }}
            aria-label={label ? label(i) : `Point ${i + 1}`}
          />
        )
      })}
    </div>
  )
}

// Repère vertical + point mis en avant (position en % dans la zone du graphique)
// late : arrive après la courbe (dernier point, sans sélection)
export function Marker({ pctX, pctY, hideLine = false, late = false }) {
  return (
    <>
      {!hideLine && <div className="absolute top-0 bottom-0 w-px bg-line-strong pointer-events-none" style={{ left: `${pctX}%` }} />}
      {pctY != null && (
        <div
          data-late={late ? '' : undefined}
          className="absolute w-3 h-3 -ml-1.5 -mt-1.5 rounded-full bg-base border-2 border-[rgb(var(--color-dark))] pointer-events-none"
          style={{ left: `${pctX}%`, top: `${pctY}%` }}
        />
      )}
    </>
  )
}

// Indices de libellés à afficher pour n points (tous si peu nombreux, sinon ~count répartis)
export function labelIndices(n, count = 5) {
  if (n <= 0) return []
  if (n <= count) return [...Array(n).keys()]
  const out = new Set()
  for (let k = 0; k < count; k++) out.add(Math.round((k * (n - 1)) / (count - 1)))
  return [...out]
}

export function longDay(ds) {
  const s = new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}
