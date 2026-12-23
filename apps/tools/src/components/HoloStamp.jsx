import { useEffect } from 'react'
import { reducedMotion } from '../lib/motion'

// Tampon holographique : les initiales de la personne qui a ajouté la photo.
// Les reflets suivent la variable CSS --holo (0 à 1) d'un parent : voir useHoloShift. Styles : .holo dans index.css.

// Bord dentelé, en masque
const SEAL = (() => {
  const n = 20
  const pts = Array.from({ length: n * 6 }, (_, i) => {
    const a = (i / (n * 6)) * Math.PI * 2
    const r = 47 + 2.6 * Math.cos(a * n)
    return `${(50 + r * Math.cos(a)).toFixed(2)} ${(50 + r * Math.sin(a)).toFixed(2)}`
  })
  return `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'><path d='M${pts.join('L')}Z'/></svg>`)}")`
})()

export default function HoloStamp({ initials, size = 26, ring, phase = 0, stamped = false, label, className = '', style }) {
  const big = size > 48
  return (
    <span
      role="img"
      aria-label={label ?? `Photo ajoutée par ${initials}`}
      className={`holo-wrap ${stamped ? 'holo-stamped' : ''} ${className}`}
      style={{ width: size, height: size, ...style }}
    >
      <span className="holo" style={{ WebkitMaskImage: SEAL, maskImage: SEAL, '--holo-phase': phase }} />
      <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full" aria-hidden="true">
        <circle cx="50" cy="50" r={big ? 42 : 39} fill="none" stroke="#1b1430" strokeOpacity=".55" strokeWidth={big ? 1.2 : 3} />
        {big && <circle cx="50" cy="50" r="27.5" fill="none" stroke="#1b1430" strokeOpacity=".55" strokeWidth="1.2" />}
        {big && ring && (
          <>
            <defs><path id="holo-ring" d="M50 50m-32 0a32 32 0 1 1 64 0a32 32 0 1 1 -64 0" /></defs>
            <text fontSize="8" fontWeight="700" fill="#1b1430" fillOpacity=".8">
              <textPath href="#holo-ring" textLength="194" lengthAdjust="spacing">{ring}</textPath>
            </text>
          </>
        )}
        <text x="50" y="51" textAnchor="middle" dominantBaseline="central" fontSize={big ? 24 : 40} fontWeight="800" letterSpacing="-1" fill="#1b1430">{initials}</text>
      </svg>
    </span>
  )
}

/** Fait bouger les reflets d'une zone quand on défile, qu'on déplace le doigt / la souris ou qu'on incline le téléphone. */
export function useHoloShift(ref) {
  useEffect(() => {
    if (reducedMotion()) return
    let raf = 0
    let x = 0.5, y = 0.5, lean = 0
    const paint = () => {
      raf = 0
      const el = ref.current
      if (!el) return
      el.style.setProperty('--holo', (x * 0.6 + y * 0.4 + lean + window.scrollY / 600).toFixed(3))
    }
    const ask = () => { raf ||= requestAnimationFrame(paint) }
    const onMove = (e) => { x = e.clientX / window.innerWidth; y = e.clientY / window.innerHeight; ask() }
    const onLean = (e) => {
      if (e.gamma == null) return
      const next = (e.gamma + (e.beta ?? 0)) / 60
      if (Math.abs(next - lean) < 0.01) return // téléphone posé : rien à redessiner
      lean = next
      ask()
    }
    window.addEventListener('scroll', ask, { passive: true })
    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('deviceorientation', onLean)
    return () => {
      cancelAnimationFrame(raf)
      window.removeEventListener('scroll', ask)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('deviceorientation', onLean)
    }
  }, [ref])
}

const clamp = (v, max) => Math.max(-max, Math.min(max, v))
const TILT = 15 // degrés, doigt ou souris au bord
const LEAN = 8 // degrés, téléphone incliné

/**
 * Penche une carte en 3D (classe `polaroid-tilt` à l'intérieur de `ref`) sous le doigt ou la souris, et un peu
 * quand on incline le téléphone. `ref` lui-même ne bouge pas : il sert de repère.
 * Événements touch et pas pointer : ils continuent pendant le défilement natif (glisser entre les photos).
 */
export function useTilt(ref) {
  useEffect(() => {
    const el = ref.current
    if (!el || reducedMotion()) return
    let raf = 0
    let at = null // position du doigt ou de la souris sur la carte, de -1 à 1
    let base = null, lean = { x: 0, y: 0 }
    const paint = () => {
      raf = 0
      const typing = document.activeElement?.tagName === 'INPUT' && el.contains(document.activeElement)
      const x = typing ? 0 : at ? at.x * TILT : lean.x
      const y = typing ? 0 : at ? at.y * TILT : lean.y
      el.toggleAttribute('data-tilting', !!at && !typing)
      el.style.setProperty('--tilt-x', `${(-y).toFixed(2)}deg`)
      el.style.setProperty('--tilt-y', `${x.toFixed(2)}deg`)
      el.style.setProperty('--shade-x', `${(-x * 1.4).toFixed(1)}px`)
      el.style.setProperty('--shade-y', `${(14 - y * 1.2).toFixed(1)}px`)
      if (at) { // le reflet s'éteint là où il était
        el.style.setProperty('--glare-x', `${((at.x + 1) * 50).toFixed(1)}%`)
        el.style.setProperty('--glare-y', `${((at.y + 1) * 50).toFixed(1)}%`)
      }
    }
    const ask = () => { raf ||= requestAnimationFrame(paint) }
    const point = ({ clientX, clientY }) => {
      const r = el.getBoundingClientRect()
      at = { x: clamp(((clientX - r.left) / r.width) * 2 - 1, 1), y: clamp(((clientY - r.top) / r.height) * 2 - 1, 1) }
      ask()
    }
    const release = () => { at = null; base = null; lean = { x: 0, y: 0 }; ask() }
    // Écran qui défile de haut en bas (petit téléphone, formulaire ouvert) : la photo reste à plat le temps que le
    // navigateur choisisse quoi faire défiler. Penchée, il viserait la rangée de photos et l'écran resterait bloqué.
    const locked = () => el.hasAttribute('data-tilt-lock')
    let from = null
    const onTouch = (e) => {
      const t = e.touches[0]
      if (e.touches.length !== 1 || e.target.tagName === 'INPUT') { if (at) release(); return }
      if (e.type === 'touchstart') from = t
      if (at || locked() || Math.hypot(t.clientX - from.clientX, t.clientY - from.clientY) > 30) point(t)
    }
    const onMouse = (e) => { if (e.pointerType === 'mouse') point(e) }
    const onLeave = (e) => { if (e.pointerType === 'mouse') release() }
    const onLean = (e) => {
      if (e.gamma == null || e.beta == null || !locked()) return
      base ||= { x: e.gamma, y: e.beta }
      // Le repère suit doucement : quelle que soit la façon de tenir le téléphone, la photo revient à plat
      base.x += (e.gamma - base.x) * 0.02
      base.y += (e.beta - base.y) * 0.02
      const next = { x: clamp((e.gamma - base.x) * 0.5, LEAN), y: clamp((e.beta - base.y) * 0.5, LEAN) }
      if (Math.abs(next.x - lean.x) < 0.1 && Math.abs(next.y - lean.y) < 0.1) return
      lean = next
      if (!at) ask()
    }
    // L'appui long du doigt ouvrirait le menu de l'image et couperait le mouvement
    const onMenu = (e) => { if (at && e.pointerType !== 'mouse') e.preventDefault() }
    const on = [
      [el, 'touchstart', onTouch], [el, 'touchmove', onTouch], [el, 'touchend', release], [el, 'touchcancel', release],
      [el, 'pointermove', onMouse], [el, 'pointerleave', onLeave], [el, 'contextmenu', onMenu], [window, 'deviceorientation', onLean],
    ]
    on.forEach(([t, type, fn]) => t.addEventListener(type, fn, type === 'contextmenu' ? undefined : { passive: true }))
    // Rien à faire défiler de haut en bas : le geste vertical ne sert qu'à pencher la photo
    const scroller = el.closest('[role="dialog"]')
    const ro = new ResizeObserver(() => {
      el.toggleAttribute('data-tilt-lock', !!scroller && scroller.scrollHeight <= scroller.clientHeight + 1)
      if (!locked() && !at) release()
    })
    ro.observe(el.parentElement)
    if (scroller) ro.observe(scroller)
    return () => {
      cancelAnimationFrame(raf)
      ro.disconnect()
      on.forEach(([t, type, fn]) => t.removeEventListener(type, fn))
    }
  }, [ref])
}
