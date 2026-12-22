import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { PAGE_EXIT, reducedMotion } from '../lib/motion'

// Changement de contenu dans une page (onglet interne, filtre, dossier) : l'ancien contenu s'efface
// (120 ms, comme entre deux pages), puis le nouveau entre avec ses cartes. Autour de la zone qui change :
//   <ContentSwap id={onglet} className="flex flex-col gap-4">…</ContentSwap>
// Le contenu est recréé à chaque nouvel `id` : garder au-dessus l'état qui doit survivre.
export default function ContentSwap({ id, className, children }) {
  const [shown, setShown] = useState(id)
  const box = useRef(null)
  const latest = useRef(id)
  const kept = useRef(children) // l'ancien contenu, figé pendant qu'il s'efface
  const leaving = id !== shown

  useLayoutEffect(() => {
    latest.current = id
    if (!leaving) kept.current = children
  })

  useLayoutEffect(() => {
    if (leaving && reducedMotion()) setShown(latest.current)
  }, [leaving])

  useEffect(() => {
    if (!leaving) return
    const out = box.current?.animate?.([{ opacity: 1 }, { opacity: 0 }], { duration: PAGE_EXIT, easing: 'ease-in', fill: 'forwards' })
    const t = setTimeout(() => setShown(latest.current), PAGE_EXIT)
    return () => { clearTimeout(t); out?.cancel() }
  }, [leaving])

  return <div key={shown} ref={box} className={className}>{leaving ? kept.current : children}</div>
}
