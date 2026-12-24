import { useEffect, useRef, useState } from 'react'
import BottomSheet from './BottomSheet'
import { DivisionBar, PointsStepper, TierCarousel, targetRules, useTargetAboveStart } from './RankSelect'
import { TIERS, DIVISIONS, TIER_COLORS, APEX_TARGET_LP, MASTER_VALUE, isApex, ladder, rankLabel, targetValue } from '../lib/tft'
import { champName } from '../lib/tftChampions'
import { teinte } from '../lib/palette'

const CORAL = teinte('#FF5A5F')

// Problème pendant une partie (colonne tft_games.incident, migration tft_games_incident.sql)
export const INCIDENTS = [
  { key: 'crash', label: 'Crash / déco', short: 'Crash' },
  { key: 'afk', label: 'AFK', short: 'AFK' },
  { key: 'other', label: 'Autre souci', short: 'Souci' },
]
export const incidentLabel = (k) => INCIDENTS.find(i => i.key === k)?.short ?? null

// Petit indicateur affiché dans la liste des parties
export function IncidentChip({ incident }) {
  if (!incident) return null
  return (
    <span className="shrink-0 inline-flex items-center gap-1 h-5 px-1.5 rounded-full border text-[10px] font-semibold"
      style={{ color: CORAL, borderColor: CORAL + '55', background: CORAL + '14' }}>
      <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M12 3.5L2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.01" /></svg>
      {incidentLabel(incident)}
    </span>
  )
}
const NOMIN = { minWidth: 0, minHeight: 0 }

// Pastille de place : 1 = aurore, 2-4 = clair, 5-6 = neutre, 7-8 = corail
export function PlacementBadge({ placement, size = 40, fluid = false }) {
  const top1 = placement === 1
  const top4 = placement <= 4
  const bad = placement >= 7
  return (
    <div
      className={`shrink-0 rounded-full flex items-center justify-center font-semibold tracking-tight ${top1 ? 'bg-aurora text-black' : top4 ? 'bg-primary text-on-primary' : 'bg-soft text-dark border border-line'}`}
      style={{ ...(fluid ? { width: '100%', aspectRatio: '1', fontSize: 12 } : { width: size, height: size, fontSize: size * 0.42 }), ...(bad ? { color: CORAL, borderColor: CORAL + '66' } : null) }}
    >
      {placement}
    </div>
  )
}

export function DeltaLp({ delta, className = '' }) {
  if (delta == null) return <span className={`text-muted ${className}`}>–</span>
  const tone = delta > 0 ? 'text-aurora' : delta < 0 ? '' : 'text-muted'
  return (
    <span className={`font-semibold ${tone} ${className}`} style={delta < 0 ? { color: CORAL } : undefined}>
      {delta > 0 ? '+' : delta < 0 ? '−' : '±'}{Math.abs(delta)} LP
    </span>
  )
}

const chip = (on) => `h-8 px-3 shrink-0 rounded-full text-[12px] font-semibold border ${on ? 'bg-primary text-on-primary border-transparent' : 'bg-soft text-muted border-line'}`

export function RankPicker({ value, onChange }) {
  const v = value ?? { tier: 'GOLD', division: 'IV', lp: 0 }
  const set = (patch) => onChange({ ...v, ...patch })
  const tiers = TIERS.slice(0, 9).map(t => ({ ...t, colors: TIER_COLORS[t.key] }))
  return (
    <div className="flex flex-col gap-3">
      <TierCarousel tiers={tiers} value={v.tier} emblem={(k, size) => <TierEmblem tier={k} division={isApex(k) ? null : v.division} size={size} />} onPick={t => set({ tier: t.key, division: isApex(t.key) ? null : (v.division ?? 'IV') })} />
      <div className="flex items-center gap-2">
        {!isApex(v.tier) && <div className="flex-1 min-w-0"><DivisionBar divisions={DIVISIONS} value={v.division} onChange={d => set({ division: d })} color={TIER_COLORS[v.tier]?.[0]} /></div>}
        <div className="ml-auto"><PointsStepper value={v.lp} onChange={lp => set({ lp })} unit="LP" /></div>
      </div>
    </div>
  )
}

// Ajout / modification d'une partie. La review est obligatoire.
export function GameSheet({ game, lastRank, synced = false, pastComps = [], champions, compName = '', onClose, onSave, onDelete }) {
  const isNew = !game?.id
  const imported = !!game?.match_id
  const [placement, setPlacement] = useState(game?.placement ?? null)
  const [rank, setRank] = useState(game ? { tier: game.tier, division: game.division, lp: game.lp } : (lastRank ?? { tier: 'GOLD', division: 'IV', lp: 0 }))
  const [comp, setComp] = useState(compName) // nom lisible ; « 6 DA_Arcanist19 » reste tel quel en base tant qu'on ne le change pas
  const compValue = comp === compName ? game?.comp ?? null : comp.trim() || null
  const [comment, setComment] = useState(game?.comment ?? '')
  const [incident, setIncident] = useState(game?.incident ?? null)
  const [saveError, setSaveError] = useState('')
  const [saving, setSaving] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const ok = placement && comment.trim().length > 0 && (imported || synced || rank?.tier)

  const submit = async () => {
    if (!ok) return
    setSaving(true)
    setSaveError('')
    // La colonne incident n'est envoyée que si besoin : sans la migration, les parties normales s'enregistrent quand même
    const extra = incident || game?.incident ? { incident } : {}
    const err = await onSave(imported ? { comp: compValue, comment: comment.trim(), ...extra } : {
      ...extra,
      placement,
      // Compte synchronisé : le rang n'est pas modifiable ici (la synchro le met à jour)
      ...(synced ? (isNew ? { tier: lastRank?.tier ?? null, division: lastRank?.division ?? null, lp: lastRank?.lp ?? 0 } : null) : {
        tier: rank.tier,
        division: isApex(rank.tier) ? null : (rank.division ?? 'IV'),
        lp: Number(rank.lp) || 0,
      }),
      comp: compValue,
      comment: comment.trim(),
    })
    setSaving(false)
    if (err) setSaveError(incident ? 'Impossible d’enregistrer le problème : lance d’abord le SQL tft_games_incident.sql dans Supabase.' : 'Impossible d’enregistrer la partie.')
  }

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[20px] font-semibold tracking-tight text-dark">{isNew ? 'Nouvelle partie' : imported ? `${game.placement}${game.placement === 1 ? 're' : 'e'} place` : 'Modifier la partie'}</p>
          <p className="text-[12px] text-muted mt-0.5">{imported ? `Importée de Riot${game.tier ? ' · ' + rankLabel(game) : ''}` : isNew && lastRank ? `Avant la partie : ${rankLabel(lastRank)}` : 'Place, rang après la partie et review'}</p>
        </div>
        <button onClick={onClose} className="w-9 h-9 rounded-full bg-soft flex items-center justify-center text-muted" style={NOMIN} aria-label="Fermer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      {!imported && <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Place</span>
        <div className="grid grid-cols-8 gap-1.5">
          {[1, 2, 3, 4, 5, 6, 7, 8].map(p => (
            <button key={p} type="button" onClick={() => setPlacement(p)} className={`h-11 rounded-[12px] text-[16px] font-semibold border ${placement === p ? (p === 1 ? 'bg-aurora text-black border-transparent' : 'bg-primary text-on-primary border-transparent') : 'bg-soft text-dark border-line'}`} style={NOMIN}>
              {p}
            </button>
          ))}
        </div>
      </div>}

      {!imported && synced && (
        <div className="rounded-[14px] bg-soft border border-line px-3.5 py-3 flex items-start gap-2.5">
          <span className="w-2 h-2 rounded-full bg-aurora mt-1.5 shrink-0" />
          <p className="text-[12px] text-muted leading-snug">Le rang n’est plus modifiable : il se met à jour tout seul à chaque synchro{lastRank ? ` (actuellement ${rankLabel(lastRank)})` : ''}.</p>
        </div>
      )}
      {!imported && !synced && <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Rang après la partie</span>
        <RankPicker value={rank} onChange={setRank} />
      </div>}

      {/* Champions de la partie, sous les yeux pour donner un titre à la compo (demande utilisateur) */}
      {game?.units?.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-medium text-muted">Champions joués</span>
          <ul className="grid grid-cols-6 gap-x-1.5 gap-y-3">
            {sortUnits(game.units).map((u, i) => (
              <li key={i} className="min-w-0 flex flex-col items-center gap-2">
                <ChampionIcon unit={u} champions={champions} size={42} />
                <span className="w-full text-center text-[10px] leading-tight text-muted truncate">{champName(u.id, champions)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Compo jouée (facultatif)</span>
        <input value={comp} onChange={e => setComp(e.target.value)} placeholder="Ex. Reroll Jinx, Fast 9…" autoComplete="off" className="h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[15px] text-dark placeholder:text-muted/60 outline-none" />
      </label>
      {/* Autocomplétion : compos déjà jouées qui correspondent à la saisie (les plus jouées d'abord) */}
      {(() => {
        const q = comp.trim().toLowerCase()
        const list = pastComps.filter(c => c.toLowerCase() !== q && (!q || c.toLowerCase().includes(q))).slice(0, 6)
        if (!list.length) return null
        return (
          <div className="-mt-2 flex flex-wrap gap-1.5">
            {list.map(c => (
              <button key={c} type="button" onPointerDown={e => e.preventDefault()} onClick={() => setComp(c)} style={{ minWidth: 0, minHeight: 0 }}
                className="h-8 px-3 rounded-full bg-surface border border-line-strong text-[12px] font-medium text-dark">
                {c}
              </button>
            ))}
          </div>
        )
      })()}

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Review de la partie <span className="text-aurora">· obligatoire</span></span>
        <textarea
          value={comment}
          onChange={e => setComment(e.target.value)}
          rows={4}
          placeholder="Ce qui a marché, les erreurs (eco, positionnement, items, pivot)…"
          className="w-full rounded-[14px] bg-soft border border-line px-3 py-2.5 text-[15px] text-dark placeholder:text-muted/60 outline-none resize-none"
        />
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
        {saving ? 'Enregistrement…' : !placement ? 'Choisis ta place' : !comment.trim() ? 'Écris ta review pour valider' : isNew ? 'Ajouter la partie' : 'Enregistrer'}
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

// Choix du rang visé (objectif Challenge TFT) : tier + division ; LP visés pour Grandmaster / Challenger
// Jamais plus bas que le rang de départ (start) : les rangs trop bas sont grisés.
export function TargetPicker({ value, onChange, start }) {
  const v = value ?? { tier: 'MASTER', division: null, lp: 0 }
  const set = (patch) => onChange({ ...v, ...patch })
  const tiers = TIERS.slice(1).map(t => ({ ...t, apex: isApex(t.key), colors: TIER_COLORS[t.key] }))
  const rules = targetRules({
    tiers, divisions: DIVISIONS, start,
    valueOf: (tier, division, lp) => ladder({ tier, division, lp }),
    lpFree: (k) => isApex(k) && k !== 'MASTER',
    defaultLp: (k) => APEX_TARGET_LP[k] ?? 0,
  })
  useTargetAboveStart(rules, v, onChange, start)
  const pick = (k) => onChange(rules.clamp({ tier: k, division: isApex(k) ? null : (v.division ?? 'IV'), lp: APEX_TARGET_LP[k] ?? 0 }))
  const lpTarget = isApex(v.tier) && v.tier !== 'MASTER'
  return (
    <div className="flex flex-col gap-3">
      <TierCarousel tiers={tiers} value={v.tier} disabled={t => !rules.tierOk(t.key)} emblem={(k, size) => <TierEmblem tier={k} division={isApex(k) ? null : v.division} size={size} />} onPick={t => pick(t.key)} />
      {!isApex(v.tier) && <DivisionBar divisions={DIVISIONS} value={v.division} disabled={d => !rules.divOk(v.tier, d)} onChange={d => set({ division: d })} color={TIER_COLORS[v.tier]?.[0]} />}
      {lpTarget && (
        <div className="flex items-center gap-3">
          <span className="text-[12px] text-muted flex-1 leading-snug">Pas de seuil fixe : choisis les LP à atteindre au-dessus de Master.</span>
          <PointsStepper value={v.lp} onChange={lp => set({ lp })} unit="LP" step={50} min={rules.minLp(v.tier)} />
        </div>
      )}
    </div>
  )
}

// Emblème de rang dessiné (bouclier hexagonal aux couleurs du tier, couronne pour Master et plus)
export function TierEmblem({ tier, division, size = 64 }) {
  const [light, dark] = TIER_COLORS[tier] ?? [teinte('#3A3A40'), teinte('#1C1C1F')]
  const gid = `tier-${tier ?? 'none'}`
  const apex = isApex(tier)
  const pips = apex || !tier ? 0 : 4 - Math.max(0, DIVISIONS.indexOf(division ?? 'IV'))
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0.6" y2="1">
          <stop offset="0" stopColor={light} /><stop offset="1" stopColor={dark} />
        </linearGradient>
      </defs>
      <path d="M32 3l24 13.5v27L32 61 8 43.5v-27z" fill={`url(#${gid})`} opacity={tier ? 1 : 0.4} />
      <path d="M32 10l18 10.2v20.6L32 54 14 40.8V20.2z" fill={teinte('#0B0B0D')} opacity="0.55" />
      <path d="M32 10l18 10.2v20.6L32 54 14 40.8V20.2z" fill="none" stroke={light} strokeOpacity="0.7" strokeWidth="1.2" />
      {apex ? (
        <path d="M21 39l2.5-13 6 6L32 22l2.5 10 6-6L43 39z" fill={`url(#${gid})`} />
      ) : (
        <path d="M32 19l9 13-9 13-9-13z" fill={`url(#${gid})`} />
      )}
      {Array.from({ length: pips }, (_, i) => (
        <circle key={i} cx={32 + (i - (pips - 1) / 2) * 6} cy="49" r="1.8" fill={light} />
      ))}
    </svg>
  )
}

// Champions d'une partie : les plus chers d'abord, puis les plus étoilés
export const sortUnits = (units) => [...(units ?? [])].sort((a, b) => (b.rarity ?? 0) - (a.rarity ?? 0) || (b.tier ?? 0) - (a.tier ?? 0))

// Icône de champion (Data Dragon) avec étoiles ; initiales si l'image manque
export function ChampionIcon({ unit, champions, size = 34 }) {
  const [broken, setBroken] = useState(false)
  const hit = champions?.[String(unit.id).toLowerCase()]
  const name = champName(unit.id, champions)
  const rarityRing = [teinte('#8A8A93'), '#3FB97A', '#3F8CE0', '#B04FE0', '#E3A83A', '#E3A83A', teinte('#FF8A4C')][unit.rarity ?? 0] ?? teinte('#8A8A93')
  return (
    <div className="relative shrink-0" style={{ width: size }} title={name}>
      <div className="rounded-[10px] overflow-hidden bg-soft flex items-center justify-center" style={{ width: size, height: size, boxShadow: `inset 0 0 0 1.5px ${rarityRing}` }}>
        {hit?.url && !broken
          ? <img src={hit.url} alt={name} loading="lazy" onError={() => setBroken(true)} className="w-full h-full object-cover" />
          : <span className="text-[10px] font-semibold text-dark">{name.slice(0, 3)}</span>}
      </div>
      {unit.tier > 1 && (
        <span className="absolute -bottom-1.5 left-1/2 -translate-x-1/2 text-[8px] leading-none px-1 py-[1px] rounded-full bg-base border border-line" style={{ color: unit.tier >= 3 ? '#F6DC8A' : '#C7D2DA' }}>
          {'★'.repeat(Math.min(unit.tier, 4))}
        </span>
      )}
    </div>
  )
}

// Barre de progression découpée par rang, de Fer jusqu'au rang visé (Master par défaut) :
// un segment par tier (couleur du tier), traits pour les divisions, point = rang actuel.
export function RankProgressBar({ value, start, target }) {
  if (value == null) return null
  // Toujours depuis le plus bas niveau (Fer) jusqu'au rang visé (demande utilisateur)
  const first = 0
  const goal = target?.tier ? targetValue(target) : MASTER_VALUE
  const apexGoal = goal >= MASTER_VALUE
  // Rang visé dans un tier (ex. Or II) : le segment de ce tier est inclus et se remplit jusqu'à la division visée
  const endTier = apexGoal ? 7 : Math.max(1, Math.ceil(goal / 400))
  const tiers = TIERS.slice(first, endTier)
  const capped = Math.min(value, apexGoal ? MASTER_VALUE : goal)
  const showDivisions = tiers.length <= 3
  // Animation en un seul balayage : du plus bas niveau jusqu'au rang actuel.
  // Chaque segment démarre quand le précédent est plein, à vitesse constante.
  const fills = tiers.map((_, i) => Math.max(0, Math.min(1, (capped - (first + i) * 400) / 400)))
  const total = fills.reduce((a, b) => a + b, 0)
  const per = total > 0 ? Math.min(450, 1500 / total) : 0
  return (
    <div className="mt-4">
      <div className="flex items-center gap-2">
        <div className="flex-1 flex gap-[3px]">
          {tiers.map((t, i) => {
            const from = (first + i) * 400
            const fill = fills[i]
            const before = fills.slice(0, i).reduce((a, b) => a + b, 0)
            const last = fill < 1 || i === tiers.length - 1 || fills[i + 1] === 0
            const [light, dark] = TIER_COLORS[t.key]
            const here = capped >= from && (capped < from + 400 || (i === tiers.length - 1 && capped < goal))
            const goalMark = !apexGoal && goal > from && goal < from + 400 ? (goal - from) / 4 : null
            return (
              <div key={t.key} className="relative flex-1 h-2.5 rounded-full overflow-visible" style={{ background: dark + '40' }}>
                <div className="bar-fill absolute inset-y-0 left-0 rounded-full" style={{ animationDelay: `${before * per}ms`, animationDuration: `${Math.max(fill * per, 1)}ms`, animationTimingFunction: last ? 'cubic-bezier(.2,.8,.2,1)' : i === 0 ? 'cubic-bezier(.5,0,1,1)' : 'linear', width: `${fill * 100}%`, background: `linear-gradient(90deg, ${dark}, ${light})` }} />
                {[25, 50, 75].map(p => <span key={p} className="absolute top-0 bottom-0 w-px bg-black/50" style={{ left: `${p}%` }} />)}
                {goalMark != null && <span className="absolute -top-[3px] -bottom-[3px] w-[2px] rounded-full bg-white" style={{ left: `${goalMark}%` }} />}
                {here && <span className="bar-dot absolute top-1/2 w-3.5 h-3.5 -ml-[7px] -mt-[7px] rounded-full bg-white border-2" style={{ animationDelay: `${(before + fill) * per}ms`, left: `${fill * 100}%`, borderColor: light }} />}
              </div>
            )
          })}
        </div>
        <TierEmblem tier={target?.tier ?? 'MASTER'} division={target?.division} size={22} />
      </div>
      <div className="flex gap-2 mt-1.5">
        <div className="flex-1 flex gap-[3px]">
          {tiers.map((t, i) => (
            <div key={t.key} className="flex-1 min-w-0 flex flex-col items-center overflow-visible">
              {/* Seul le palier actuel est nommé : les 7 noms côte à côte se chevauchaient (demande utilisateur) */}
              <span className="text-[10px] font-semibold whitespace-nowrap tracking-tight h-3.5 leading-[14px]" style={{ color: TIER_COLORS[t.key][0] }}>
                {capped >= (first + i) * 400 && (capped < (first + i + 1) * 400 || (i === tiers.length - 1 && capped < goal)) ? t.label : ''}
              </span>
              {showDivisions && (
                <div className="w-full flex text-[9px] text-muted">
                  {DIVISIONS.map(d => <span key={d} className="flex-1 text-center">{d}</span>)}
                </div>
              )}
            </div>
          ))}
        </div>
        <span className="w-[22px]" />
      </div>
    </div>
  )
}

