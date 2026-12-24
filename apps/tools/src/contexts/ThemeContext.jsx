import { createContext, useContext, useEffect } from 'react'
import { THEME, THEMES, THEME_KEY } from '../lib/palette'

export { THEMES }

const ThemeContext = createContext(null)

// Les couleurs des graphiques sont calculées au chargement (lib/palette.js) : on recharge pour changer.
function setTheme(id) {
  if (id === THEME) return
  localStorage.setItem(THEME_KEY, id)
  window.location.reload()
}

const VALUE = { theme: THEME, dark: ['kaizen', 'ciel', 'koi'].includes(THEME), setTheme }

export function ThemeProvider({ children }) {
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEMES.find(t => t.id === THEME).meta)
  }, [])

  return <ThemeContext.Provider value={VALUE}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  return useContext(ThemeContext)
}
