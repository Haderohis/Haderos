// Remonte tout en haut de la page (fenêtre + conteneurs racine qui pourraient défiler).
export function scrollToTop() {
  window.scrollTo({ top: 0, left: 0, behavior: 'instant' })
  for (const el of [document.scrollingElement, document.body, document.getElementById('root')]) {
    if (el) el.scrollTop = 0
  }
}
