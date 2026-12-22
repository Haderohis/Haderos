import { useEffect, useRef, useState } from 'react'
import { reducedMotion } from '../lib/motion'

// Chiffre qui défile jusqu'à sa valeur (quand il arrive à l'écran, puis à chaque changement).
// À utiliser pour les grands chiffres des cartes : <AnimatedNumber value={n} format={v => …} />
// `format` peut renvoyer du JSX (ex. « 7 h 22 »). Une valeur non numérique (null, '–') est affichée telle quelle.
// Même durée et même départ que les barres des graphiques (lib/motion.js) : les deux avancent ensemble.
export default function AnimatedNumber({ value, format = v => Math.round(v).toLocaleString('fr-FR'), duration = 700 }) {
  const numeric = typeof value === 'number' && Number.isFinite(value)
  const [shown, setShown] = useState(numeric && !reducedMotion() ? 0 : value)
  const cur = useRef(0) // valeur affichée en ce moment (point de départ du prochain défilement)
  const started = useRef(false)
  const ref = useRef(null)

  useEffect(() => {
    if (!numeric) { setShown(value); return }
    if (reducedMotion()) { setShown(value); cur.current = value; return }
    let raf, io
    const run = (delay) => {
      const start = performance.now() + delay
      const a = cur.current
      const tick = (t) => {
        const k = Math.min(1, Math.max(0, (t - start) / duration))
        cur.current = a + (value - a) * (1 - Math.pow(1 - k, 4))
        setShown(k < 1 ? cur.current : value)
        if (k < 1) raf = requestAnimationFrame(tick)
        else started.current = true
      }
      raf = requestAnimationFrame(tick)
    }
    if (started.current || !('IntersectionObserver' in window)) run(0)
    else {
      io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) { io.disconnect(); run(140) } })
      io.observe(ref.current)
    }
    return () => { cancelAnimationFrame(raf); io?.disconnect() }
  }, [value, numeric, duration])

  return <span ref={ref}>{typeof shown === 'number' && Number.isFinite(shown) ? format(shown) : shown}</span>
}
