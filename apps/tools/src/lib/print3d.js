import { toDateStr } from './date.js'

// Calculs de l'onglet Impression 3D. Rien de tout ça n'est stocké : le reste d'une bobine, la consommation
// et l'avancement des entretiens se déduisent des impressions, donc une impression modifiée ou supprimée corrige tout.

export const MATERIALS = ['PLA', 'PETG', 'ABS', 'ASA', 'TPU', 'PLA-CF', 'PETG-CF', 'PA-CF', 'PC', 'Support']
export const COLORS = [
  ['Noir', '#161616'], ['Blanc', '#FFFFFF'], ['Gris', '#8E9089'], ['Argent', '#C4C8CC'], ['Beige', '#E8D9BD'], ['Marron', '#7A4B2E'],
  ['Rouge', '#C8102E'], ['Orange', '#FF6A13'], ['Jaune', '#F7D117'], ['Vert', '#1E9E4A'], ['Vert clair', '#9BD770'], ['Cyan', '#19B5D1'],
  ['Bleu', '#1F4FD8'], ['Bleu nuit', '#1B2A56'], ['Violet', '#6B3FA0'], ['Rose', '#F28CB5'],
]

// Entretiens proposés pour la P1S et son AMS 2.
// Bambu Lab compte en semaines, mois et bobines (wiki, « P1 series Maintenance Recommendation », lu le 2026-12-23) :
// une bobine = 1 kg, et les heures sont une conversion à 150 h d'impression par mois. Les entretiens sans fréquence
// officielle pour ce matériel (plateau, engrenages, AMS 2) ont une valeur choisie par nous, notée « repère ».
export const DEFAULT_TASKS = [
  { key: 'plate', name: 'Laver le plateau', every_hours: 50, notes: 'Eau chaude et liquide vaisselle, sans toucher la surface ensuite. Repère : Bambu Lab ne donne pas de fréquence.' },
  { key: 'fans', name: 'Dépoussiérer les ventilateurs', every_hours: 40, notes: 'Buse, capot avant et ventilateur auxiliaire. Bambu Lab : chaque semaine.' },
  { key: 'carbon_rods', name: 'Nettoyer les tiges carbone (axe X)', every_hours: 150, every_days: 30, notes: 'Chiffon et alcool isopropylique, jamais de graisse. Bambu Lab : chaque mois, ou toutes les 5 bobines en ABS / ASA.' },
  { key: 'rods', name: 'Dépoussiérer les tiges lisses (axes Y et Z)', every_hours: 150, every_days: 30, notes: 'Bambu Lab : chaque mois, ou toutes les 5 bobines en ABS / ASA.' },
  { key: 'extruder', name: 'Nettoyer les engrenages de l’extrudeur', every_hours: 150, notes: 'Dès que de la poussière de filament se voit sur l’engrenage. Repère : pas de fréquence officielle pour la P1S.' },
  { key: 'cutter', name: 'Vérifier la lame de coupe', every_grams: 4000, notes: 'La remplacer si elle est émoussée. Bambu Lab : toutes les 3 à 5 bobines, 1 à 2 en filament chargé de fibres.' },
  { key: 'lead_screws', name: 'Nettoyer et graisser les vis de l’axe Z', every_hours: 450, every_days: 90, notes: 'Essuyer l’ancienne graisse, en remettre, puis monter et descendre le plateau. Bambu Lab : tous les 3 mois.' },
  { key: 'rust', name: 'Protéger les tiges lisses contre la rouille', every_hours: 450, every_days: 90, notes: 'Huile antirouille sur les axes Y et Z, pas sur les tiges carbone. Bambu Lab : tous les 3 mois.' },
  { key: 'ptfe', name: 'Vérifier les tubes PTFE vers l’extrudeur', every_grams: 10000, notes: 'Les remplacer s’ils sont usés. Bambu Lab : toutes les 10 bobines, 5 en filament abrasif.' },
  { key: 'filter', name: 'Changer le filtre à charbon', every_hours: 1440, notes: 'Bambu Lab (fiche X1) : 1440 h d’impression.' },
  { key: 'ams_dry', name: 'Contrôler le dessiccant de l’AMS 2', every_days: 30, notes: 'Le sécher ou le changer quand il est saturé. Repère : pas de fréquence officielle.' },
  { key: 'ams_ptfe', name: 'Vérifier les tubes PTFE de l’AMS 2', every_hours: 300, every_days: 60, notes: 'Bambu Lab (fiche du premier AMS) : tous les 2 mois.' },
]

const DAY = 86400000
const round1 = (n) => Math.round(n * 10) / 10
export const parseNum = (v) => { const n = parseFloat(String(v ?? '').replace(',', '.')); return Number.isFinite(n) ? n : null }
export const fmtGrams = (g) => (Math.abs(g) >= 1000 ? `${(g / 1000).toLocaleString('fr-FR', { maximumFractionDigits: 2 })} kg` : `${Math.round(g).toLocaleString('fr-FR')} g`)
export const fmtDuration = (min) => { const h = Math.floor(min / 60), m = Math.round(min % 60); return !h ? `${m} min` : m ? `${h} h ${String(m).padStart(2, '0')}` : `${h} h` }
export const fmtDate = (d) => new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' })
export const fmtDateYear = (d) => (new Date(d).getFullYear() === new Date().getFullYear() ? fmtDate(d) : new Date(d).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' }))
export const jobGrams = (job) => (job.filaments ?? []).reduce((a, f) => a + (Number(f.grams) || 0), 0)
export const spoolLabel = (s) => [s.material, s.finish].filter(Boolean).join(' ')

/**
 * Bobines identiques (même type, finition et couleur) ensemble, pour l'affichage seulement : [[bobine, …], …].
 * Dans un groupe : celles de l'AMS d'abord, puis la plus entamée.
 */
export function groupSpools(spools) {
  const groups = new Map()
  for (const s of spools) {
    const key = [s.material, s.finish ?? '', s.color].join('|').toLowerCase()
    groups.set(key, [...(groups.get(key) ?? []), s])
  }
  return [...groups.values()].map(g => g.sort((a, b) => (a.ams_slot ?? 9) - (b.ams_slot ?? 9) || a.left - b.left))
}

/** Grammes utilisés par bobine : Map(spool_id → g) */
export function usedBySpool(jobs) {
  const used = new Map()
  for (const j of jobs) for (const f of j.filaments ?? []) if (f.spool_id) used.set(f.spool_id, (used.get(f.spool_id) ?? 0) + (Number(f.grams) || 0))
  return used
}
export const withRemaining = (spools, jobs) => {
  const used = usedBySpool(jobs)
  return spools.map(s => ({ ...s, used: used.get(s.id) ?? 0, left: s.finished ? 0 : Math.max(0, round1(Number(s.start_grams) - (used.get(s.id) ?? 0))) }))
}
/** Bientôt vide : moins de 20 % de la bobine */
export const isLow = (s) => s.left > 0 && s.left < Number(s.spool_grams) * 0.2

const rgb = (c) => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16))
const distance = (a, b) => { const x = rgb(a), y = rgb(b); return Math.hypot(...x.map((v, i) => v - y[i])) }
/** Bobine la plus probable pour un filament du fichier : même type, couleur proche, celles de l'AMS d'abord. */
export function matchSpool(filament, spools) {
  const same = spools.filter(s => s.left > 0 && s.material.toUpperCase() === filament.material && distance(s.color, filament.color) < 90)
  const score = (s) => distance(s.color, filament.color) - (s.ams_slot ? 25 : 0)
  return same.sort((a, b) => score(a) - score(b) || a.left - b.left)[0] ?? null
}

/**
 * Filament d'une impression importée → bobines à débiter : [{ spool, grams }], [] si aucune ne convient.
 * `slot` : emplacement de l'AMS donné par Bambu Lab (0 = support externe, null = inconnu). La bobine qui y est rangée
 * dans l'app passe d'abord, sauf si son type ou sa couleur montre que l'app n'est pas à jour.
 * Bobine finie en cours de route : le surplus passe sur la suivante (`later`) du même type et de la même couleur.
 */
export function assignSpools({ slot, grams, ...f }, spools, later = spools) {
  const inSlot = slot > 0 && spools.find(s => s.left > 0 && s.ams_slot === slot && s.material.toUpperCase() === f.material && distance(s.color, f.color) < 140)
  const outside = slot === 0 && matchSpool(f, spools.filter(s => !s.ams_slot))
  const first = inSlot || outside || matchSpool(f, spools)
  if (!first) return []
  const parts = [{ spool: first, grams: Math.min(grams, first.left) }]
  let rest = round1(grams - parts[0].grams)
  while (rest > 0) {
    const next = matchSpool({ material: first.material.toUpperCase(), color: first.color }, later.filter(s => distance(s.color, first.color) < 40 && !parts.some(p => p.spool.id === s.id)))
    if (!next) { parts.at(-1).grams = round1(parts.at(-1).grams + rest); break } // plus de bobine : la dernière tombe à zéro
    parts.push({ spool: next, grams: Math.min(rest, next.left) })
    rest = round1(rest - parts.at(-1).grams)
  }
  return parts
}

/** Consommation de la période, par tranche et par couleur ou type. */
export function consumption(jobs, range, now = new Date()) {
  const buckets = []
  if (range === '1m') for (let i = 29; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i)
    buckets.push({ key: toDateStr(d), axis: String(d.getDate()), label: d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }), grams: 0 })
  } else for (let i = range === '1y' ? 11 : 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1)
    buckets.push({ key: toDateStr(d).slice(0, 7), axis: d.toLocaleDateString('fr-FR', { month: 'short' }).slice(0, 4), label: d.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' }), grams: 0 })
  }
  const at = new Map(buckets.map(b => [b.key, b]))
  const colors = new Map(), materials = new Map()
  let total = 0
  const add = (map, key, data, g) => { const row = map.get(key) ?? { key, ...data, grams: 0 }; row.grams += g; map.set(key, row) }
  for (const j of jobs) {
    const bucket = at.get(toDateStr(j.printed_at).slice(0, range === '1m' ? 10 : 7))
    if (!bucket) continue
    for (const f of j.filaments ?? []) {
      const g = Number(f.grams) || 0
      bucket.grams += g
      total += g
      const name = f.color_name || f.color
      add(colors, `${f.material}|${f.color}|${name}`, { label: name, sub: f.material, color: f.color }, g)
      add(materials, f.material, { label: f.material }, g)
    }
  }
  const sorted = (m) => [...m.values()].sort((a, b) => b.grams - a.grams)
  return { buckets, total, colors: sorted(colors), materials: sorted(materials) }
}

// Filament chargé de fibres : use la lame et les tubes deux fois plus vite (repères Bambu Lab)
const wear = (f) => (Number(f.grams) || 0) * (/-(CF|GF)\b/i.test(f.material ?? '') ? 2 : 1)

/** Rythme des 30 derniers jours, par jour (moins si le suivi est plus récent, 7 jours au minimum). */
export function pace(jobs, now = Date.now()) {
  const recent = jobs.filter(j => { const t = +new Date(j.printed_at); return t <= now && t > now - 30 * DAY })
  if (!recent.length) return { hours: 0, grams: 0 }
  const oldest = Math.min(...jobs.map(j => +new Date(j.printed_at)))
  const days = Math.min(30, Math.max(7, (now - oldest) / DAY))
  return {
    hours: recent.reduce((a, j) => a + j.duration_minutes / 60, 0) / days,
    grams: recent.reduce((a, j) => a + (j.filaments ?? []).reduce((b, f) => b + wear(f), 0), 0) / days,
  }
}

/** Début de la toute première impression, null sans impression. */
export const firstPrint = (jobs) => (jobs.length ? Math.min(...jobs.map(j => +new Date(j.printed_at) - j.duration_minutes * 60000)) : null)

/**
 * Où en est un entretien : part écoulée (1 = à faire), ce qui est fait et ce qui reste, date estimée au rythme actuel.
 * Jamais noté comme fait = compté depuis la première impression (historique importé compris).
 */
export function taskStatus(task, jobs, rhythm, now = Date.now()) {
  const last = [...(task.done_at ?? [])].sort((a, b) => new Date(b) - new Date(a))[0] ?? null
  const created = +new Date(task.created_at)
  const since = last ? +new Date(last) : Math.min(created, firstPrint(jobs) ?? created)
  let hours = 0, grams = 0
  for (const j of jobs) if (+new Date(j.printed_at) > since) { hours += j.duration_minutes / 60; for (const f of j.filaments ?? []) grams += wear(f) }
  const days = Math.max(0, (now - since) / DAY)
  const limits = [
    [hours, task.every_hours, rhythm.hours, (n, up = Math.ceil) => `${up(n)} h d’impression`],
    [grams, task.every_grams, rhythm.grams, (n) => `${fmtGrams(n)} de filament`],
    [days, task.every_days, 1, (n, up = Math.ceil) => `${up(n)} jour${up(n) > 1 ? 's' : ''}`],
  ].filter(l => l[1]).map(([done, every, perDay, text]) => {
    const left = Number(every) - done
    return { ratio: done / Number(every), done: text(done, Math.floor), left: text(Math.max(0, left)), inDays: left <= 0 ? 0 : perDay ? left / perDay : Infinity }
  })
  const ratio = Math.max(0, ...limits.map(l => l.ratio))
  const next = [...limits].sort((a, b) => a.inDays - b.inDays || b.ratio - a.ratio)[0] ?? null
  const most = [...limits].sort((a, b) => b.ratio - a.ratio)[0]
  return { last, since, ratio, due: ratio >= 1, done: most?.done, left: next?.left, date: next && next.inDays < 730 ? new Date(now + next.inDays * DAY) : null }
}
export const everyText = (t) => [
  t.every_hours && `${Number(t.every_hours)} h`, t.every_grams && fmtGrams(Number(t.every_grams)), t.every_days && `${t.every_days} jours`,
].filter(Boolean).join(' ou ')

/** Entretiens suivis, le plus avancé d'abord. */
export function careList(tasks, jobs, rhythm = pace(jobs)) {
  return tasks.filter(t => t.active)
    // premières listes créées avec 720 h, corrigé d'après la fiche de Bambu Lab
    .map(t => (t.key === 'filter' && Number(t.every_hours) === 720 ? { ...t, every_hours: 1440 } : t))
    .map(t => ({ ...t, status: taskStatus(t, jobs, rhythm) }))
    .sort((a, b) => b.status.ratio - a.status.ratio)
}
