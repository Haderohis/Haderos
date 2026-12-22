// Mouvement commun de l'app : installé une fois dans main.jsx, rien à faire page par page.
// Direction validée par l'utilisateur le 2026-12-22 (voir CLAUDE.md « Animations »).
//
// - Cartes : la carte arrive, puis son contenu se remplit en cascade. Est une carte : un élément
//   arrondi en rounded-[16px] à rounded-[28px], ou [data-animate]. Les cartes sous l'écran
//   n'apparaissent qu'au moment où on descend jusqu'à elles (IntersectionObserver).
// - Graphiques : [data-vbar] (barre qui pousse), [data-line] (courbe qui se dessine),
//   [data-cell="n"] (case d'une grille, n = rang dans la cascade), [data-late] (légende, points, axes :
//   en dernier). Rejoués quand ils sont recréés : mettre une `key` qui change avec la période.
// Exclure une zone : data-no-animate sur un parent. Désactivé si « réduire les animations » est actif.
export const EASE_OUT = 'cubic-bezier(.165,.84,.44,1)' // tout ce qui entre
export const EASE_IN_OUT = 'cubic-bezier(.77,0,.175,1)' // bord arrière d'une pastille
export const PAGE_EXIT = 120 // ms, effacement de l'ancienne page

const CARD = [
  '[data-animate]',
  '[class*="rounded-[16px]"]', '[class*="rounded-[18px]"]', '[class*="rounded-[20px]"]',
  '[class*="rounded-[24px]"]', '[class*="rounded-[28px]"]',
].join(',')
const PIECE = '[data-vbar],[data-line],[data-cell],[data-late]'
const ROOTS = 'main, [data-animate-root]'
const STAGGER = 60 // ms entre deux cartes d'un même lot
const MAX_STAGGER = 10
const MAX_BLOCKS = 8 // blocs animés dans une carte

export const reducedMotion = () => !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

let cards = new Set()
let pieces = new Set()
let scheduled = false

function collect(node) {
  if (!(node instanceof Element)) return
  if (node.matches(CARD)) cards.add(node)
  if (node.matches(PIECE)) pieces.add(node)
  node.querySelectorAll(CARD).forEach(el => cards.add(el))
  node.querySelectorAll(PIECE).forEach(el => pieces.add(el))
}

function eligible(el) {
  if (!el.isConnected || !el.closest(ROOTS) || el.closest('[data-no-animate]')) return false
  if (el.classList.contains('fixed') || el.classList.contains('animate-pulse')) return false
  return true
}

function flush() {
  scheduled = false
  const els = [...cards].filter(eligible)
  let loose = [...pieces].filter(eligible)
  cards = new Set()
  pieces = new Set()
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
  // Graphique recréé dans une carte déjà affichée (changement de période) : lui seul se rejoue
  loose = loose.filter(el => !tops.some(t => t.contains(el)))
  if (loose.length) playPieces(loose, 0)
}

// Animation « depuis » : l'état d'arrivée est celui du CSS, rien ne reste sur l'élément à la fin
function from(el, frame, duration, delay) {
  el.animate([{ ...frame, offset: 0 }], { duration, delay, easing: EASE_OUT, fill: 'backwards' })
}

function play(el, delay) {
  from(el, { opacity: 0, transform: 'translateY(10px)' }, 420, delay)
  blocks(el).forEach((b, j) => from(b, { opacity: 0, transform: 'translateY(8px)' }, 380, delay + 110 + j * 45))
  playPieces([...el.querySelectorAll(PIECE)], delay + 140)
}

// Blocs de contenu d'une carte. Un élément déjà déplacé (transform) ou posé en absolu garde sa place.
function blocks(card) {
  let box = card
  for (let d = 0; d < 3 && box.children.length === 1; d++) box = box.children[0]
  return [...box.children].slice(0, MAX_BLOCKS).filter(c => {
    if (c.matches(PIECE)) return false
    const s = getComputedStyle(c)
    return s.position !== 'absolute' && s.position !== 'fixed' && s.position !== 'sticky' && s.transform === 'none'
  })
}

function playPieces(els, delay) {
  const bars = els.filter(el => el.matches('[data-vbar]'))
  bars.forEach((el, i) => from(el, { transform: 'scaleY(0)' }, 550, delay + (i / bars.length) * 260))
  for (const el of els) {
    if (el.matches('[data-line]')) {
      el.animate(
        [{ clipPath: 'inset(-12px 100% -12px -12px)' }, { clipPath: 'inset(-12px)' }],
        { duration: 800, delay, easing: EASE_OUT, fill: 'backwards' },
      )
    } else if (el.matches('[data-cell]')) {
      from(el, { opacity: 0, transform: 'scale(.8)' }, 340, delay + Number(el.dataset.cell || 0) * 30)
    } else if (el.matches('[data-late]')) {
      from(el, { opacity: 0 }, 300, delay + 480)
    }
  }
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
      play(e.target, Math.min(k++, MAX_STAGGER) * STAGGER)
    }
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.12 })
  el.style.opacity = '0'
  io.observe(el)
}

export function installMotion() {
  if (typeof window === 'undefined' || !('MutationObserver' in window) || !Element.prototype.animate) return
  const obs = new MutationObserver(muts => {
    if (reducedMotion()) return
    for (const m of muts) m.addedNodes.forEach(collect)
    if ((cards.size || pieces.size) && !scheduled) {
      scheduled = true
      requestAnimationFrame(flush)
    }
  })
  obs.observe(document.body, { childList: true, subtree: true })
}
