import { useEffect, useLayoutEffect, useRef } from 'react'
import { EASE_OUT, reducedMotion } from '../lib/motion'

// Pastille de sélection qui glisse jusqu'à l'élément choisi, d'un bloc : elle ne s'étire pas en route
// (demande utilisateur 2026-12-22). À mettre en premier enfant du conteneur (`relative`) d'un sélecteur ou d'un menu :
//   <div className="relative flex p-1 …">
//     <Pill className="inset-y-1 rounded-full bg-primary" />
//     {options.map(o => <button data-on={o.id === value} className="relative …">…</button>)}
//   </div>
// Les boutons sont des enfants directs, en `relative` (au-dessus de la pastille), sans fond actif à eux.
// axis="y" : liste verticale. axis="xy" : puces sur plusieurs lignes (la pastille prend aussi
// leur hauteur). remember="clé" : le mouvement continue si la barre est recréée par un changement de page (onglets de l'Agenda).
const SLIDE = 360 // ms
const memory = new Map()

export default function Pill({ axis = 'x', remember, className = '' }) {
  const ref = useRef(null)
  const pos = useRef(null)

  const place = (animate) => {
    const pill = ref.current
    const box = pill?.parentElement
    const item = box?.querySelector(':scope > [data-on="true"]')
    if (!pill) return
    pill.style.visibility = item ? '' : 'hidden'
    if (!item) { pos.current = null; return }
    if (!item.offsetWidth) return // page masquée pendant le chargement de la suivante
    const names = axis === 'y' ? ['top', 'bottom'] : ['left', 'right']
    const to = axis === 'y'
      ? [item.offsetTop, box.clientHeight - item.offsetTop - item.offsetHeight]
      : [item.offsetLeft, box.clientWidth - item.offsetLeft - item.offsetWidth]
    if (axis === 'xy') {
      names.push('top')
      to.push(item.offsetTop)
      pill.style.height = `${item.offsetHeight}px`
    }
    const same = (a, b) => a && a.every((v, i) => Math.abs(v - b[i]) < 0.5)
    const prev = pos.current
    if (same(prev, to)) return
    pos.current = to
    names.forEach((n, i) => { pill.style[n] = `${to[i]}px` })

    // Départ : la position précédente, ou le mouvement en cours laissé par la page d'avant
    let start = prev
    let elapsed = 0
    const kept = remember && !prev ? memory.get(remember) : null
    if (kept) {
      const running = performance.now() - kept.at
      if (same(kept.to, to)) { if (kept.from && running < SLIDE) { start = kept.from; elapsed = running } }
      else start = kept.to
    }
    if (remember) memory.set(remember, { from: start, to, at: performance.now() - elapsed })
    if (!animate || !start || reducedMotion() || !pill.animate) return
    // Même taille au départ et à l'arrivée : simple translation, faite par la carte graphique
    const at = (p) => Object.fromEntries(names.map((n, i) => [n, `${p[i]}px`]))
    const move = Math.abs(start[0] + start[1] - to[0] - to[1]) < 0.5
    const shift = axis === 'y' ? `0, ${start[0] - to[0]}px` : `${start[0] - to[0]}px, ${axis === 'xy' ? start[2] - to[2] : 0}px`
    const a = pill.animate(move ? [{ transform: `translate(${shift})` }, { transform: 'none' }] : [at(start), at(to)], { duration: SLIDE, easing: EASE_OUT })
    a.currentTime = elapsed
  }

  // À chaque rendu du parent : l'élément actif a pu changer
  useLayoutEffect(() => { place(true) })

  // Taille du conteneur (rotation, police chargée, feuille qui s'ouvre) : replacer sans animer
  useEffect(() => {
    if (!('ResizeObserver' in window)) return
    const box = ref.current.parentElement
    let w = box.clientWidth, h = box.clientHeight
    const ro = new ResizeObserver(() => {
      if (box.clientWidth === w && box.clientHeight === h) return
      w = box.clientWidth; h = box.clientHeight
      place(false)
    })
    ro.observe(box)
    return () => ro.disconnect()
  }, [])

  return <span ref={ref} aria-hidden="true" className={`absolute pointer-events-none ${axis === 'y' ? 'inset-x-0' : ''} ${className}`} />
}
