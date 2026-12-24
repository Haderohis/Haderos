import { useSyncExternalStore } from 'react'

// Grand écran : même seuil que la variante Tailwind `pc:` (tailwind.config.js).
// Pour un simple changement de style, préférer `pc:` ; ce hook sert quand la structure change.
const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(min-width: 1024px)') : null
const subscribe = (cb) => { query?.addEventListener('change', cb); return () => query?.removeEventListener('change', cb) }
export const isPC = () => !!query?.matches
export const usePC = () => useSyncExternalStore(subscribe, isPC, () => false)
