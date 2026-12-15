import { useEffect, useRef, useState } from 'react'

// Chiffre qui défile jusqu'à sa valeur (à l'affichage puis à chaque changement).
// À utiliser pour les grands chiffres des cartes : <AnimatedNumber value={n} format={v => …} />
// Une valeur non numérique (null, '–') est affichée telle quelle.
export default function AnimatedNumber({ value, format = v => Math.round(v).toLocaleString('fr-FR'), duration = 700 }) {
  const numeric = typeof value === 'number' && Number.isFinite(value)
  const [shown, setShown] = useState(numeric ? 0 : value)
  const cur = useRef(0) // valeur affichée en ce moment (point de départ du prochain défilement)

  useEffect(() => {
    if (!numeric) { setShown(value); return }
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { setShown(value); cur.current = value; return }
    const start = performance.now()
    const a = cur.current
    let raf
    const tick = (t) => {
      const k = Math.min(1, (t - start) / duration)
      const e = 1 - Math.pow(1 - k, 3)
      cur.current = a + (value - a) * e
      setShown(cur.current)
      if (k < 1) raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [value, numeric, duration])

  return <>{numeric ? format(shown) : shown}</>
}
