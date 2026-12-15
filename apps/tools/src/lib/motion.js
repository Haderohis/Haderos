// Animations automatiques de l'app : installé une fois dans main.jsx, rien à faire page par page.
//
// Tout élément « carte » qui apparaît dans une page (au chargement OU quand on ajoute quelque chose)
// entre en fondu + montée, en cascade quand plusieurs arrivent ensemble. Les cartes sous l'écran
// n'apparaissent qu'au moment où on descend jusqu'à elles (IntersectionObserver).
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
  // Cartes visibles : animées tout de suite. Cartes plus bas : cachées puis animées quand elles
  // entrent à l'écran en défilant (demande utilisateur : tout apparaissait d'un coup à l'ouverture).
  const vh = window.innerHeight
  let i = 0
  for (const el of tops) {
    const r = el.getBoundingClientRect()
    if (r.top > vh - 20 || r.bottom < 0) { watch(el); continue }
    play(el, Math.min(i, MAX_STAGGER) * STAGGER)
    i++
  }
}

function play(el, delay) {
  el.animate(
    [
      { opacity: 0, transform: 'translateY(22px) scale(0.975)' },
      { opacity: 1, transform: 'none' },
    ],
    { duration: 560, delay, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' },
  )
}

// Apparition au défilement
let io = null
function watch(el) {
  if (!('IntersectionObserver' in window)) return
  io ??= new IntersectionObserver(entries => {
    let k = 0
    for (const e of entries) {
      if (!e.isIntersecting) continue
      io.unobserve(e.target)
      e.target.style.opacity = ''
      play(e.target, Math.min(k++, MAX_STAGGER) * 70)
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.12 })
  el.style.opacity = '0'
  io.observe(el)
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
