import countries from 'i18n-iso-countries'
import fr from 'i18n-iso-countries/langs/fr.json'
import { toDateStr } from './date'
import { teinte } from './palette'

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
  past: { label: 'Passé', color: teinte('#B7A9F7') },
  current: { label: 'En cours', color: teinte('#FF8A4C') },
  future: { label: 'À venir', color: teinte('#7FD4F0') },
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
  logement: { label: 'Logement', color: teinte('#B7A9F7') },
  activite: { label: 'Activité', color: teinte('#2EC4B6') },
  trajet: { label: 'Trajet', color: teinte('#7FD4F0') },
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

// ─── Dates par pays (voyage dans plusieurs pays) ───────────────────────────

// Pays du jour : ceux dont les dates couvrent ce jour (tous si un seul pays ou dates non renseignées)
export function countriesOfDay(t, ds) {
  const cd = t.country_dates ?? {}
  if ((t.countries?.length ?? 0) < 2 || !Object.keys(cd).length) return t.countries ?? []
  return t.countries.filter(c => cd[c] && cd[c].start <= ds && cd[c].end >= ds)
}

// Répartit les jours du voyage entre les pays, dans l'ordre (proposition de départ)
export function splitDates(countries, start, end, existing = {}) {
  const days = tripDays({ start_date: start, end_date: end })
  const out = {}
  const n = countries.length
  countries.forEach((c, i) => {
    const e = existing[c]
    if (e && e.start >= start && e.end <= end && e.start <= e.end) { out[c] = e; return }
    const a = Math.floor(i * days.length / n), b = Math.max(a, Math.floor((i + 1) * days.length / n) - 1)
    out[c] = { start: days[Math.min(a, days.length - 1)], end: days[Math.min(b, days.length - 1)] }
  })
  return out
}

// ─── Vols ──────────────────────────────────────────────────────────────────

export const FLIGHT_LABELS = [
  { key: 'aller', label: 'Aller' },
  { key: 'retour', label: 'Retour' },
  { key: 'autre', label: 'Vol' },
]
export const flightLabel = (k) => FLIGHT_LABELS.find(f => f.key === k)?.label ?? 'Vol'
// Nom d'un trajet selon sa place (plus de choix manuel) : 1er = Aller, dernier = Retour, entre les deux = Correspondance
export const journeyLabel = (i, n) => (i === 0 ? 'aller' : i === n - 1 ? 'retour' : 'autre')
// Vols du milieu = correspondances entre les pays du voyage (les escales restent à l'intérieur d'un vol)
export const journeyTitle = (i, n) => (i === 0 ? 'Aller' : i === n - 1 ? 'Retour' : n > 3 ? `Correspondance ${i}` : 'Correspondance')

// Déplacements : chaque trajet (aller, retour, correspondance) a un mode. L'avion par défaut ;
// les autres modes sont prêts pour la suite (train, bus, voiture, bateau).
export const JOURNEY_MODES = [
  { key: 'avion', label: 'Avion', seg: 'Vol', stop: 'Escale', num: 'N° de vol (TP 433)' },
  { key: 'train', label: 'Train', seg: 'Train', stop: 'Changement', num: 'N° de train (TGV 6201)' },
  { key: 'bus', label: 'Bus', seg: 'Bus', stop: 'Changement', num: 'Compagnie, n° de ligne' },
  { key: 'voiture', label: 'Voiture', seg: 'Route', stop: 'Pause', num: 'Loueur, immatriculation' },
  { key: 'bateau', label: 'Bateau', seg: 'Traversée', stop: 'Escale', num: 'Compagnie, n° de traversée' },
]
export const journeyMode = (j) => JOURNEY_MODES.find(m => m.key === (j?.mode || 'avion')) ?? JOURNEY_MODES[0]

export const emptySegment = (date, from = '') => ({ from, to: '', date, dep: '', arr_date: date, arr: '', number: '' })

const toMin = (date, time) => (date && time ? Math.round(new Date(`${date}T${time}:00`).getTime() / 60000) : null)
export function fmtMinutes(m) {
  if (m == null || m < 0) return ''
  const h = Math.floor(m / 60), mm = m % 60
  return h ? `${h} h${mm ? ' ' + String(mm).padStart(2, '0') : ''}` : `${mm} min`
}
export const segmentDuration = (s) => { const a = toMin(s.date, s.dep), b = toMin(s.arr_date || s.date, s.arr); return a != null && b != null ? b - a : null }
export const layoverMinutes = (a, b) => { const x = toMin(a.arr_date || a.date, a.arr), y = toMin(b.date, b.dep); return x != null && y != null ? y - x : null }

// Segments des déplacements d'un jour, présentés comme des trajets dans la journée
export function flightItemsOfDay(t, ds) {
  const out = []
  const n = (t.flights ?? []).length
  ;(t.flights ?? []).forEach((j, ji) => j.segments.forEach((s, si) => {
    if (s.date !== ds || !(s.from || s.to || s.number)) return
    const d = segmentDuration(s)
    out.push({
      id: `flight-${ji}-${si}`, flight: true, kind: 'trajet', mode: j.mode || 'avion', docs: j.docs ?? [], date: s.date, day: ds, time: s.dep || null,
      title: [s.from, s.to].filter(Boolean).join(' → '), place: s.from, to_place: s.to,
      duration: fmtMinutes(d), note: [journeyTitle(ji, n), s.number].filter(Boolean).join(' · '), photos: [], position: -1,
    })
  }))
  return out
}
