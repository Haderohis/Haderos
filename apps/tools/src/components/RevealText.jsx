import { useEffect, useMemo } from 'react'

// Titre qui monte lettre par lettre. L'élément parent doit masquer ce qui dépasse (overflow-hidden) :
//   <h1 className="… overflow-hidden"><RevealText text="Agenda" /></h1>
// Le même titre d'une page à l'autre (onglets de l'Agenda) ne se rejoue pas.
// wrap : titre qui peut passer à la ligne (les lettres d'un mot restent ensemble).
const STEP = 28 // ms entre deux lettres
const MAX = 420 // un titre long ne prend pas plus de temps
const seen = new Map() // titre → jusqu'à quand il compte comme encore affiché

export default function RevealText({ text, wrap = false }) {
  const still = useMemo(() => (seen.get(text) ?? 0) > performance.now(), [text])
  useEffect(() => {
    seen.set(text, Infinity)
    return () => { seen.set(text, performance.now() + 800) }
  }, [text])

  const letters = [...text]
  const step = Math.min(STEP, MAX / Math.max(1, letters.length))
  const letter = (c, i) => (
    <span key={i} className={still ? 'inline-block whitespace-pre' : 'reveal-letter'} style={still ? undefined : { animationDelay: `${Math.round(i * step)}ms` }}>{c}</span>
  )
  let n = 0
  return (
    <>
      <span className="sr-only">{text}</span>
      <span key={text} aria-hidden="true">
        {wrap
          ? text.split(' ').map((word, w) => (
            <span key={w}>{w > 0 && ' '}<span className="inline-block whitespace-nowrap">{[...word].map(c => letter(c, n++))}</span></span>
          ))
          : letters.map(letter)}
      </span>
    </>
  )
}
