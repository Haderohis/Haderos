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

// true si le navigateur propose l'installation (Chrome/Edge Android et ordinateur).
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
