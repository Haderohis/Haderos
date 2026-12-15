// Enregistrement du service worker + capture de l'invite d'installation (PWA).
import { useEffect, useState } from 'react'

let deferredPrompt = null
const listeners = new Set()
const notify = () => listeners.forEach((fn) => fn(!!deferredPrompt))

export function registerPWA() {
  if (typeof window === 'undefined') return
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault()
    deferredPrompt = e
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    notify()
  })
  // En dev, pas de service worker : il mettrait en cache les modules Vite.
  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { scope: import.meta.env.BASE_URL })
        .catch((err) => console.warn('Service worker non enregistré', err))
    })
  }
}

// App déjà lancée depuis l'écran d'accueil ?
export const isStandalone = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)

// Plateforme, pour les instructions d'installation manuelles (iPhone/iPad, Samsung Internet et Firefox
// n'envoient jamais beforeinstallprompt : il faut passer par le menu du navigateur).
export function installPlatform() {
  const ua = navigator.userAgent
  const ios = /iPhone|iPad|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  if (ios) return /CriOS|FxiOS|EdgiOS/.test(ua) ? 'ios-other' : 'ios-safari'
  if (/SamsungBrowser/.test(ua)) return 'samsung'
  if (/Firefox/.test(ua)) return 'firefox'
  if (/Android/.test(ua)) return 'android'
  return 'desktop'
}

// canInstall : true si le navigateur propose l'installation directe (Chrome/Edge Android et ordinateur).
export function useInstallPrompt() {
  const [canInstall, setCanInstall] = useState(!!deferredPrompt)
  useEffect(() => {
    listeners.add(setCanInstall)
    return () => listeners.delete(setCanInstall)
  }, [])
  const install = async () => {
    if (!deferredPrompt) return
    deferredPrompt.prompt()
    await deferredPrompt.userChoice.catch(() => null)
    deferredPrompt = null
    notify()
  }
  return { canInstall, install }
}
