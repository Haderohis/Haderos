import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTheme } from '../contexts/ThemeContext'
import BottomSheet from './BottomSheet'
import EmptyState from './EmptyState'
import AnimatedNumber from './AnimatedNumber'
import {
  DEFAULT_JPY_EUR, MAX_DEX, RARITY_LABEL, cardImage, fetchOtherCards, slotCard, dexLabel, fmtEur, fmtYen, useJpyRate, usePokemonData, usePrices,
} from '../lib/pokemon'
import chromeLiquide from '../assets/chrome-liquide.jpg'

// Objectif « Master Set Pokémon » (kind = 'pokemon_master_set') : une carte japonaise (AR, SAR ou V full art) par Pokémon.
// Tout est dans goals.config (pas de table) :
//   slots: { [dex]: { card: id TCGdex | null, owned: bool, price, currency: 'EUR'|'JPY', offer: { price, currency } | null, place: texte (lieu où la carte a été vue) | null } }
//   jpy_rate: taux ¥ → € saisi à la main (sinon taux BCE du jour, sinon DEFAULT_JPY_EUR)

const CORAL = '#FF5A5F'
const GREEN = '#3FD68A'
const NOMIN = { minWidth: 0, minHeight: 0 }
const PAGE = 16 // 4 × 4 par page de classeur

// Poké Ball dans le style des icônes du thème (comme TftIcon) : trait en dégradé aurore,
// moitié haute pleine, bouton central évidé
export function PokeballIcon({ size = 44 }) {
  const id = `pkb-${size}`
  return (
    <div className="shrink-0 rounded-full bg-surface border border-line flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#7FD4F0" /><stop offset="0.5" stopColor="#F3A6C8" /><stop offset="1" stopColor="#FF8A4C" />
          </linearGradient>
          <mask id={`${id}-m`}>
            <rect width="24" height="24" fill="#fff" />
            <circle cx="12" cy="12" r="4.4" fill="#000" />
          </mask>
        </defs>
        <path d="M2.6 11.1a9.5 9.5 0 0 1 18.8 0z" fill={`url(#${id})`} mask={`url(#${id}-m)`} />
        <circle cx="12" cy="12" r="9.5" stroke={`url(#${id})`} strokeWidth="1.8" />
        <path d="M2.5 12h5.6M15.9 12h5.6" stroke={`url(#${id})`} strokeWidth="1.8" />
        <circle cx="12" cy="12" r="2.9" stroke={`url(#${id})`} strokeWidth="1.8" />
      </svg>
    </div>
  )
}

export function pokemonProgress(goal) {
  const slots = goal.config?.slots ?? {}
  const vals = Object.values(slots)
  return {
    owned: vals.filter(s => s.owned).length,
    chosen: vals.filter(s => s.card).length,
  }
}

const toEur = (price, currency, rate) => (price == null || price === '' ? null : currency === 'JPY' ? Number(price) * rate : Number(price))

// Sauvegarde de la config : état local immédiat + écriture groupée (0,4 s).
// Attention : une requête Supabase ne part que si on l'attend (await / .then) ; sans ça rien n'était enregistré.
// On force aussi l'écriture en quittant la page ou en passant l'app en arrière-plan.
function useGoalConfig(goal) {
  const [config, setConfig] = useState(goal.config ?? {})
  const [saveError, setSaveError] = useState(false)
  const timer = useRef(null)
  const latest = useRef(config)
  const dirty = useRef(false)

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    timer.current = null
    if (!dirty.current) return
    dirty.current = false
    supabase.from('goals').update({ config: latest.current }).eq('id', goal.id)
      .then(({ error }) => {
        if (error) { dirty.current = true; setSaveError(true); console.warn('Objectif non enregistré', error) }
        else setSaveError(false)
      })
  }, [goal.id])

  const update = useCallback((fn) => {
    const next = fn(latest.current)
    latest.current = next
    dirty.current = true
    setConfig(next)
    clearTimeout(timer.current)
    timer.current = setTimeout(flush, 400)
  }, [flush])

  useEffect(() => {
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [flush])
  return [config, update, saveError]
}

export default function PokemonMasterSet({ goal, onGoalChange, onDeleted }) {
  const { theme } = useTheme()
  const data = usePokemonData()
  const [config, update, saveError] = useGoalConfig(goal)
  const [tab, setTab] = useState(() => localStorage.getItem('pkm_tab') ?? 'binder')
  const [open, setOpen] = useState(null) // dex ouvert dans la feuille
  const [settings, setSettings] = useState(false)
  const live = useJpyRate()
  const rate = config.jpy_rate ?? live?.rate ?? DEFAULT_JPY_EUR
  const slots = config.slots ?? {}
  const p = pokemonProgress({ config })

  const setSlot = (dex, patch) => update(c => {
    const cur = c.slots?.[dex] ?? {}
    const next = { ...cur, ...patch }
    const s = { ...(c.slots ?? {}) }
    if (!next.card && !next.owned) delete s[dex]
    else s[dex] = next
    return { ...c, slots: s }
  })

  const switchTab = (t) => { setTab(t); localStorage.setItem('pkm_tab', t); window.scrollTo(0, 0) }

  return (
    <>
      <section
        className={`relative rounded-[24px] overflow-hidden border border-line bg-surface ${theme === 'kaizen' ? 'bg-cover bg-center' : ''}`}
        style={theme === 'kaizen' ? { backgroundImage: `url(${chromeLiquide})` } : undefined}
      >
        {theme === 'kaizen' && <div className="absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/20" />}
        <div className="relative p-5 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Master Set · cartes japonaises</p>
            <button onClick={() => setSettings(true)} className="w-9 h-9 -mr-1 rounded-full bg-black/30 border border-line flex items-center justify-center text-dark" style={NOMIN} aria-label="Réglages de l'objectif">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></svg>
            </button>
          </div>
          <p className="leading-none mt-1">
            <span className="text-[56px] font-semibold tracking-tight text-dark"><AnimatedNumber value={p.owned} /></span>
            <span className="text-[18px] text-muted font-medium ml-1.5">/ {MAX_DEX} cartes</span>
          </p>
          <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden">
            <div className="bar-fill h-full rounded-full bg-aurora" style={{ width: `${Math.max(0.6, (p.owned / MAX_DEX) * 100)}%` }} />
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            <Chip>{p.chosen} carte{p.chosen > 1 ? 's' : ''} choisie{p.chosen > 1 ? 's' : ''}</Chip>
            {data && <Chip>{Object.keys(data.byDex).length} Pokémon ont une carte</Chip>}
          </div>
        </div>
      </section>

      {saveError && (
        <p className="text-[12px] text-[#FF5A5F] px-1 -mb-1">Tes changements n’ont pas pu être enregistrés. Vérifie ta connexion : on réessaie au prochain changement.</p>
      )}
      <div className="flex p-1 rounded-full bg-surface border border-line" role="tablist">
        {[['binder', 'Classeur'], ['guide', 'Guide d’achat']].map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => switchTab(k)}
            className={`flex-1 h-9 rounded-full text-[13px] font-medium ${tab === k ? 'bg-primary text-on-primary' : 'text-muted'}`}>{l}</button>
        ))}
      </div>

      {!data ? (
        <div className="h-[320px] rounded-[24px] bg-surface border border-line animate-pulse" />
      ) : tab === 'binder' ? (
        <Binder data={data} slots={slots} onOpen={setOpen} />
      ) : (
        <Guide data={data} slots={slots} rate={rate} live={live} manualRate={config.jpy_rate}
          onRate={(r) => update(c => ({ ...c, jpy_rate: r }))}
          onSlot={setSlot} onOpen={setOpen} />
      )}

      {open != null && data && (
        <SlotSheet dex={open} data={data} slot={slots[open] ?? {}} rate={rate}
          onClose={() => setOpen(null)}
          onSave={(patch) => { setSlot(open, patch); setOpen(null) }} />
      )}
      {settings && (
        <PokemonSettings goal={goal} onClose={() => setSettings(false)} onSaved={() => { setSettings(false); onGoalChange() }} onDeleted={onDeleted} />
      )}
    </>
  )
}

function Chip({ children }) {
  return <span className="h-7 px-3 rounded-full bg-black/30 border border-line-strong text-[12px] text-dark flex items-center">{children}</span>
}

// ── Classeur ────────────────────────────────────────────────────────────────

const FILTERS = [
  ['all', 'Tout'],
  ['todo', 'À choisir'],
  ['missing', 'Manquantes'],
  ['owned', 'Possédées'],
]

function Binder({ data, slots, onOpen }) {
  const [filter, setFilter] = useState('all')
  const [q, setQ] = useState('')
  const all = useMemo(() => Array.from({ length: MAX_DEX }, (_, i) => i + 1), [])
  const query = q.trim().toLowerCase()
  const list = all.filter(dex => {
    const s = slots[dex]
    if (filter === 'todo' && (s?.card || !data.byDex[dex])) return false
    if (filter === 'missing' && !(s?.card && !s.owned)) return false
    if (filter === 'owned' && !s?.owned) return false
    if (query && !(String(dex).includes(query.replace('#', '')) || (data.names[dex] ?? '').toLowerCase().includes(query))) return false
    return true
  })
  const paged = filter === 'all' && !query
  const pages = []
  if (paged) for (let i = 0; i < list.length; i += PAGE) pages.push(list.slice(i, i + PAGE))

  return (
    <>
      <div className="sticky top-[84px] z-20 flex flex-col gap-2">
        <div className="flex items-center gap-2 bg-elevated border border-line-strong rounded-full pl-4 pr-3 h-11 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-accent))" className="shrink-0"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" /></svg>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Nom ou numéro" className="flex-1 min-w-0 bg-transparent text-[14px] text-dark placeholder:text-accent outline-none" />
        </div>
        <div className="flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
          {FILTERS.map(([k, l]) => (
            <button key={k} onClick={() => setFilter(k)} style={NOMIN}
              className={`shrink-0 h-8 px-3 rounded-full text-[12px] font-semibold border ${filter === k ? 'bg-primary text-on-primary border-transparent' : 'bg-elevated text-muted border-line-strong'}`}>{l}</button>
          ))}
        </div>
      </div>

      {list.length === 0 ? (
        <EmptyState kicker="Classeur" title="Aucune case" subtitle={query ? 'Aucun Pokémon ne correspond.' : 'Rien dans ce filtre pour le moment.'} />
      ) : paged ? (
        pages.map((pg, i) => (
          <section key={i} className="rounded-[24px] bg-surface border border-line p-3" style={{ contentVisibility: 'auto', containIntrinsicSize: '0 560px' }}>
            <p className="text-[11px] text-muted mb-2 px-1">Page {i + 1} · {dexLabel(pg[0])} – {dexLabel(pg[pg.length - 1])}</p>
            <div className="grid grid-cols-4 gap-2">
              {pg.map(dex => <Slot key={dex} dex={dex} data={data} slot={slots[dex]} onOpen={onOpen} />)}
            </div>
          </section>
        ))
      ) : (
        <section className="rounded-[24px] bg-surface border border-line p-3">
          <p className="text-[11px] text-muted mb-2 px-1">{list.length} case{list.length > 1 ? 's' : ''}</p>
          <div className="grid grid-cols-4 gap-2">
            {list.map(dex => <Slot key={dex} dex={dex} data={data} slot={slots[dex]} onOpen={onOpen} />)}
          </div>
        </section>
      )}
    </>
  )
}

function CardFace({ card, name, className = '', dim = false }) {
  const [broken, setBroken] = useState(false)
  const src = cardImage(card)
  if (src && !broken) {
    return <img src={src} alt={name} loading="lazy" onError={() => setBroken(true)} className={`w-full h-full object-cover ${dim ? 'grayscale opacity-40' : ''} ${className}`} />
  }
  // Image absente sur TCGdex (fréquent pour les sets japonais récents)
  return (
    <div className={`w-full h-full flex flex-col items-center justify-center gap-0.5 p-1 text-center bg-gradient-to-b from-soft to-elevated ${dim ? 'opacity-60' : ''} ${className}`}>
      <span className="text-[9px] leading-tight text-dark font-semibold line-clamp-2">{card.ja}</span>
      <span className="text-[8px] text-muted">{card.set} {card.num}</span>
    </div>
  )
}

function RarityBadge({ r, className = '' }) {
  const style = r === 'SAR' ? 'bg-aurora text-black' : r === 'V' ? 'bg-white text-black' : 'bg-black/70 text-white border border-white/20'
  return <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold tracking-wide ${style} ${className}`}>{RARITY_LABEL[r] ?? r}</span>
}

function Slot({ dex, data, slot, onOpen }) {
  const card = slotCard(slot, data)
  const hasAr = !!data.byDex[dex]
  const name = data.names[dex] ?? dexLabel(dex)
  return (
    <button onClick={() => onOpen(dex)} className="flex flex-col gap-1 min-w-0 text-left" style={NOMIN} aria-label={`${dexLabel(dex)} ${name}`}>
      <div className={`relative w-full aspect-[63/88] rounded-[8px] overflow-hidden ${card ? 'border border-line' : 'border border-dashed border-line-strong'} ${!card && !hasAr ? 'opacity-40' : ''}`}>
        {card ? (
          <CardFace card={card} name={name} dim={!slot.owned} />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center gap-1">
            <span className="text-[11px] font-semibold text-muted">{dexLabel(dex)}</span>
            {hasAr && <span className="text-[9px] text-accent">{data.byDex[dex].length} carte{data.byDex[dex].length > 1 ? 's' : ''}</span>}
          </div>
        )}
        {slot?.owned && (
          <span className="absolute top-1 right-1 w-4 h-4 rounded-full bg-aurora flex items-center justify-center">
            <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
          </span>
        )}
      </div>
      <span className="text-[10px] leading-tight text-dark truncate w-full">{name}</span>
    </button>
  )
}

// ── Feuille d'une case : choix de la carte, possédée, prix payé ─────────────

function SlotSheet({ dex, data, slot, rate, onClose, onSave }) {
  const listed = data.byDex[dex] ?? []
  // Autres cartes (françaises) : chargées à la demande, pour une carte absente de la liste japonaise
  const [others, setOthers] = useState(slot.custom ? [slot.custom] : [])
  const [loadingOthers, setLoadingOthers] = useState(false)
  const [othersLoaded, setOthersLoaded] = useState(false)
  const [kind, setKind] = useState(slot.custom ? 'FR' : 'all')
  const all = [...listed, ...others]
  const kinds = [...new Set(all.map(c => c.r))]
  const options = kind === 'all' ? all : all.filter(c => c.r === kind)
  const prices = usePrices(slot.owned ? [] : options.slice(0, 40).map(c => c.id))
  const showOthers = async () => {
    setLoadingOthers(true)
    const list = await fetchOtherCards(dex)
    setOthers(prev => [...prev, ...list.filter(c => !prev.some(p => p.id === c.id))])
    setLoadingOthers(false)
    setOthersLoaded(true)
    setKind('FR')
  }
  // Aucune carte japonaise pour ce Pokémon : on montre directement les cartes françaises
  useEffect(() => { if (!listed.length) showOthers() }, []) // eslint-disable-line react-hooks/exhaustive-deps
  const [card, setCard] = useState(slot.card ?? null)
  const [owned, setOwned] = useState(!!slot.owned)
  const name = data.names[dex] ?? dexLabel(dex)

  return (
    <BottomSheet onClose={onClose}>
      <div>
        <p className="text-[12px] text-muted">{dexLabel(dex)}</p>
        <p className="text-[20px] font-semibold tracking-tight text-dark">{name}</p>
      </div>
      {all.length === 0 && !othersLoaded ? (
        <p className="text-[13px] text-muted text-center py-6">Recherche des cartes françaises…</p>
      ) : all.length === 0 ? (
        <EmptyState size="sm" kicker="Pas encore de carte" title="Aucune AR, SAR ou V full art" subtitle="Aucune de ces cartes japonaises n’existe encore pour ce Pokémon. Tu peux choisir une carte française ci-dessous." />
      ) : (
        <>
          <p className="text-[12px] text-muted -mb-1">Choisis la carte à mettre dans le classeur</p>
          {(kinds.length > 1 || !othersLoaded) && (
            <div className="flex gap-2 overflow-x-auto [scrollbar-width:none] -mx-1 px-1">
              {['all', ...['SAR', 'AR', 'CHR', 'V', 'FR'].filter(k => kinds.includes(k))].map(k => (
                <button key={k} onClick={() => setKind(k)} style={NOMIN}
                  className={`h-8 px-3.5 shrink-0 rounded-full text-[12px] font-semibold whitespace-nowrap ${kind === k ? 'bg-primary text-on-primary' : 'bg-soft text-muted'}`}>
                  {k === 'all' ? `Toutes · ${all.length}` : `${RARITY_LABEL[k]} · ${all.filter(c => c.r === k).length}`}
                </button>
              ))}
              {!othersLoaded && (
                <button onClick={showOthers} disabled={loadingOthers} style={NOMIN}
                  className="h-8 px-3.5 shrink-0 rounded-full text-[12px] font-semibold whitespace-nowrap border border-dashed border-line-strong text-dark">
                  {loadingOthers ? '…' : '+ Cartes FR'}
                </button>
              )}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3">
            {options.map(c => {
              const on = card === c.id
              const pr = prices[c.id]
              return (
                <button key={c.id} onClick={() => setCard(on ? null : c.id)} style={NOMIN}
                  className={`text-left rounded-[16px] p-2 border ${on ? 'bg-surface border-dark' : 'bg-soft border-transparent'}`}>
                  <div className="relative aspect-[63/88] rounded-[8px] overflow-hidden">
                    <CardFace card={c} name={name} />
                    <RarityBadge r={c.r} className="absolute bottom-1.5 left-1.5" />
                    {on && (
                      <span className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-aurora flex items-center justify-center">
                        <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
                      </span>
                    )}
                  </div>
                  <p className="text-[12px] font-medium text-dark mt-1.5 leading-tight line-clamp-1">{c.setName}</p>
                  <p className="text-[11px] text-muted">{c.set} · {c.num}</p>
                  {/* Plus de prix une fois la carte dans le classeur */}
                  {!slot.owned && <p className="text-[13px] font-semibold text-aurora w-fit">{pr === undefined ? '…' : pr.trend ? fmtEur(pr.trend) : 'Prix inconnu'}</p>}
                </button>
              )
            })}
          </div>
        </>
      )}

      {!othersLoaded && (
        <button onClick={showOthers} disabled={loadingOthers} style={NOMIN}
          className="h-11 rounded-full border border-dashed border-line-strong text-[13px] font-semibold text-dark disabled:opacity-50">
          {loadingOthers ? 'Chargement…' : 'Ta carte n’y est pas ? Voir les cartes françaises'}
        </button>
      )}
      {othersLoaded && kind === 'FR' && others.length === 0 && (
        <p className="text-[12px] text-muted text-center">Aucune carte française trouvée pour ce Pokémon.</p>
      )}

      {/* Barre du bas toujours visible : « Je l'ai » + Enregistrer sur la même ligne */}
      <div className="sticky -bottom-6 -mx-6 -mb-6 px-6 pt-3 pb-6 bg-elevated border-t border-line flex items-center gap-2 z-10">
        {all.length > 0 && (
          <button onClick={() => setOwned(o => !o)} role="switch" aria-checked={owned} style={NOMIN}
            className={`h-12 shrink-0 rounded-full pl-2 pr-4 flex items-center gap-2 border ${owned ? 'bg-soft border-line-strong' : 'bg-surface border-line'}`}>
            <span className={`w-8 h-8 rounded-full flex items-center justify-center ${owned ? 'bg-aurora' : 'border border-line-strong'}`}>
              {owned && <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>}
            </span>
            <span className="text-[14px] font-semibold text-dark whitespace-nowrap">Je l’ai</span>
          </button>
        )}
        <button
          onClick={() => onSave({ card, custom: all.find(c => c.id === card && c.lang) ?? null, owned: owned && !!card, price: null, offer: owned && card ? null : slot.offer ?? null })}
          disabled={all.length > 0 && owned && !card}
          className="flex-1 min-w-0 h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40 truncate px-3"
        >
          {all.length === 0 ? 'Fermer' : owned && !card ? 'Choisis la carte' : 'Enregistrer'}
        </button>
      </div>
    </BottomSheet>
  )
}

function PriceInput({ label, price, currency, onPrice, onCurrency, rate, base }) {
  const eur = toEur(price, currency, rate)
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-muted">{label}</span>
      <div className="flex gap-2">
        <input type="number" inputMode="decimal" min="0" value={price} onChange={e => onPrice(e.target.value)} placeholder={currency === 'JPY' ? '3000' : '20'}
          className="flex-1 min-w-0 h-11 rounded-[14px] bg-elevated border border-line px-3 text-[15px] text-dark outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none" />
        <div className="flex p-1 rounded-full bg-elevated border border-line">
          {[['JPY', '¥'], ['EUR', '€']].map(([k, l]) => (
            <button key={k} onClick={() => onCurrency(k)} style={NOMIN}
              className={`w-10 rounded-full text-[14px] font-semibold ${currency === k ? 'bg-primary text-on-primary' : 'text-muted'}`}>{l}</button>
          ))}
        </div>
      </div>
      {price !== '' && price != null && (
        <p className="text-[12px] text-muted">
          {currency === 'JPY' && <>≈ {fmtEur(eur)}</>}
          {base != null && eur != null && <Compare eur={eur} base={base} prefix={currency === 'JPY' ? ' · ' : ''} />}
        </p>
      )}
    </div>
  )
}

function Compare({ eur, base, prefix = '' }) {
  if (!base) return null
  const diff = (eur - base) / base
  const pct = Math.round(diff * 100)
  const good = diff <= 0
  return (
    <span className="font-semibold" style={{ color: good ? GREEN : CORAL }}>
      {prefix}{pct === 0 ? 'au prix de base' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)} % ${good ? 'sous' : 'au-dessus du'} prix de base`}
    </span>
  )
}

// ── Guide d'achat ───────────────────────────────────────────────────────────

function Guide({ data, slots, rate, live, manualRate, onRate, onSlot, onOpen }) {
  const [q, setQ] = useState('')
  const wanted = Object.entries(slots)
    .filter(([, s]) => s.card && !s.owned)
    .map(([dex, s]) => ({ dex: Number(dex), slot: s, card: slotCard(s, data) }))
    .filter(x => x.card)
  const prices = usePrices(wanted.map(w => w.card.id))
  const todo = Array.from({ length: MAX_DEX }, (_, i) => i + 1).filter(d => data.byDex[d] && !slots[d]?.card).length

  // Recherche : nom, numéro, extension ou lieu où la carte a été vue
  const query = q.trim().toLowerCase()
  const rows = [...wanted].sort((a, b) => a.dex - b.dex).filter(w => !query
    || String(w.dex).includes(query.replace('#', ''))
    || [data.names[w.dex], w.card.setName, w.slot.place].some(t => (t ?? '').toLowerCase().includes(query)))
  const baseTotal = wanted.reduce((n, w) => n + (prices[w.card.id]?.trend ?? 0), 0)
  const offerTotal = wanted.reduce((n, w) => n + (toEur(w.slot.offer?.price, w.slot.offer?.currency, rate) ?? 0), 0)
  const withOffer = wanted.filter(w => w.slot.offer?.price != null && w.slot.offer.price !== '').length

  return (
    <>
      <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-[18px] bg-soft/60 border border-line p-3">
            <p className="text-[20px] font-semibold text-dark leading-none"><AnimatedNumber value={baseTotal} format={v => fmtEur(v)} /></p>
            <p className="text-[11px] text-muted mt-1.5">prix de base des {wanted.length} cartes à acheter</p>
          </div>
          <div className="rounded-[18px] bg-soft/60 border border-line p-3">
            <p className="text-[20px] font-semibold text-dark leading-none">{withOffer ? fmtEur(offerTotal) : '–'}</p>
            <p className="text-[11px] text-muted mt-1.5">{withOffer} prix trouvé{withOffer > 1 ? 's' : ''} {withOffer > 0 && withOffer < wanted.length ? '(partiel)' : ''}</p>
          </div>
        </div>
        <RateRow rate={rate} live={live} manual={manualRate} onRate={onRate} />
        <p className="text-[11px] text-muted leading-snug">Prix de base = prix tendance Cardmarket (version japonaise), mis à jour chaque jour.</p>
      </section>

      {todo > 0 && (
        <p className="text-[12px] text-muted px-1">{todo} Pokémon ont une carte possible mais pas encore de carte choisie : choisis-la dans le classeur pour qu’elle arrive ici.</p>
      )}

      {wanted.length > 0 && (
        <div className="sticky top-[84px] z-20 flex items-center gap-2 bg-elevated border border-line-strong rounded-full pl-4 pr-3 h-11 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)]">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-accent))" className="shrink-0"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" /></svg>
          <input value={q} onChange={e => setQ(e.target.value)} placeholder="Nom, numéro, lieu…" className="flex-1 min-w-0 bg-transparent text-[14px] text-dark placeholder:text-accent outline-none" />
        </div>
      )}

      {wanted.length === 0 ? (
        <EmptyState kicker="Guide d’achat" title="Rien à acheter" subtitle="Choisis des cartes dans le classeur : celles que tu n’as pas encore arrivent ici avec leur prix." />
      ) : rows.length === 0 ? (
        <EmptyState kicker="Guide d’achat" title="Aucune carte" subtitle="Aucune carte ne correspond à ta recherche." />
      ) : (
        rows.map(w => (
          <GuideRow key={w.dex} w={w} name={data.names[w.dex]} base={prices[w.card.id]?.trend ?? null} loading={prices[w.card.id] === undefined}
            rate={rate} onSlot={onSlot} onOpen={onOpen} />
        ))
      )}
    </>
  )
}

function GuideRow({ w, name, base, loading, rate, onSlot, onOpen }) {
  const offer = w.slot.offer ?? {}
  const [price, setPrice] = useState(offer.price ?? '')
  const [currency, setCurrency] = useState(offer.currency ?? 'JPY')
  const [place, setPlace] = useState(w.slot.place ?? '')
  const save = (p, c) => onSlot(w.dex, { offer: p === '' ? null : { price: Number(p), currency: c } })
  return (
    <div className="rounded-[24px] bg-surface border border-line p-3.5 flex flex-col gap-3">
      <button onClick={() => onOpen(w.dex)} className="flex items-center gap-3 text-left" style={NOMIN}>
        <div className="w-[58px] aspect-[63/88] rounded-[6px] overflow-hidden shrink-0 border border-line"><CardFace card={w.card} name={name} /></div>
        <div className="flex-1 min-w-0">
          <p className="text-[11px] text-muted">{dexLabel(w.dex)}</p>
          <p className="text-[15px] font-semibold text-dark leading-tight">{name}</p>
          <p className="text-[11px] text-muted truncate">{RARITY_LABEL[w.card.r]} · {w.card.setName} · {w.card.num}</p>
        </div>
        <div className="text-right shrink-0">
          <p className="text-[11px] text-muted">Prix de base</p>
          <p className="text-[16px] font-semibold text-aurora w-fit ml-auto">{loading ? '…' : base ? fmtEur(base) : '–'}</p>
          {base && <p className="text-[10px] text-muted">≈ {fmtYen(base / rate)}</p>}
        </div>
      </button>
      <PriceInput label="Prix trouvé" price={price} currency={currency} rate={rate} base={base}
        onPrice={(v) => { setPrice(v); save(v, currency) }}
        onCurrency={(c) => { setCurrency(c); save(price, c) }} />
      <PlaceInput value={place} onChange={(v) => { setPlace(v); onSlot(w.dex, { place: v.trim() ? v : null }) }} />
      <button
        onClick={() => onSlot(w.dex, { owned: true, price: null, offer: null, place: null })}
        className="h-10 rounded-full bg-elevated border border-line-strong text-[13px] font-semibold text-dark"
      >
        Achetée · mettre dans le classeur
      </button>
    </div>
  )
}

// Lieu où la carte a été vue (boutique, salon, site…) pour pouvoir y retourner.
// Un lien web s'ouvre tel quel, sinon le lieu s'ouvre dans Maps.
function PlaceInput({ value, onChange }) {
  const v = value.trim()
  const isUrl = /^https?:\/\//i.test(v)
  const href = isUrl ? v : `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(v)}`
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-[12px] font-medium text-muted">Où je l’ai vue</span>
      <div className="flex gap-2">
        <div className="flex-1 min-w-0 h-11 rounded-[14px] bg-elevated border border-line px-3 flex items-center gap-2">
          <PinIcon />
          <input type="text" value={value} onChange={e => onChange(e.target.value)} placeholder="Boutique, salon, lien…"
            className="flex-1 min-w-0 bg-transparent text-[15px] text-dark outline-none placeholder:text-muted" />
        </div>
        {v && (
          <a href={href} target="_blank" rel="noreferrer"
            className="h-11 px-4 rounded-full bg-primary text-on-primary text-[13px] font-semibold flex items-center shrink-0">
            {isUrl ? 'Ouvrir' : 'Y aller'}
          </a>
        )}
      </div>
    </div>
  )
}

function PinIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="text-muted shrink-0">
      <path d="M12 21s-7-6.2-7-11.5A7 7 0 0 1 19 9.5C19 14.8 12 21 12 21z" />
      <circle cx="12" cy="9.5" r="2.5" />
    </svg>
  )
}

function RateRow({ rate, live, manual, onRate }) {
  const [edit, setEdit] = useState(false)
  const [val, setVal] = useState(Math.round(1 / rate))
  return (
    <div className="flex items-center gap-2 text-[12px] text-muted">
      {edit ? (
        <>
          <span>1 € =</span>
          <input type="number" inputMode="numeric" value={val} onChange={e => setVal(e.target.value)} className="w-20 h-8 rounded-[10px] bg-elevated border border-line px-2 text-dark outline-none" />
          <span>¥</span>
          <button onClick={() => { const v = Number(val); if (v > 0) onRate(1 / v); setEdit(false) }} className="h-8 px-3 rounded-full bg-primary text-on-primary font-semibold" style={NOMIN}>OK</button>
          {manual && <button onClick={() => { onRate(null); setEdit(false) }} className="h-8 px-2 text-accent underline" style={NOMIN}>Taux auto</button>}
        </>
      ) : (
        <>
          <span className="flex-1">1 € = {Math.round(1 / rate)} ¥ · {manual ? 'taux saisi' : live ? `BCE du ${new Date(live.date).toLocaleDateString('fr-FR')}` : 'taux par défaut'}</span>
          <button onClick={() => setEdit(true)} className="h-8 px-3 rounded-full bg-soft border border-line text-dark font-semibold" style={NOMIN}>Modifier</button>
        </>
      )}
    </div>
  )
}

function PokemonSettings({ goal, onClose, onSaved, onDeleted }) {
  const [title, setTitle] = useState(goal.title)
  const [confirmDel, setConfirmDel] = useState(false)
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center gap-3">
        <PokeballIcon size={40} />
        <p className="text-[20px] font-semibold tracking-tight text-dark">Réglages</p>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Nom de l'objectif</span>
        <input value={title} onChange={e => setTitle(e.target.value)} className="h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[15px] text-dark outline-none" />
      </label>
      <button onClick={async () => { await supabase.from('goals').update({ title: title.trim() || goal.title }).eq('id', goal.id); onSaved() }}
        className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold">Enregistrer</button>
      {confirmDel ? (
        <div className="flex gap-2">
          <button onClick={() => setConfirmDel(false)} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
          <button onClick={async () => { await supabase.from('goals').delete().eq('id', goal.id); onDeleted() }} className="flex-1 h-11 rounded-full text-[13px] font-semibold text-white" style={{ background: CORAL }}>Supprimer le classeur</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDel(true)} className="h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>Supprimer l'objectif</button>
      )}
    </BottomSheet>
  )
}
