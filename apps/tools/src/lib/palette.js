// Couleurs écrites en dur dans le JS (graphiques, globe, légendes), adaptées au thème.
// Kaizen = valeurs d'origine ; « Ciel doré » = équivalences ci-dessous.
// Le thème est lu une seule fois au démarrage : setTheme (ThemeContext) recharge la page.
// Dans une classe Tailwind : utiliser les jetons (danger, success, warn…) au lieu d'un #hex.

export const THEME_KEY = 'tools_theme'
export const THEMES = [
  { id: 'kaizen', label: 'Liquid Chrome', meta: '#000000' },
  { id: 'ciel', label: 'Ciel doré', meta: '#0A1620' },
]

function savedTheme() {
  try {
    const id = localStorage.getItem(THEME_KEY)
    return THEMES.some(t => t.id === id) ? id : 'kaizen' // un ancien choix violet / cottagecore retombe sur Kaizen
  } catch { return 'kaizen' }
}

export const THEME = savedTheme()
export const CIEL = THEME === 'ciel'
document.documentElement.setAttribute('data-theme', THEME) // avant le premier rendu

/** Valeur selon le thème */
export const selon = (kaizen, ciel) => (CIEL ? ciel : kaizen)

const OR = '#F2C078'
/** Dégradé aurore (bleu, lavande, rose, orange) : or uni dans « Ciel doré » */
export const AURORE = selon(['#7FD4F0', '#B7A9F7', '#F3A6C8', '#FF8A4C'], [OR, OR, OR, OR])

// Couleurs qui portent un sens (légendes, équipes, statuts) : elles restent différentes entre elles.
const HEX = {
  '7FD4F0': '#8CBAC4', B7A9F7: OR, F3A6C8: '#B98AA0', FF8A4C: '#DB775E', '9FD8F0': OR, F0508C: '#D6807A',
  FF5A5F: '#DB775E', EF4444: '#DB775E', FF6B5E: '#DB775E', FF6B3D: '#DB775E', '3FD68A': '#8FB78C', '3DBE5C': '#8FB78C',
  '2EC4B6': '#5E9AA8', A35BF5: '#8F86AB', FFC23D: OR,
  '1C1C1F': '#17313F', '0E0E10': '#10242F', '0B0B0D': '#0A1620', '3A3A40': '#335A6B', '1A1A1E': '#10242F', '050506': '#10242F',
  '8A8A93': '#9DB0B2', '5A5A66': '#5B7683',
  EE7538: '#DB775E', B96AE0: OR, '35AEBE': '#8CBAC4', '3F6BE8': '#4A8296',
}
const RGB = {
  '127,212,240': '140,186,196', '183,169,247': '242,192,120', '255,138,76': '242,192,120',
  '108,99,255': '132,122,160', '236,72,153': '201,112,108', '239,68,68': '190,82,62', '249,115,22': '205,140,70', '34,197,94': '104,148,104',
  '20,184,166': '62,124,140', '59,130,246': '92,130,172', '251,191,36': '226,166,80',
  '255,90,95': '219,119,94', '255,107,94': '219,119,94', '63,214,138': '143,183,140',
}

/** Couleur ou valeur CSS (#RRGGBB, #RRGGBBAA, rgba) dans le thème courant */
export function teinte(css) {
  if (!CIEL) return css
  return css
    .replace(/#([0-9a-f]{6})/gi, (m, h) => HEX[h.toUpperCase()] ?? m)
    .replace(/(rgba?\()(\d+), ?(\d+), ?(\d+)/g, (m, f, r, g, b) => (RGB[`${r},${g},${b}`] ? f + RGB[`${r},${g},${b}`] : m))
}
