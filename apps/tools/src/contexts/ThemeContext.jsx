import { createContext, useContext, useEffect, useState } from 'react'

const ThemeContext = createContext(null)
const THEME_KEY = 'tools_theme'
// Choix du thème retiré de Paramètres pour le moment : tout le monde est sur Kaizen.
// L'ancien choix reste enregistré ; true + <ThemeSection /> dans Settings.jsx pour le remettre.
const THEME_CHOICE = false

export const THEMES = [
  { id: 'kaizen',      label: 'Kaizen',      preview: '245 245 247', dark: true },
  { id: 'violet',      label: 'Violet',      preview: '108 99 255' },
  { id: 'cottagecore', label: 'Cottagecore', preview: '163 98 82'  },
]

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(() => {
    if (!THEME_CHOICE) return 'kaizen'
    const saved = localStorage.getItem(THEME_KEY)
    return THEMES.some(t => t.id === saved) ? saved : 'kaizen'
  })

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    if (THEME_CHOICE) localStorage.setItem(THEME_KEY, theme)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', theme === 'kaizen' ? '#000000' : '#ffffff')
  }, [theme])

  return (
    <ThemeContext.Provider value={{ theme, setTheme: setThemeState }}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}
