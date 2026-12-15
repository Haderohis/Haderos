import { useLayoutEffect } from 'react'
import { useLocation } from 'react-router-dom'
import { scrollToTop } from '../lib/scroll'

// À chaque changement de page, on arrive en haut (sinon le navigateur garde la position précédente).
export default function ScrollToTop() {
  const { pathname } = useLocation()
  useLayoutEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    scrollToTop()
  }, [pathname])
  return null
}
