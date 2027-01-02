import { GameLogo } from './GameLogo'
import { useCallback, useEffect, useRef, useState } from 'react'
import AnimatedNumber from './AnimatedNumber'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useRemembered } from '../lib/remember'
import { useTheme } from '../contexts/ThemeContext'
import { useBackClose } from '../hooks/useBackClose'
import EmptyState from './EmptyState'
import { SharePanel, draftShares } from './Share'
import { RankPicker, RankProgressBar, TargetPicker, TierEmblem } from './TftParts'
import { DEFAULT_TARGET, REGIONS, goalTitle, rankLabel, targetLabel, tftStats } from '../lib/tft'
import { FOND_BAS } from '../lib/visuels'
import { PokeballIcon, pokemonProgress } from './PokemonSet'
import { MAX_DEX } from '../lib/pokemon'
import { ArtistIcon, ArtistPicker, ArtistTile, LangPicker } from './PokemonArtist'
import { ARTIST_KIND, newArtistConfig, useArtists } from '../lib/pokemonArtists'
import { RANKED, RANKED_KINDS, isRankedKind } from '../lib/ranked'
import { DuoIcon, DuoTile } from './DuoAlbum'
import { DUO_KIND, DUO_NAME, duoError, duoTaken, fetchDuoGames, fetchJoinedGoals, notifyPartner, withPartners } from '../lib/duo'
import { GUEST, hasGuest, playerOf, sideOf } from '../lib/rankedDuo'
import { personFirstName, personName } from '../lib/globalShare'
import { useProfile } from '../hooks/useProfile'
import { RankChooser, RankedIcon, RankedTile, rankedConfig, rankedNewDefaults } from './RankedChallenge'
import { teinte } from '../lib/palette'
import { DisabledGoal } from './GoalOff'
import { refreshGoalsOff, useGoalsOff } from '../lib/goalsOff'

export const KNOWN_KINDS = ['tft_master', ...RANKED_KINDS, 'pokemon_master_set', ARTIST_KIND, DUO_KIND]
export const TypeIcon = ({ kind, size }) => (kind === DUO_KIND ? <DuoIcon size={size} /> : kind === ARTIST_KIND ? <ArtistIcon size={size} /> : kind === 'pokemon_master_set' ? <PokeballIcon size={size} /> : isRankedKind(kind) ? <RankedIcon kind={kind} size={size} /> : <TftIcon size={size} />)

// Objectifs : carrousel de l'accueil, cartes visuelles réutilisées par la page /goals, création.
// Chaque type d'objectif a son propre affichage (ici : tft_master). Un type ne peut exister qu'une fois.

export const GOAL_TYPES = [
  { kind: 'tft_master', label: 'Challenge TFT', text: 'Monter jusqu’au rang de ton choix sur Teamfight Tactics, avec une review de chaque partie.', short: 'Ton rang visé sur TFT', ready: true },
  ...RANKED_KINDS.map(k => ({ kind: k, label: RANKED[k].title, text: RANKED[k].text, short: k === 'lol_challenge' ? 'Ton rang visé en classée LoL' : 'Ton rang visé sur Valorant', ready: true })),
  { kind: 'pokemon_master_set', label: 'Master Set Pokémon', text: 'Une carte japonaise (AR, SAR, CHR ou V full art) de chaque Pokémon, rangée dans un classeur.', short: 'Une carte japonaise par Pokémon', ready: true },
  { kind: ARTIST_KIND, label: 'Artiste Pokémon', text: 'Toutes les cartes dessinées par un ou plusieurs artistes, à cocher au fur et à mesure.', short: 'Toutes les cartes de tes artistes', ready: true },
  { kind: DUO_KIND, label: DUO_NAME, text: 'Une photo de vous deux dans chaque jeu auquel vous jouez ensemble.', short: 'À deux : une photo par jeu', ready: true },
  { kind: 'soon', label: 'D’autres objectifs', text: 'Bientôt.', ready: false },
]

// Types encore possibles (prêts et pas déjà créés par moi). Play Together : toujours, un avec chaque personne.
export const availableTypes = (goals) => GOAL_TYPES.filter(t => t.ready && (t.kind === DUO_KIND || !(goals ?? []).some(g => g.kind === t.kind && !g.joined)))

function isMissingTable(error) {
  return !!error && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? ''))
}

export function useGoals(user) {
  const [goals, setGoals] = useRemembered('goals.list', null)
  const [games, setGames] = useRemembered('goals.games', [])
  const [missing, setMissing] = useState(false)
  const off = useGoalsOff(user)
  const load = useCallback(async () => {
    if (!user) return
    const [g, joined] = await Promise.all([
      supabase.from('goals').select('*').eq('user_id', user.id).eq('archived', false).order('position').order('created_at'),
      fetchJoinedGoals(user.id),
      refreshGoalsOff(),
    ])
    if (isMissingTable(g.error)) { setMissing(true); setGoals([]); return }
    const all = [...(g.data ?? []), ...joined.map(x => ({ ...x, joined: true }))]
    // Tout est réuni avant d'être affiché : deux chargements en même temps ne doublent pas les parties
    const idsOf = (test) => all.filter(x => test(x.kind)).map(x => x.id)
    const tftIds = idsOf(k => k === 'tft_master'), rankedIds = idsOf(isRankedKind), duoIds = idsOf(k => k === DUO_KIND)
    const [tft, ranked, duo, named] = await Promise.all([
      tftIds.length ? supabase.from('tft_games').select('id, goal_id, placement, tier, division, lp, played_at').in('goal_id', tftIds).order('played_at') : null,
      // LoL / Valorant : ignoré si la table ranked_games n'est pas encore créée
      // guest (parties d'une personne ajoutée par tag) : lue seulement s'il y en a une, la colonne vient de valorant_duo.sql
      rankedIds.length ? supabase.from('ranked_games').select(`id, goal_id, user_id, result, tier, division, lp, played_at${all.some(hasGuest) ? ', guest' : ''}`).in('goal_id', rankedIds).order('played_at') : null,
      duoIds.length ? fetchDuoGames(duoIds) : null,
      withPartners(all, user.id),
    ])
    // Ensemble : sans ses parties, une carte montrait d'abord un mauvais chiffre puis repartait
    // Challenge à deux : ma carte montre mon rang et mes parties
    setGoals(named.map(x => (!isRankedKind(x.kind) ? x : hasGuest(x) ? { ...x, partner: { id: GUEST, display_name: x.config.duo.riot_name } } : sideOf(x, user.id))))
    setGames([...(tft?.data ?? []), ...(ranked?.data ?? []).filter(x => playerOf(x) === user.id), ...(duo?.games ?? [])])
  }, [user])
  useEffect(() => { load() }, [load])
  // Affichables, séparés : les désactivés passent toujours en dernier
  const shown = (goals ?? []).filter(g => KNOWN_KINDS.includes(g.kind))
  return { goals, active: shown.filter(g => !off.includes(g.id)), disabled: shown.filter(g => off.includes(g.id)), games, missing, reload: load }
}

export default function GoalsCard({ user }) {
  const navigate = useNavigate()
  const { goals, active, disabled, games, missing } = useGoals(user)
  const [creating, setCreating] = useState(false)
  const [page, setPage] = useState(0)
  const track = useRef(null)

  if (!user) return null
  const canAdd = !missing && availableTypes(goals).length > 0
  const total = active.length + disabled.length
  const count = total + (canAdd && total ? 1 : 0)

  const onScroll = () => {
    const el = track.current
    if (!el || !el.firstElementChild) return
    const w = el.firstElementChild.getBoundingClientRect().width + 12
    setPage(Math.round(el.scrollLeft / w))
  }

  return (
    <section aria-label="Objectifs" className="flex flex-col gap-3">
      <div className="flex items-center justify-between px-1">
        <h2 className="text-[12px] text-muted">Objectifs</h2>
        {!missing && (goals?.length ?? 0) > 0 && (
          <button onClick={() => navigate('/goals')} className="h-8 px-3 rounded-full bg-soft border border-line text-[12px] font-semibold text-dark" style={{ minWidth: 0, minHeight: 0 }}>
            Tout voir
          </button>
        )}
      </div>

      {goals == null ? (
        <div className="h-[184px] rounded-[24px] bg-surface border border-line animate-pulse" />
      ) : missing ? (
        <EmptyState kicker="Configuration" title="Tables à créer" subtitle="Lance supabase/goals_migration.sql dans Supabase." />
      ) : total === 0 ? (
        <button onClick={() => setCreating(true)} className="text-left w-full" style={{ minHeight: 0 }}>
          <EmptyState kicker="Objectifs" title="Aucun objectif" subtitle="Touche ici pour créer ton premier objectif." />
        </button>
      ) : (
        <>
          <div
            ref={track}
            onScroll={onScroll}
            className="-mx-4 px-4 pc:mx-0 pc:px-0 pc:grid pc:grid-cols-1 xl:grid-cols-2 pc:gap-4 pc:overflow-visible flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {active.map(g => (
              <div key={g.id} className={`${count > 1 ? 'w-[86%]' : 'w-full'} pc:w-full shrink-0 snap-start flex`}>
                <GoalTile goal={g} games={games.filter(x => x.goal_id === g.id)} onOpen={() => navigate(`/goals/${g.id}`)} />
              </div>
            ))}
            {canAdd && (
              <div className="w-[86%] pc:w-full shrink-0 snap-start flex">
                <AddGoalTile onClick={() => setCreating(true)} />
              </div>
            )}
            {disabled.map(g => (
              <div key={g.id} className={`${count > 1 ? 'w-[86%]' : 'w-full'} pc:w-full shrink-0 snap-start flex`}>
                <DisabledGoal goal={g}><GoalTile goal={g} games={games.filter(x => x.goal_id === g.id)} /></DisabledGoal>
              </div>
            ))}
          </div>
          {count > 1 && (
            <div className="flex justify-center gap-1.5 pc:hidden">
              {Array.from({ length: count }, (_, i) => (
                <span key={i} className={`h-1.5 rounded-full transition-all ${i === page ? 'w-4 bg-dark' : 'w-1.5 bg-line-strong'}`} />
              ))}
            </div>
          )}
        </>
      )}

      {creating && (
        <NewGoalSheet
          user={user}
          goals={goals}
          onClose={() => setCreating(false)}
          onCreated={(id) => { setCreating(false); navigate(`/goals/${id}`) }}
        />
      )}
    </section>
  )
}

export function AddGoalTile({ onClick }) {
  return (
    <button onClick={onClick} className="w-full h-full min-h-[184px] rounded-[24px] border border-dashed border-line-strong flex flex-col items-center justify-center gap-2 text-dark" style={{ minHeight: 184 }}>
      <span className="w-11 h-11 rounded-full bg-soft flex items-center justify-center">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
      </span>
      <span className="text-[14px] font-semibold">Nouvel objectif</span>
    </button>
  )
}

// Carte visuelle d'un objectif : LP restants + rang actuel, rien d'autre
export function GoalTile({ goal, games, onOpen }) {
  if (goal.kind === DUO_KIND) return <DuoTile goal={goal} games={games} onOpen={onOpen} />
  if (goal.kind === 'pokemon_master_set') return <PokemonTile goal={goal} onOpen={onOpen} />
  if (goal.kind === ARTIST_KIND) return <ArtistTile goal={goal} onOpen={onOpen} />
  if (isRankedKind(goal.kind)) return <RankedTile goal={goal} games={games} onOpen={onOpen} />
  return <TftTile goal={goal} games={games} onOpen={onOpen} />
}

function PokemonTile({ goal, onOpen }) {
  const { dark: kaizen } = useTheme()
  const p = pokemonProgress(goal)
  return (
    <button
      onClick={onOpen}
      className={`relative w-full h-full text-left rounded-[24px] overflow-hidden border border-line bg-surface ${kaizen ? 'fond fond-bas' : ''}`}
      style={{ minHeight: 184, ...(kaizen ? { backgroundImage: `url(${FOND_BAS})` } : {}) }}
    >
      {kaizen && <div className="voile absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/30" />}
      <div className="relative p-5 flex flex-col h-full">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">{goal.title}</p>
        <div className="flex items-center gap-3 mt-2">
          <div className="flex-1 min-w-0">
            <p className="text-[44px] leading-none font-semibold tracking-tight text-dark"><AnimatedNumber value={p.owned} /><span className="text-[16px] text-muted font-medium ml-1">/ {MAX_DEX}</span></p>
            <p className="text-[13px] text-muted mt-1">cartes dans le classeur</p>
          </div>
          <PokeballIcon size={72} />
        </div>
        <div className="mt-auto pt-4">
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div className="bar-fill h-full rounded-full bg-aurora" style={{ width: `${Math.max(0.8, (p.owned / MAX_DEX) * 100)}%` }} />
          </div>
          <p className="text-[11px] text-muted mt-1.5">{MAX_DEX - p.owned} cartes à trouver · {p.chosen - p.owned > 0 ? `${p.chosen - p.owned} dans le guide d’achat` : 'choisis-les dans le classeur'}</p>
        </div>
      </div>
    </button>
  )
}

function TftTile({ goal, games, onOpen }) {
  const { dark: kaizen } = useTheme()
  const s = tftStats(goal, games)
  
  return (
    <button
      onClick={onOpen}
      className={`relative w-full h-full text-left rounded-[24px] overflow-hidden border border-line bg-surface ${kaizen ? 'fond fond-bas' : ''}`}
      style={{ minHeight: 184, ...(kaizen ? { backgroundImage: `url(${FOND_BAS})` } : {}) }}
    >
      {kaizen && <div className="voile absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/30" />}
      <div className="relative p-5 flex flex-col h-full">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">{goalTitle(goal)}</p>
        <div className="flex items-center gap-3 mt-2">
          <div className="flex-1 min-w-0">
            {s.reached ? (
              <p className="text-[30px] leading-tight font-semibold tracking-tight text-dark">{targetLabel(s.target)} atteint</p>
            ) : (
              <>
                <p className="text-[44px] leading-none font-semibold tracking-tight text-dark"><AnimatedNumber value={s.remaining ?? '–'} /><span className="text-[16px] text-muted font-medium ml-1">LP</span></p>
                <p className="text-[13px] text-muted mt-1">avant {targetLabel(s.target)}</p>
              </>
            )}
          </div>
          <div className="flex flex-col items-center gap-1 shrink-0">
            <TierEmblem tier={s.current?.tier} division={s.current?.division} size={72} />
            <p className="text-[12px] font-semibold text-dark">{s.current ? rankLabel(s.current) : 'Non classé'}</p>
          </div>
        </div>
        <div className="mt-auto">
          <RankProgressBar value={s.currentValue} start={goal.config?.start} target={s.target} />
        </div>
      </div>
    </button>
  )
}

export function TftIcon({ size = 44 }) {
  return <GameLogo kind="tft_master" size={size} />
}

// Création d'un objectif, en plein écran et en deux étapes :
// 1. choisir le type (grandes cartes), 2. renseigner les infos du type choisi.
export function NewGoalSheet({ user, goals, onClose, onCreated }) {
  const { dark: kaizen } = useTheme()
  const taken = new Set((goals ?? []).filter(g => g.kind !== DUO_KIND && !g.joined).map(g => g.kind))
  const duos = (goals ?? []).filter(g => g.kind === DUO_KIND && g.partner)
  const [kind, setKind] = useState(null) // null = étape 1
  const [dir, setDir] = useState('next')
  const [title, setTitle] = useState('')
  const [riotName, setRiotName] = useState('Haderos')
  const [riotTag, setRiotTag] = useState('')
  const [region, setRegion] = useState('euw')
  const [start, setStart] = useState({ tier: 'GOLD', division: 'IV', lp: 0 })
  const [target, setTarget] = useState(DEFAULT_TARGET)
  const [ranked, setRanked] = useState(null) // champs LoL / Valorant
  const rankedDef = isRankedKind(kind) ? RANKED[kind] : null
  const rankedValue = rankedDef ? (ranked?.kind === kind ? ranked.value : rankedNewDefaults(rankedDef)) : null
  const setRankedField = (patch) => setRanked({ kind, value: { ...rankedValue, ...patch } })
  const [partner, setPartner] = useState(null) // objectif à deux
  const [artists, setArtists] = useState([]) // objectif Artiste Pokémon
  const [cardLang, setCardLang] = useState('fr')
  const allArtists = useArtists()
  const me = useProfile(user)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)
  const type = GOAL_TYPES.find(t => t.kind === kind)

  const choose = (k) => {
    setDir('next'); setError(null)
    setKind(k); setTitle(GOAL_TYPES.find(t => t.kind === k)?.label ?? 'Objectif')
  }
  const backToTypes = () => { setDir('prev'); setError(null); setKind(null) }
  useBackClose(true, onClose)
  useBackClose(kind != null, backToTypes)

  const submit = async () => {
    if (!kind || taken.has(kind)) { setError('Cet objectif existe déjà.'); return }
    if (kind === DUO_KIND && !partner) { setError('Choisis la personne avec qui partager l’objectif.'); return }
    if (kind === ARTIST_KIND && !artists.length) { setError('Choisis au moins un artiste.'); return }
    setSaving(true)
    const { data, error } = await supabase.from('goals').insert({
      user_id: user.id,
      kind,
      title: title.trim() || type?.label,
      ...(kind === DUO_KIND ? { partner_id: partner.id } : {}),
      config: kind === DUO_KIND ? {}
        : kind === ARTIST_KIND ? newArtistConfig(artists, cardLang, allArtists)
        : kind === 'pokemon_master_set'
        ? { slots: {} }
        : rankedDef ? rankedConfig(rankedValue)
        : { riot_name: riotName.trim(), riot_tag: riotTag.trim().replace(/^#/, ''), region, target: { ...target, lp: Number(target.lp) || 0 }, start: { ...start, lp: Number(start.lp) || 0 } },
    }).select('id').single()
    setSaving(false)
    if (error) { setError(kind === DUO_KIND ? duoError(error) : error.message); return }
    if (kind === DUO_KIND) await notifyPartner(partner.id, personName(me), title.trim() || type?.label)
    onCreated(data.id)
  }

  const chrome = kaizen ? { backgroundImage: `url(${FOND_BAS})` } : {}
  const step = kind ? 2 : 1

  return (
    <div className="fixed inset-0 z-50 bg-base flex flex-col pc:left-side sheet-panel" data-animate-root>
      {/* En-tête : retour / fermer, titre, étape */}
      <div className="shrink-0 px-4 pt-4 pb-3 border-b border-line">
        <div className="max-w-xl mx-auto flex items-center gap-3">
          <button
            type="button"
            onClick={kind ? backToTypes : onClose}
            aria-label={kind ? 'Retour aux types' : 'Fermer'}
            className="w-10 h-10 shrink-0 rounded-full bg-surface border border-line flex items-center justify-center text-dark"
          >
            {kind ? (
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
            ) : (
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
            )}
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Étape {step} sur 2</p>
            <p className="text-[17px] font-semibold tracking-tight text-dark truncate">{kind ? type?.label : 'Nouvel objectif'}</p>
          </div>
        </div>
        <div className="max-w-xl mx-auto flex gap-1.5 mt-3">
          <div className="h-1 flex-1 rounded-full bg-aurora" />
          <div className="h-1 flex-1 rounded-full bg-line overflow-hidden">
            <div className="h-full rounded-full bg-aurora transition-all duration-500 ease-out" style={{ width: kind ? '100%' : '0%' }} />
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto">
        <div key={step} className={`max-w-xl mx-auto px-4 pt-6 ${kind ? 'pb-28' : 'pb-10'} flex flex-col gap-3 cal-slide-${dir}`}>
          {!kind ? (
            <>
              <div className="mb-2 px-1">
                <h2 className="text-[28px] leading-tight font-semibold tracking-tight text-dark">Quel est ton prochain défi ?</h2>
                <p className="text-[14px] text-muted mt-1">Choisis un type d’objectif : chacun a son propre suivi.</p>
              </div>
              {GOAL_TYPES.map(t => {
                const done = taken.has(t.kind)
                if (!t.ready) return (
                  <div key={t.kind} className="rounded-[24px] border border-dashed border-line-strong p-5 flex items-center gap-4">
                    <div className="w-[52px] h-[52px] shrink-0 rounded-full border border-dashed border-line-strong" />
                    <div>
                      <p className="text-[15px] font-semibold text-muted">{t.label}</p>
                      <p className="text-[12px] text-muted mt-0.5">{t.text}</p>
                    </div>
                  </div>
                )
                return (
                  <button
                    key={t.kind}
                    type="button"
                    disabled={done}
                    onClick={() => choose(t.kind)}
                    className={`group relative w-full text-left rounded-[24px] overflow-hidden border border-line bg-surface disabled:opacity-45 ${kaizen ? 'fond fond-bas' : ''}`}
                    style={chrome}
                  >
                    {kaizen && <div className="voile absolute inset-0 bg-gradient-to-r from-black/95 via-black/80 to-black/45" />}
                    <div className="relative p-5 flex items-center gap-4">
                      <TypeIcon kind={t.kind} size={52} />
                      <div className="flex-1 min-w-0">
                        <p className="text-[17px] font-semibold tracking-tight text-dark truncate">{t.label}</p>
                        <p className="text-[13px] text-muted mt-0.5 truncate">{t.short ?? t.text}</p>
                        {t.kind === DUO_KIND && duos.length > 0 && <span className="inline-block mt-2 max-w-full truncate text-[11px] font-medium px-2.5 py-1 rounded-full bg-soft text-muted">Déjà avec {duos.map(g => personFirstName(g.partner)).join(', ')}</span>}
                        {done && <span className="inline-block mt-2 text-[11px] font-medium px-2.5 py-1 rounded-full bg-soft text-muted">Déjà créé · un seul par type</span>}
                      </div>
                      {!done && (
                        <span className="w-9 h-9 shrink-0 rounded-full bg-soft flex items-center justify-center text-dark">
                          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l6 6-6 6" /></svg>
                        </span>
                      )}
                    </div>
                  </button>
                )
              })}
            </>
          ) : (
            <>
              {/* Rappel du type choisi */}
              <div className={`relative rounded-[24px] overflow-hidden border border-line bg-surface ${kaizen ? 'fond fond-bas' : ''}`} style={chrome}>
                {kaizen && <div className="voile absolute inset-0 bg-gradient-to-br from-black/90 via-black/70 to-black/30" />}
                <div className="relative p-5 flex items-center gap-4">
                  <TypeIcon kind={kind} size={60} />
                  <div className="flex-1 min-w-0">
                    <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Objectif choisi</p>
                    <p className="text-[20px] font-semibold tracking-tight text-dark mt-0.5">{type?.label}</p>
                    <button type="button" onClick={backToTypes} className="text-[12px] font-medium text-muted underline underline-offset-2 mt-1">Changer de type</button>
                  </div>
                </div>
              </div>

              <FormCard title="Nom">
                <input value={title} onChange={e => setTitle(e.target.value)} placeholder={type?.label} className="h-12 w-full rounded-[14px] bg-soft border border-line px-3.5 text-[15px] text-dark outline-none placeholder:text-muted/50" />
              </FormCard>

              {(kind === 'tft_master' || rankedDef) && (
                <FormCard title="Compte Riot" hint="Sert à importer tes parties automatiquement.">
                  <div className="flex gap-2">
                    <label className="flex flex-col gap-1.5 flex-1 min-w-0">
                      <span className="text-[12px] font-medium text-muted">Pseudo</span>
                      <input value={rankedDef ? rankedValue.riot_name : riotName} onChange={e => rankedDef ? setRankedField({ riot_name: e.target.value }) : setRiotName(e.target.value)} className="h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[15px] text-dark outline-none" />
                    </label>
                    <label className="flex flex-col gap-1.5 w-[84px] shrink-0">
                      <span className="text-[12px] font-medium text-muted">Tag</span>
                      <div className="h-11 w-full rounded-[14px] bg-soft border border-line flex items-center pl-3 text-[15px] text-muted">#<input value={rankedDef ? rankedValue.riot_tag : riotTag} onChange={e => rankedDef ? setRankedField({ riot_tag: e.target.value }) : setRiotTag(e.target.value)} placeholder="EUW" className="flex-1 min-w-0 bg-transparent pl-0.5 pr-2 text-dark placeholder:text-muted/50 outline-none" /></div>
                    </label>
                  </div>
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-muted">Serveur</span>
                    <select value={rankedDef ? rankedValue.region : region} onChange={e => rankedDef ? setRankedField({ region: e.target.value }) : setRegion(e.target.value)} className="h-11 w-full rounded-[14px] bg-soft border border-line pl-3 text-[15px] text-dark outline-none field-picker">
                      {(rankedDef ? rankedDef.regions : REGIONS).map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
                    </select>
                  </label>
                </FormCard>
              )}

              {(kind === 'tft_master' || rankedDef) && (
                <FormCard title="Progression">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-muted">Rang de départ</span>
                    {rankedDef
                      ? <RankChooser def={rankedDef} value={rankedValue.start} onChange={v => setRankedField({ start: v })} />
                      : <RankPicker value={start} onChange={setStart} />}
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-medium text-muted">Rang à atteindre</span>
                    {rankedDef
                      ? <RankChooser def={rankedDef} value={rankedValue.target} onChange={v => setRankedField({ target: v })} mode="target" start={rankedValue.start} />
                      : <TargetPicker value={target} onChange={setTarget} start={start} />}
                  </div>
                </FormCard>
              )}

              {kind === DUO_KIND && (
                <FormCard title="Avec qui ?" hint="Une seule personne par objectif. Tu peux en créer un autre avec quelqu’un d’autre.">
                  <SharePanel userId={user.id} draft max={1} shares={draftShares(partner ? [partner] : [])}
                    onAdd={p => { const no = duoTaken(goals, p, user.id); if (no) return no; setPartner(p); setError(null) }} onStop={() => setPartner(null)} />
                </FormCard>
              )}

              {kind === ARTIST_KIND && (
                <FormCard title="Langue des cartes" hint="Les françaises et les anglaises sont les listes les plus complètes. Tu pourras changer plus tard.">
                  <LangPicker value={cardLang} onChange={setCardLang} />
                </FormCard>
              )}
              {kind === ARTIST_KIND && (
                <FormCard title="Artistes" hint="Un ou plusieurs : toutes leurs cartes sont ajoutées d’un coup.">
                  <ArtistPicker value={artists} onChange={v => { setArtists(v); setError(null) }} lang={cardLang} />
                </FormCard>
              )}

              {kind === 'pokemon_master_set' && (
                <FormCard title="Comment ça marche">
                  {[
                    ['Un classeur', `${MAX_DEX} cases, une par Pokémon, rangées 4 par rangée.`],
                    ['Ta carte', 'Pour chaque Pokémon, tu choisis la carte japonaise que tu veux : AR, SAR, CHR ou V full art.'],
                    ['Le guide d’achat', 'Il compare les prix trouvés (€ ou ¥) au prix Cardmarket.'],
                  ].map(([h, txt], i) => (
                    <div key={h} className="flex gap-3">
                      <span className="w-7 h-7 shrink-0 rounded-full bg-soft text-[12px] font-semibold text-dark flex items-center justify-center">{i + 1}</span>
                      <div>
                        <p className="text-[14px] font-semibold text-dark">{h}</p>
                        <p className="text-[12.5px] text-muted leading-snug">{txt}</p>
                      </div>
                    </div>
                  ))}
                </FormCard>
              )}

              {error && <p className="text-[12px] px-1" style={{ color: teinte('#FF5A5F') }}>{error}</p>}
            </>
          )}
        </div>
      </div>

      {kind && (
        <div className="shrink-0 px-4 pt-3 pb-4 border-t border-line bg-base">
          <div className="max-w-xl mx-auto">
            <button onClick={submit} disabled={saving || (kind === DUO_KIND && !partner) || (kind === ARTIST_KIND && !artists.length)} className="w-full h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
              {saving ? 'Création…' : 'Créer l’objectif'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function FormCard({ title, hint, children }) {
  return (
    <section className="rounded-[22px] bg-surface border border-line p-4 flex flex-col gap-3">
      <div>
        <p className="text-[13px] font-semibold text-dark">{title}</p>
        {hint && <p className="text-[11.5px] text-muted mt-0.5">{hint}</p>}
      </div>
      {children}
    </section>
  )
}
