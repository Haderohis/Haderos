// Le mur d'étagères de l'utilisateur, en centimètres estimés d'après ses photos, déplié à plat.
// x = 0 : angle gauche ; x = WALL : angle droit ; au-delà, les deux retours. y = hauteur de la planche.
export const WALL = 431
const HALF = 13.1 // un montant dépasse toujours autant au-dessus qu'en dessous de sa planche

// Planches : hauteur, puis position des montants. Une planche va du premier au dernier montant, sans dépasser.
// Même écart (26) entre tous les niveaux : deux montants superposés se touchent toujours (demande utilisateur).
const ROWS = [
  { y: 68, posts: [-41, 62, 147, 196] },
  { y: 42, posts: [-41, 44] },
  { y: 42, posts: [76, 124, 174] },
  { y: 16, posts: [-28, 76, 174, 243] },
  { y: -10, posts: [-56, 34, 76] },
  { y: 42, posts: [196, 243, 307, 380] },
  { y: 68, posts: [243, 307, 415, 466, 506] },
  { y: 16, posts: [293, 364] },
]
export const PLANKS = ROWS.map(({ y, posts }) => ({ y, a: posts[0], b: posts[posts.length - 1] }))
export const POSTS = ROWS.flatMap(({ y, posts }) => posts.map(x => ({ x, y0: y - HALF, y1: y + HALF })))

// Cases : l'espace entre deux montants (l'angle gauche sépare aussi le retour du mur).
// Les identifiants sont enregistrés en base : ne pas les renommer.
const cell = (id, a, b, y, zone, level) => ({ id, a, b, y, zone, level })
const TOP = 'tout en haut', MID = 'au milieu', LOW = 'en bas', FLOOR = 'tout en bas'
const LR = 'Retour gauche', L = 'Mur à gauche', C = 'Mur au centre', R = 'Mur à droite', RR = 'Retour droit'
export const CELLS = [
  cell('l1', -41, 0, 68, LR, TOP), cell('l2', -41, 0, 42, LR, MID), cell('l3', -28, 0, 16, LR, LOW), cell('l4', -56, 0, -10, LR, FLOOR),
  cell('a1', 0, 62, 68, L, TOP), cell('a2', 62, 147, 68, L, TOP), cell('a3', 147, 196, 68, L, TOP),
  cell('b1', 0, 44, 42, L, MID), cell('b2', 76, 124, 42, L, MID), cell('b3', 124, 174, 42, L, MID),
  cell('c1', 0, 76, 16, L, LOW), cell('c2', 76, 174, 16, L, LOW),
  cell('d1', 0, 34, -10, L, FLOOR), cell('d2', 34, 76, -10, L, FLOOR),
  cell('e1', 196, 243, 42, C, MID), cell('e2', 174, 243, 16, C, LOW),
  cell('f1', 243, 307, 68, R, TOP), cell('f2', 307, 415, 68, R, TOP),
  cell('g1', 243, 307, 42, R, MID), cell('g2', 307, 380, 42, R, MID),
  cell('h1', 293, 364, 16, R, LOW),
  cell('r1', 415, 466, 68, RR, TOP), cell('r2', 466, 506, 68, RR, TOP),
]
export const CELL = Object.fromEntries(CELLS.map(c => [c.id, c]))

/** Cases encore présentes dans le dessin (une case retirée plus tard ne casse pas l'affichage) */
export const knownPlaces = (places) => (places ?? []).filter(id => CELL[id])

export function cellName(id) {
  const c = CELL[id]
  const row = CELLS.filter(o => o.zone === c.zone && o.level === c.level)
  const n = row.indexOf(c) + 1
  return `${c.zone}, ${c.level}${row.length > 1 ? `, ${n === 1 ? '1re' : `${n}e`} case` : ''}`
}

// ── Projection : les retours s'ouvrent légèrement vers nous
const EYE = 28
export function project(x, y) {
  const d = Math.max(-x, x - WALL, 0)
  const px = x < 0 ? x * 0.85 : x > WALL ? WALL + d * 0.85 : x
  return [px, -(EYE + (y - EYE) * (1 + d * 0.003))]
}

/** Points d'un rectangle du mur (coupé aux angles) : une chaîne par pan */
export function rect(a, b, y0, y1) {
  const cuts = [a, ...[0, WALL].filter(v => v > a && v < b), b]
  return cuts.slice(1).map((r, i) =>
    [[cuts[i], y1], [r, y1], [r, y0], [cuts[i], y0]].map(p => project(...p).map(n => n.toFixed(1)).join(',')).join(' '))
}

export const VIEW = { x: -53, y: -101, w: 555, h: 142 }
