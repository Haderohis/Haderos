import { useEffect, useMemo, useState } from 'react'
import { supabase } from '../lib/supabase'
import { useTheme } from '../contexts/ThemeContext'
import { useInfiniteList } from '../hooks/useInfiniteList'
import { fmtEur, usePrices } from '../lib/pokemon'
import { ARTIST_LANGS, LANG_ADJ, artistCardImage, artistCount, artistKey, artistNames, useArtistCards, useArtists } from '../lib/pokemonArtists'
import { FOND_BAS } from '../lib/visuels'
import { AURORE, teinte } from '../lib/palette'
import { ICON_SCALE } from './GameLogo'
import { Chip, useGoalConfig } from './PokemonSet'
import { DisableGoal } from './GoalOff'
import AnimatedNumber from './AnimatedNumber'
import BottomSheet from './BottomSheet'
import ContentSwap from './ContentSwap'
import EmptyState from './EmptyState'
import Pill from './Pill'
import TopTabs, { UNDER_TOP_TABS } from './TopTabs'

// Objectif « Artiste Pokémon » (kind = 'pokemon_artist') : toutes les cartes d'un ou plusieurs artistes.
// Tout est dans goals.config (pas de table) :
//   { artists: [nom], lang: 'fr'|'ja'|'en', owned: ['fr:sv05-031', …], have, total }
// Les cartes ne sont pas enregistrées : elles sont relues chez TCGdex (lib/pokemonArtists.js).

const CORAL = teinte('#FF5A5F')
const NOMIN = { minWidth: 0, minHeight: 0 }

// Palette de peintre, même style que la Poké Ball
export function ArtistIcon({ size = 44 }) {
  const id = `pka-${size}`
  return (
    <div className="shrink-0 rounded-full bg-surface border border-line flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size * ICON_SCALE * 0.92} height={size * ICON_SCALE * 0.92} viewBox="1.6 1.6 20.8 20.8" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={id} x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor={AURORE[0]} /><stop offset="0.5" stopColor={AURORE[2]} /><stop offset="1" stopColor={AURORE[3]} />
          </linearGradient>
        </defs>
        <path d="M12 2.5a9.5 9.5 0 0 0 0 19c1.3 0 2.1-.9 2.1-2 0-.6-.2-1-.5-1.4-.3-.4-.5-.8-.5-1.3 0-1.1.9-1.9 2-1.9h2.2a4.2 4.2 0 0 0 4.2-4.2c0-4.6-4.3-8.2-9.5-8.2z" stroke={`url(#${id})`} strokeWidth="1.8" strokeLinejoin="round" />
        {[[7, 12.2], [9, 7.7], [14, 6.7], [17.6, 9.9]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="1.55" fill={`url(#${id})`} />)}
      </svg>
    </div>
  )
}

const Check = ({ size = 12, color = '#000' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
)
const fold = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()

function Search({ value, onChange, placeholder, className = '' }) {
  return (
    <div className={`flex items-center gap-2 border border-line-strong rounded-full pl-4 pr-3 h-11 ${className}`}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="rgb(var(--color-accent))" className="shrink-0"><path d="M15.5 14h-.79l-.28-.27A6.471 6.471 0 0 0 16 9.5 6.5 6.5 0 1 0 9.5 16c1.61 0 3.09-.59 4.23-1.57l.27.28v.79l5 4.99L20.49 19l-4.99-5zm-6 0C7.01 14 5 11.99 5 9.5S7.01 5 9.5 5 14 7.01 14 9.5 11.99 14 9.5 14z" /></svg>
      <input value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} className="flex-1 min-w-0 bg-transparent text-[14px] text-dark placeholder:text-accent outline-none" />
    </div>
  )
}

// ── Choix des artistes et de la langue (création et modification) ───────────

export function LangPicker({ value, onChange }) {
  return (
    <div className="relative flex p-1 rounded-full bg-soft border border-line" role="radiogroup" aria-label="Langue des cartes">
      <Pill className="inset-y-1 rounded-full bg-primary" />
      {ARTIST_LANGS.map(([k, l]) => (
        <button key={k} type="button" role="radio" aria-checked={value === k} data-on={value === k} onClick={() => onChange(k)} style={NOMIN}
          className={`relative flex-1 h-9 rounded-full text-[13px] font-semibold ${value === k ? 'text-on-primary' : 'text-muted'}`}>{l}</button>
      ))}
    </div>
  )
}

export function ArtistPicker({ value, onChange, lang }) {
  const artists = useArtists()
  const [q, setQ] = useState('')
  const picked = new Set(value.map(artistKey))
  const list = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean)
    return (artists ?? [])
      .filter(a => artistCount(a, lang) !== 0 && words.every(w => fold(a.name).includes(w)))
      .sort((a, b) => (artistCount(b, lang) ?? 0) - (artistCount(a, lang) ?? 0))
  }, [artists, q, lang])
  const { shown, more, ref } = useInfiniteList(list, 30)
  const toggle = (a) => onChange(picked.has(a.key) ? value.filter(n => artistKey(n) !== a.key) : [...value, a.name])

  return (
    <div className="flex flex-col gap-3">
      {value.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {value.map(n => (
            <button key={n} type="button" onClick={() => onChange(value.filter(x => x !== n))} style={NOMIN} aria-label={`Retirer ${n}`}
              className="h-8 pl-3 pr-2.5 max-w-full rounded-full bg-primary text-on-primary text-[12px] font-semibold flex items-center gap-1.5">
              <span className="truncate">{n}</span><span aria-hidden="true" className="text-[15px] leading-none">×</span>
            </button>
          ))}
        </div>
      )}
      <Search value={q} onChange={setQ} placeholder="Chercher un artiste" className="bg-soft" />
      {!artists ? (
        <div className="h-[240px] rounded-[14px] bg-soft animate-pulse" />
      ) : list.length === 0 ? (
        <p className="text-[13px] text-muted text-center py-6">Aucun artiste ne correspond.</p>
      ) : (
        <div className="flex flex-col">
          {shown.map(a => {
            const on = picked.has(a.key)
            const n = artistCount(a, lang)
            return (
              <button key={a.key} type="button" onClick={() => toggle(a)} aria-pressed={on} className="flex items-center gap-3 py-2 text-left border-b border-line last:border-0">
                <span className="w-[38px] aspect-[63/88] shrink-0 rounded-[5px] overflow-hidden bg-soft border border-line">
                  {a.img && <img src={a.img} alt="" loading="lazy" className="w-full h-full object-cover" />}
                </span>
                <span className="flex-1 min-w-0">
                  <span className="block text-[14px] font-semibold text-dark truncate">{a.name}</span>
                  <span className="block text-[12px] text-muted">{n == null ? 'Nouvel artiste' : `${n.toLocaleString('fr-FR')} carte${n > 1 ? 's' : ''}`}</span>
                </span>
                <span className={`w-6 h-6 shrink-0 rounded-full flex items-center justify-center ${on ? 'bg-aurora' : 'border border-line-strong'}`}>{on && <Check />}</span>
              </button>
            )
          })}
          {more && <div ref={ref} className="h-px" aria-hidden="true" />}
        </div>
      )}
    </div>
  )
}

// ── Carte de l'accueil et de la page Objectifs ──────────────────────────────

export function ArtistTile({ goal, onOpen }) {
  const { dark } = useTheme()
  const { have = 0, total = 0, artists } = goal.config ?? {}
  return (
    <button
      onClick={onOpen}
      className={`relative w-full h-full text-left rounded-[24px] overflow-hidden border border-line bg-surface ${dark ? 'fond fond-bas' : ''}`}
      style={{ minHeight: 184, ...(dark ? { backgroundImage: `url(${FOND_BAS})` } : {}) }}
    >
      {dark && <div className="voile absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/30" />}
      <div className="relative p-5 flex flex-col h-full">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">{goal.title}</p>
        <div className="flex items-center gap-3 mt-2">
          <div className="flex-1 min-w-0">
            <p className="text-[44px] leading-none font-semibold tracking-tight text-dark"><AnimatedNumber value={have} /><span className="text-[16px] text-muted font-medium ml-1">/ {total.toLocaleString('fr-FR')}</span></p>
            <p className="text-[13px] text-muted mt-1 truncate">{artistNames(artists)}</p>
          </div>
          <ArtistIcon size={72} />
        </div>
        <div className="mt-auto pt-4">
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div className="bar-fill h-full rounded-full bg-aurora" style={{ width: `${total ? Math.max(0.8, (have / total) * 100) : 0.8}%` }} />
          </div>
          <p className="text-[11px] text-muted mt-1.5">{total && have >= total ? 'Collection complète' : `${Math.max(0, total - have).toLocaleString('fr-FR')} cartes à trouver`}</p>
        </div>
      </div>
    </button>
  )
}

// ── Écran de l'objectif ─────────────────────────────────────────────────────

const TABS = [['all', 'Toutes'], ['missing', 'Manquantes'], ['owned', 'Possédées']]

export default function PokemonArtist({ goal, onGoalChange, onDeleted }) {
  const { dark } = useTheme()
  const [config, update, saveError] = useGoalConfig(goal)
  const artists = config.artists ?? []
  const lang = config.lang ?? 'fr'
  const { groups, cards, error, retry } = useArtistCards(artists, lang)
  const [tab, setTab] = useState('all')
  const [artist, setArtist] = useState('all')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null) // carte ouverte
  const [sheet, setSheet] = useState(null) // 'artists' | 'settings'
  const owned = useMemo(() => new Set(config.owned ?? []), [config.owned])

  const total = cards ? cards.length : config.total ?? 0
  const have = cards ? cards.filter(c => owned.has(c.id)).length : config.have ?? 0
  // Chiffres de la carte de l'accueil, qui ne charge pas les cartes
  useEffect(() => {
    if (cards && (config.total !== total || config.have !== have)) update(c => ({ ...c, total, have }))
  }, [cards, total, have, config.total, config.have, update])

  const toggle = (card) => update(c => {
    const list = c.owned ?? []
    return { ...c, owned: list.includes(card.id) ? list.filter(id => id !== card.id) : [...list, card.id] }
  })
  const switchTab = (t) => { setTab(t); window.scrollTo(0, 0) }

  const perArtist = useMemo(() => {
    const m = {}
    for (const c of cards ?? []) { const s = (m[c.artist] ??= { n: 0, have: 0 }); s.n++; if (owned.has(c.id)) s.have++ }
    return m
  }, [cards, owned])

  const shownGroups = useMemo(() => {
    const words = fold(q).split(/\s+/).filter(Boolean)
    return (groups ?? []).map(g => ({
      ...g,
      shown: g.cards.filter(c => (tab === 'all' || owned.has(c.id) === (tab === 'owned'))
        && (artist === 'all' || c.artist === artist)
        && words.every(w => fold(`${c.name} ${c.num} ${c.setName} ${c.set}`).includes(w))),
    })).filter(g => g.shown.length)
  }, [groups, owned, tab, artist, q])
  const { shown, more, ref } = useInfiniteList(shownGroups, 3)

  const saveArtists = (next) => {
    update(c => ({ ...c, artists: next }))
    if (artist !== 'all' && !next.some(n => artistKey(n) === artist)) setArtist('all')
    setSheet(null)
  }

  return (
    <>
      <section
        className={`relative rounded-[24px] overflow-hidden border border-line bg-surface ${dark ? 'fond fond-bas' : ''}`}
        style={dark ? { backgroundImage: `url(${FOND_BAS})` } : undefined}
      >
        {dark && <div className="voile absolute inset-0 bg-gradient-to-r from-black/85 via-black/60 to-black/20" />}
        <div className="relative p-5 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Artiste Pokémon · cartes {LANG_ADJ[lang]}</p>
            <button onClick={() => setSheet('settings')} className="w-9 h-9 -mr-1 rounded-full bg-black/30 border border-line flex items-center justify-center text-dark" style={NOMIN} aria-label="Réglages de l'objectif">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M2 12h3M19 12h3M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1" /></svg>
            </button>
          </div>
          <p className="leading-none mt-1">
            <span className="text-[56px] font-semibold tracking-tight text-dark"><AnimatedNumber value={have} /></span>
            <span className="text-[18px] text-muted font-medium ml-1.5">/ {total.toLocaleString('fr-FR')} cartes</span>
          </p>
          <div className="mt-3 h-2 rounded-full bg-white/10 overflow-hidden">
            <div className="bar-fill h-full rounded-full bg-aurora" style={{ width: `${total ? Math.max(0.6, (have / total) * 100) : 0.6}%` }} />
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            {artists.map(n => {
              const s = perArtist[artistKey(n)]
              return <Chip key={n}>{n}{s && artists.length > 1 ? ` · ${s.have}/${s.n}` : ''}</Chip>
            })}
            <button onClick={() => setSheet('artists')} style={NOMIN} className="h-7 px-3 rounded-full border border-dashed border-line-strong text-[12px] font-semibold text-dark">Modifier les artistes</button>
          </div>
        </div>
      </section>

      {saveError && (
        <p className="text-[12px] text-danger px-1 -mb-1">Tes changements n’ont pas pu être enregistrés. Vérifie ta connexion : on réessaie au prochain changement.</p>
      )}
      <TopTabs label="Cartes" value={tab} onChange={switchTab} options={TABS} />

      <div className={`sticky ${UNDER_TOP_TABS} z-20 flex flex-col gap-2 pc:flex-row pc:items-center pc:gap-3`}>
        <Search value={q} onChange={setQ} placeholder="Nom, numéro ou extension" className="bg-elevated pc:w-[380px] pc:shrink-0 shadow-[0_10px_30px_-12px_rgb(0_0_0/0.8)]" />
        {artists.length > 1 && (
          <div className="relative flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
            <Pill axis="xy" className="rounded-full bg-primary" />
            {[['all', 'Tous'], ...artists.map(n => [artistKey(n), n])].map(([k, l]) => (
              <button key={k} data-on={artist === k} onClick={() => setArtist(k)} style={NOMIN}
                className={`relative shrink-0 h-8 px-3 rounded-full text-[12px] font-semibold border ${artist === k ? 'text-on-primary border-transparent' : 'bg-elevated text-muted border-line-strong'}`}>{l}</button>
            ))}
          </div>
        )}
      </div>

      <ContentSwap id={`${tab}-${artist}-${lang}`} className="flex flex-col gap-4">
        {error ? (
          <>
            <EmptyState kicker="Cartes" title="Chargement impossible" subtitle="La base des cartes ne répond pas. Tes cartes cochées sont bien gardées." />
            <button onClick={retry} className="self-center h-11 px-6 rounded-full bg-primary text-on-primary text-[13px] font-semibold">Réessayer</button>
          </>
        ) : !groups ? (
          <div className="h-[320px] rounded-[24px] bg-surface border border-line animate-pulse" />
        ) : shownGroups.length === 0 ? (
          <EmptyState kicker="Cartes" title={tab === 'missing' && !q ? 'Collection complète' : 'Aucune carte'}
            subtitle={q ? 'Aucune carte ne correspond à ta recherche.' : tab === 'owned' ? 'Touche le rond d’une carte quand tu l’as.' : tab === 'missing' ? 'Il ne te manque plus rien.' : `Aucune carte en ${{ fr: 'français', ja: 'japonais', en: 'anglais' }[lang]} pour ce choix.`} />
        ) : (
          <>
            {shown.map(g => (
              <section key={g.id} className="rounded-[24px] bg-surface border border-line p-3">
                <div className="flex items-baseline justify-between gap-3 mb-2 px-1">
                  <p className="text-[13px] font-semibold text-dark truncate">{g.id}</p>
                  <p className="text-[11px] text-muted shrink-0">{g.shown.filter(c => owned.has(c.id)).length}/{g.shown.length}</p>
                </div>
                <div className="grid grid-cols-3 pc:grid-cols-6 xl:grid-cols-8 gap-2">
                  {g.shown.map(c => <CardCell key={c.id} card={c} owned={owned.has(c.id)} onOpen={() => setOpen(c)} onToggle={() => toggle(c)} />)}
                </div>
              </section>
            ))}
            {more && <div ref={ref} className="h-px" aria-hidden="true" />}
          </>
        )}
      </ContentSwap>

      {open && (
        <CardSheet card={open} owned={owned.has(open.id)} artist={artists.find(n => artistKey(n) === open.artist)}
          onClose={() => setOpen(null)} onToggle={() => { toggle(open); setOpen(null) }} />
      )}
      {sheet === 'artists' && <ArtistsSheet artists={artists} lang={lang} onClose={() => setSheet(null)} onSave={saveArtists} />}
      {sheet === 'settings' && (
        <ArtistSettings goal={goal} lang={lang} onClose={() => setSheet(null)} onDeleted={onDeleted}
          onSaved={(l) => { if (l !== lang) update(c => ({ ...c, lang: l })); setSheet(null); onGoalChange() }} />
      )}
    </>
  )
}

function Face({ card, big = false, dim = false }) {
  const [broken, setBroken] = useState(false)
  const src = artistCardImage(card, big)
  if (src && !broken) return <img src={src} alt={card.name} loading="lazy" onError={() => setBroken(true)} className={`w-full h-full object-cover ${dim ? 'grayscale opacity-45' : ''}`} />
  return (
    <div className={`w-full h-full flex flex-col items-center justify-center gap-1 p-1.5 text-center bg-gradient-to-b from-soft to-elevated ${dim ? 'opacity-60' : ''}`}>
      <span className={`${big ? 'text-[15px]' : 'text-[10px]'} leading-tight text-dark font-semibold line-clamp-3`}>{card.name}</span>
      <span className={`${big ? 'text-[12px]' : 'text-[9px]'} text-muted`}>Pas d’image</span>
    </div>
  )
}

// Toucher la carte l'ouvre en grand ; toucher le rond la coche directement
function CardCell({ card, owned, onOpen, onToggle }) {
  return (
    <div className="relative min-w-0">
      <button onClick={onOpen} className="w-full flex flex-col gap-1 min-w-0 text-left" style={NOMIN} aria-label={`${card.name}, ${card.setName}, n° ${card.num}`}>
        <div className="w-full aspect-[63/88] rounded-[8px] overflow-hidden border border-line"><Face card={card} dim={!owned} /></div>
        <span className="text-[11px] leading-tight text-dark truncate w-full">{card.name}</span>
        <span className="text-[10px] leading-none text-muted truncate w-full">{card.setName}</span>
      </button>
      <button onClick={onToggle} aria-pressed={owned} aria-label={owned ? `Retirer ${card.name}` : `J’ai ${card.name}`} style={NOMIN}
        className="absolute top-0 right-0 w-11 h-11 flex items-start justify-end p-1.5">
        <span className={`w-6 h-6 rounded-full flex items-center justify-center ${owned ? 'bg-aurora' : 'bg-black/60 border border-white/60'}`}>{owned && <Check />}</span>
      </button>
    </div>
  )
}

function CardSheet({ card, artist, owned, onClose, onToggle }) {
  // Pas de prix pour une carte déjà possédée (même règle que le Master Set)
  const price = usePrices(owned ? [] : [card.id])[card.id]
  return (
    <BottomSheet onClose={onClose}>
      <div className="w-[min(70%,38dvh)] mx-auto aspect-[63/88] rounded-[14px] overflow-hidden border border-line"><Face card={card} big /></div>
      <div className="flex items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[20px] font-semibold tracking-tight text-dark">{card.name}</p>
          <p className="text-[13px] text-muted">{card.setName} · n° {card.num}</p>
          <p className="text-[13px] text-muted">Dessinée par {artist}</p>
        </div>
        {!owned && (
          <div className="text-right shrink-0">
            <p className="text-[11px] text-muted">Prix Cardmarket</p>
            <p className="text-[18px] font-semibold text-aurora w-fit ml-auto">{price === undefined ? '…' : price.trend ? fmtEur(price.trend) : 'Inconnu'}</p>
          </div>
        )}
      </div>
      <button onClick={onToggle} className={`h-12 rounded-full text-[14px] font-semibold ${owned ? 'bg-soft border border-line text-dark' : 'bg-primary text-on-primary'}`}>
        {owned ? 'Je ne l’ai plus' : 'Je l’ai'}
      </button>
    </BottomSheet>
  )
}

function ArtistsSheet({ artists, lang, onClose, onSave }) {
  const [value, setValue] = useState(artists)
  return (
    <BottomSheet onClose={onClose}>
      <div>
        <p className="text-[20px] font-semibold tracking-tight text-dark">Artistes</p>
        <p className="text-[13px] text-muted">Retirer un artiste garde tes cartes cochées, au cas où tu le remettrais.</p>
      </div>
      <ArtistPicker value={value} onChange={setValue} lang={lang} />
      <div className="sticky -bottom-6 -mx-6 -mb-6 px-6 pt-3 pb-6 bg-elevated border-t border-line">
        <button onClick={() => onSave(value)} disabled={!value.length} className="w-full h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
          {value.length ? 'Enregistrer' : 'Choisis au moins un artiste'}
        </button>
      </div>
    </BottomSheet>
  )
}

function ArtistSettings({ goal, lang, onClose, onSaved, onDeleted }) {
  const [title, setTitle] = useState(goal.title)
  const [newLang, setNewLang] = useState(lang)
  const [confirmDel, setConfirmDel] = useState(false)
  const [error, setError] = useState(false)
  const save = async () => {
    const t = title.trim() || goal.title
    if (t !== goal.title) {
      const { error } = await supabase.from('goals').update({ title: t }).eq('id', goal.id)
      if (error) { setError(true); return }
    }
    onSaved(newLang)
  }
  const remove = async () => {
    const { error } = await supabase.from('goals').delete().eq('id', goal.id)
    if (error) { setError(true); return }
    onDeleted()
  }
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center gap-3">
        <ArtistIcon size={40} />
        <p className="text-[20px] font-semibold tracking-tight text-dark">Réglages</p>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Nom de l'objectif</span>
        <input value={title} onChange={e => setTitle(e.target.value)} className="h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[15px] text-dark outline-none" />
      </label>
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Langue des cartes</span>
        <LangPicker value={newLang} onChange={setNewLang} />
        <span className="text-[11.5px] text-muted">Tes cartes cochées sont gardées pour chaque langue.</span>
      </div>
      {error && <p className="text-[12px] text-danger">Ça n’a pas marché. Vérifie ta connexion puis réessaie.</p>}
      <button onClick={save} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold">Enregistrer</button>
      <DisableGoal goal={goal} onDone={onDeleted} />
      {confirmDel ? (
        <div className="flex gap-2">
          <button onClick={() => setConfirmDel(false)} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
          <button onClick={remove} className="flex-1 h-11 rounded-full text-[13px] font-semibold text-white" style={{ background: CORAL }}>Supprimer l’objectif</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDel(true)} className="h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>Supprimer l'objectif</button>
      )}
    </BottomSheet>
  )
}
