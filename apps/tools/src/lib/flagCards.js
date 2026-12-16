// Cartes du jeu « Red flag ou Green flag ? » : situations originales écrites pour l'app.
// Format de flagCards.txt : « # Catégorie » puis une situation par ligne.
import RAW from './flagCards.txt?raw'

export const FLAG_CARDS = (() => {
  const out = []
  let cat = 'Divers'
  for (const raw of RAW.split(/\r?\n/)) {
    const line = raw.trim()
    if (!line) continue
    if (line.startsWith('#')) { cat = line.replace(/^#\s*/, ''); continue }
    out.push({ cat, text: line })
  }
  return out
})()

export const FLAG_CATEGORIES = [...new Set(FLAG_CARDS.map(c => c.cat))]
