// Position des lieux de départ / d'arrivée des déplacements, pour les tracer sur le globe.
// Données embarquées (aucune requête extérieure) : geoPlaces.txt, tiré d'OurAirports (domaine public) :
//   « CDG,49.01,2.55,FR » = aéroport par code IATA ; « lisbon|38.78,-9.14,PT » = ville (nom anglais ou français, plusieurs pays possibles).
// Chargé à la demande (~75 Ko compressé).

let cache = null
export function loadPlaces() {
  cache ??= import('./geoPlaces.txt?raw').then(({ default: txt }) => {
    const air = new Map(), city = new Map()
    for (const line of txt.split('\n')) {
      const bar = line.indexOf('|')
      if (bar > 0) {
        const [lat, lon, cc] = line.slice(bar + 1).split(',')
        const k = line.slice(0, bar)
        if (!city.has(k)) city.set(k, [])
        city.get(k).push({ at: [Number(lon), Number(lat)], cc })
      } else { const [code, lat, lon, cc] = line.split(','); air.set(code, { at: [Number(lon), Number(lat)], cc }) }
    }
    return { air, city }
  })
  return cache
}

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-'’]/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

// « CDG Paris » → aéroport CDG ; « Lisbonne Oriente » → ville de Lisbonne ; sinon null.
// countries : pays du voyage, préférés en cas d'homonymes ; strict = seulement dans ces pays
// (pour les activités : « Belém » à Lisbonne ne doit pas tomber au Brésil).
export function locate(places, text, countries = [], strict = false) {
  if (!places || !text) return null
  const ok = (cc) => !strict || countries.includes(cc)
  for (const m of text.matchAll(/\b[A-Z]{3}\b/g)) { const a = places.air.get(m[0]); if (a && ok(a.cc)) return a.at }
  const words = norm(text).split(' ').filter(Boolean)
  for (let n = words.length; n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const k = words.slice(i, i + n).join(' ')
      if (n === 1 && k.length < 4) continue
      const list = places.city.get(k)
      if (!list) continue
      const hit = list.find(c => countries.includes(c.cc)) ?? (strict ? null : list[0])
      if (hit) return hit.at
    }
  }
  const a = places.air.get(text.trim().toUpperCase())
  return a && ok(a.cc) ? a.at : null
}

// Lignes [départ, arrivée] de tous les segments d'un voyage dont les deux lieux sont reconnus
export function tripRoutes(places, trip) {
  const out = []
  for (const j of trip.flights ?? []) for (const s of j.segments ?? []) {
    const a = locate(places, s.from, trip.countries), b = locate(places, s.to, trip.countries)
    if (a && b && (a[0] !== b[0] || a[1] !== b[1])) out.push([a, b])
  }
  return out
}

// Ce que le globe montre : day = null → tous les déplacements du voyage ;
// un jour → ses segments de déplacement, ses trajets et ses activités (points)
export function tripGeo(places, trip, items, day) {
  const routes = [], points = []
  const cs = trip.countries ?? []
  const add = (from, to, strict = false) => {
    const a = locate(places, from, cs, strict), b = locate(places, to, cs, strict)
    if (a && b && (a[0] !== b[0] || a[1] !== b[1])) routes.push([a, b])
  }
  for (const j of trip.flights ?? []) for (const s of j.segments ?? []) if (!day || s.date === day) add(s.from, s.to)
  if (day) {
    for (const it of items) {
      if (it.day !== day) continue
      if (it.kind === 'trajet') add(it.place, it.to_place, true)
      else if (it.kind === 'activite') { const p = locate(places, it.place, cs, true) || locate(places, it.title, cs, true); if (p) points.push(p) }
    }
  }
  return { routes, points }
}
