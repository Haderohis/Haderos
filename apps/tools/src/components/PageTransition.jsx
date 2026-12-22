import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Routes, useLocation } from 'react-router-dom'
import { PAGE_EXIT, reducedMotion } from '../lib/motion'
import { scrollToTop } from '../lib/scroll'
import { AGENDA_TABS } from './AgendaSwitch'

const inAgenda = (path) => AGENDA_TABS.some(t => t.path === path)

// Remplace <Routes> : l'ancienne page s'efface (120 ms), puis la nouvelle entre. L'en-tête reste en
// place, seul son titre s'efface ; entre deux onglets de l'Agenda, le titre ne bouge pas non plus.
// Une page sans <main> met data-page sur son contenu.
export default function PageTransition({ children }) {
  const location = useLocation()
  const [shown, setShown] = useState(location)
  const root = useRef(null)
  const leaving = location.pathname !== shown.pathname

  useEffect(() => {
    if (!leaving) { setShown(location); return } // même page, autres paramètres (?from=…)
    if (reducedMotion() || !root.current) { setShown(location); return }
    const keepTitle = inAgenda(shown.pathname) && inAgenda(location.pathname)
    const outs = [...root.current.querySelectorAll(keepTitle ? 'main, [data-page]' : 'main, [data-page], header h1')]
      .map(el => el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: PAGE_EXIT, easing: 'ease-in', fill: 'forwards' }))
    const t = setTimeout(() => setShown(location), PAGE_EXIT)
    return () => { clearTimeout(t); outs.forEach(a => a.cancel()) }
  }, [location, leaving, shown.pathname])

  // On arrive en haut de la nouvelle page (sinon le navigateur garde la position précédente)
  useLayoutEffect(() => {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual'
    scrollToTop()
  }, [shown.pathname])

  return (
    <div ref={root}>
      <div key={shown.pathname} className="page-in">
        <Routes location={leaving ? shown : location}>{children}</Routes>
      </div>
    </div>
  )
}
