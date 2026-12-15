// Animations automatiques de l'app : installé une fois dans main.jsx, rien à faire page par page.
//
// Tout élément « carte » qui apparaît dans une page (au chargement OU quand on ajoute quelque chose)
// entre en fondu + légère montée, en cascade quand plusieurs arrivent ensemble.
// Est une carte : un élément arrondi en rounded-[16px] à rounded-[28px], ou [data-animate].
// Exclure une zone : data-no-animate sur un parent. Désactivé si « réduire les animations » est actif.
const CARD = [
  '[data-animate]',
  '[class*="rounded-[16px]"]', '[class*="rounded-[18px]"]', '[class*="rounded-[20px]"]',
  '[class*="rounded-[24px]"]', '[class*="rounded-[28px]"]',
].join(',')
const ROOTS = 'main, [data-animate-root]'
const STAGGER = 45 // ms entre deux cartes d'un même lot
const MAX_STAGGER = 10

const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

let batch = new Set()
let scheduled = false

function collect(node) {
  if (!(node instanceof Element)) return
  if (node.matches(CARD)) batch.add(node)
  node.querySelectorAll?.(CARD).forEach(el => batch.add(el))
}

function eligible(el) {
  if (!el.isConnected || !el.closest(ROOTS) || el.closest('[data-no-animate]')) return false
  if (el.classList.contains('fixed') || el.classList.contains('animate-pulse')) return false
  return true
}

function flush() {
  scheduled = false
  const els = [...batch].filter(eligible)
  batch = new Set()
  if (!els.length) return
  const set = new Set(els)
  // Seulement le plus haut de chaque arbre : la carte entre avec son contenu
  const tops = els.filter(el => {
    for (let p = el.parentElement; p; p = p.parentElement) if (set.has(p)) return false
    return true
  })
  tops.sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
  // Hors écran : pas d'animation (inutile et évite les cascades trop longues)
  const vh = window.innerHeight
  let i = 0
  for (const el of tops) {
    const r = el.getBoundingClientRect()
    if (r.top > vh + 40 || r.bottom < -40) continue
    el.animate(
      [
        { opacity: 0, transform: 'translateY(14px) scale(0.985)' },
        { opacity: 1, transform: 'none' },
      ],
      { duration: 460, delay: Math.min(i, MAX_STAGGER) * STAGGER, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
    )
    i++
  }
}

export function installMotion() {
  if (typeof window === 'undefined' || !('MutationObserver' in window) || !Element.prototype.animate) return
  const obs = new MutationObserver(muts => {
    if (reduced()) return
    for (const m of muts) m.addedNodes.forEach(collect)
    if (batch.size && !scheduled) {
      scheduled = true
      requestAnimationFrame(flush)
    }
  })
  obs.observe(document.body, { childList: true, subtree: true })
}
