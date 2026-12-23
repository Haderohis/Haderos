import { GameLogo } from './GameLogo'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AnimatedNumber from './AnimatedNumber'
import BottomSheet from './BottomSheet'
import { DivisionBar, PointsStepper, TierCarousel, targetRules, useTargetAboveStart } from './RankSelect'
import EmptyState from './EmptyState'
import RiotKeyModal from './RiotKeyModal'
import { INCIDENTS, IncidentChip } from './TftParts'
import { MoreStatsButton, RankedDetailStats } from './ChallengeStats'
import { useInfiniteList } from '../hooks/useInfiniteList'
import { supabase } from '../lib/supabase'
import { useTheme } from '../contexts/ThemeContext'
import { FOND_BAS } from '../lib/visuels'
import {
  RANKED, apexBase, isApexTier, needsTargetLp, pastValues, rankName, rankValue, rankedStats, targetFor, targetName, tierDef,
} from '../lib/ranked'
import { teinte } from '../lib/palette'

// Challenge LoL / Challenge Valorant : même principe que Challenge TFT (lib/ranked.js pour les rangs).

const CORAL = teinte('#FF5A5F')
const NOMIN = { minWidth: 0, minHeight: 0 }
const chip = (on) => `h-8 px-3 shrink-0 rounded-full text-[12px] font-semibold border ${on ? 'bg-primary text-on-primary border-transparent' : 'bg-soft text-muted border-line'}`
const inputCls = 'h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[15px] text-dark placeholder:text-muted/60 outline-none'
const shortDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '')
const SYNC_ERRORS = {
  no_key: 'Clé Riot absente : ajoute le secret RIOT_API_KEY dans Supabase (Edge Functions → Secrets).',
  key_invalid: 'Clé Riot expirée : régénère-la sur developer.riotgames.com puis remplace le secret RIOT_API_KEY dans Supabase.',
  account_not_found: 'Compte Riot introuvable : vérifie le pseudo et le tag dans les réglages.',
  missing_riot_id: 'Ajoute ton tag Riot (la partie après le #) dans les réglages de l\u2019objectif.',
  rate_limited: 'Trop de requêtes vers Riot : réessaie dans 2 minutes.',
  not_signed_in: 'Session expirée : reconnecte-toi.',
}
const RESULTS = { win: { label: 'Victoire', short: 'V' }, loss: { label: 'Défaite', short: 'D' }, draw: { label: 'Nul', short: 'N' } }

function isMissingTable(error) {
  return !!error && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? ''))
}

// ── Icône de type : logo du jeu au dégradé aurore ──────────────────────────
export function RankedIcon({ kind, size = 44 }) {
  return <GameLogo kind={kind} size={size} />
}

// Emblème de rang dessiné aux couleurs du tier (pastilles = division)
export function RankEmblem({ def, tier, division, size = 64 }) {
  const td = tier ? tierDef(def, tier) : null
  const [light, dark] = td?.colors ?? [teinte('#3A3A40'), teinte('#1C1C1F')]
  const gid = `rk-${def.game}-${tier ?? 'none'}`
  const apex = !!td?.apex
  const pips = apex || !tier ? 0 : def.divisions.length - Math.max(0, def.divisions.indexOf(division ?? def.divisions[0]))
  const val = def.game === 'valorant'
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor={light} /><stop offset="1" stopColor={dark} />
        </linearGradient>
      </defs>
      {val ? (
        <>
          <path d="M32 4l26 26-26 30L6 30z" fill={`url(#${gid})`} opacity={tier ? 1 : 0.4} />
          <path d="M32 12l18 18-18 21-18-21z" fill={teinte('#0B0B0D')} opacity="0.55" />
          <path d="M32 12l18 18-18 21-18-21z" fill="none" stroke={light} strokeOpacity="0.7" strokeWidth="1.2" />
        </>
      ) : (
        <>
          <path d="M32 3l24 13.5v27L32 61 8 43.5v-27z" fill={`url(#${gid})`} opacity={tier ? 1 : 0.4} />
          <path d="M32 10l18 10.2v20.6L32 54 14 40.8V20.2z" fill={teinte('#0B0B0D')} opacity="0.55" />
          <path d="M32 10l18 10.2v20.6L32 54 14 40.8V20.2z" fill="none" stroke={light} strokeOpacity="0.7" strokeWidth="1.2" />
        </>
      )}
      {apex ? (
        <path d="M21 37l2.5-13 6 6L32 20l2.5 10 6-6L43 37z" fill={`url(#${gid})`} />
      ) : (
        <path d={val ? 'M32 20l7 10-7 10-7-10z' : 'M32 19l9 13-9 13-9-13z'} fill={`url(#${gid})`} />
      )}
      {Array.from({ length: pips }, (_, i) => (
        <circle key={i} cx={32 + (i - (pips - 1) / 2) * 6} cy={val ? 45 : 49} r="1.8" fill={light} />
      ))}
    </svg>
  )
}

// Choix d'un rang. mode 'start' : points saisis ; mode 'target' : points seulement pour un rang apex sans seuil fixe
// En mode 'target', start = rang de départ : les rangs plus bas (ou égaux) sont grisés et le rang visé est remonté si besoin.
export function RankChooser({ def, value, onChange, mode = 'start', start }) {
  const v = value ?? def.defaultStart
  const set = (patch) => onChange({ ...v, ...patch })
  const target = mode === 'target'
  const tiers = target ? def.tiers.slice(1) : def.tiers
  const rules = targetRules({
    tiers, divisions: def.divisions, start: target ? start : null,
    valueOf: (tier, division, lp) => rankValue(def, { tier, division, lp }),
    lpFree: (k) => needsTargetLp(def, k),
    defaultLp: (k) => tierDef(def, k)?.targetLp ?? 0,
  })
  useTargetAboveStart(rules, target ? v : null, onChange, start)
  const pick = (t) => {
    const next = { ...v, tier: t.key, division: t.apex ? null : (def.divisions.includes(v.division) ? v.division : def.divisions[0]), ...(target ? { lp: t.targetLp ?? 0 } : null) }
    onChange(target ? rules.clamp(next) : next)
  }
  const showLp = mode === 'start' || needsTargetLp(def, v.tier)
  const color = def.tiers.find(t => t.key === v.tier)?.colors?.[0]
  const apex = isApexTier(def, v.tier)
  return (
    <div className="flex flex-col gap-3">
      <TierCarousel tiers={tiers} value={v.tier} disabled={target ? (t => !rules.tierOk(t.key)) : undefined} emblem={(k, size) => <RankEmblem def={def} tier={k} division={isApexTier(def, k) ? null : v.division} size={size} />} onPick={pick} />
      {target ? (
        <>
          {!apex && <DivisionBar divisions={def.divisions} value={v.division} disabled={d => !rules.divOk(v.tier, d)} onChange={d => set({ division: d })} color={color} />}
          {showLp && (
            <div className="flex items-center gap-3">
              <span className="text-[12px] text-muted flex-1 leading-snug">Pas de seuil fixe : choisis les {def.unit} à atteindre.</span>
              <PointsStepper value={v.lp} onChange={lp => set({ lp })} unit={def.unit} step={50} min={rules.minLp(v.tier)} />
            </div>
          )}
        </>
      ) : (
        <div className="flex items-center gap-2">
          {!apex && <div className="flex-1 min-w-0"><DivisionBar divisions={def.divisions} value={v.division} onChange={d => set({ division: d })} color={color} /></div>}
          <div className="ml-auto"><PointsStepper value={v.lp} onChange={lp => set({ lp })} unit={def.unit} /></div>
        </div>
      )}
    </div>
  )
}

// Barre découpée par tier, du plus bas rang jusqu'au rang visé (comme Challenge TFT)
export function RankedBar({ def, value, target }) {
  if (value == null) return null
  const span = def.divisions.length * 100
  const goal = Math.max(1, rankValue(def, { ...target, lp: needsTargetLp(def, target.tier) ? target.lp : 0 }))
  const apexGoal = goal >= apexBase(def)
  const endTier = apexGoal ? def.tiers.findIndex(t => t.apex) : Math.max(1, Math.ceil(goal / span))
  const tiers = def.tiers.slice(0, endTier)
  const capped = Math.min(value, apexGoal ? apexBase(def) : goal)
  const fills = tiers.map((_, i) => Math.max(0, Math.min(1, (capped - i * span) / span)))
  const total = fills.reduce((a, b) => a + b, 0)
  const per = total > 0 ? Math.min(450, 1500 / total) : 0
  const ticks = def.divisions.slice(1).map((_, i) => ((i + 1) / def.divisions.length) * 100)
  const inTier = (i) => capped >= i * span && (capped < (i + 1) * span || (i === tiers.length - 1 && capped < goal))
  return (
    <div className="mt-4">
      <div className="flex items-center gap-2">
        <div className="flex-1 flex gap-[3px]">
          {tiers.map((t, i) => {
            const from = i * span
            const fill = fills[i]
            const before = fills.slice(0, i).reduce((a, b) => a + b, 0)
            const [light, dark] = t.colors
            const goalMark = !apexGoal && goal > from && goal < from + span ? ((goal - from) / span) * 100 : null
            return (
              <div key={t.key} className="relative flex-1 h-2.5 rounded-full overflow-visible" style={{ background: dark + '40' }}>
                <div className="bar-fill absolute inset-y-0 left-0 rounded-full" style={{ animationDelay: `${before * per}ms`, animationDuration: `${Math.max(fill * per, 1)}ms`, width: `${fill * 100}%`, background: `linear-gradient(90deg, ${dark}, ${light})` }} />
                {ticks.map(p => <span key={p} className="absolute top-0 bottom-0 w-px bg-black/50" style={{ left: `${p}%` }} />)}
                {goalMark != null && <span className="absolute -top-[3px] -bottom-[3px] w-[2px] rounded-full bg-white" style={{ left: `${goalMark}%` }} />}
                {inTier(i) && <span className="bar-dot absolute top-1/2 w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full bg-white border-2" style={{ animationDelay: `${(before + fill) * per}ms`, left: `${fill * 100}%`, borderColor: light }} />}
              </div>
            )
          })}
        </div>
        <RankEmblem def={def} tier={target.tier} division={target.division} size={22} />
      </div>
      <div className="flex gap-2 mt-1.5">
        <div className="flex-1 flex gap-[3px]">
          {tiers.map((t, i) => (
            <div key={t.key} className="flex-1 min-w-0 flex flex-col items-center overflow-visible">
              <span className="text-[10px] font-semibold whitespace-nowrap tracking-tight h-3.5 leading-[14px]" style={{ color: t.colors[0] }}>{inTier(i) ? t.label : ''}</span>
            </div>
          ))}
        </div>
        <span className="w-[22px]" />
      </div>
    </div>
  )
}

function ResultBadge({ result, size = 40, fluid = false }) {
  const r = RESULTS[result] ?? RESULTS.draw
  const style = fluid ? { width: '100%', aspectRatio: '1', fontSize: 12 } : { width: size, height: size, fontSize: size * 0.4 }
  return (
    <div className={`shrink-0 rounded-full flex items-center justify-center font-semibold ${result === 'win' ? 'bg-aurora text-black' : 'bg-soft border border-line text-dark'}`}
      style={{ ...style, ...(result === 'loss' ? { color: CORAL, borderColor: CORAL + '66' } : null) }}>
      {r.short}
    </div>
  )
}

function Delta({ def, delta, className = '' }) {
  if (delta == null) return <span className={`text-muted ${className}`}>–</span>
  return (
    <span className={`font-semibold ${delta > 0 ? 'text-aurora' : delta < 0 ? '' : 'text-muted'} ${className}`} style={delta < 0 ? { color: CORAL } : undefined}>
      {delta > 0 ? '+' : delta < 0 ? '−' : '±'}{Math.abs(delta)} {def.unit}
    </span>
  )
}

// ── Carte de l'accueil / de la liste des objectifs ───────────────────────────
export function RankedTile({ goal, games, onOpen }) {
  const def = RANKED[goal.kind]
  const { dark: kaizen } = useTheme()
  const s = rankedStats(def, goal, games)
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
            {s.reached ? (
              <p className="text-[30px] leading-tight font-semibold tracking-tight text-dark">{targetName(def, s.target)} atteint</p>
            ) : (
              <>
                <p className="text-[44px] leading-none font-semibold tracking-tight text-dark"><AnimatedNumber value={s.remaining ?? '–'} /><span className="text-[16px] text-muted font-medium ml-1">{def.unit}</span></p>
                <p className="text-[13px] text-muted mt-1">avant {targetName(def, s.target)}</p>
              </>
            )}
          </div>
          <div className="flex flex-col items-center gap-1 shrink-0">
            <RankEmblem def={def} tier={s.current?.tier} division={s.current?.division} size={72} />
            <p className="text-[12px] font-semibold text-dark">{s.current ? rankName(def, s.current) : 'Non classé'}</p>
          </div>
        </div>
        <div className="mt-auto">
          <RankedBar def={def} value={s.currentValue} target={s.target} />
        </div>
      </div>
    </button>
  )
}

// Champs du formulaire « Nouvel objectif » pour LoL / Valorant
export function RankedNewFields({ def, value, onChange }) {
  const set = (patch) => onChange({ ...value, ...patch })
  return (
    <>
      <div className="flex gap-2">
        <label className="flex flex-col gap-1.5 flex-1 min-w-0">
          <span className="text-[12px] font-medium text-muted">Pseudo Riot</span>
          <input value={value.riot_name} onChange={e => set({ riot_name: e.target.value })} className={inputCls} />
        </label>
        <label className="flex flex-col gap-1.5 w-[84px] shrink-0">
          <span className="text-[12px] font-medium text-muted">Tag</span>
          <div className="h-11 w-full rounded-[14px] bg-soft border border-line flex items-center pl-3 text-[15px] text-muted">#<input value={value.riot_tag} onChange={e => set({ riot_tag: e.target.value })} placeholder="EUW" className="flex-1 min-w-0 bg-transparent pl-0.5 pr-2 text-dark placeholder:text-muted/50 outline-none" /></div>
        </label>
        <label className="flex flex-col gap-1.5 w-[96px] shrink-0">
          <span className="text-[12px] font-medium text-muted">Serveur</span>
          <select value={value.region} onChange={e => set({ region: e.target.value })} className="h-11 w-full rounded-[14px] bg-soft border border-line pl-3 text-[15px] text-dark outline-none field-picker">
            {def.regions.map(r => <option key={r.key} value={r.key}>{r.label}</option>)}
          </select>
        </label>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Rang de départ</span>
        <RankChooser def={def} value={value.start} onChange={start => set({ start })} />
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Rang à atteindre</span>
        <RankChooser def={def} value={value.target} onChange={target => set({ target })} mode="target" start={value.start} />
      </div>
    </>
  )
}
export const rankedNewDefaults = (def) => ({ riot_name: 'Haderos', riot_tag: '', region: def.regions[0].key, start: def.defaultStart, target: def.defaultTarget })
export const rankedConfig = (v) => ({
  riot_name: v.riot_name.trim(), riot_tag: v.riot_tag.trim().replace(/^#/, ''), region: v.region,
  start: { ...v.start, lp: Number(v.start.lp) || 0 }, target: { ...v.target, lp: Number(v.target.lp) || 0 },
})

// ── Écran de l'objectif ──────────────────────────────────────────────────────
export function RankedGoal({ goal, user, onGoalChange, onDeleted }) {
  const def = RANKED[goal.kind]
  const { dark } = useTheme()
  const [games, setGames] = useState(null)
  const [missing, setMissing] = useState(false)
  const [sheet, setSheet] = useState(null) // { kind: 'game', game } | { kind: 'settings' } | { kind: 'stats' }

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('ranked_games').select('*').eq('goal_id', goal.id).order('played_at')
    if (isMissingTable(error)) setMissing(true)
    setGames(data ?? [])
  }, [goal.id])
  useEffect(() => { load() }, [load])
  const s = useMemo(() => rankedStats(def, goal, games ?? []), [def, goal, games])
  const recent = useMemo(() => [...s.list].reverse(), [s.list])
  const { shown, more, ref: endRef } = useInfiniteList(recent) // 10 parties, puis la suite en défilant (demande utilisateur)
  const closeSheet = useCallback(() => setSheet(null), [])

  // Synchro Riot (LoL seulement : l'API Valorant n'est pas ouverte aux clés de développeur)
  const [sync, setSync] = useState(null) // { running } | { ok, text } | { error, text }
  const [keyModal, setKeyModal] = useState(false)
  const runSync = useCallback(async (silent = false) => {
    if (!def.sync) return
    setSync({ running: true })
    const { data, error } = await supabase.functions.invoke(def.sync, { body: { goal_id: goal.id } })
    if (error || !data) {
      setSync(silent ? null : { error: true, text: `Synchro impossible : la fonction ${def.sync} n\u2019est pas encore déployée sur Supabase.` })
      return
    }
    if (data.error) {
      const henrik = def.syncKey === 'HENRIKDEV_API_KEY'
      const keyText = henrik && data.error === 'no_key' ? 'Clé HenrikDev absente : ajoute le secret HENRIKDEV_API_KEY dans Supabase (Edge Functions → Secrets).'
        : henrik && data.error === 'key_invalid' ? 'Clé HenrikDev refusée : vérifie le secret HENRIKDEV_API_KEY dans Supabase.'
        : data.error === 'api' ? `L’API HenrikDev ne répond pas (${data.status}) : réessaie plus tard.` : null
      const text = keyText ?? SYNC_ERRORS[data.error] ?? (data.error === 'db' ? 'Lance d\u2019abord ranked_games_riot_sync.sql dans Supabase.' : `Synchro impossible (${data.error}${data.status ? ' ' + data.status : ''}).`)
      setSync(silent && data.error === 'missing_riot_id' ? null : { error: true, text })
      if (data.error === 'key_invalid' && !henrik && (!silent || !sessionStorage.getItem('riot_key_modal'))) {
        sessionStorage.setItem('riot_key_modal', '1')
        setKeyModal(true)
      }
      return
    }
    setSync({ ok: true, text: data.imported ? `${data.imported} nouvelle${data.imported > 1 ? 's' : ''} partie${data.imported > 1 ? 's' : ''} importée${data.imported > 1 ? 's' : ''}` : 'À jour : aucune nouvelle partie classée' })
    onGoalChange()
    load()
  }, [def.sync, goal.id, load, onGoalChange])
  useEffect(() => { if (def.sync && goal.config?.riot_tag) runSync(true) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const saveGame = async (values) => {
    const g = sheet?.game
    const { error } = g?.id
      ? await supabase.from('ranked_games').update(values).eq('id', g.id)
      : await supabase.from('ranked_games').insert({ ...values, goal_id: goal.id, user_id: user.id, game: def.game })
    if (error) return error
    setSheet(null)
    load()
  }
  const deleteGame = async () => {
    await supabase.from('ranked_games').delete().eq('id', sheet.game.id)
    setSheet(null)
    load()
  }

  if (games == null) return <div className="h-[200px] rounded-[24px] bg-surface border border-line animate-pulse" />
  const n = s.list.length
  const last10 = s.list.slice(-10)
  const url = def.link(goal.config)
  const tName = targetName(def, s.target)

  return (
    <>
      <section
        className={`relative rounded-[24px] overflow-hidden border border-line bg-surface ${dark ? 'fond fond-bas' : ''}`}
        style={dark ? { backgroundImage: `url(${FOND_BAS})` } : undefined}
      >
        {dark && <div className="voile absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/10" />}
        <div className="relative p-5 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Objectif · {tName}</p>
            <button onClick={() => setSheet({ kind: 'settings' })} className="w-9 h-9 -mr-1 rounded-full bg-black/30 border border-line flex items-center justify-center text-dark" style={NOMIN} aria-label="Réglages de l'objectif">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
            </button>
          </div>
          {s.reached ? (
            <p className="text-[34px] leading-tight font-semibold tracking-tight text-dark">Objectif atteint</p>
          ) : (
            <p className="leading-none mt-1">
              <span className="text-[56px] font-semibold tracking-tight text-dark"><AnimatedNumber value={s.remaining ?? '–'} /></span>
              <span className="text-[18px] text-muted font-medium ml-1.5">{def.unit} avant {tName}</span>
            </p>
          )}
          <div className="flex items-center gap-2.5 mt-2">
            <RankEmblem def={def} tier={s.current?.tier} division={s.current?.division} size={40} />
            <p className="text-[15px] font-semibold text-dark">{s.current ? rankName(def, s.current) : 'Rang inconnu'}</p>
          </div>
          <p className="text-[12px] text-muted">
            {s.eta != null
              ? `≈ ${s.eta} partie${s.eta > 1 ? 's' : ''} au rythme des ${Math.min(20, n)} dernières (${s.perGame > 0 ? '+' : ''}${Math.round(s.perGame)} ${def.unit} par partie)`
              : n ? `Pas d’estimation : les dernières parties ne font pas monter les ${def.unit}.` : 'L’estimation apparaîtra après tes premières parties.'}
          </p>
          <RankedBar def={def} value={s.currentValue} target={s.target} />
          {def.sync && (
            <div className="flex items-center gap-2 mt-3">
              <button
                onClick={() => runSync(false)}
                disabled={sync?.running}
                className="h-9 px-3.5 rounded-full bg-black/30 border border-line-strong text-[12px] font-semibold text-dark flex items-center gap-2 disabled:opacity-60"
                style={NOMIN}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={sync?.running ? 'animate-spin' : ''}><path d="M21 12a9 9 0 1 1-2.6-6.4" /><path d="M21 3v6h-6" /></svg>
                {sync?.running ? 'Synchro…' : def.game === 'lol' ? 'Synchroniser avec Riot' : 'Synchroniser'}
              </button>
              {goal.config?.last_sync && !sync?.running && (
                <span className="text-[11px] text-muted truncate">maj {new Date(goal.config.last_sync).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
              )}
            </div>
          )}
        </div>
      </section>

      {keyModal && <RiotKeyModal kicker={def.title} onClose={() => setKeyModal(false)} onRetry={async () => { setKeyModal(false); await runSync() }} />}
      {sync?.text && (
        <div key={sync.text} className="sync-toast fixed left-4 right-4 bottom-[76px] z-30 max-w-md mx-auto rounded-[16px] border bg-elevated/95 backdrop-blur px-4 py-3 text-[13px] flex items-start gap-3 shadow-[0_12px_30px_-10px_rgb(0_0_0/0.8)]"
          style={sync.error ? { color: CORAL, borderColor: CORAL + '55', animationDuration: '7s' } : { borderColor: 'var(--c-line-strong, rgba(255,255,255,0.12))' }}
          onAnimationEnd={() => setSync(null)} role="status">
          <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${sync.error ? '' : 'bg-aurora'}`} style={sync.error ? { background: CORAL } : undefined} />
          <span className={`flex-1 ${sync.error ? '' : 'text-dark'}`}>{sync.text}</span>
          <button onClick={() => setSync(null)} className="text-muted" style={NOMIN} aria-label="Fermer">×</button>
        </div>
      )}

      {s.toReview > 0 && (
        <div className="rounded-[16px] bg-surface border border-line px-4 py-3 text-[13px] text-dark flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-aurora shrink-0" />
          {s.toReview} partie{s.toReview > 1 ? 's' : ''} à reviewer : touche-{s.toReview > 1 ? 'les' : 'la'} dans la liste.
        </div>
      )}

      {missing && <EmptyState kicker="Configuration" title="Table à créer" subtitle="Lance supabase/ranked_games.sql dans Supabase pour enregistrer tes parties." />}

      <section className="grid grid-cols-3 gap-2">
        <Stat label="Parties" value={n || '0'} />
        <Stat label="Victoires" value={s.winRate != null ? `${s.winRate} %` : '–'} accent={s.winRate >= 50} />
        <Stat label="KDA moyen" value={s.kda != null ? s.kda.toLocaleString('fr-FR', { maximumFractionDigits: 2 }) : '–'} />
        <Stat label={`${s.wins} V · ${s.losses} D`} value={s.wins - s.losses > 0 ? `+${s.wins - s.losses}` : s.wins - s.losses < 0 ? `−${s.losses - s.wins}` : '0'} accent={s.wins > s.losses} critical={s.losses > s.wins} />
        <Stat label={`${def.unit} gagnés`} value={s.gained != null ? `${s.gained > 0 ? '+' : s.gained < 0 ? '−' : ''}${Math.abs(s.gained)}` : '–'} accent={s.gained > 0} critical={s.gained < 0} />
        <Stat
          label={s.streak > 0 ? 'victoires' : s.streak < 0 ? 'défaites' : 'Série en cours'}
          value={s.streak ? <>{Math.abs(s.streak)}<span className="text-[12px] font-medium ml-1">de suite</span></> : '–'}
          accent={s.streak > 1}
          critical={s.streak < -1}
        />
      </section>

      {n > 0 && <MoreStatsButton text={def.game === 'lol' ? 'Champions, positions, objets' : 'Agents, cartes, armes'} onClick={() => setSheet({ kind: 'stats' })} />}

      {last10.length > 0 && (
        <section className="rounded-[24px] bg-surface border border-line p-4">
          <p className="text-[12px] text-muted mb-2.5">10 dernières parties</p>
          <div className="grid grid-cols-10 gap-1">
            {last10.map(g => <ResultBadge key={g.id} result={g.result} fluid />)}
          </div>
        </section>
      )}

      {s.topPicks.length > 0 && (
        <section className="rounded-[24px] bg-surface border border-line p-4">
          <p className="text-[12px] text-muted mb-2">{def.game === 'lol' ? 'Champions les plus joués' : 'Agents les plus joués'}</p>
          <div className="flex flex-col">
            {s.topPicks.map(p => {
              const wr = Math.round((p.wins / p.games) * 100)
              return (
                <div key={p.name} className="flex items-center gap-3 py-1.5">
                  <span className="flex-1 min-w-0 truncate text-[14px] font-semibold text-dark">{p.name}</span>
                  <span className="text-[12px] text-muted">{p.games} partie{p.games > 1 ? 's' : ''}</span>
                  <span className={`w-12 text-right text-[13px] font-semibold ${wr >= 50 ? 'text-aurora' : ''}`} style={wr < 50 ? { color: CORAL } : undefined}>{wr} %</span>
                </div>
              )
            })}
          </div>
        </section>
      )}

      <div className="flex items-center justify-between px-1 -mb-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Parties et reviews</p>
        {url && <a href={url} target="_blank" rel="noreferrer" className="text-[12px] text-accent underline underline-offset-2">{def.linkLabel}</a>}
      </div>
      {n === 0 ? (
        <EmptyState kicker={def.title} title="Aucune partie" subtitle="Ajoute ta première partie avec sa review." />
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map(g => (
            <button key={g.id} onClick={() => setSheet({ kind: 'game', game: g })} className="text-left rounded-[24px] bg-surface border border-line p-4 flex items-center gap-3" style={{ minHeight: 0 }}>
              <ResultBadge result={g.result} />
              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5 min-w-0">
                  <p className="text-[15px] font-semibold text-dark truncate">{[g.pick, def.roles?.find(r => r.key === g.role)?.label, g.map].filter(Boolean).join(' · ') || RESULTS[g.result]?.label}</p>
                  <IncidentChip incident={g.incident} />
                </div>
                <p className="text-[12px] text-muted truncate">
                  {shortDate(g.played_at)} · {g.tier ? rankName(def, g) : 'importée de Riot'}{g.kills != null && g.deaths != null ? ` · ${g.kills}/${g.deaths}/${g.assists ?? 0}` : ''}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1 shrink-0">
                {g.delta != null || g.tier ? <Delta def={def} delta={g.delta} className="text-[14px]" /> : null}
                {!g.comment?.trim() && <span className="text-[10px] font-semibold text-aurora w-fit">Review à écrire</span>}
              </div>
            </button>
          ))}
          {more && <div ref={endRef} className="h-px" aria-hidden="true" />}
        </div>
      )}

      <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto">
        <button onClick={() => setSheet({ kind: 'game', game: null })} className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold">
          Ajouter une partie
        </button>
      </div>

      {sheet?.kind === 'game' && (
        <RankedGameSheet def={def} game={sheet.game} lastRank={s.current} synced={!!def.sync && !!goal.config?.last_sync} games={games} missing={missing} onClose={() => setSheet(null)} onSave={saveGame} onDelete={deleteGame} />
      )}
      {sheet?.kind === 'stats' && <RankedDetailStats def={def} list={s.list} onClose={closeSheet} />}
      {sheet?.kind === 'settings' && (
        <RankedSettings def={def} goal={goal} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); onGoalChange() }} onDeleted={onDeleted} />
      )}
    </>
  )
}

function Stat({ label, value, accent, critical }) {
  return (
    <div className="rounded-[20px] bg-surface border border-line px-3 py-3 min-w-0">
      <p className={`text-[20px] font-semibold tracking-tight leading-none truncate ${accent ? 'text-aurora w-fit' : 'text-dark'}`} style={critical ? { color: CORAL } : undefined}>{typeof value === 'number' ? <AnimatedNumber value={value} /> : value}</p>
      <p className="text-[11px] text-muted mt-1.5 truncate">{label}</p>
    </div>
  )
}

function Suggestions({ items, value, onPick }) {
  const q = value.trim().toLowerCase()
  const list = items.filter(c => c.toLowerCase() !== q && (!q || c.toLowerCase().includes(q))).slice(0, 6)
  if (!list.length) return null
  return (
    <div className="-mt-2 flex flex-wrap gap-1.5">
      {list.map(c => (
        <button key={c} type="button" onPointerDown={e => e.preventDefault()} onClick={() => onPick(c)} style={NOMIN}
          className="h-8 px-3 rounded-full bg-surface border border-line-strong text-[12px] font-medium text-dark">{c}</button>
      ))}
    </div>
  )
}

function RankedGameSheet({ def, game, lastRank, synced = false, games, missing, onClose, onSave, onDelete }) {
  const isNew = !game?.id
  const imported = !!game?.match_id
  const [result, setResult] = useState(game?.result ?? null)
  const [rank, setRank] = useState(game ? { tier: game.tier, division: game.division, lp: game.lp } : (lastRank ?? def.defaultStart))
  const [pick, setPick] = useState(game?.pick ?? '')
  const [role, setRole] = useState(game?.role ?? null)
  const [map, setMap] = useState(game?.map ?? '')
  const [kda, setKda] = useState({ k: game?.kills ?? '', d: game?.deaths ?? '', a: game?.assists ?? '' })
  const [comment, setComment] = useState(game?.comment ?? '')
  const [incident, setIncident] = useState(game?.incident ?? null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [confirmDel, setConfirmDel] = useState(false)
  const ok = comment.trim().length > 0 && (imported || (result && (synced || rank?.tier)))
  const num = (x) => (x === '' || x == null ? null : Number(x))
  const pastPicks = useMemo(() => pastValues(games, 'pick'), [games])
  const pastMaps = useMemo(() => pastValues(games, 'map'), [games])

  const submit = async () => {
    if (!ok) return
    setSaving(true); setSaveError('')
    const err = await onSave({
      ...(imported ? null : {
        result,
        // Compte synchronisé : le rang n'est pas modifiable ici (la synchro le met à jour)
        ...(synced ? (isNew ? { tier: lastRank?.tier ?? null, division: lastRank?.division ?? null, lp: lastRank?.lp ?? 0 } : null) : {
          tier: rank.tier,
          division: isApexTier(def, rank.tier) ? null : (rank.division ?? def.divisions[0]),
          lp: Number(rank.lp) || 0,
        }),
      }),
      pick: pick.trim() || null,
      role: def.roles ? role : null,
      map: def.mapLabel ? (map.trim() || null) : null,
      kills: num(kda.k), deaths: num(kda.d), assists: num(kda.a),
      comment: comment.trim(),
      incident,
    })
    setSaving(false)
    if (err) setSaveError(missing ? 'Lance d’abord supabase/ranked_games.sql dans Supabase.' : 'Impossible d’enregistrer la partie.')
  }

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[20px] font-semibold tracking-tight text-dark">{isNew ? 'Nouvelle partie' : imported ? RESULTS[game.result]?.label : 'Modifier la partie'}</p>
          <p className="text-[12px] text-muted mt-0.5">{imported ? `Importée de Riot${game.tier ? ' · ' + rankName(def, game) : ''}` : isNew && lastRank ? `Avant la partie : ${rankName(def, lastRank)}` : 'Résultat, rang après la partie et review'}</p>
        </div>
        <button onClick={onClose} className="w-9 h-9 rounded-full bg-soft flex items-center justify-center text-muted" style={NOMIN} aria-label="Fermer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      {!imported && <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Résultat</span>
        <div className="flex gap-1.5">
          {Object.entries(RESULTS).filter(([k]) => def.draws || k !== 'draw').map(([k, r]) => (
            <button key={k} type="button" onClick={() => setResult(k)} style={{ ...NOMIN, ...(result === k && k === 'loss' ? { background: CORAL, color: '#fff', borderColor: 'transparent' } : null) }}
              className={`flex-1 h-11 rounded-[12px] text-[14px] font-semibold border ${result === k ? (k === 'win' ? 'bg-aurora text-black border-transparent' : 'bg-primary text-on-primary border-transparent') : 'bg-soft text-dark border-line'}`}>
              {r.label}
            </button>
          ))}
        </div>
      </div>}

      {!imported && synced && (
        <div className="rounded-[14px] bg-soft border border-line px-3.5 py-3 flex items-start gap-2.5">
          <span className="w-2 h-2 rounded-full bg-aurora mt-1.5 shrink-0" />
          <p className="text-[12px] text-muted leading-snug">Le rang n’est plus modifiable : il se met à jour tout seul à chaque synchro{lastRank ? ` (actuellement ${rankName(def, lastRank)})` : ''}.</p>
        </div>
      )}
      {!imported && !synced && <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Rang après la partie</span>
        <RankChooser def={def} value={rank} onChange={setRank} />
      </div>}

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">{def.pickLabel} (facultatif)</span>
        <input value={pick} onChange={e => setPick(e.target.value)} placeholder={def.pickPlaceholder} autoComplete="off" className={inputCls} />
      </label>
      <Suggestions items={pastPicks} value={pick} onPick={setPick} />

      {def.roles && (
        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-medium text-muted">Rôle (facultatif)</span>
          <div className="flex gap-1.5 flex-wrap">
            {def.roles.map(r => (
              <button key={r.key} type="button" onClick={() => setRole(role === r.key ? null : r.key)} className={chip(role === r.key)} style={NOMIN}>{r.label}</button>
            ))}
          </div>
        </div>
      )}

      {def.mapLabel && (
        <>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-muted">{def.mapLabel} (facultatif)</span>
            <input value={map} onChange={e => setMap(e.target.value)} placeholder={def.mapPlaceholder} autoComplete="off" className={inputCls} />
          </label>
          <Suggestions items={pastMaps} value={map} onPick={setMap} />
        </>
      )}

      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Kills / Morts / Assists (facultatif)</span>
        <div className="flex items-center gap-1.5">
          {['k', 'd', 'a'].map((f, i) => (
            <div key={f} className="flex items-center gap-1.5 flex-1">
              <input inputMode="numeric" value={kda[f]} onChange={e => setKda({ ...kda, [f]: e.target.value.replace(/\D/g, '') })} aria-label={['Kills', 'Morts', 'Assists'][i]}
                className="h-11 w-full rounded-[14px] bg-soft border border-line text-center text-[15px] font-semibold text-dark outline-none" />
              {i < 2 && <span className="text-muted">/</span>}
            </div>
          ))}
        </div>
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Review de la partie <span className="text-aurora">· obligatoire</span></span>
        <textarea value={comment} onChange={e => setComment(e.target.value)} rows={4}
          placeholder={def.game === 'lol' ? 'Ce qui a marché, les erreurs (lane, vision, objectifs, teamfights)…' : 'Ce qui a marché, les erreurs (placement, utilitaires, éco, communication)…'}
          className="w-full rounded-[14px] bg-soft border border-line px-3 py-2.5 text-[15px] text-dark placeholder:text-muted/60 outline-none resize-none" />
      </label>

      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Un problème pendant la partie ?</span>
        <div className="flex flex-wrap gap-1.5">
          {[{ key: null, label: 'Aucun' }, ...INCIDENTS].map(o => {
            const on = incident === o.key
            return (
              <button key={o.key ?? 'none'} type="button" onClick={() => setIncident(o.key)} style={{ ...NOMIN, ...(on && o.key ? { color: CORAL, borderColor: CORAL + '88', background: CORAL + '1A' } : null) }}
                className={`h-9 px-3.5 rounded-full border text-[13px] font-semibold ${on ? (o.key ? '' : 'bg-primary text-on-primary border-transparent') : 'bg-soft text-muted border-line'}`}>
                {o.label}
              </button>
            )
          })}
        </div>
      </div>

      {saveError && <p className="text-[12px]" style={{ color: CORAL }}>{saveError}</p>}
      <button onClick={submit} disabled={!ok || saving} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Enregistrement…' : !imported && !result ? 'Choisis le résultat' : !comment.trim() ? 'Écris ta review pour valider' : isNew ? 'Ajouter la partie' : 'Enregistrer'}
      </button>
      {!isNew && (
        confirmDel ? (
          <div className="flex gap-2">
            <button onClick={() => setConfirmDel(false)} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
            <button onClick={onDelete} className="flex-1 h-11 rounded-full text-[13px] font-semibold text-white" style={{ background: CORAL }}>Supprimer</button>
          </div>
        ) : (
          <button onClick={() => setConfirmDel(true)} className="h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>Supprimer la partie</button>
        )
      )}
    </BottomSheet>
  )
}

function RankedSettings({ def, goal, onClose, onSaved, onDeleted }) {
  const c = goal.config ?? {}
  const [title, setTitle] = useState(goal.title)
  const [value, setValue] = useState({
    riot_name: c.riot_name ?? '', riot_tag: c.riot_tag ?? '', region: c.region ?? def.regions[0].key,
    start: c.start ?? def.defaultStart, target: targetFor(def, goal),
  })
  const [confirmDel, setConfirmDel] = useState(false)
  const save = async () => {
    await supabase.from('goals').update({ title: title.trim() || goal.title, config: { ...c, ...rankedConfig(value) } }).eq('id', goal.id)
    onSaved()
  }
  const del = async () => {
    await supabase.from('goals').delete().eq('id', goal.id)
    onDeleted()
  }
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center gap-3">
        <RankedIcon kind={goal.kind} size={40} />
        <p className="text-[20px] font-semibold tracking-tight text-dark">Réglages</p>
      </div>
      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Nom de l'objectif</span>
        <input value={title} onChange={e => setTitle(e.target.value)} className={inputCls} />
      </label>
      <RankedNewFields def={def} value={value} onChange={setValue} />
      <button onClick={save} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold">Enregistrer</button>
      {confirmDel ? (
        <div className="flex gap-2">
          <button onClick={() => setConfirmDel(false)} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
          <button onClick={del} className="flex-1 h-11 rounded-full text-[13px] font-semibold text-white" style={{ background: CORAL }}>Supprimer l’objectif</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDel(true)} className="h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>Supprimer l’objectif et ses parties</button>
      )}
    </BottomSheet>
  )
}

