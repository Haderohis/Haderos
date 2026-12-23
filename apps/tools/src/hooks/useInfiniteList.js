import { useEffect, useRef, useState } from 'react'

/**
 * Liste affichée par paquets : les `step` premiers éléments, puis `step` de plus à chaque fois qu'on
 * arrive en bas. Poser `ref` sur un élément juste après la liste, affiché seulement si `more`.
 */
export function useInfiniteList(list, step = 10) {
  const [count, setCount] = useState(step)
  const ref = useRef(null)
  const more = list.length > count

  useEffect(() => {
    if (!more || !ref.current) return
    if (!('IntersectionObserver' in window)) { setCount(Infinity); return }
    // Recréé à chaque paquet : si la fin de liste est encore visible, le paquet suivant suit
    const io = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) setCount(c => c + step) }, { rootMargin: '0px 0px 300px 0px' })
    io.observe(ref.current)
    return () => io.disconnect()
  }, [count, more, step])

  return { shown: list.slice(0, count), more, ref }
}
