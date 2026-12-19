import { useCallback, useEffect, useRef, useState } from 'react'
import AnimatedNumber from './AnimatedNumber'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { useTheme } from '../contexts/ThemeContext'
import BottomSheet from './BottomSheet'
import EmptyState from './EmptyState'
import { RankPicker, RankProgressBar, TargetPicker, TierEmblem } from './TftParts'
import { DEFAULT_TARGET, REGIONS, goalTitle, rankLabel, targetLabel, tftStats } from '../lib/tft'
import chromeLiquide from '../assets/chrome-liquide.jpg'
import { PokeballIcon, pokemonProgress } from './PokemonSet'
import { MAX_DEX } from '../lib/pokemon'
import { RANKED, RANKED_KINDS, isRankedKind } from '../lib/ranked'
import { RankedIcon, RankedNewFields, RankedTile, rankedConfig, rankedNewDefaults } from './RankedChallenge'

export const KNOWN_KINDS = ['tft_master', ...RANKED_KINDS, 'pokemon_master_set']
export const TypeIcon = ({ kind, size }) => (kind === 'pokemon_master_set' ? <PokeballIcon size={size} /> : isRankedKind(kind) ? <RankedIcon kind={kind} size={size} /> : <TftIcon size={size} />)

// Objectifs : carrousel de l'accueil, cartes visuelles réutilisées par la page /goals, création.
// Chaque type d'objectif a son propre affichage (ici : tft_master). Un type ne peut exister qu'une fois.

export const GOAL_TYPES = [
  { kind: 'tft_master', label: 'Challenge TFT', text: 'Monter jusqu’au rang de ton choix sur Teamfight Tactics, avec une review de chaque partie.', ready: true },
  ...RANKED_KINDS.map(k => ({ kind: k, label: RANKED[k].title, text: RANKED[k].text, ready: true })),
  { kind: 'pokemon_master_set', label: 'Master Set Pokémon', text: 'Une carte japonaise (AR, SAR, CHR ou V full art) de chaque Pokémon, rangée dans un classeur.', ready: true },
  { kind: 'soon', label: 'D’autres objectifs', text: 'Bientôt.', ready: false },
]

// Types encore possibles (prêts et pas déjà créés)
export const availableTypes = (goals) => GOAL_TYPES.filter(t => t.ready && !(goals ?? []).some(g => g.kind === t.kind))

function isMissingTable(error) {
  return !!error && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? ''))
}

export function useGoals(user) {
  const [goals, setGoals] = useState(null)
  const [games, setGames] = useState([])
  const [missing, setMissing] = useState(false)
  const load = useCallback(async () => {
    if (!user) return
    const g = await supabase.from('goals').select('*').eq('user_id', user.id).eq('archived', false).order('position').order('created_at')
    if (isMissingTable(g.error)) { setMissing(true); setGoals([]); return }
    setGoals(g.data ?? [])
    const ids = (g.data ?? []).filter(x => x.kind === 'tft_master').map(x => x.id)
    if (ids.length) {
      const t = await supabase.from('tft_games').select('id, goal_id, placement, tier, division, lp, played_at').in('goal_id', ids).order('played_at')
      setGames(t.data ?? [])
    } else setGames([])
    // Parties LoL / Valorant (table ranked_games ; ignorée si pas encore créée)
    const rids = (g.data ?? []).filter(x => isRankedKind(x.kind)).map(x => x.id)
    if (rids.length) {
      const r = await supabase.from('ranked_games').select('id, goal_id, result, tier, division, lp, played_at').in('goal_id', rids).order('played_at')
      if (!r.error) setGames(prev => [...prev, ...(r.data ?? [])])
    }
  }, [user])
  useEffect(() => { load() }, [load])
  return { goals, games, missing, reload: load }
}

export default function GoalsCard({ user }) {
  const navigate = useNavigate()
  const { goals, games, missing } = useGoals(user)
  const [creating, setCreating] = useState(false)
  const [page, setPage] = useState(0)
  const track = useRef(null)

  if (!user) return null
  const canAdd = !missing && availableTypes(goals).length > 0
  const slides = (goals ?? []).filter(g => KNOWN_KINDS.includes(g.kind))
  const count = slides.length + (canAdd && slides.length ? 1 : 0)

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
      ) : slides.length === 0 ? (
        <button onClick={() => setCreating(true)} className="text-left w-full" style={{ minHeight: 0 }}>
          <EmptyState kicker="Objectifs" title="Aucun objectif" subtitle="Touche ici pour créer ton premier objectif." />
        </button>
      ) : (
        <>
          <div
            ref={track}
            onScroll={onScroll}
            className="-mx-4 px-4 flex gap-3 overflow-x-auto snap-x snap-mandatory scroll-px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
          >
            {slides.map(g => (
              <div key={g.id} className={`${count > 1 ? 'w-[86%]' : 'w-full'} shrink-0 snap-start flex`}>
                <GoalTile goal={g} games={games.filter(x => x.goal_id === g.id)} onOpen={() => navigate(`/goals/${g.id}`)} />
              </div>
            ))}
            {canAdd && (
              <div className="w-[86%] shrink-0 snap-start flex">
                <AddGoalTile onClick={() => setCreating(true)} />
              </div>
            )}
          </div>
          {count > 1 && (
            <div className="flex justify-center gap-1.5">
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
  if (goal.kind === 'pokemon_master_set') return <PokemonTile goal={goal} onOpen={onOpen} />
  if (isRankedKind(goal.kind)) return <RankedTile goal={goal} games={games} onOpen={onOpen} />
  return <TftTile goal={goal} games={games} onOpen={onOpen} />
}

function PokemonTile({ goal, onOpen }) {
  const { theme } = useTheme()
  const kaizen = theme === 'kaizen'
  const p = pokemonProgress(goal)
  return (
    <button
      onClick={onOpen}
      className={`relative w-full h-full text-left rounded-[24px] overflow-hidden border border-line bg-surface ${kaizen ? 'bg-cover bg-center' : ''}`}
      style={{ minHeight: 184, ...(kaizen ? { backgroundImage: `url(${chromeLiquide})` } : {}) }}
    >
      {kaizen && <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/30" />}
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
  const { theme } = useTheme()
  const s = tftStats(goal, games)
  const kaizen = theme === 'kaizen'
  return (
    <button
      onClick={onOpen}
      className={`relative w-full h-full text-left rounded-[24px] overflow-hidden border border-line bg-surface ${kaizen ? 'bg-cover bg-center' : ''}`}
      style={{ minHeight: 184, ...(kaizen ? { backgroundImage: `url(${chromeLiquide})` } : {}) }}
    >
      {kaizen && <div className="absolute inset-0 bg-gradient-to-r from-black/90 via-black/70 to-black/30" />}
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
  return (
    <div className="shrink-0 rounded-full bg-surface border border-line flex items-center justify-center" style={{ width: size, height: size }}>
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id="tft-ic" x1="0" x2="1" y1="0" y2="1">
            <stop offset="0" stopColor="#7FD4F0" /><stop offset="0.5" stopColor="#F3A6C8" /><stop offset="1" stopColor="#FF8A4C" />
          </linearGradient>
        </defs>
        {/* Hexagone (plateau TFT) + couronne */}
        <path d="M12 2.5l8.2 4.75v9.5L12 21.5l-8.2-4.75v-9.5z" stroke="url(#tft-ic)" strokeWidth="1.8" strokeLinejoin="round" />
        <path d="M7.5 14.5l1-5 2.2 2.4L12 8l1.3 3.9 2.2-2.4 1 5z" fill="url(#tft-ic)" />
      </svg>
    </div>
  )
}

export function NewGoalSheet({ user, goals, onClose, onCreated }) {
  const taken = new Set((goals ?? []).map(g => g.kind))
  const [kind, setKind] = useState(() => availableTypes(goals)[0]?.kind ?? null)
  const [title, setTitle] = useState(() => GOAL_TYPES.find(t => t.kind === availableTypes(goals)[0]?.kind)?.label ?? 'Objectif')
  const pickKind = (k) => { setKind(k); setTitle(GOAL_TYPES.find(t => t.kind === k)?.label ?? title) }
  const [riotName, setRiotName] = useState('Haderos')
  const [riotTag, setRiotTag] = useState('')
  const [region, setRegion] = useState('euw')
  const [start, setStart] = useState({ tier: 'GOLD', division: 'IV', lp: 0 })
  const [target, setTarget] = useState(DEFAULT_TARGET)
  const [ranked, setRanked] = useState(null) // champs LoL / Valorant
  const rankedDef = isRankedKind(kind) ? RANKED[kind] : null
  const rankedValue = rankedDef ? (ranked?.kind === kind ? ranked.value : rankedNewDefaults(rankedDef)) : null
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const submit = async () => {
    if (!kind || taken.has(kind)) { setError('Cet objectif existe déjà.'); return }
    setSaving(true)
    const { data, error } = await supabase.from('goals').insert({
      user_id: user.id,
      kind,
      title: title.trim() || GOAL_TYPES.find(t => t.kind === kind)?.label,
      config: kind === 'pokemon_master_set'
        ? { slots: {} }
        : rankedDef ? rankedConfig(rankedValue)
        : { riot_name: riotName.trim(), riot_tag: riotTag.trim().replace(/^#/, ''), region, target: { ...target, lp: Number(target.lp) || 0 }, start: { ...start, lp: Number(start.lp) || 0 } },
    }).select('id').single()
    setSaving(false)
    if (error) { setError(error.message); return }
    onCreated(data.id)
  }

  return (
    <BottomSheet onClose={onClose}>
      <div>
        <p className="text-[20px] font-semibold tracking-tight text-dark">Nouvel objectif</p>
        <p className="text-[12px] text-muted mt-0.5">Chaque type d'objectif a son propre suivi.</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {GOAL_TYPES.map(t => (
          <button
            key={t.kind}
            type="button"
            disabled={!t.ready || taken.has(t.kind)}
            onClick={() => pickKind(t.kind)}
            className={`text-left rounded-[18px] border p-3 flex flex-col gap-1 disabled:opacity-40 ${kind === t.kind ? 'bg-surface border-line-strong' : 'bg-soft border-line'}`}
            style={{ minHeight: 0 }}
          >
            {t.ready ? <TypeIcon kind={t.kind} size={34} /> : <div className="w-[34px] h-[34px] rounded-full bg-surface border border-line" />}
            <span className="text-[14px] font-semibold text-dark mt-1">{t.label}</span>
            <span className="text-[11px] text-muted leading-snug">{taken.has(t.kind) ? 'Déjà créé : un seul par type.' : t.text}</span>
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Nom de l'objectif</span>
        <input value={title} onChange={e => setTitle(e.target.value)} className="h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[15px] text-dark outline-none" />
      </label>
      {kind === 'tft_master' && <>
      <div className="flex gap-2">
        <label className="flex flex-col gap-1.5 flex-1 min-w-0">
          <span className="text-[12px] font-medium text-muted">Pseudo Riot</span>
          <input value={riotName} onChange={e => setRiotName(e.target.value)} className="h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[15px] text-dark outline-none" />
        </label>
        <label className="flex flex-col gap-1.5 w-[84px] shrink-0">
          <span className="text-[12px] font-medium text-muted">Tag</span>
          <div className="h-11 w-full rounded-[14px] bg-soft border border-line flex items-center pl-3 text-[15px] text-muted">#<input value={riotTag} onChange={e => setRiotTag(e.target.value)} placeholder="EUW" className="flex-1 min-w-0 bg-transparent pl-0.5 pr-2 text-dark placeholder:text-muted/50 outline-none" /></div>
        </label>
        <label className="flex flex-col gap-1.5 w-[96px] shrink-0">
          <span className="text-[12px] font-medium text-muted">Serveur</span>
          <select value={region} onChange={e => setRegion(e.target.value)} className="h-11 w-full rounded-[14px] bg-soft border border-line pl-3 text-[15px] text-dark outline-none field-picker">
            {REGIONS.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Rang de départ</span>
        <RankPicker value={start} onChange={setStart} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Rang à atteindre</span>
        <TargetPicker value={target} onChange={setTarget} />
      </div>
      </>}
      {rankedDef && <RankedNewFields def={rankedDef} value={rankedValue} onChange={value => setRanked({ kind, value })} />}
      {kind === 'pokemon_master_set' && (
        <p className="text-[12px] text-muted leading-snug">Un classeur de {MAX_DEX} cases, 4 par rangée : pour chaque Pokémon tu choisis la carte japonaise que tu veux (AR, SAR, CHR ou V full art), puis le guide d’achat compare les prix trouvés (€ ou ¥) au prix Cardmarket.</p>
      )}
      {error && <p className="text-[12px]" style={{ color: '#FF5A5F' }}>{error}</p>}
      <button onClick={submit} disabled={saving || !kind} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Création…' : 'Créer l’objectif'}
      </button>
    </BottomSheet>
  )
}
