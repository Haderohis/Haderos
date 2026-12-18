// Position des lieux de départ / d'arrivée des déplacements, pour les tracer sur le globe.
// Données embarquées (aucune requête extérieure) : geoPlaces.txt, tiré d'OurAirports (domaine public) :
//   « CDG,49.01,2.55 » = aéroport par code IATA ; « lisbon|38.78,-9.14 » = ville (nom anglais ou français).
// Chargé à la demande (~75 Ko compressé).

let cache = null
export function loadPlaces() {
  cache ??= import('./geoPlaces.txt?raw').then(({ default: txt }) => {
    const air = new Map(), city = new Map()
    for (const line of txt.split('\n')) {
      const bar = line.indexOf('|')
      if (bar > 0) { const [lat, lon] = line.slice(bar + 1).split(',').map(Number); city.set(line.slice(0, bar), [lon, lat]) }
      else { const [code, lat, lon] = line.split(','); air.set(code, [Number(lon), Number(lat)]) }
    }
    return { air, city }
  })
  return cache
}

const norm = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[-'’]/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

// « CDG Paris » → aéroport CDG ; « Lisbonne Oriente » → ville de Lisbonne ; sinon null
export function locate(places, text) {
  if (!places || !text) return null
  for (const m of text.matchAll(/\b[A-Z]{3}\b/g)) if (places.air.has(m[0])) return places.air.get(m[0])
  const words = norm(text).split(' ').filter(Boolean)
  for (let n = words.length; n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const k = words.slice(i, i + n).join(' ')
      if (n === 1 && k.length < 4) continue
      if (places.city.has(k)) return places.city.get(k)
    }
  }
  const code = text.trim().toUpperCase()
  return code.length === 3 ? places.air.get(code) ?? null : null
}

// Lignes [départ, arrivée] de tous les segments d'un voyage dont les deux lieux sont reconnus
export function tripRoutes(places, trip) {
  const out = []
  for (const j of trip.flights ?? []) for (const s of j.segments ?? []) {
    const a = locate(places, s.from), b = locate(places, s.to)
    if (a && b && (a[0] !== b[0] || a[1] !== b[1])) out.push([a, b])
  }
  return out
}
