import { useNavigate, useLocation } from 'react-router-dom'
import { useAuth } from '../hooks/useAuth'
import { useProfile } from '../hooks/useProfile'
import { useState, useEffect, useLayoutEffect, useRef } from 'react'
import { useInstallPrompt, isStandalone, installPlatform } from '../lib/pwa'
import { useHiddenTabs } from '../lib/tabs'
import BottomSheet from './BottomSheet'
import Pill from './Pill'
import { EASE_OUT, reducedMotion } from '../lib/motion'
import { leaveOverlays } from '../hooks/useBackClose'
import { usePC } from '../hooks/usePC'

// Refonte en cours : on ne montre qu'une partie à la fois. Remettre un chemin
// ici pour faire réapparaître son entrée dans le menu (les routes restent actives).
const VISIBLE_PATHS = ['/', '/goals', '/calendar', '/photos', '/games', '/collection', '/health', '/sport', '/kitchen', '/impression-3d', '/langues']

export const NAV_ITEMS = [
  {
    path: '/',
    label: 'Accueil',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'}>
        <path d="M10 20v-6h4v6h5v-8h3L12 3 2 12h3v8z" />
      </svg>
    ),
  },
  {
    path: '/checklist',
    label: 'Checklist',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'}>
        <path d="M19 3H5a2 2 0 00-2 2v14a2 2 0 002 2h14a2 2 0 002-2V5a2 2 0 00-2-2zm-9 14l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
      </svg>
    ),
  },
  {
    path: '/expenses',
    label: 'Dépenses',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'}>
        <path d="M15 18.5c-2.51 0-4.68-1.42-5.76-3.5H15v-2H8.58c-.05-.33-.08-.66-.08-1s.03-.67.08-1H15V9H9.24C10.32 6.92 12.5 5.5 15 5.5c1.61 0 3.09.59 4.23 1.57L21 5.3C19.41 3.87 17.3 3 15 3c-3.92 0-7.24 2.51-8.48 6H3v2h3.06c-.04.33-.06.66-.06 1s.02.67.06 1H3v2h3.52C7.76 18.49 11.08 21 15 21c2.31 0 4.41-.87 6-2.3l-1.78-1.77A6.5 6.5 0 0115 18.5z" />
      </svg>
    ),
  },
  {
    path: '/collection',
    label: 'Collection',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'}>
        <path d="M20 2H8c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h12c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zm-2 5H10V5h8v2zm0 4H10V9h8v2zm-3 4H10v-2h5v2zM4 6H2v14c0 1.1.9 2 2 2h14v-2H4V6z" />
      </svg>
    ),
  },
  {
    path: '/calendar',
    label: 'Agenda',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'}>
        <path d="M20 3h-1V1h-2v2H7V1H5v2H4C2.9 3 2 3.9 2 5v16c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm0 18H4V8h16v13zM9 10H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2zm-8 4H7v2h2v-2zm4 0h-2v2h2v-2zm4 0h-2v2h2v-2z"/>
      </svg>
    ),
  },
  {
    path: '/photos',
    label: 'Photos',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="4" width="18" height="16" rx="3" /><circle cx="9" cy="10" r="2" fill={active ? 'rgb(var(--color-dark))' : 'none'} /><path d="M21 16l-5-5-9 9" />
      </svg>
    ),
  },
  {
    path: '/timeline',
    label: 'Timeline',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M6 3v18" /><circle cx="6" cy="7" r="2.2" fill={active ? 'rgb(var(--color-dark))' : 'none'} /><circle cx="6" cy="17" r="2.2" /><path d="M11 7h9M11 17h6" />
      </svg>
    ),
  },
  {
    path: '/games',
    label: 'Jeux',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3.5" y="3.5" width="17" height="17" rx="4" /><circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" /><circle cx="15.5" cy="15.5" r="1.2" /><circle cx="15.5" cy="8.5" r="1.2" /><circle cx="8.5" cy="15.5" r="1.2" />
      </svg>
    ),
  },
  {
    path: '/health',
    label: 'Santé',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M20.8 5.6a5.4 5.4 0 0 0-7.7 0L12 6.7l-1.1-1.1a5.4 5.4 0 0 0-7.7 7.7L12 22l8.8-8.7a5.4 5.4 0 0 0 0-7.7z" /><path d="M3.5 12.5H8l1.5-3 3 5.5 1.5-2.5h6.5" />
      </svg>
    ),
  },
  {
    path: '/sport',
    label: 'Sport',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'}>
        <path d="M20.57 14.86L22 13.43 20.57 12 17 15.57 8.43 7 12 3.43 10.57 2 9.14 3.43 7.71 2 5.57 4.14 4.14 2.71 2.71 4.14l1.43 1.43L2 7.71l1.43 1.43L2 10.57 3.43 12 7 8.43 15.57 17 12 20.57 13.43 22l1.43-1.43L16.29 22l2.14-2.14 1.43 1.43 1.43-1.43-1.43-1.43L22 16.29l-1.43-1.43z" />
      </svg>
    ),
  },
  {
    path: '/kitchen',
    label: 'Cuisine',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="5" y="2.5" width="14" height="19" rx="2.5" /><path d="M5 9.5h14" /><path d="M8.5 5.5v1.5M8.5 12.5v3" />
      </svg>
    ),
  },
  {
    path: '/impression-3d',
    label: 'Impression 3D',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <rect x="3" y="3" width="18" height="18" rx="3" /><path d="M3 8h18M12 8v3M10.5 11h3" /><path d="M8.5 17.5v-3h7v3M6.5 17.5h11" />
      </svg>
    ),
  },
  {
    path: '/langues',
    label: 'Langues',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'} strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 5.5h11M8.5 3v2.5M12 5.5c-.9 4.2-4 7.3-8 8.8M5.5 8.8c1.4 2.6 3.6 4.4 6.3 5.4" /><path d="M11.5 21l4.7-11 4.7 11M13.1 17.4h6.2" />
      </svg>
    ),
  },
  {
    path: '/goals',
    label: 'Objectifs',
    icon: (active) => (
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke={active ? 'rgb(var(--color-dark))' : 'rgb(var(--color-muted))'} strokeWidth="1.9" strokeLinecap="round">
        <circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1.2" fill="currentColor" />
      </svg>
    ),
  },
]

// Le menu se ferme pendant que la page change : chaque page a son menu, le nouveau reprend la fermeture en cours
const CLOSE_MS = 420
let closingSince = -Infinity

// Version PC : le même menu, toujours visible à gauche. Posé une seule fois dans App.jsx, hors des pages,
// il ne bouge pas quand on change d'onglet. Il réserve sa place avec --side (index.css « Version PC »).
const NO_MENU = ['/login', '/reset-password', '/withings', '/fitbit']
const noop = () => {}
export function Sidebar() {
  const pc = usePC()
  const { pathname } = useLocation()
  const { user, loading } = useAuth()
  const shown = pc && (loading || !!user) && !NO_MENU.includes(pathname)
  useLayoutEffect(() => {
    if (!shown) return
    document.documentElement.dataset.sidebar = ''
    return () => { delete document.documentElement.dataset.sidebar }
  }, [shown])
  return shown ? <Drawer open pinned onClose={noop} /> : null
}

export default function Drawer({ open, onClose, pinned = false }) {
  const panelRef = useRef(null)
  const scrimRef = useRef(null)
  const [picked, setPicked] = useState(null) // page touchée : la pastille y glisse avant que le menu se ferme
  const pickTimer = useRef(null)
  useEffect(() => () => clearTimeout(pickTimer.current), [])
  useEffect(() => { if (open) setPicked(null) }, [open])
  useLayoutEffect(() => {
    const elapsed = performance.now() - closingSince
    if (pinned || elapsed > CLOSE_MS || reducedMotion() || !panelRef.current?.animate) return
    const opts = { duration: CLOSE_MS, easing: EASE_OUT }
    panelRef.current.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-100%)' }], opts).currentTime = elapsed
    scrimRef.current.animate([{ opacity: 1 }, { opacity: 0 }], opts).currentTime = elapsed
  }, [])
  const navigate = useNavigate()
  const location = useLocation()
  const { user, signOut } = useAuth()
  const profile = useProfile(user)
  const { canInstall, install } = useInstallPrompt()
  const [installHelp, setInstallHelp] = useState(false)
  const { isHidden } = useHiddenTabs() // onglets masqués dans Réglages
  // Bouton visible partout sauf dans l'app installée : installation directe si le navigateur la propose, sinon mode d'emploi
  const showInstall = canInstall || !isStandalone()

  const firstName = profile?.first_name ?? ''
  const lastName = profile?.last_name ?? ''
  const displayName = profile?.display_name ?? user?.email ?? ''
  const initials = firstName && lastName
    ? `${firstName[0]}${lastName[0]}`.toUpperCase()
    : displayName?.slice(0, 2).toUpperCase() ?? '??'

  // Menu ouvert : la page derrière ne défile plus (fenêtre + conteneurs <main> qui défilent eux-mêmes, ex. accueil)
  useEffect(() => {
    if (!open || pinned) return
    const els = [document.documentElement, document.body, ...document.querySelectorAll('main')]
    const prev = els.map(el => [el.style.overflow, el.style.overscrollBehavior])
    els.forEach(el => { el.style.overflow = 'hidden'; el.style.overscrollBehavior = 'none' })
    return () => els.forEach((el, i) => { el.style.overflow = prev[i][0]; el.style.overscrollBehavior = prev[i][1] })
  }, [open])

  const isActive = (path) => location.pathname === path || (pinned && path !== '/' && location.pathname.startsWith(path + '/')) || (path === '/calendar' && (location.pathname === '/timeline' || location.pathname.startsWith('/travel')))

  const handleNav = (path) => {
    if (pinned) { if (location.pathname !== path) leaveOverlays(() => navigate(path)); return }
    clearTimeout(pickTimer.current)
    // `picked` reste en place : l'ancienne page est encore là 120 ms, la pastille y repartirait en arrière
    const go = () => { closingSince = performance.now(); onClose(); navigate(path) }
    if (isActive(path) || reducedMotion()) { go(); return }
    setPicked(path)
    pickTimer.current = setTimeout(go, 260)
  }

  const handleSignOut = async () => {
    await signOut()
    navigate('/login')
  }

  return (
    <>
      {/* Overlay */}
      {!pinned && <div
        ref={scrimRef}
        onClick={() => { clearTimeout(pickTimer.current); setPicked(null); onClose() }}
        onTouchMove={e => e.preventDefault()}
        className={`fixed inset-0 bg-scrim z-30 touch-none transition-opacity duration-[420ms] ease-app ${
          open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
      />}

      {/* Drawer */}
      <nav
        ref={panelRef}
        className={`fixed top-0 left-0 h-full w-[248px] z-40 overscroll-contain bg-base transition-transform duration-[420ms] ease-app ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="absolute -left-16 -top-4 w-72 h-72 rounded-full bg-[#c4b5fd] opacity-30 blur-3xl blob pointer-events-none" />
        <div className="absolute left-32 top-14 w-64 h-64 rounded-full bg-[#a5f3fc] opacity-20 blur-3xl blob pointer-events-none" />

        <div className="absolute inset-0 bg-base/90 border-r border-line flex flex-col">

          {/* Profil */}
          <div className="flex items-center gap-4 px-4 pt-10 pb-5">
            <div className="w-11 h-11 rounded-full bg-aurora flex items-center justify-center shrink-0">
              <span className="text-on-primary text-[16px] font-semibold tracking-tight">{initials}</span>
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-[15px] font-semibold tracking-tight text-dark leading-tight truncate">{firstName} {lastName}</p>
              <p className="text-[12px] text-muted leading-tight truncate">{displayName}</p>
            </div>
            <button onClick={() => { if (pinned) { handleNav('/settings'); return } onClose(); navigate('/settings') }} aria-label="Paramètres" className="shrink-0 w-6 h-6 flex items-center justify-center opacity-50">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="rgb(var(--color-muted))">
                <path d="M19.14 12.94c.04-.3.06-.61.06-.94s-.02-.64-.07-.94l2.03-1.58a.49.49 0 00.12-.61l-1.92-3.32a.488.488 0 00-.59-.22l-2.39.96a7.02 7.02 0 00-1.62-.94l-.36-2.54a.484.484 0 00-.48-.41h-3.84c-.24 0-.43.17-.47.41l-.36 2.54c-.59.24-1.13.57-1.62.94l-2.39-.96a.477.477 0 00-.59.22L2.74 8.87a.47.47 0 00.12.61l2.03 1.58c-.05.3-.07.62-.07.94s.02.64.07.94l-2.03 1.58a.47.47 0 00-.12.61l1.92 3.32c.12.22.37.29.59.22l2.39-.96c.5.38 1.03.7 1.62.94l.36 2.54c.05.24.24.41.48.41h3.84c.24 0 .44-.17.47-.41l.36-2.54c.59-.24 1.13-.56 1.62-.94l2.39.96c.22.08.47 0 .59-.22l1.92-3.32a.47.47 0 00-.12-.61l-2.01-1.58zM12 15.6c-1.98 0-3.6-1.62-3.6-3.6s1.62-3.6 3.6-3.6 3.6 1.62 3.6 3.6-1.62 3.6-3.6 3.6z" />
              </svg>
            </button>
          </div>

          <div className="mx-4 h-px bg-line" />

          {/* Navigation — scrollable */}
          <div className="relative flex-1 overflow-y-auto overscroll-contain px-3 pt-4 flex flex-col gap-1 min-h-0">
            <Pill axis="y" className="mx-3 rounded-full bg-soft" />
            {NAV_ITEMS.filter(({ path }) => VISIBLE_PATHS.includes(path) && !isHidden(path)).map(({ path, label, icon }, i) => {
              const active = picked ? picked === path : isActive(path)
              return (
                <button
                  key={path}
                  onClick={() => handleNav(path)}
                  data-on={active}
                  style={open && !pinned ? { animationDelay: `${60 + i * 40}ms` } : undefined}
                  className={`${open && !pinned ? 'menu-item ' : ''}relative flex items-center gap-2.5 w-full h-11 px-2.5 rounded-full shrink-0 transition-colors ${active ? '' : 'hover:bg-soft/50'}`}
                >
                  <div className="w-7 h-7 flex items-center justify-center shrink-0 overflow-hidden [&>svg]:w-[18px] [&>svg]:h-[18px]">
                    {icon(active)}
                  </div>
                  <span className={`text-[14px] flex-1 text-left ${active ? 'font-medium text-dark' : 'font-normal text-muted'}`}>
                    {label}
                  </span>
                  {active && <span className="w-1.5 h-1.5 rounded-full bg-aurora" />}
                </button>
              )
            })}
          </div>

          {/* Déconnexion — fixe en bas */}
          <div className="px-3 pb-4 pt-3 shrink-0 border-t border-line">
            {showInstall && (
              <button
                onClick={() => (canInstall ? install() : setInstallHelp(true))}
                className="flex items-center justify-center gap-2 w-full h-11 mb-2 bg-aurora rounded-full"
              >
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="rgb(var(--color-on-primary))" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M12 3v12" /><path d="M7 10l5 5 5-5" /><path d="M5 21h14" />
                </svg>
                <span className="text-[13px] font-semibold text-on-primary">Installer l'app</span>
              </button>
            )}
            <button
              onClick={handleSignOut}
              className="flex items-center justify-center gap-2 w-full h-11 border border-line bg-surface rounded-full hover:border-line-strong transition-colors"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-muted))">
                <path d="M17 7l-1.41 1.41L18.17 11H8v2h10.17l-2.58 2.58L17 17l5-5-5-5zM4 5h8V3H4c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h8v-2H4V5z" />
              </svg>
              <span className="text-[13px] font-medium text-muted">Se déconnecter</span>
            </button>
            <p className="text-center text-[11px] text-accent mt-3">HadeTools v0.1</p>
            <p className="text-center text-[11px] text-muted whitespace-nowrap">
              <a href="/confidentialite/" target="_blank" rel="noopener" className="inline-block py-2 underline">Confidentialité</a>
              <span className="mx-2">·</span>
              <a href="/conditions/" target="_blank" rel="noopener" className="inline-block py-2 underline">Conditions</a>
            </p>
          </div>
        </div>
      </nav>
      {installHelp && <InstallHelp onClose={() => setInstallHelp(false)} />}
    </>
  )
}

const INSTALL_STEPS = {
  'ios-safari': ['Touche le bouton Partager (le carré avec une flèche vers le haut), en bas de Safari.', 'Fais défiler et choisis « Sur l’écran d’accueil ».', 'Touche « Ajouter » : l’app apparaît sur ton écran d’accueil.'],
  'ios-other': ['Sur iPhone, l’installation passe par Safari : ouvre haderos.com/tools dans Safari.', 'Touche le bouton Partager, puis « Sur l’écran d’accueil ».', 'Touche « Ajouter ».'],
  samsung: ['Touche le menu ☰ en bas à droite de Samsung Internet.', 'Choisis « Ajouter la page à » puis « Écran d’accueil ».', 'Confirme avec « Ajouter ».'],
  firefox: ['Touche le menu ⋮ de Firefox.', 'Choisis « Installer » ou « Ajouter à l’écran d’accueil ».', 'Confirme.'],
  android: ['Touche le menu ⋮ en haut à droite de Chrome.', 'Choisis « Installer l’application » (ou « Ajouter à l’écran d’accueil »).', 'Confirme avec « Installer ».'],
  desktop: ['Dans Chrome ou Edge, clique sur l’icône d’installation à droite de la barre d’adresse.', 'Ou ouvre le menu ⋮ puis « Installer HadeTools ».', 'Sur téléphone, ouvre haderos.com/tools pour l’ajouter à l’écran d’accueil.'],
}

function InstallHelp({ onClose }) {
  const steps = INSTALL_STEPS[installPlatform()]
  return (
    <BottomSheet onClose={onClose}>
      <div>
        <p className="text-[20px] font-semibold tracking-tight text-dark">Installer l’app</p>
        <p className="text-[13px] text-muted mt-1">Ton navigateur ne propose pas l’installation en un clic. Ça se fait en trois gestes :</p>
      </div>
      <ol className="flex flex-col gap-2.5">
        {steps.map((t, i) => (
          <li key={i} className="flex items-start gap-3 rounded-[16px] bg-soft/60 border border-line p-3">
            <span className="w-7 h-7 shrink-0 rounded-full bg-aurora text-black text-[13px] font-bold flex items-center justify-center">{i + 1}</span>
            <span className="text-[14px] text-dark leading-snug pt-0.5">{t}</span>
          </li>
        ))}
      </ol>
      <button onClick={onClose} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold">J’ai compris</button>
    </BottomSheet>
  )
}
