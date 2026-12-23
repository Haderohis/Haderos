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
export function useHoloShift(ref, { tilt = false } = {}) {
  useEffect(() => {
    if (reducedMotion()) return
    let raf = 0
    let x = 0.5, y = 0.5, lean = 0, mouse = false
    const paint = () => {
      raf = 0
      const el = ref.current
      if (!el) return
      el.style.setProperty('--holo', (x * 0.6 + y * 0.4 + lean + window.scrollY / 600).toFixed(3))
      if (tilt && mouse) { // au doigt, on fait défiler les photos : le polaroid reste droit
        el.style.setProperty('--tilt-x', `${((0.5 - y) * 10).toFixed(2)}deg`)
        el.style.setProperty('--tilt-y', `${((x - 0.5) * 12).toFixed(2)}deg`)
      }
    }
    const ask = () => { raf ||= requestAnimationFrame(paint) }
    const onMove = (e) => { mouse = e.pointerType === 'mouse'; x = e.clientX / window.innerWidth; y = e.clientY / window.innerHeight; ask() }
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
  }, [ref, tilt])
}
