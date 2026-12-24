import { useCallback, useEffect, useMemo, useState } from 'react'
import Pill from '../Pill'
import { ChampionIcon } from '../TftParts'
import { useDdragon } from '../../lib/ddragon'
import { useInfiniteList } from '../../hooks/useInfiniteList'
import { matches, plain, useCarriers, useGuide } from '../../lib/guide'
import { buildTft, craftable, fit, rankDecks } from '../../lib/guideTft'
import { dec, GuideFailed, GuideIcon, GuideLoading, GuideSheet, GuideSource, NOMIN, pct, SearchField, Section } from './GuideParts'

// Guide TFT : on note ses composants, objets et augments ; la page montre les objets faisables et les compos
// du moment qui s'en servent. Toujours plusieurs choix, jamais les adversaires (règles de Riot, voir CLAUDE.md).

const LINKS = [['OP.GG', 'https://op.gg/fr/tft/meta-trends/comps']]
const FILES = ['tft-champion', 'tft-trait', 'tft-item', 'tft-augments']
const TIERS = [['silver', 'Argent'], ['gold', 'Or'], ['prism', 'Prismatique']]
// Objets terminés, par sorte (demande utilisateur 2026-12-23 : artefacts et radiants)
const KINDS = [['core', 'Normaux'], ['artifact', 'Artefacts'], ['radiant', 'Radiants'], ['emblem', 'Emblèmes']]
const KIND_LABEL = { artifact: 'Artefact', radiant: 'Radiant', emblem: 'Emblème', support: 'Soutien' }
const NO_RECIPE_USE = ['artifact', 'support'] // absents des compos d'OP.GG : triés d'après leurs porteurs
const tierLabel = (t) => TIERS.find(x => x[0] === t)?.[1] ?? ''
const EMPTY = { bag: {}, made: [], augments: [], deck: null }
const GAME = 2 * 3600000 // au-delà de 2 h, c'est une autre partie : on repart de zéro
const both = (x) => (x.en && plain(x.en) !== plain(x.name) ? x.en : null)

// Partie en cours, gardée sur l'appareil (l'app peut être fermée par le téléphone pendant la game)
function useGame(goalId) {
  const key = `guide_tft_${goalId}`
  const [game, setGame] = useState(() => {
    try {
      const g = JSON.parse(localStorage.getItem(key) ?? 'null')
      return g && Date.now() - g.at < GAME ? { ...EMPTY, ...g } : EMPTY
    } catch { return EMPTY }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify({ ...game, at: Date.now() })) } catch { /* stockage refusé */ }
  }, [key, game])
  return [game, setGame]
}

export default function TftGuide({ goal }) {
  const { data, at, stale, failed, retry } = useGuide('action=tft')
  const dd = useDdragon(FILES)
  const guide = useMemo(() => (data && dd ? buildTft(data, dd) : null), [data, dd])
  if (failed) return <GuideFailed onRetry={retry} links={LINKS} />
  if (!guide) return <GuideLoading />
  const m = data.meta ?? {}
  return (
    <>
      <Board goal={goal} guide={guide} champions={dd['tft-champion']} />
      <GuideSource
        at={at} stale={stale} links={LINKS}
        text={`OP.GG · set ${data.set ?? '?'}, patch ${m.patch ?? '?'} · parties ${m.lobbyRank === 'PLATINUM+' ? 'Platine et plus' : 'classées'} des ${m.windowHours ?? 72} dernières heures`}
      />
    </>
  )
}

function Board({ goal, guide, champions }) {
  const [saved, setGame] = useGame(goal.id)
  const [sheet, setSheet] = useState(null) // { kind: 'items' | 'augments' } | { kind: 'item' | 'augment' | 'deck', id }
  const close = useCallback(() => setSheet(null), [])

  // Un identifiant noté avant un changement de patch peut ne plus exister
  const known = useMemo(() => ({
    bag: Object.fromEntries(guide.components.map(c => [c.id, saved.bag[c.id] ?? 0])),
    made: saved.made.filter(id => guide.items[id]),
    augments: saved.augments.filter(id => guide.augments[id]),
    deck: guide.decks.find(d => d.id === saved.deck) ?? null,
  }), [guide, saved])
  const carriers = useCarriers(known.made.filter(id => NO_RECIPE_USE.includes(guide.items[id].category)))
  const game = useMemo(() => ({ ...known, carriers }), [known, carriers])
  const update = (fn) => setGame(g => ({ ...g, ...fn(g) }))
  const addComponent = (id, n) => update(g => ({ bag: { ...g.bag, [id]: Math.max(0, (g.bag[id] ?? 0) + n) } }))
  const removeAt = (field, i) => update(g => ({ [field]: g[field].filter((_, k) => k !== i) }))
  const craft = (item) => update(g => {
    const bag = { ...g.bag }
    item.from.forEach(c => { bag[c]-- })
    return { bag, made: [...g.made, item.id] }
  })

  const bagList = guide.components.filter(c => game.bag[c.id] > 0)
  const items = useMemo(() => craftable(guide, game.bag, game.deck), [guide, game])
  const ranked = useMemo(() => rankDecks(guide, game), [guide, game])
  const others = useMemo(() => ranked.filter(r => r.deck.id !== game.deck?.id), [ranked, game.deck])
  const { shown, more, ref } = useInfiniteList(others)
  const empty = !bagList.length && !game.made.length && !game.augments.length
  const [allItems, setAllItems] = useState(false)

  return (
    <div className="contents pc:grid pc:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] pc:gap-6 pc:items-start">
      <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
      <Section
        title="Ma game"
        note="Touche un composant à chaque fois que tu en reçois un."
        right={(!empty || game.deck) && <button onClick={() => setGame(EMPTY)} className="h-9 px-3.5 shrink-0 rounded-full bg-soft border border-line text-[12px] font-semibold text-dark" style={NOMIN}>Nouvelle game</button>}
      >
        <div className="grid grid-cols-5 gap-2 mt-3">
          {guide.components.map(c => {
            const n = game.bag[c.id]
            return (
              <button key={c.id} onClick={() => addComponent(c.id, 1)} className={`relative aspect-square rounded-[14px] border flex items-center justify-center ${n ? 'border-line-strong bg-soft' : 'border-line bg-soft'}`} style={NOMIN} aria-label={`Ajouter ${c.name}${n ? ` (${n})` : ''}`} title={c.name}>
                <GuideIcon url={c.url} name={c.name} size={44} />
                {n > 0 && <span className="absolute -top-1.5 -right-1.5 min-w-[22px] h-[22px] px-1 rounded-full bg-primary text-on-primary text-[12px] font-semibold flex items-center justify-center">{n}</span>}
              </button>
            )
          })}
        </div>

        {bagList.length > 0 && (
          <div className="mt-3">
            <p className="text-[12px] text-muted mb-1.5">Composants · touche pour retirer</p>
            <div className="flex flex-wrap gap-1.5">
              {bagList.map(c => <Chip key={c.id} url={c.url} name={c.name} count={game.bag[c.id]} onClick={() => addComponent(c.id, -1)} label={`Retirer ${c.name}`} remove short />)}
            </div>
          </div>
        )}

        <Picked title="Objets terminés" add="Objet" onAdd={() => setSheet({ kind: 'items' })}>
          {game.made.map((id, i) => <Chip key={i} url={guide.items[id].url} name={guide.items[id].name} onClick={() => setSheet({ kind: 'item', id, made: i })} label={`Voir ${guide.items[id].name}`} />)}
        </Picked>
        <Picked title="Augments" add="Augment" onAdd={() => setSheet({ kind: 'augments' })}>
          {game.augments.map(id => <Chip key={id} url={guide.augments[id].url} name={guide.augments[id].name} onClick={() => setSheet({ kind: 'augment', id })} label={`Voir ${guide.augments[id].name}`} />)}
        </Picked>
      </Section>

      <Section title="Objets faisables" note={items.length ? 'Du plus utilisé au moins utilisé dans les compos du moment.' : 'Note au moins deux composants pour voir ce que tu peux faire.'}>
        {items.length > 0 && (
          <ul className="flex flex-col mt-2">
            {(allItems ? items : items.slice(0, 5)).map(i => (
              <li key={i.id} className="flex items-center gap-3 py-2">
                <button onClick={() => setSheet({ kind: 'item', id: i.id })} className="flex-1 min-w-0 flex items-center gap-3 text-left" style={NOMIN}>
                  <GuideIcon url={i.url} name={i.name} />
                  <span className="flex-1 min-w-0">
                    <span className="block text-[14px] font-semibold text-dark truncate">{i.name}</span>
                    <span className="flex items-center gap-1 text-[12px] text-muted">
                      {i.from.map((c, k) => <GuideIcon key={k} url={guide.items[c].url} name={guide.items[c].name} size={16} className="!rounded-[4px]" />)}
                      <span className="ml-1 truncate">{i.wanted ? <span className="text-aurora font-semibold">Dans ta compo</span> : i.used ? `${i.used} compo${i.used > 1 ? 's' : ''}` : 'Aucune compo du moment'}</span>
                    </span>
                  </span>
                </button>
                <button onClick={() => craft(i)} className="h-9 px-3.5 shrink-0 rounded-full bg-soft border border-line text-[12px] font-semibold text-dark" style={NOMIN} aria-label={`${i.name} : c’est fait`}>Fait</button>
              </li>
            ))}
          </ul>
        )}
        {items.length > 5 && (
          <button onClick={() => setAllItems(a => !a)} className="mt-2 h-10 w-full rounded-full bg-soft border border-line text-[13px] font-semibold text-dark" style={NOMIN}>
            {allItems ? 'Réduire' : `Voir tout (${items.length})`}
          </button>
        )}
      </Section>

      </div>

      {/* PC : les compos à droite */}
      <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
      {game.deck && (
        <>
          <p className="px-1 -mb-2 text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Ma compo</p>
          <DeckCard result={fit(guide, game.deck, game)} guide={guide} champions={champions} onOpen={() => setSheet({ kind: 'deck', id: game.deck.id })} />
        </>
      )}

      <div className="px-1 -mb-1">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">{game.deck ? 'Autres compos' : 'Compos possibles'}</p>
        <p className="text-[12px] text-muted mt-1 leading-snug">
          {empty ? 'Par place moyenne. Note ce que tu as pour les trier.' : 'D’abord celles qui utilisent tes objets et ce que citent tes augments, puis par place moyenne.'}
        </p>
      </div>
      <div className="flex flex-col gap-2">
        {shown.map(r => <DeckCard key={r.deck.id} result={r} guide={guide} champions={champions} onOpen={() => setSheet({ kind: 'deck', id: r.deck.id })} />)}
        {more && <div ref={ref} className="h-px" aria-hidden="true" />}
      </div>
      </div>

      {sheet?.kind === 'items' && (
        <Picker title="Objet terminé" list={guide.finished} filters={KINDS} kindOf={x => x.category} labelOf={x => KIND_LABEL[x.category]} example="Ex. Lame d’infini, Infinity Edge…" onClose={close} onPick={id => { update(g => ({ made: [...g.made, id] })); close() }} />
      )}
      {sheet?.kind === 'augments' && (
        <Picker title="Augment" list={Object.values(guide.augments).filter(a => !game.augments.includes(a.id))} filters={TIERS} kindOf={x => x.tier} labelOf={x => tierLabel(x.tier)} example="Ex. Diadème, Circlet…" onClose={close} onPick={id => { update(g => ({ augments: [...g.augments, id] })); close() }} />
      )}
      {sheet?.kind === 'item' && <ItemSheet item={guide.items[sheet.id]} guide={guide} champions={champions} onClose={close}
        onRemove={sheet.made == null ? null : () => { removeAt('made', sheet.made); close() }} />}
      {sheet?.kind === 'augment' && (
        <AugmentSheet augment={guide.augments[sheet.id]} cites={guide.citesOf(sheet.id)} onClose={close} onRemove={() => { update(g => ({ augments: g.augments.filter(x => x !== sheet.id) })); close() }} />
      )}
      {sheet?.kind === 'deck' && (
        <DeckSheet result={fit(guide, guide.decks.find(d => d.id === sheet.id), game)} guide={guide} champions={champions} pinned={game.deck?.id === sheet.id} onClose={close}
          onPin={() => { update(g => ({ deck: g.deck === sheet.id ? null : sheet.id })); close() }} />
      )}
    </div>
  )
}

// short : sans le nom (composants, déjà reconnaissables à leur icône)
function Chip({ url, name, count = 1, onClick, label, remove, short }) {
  return (
    <button onClick={onClick} className="h-9 pl-1.5 pr-3 max-w-full rounded-full bg-soft border border-line text-[12px] font-semibold text-dark flex items-center gap-1.5" style={NOMIN} aria-label={label}>
      <GuideIcon url={url} name={name} size={24} round />
      {!short && <span className="truncate">{name}</span>}
      {count > 1 && <span className="text-muted">×{count}</span>}
      {remove && <span className="text-muted" aria-hidden="true">×</span>}
    </button>
  )
}

function Picked({ title, add, onAdd, children }) {
  return (
    <div className="mt-3">
      <p className="text-[12px] text-muted mb-1.5">{title}</p>
      <div className="flex flex-wrap gap-1.5">
        {children}
        <button onClick={onAdd} className="h-9 px-3.5 rounded-full border border-dashed border-line-strong text-[12px] font-semibold text-dark" style={NOMIN}>+ {add}</button>
      </div>
    </div>
  )
}

// Recherche en français ou en anglais, sans accents ; les deux noms sont affichés (demande utilisateur 2026-12-23)
function Picker({ title, list, filters, kindOf, labelOf, example, onClose, onPick }) {
  const [q, setQ] = useState('')
  const [kind, setKind] = useState('all')
  const found = useMemo(() => {
    const p = plain(q)
    const starts = (x) => p && [x.name, x.en].some(n => plain(n).startsWith(p))
    return list.filter(x => (kind === 'all' || kindOf(x) === kind) && matches(q, x.name, x.en))
      .sort((a, b) => !!starts(b) - !!starts(a) || a.name.localeCompare(b.name, 'fr'))
  }, [list, q, kind]) // eslint-disable-line react-hooks/exhaustive-deps
  const { shown, more, ref } = useInfiniteList(found, 30)
  return (
    <GuideSheet title={title} subtitle="Cherche en français ou en anglais" onClose={onClose} fill>
      <SearchField value={q} onChange={setQ} placeholder={example} autoFocus />
      <div className="relative flex p-1 rounded-full bg-soft border border-line">
        <Pill className="inset-y-1 rounded-full bg-primary" />
        {[['all', 'Tous'], ...filters].map(([k, l]) => (
          <button key={k} data-on={kind === k} onClick={() => setKind(k)} className={`relative flex-auto h-8 px-1 rounded-full text-[12px] font-semibold ${kind === k ? 'text-on-primary' : 'text-muted'}`} style={NOMIN}>{l}</button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto -mx-2" style={{ minHeight: 0, flexShrink: 1 }}>
        {shown.map(x => (
          <button key={x.id} onClick={() => onPick(x.id)} className="w-full flex items-center gap-3 px-2 py-2 text-left" style={NOMIN}>
            <GuideIcon url={x.url} name={x.name} />
            <span className="flex-1 min-w-0">
              <span className="block text-[14px] font-semibold text-dark truncate">{x.name}</span>
              {both(x) && <span className="block text-[12px] text-muted truncate">{x.en}</span>}
            </span>
            {labelOf(x) && <span className="text-[11px] text-muted shrink-0">{labelOf(x)}</span>}
          </button>
        ))}
        {more && <div ref={ref} className="h-px" aria-hidden="true" />}
        {!found.length && <p className="px-2 py-4 text-[13px] text-muted">Rien ne correspond à « {q} ».</p>}
      </div>
    </GuideSheet>
  )
}

function DeckBadge({ tier }) {
  return <span className={`w-8 h-8 shrink-0 rounded-full flex items-center justify-center text-[13px] font-semibold ${tier === 'S' || tier === 'OP' ? 'bg-aurora text-black' : 'bg-soft border border-line text-dark'}`}>{tier ?? '–'}</span>
}

// Objets d'un porteur ; ceux qu'on a ou qu'on peut faire sont entourés
function UnitItems({ unit, guide, ready, size }) {
  return (
    <span className="flex gap-0.5">
      {unit.items.map((id, k) => {
        const on = ready.has(`${unit.id}:${k}`)
        return <GuideIcon key={k} url={guide.items[id]?.url} name={guide.items[id]?.name ?? '?'} size={size} className={`!rounded-[5px] ${on ? '!border-primary' : 'opacity-50'}`} />
      })}
    </span>
  )
}

function DeckCard({ result: { deck, ready, slots, reasons, extras }, guide, champions, onOpen }) {
  const core = deck.units.filter(u => u.core)
  const rest = deck.units.filter(u => !u.core)
  return (
    <button onClick={onOpen} className="w-full text-left rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3" style={{ minHeight: 0 }}>
      <span className="w-full flex items-center gap-3">
        <DeckBadge tier={deck.tier} />
        <span className="flex-1 min-w-0">
          <span className="block text-[15px] font-semibold text-dark truncate">{deck.name}</span>
          <span className="block text-[12px] text-muted truncate">Place moy. {dec(deck.avg)} · top 4 {pct(deck.top4)}</span>
        </span>
        {ready.size > 0 && <span className="shrink-0 text-[12px] font-semibold text-aurora">{ready.size}/{slots} objets</span>}
      </span>
      <span className="flex flex-wrap items-start gap-2">
        {core.map(u => (
          <span key={u.id} className="flex flex-col items-center gap-1">
            <ChampionIcon unit={{ id: u.id, rarity: u.rarity }} champions={champions} size={48} />
            <UnitItems unit={u} guide={guide} ready={ready} size={18} />
          </span>
        ))}
        {rest.map(u => <ChampionIcon key={u.id} unit={{ id: u.id, rarity: u.rarity }} champions={champions} size={32} />)}
      </span>
      {reasons.length > 0 && <span className="text-[12px] text-muted">Tes augments citent : <span className="text-dark font-semibold">{reasons.join(', ')}</span></span>}
      {extras.length > 0 && <span className="text-[12px] text-muted">Tes objets : <span className="text-dark font-semibold">{extras.join(', ')}</span></span>}
    </button>
  )
}

function DeckSheet({ result: { deck, ready }, guide, champions, pinned, onClose, onPin }) {
  const [unit, setUnit] = useState(null) // champion touché : son tableau s'ouvre par-dessus
  const closeUnit = useCallback(() => setUnit(null), [])
  return (
    <>
      <GuideSheet title={deck.name} subtitle={`Place moy. ${dec(deck.avg)} · top 4 ${pct(deck.top4)} · top 1 ${pct(deck.win)} · ${deck.count.toLocaleString('fr-FR')} parties`} icon={<DeckBadge tier={deck.tier} />} onClose={onClose}>
        <button onClick={onPin} className={`h-12 rounded-full text-[14px] font-semibold ${pinned ? 'bg-soft border border-line text-dark' : 'bg-primary text-on-primary'}`}>
          {pinned ? 'Ne plus suivre cette compo' : 'Suivre cette compo'}
        </button>
        {deck.traits.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {deck.traits.map(t => <span key={t.id} className="h-7 px-2.5 rounded-full bg-soft border border-line text-[12px] font-semibold text-dark flex items-center">{t.n} {t.name}</span>)}
          </div>
        )}
        <ul className="flex flex-col gap-3">
          {deck.units.map(u => (
            <li key={u.id}>
              <button onClick={() => setUnit(u)} className="w-full flex items-center gap-3 text-left" style={NOMIN} aria-label={`Meilleurs objets de ${u.name}`}>
                <ChampionIcon unit={{ id: u.id, rarity: u.rarity, tier: u.stars }} champions={champions} size={40} />
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-semibold text-dark truncate">{u.name}{both(u) && <span className="text-muted font-medium"> · {u.en}</span>}</span>
                  <span className="block text-[12px] text-muted">
                    {u.items.length ? u.items.map(id => guide.items[id]?.name ?? '?').join(', ') : 'Sans objet attitré'}
                  </span>
                </span>
                {u.items.length > 0 && <UnitItems unit={u} guide={guide} ready={ready} size={26} />}
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-muted" aria-hidden="true"><path d="M9 18l6-6-6-6" /></svg>
              </button>
            </li>
          ))}
        </ul>
      </GuideSheet>
      {unit && <UnitSheet unit={unit} guide={guide} champions={champions} onClose={closeUnit} />}
    </>
  )
}

// Tableau des objets d'un champion (demande utilisateur 2026-12-23) : place moyenne et top 4 du champion quand
// il porte l'objet, toutes compos confondues. Moins de MIN_GAMES parties : trop peu pour comparer, pas affiché.
const MIN_GAMES = 100
const COLUMNS = [['count', 'Joué'], ['avg', 'Place'], ['top4', 'Top 4']]

function UnitSheet({ unit, guide, champions, onClose }) {
  const { data, failed, retry } = useGuide(`action=tft-champ&id=${unit.id}`)
  const [kind, setKind] = useState('core')
  const [sort, setSort] = useState('avg')
  const rows = useMemo(() => [...(data?.items ?? []), ...(data?.radiants ?? [])]
    .map(r => ({ ...r, item: guide.items[r.id] }))
    .filter(r => r.item && r.count >= MIN_GAMES && (r.item.category === 'support' ? 'artifact' : r.item.category) === kind)
    .sort((a, b) => (sort === 'avg' ? a.avg - b.avg : b[sort] - a[sort])), [data, guide, kind, sort])
  const label = KINDS.find(k => k[0] === kind)[1].toLowerCase()
  const cols = { gridTemplateColumns: 'minmax(0, 1fr) 46px 46px 46px' }
  return (
    <GuideSheet title={unit.name} subtitle={[both(unit), 'Ses résultats avec chaque objet'].filter(Boolean).join(' · ')} icon={<ChampionIcon unit={{ id: unit.id, rarity: unit.rarity }} champions={champions} size={48} />} onClose={onClose} fill>
      <div className="relative flex p-1 rounded-full bg-soft border border-line">
        <Pill className="inset-y-1 rounded-full bg-primary" />
        {KINDS.map(([k, l]) => (
          <button key={k} data-on={kind === k} onClick={() => setKind(k)} className={`relative flex-auto h-8 px-1 rounded-full text-[12px] font-semibold ${kind === k ? 'text-on-primary' : 'text-muted'}`} style={NOMIN}>{l}</button>
        ))}
      </div>
      <div className="flex-1 overflow-y-auto" style={{ minHeight: 0, flexShrink: 1 }}>
        {!data ? (
          failed
            ? <button onClick={retry} className="h-11 w-full rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Indisponible, réessayer</button>
            : <p className="text-[13px] text-muted">Chargement…</p>
        ) : kind === 'radiant' && !data.radiants ? (
          <p className="text-[13px] text-muted">Les chiffres des radiants sont indisponibles pour le moment.</p>
        ) : !rows.length ? (
          <p className="text-[13px] text-muted">Pas assez de parties avec des {label} sur {unit.name} ({MIN_GAMES} au minimum).</p>
        ) : (
          <div role="table" aria-label={`Objets de ${unit.name}`}>
            <div role="row" className="sticky top-0 z-10 bg-elevated grid items-center gap-1 pb-1" style={cols}>
              <span role="columnheader" className="text-[12px] text-muted">Objet</span>
              {COLUMNS.map(([k, l]) => (
                <span key={k} role="columnheader" aria-sort={sort !== k ? 'none' : k === 'avg' ? 'ascending' : 'descending'}>
                  <button onClick={() => setSort(k)} className={`w-full h-9 text-right text-[12px] font-semibold ${sort === k ? 'text-dark underline underline-offset-4' : 'text-muted'}`} style={NOMIN} aria-label={`Trier par ${l}`}>{l}</button>
                </span>
              ))}
            </div>
            {rows.map(r => (
              <div key={r.id} role="row" className="grid items-center gap-1 py-1.5" style={cols}>
                <span role="cell" className="flex items-center gap-2.5 min-w-0">
                  <GuideIcon url={r.item.url} name={r.item.name} size={34} />
                  <span className="min-w-0">
                    <span className="block text-[13px] font-semibold text-dark leading-tight">{r.item.name}</span>
                    {unit.items.includes(r.id) && <span className="block text-[11px] font-semibold text-aurora w-fit">Dans cette compo</span>}
                  </span>
                </span>
                <span role="cell" className="text-right text-[12px] text-muted">{r.share < 0.01 ? '< 1 %' : pct(r.share)}</span>
                <span role="cell" className="text-right text-[13px] font-semibold text-dark">{dec(r.avg)}</span>
                <span role="cell" className="text-right text-[12px] text-muted">{pct(r.top4)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
      <p className="text-[11px] text-muted leading-snug">Toutes compos confondues, {MIN_GAMES} parties au minimum par objet. Touche une colonne pour trier.</p>
    </GuideSheet>
  )
}

function ItemSheet({ item, guide, champions, onClose, onRemove }) {
  const { data, failed } = useGuide(`action=tft-item&id=${item.id}`)
  return (
    <GuideSheet title={item.name} subtitle={[both(item), KIND_LABEL[item.category]].filter(Boolean).join(' · ')} icon={<GuideIcon url={item.url} name={item.name} size={48} />} onClose={onClose}>
      {item.from && <p className="text-[12px] text-muted">{item.from.map(c => guide.items[c].name).join(' + ')}</p>}
      <p className="text-[13px] text-dark leading-snug whitespace-pre-line">{item.desc}</p>
      <div>
        <p className="text-[12px] text-muted mb-1">Champions qui le portent le plus</p>
        {data ? (
          <ul className="flex flex-col">
            {data.slice(0, 6).map(c => (
              <li key={c.characterId} className="flex items-center gap-3 py-1.5">
                <ChampionIcon unit={{ id: c.characterId, rarity: (champions[c.characterId.toLowerCase()]?.cost ?? 1) - 1 }} champions={champions} size={34} />
                <span className="flex-1 min-w-0 truncate text-[14px] font-semibold text-dark">{champions[c.characterId.toLowerCase()]?.name ?? c.characterId}</span>
                <span className="text-[12px] text-muted">place moy. {dec(c.avgPlacement)} · top 4 {pct(c.top4Rate)}</span>
              </li>
            ))}
          </ul>
        ) : <p className="text-[13px] text-muted">{failed ? 'Indisponible pour le moment.' : 'Chargement…'}</p>}
      </div>
      {onRemove && <button onClick={onRemove} className="h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Retirer cet objet</button>}
    </GuideSheet>
  )
}

function AugmentSheet({ augment, cites, onClose, onRemove }) {
  return (
    <GuideSheet title={augment.name} subtitle={[both(augment), tierLabel(augment.tier)].filter(Boolean).join(' · ')} icon={<GuideIcon url={augment.url} name={augment.name} size={48} />} onClose={onClose}>
      <p className="text-[13px] text-dark leading-snug whitespace-pre-line">{augment.desc}</p>
      <p className="text-[12px] text-muted leading-snug">
        {cites.some(c => c.kind !== 'item' || !/_Component_/.test(c.id))
          ? <>Fait remonter les compos avec : <span className="text-dark font-semibold">{cites.filter(c => !/_Component_/.test(c.id)).map(c => c.name).join(', ')}</span></>
          : 'Il ne cite ni champion, ni trait, ni objet terminé : il ne change pas l’ordre des compos.'}
      </p>
      <button onClick={onRemove} className="h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Retirer cet augment</button>
    </GuideSheet>
  )
}
