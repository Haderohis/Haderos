import { PLACES } from '../data/valorantMaps'

// Du nom écrit dans une line-up (« A Default 2, rapide », « Bottom Mid », « CT »…) au point de la carte vue de dessus.

const parsePlace = (row) => {
  const [, names, x, y] = /^(.+) (\d+) (\d+)$/.exec(row)
  const [first, ...others] = names.split(',')
  const [, site, region] = /^(?:([ABC]) )?(.+)$/.exec(first)
  return { id: first, site: site ?? null, regions: [region.replace(/^Mid /, ''), ...others].map(r => r.toLowerCase()), x: x / 10, y: y / 10 }
}
const BY_MAP = Object.fromEntries(Object.entries(PLACES).map(([map, rows]) => [map, rows.split('\n').filter(Boolean).map(parsePlace)]))

export const placesOf = (map) => BY_MAP[map] ?? []

const SPAWNS = { ct: 'CT', spawn: 'CT', 'defender spawn': 'CT', t: 'Attacker Spawn', 'attacker spawn': 'Attacker Spawn', 'lower spawn': 'Attacker Spawn', 'upper spawn': 'Upper Spawn' }

// hint : site le plus probable quand le texte n'en donne pas (« Main » dans une line-up du site A)
export function placeOf(map, text, hint = null) {
  const places = placesOf(map)
  if (!text) return null
  const clean = text.replace(/( :|,|\().*/, '').split(/\/| et /)[0].replace(/ \d\b/g, '').replace(/^(Outside|Haunt:|Seize:) /, '').trim()
  const [, letter, rest] = /^([ABC](?![\wÀ-ÿ]))? ?(.*)$/.exec(clean)
  const name = rest.toLowerCase().replace(/ (one-way|plant|box|boxes)$/, '')
  const site = letter ?? hint
  const spawn = places.find(p => p.id === SPAWNS[name])
  if (spawn) return spawn
  const named = (n) => places.find(p => p.site === site && p.regions.includes(n)) ?? places.find(p => (!letter || !p.site) && p.regions.includes(n))
  const hit = named(name) ?? named(name.replace(/^mid /, '')) ?? named(name.split(' ')[0])
  if (hit) return hit
  if (letter) return places.find(p => p.id === `${letter} Site`) ?? null
  return name.startsWith('mid') ? places.find(p => p.id.includes('Mid')) ?? null : null
}
