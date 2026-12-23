// Utilitaires partagés par l'accueil et les écrans récap (sommeil, poids)

export function addDays(d, n) {
  const x = new Date(d)
  x.setDate(x.getDate() + n)
  return x
}

export function fmtDuration(min) {
  if (min == null) return null
  const h = Math.floor(min / 60)
  const m = min % 60
  return { h, m: String(m).padStart(2, '0') }
}

export function fmtTime(t) {
  if (!t) return '–'
  const [h, m] = t.split(':')
  return `${Number(h)}:${m}`
}

export function fmtKg(n, digits = 1) {
  return n.toLocaleString('fr-FR', { minimumFractionDigits: digits, maximumFractionDigits: digits })
}

export const fmtSteps = (n) => Math.round(n).toLocaleString('fr-FR')

// Couleur d'une nuit : ≥ 8 h dégradé aurore, 6 h – 8 h blanc, < 6 h « critique » (corail)
export function sleepTone(min) {
  if (min >= 8 * 60) return { text: 'text-aurora', bar: 'bg-aurora-v' }
  if (min >= 6 * 60) return { text: 'text-dark', bar: 'bg-primary' }
  return { text: 'text-[#FF5A5F]', bar: 'bg-[#FF5A5F]' }
}

export const avg = (arr) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : null)

