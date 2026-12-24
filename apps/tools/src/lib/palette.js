// Couleurs écrites en dur dans le JS (graphiques, globe, légendes), adaptées au thème.
// Kaizen = valeurs d'origine ; « Ciel doré » = équivalences ci-dessous ; « Bassin de koï » = celles de Ciel
// doré, transposées une à une (KOI_HEX, KOI_RGB).
// Le thème est lu une seule fois au démarrage : setTheme (ThemeContext) recharge la page.
// Dans une classe Tailwind : utiliser les jetons (danger, success, warn…) au lieu d'un #hex.

export const THEME_KEY = 'tools_theme'
export const THEMES = [
  { id: 'kaizen', label: 'Liquid Chrome', meta: '#000000' },
  { id: 'ciel', label: 'Ciel doré', meta: '#0A1620' },
  { id: 'koi', label: 'Bassin de koï', meta: '#071512' },
]

function savedTheme() {
  try {
    const id = localStorage.getItem(THEME_KEY)
    return THEMES.some(t => t.id === id) ? id : 'kaizen' // un ancien choix violet / cottagecore retombe sur Kaizen
  } catch { return 'kaizen' }
}

export const THEME = savedTheme()
export const CIEL = THEME === 'ciel'
export const KOI = THEME === 'koi'
document.documentElement.setAttribute('data-theme', THEME) // avant le premier rendu

// Ciel doré → Bassin de koï : l'or devient vermillon, les bleus pétrole deviennent des verts d'eau.
const KOI_HEX = {
  F2C078: '#FF7A4A', F4C27C: '#FF8A5C', '8CBAC4': '#7FC4AE', B98AA0: '#F29BB5', DB775E: '#F2647F', D6807A: '#F2849C',
  '8FB78C': '#9CCB5E', '5E9AA8': '#4FA58E', '8F86AB': '#B79BD0', '4A8296': '#3E8C77', E2B77E: '#F29BB5',
  '0A1620': '#071512', '10242F': '#0F2420', '17313F': '#18352E', '132F3E': '#12342D', '17394A': '#16443A', '2B5A6C': '#226253',
  '335A6B': '#2F5C50', '9DB0B2': '#A3B8AE', '5B7683': '#5F8377', A8593F: '#B34A2C', '7E3F33': '#8C3420', '7A3A34': '#8A2F4A',
  '5C3E3A': '#7A3524', '3C5449': '#2F5E38',
}
const KOI_RGB = {
  '140,186,196': '127,196,174', '242,192,120': '255,122,74', '132,122,160': '140,120,165', '201,112,108': '232,110,140',
  '190,82,62': '205,60,90', '205,140,70': '235,110,60', '104,148,104': '110,160,75', '62,124,140': '52,132,112',
  '92,130,172': '90,140,170', '226,166,80': '243,184,75', '219,119,94': '242,100,127', '143,183,140': '156,203,94',
}
const remplace = (css, hex, rgb) => css
  .replace(/#([0-9a-f]{6})/gi, (m, h) => hex[h.toUpperCase()] ?? m)
  .replace(/(rgba?\()(\d+), ?(\d+), ?(\d+)/g, (m, f, r, g, b) => (rgb[`${r},${g},${b}`] ? f + rgb[`${r},${g},${b}`] : m))
const versKoi = v => (typeof v === 'string' ? remplace(v, KOI_HEX, KOI_RGB) : Array.isArray(v) ? v.map(versKoi) : v)

/** Valeur selon le thème. Sans 3e valeur, « Bassin de koï » reprend celle de Ciel doré, transposée. */
export const selon = (kaizen, ciel, koi) => (CIEL ? ciel : KOI ? koi ?? versKoi(ciel) : kaizen)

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
  if (!CIEL && !KOI) return css
  const ciel = remplace(css, HEX, RGB)
  return KOI ? versKoi(ciel) : ciel
}
