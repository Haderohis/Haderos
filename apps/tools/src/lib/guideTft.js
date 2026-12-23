import { cleanDesc, plain } from './guide'
import { shortId } from './ddragon'

// Logique du guide TFT : ce que le joueur a noté (composants, objets, augments) → objets faisables et compos.
// Aucun conseil inventé : les compos, leurs objets et leurs places viennent d'OP.GG. Le lien entre un augment
// et une compo vient du texte de l'augment (champions, traits, objets qu'il cite), pas d'un taux de victoire.

const COMPONENT_ORDER = ['BFSword', 'RecurveBow', 'NeedlesslyLargeRod', 'TearOfTheGoddess', 'ChainVest', 'NegatronCloak', 'GiantsBelt', 'SparringGloves', 'Spatula', 'FryingPan']
const orderOf = (id) => { const i = COMPONENT_ORDER.findIndex(c => id.endsWith(c)); return i < 0 ? 99 : i }
const nbsp = (s) => String(s ?? '').replace(/\u00a0/g, ' ')

// dd = noms et images de Riot (useDdragon) : tft-champion, tft-trait, tft-item, tft-augments
export function buildTft(data, dd) {
  const champs = dd?.['tft-champion'] ?? {}
  const traits = dd?.['tft-trait'] ?? {}
  const byName = new Map(data.items.filter(i => i.category === 'component').map(i => [i.name, i.apiName]))
  const items = {}
  for (const i of data.items) {
    items[i.apiName] = {
      id: i.apiName, name: nbsp(i.name), en: i.en, category: i.category, desc: cleanDesc(i.desc),
      url: dd?.['tft-item']?.[i.apiName.toLowerCase()]?.url,
      from: i.composition?.length ? i.composition.map(n => byName.get(n)) : null,
    }
  }
  for (const i of Object.values(items)) {
    // Un radiant remplit la place de sa version normale : les compos d'OP.GG ne citent que celle-ci
    if (i.category === 'radiant') i.base = items[i.id.replace(/_?Radiant$/, '')]?.id
    // Trait donné par un emblème (« Emblème de Rock »)
    if (i.category === 'emblem') i.trait = Object.entries(traits).find(([id, t]) => !/uniquetrait/.test(id) && plain(i.name).endsWith(plain(t.name)))?.[0]
  }
  const all = Object.values(items)
  const components = all.filter(i => i.category === 'component').sort((a, b) => orderOf(a.id) - orderOf(b.id))
  const recipes = all.filter(i => i.from?.length === 2 && i.from.every(Boolean))

  const decks = data.decks.map(d => {
    // Objets voulus, porteurs principaux d'abord
    const units = d.units.map(u => {
      const c = champs[u.key.toLowerCase()]
      return { id: u.key, name: c?.name ?? shortId(u.key), en: c?.en, stars: u.tier, rarity: (c?.cost ?? 1) - 1, core: !!u.isCore, items: u.items ?? [] }
    }).sort((a, b) => b.core - a.core)
    return {
      id: d.id, name: d.name, tier: d.tier, avg: d.stat.avgPlacement, top4: d.stat.top4Rate, win: d.stat.winRate, count: d.stat.compsCount, units,
      traits: Object.entries(d.traits).filter(([id, n]) => n > 1 && !/unique/i.test(id))
        .map(([id, n]) => ({ id, n, name: traits[shortId(id)]?.name ?? shortId(id), url: traits[shortId(id)]?.url })).sort((a, b) => b.n - a.n),
    }
  })

  // Ce que cite le texte d'un augment. Les noms de traits sont aussi des mots courants (« classique ») : casse exigée.
  const words = [
    ...Object.entries(champs).map(([id, c]) => ({ kind: 'champ', id, name: c.name })),
    ...Object.entries(traits).filter(([id]) => !/uniquetrait/.test(id)).map(([id, t]) => ({ kind: 'trait', id, name: t.name })),
    ...all.map(i => ({ kind: 'item', id: i.id, name: i.name })),
  ].filter(w => w.name).map(w => ({ ...w, name: nbsp(w.name), re: new RegExp(`(?<![\\p{L}\\d])${nbsp(w.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}\\d])`, 'u') }))
  const augments = {}
  for (const a of data.augments) {
    augments[a.id] = { id: a.id, name: nbsp(a.name), en: a.en, tier: a.tier, desc: cleanDesc(nbsp(a.desc)), url: dd?.['tft-augments']?.[a.id.toLowerCase()]?.url }
  }
  const cache = new Map()
  const citesOf = (id) => {
    if (!cache.has(id)) {
      const text = augments[id]?.desc ?? ''
      const seen = new Set()
      cache.set(id, words.filter(w => w.re.test(text) && !seen.has(w.kind + plain(w.name)) && seen.add(w.kind + plain(w.name))))
    }
    return cache.get(id)
  }

  const finished = all.filter(i => i.category !== 'component')
  return { items, components, recipes, finished, decks, augments, citesOf }
}

/** Objets faisables avec les composants notés ; used = nombre de compos du moment qui s'en servent */
export function craftable(guide, bag, deck) {
  const wanted = new Set(deck?.units.flatMap(u => u.items) ?? [])
  return guide.recipes
    .filter(({ from: [a, b] }) => (a === b ? bag[a] >= 2 : bag[a] >= 1 && bag[b] >= 1))
    .map(i => ({ ...i, wanted: wanted.has(i.id), used: guide.decks.filter(d => d.units.some(u => u.items.includes(i.id))).length }))
    .sort((a, b) => b.wanted - a.wanted || b.used - a.used || a.name.localeCompare(b.name, 'fr'))
}

/** Une compo face à ce que le joueur a : objets prêts (déjà faits ou faisables ENSEMBLE), et citations des augments */
export function fit(guide, deck, { bag, made, augments, carriers }) {
  const left = { ...bag }
  const pool = made.map(id => guide.items[id].base ?? id)
  const ready = new Set() // « unité:rang »
  let score = 0
  const slots = deck.units.flatMap(u => u.items.map((id, k) => ({ id, key: `${u.id}:${k}`, core: u.core })))
  // Deux passages : un objet déjà fait ne doit pas être refait avec les composants
  for (const s of slots) {
    const at = pool.indexOf(s.id)
    if (at < 0) continue
    pool.splice(at, 1); ready.add(s.key); score += s.core ? 1 : 0.5
  }
  for (const s of slots) {
    const from = guide.items[s.id]?.from
    if (ready.has(s.key) || from?.length !== 2) continue
    const [a, b] = from
    if (a === b ? !(left[a] >= 2) : !(left[a] >= 1 && left[b] >= 1)) continue
    left[a]--; left[b]--; ready.add(s.key); score += s.core ? 1 : 0.5
  }
  const reasons = new Map()
  for (const id of augments) {
    for (const c of guide.citesOf(id)) {
      const hit = c.kind === 'champ' ? deck.units.some(u => u.id.toLowerCase() === c.id)
        : c.kind === 'trait' ? deck.traits.some(t => shortId(t.id) === c.id && t.n >= 3)
          : guide.items[c.id].category !== 'component' && deck.units.some(u => u.items.includes(guide.items[c.id].base ?? c.id))
      if (hit) reasons.set(c.kind + c.id, c.name)
    }
  }
  // Artefacts, objets de soutien et emblèmes ne figurent pas dans les objets des compos d'OP.GG. On regarde donc
  // si la compo a un porteur d'objets parmi les champions qui portent le plus l'artefact, ou le trait de l'emblème.
  const extras = new Map()
  for (const id of new Set(made)) {
    const item = guide.items[id]
    if (item.category === 'emblem') {
      const t = !deck.units.some(u => u.items.includes(id)) && deck.traits.find(x => shortId(x.id) === item.trait && x.n >= 3)
      if (t) extras.set(id, `${item.name} (${t.n} ${t.name})`)
    } else if (carriers?.[id]) {
      const u = deck.units.find(x => x.items.length && carriers[id].includes(x.id))
      if (u) extras.set(id, `${item.name} sur ${u.name}`)
    }
  }
  return { deck, ready, slots: slots.length, reasons: [...reasons.values()], extras: [...extras.values()], score: score + reasons.size + extras.size }
}

export const rankDecks = (guide, mine) => guide.decks.map(d => fit(guide, d, mine)).sort((a, b) => b.score - a.score || a.deck.avg - b.deck.avg)
