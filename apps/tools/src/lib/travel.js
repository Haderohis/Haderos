import countries from 'i18n-iso-countries'
import fr from 'i18n-iso-countries/langs/fr.json'
import { toDateStr } from './date'

countries.registerLocale(fr)

// Pays : codes ISO alpha-2, noms en français, drapeau emoji
const SHORT = { US: 'États-Unis', TZ: 'Tanzanie', CZ: 'Tchéquie', VA: 'Vatican', GB: 'Royaume-Uni' }
export const countryName = (code) => SHORT[code] ?? countries.getName(code, 'fr') ?? code
export const flag = (code) => code && code.length === 2
  ? String.fromCodePoint(...[...code.toUpperCase()].map(c => 0x1F1E6 + c.charCodeAt(0) - 65))
  : '🏳️'
// world-atlas identifie les pays par leur code numérique ISO (« 250 » = France)
export const numericToAlpha2 = (id) => countries.numericToAlpha2(id)

const norm = (s) => (s ?? '').toString().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export const ALL_COUNTRIES = Object.keys(countries.getNames('fr'))
  .map(code => ({ code, name: countryName(code), key: norm(countryName(code)) + ' ' + norm(countries.getName(code, 'en')) }))
  .sort((a, b) => a.name.localeCompare(b.name, 'fr'))
export function searchCountries(q) {
  const t = norm(q.trim())
  if (!t) return []
  return ALL_COUNTRIES.filter(c => c.key.includes(t) || c.code.toLowerCase() === t).slice(0, 8)
}

// Statut d'un voyage selon les dates
export const STATUS = {
  past: { label: 'Passé', color: '#B7A9F7' },
  current: { label: 'En cours', color: '#FF8A4C' },
  future: { label: 'À venir', color: '#7FD4F0' },
}
export function tripStatus(t, today = toDateStr(new Date())) {
  if (t.end_date < today) return 'past'
  if (t.start_date > today) return 'future'
  return 'current'
}

// Liste des jours (YYYY-MM-DD) d'un voyage, bornes incluses
export function tripDays(t) {
  const out = []
  const d = new Date(t.start_date + 'T12:00:00')
  const end = new Date(t.end_date + 'T12:00:00')
  while (d <= end && out.length < 400) { out.push(toDateStr(d)); d.setDate(d.getDate() + 1) }
  return out
}

export const daysBetween = (a, b) => Math.round((new Date(b + 'T12:00:00') - new Date(a + 'T12:00:00')) / 86400000)

const MONTHS_SHORT = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.']
export function fmtRange(a, b) {
  const [ya, ma, da] = a.split('-').map(Number)
  const [yb, mb, db] = b.split('-').map(Number)
  if (a === b) return `${da} ${MONTHS_SHORT[ma - 1]} ${ya}`
  if (ya === yb && ma === mb) return `${da} – ${db} ${MONTHS_SHORT[mb - 1]} ${yb}`
  if (ya === yb) return `${da} ${MONTHS_SHORT[ma - 1]} – ${db} ${MONTHS_SHORT[mb - 1]} ${yb}`
  return `${da} ${MONTHS_SHORT[ma - 1]} ${ya} – ${db} ${MONTHS_SHORT[mb - 1]} ${yb}`
}
export function fmtDayLong(ds) {
  return new Date(ds + 'T12:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
}

// Moyens de transport d'un trajet
export const MODES = [
  { key: 'marche', label: 'À pied' },
  { key: 'metro', label: 'Métro' },
  { key: 'bus', label: 'Bus' },
  { key: 'voiture', label: 'Voiture' },
  { key: 'taxi', label: 'Taxi' },
  { key: 'velo', label: 'Vélo' },
  { key: 'train', label: 'Train' },
  { key: 'avion', label: 'Avion' },
  { key: 'bateau', label: 'Bateau' },
]
export const MODE = Object.fromEntries(MODES.map(m => [m.key, m]))

export const ITEM_KINDS = {
  logement: { label: 'Logement', color: '#B7A9F7' },
  activite: { label: 'Activité', color: '#2EC4B6' },
  trajet: { label: 'Trajet', color: '#7FD4F0' },
}

// Éléments d'un jour : le logement qui couvre la nuit, puis activités et trajets triés par heure puis ordre d'ajout
export function itemsOfDay(items, ds) {
  const lodging = items.filter(i => i.kind === 'logement' && i.day <= ds && (i.end_day ?? i.day) >= ds)
  const rest = items.filter(i => i.kind !== 'logement' && i.day === ds).sort((a, b) => {
    if (a.time && b.time) return a.time.localeCompare(b.time) || a.position - b.position
    if (a.time || b.time) return a.time ? -1 : 1
    return a.position - b.position || String(a.created_at).localeCompare(String(b.created_at))
  })
  return { lodging, rest }
}
