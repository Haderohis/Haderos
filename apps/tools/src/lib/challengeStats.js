import { shortId } from './ddragon'
import { champName } from './tftChampions'

// Calculs de l'écran « Plus de stats » des challenges (components/ChallengeStats.jsx).
// Une ligne : { key, name, url, count, games, … } ; count = nombre affiché à droite et ordre du classement.

// keysOf(partie) → [clé] (répétée si jouée plusieurs fois dans la partie) ou [[clé, nombre]]
function tally(list, keysOf) {
  const rows = new Map()
  for (const g of list) {
    const seen = new Map()
    for (const k of keysOf(g)) {
      const [key, n] = Array.isArray(k) ? k : [k, 1]
      if (key) seen.set(key, (seen.get(key) ?? 0) + n)
    }
    for (const [key, n] of seen) {
      const r = rows.get(key) ?? { key, count: 0, games: 0, places: 0, top4: 0, wins: 0 }
      r.count += n; r.games++
      r.places += g.placement ?? 0
      if (g.placement <= 4) r.top4++
      if (g.result === 'win') r.wins++
      rows.set(key, r)
    }
  }
  return [...rows.values()]
}

const words = (id) => String(id).replace(/^(TFT\d*[a-z]?_|TFTSet\d+_|Set\d+_|DA_)(Item_)?/i, '').replace(/^\d+_/, '').replace(/\d+$/, '').replace(/_/g, ' ').replace(/([a-z])([A-Z])/g, '$1 $2')

// ── TFT ──
// Compo : « 6 DA_Arcanist19 » (trait principal importé de Riot) ou un nom écrit à la main (« Reroll Jinx »)
const traitOf = (comp) => /^\d+ (\S.*)$/.exec(comp?.trim() ?? '')?.[1] ?? null
const isUnique = (trait) => /unique/i.test(trait) // trait propre à un seul champion : ce n'est pas une compo

/** Nom lisible d'une compo : « 6 DA_Arcanist19 » → « 6 Arcaniste » */
export function compLabel(comp, traits) {
  const trait = traitOf(comp)
  if (!trait) return comp
  const name = traits?.[shortId(trait)]?.name ?? (/^(DA_|TFT|Set\d)/i.test(trait) ? words(trait) : trait)
  return `${/^\d+/.exec(comp.trim())[0]} ${name}`
}

const COMPONENT = /component|consumable|emptybag|_(BFSword|ChainVest|FryingPan|GiantsBelt|NeedlesslyLargeRod|NegatronCloak|RecurveBow|SparringGloves|Spatula|TearOfTheGoddess)$/i

export function tftDetails(list, { items = {}, traits = {}, champions = {} }) {
  const finish = (rows) => rows
    .map(r => ({ ...r, avg: r.places / r.games, top4Rate: Math.round((r.top4 / r.games) * 100) }))
    .sort((a, b) => b.count - a.count || a.avg - b.avg)
  // 6 ou 8 Arcanistes = la même compo
  const names = new Map()
  const comps = tally(list, g => {
    const comp = g.comp?.trim()
    if (!comp) return []
    const trait = traitOf(comp)
    if (trait && isUnique(trait)) return []
    // Regroupées par nom affiché : « 6 DA_Arcanist19 » (import) et « 6 Arcaniste » (repris à la main) = la même
    const hit = trait ? traits[shortId(trait)] : null
    const name = trait ? hit?.name ?? words(trait) : comp
    const key = `${trait ? 't:' : ''}${name.toLowerCase()}`
    if (!names.get(key)?.url) names.set(key, { name, url: hit?.url })
    return [key]
  }).map(r => ({ ...r, ...names.get(r.key) }))
  // Un champion posé deux fois dans la même partie compte une seule fois
  const champs = tally(list, g => [...new Set((g.units ?? []).map(u => u.id))])
    .map(r => ({ ...r, name: champions[r.key.toLowerCase()]?.name ?? words(champName(r.key)), url: champions[r.key.toLowerCase()]?.url }))
  const its = tally(list, g => (g.units ?? []).flatMap(u => u.items ?? []).filter(i => !COMPONENT.test(i)))
    .map(r => ({ ...r, name: items[r.key.toLowerCase()]?.name ?? words(r.key), url: items[r.key.toLowerCase()]?.url }))
  return {
    places: [1, 2, 3, 4, 5, 6, 7, 8].map(p => list.filter(g => g.placement === p).length),
    comps: finish(comps), champs: finish(champs), items: finish(its),
    imported: list.filter(g => g.units?.length).length,
  }
}

// ── LoL / Valorant (ranked_games ; objets et armes dans la colonne details) ──
export function rankedDetails(def, list, { items = {}, champions = {} }) {
  const finish = (rows) => rows
    .map(r => ({ ...r, winRate: Math.round((r.wins / r.games) * 100) }))
    .sort((a, b) => b.count - a.count || b.wins - a.wins)
  const typed = new Map() // garde la première écriture du nom (« ahri » et « Ahri » = le même)
  const byName = (field) => tally(list, g => {
    const v = g[field]?.trim()
    if (!v) return []
    if (!typed.has(v.toLowerCase())) typed.set(v.toLowerCase(), v)
    return [v.toLowerCase()]
  }).map(r => ({ ...r, name: typed.get(r.key) }))
  return {
    picks: finish(byName('pick').map(r => ({ ...r, name: champions[r.key]?.name ?? r.name, url: champions[r.key]?.url }))),
    roles: finish(tally(list, g => [g.role]).map(r => ({ ...r, name: def.roles?.find(x => x.key === r.key)?.label ?? r.key }))),
    maps: finish(byName('map')),
    items: finish(tally(list, g => (g.details?.items ?? []).map(String).filter(i => items[i]?.final ?? true))
      .map(r => ({ ...r, name: items[r.key]?.name ?? `Objet ${r.key}`, url: items[r.key]?.url }))),
    weapons: finish(tally(list, g => (g.details?.weapons ?? []).map(w => [w.name, w.kills])).map(r => ({ ...r, name: r.key }))),
    withItems: list.filter(g => g.details?.items?.length).length,
    withWeapons: list.filter(g => g.details?.weapons?.length).length,
  }
}
