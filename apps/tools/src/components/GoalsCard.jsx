import { useCallback, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import BottomSheet from './BottomSheet'
import EmptyState from './EmptyState'
import { PlacementBadge, RankPicker } from './TftParts'
import { REGIONS, rankLabel, tftStats } from '../lib/tft'

// Encart « Objectifs » de l'accueil : liste des objectifs + création.
// Chaque type d'objectif a son propre affichage (ici : tft_master).

export const GOAL_TYPES = [
  { kind: 'tft_master', label: 'Master TFT', text: 'Monter jusqu’à Maître sur Teamfight Tactics, avec une review de chaque partie.', ready: true },
  { kind: 'soon', label: 'D’autres objectifs', text: 'Bientôt.', ready: false },
]

function isMissingTable(error) {
  return !!error && (error.code === '42P01' || error.code === 'PGRST205' || /does not exist|schema cache/i.test(error.message ?? ''))
}

export default function GoalsCard({ user }) {
  const navigate = useNavigate()
  const [goals, setGoals] = useState(null)
  const [games, setGames] = useState([])
  const [missing, setMissing] = useState(false)
  const [creating, setCreating] = useState(false)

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
  }, [user])

  useEffect(() => { load() }, [load])

  if (!user) return null

  return (
    <section className="bg-surface border border-line rounded-[24px] p-5" aria-label="Objectifs">
      <div className="flex items-center justify-between">
        <h2 className="text-[12px] text-muted">Objectifs</h2>
        {!missing && (
          <button
            onClick={() => setCreating(true)}
            className="h-8 px-3 rounded-full bg-soft border border-line text-[12px] font-semibold text-dark flex items-center gap-1.5"
            style={{ minWidth: 0, minHeight: 0 }}
          >
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 5v14M5 12h14" /></svg>
            Nouvel objectif
          </button>
        )}
      </div>

      <div className="flex flex-col gap-2 mt-3">
        {goals == null ? (
          <div className="h-[72px] rounded-[18px] bg-soft/50 animate-pulse" />
        ) : missing ? (
          <EmptyState size="sm" kicker="Configuration" title="Tables à créer" subtitle="Lance supabase/goals_migration.sql dans Supabase." />
        ) : goals.length === 0 ? (
          <EmptyState size="sm" kicker="Objectifs" title="Aucun objectif" subtitle="Crée ton premier objectif avec le bouton au-dessus." />
        ) : (
          goals.map(g => g.kind === 'tft_master'
            ? <TftGoalRow key={g.id} goal={g} games={games.filter(x => x.goal_id === g.id)} onOpen={() => navigate(`/goals/${g.id}`)} />
            : null)
        )}
      </div>

      {creating && (
        <NewGoalSheet
          user={user}
          onClose={() => setCreating(false)}
          onCreated={(id) => { setCreating(false); navigate(`/goals/${id}`) }}
        />
      )}
    </section>
  )
}

function TftGoalRow({ goal, games, onOpen }) {
  const s = tftStats(goal, games)
  const last5 = s.list.slice(-3)
  return (
    <button onClick={onOpen} className="w-full text-left rounded-[18px] bg-soft/60 border border-line p-3.5 flex items-center gap-3" style={{ minHeight: 0 }}>
      <TftIcon />
      <div className="flex-1 min-w-0">
        <p className="text-[15px] font-semibold tracking-tight text-dark truncate">{goal.title}</p>
        <p className="text-[12px] text-muted truncate">
          {s.reached ? 'Objectif atteint' : s.remaining != null ? <><span className="text-aurora font-semibold">{s.remaining} LP</span> avant Maître</> : 'Ajoute ta première partie'}
          {s.current && <> · {rankLabel(s.current, { lp: false })}</>}
        </p>
      </div>
      {last5.length > 0 && (
        <div className="flex -space-x-1.5 shrink-0">
          {last5.map(g => <PlacementBadge key={g.id} placement={g.placement} size={22} />)}
        </div>
      )}
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" className="text-muted shrink-0"><path d="M9 6l6 6-6 6" /></svg>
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

function NewGoalSheet({ user, onClose, onCreated }) {
  const [kind, setKind] = useState('tft_master')
  const [title, setTitle] = useState('Master TFT')
  const [riotName, setRiotName] = useState('Haderos')
  const [riotTag, setRiotTag] = useState('')
  const [region, setRegion] = useState('euw')
  const [start, setStart] = useState({ tier: 'GOLD', division: 'IV', lp: 0 })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const submit = async () => {
    setSaving(true)
    const { data, error } = await supabase.from('goals').insert({
      user_id: user.id,
      kind,
      title: title.trim() || 'Master TFT',
      config: { riot_name: riotName.trim(), riot_tag: riotTag.trim().replace(/^#/, ''), region, target: 'MASTER', start: { ...start, lp: Number(start.lp) || 0 } },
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
            disabled={!t.ready}
            onClick={() => setKind(t.kind)}
            className={`text-left rounded-[18px] border p-3 flex flex-col gap-1 disabled:opacity-40 ${kind === t.kind ? 'bg-surface border-line-strong' : 'bg-soft border-line'}`}
            style={{ minHeight: 0 }}
          >
            {t.ready ? <TftIcon size={34} /> : <div className="w-[34px] h-[34px] rounded-full bg-surface border border-line" />}
            <span className="text-[14px] font-semibold text-dark mt-1">{t.label}</span>
            <span className="text-[11px] text-muted leading-snug">{t.text}</span>
          </button>
        ))}
      </div>

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Nom de l'objectif</span>
        <input value={title} onChange={e => setTitle(e.target.value)} className="h-11 w-full rounded-[14px] bg-soft border border-line px-3 text-[15px] text-dark outline-none" />
      </label>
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
      {error && <p className="text-[12px]" style={{ color: '#FF5A5F' }}>{error}</p>}
      <button onClick={submit} disabled={saving} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {saving ? 'Création…' : 'Créer l’objectif'}
      </button>
    </BottomSheet>
  )
}
