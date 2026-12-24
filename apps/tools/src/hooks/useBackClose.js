import { useEffect, useRef } from 'react'
import { isPC } from './usePC'

// Entrées d'historique dont l'écran est encore ouvert
const live = new Set()
const current = () => window.history.state?.__overlay
// `live` garde l'ordre d'ouverture : a est-il ouvert par-dessus b ?
const isAbove = (a, b) => { const keys = [...live]; return keys.indexOf(a) > keys.indexOf(b) }

// Une entrée dont l'écran est déjà fermé (écran quitté en changeant de page, bouton « suivant »…)
// ne montre rien : on la saute, sinon un retour semblerait ne rien faire.
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => { if (current() && !live.has(current())) window.history.back() })
  // PC : Échap = retour, ferme l'écran ou la fenêtre du dessus. Les écrans qui écoutent déjà Échap
  // (récaps, photo plein écran) se ferment pendant l'événement : on regarde donc après eux.
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || e.defaultPrevented || !isPC()) return
    const key = current()
    if (live.has(key)) setTimeout(() => { if (live.has(key) && current() === key) window.history.back() }, 30)
  })
}

/**
 * Ferme un écran plein / une fenêtre avec le bouton retour du téléphone.
 * Quand `open` passe à true, on ajoute une entrée d'historique (même URL) ;
 * un retour arrière la retire et appelle `onClose` au lieu de quitter la page.
 * Si l'écran est fermé autrement (bouton, suppression…), l'entrée est retirée.
 * Déjà inclus dans <BottomSheet> : ne pas l'appeler en plus autour.
 */
export function useBackClose(open, onClose) {
  const cb = useRef(onClose)
  cb.current = onClose
  const keyRef = useRef(null)
  const activeRef = useRef(false)

  useEffect(() => {
    if (!open) return
    activeRef.current = true
    const push = () => window.history.pushState({ ...window.history.state, __overlay: keyRef.current }, '')
    // StrictMode relance l'effet : on réutilise l'entrée déjà posée
    if (!keyRef.current || current() !== keyRef.current) {
      keyRef.current = Math.random().toString(36).slice(2)
      push()
    }
    const key = keyRef.current
    const path = window.location.pathname
    live.add(key)
    const onPop = () => {
      if (current() === key) return
      if (isAbove(current(), key)) return // un écran ouvert par-dessus celui-ci est encore là
      if (current() && !live.has(current())) return // entrée périmée : un autre retour suit
      cb.current()
      // Fermeture refusée (enregistrement en cours) : on remet l'entrée, le prochain retour ne quittera pas l'onglet
      setTimeout(() => {
        if (activeRef.current && current() !== key && window.location.pathname === path) push()
      }, 50)
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      activeRef.current = false
      live.delete(key)
      setTimeout(() => {
        if (!activeRef.current && current() === key) window.history.back()
      }, 0)
    }
  }, [open])
}

/** Quitte la page depuis une fenêtre ouverte (ex. élément supprimé) : ferme d'abord les fenêtres, puis appelle `go`. */
export function leaveOverlays(go) {
  if (!live.has(current())) { go(); return }
  const onPop = () => {
    if (live.has(current())) { window.history.back(); return }
    if (current()) return // entrée périmée, sautée par l'écouteur ci-dessus
    window.removeEventListener('popstate', onPop)
    setTimeout(go, 0)
  }
  window.addEventListener('popstate', onPop)
  window.history.back()
}
