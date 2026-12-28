import { VIDEOS } from '../data/valorantLineups'
import { MORE_VIDEOS } from '../data/valorantLineupsMore'
import { placeOf } from './valorantPlaces'

// Line-ups de Challenge Valorant (demande utilisateur 2026-12-28). Données et format : data/valorantLineups.js.

export const KINDS = {
  reco: 'Flèche de reco', choc: 'Flèche de choc', molly: 'Molly', flash: 'Flash', couteau: 'Couteau', smoke: 'Smoke',
  mur: 'Mur', ult: 'Ultime', setup: 'Setup', cage: 'Cage', grenade: 'Grenade',
}
export const SIDES = { a: 'Attaque', d: 'Défense' }

// Cartes refaites par Riot en 2026 : une vidéo d'avant peut être fausse (Lotus : seul le site A a changé, mars 2026)
const reworked = (map, site, year) => year < 2026 && (map === 'Breeze' || (map === 'Lotus' && (!site || site === 'A')))

const seconds = (t) => t.split(':').reduce((n, x) => n * 60 + Number(x), 0)
export const clock = (s) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
const siteOf = (zone) => /^([ABC])(?![\wÀ-ÿ])/.exec(zone)?.[1] ?? null

function parse(video) {
  const rows = video.lines.trim().split('\n').map(l => l.split('|'))
  return rows.flatMap(([t, map, side, kind, zone, from], i) => {
    if (map === '-') return []
    const start = seconds(t)
    const end = rows[i + 1] ? seconds(rows[i + 1][0]) : video.len ?? null
    const on = map || video.map, site = siteOf(zone)
    return [{
      key: `${video.id}-${start}`, video: video.id, by: video.by, year: video.year ?? null, agent: video.agent,
      map: on, side: side || null, kind: kind || video.kind || null, zone, from: from || null, start, end,
      spot: placeOf(on, zone), origin: placeOf(on, from, site), old: reworked(on, site, video.year),
    }]
  })
}

export const LINEUPS = [...VIDEOS, ...MORE_VIDEOS].flatMap(parse)
const sorted = (list) => [...new Set(list)].sort((a, b) => a.localeCompare(b, 'fr'))
export const AGENTS = sorted(LINEUPS.map(l => l.agent))
export const MAPS = sorted(LINEUPS.map(l => l.map))
export const mapsOf = (agent) => sorted(LINEUPS.filter(l => l.agent === agent).map(l => l.map))
export const lineupsFor = (agent, map) => LINEUPS.filter(l => l.agent === agent && l.map === map)
  .sort((a, b) => a.old - b.old || (b.year ?? 0) - (a.year ?? 0)) // les plus récentes d'abord

// Agent et carte ouverts en premier : le dernier choix, sinon les plus joués de l'historique qui ont des line-ups
const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9]/g, '')
const mostPlayed = (games, field, among) => {
  const count = new Map(among.map(x => [x, 0]))
  for (const g of games) { const hit = among.find(x => norm(x) === norm(g[field])); if (hit) count.set(hit, count.get(hit) + 1) }
  return [...count].sort((a, b) => b[1] - a[1])[0][0]
}
export function firstChoice(games, last) {
  const agent = AGENTS.includes(last?.agent) ? last.agent : mostPlayed(games, 'pick', AGENTS)
  const map = MAPS.includes(last?.map) ? last.map : mostPlayed(games, 'map', mapsOf(agent))
  return { agent, map }
}

// youtube-nocookie : pas de cookie de suivi tant que la vidéo n'est pas lancée
export const embedUrl = (l) => `https://www.youtube-nocookie.com/embed/${l.video}?${new URLSearchParams({
  start: l.start, ...(l.end ? { end: l.end } : null), autoplay: 1, playsinline: 1, rel: 0, hl: 'fr',
})}`
export const watchUrl = (l) => `https://www.youtube.com/watch?v=${l.video}&t=${l.start}s`
export const clipsUrl = (agent, map) => `https://tracker.gg/valorant/guides/clips?agent=${norm(agent)}&map=${norm(map)}`
