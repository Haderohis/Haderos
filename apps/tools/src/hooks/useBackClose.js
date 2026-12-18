import { useEffect, useRef } from 'react'

/**
 * Ferme un écran plein / une fenêtre avec le bouton retour du téléphone.
 * Quand `open` passe à true, on ajoute une entrée d'historique (même URL) ;
 * un retour arrière la retire et appelle `onClose` au lieu de quitter la page.
 * Si l'écran est fermé autrement (bouton, suppression…), l'entrée est retirée.
 */
export function useBackClose(open, onClose) {
  const cb = useRef(onClose)
  cb.current = onClose
  const keyRef = useRef(null)
  const activeRef = useRef(false)

  useEffect(() => {
    if (!open) return
    activeRef.current = true
    // StrictMode relance l'effet : on réutilise l'entrée déjà posée
    if (!keyRef.current || window.history.state?.__overlay !== keyRef.current) {
      keyRef.current = Math.random().toString(36).slice(2)
      window.history.pushState({ ...window.history.state, __overlay: keyRef.current }, '')
    }
    const key = keyRef.current
    const onPop = () => {
      if (window.history.state?.__overlay !== key) cb.current()
    }
    window.addEventListener('popstate', onPop)
    return () => {
      window.removeEventListener('popstate', onPop)
      activeRef.current = false
      setTimeout(() => {
        if (!activeRef.current && window.history.state?.__overlay === key) window.history.back()
      }, 0)
    }
  }, [open])
}
