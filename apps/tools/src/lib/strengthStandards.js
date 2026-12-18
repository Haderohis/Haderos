import { exerciseGuide, CATALOG } from './exerciseGuide'

// Charges moyennes (Sport) selon le poids de corps.
// Repères de charge de travail pour un pratiquant « moyen » (environ 1 à 2 ans de salle), homme,
// en multiple du poids de corps, pour le nombre de reps indiqué. Inspirés des tableaux de force
// courants (ratio 1RM / poids de corps) ramenés à une charge de série (~75 % du max).
// - ratio : charge = ratio × poids de corps (kg). perHand = charge par haltère.
// - bwReps : exercice au poids du corps → nombre de reps moyen (pas de charge).
// Le nom d'exercice étant libre, on retrouve la fiche par mots-clés (exerciseGuide).
const STANDARDS = {
  'Développé couché': { ratio: 0.75, reps: 8 },
  'Développé incliné': { ratio: 0.27, reps: 10, perHand: true },
  'Écarté': { ratio: 0.14, reps: 12, perHand: true },
  'Pompes': { bwReps: 20 },
  'Dips': { bwReps: 12 },
  'Tractions': { bwReps: 8 },
  'Tirage vertical': { ratio: 0.65, reps: 10 },
  'Rowing barre': { ratio: 0.6, reps: 10 },
  'Rowing haltère': { ratio: 0.3, reps: 10, perHand: true },
  'Tirage horizontal': { ratio: 0.65, reps: 10 },
  'Soulevé de terre': { ratio: 1.15, reps: 6 },
  'Développé militaire': { ratio: 0.45, reps: 8 },
  'Élévations latérales': { ratio: 0.1, reps: 12, perHand: true },
  'Oiseau': { ratio: 0.08, reps: 12, perHand: true },
  'Face pull': { ratio: 0.25, reps: 12 },
  'Shrugs': { ratio: 0.35, reps: 12, perHand: true },
  'Curl biceps': { ratio: 0.17, reps: 10, perHand: true },
  'Curl marteau': { ratio: 0.18, reps: 10, perHand: true },
  'Extension triceps': { ratio: 0.3, reps: 12 },
  'Squat': { ratio: 0.95, reps: 8 },
  'Presse à cuisses': { ratio: 1.8, reps: 10 },
  'Fentes': { ratio: 0.2, reps: 10, perHand: true },
  'Leg curl': { ratio: 0.45, reps: 12 },
  'Leg extension': { ratio: 0.55, reps: 12 },
  'Hip thrust': { ratio: 1.0, reps: 10 },
  'Mollets': { ratio: 1.0, reps: 15 },
  'Crunch': { bwReps: 20 },
  'Relevé de jambes': { bwReps: 12 },
}

// Exercices où l'écart homme / femme est plus faible (bas du corps)
const LOWER = new Set(['Squat', 'Presse à cuisses', 'Fentes', 'Leg curl', 'Leg extension', 'Hip thrust', 'Mollets', 'Soulevé de terre'])

export const LEVELS = [
  { id: 'debutant', label: 'Débutant', k: 0.6, kReps: 0.45 },
  { id: 'moyen', label: 'Moyen', k: 1, kReps: 1 },
  { id: 'avance', label: 'Avancé', k: 1.4, kReps: 1.6 },
]

export const SEXES = [{ id: 'h', label: 'Homme' }, { id: 'f', label: 'Femme' }]

// Réglages du profil sportif (gardés sur l'appareil)
const PREF_KEY = 'sport_profile'
export function loadSportProfile() {
  try { return { sex: 'h', level: 'moyen', ...JSON.parse(localStorage.getItem(PREF_KEY) || '{}') } } catch { return { sex: 'h', level: 'moyen' } }
}
export function saveSportProfile(p) {
  try { localStorage.setItem(PREF_KEY, JSON.stringify(p)) } catch { /* stockage plein ou bloqué */ }
}

// Arrondi à une charge qu'on trouve en salle : 1 kg pour les haltères légers, 2,5 kg sinon
function roundLoad(kg, perHand) {
  if (perHand && kg < 20) return Math.max(1, Math.round(kg))
  return Math.max(2.5, Math.round(kg / 2.5) * 2.5)
}

// Charge (ou reps) moyenne d'un exercice pour un poids de corps.
// → { kind: 'kg', value, reps, perHand } | { kind: 'reps', value } | null si pas de repère
export function averageLoad(name, muscle, type, bodyWeight, { sex = 'h', level = 'moyen' } = {}) {
  if (type === 'cardio' || !bodyWeight) return null
  const g = exerciseGuide(name, muscle, type)
  if (g.generic) return null
  const std = STANDARDS[g.name]
  if (!std) return null
  const lv = LEVELS.find(l => l.id === level) ?? LEVELS[1]
  const female = sex === 'f'
  if (std.bwReps) {
    const k = female ? (LOWER.has(g.name) ? 0.8 : 0.45) : 1
    return { kind: 'reps', value: Math.max(1, Math.round(std.bwReps * lv.kReps * k)), ref: g.name }
  }
  const k = female ? (LOWER.has(g.name) ? 0.7 : 0.55) : 1
  return { kind: 'kg', value: roundLoad(std.ratio * bodyWeight * lv.k * k, std.perHand), reps: std.reps, perHand: !!std.perHand, ref: g.name }
}

// Exercices « de base » (polyarticulaires) : placés en début de séance, 4 séries
const COMPOUND = new Set(['Développé couché', 'Développé incliné', 'Dips', 'Tractions', 'Rowing barre', 'Soulevé de terre', 'Développé militaire', 'Squat', 'Presse à cuisses', 'Hip thrust', 'Tirage vertical'])

// Parties du corps proposées par le générateur → muscles du catalogue
export const BODY_PARTS = [
  { id: 'pectoraux', label: 'Pectoraux', muscles: ['pectoraux'] },
  { id: 'dos', label: 'Dos', muscles: ['dos'] },
  { id: 'epaules', label: 'Épaules', muscles: ['epaules'] },
  { id: 'bras', label: 'Bras', muscles: ['biceps', 'triceps'] },
  { id: 'jambes', label: 'Jambes', muscles: ['jambes'] },
  { id: 'abdos', label: 'Abdos', muscles: ['abdos'] },
]

const TRICEPS_EXTRA = ['Dips'] // le catalogue range Dips dans les pectoraux, il travaille aussi les triceps

const shuffle = (arr) => {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// Génère une séance : `count` exercices répartis sur les muscles choisis, exercices de base d'abord.
// → [{ name, type, muscle, sets, reps, weight, avg }]
export function generateSession({ parts, count = 5, bodyWeight, sex, level, exclude = [] }) {
  const muscles = BODY_PARTS.filter(p => parts.includes(p.id)).flatMap(p => p.muscles)
  if (!muscles.length) return []
  const skip = new Set(exclude.map(n => n.toLowerCase()))
  const pools = muscles.map(m => {
    const list = CATALOG.filter(c => c.muscle === m)
    if (m === 'triceps') TRICEPS_EXTRA.forEach(n => { if (!muscles.includes('pectoraux')) list.push({ name: n, type: 'strength', muscle: 'triceps' }) })
    const ok = list.filter(c => !skip.has(c.name.toLowerCase()))
    // Alterne exercice de base et isolation pour varier la séance
    const compound = shuffle(ok.filter(c => COMPOUND.has(c.name)))
    const iso = shuffle(ok.filter(c => !COMPOUND.has(c.name)))
    const out = []
    for (let i = 0; i < Math.max(compound.length, iso.length); i++) {
      if (compound[i]) out.push(compound[i])
      if (iso[i]) out.push(iso[i])
    }
    return out
  })
  // Répartition à tour de rôle entre les muscles
  const picked = []
  const used = new Set()
  for (let round = 0; picked.length < count && round < 10; round++) {
    for (const pool of pools) {
      if (picked.length >= count) break
      const next = pool.find(c => !used.has(c.name))
      if (next) { used.add(next.name); picked.push(next) }
    }
  }
  picked.sort((a, b) => Number(COMPOUND.has(b.name)) - Number(COMPOUND.has(a.name)))
  return picked.map(c => {
    const avg = averageLoad(c.name, c.muscle, c.type, bodyWeight, { sex, level })
    const reps = avg?.kind === 'kg' ? avg.reps : avg?.kind === 'reps' ? avg.value : (c.name === 'Gainage' ? null : 12)
    return {
      name: c.name, type: c.type, muscle: c.muscle,
      sets: COMPOUND.has(c.name) ? 4 : 3,
      reps,
      weight: avg?.kind === 'kg' ? avg.value : null,
      avg,
    }
  })
}
