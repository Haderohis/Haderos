import RiotKeyModal from '../components/RiotKeyModal'
import Pill from '../components/Pill'
import RevealText from '../components/RevealText'
import RankUpModal from '../components/RankUpModal'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import AnimatedNumber from '../components/AnimatedNumber'
import PokemonMasterSet from '../components/PokemonSet'
import PokemonArtist from '../components/PokemonArtist'
import { ARTIST_KIND } from '../lib/pokemonArtists'
import { useNavigate, useParams } from 'react-router-dom'
import { leaveOverlays } from '../hooks/useBackClose'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { recall } from '../lib/remember'
import { useTheme } from '../contexts/ThemeContext'
import BottomSheet from '../components/BottomSheet'
import EmptyState from '../components/EmptyState'
import { TipRow, AxisRow, HitZones, Marker, labelIndices } from '../components/ChartKit'
import { PlacementBadge, DeltaLp, GameSheet, RankPicker, TargetPicker, TierEmblem, ChampionIcon, sortUnits, RankProgressBar, IncidentChip } from '../components/TftParts'
import { useChampions } from '../lib/tftChampions'
import { useDdragon } from '../lib/ddragon'
import { compLabel } from '../lib/challengeStats'
import { StatsCard, TftStats } from '../components/ChallengeStats'
import { useInfiniteList } from '../hooks/useInfiniteList'
import { TftIcon } from '../components/GoalsCard'
import { RankedGoal, RankedShareSheet } from '../components/RankedChallenge'
import DuoAlbum, { DuoShareSheet } from '../components/DuoAlbum'
import { ShareButton } from '../components/Share'
import { DUO_KIND } from '../lib/duo'
import { isRankedKind } from '../lib/ranked'
import { canDuo, hasGuest } from '../lib/rankedDuo'
import { DisableGoal, EnableGoalButton } from '../components/GoalOff'
import { goalsOff, refreshGoalsOff } from '../lib/goalsOff'
import { DIVISIONS, MASTER_VALUE, REGIONS, SET_RESET_RANK, TIERS, TIER_COLORS, goalTitle, ladder, pastSets, rankLabel, targetLabel, targetOf, tacticsUrl, tftStats, tierAt, tierIndex } from '../lib/tft'
import { FOND_BAS } from '../lib/visuels'
import { AURORE, teinte } from '../lib/palette'

const CORAL = teinte('#FF5A5F')

const SYNC_ERRORS = {
  no_key: 'Clé Riot absente : ajoute le secret RIOT_API_KEY dans Supabase (Edge Functions → Secrets).',
  key_invalid: 'Clé Riot expirée : régénère-la sur developer.riotgames.com puis remplace le secret RIOT_API_KEY dans Supabase.',
  account_not_found: 'Compte Riot introuvable : vérifie le pseudo et le tag dans les réglages.',
  missing_riot_id: 'Ajoute ton tag Riot (la partie après le #) dans les réglages de l\u2019objectif.',
  rate_limited: 'Trop de requêtes vers Riot : réessaie dans 2 minutes.',
  not_signed_in: 'Session expirée : reconnecte-toi.',
}
const NOMIN = { minWidth: 0, minHeight: 0 }

const shortDate = (iso) => new Date(iso).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }).replace('.', '')
const dateTime = (iso) => {
  const d = new Date(iso)
  const s = d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  return `${s.charAt(0).toUpperCase() + s.slice(1)} · ${d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}`
}

// Page d'un objectif. Le type décide de l'affichage (pour l'instant : tft_master).
export default function Goal() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  // Objectif supprimé ou désactivé : on remplace sa page, un retour n'y revient pas
  const leaving = useRef(false)
  const leave = () => { leaving.current = true; leaveOverlays(() => navigate('/goals', { replace: true })) }
  const [goal, setGoal] = useState(undefined)
  const [off, setOff] = useState(false) // désactivé : rien à voir ici, et pas de synchro Riot
  const [sharing, setSharing] = useState(false) // objectif à deux
  // Titre connu grâce à la liste ; sinon vide en attendant (un titre provisoire rejouait l'animation)
  const titled = goal ?? recall('goals.list')?.find(g => g.id === id)

  const load = useCallback(async () => {
    if (!user) return
    const [{ data }] = await Promise.all([
      supabase.from('goals').select('*').eq('id', id).maybeSingle(), // les miens, et ceux à deux où on m'a ajouté (RLS)
      refreshGoalsOff(),
    ])
    if (leaving.current) return
    setOff(goalsOff(user).includes(id))
    setGoal(data ?? null)
  }, [id, user])
  useEffect(() => { load() }, [load])

  return (
    <div className="min-h-dvh bg-base">
      <header className="fixed top-0 inset-x-0 z-30 h-[76px] flex items-center px-4 glass-header pc:left-side pc:px-gut">
        <button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/goals'))} className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark pc:static pc:translate-x-0 pc:ml-4 pc:text-[24px] max-w-[60%] truncate"><RevealText text={titled ? goalTitle(titled) : goal === null ? 'Objectif' : ''} /></h1>
        {goal && (goal.kind === DUO_KIND || canDuo(goal.kind)) && !off && (
          <div className="ml-auto"><ShareButton label="Partager l’objectif" shared={!!goal.partner_id || hasGuest(goal)} onClick={() => setSharing(true)} /></div>
        )}
      </header>
      {sharing && goal?.kind === DUO_KIND && <DuoShareSheet goal={goal} user={user} onClose={() => setSharing(false)} onGoalChange={load} onLeft={leave} />}
      {sharing && goal && canDuo(goal.kind) && <RankedShareSheet goal={goal} user={user} onClose={() => setSharing(false)} onGoalChange={load} onLeft={leave} />}

      <main className="pt-[92px] pb-28 px-4 pc:px-8 pc:pb-10">
        <div className="max-w-xl mx-auto flex flex-col gap-4 pc-page">
          {goal === undefined ? (
            <div className="h-[200px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : goal === null ? (
            <EmptyState kicker="Objectif" title="Introuvable" subtitle="Cet objectif n'existe plus." />
          ) : off ? (
            <>
              <EmptyState kicker="Désactivé" title="Objectif en pause" subtitle="Réactive-le pour y accéder à nouveau. Rien n’a été effacé." />
              <EnableGoalButton goal={goal} onDone={load} className="self-center" />
            </>
          ) : goal.kind === 'pokemon_master_set' ? (
            <PokemonMasterSet goal={goal} onGoalChange={load} onDeleted={leave} />
          ) : goal.kind === ARTIST_KIND ? (
            <PokemonArtist goal={goal} onGoalChange={load} onDeleted={leave} />
          ) : goal.kind === DUO_KIND ? (
            <DuoAlbum goal={goal} user={user} onGoalChange={load} onShare={() => setSharing(true)} onDeleted={leave} />
          ) : isRankedKind(goal.kind) ? (
            <RankedGoal goal={goal} user={user} onGoalChange={load} onShare={() => setSharing(true)} onDeleted={leave} />
          ) : goal.kind === 'tft_master' ? (
            <TftMaster goal={goal} user={user} onGoalChange={load} onDeleted={leave} />
          ) : (
            <EmptyState kicker="Objectif" title="Bientôt" subtitle="Ce type d'objectif n'a pas encore d'écran." />
          )}
        </div>
      </main>
    </div>
  )
}

// ── Challenge TFT (inspiré de dpm.lol/rush-master) ─────────────────────────────

function TftMaster({ goal, user, onGoalChange, onDeleted }) {
  const navigate = useNavigate()
  const { dark } = useTheme()
  const [games, setGames] = useState(null)
  const [sheet, setSheet] = useState(null) // { kind: 'game', game } | { kind: 'settings' } | { kind: 'stats' }

  const load = useCallback(async () => {
    const { data } = await supabase.from('tft_games').select('*').eq('goal_id', goal.id).order('played_at')
    setGames(data ?? [])
  }, [goal.id])
  useEffect(() => { load() }, [load])

  const s = useMemo(() => tftStats(goal, games ?? []), [goal, games])

  // Passage de palier : on compare au dernier palier vu sur cet appareil (localStorage) → célébration.
  // Aperçu : ?demo=rankup ou ?demo=master dans l'URL.
  const [rankUp, setRankUp] = useState(null) // { from, to }
  useEffect(() => {
    const demo = new URLSearchParams(window.location.search).get('demo')
    if (demo === 'rankup') { setRankUp({ from: 'PLATINUM', to: 'EMERALD' }); return }
    if (demo === 'master') { setRankUp({ from: 'DIAMOND', to: 'MASTER' }); return }
    if (games == null || !s.current?.tier) return
    const key = `tft_seen_tier_${goal.id}`
    const now = tierIndex(s.current.tier)
    const seen = localStorage.getItem(key)
    if (seen != null && now > Number(seen)) setRankUp({ from: TIERS[Number(seen)].key, to: s.current.tier })
    localStorage.setItem(key, String(now))
  }, [games, s.current?.tier, goal.id])
  const champions = useChampions((games ?? []).some(g => g.units?.length))
  const traits = useDdragon((games ?? []).some(g => g.match_id) ? ['tft-trait'] : [])?.['tft-trait']
  const recent = useMemo(() => [...s.list].reverse(), [s.list])
  const { shown, more, ref: endRef } = useInfiniteList(recent) // 10 parties, puis la suite en défilant (demande utilisateur)
  const closeSheet = useCallback(() => setSheet(null), [])
  const [sync, setSync] = useState(null) // { running } | { ok, text } | { error, text }
  const [keyModal, setKeyModal] = useState(false) // clé Riot expirée → modale (une fois par session à l'ouverture)

  const runSync = useCallback(async (silent = false) => {
    setSync({ running: true })
    const { data, error } = await supabase.functions.invoke('tft-sync', { body: { goal_id: goal.id } })
    if (error || !data) {
      setSync(silent ? null : { error: true, text: 'Synchro impossible : la fonction tft-sync n\u2019est pas encore déployée sur Supabase.' })
      return
    }
    if (data.error) {
      const text = SYNC_ERRORS[data.error] ?? `Synchro impossible (${data.error}${data.status ? ' ' + data.status : ''}).`
      setSync(silent && data.error === 'missing_riot_id' ? null : { error: true, text })
      if (data.error === 'key_invalid' && (!silent || !sessionStorage.getItem('riot_key_modal'))) {
        sessionStorage.setItem('riot_key_modal', '1')
        setKeyModal(true)
      }
      return false
    }
    if (data.new_set) setSync({ ok: true, text: `Set ${data.new_set} détecté : l’objectif repart de zéro (Fer IV). L’ancien set est dans « Sets précédents ».` })
    else setSync({ ok: true, text: data.imported ? `${data.imported} nouvelle${data.imported > 1 ? 's' : ''} partie${data.imported > 1 ? 's' : ''} importée${data.imported > 1 ? 's' : ''}` : 'À jour : aucune nouvelle partie classée' })
    onGoalChange()
    load()
    return true
  }, [goal.id, load, onGoalChange])

  // Synchro automatique à l'ouverture (une fois), si le Riot ID est complet
  useEffect(() => { if (goal.config?.riot_tag) runSync(true) }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const saveGame = async (values) => {
    const g = sheet?.game
    const { error } = g?.id
      ? await supabase.from('tft_games').update(values).eq('id', g.id)
      : await supabase.from('tft_games').insert({ ...values, goal_id: goal.id, user_id: user.id })
    if (error) return error
    setSheet(null)
    load()
  }
  const deleteGame = async () => {
    await supabase.from('tft_games').delete().eq('id', sheet.game.id)
    setSheet(null)
    load()
  }

  if (games == null) return <div className="h-[200px] rounded-[24px] bg-surface border border-line animate-pulse" />

  const n = s.list.length
  const previous = pastSets(goal, games)
  const top4Rate = n ? Math.round((s.top4 / n) * 100) : null
  const last10 = s.list.slice(-10)
  const url = tacticsUrl(goal.config)

  return (
    <div className="contents pc:grid pc:grid-cols-[minmax(0,11fr)_minmax(0,9fr)] xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] pc:gap-4 pc:items-start">
      <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
      {/* Encart principal */}
      <section
        className={`relative rounded-[24px] overflow-hidden border border-line bg-surface ${dark ? 'fond fond-bas' : ''}`}
        style={dark ? { backgroundImage: `url(${FOND_BAS})` } : undefined}
      >
        {dark && <div className="voile absolute inset-0 bg-gradient-to-r from-black/85 via-black/55 to-black/10" />}
        <div className="relative p-5 flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Objectif · {targetLabel(s.target)}{goal.config?.set_number ? ` · Set ${goal.config.set_number}` : ''}</p>
            <button onClick={() => setSheet({ kind: 'settings' })} className="w-9 h-9 -mr-1 rounded-full bg-black/30 border border-line flex items-center justify-center text-dark" style={NOMIN} aria-label="Réglages de l'objectif">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
            </button>
          </div>
          {s.reached ? (
            <p className="text-[34px] leading-tight font-semibold tracking-tight text-dark">Objectif atteint</p>
          ) : (
            <p className="leading-none mt-1">
              <span className="text-[56px] font-semibold tracking-tight text-dark"><AnimatedNumber value={s.remaining ?? '–'} /></span>
              <span className="text-[18px] text-muted font-medium ml-1.5">LP avant {targetLabel(s.target)}</span>
            </p>
          )}
          <div className="flex items-center gap-2.5 mt-2">
            <TierEmblem tier={s.current?.tier} division={s.current?.division} size={40} />
            <p className="text-[15px] font-semibold text-dark">{s.current ? rankLabel(s.current) : 'Rang inconnu'}</p>
          </div>
          <RankProgressBar value={s.currentValue} start={goal.config?.start} target={s.target} />
          <div className="flex items-center gap-2 mt-3">
            <button
              onClick={() => runSync(false)}
              disabled={sync?.running}
              className="h-9 px-3.5 rounded-full bg-black/30 border border-line-strong text-[12px] font-semibold text-dark flex items-center gap-2 disabled:opacity-60"
              style={NOMIN}
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className={sync?.running ? 'animate-spin' : ''}><path d="M21 12a9 9 0 1 1-2.6-6.4" /><path d="M21 3v6h-6" /></svg>
              {sync?.running ? 'Synchro…' : 'Synchroniser avec Riot'}
            </button>
            {goal.config?.last_sync && !sync?.running && (
              <span className="text-[11px] text-muted truncate">maj {new Date(goal.config.last_sync).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</span>
            )}
          </div>
        </div>
      </section>

      {rankUp && <RankUpModal from={rankUp.from} to={rankUp.to} target={s.target} onClose={() => setRankUp(null)} />}
      {keyModal && <RiotKeyModal onClose={() => setKeyModal(false)} onRetry={async () => { setKeyModal(false); await runSync() }} />}

      {/* Message de synchro : bulle flottante qui disparaît seule (demande utilisateur) */}
      {sync?.text && (
        <div key={sync.text} className="sync-toast fixed left-4 right-4 bottom-[76px] pc-bottom z-30 max-w-md mx-auto rounded-[16px] border bg-elevated/95 backdrop-blur px-4 py-3 text-[13px] flex items-start gap-3 shadow-[0_12px_30px_-10px_rgb(0_0_0/0.8)]"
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

      {/* Bilan */}
      <StatsCard onMore={n > 0 ? () => setSheet({ kind: 'stats' }) : null}>
        <Stat label="Parties" value={n || '0'} />
        <Stat label="Top 4" value={top4Rate != null ? `${top4Rate} %` : '–'} accent={top4Rate >= 50} />
        <Stat label="Place moy." value={s.avgPlace != null ? s.avgPlace.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) : '–'} />
        <Stat label="Top 1" value={s.wins} />
        <Stat label="LP gagnés" value={s.gained != null ? `${s.gained > 0 ? '+' : s.gained < 0 ? '−' : ''}${Math.abs(s.gained)}` : '–'} accent={s.gained > 0} critical={s.gained < 0} />
        <Stat
          label={s.streak > 0 ? 'dans le top 4' : s.streak < 0 ? 'hors du top 4' : 'Série en cours'}
          value={s.streak ? <>{Math.abs(s.streak)}<span className="text-[12px] font-medium ml-1">de suite</span></> : '–'}
          accent={s.streak > 1}
          critical={s.streak < -1}
        />
      </StatsCard>

      {last10.length > 0 && (
        <section className="rounded-[24px] bg-surface border border-line p-4">
          <p className="text-[12px] text-muted mb-2.5">10 dernières parties</p>
          <div className="grid grid-cols-10 gap-1">
            {last10.map(g => <PlacementBadge key={g.id} placement={g.placement} fluid />)}
          </div>
        </section>
      )}

      {s.list.some(g => g.value != null) && <LadderChart list={s.list.filter(g => g.value != null)} start={goal.config?.start} />}


      {previous.length > 0 && <PastSetsCard sets={previous} />}

      </div>

      {/* Historique + reviews (à droite sur PC) */}
      <div className="contents pc:flex pc:flex-col pc:gap-4 pc:min-w-0">
      <div className="flex items-center justify-between px-1 -mb-2">
        <p className="text-[11px] font-medium uppercase tracking-[0.12em] text-muted">Parties et reviews</p>
        <div className="flex items-center gap-3">
          <button onClick={() => setSheet({ kind: 'game', game: null })} className="text-[12px] text-accent underline underline-offset-2" style={NOMIN}>Ajouter à la main</button>
          {url && <a href={url} target="_blank" rel="noreferrer" className="text-[12px] text-accent underline underline-offset-2 flex items-center">Voir sur tactics.tools</a>}
        </div>
      </div>
      {n === 0 ? (
        <EmptyState kicker="Challenge TFT" title="Aucune partie" subtitle="Synchronise ton compte, ou ajoute ta partie à la main." />
      ) : (
        <div className="flex flex-col gap-2">
          {shown.map(g => (
            <button key={g.id} onClick={() => setSheet({ kind: 'game', game: g })} className="text-left rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-2.5" style={{ minHeight: 0 }}>
              <div className="flex items-center gap-3">
                <PlacementBadge placement={g.placement} />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <p className="text-[15px] font-semibold text-dark truncate">{compLabel(g.comp, traits) || `${g.placement}${g.placement === 1 ? 're' : 'e'} place`}</p>
                    <IncidentChip incident={g.incident} />
                  </div>
                  <p className="text-[12px] text-muted truncate">{shortDate(g.played_at)} · {g.tier ? rankLabel(g) : 'importée de Riot'}</p>
                </div>
                {g.delta != null || g.tier ? <DeltaLp delta={g.delta} className="text-[14px] shrink-0" /> : null}
                {!g.units?.length && <ReviewDot done={!!g.comment?.trim()} />}
              </div>
              {/* Champions + petit indicateur de review (le commentaire complet est dans la fiche de la partie) */}
              {g.units?.length > 0 && <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0 flex flex-wrap gap-1.5">
                  {sortUnits(g.units).map((u, i) => <ChampionIcon key={i} unit={u} champions={champions} size={30} />)}
                </div>
                <ReviewDot done={!!g.comment?.trim()} />
              </div>}
            </button>
          ))}
          {more && <div ref={endRef} className="h-px" aria-hidden="true" />}
        </div>
      )}

      </div>

      <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto pc-action [--slot:0px]">
        <button onClick={() => navigate(`/goals/${goal.id}/guide`)} className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold">
          Lancer une game
        </button>
      </div>

      {sheet?.kind === 'game' && (
        <GameSheet
          game={sheet.game}
          lastRank={s.current}
          synced={!!goal.config?.last_sync}
          compName={compLabel(sheet.game?.comp, traits) ?? ''}
          pastComps={pastComps(games, traits)}
          champions={champions}
          onClose={() => setSheet(null)}
          onSave={saveGame}
          onDelete={deleteGame}
        />
      )}
      {sheet?.kind === 'stats' && <TftStats list={s.list} setNumber={goal.config?.set_number} onClose={closeSheet} />}
      {sheet?.kind === 'settings' && (
        <GoalSettings goal={goal} current={s.current} onClose={() => setSheet(null)} onSaved={() => { setSheet(null); onGoalChange(); load() }} onDeleted={onDeleted} />
      )}
    </div>
  )
}

function Stat({ label, value, accent, critical }) {
  return (
    <div className="rounded-[16px] bg-soft border border-line px-3 py-3 min-w-0">
      <p className={`text-[20px] font-semibold tracking-tight leading-none truncate ${accent ? 'text-aurora w-fit' : 'text-dark'}`} style={critical ? { color: CORAL } : undefined}>{typeof value === 'number' ? <AnimatedNumber value={value} /> : value}</p>
      <p className="text-[11px] text-muted mt-1.5 truncate">{label}</p>
    </div>
  )
}

// Périodes du graphique de progression (demande utilisateur 2026-12-21) :
// fenêtres calendaires (jour, semaine lun.–dim., mois) qu'on parcourt avec ‹ ›, ou Total
// (toutes les parties, période par défaut ; a remplacé « 3 m », demande 2026-12-21).
const CHART_RANGES = [
  { id: '1d', label: '1 j' },
  { id: '7d', label: '7 j' },
  { id: '1m', label: '1 m' },
  { id: 'all', label: 'Total' },
]

// Fenêtre [from, to[ de la période `id`, décalée de `offset` périodes (0 = la période en cours)
function chartWindow(id, offset, now = new Date()) {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  if (id === '1d') {
    const from = new Date(d.getFullYear(), d.getMonth(), d.getDate() + offset)
    return { from, to: new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1) }
  }
  if (id === '7d') {
    const monday = d.getDate() - ((d.getDay() + 6) % 7) + offset * 7
    const from = new Date(d.getFullYear(), d.getMonth(), monday)
    return { from, to: new Date(from.getFullYear(), from.getMonth(), from.getDate() + 7) }
  }
  if (id === 'all') return { from: new Date(0), to: new Date(8.64e15) }
  const endMonth = d.getMonth() + 1 + offset
  return { from: new Date(d.getFullYear(), endMonth - 1, 1), to: new Date(d.getFullYear(), endMonth, 1) }
}

function windowLabel(id, offset, { from, to }) {
  const last = new Date(to.getFullYear(), to.getMonth(), to.getDate() - 1)
  const sameYear = from.getFullYear() === new Date().getFullYear()
  const dm = (x, opts = {}) => x.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...opts }).replace('.', '')
  if (id === '1d') {
    if (offset === 0) return "Aujourd'hui"
    if (offset === -1) return 'Hier'
    const s = from.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', ...(sameYear ? {} : { year: 'numeric' }) })
    return s.charAt(0).toUpperCase() + s.slice(1)
  }
  if (id === '7d') {
    if (offset === 0) return 'Cette semaine'
    const a = from.getMonth() === last.getMonth() ? String(from.getDate()) : dm(from)
    return `${a} – ${dm(last, sameYear ? {} : { year: 'numeric' })}`
  }
  if (id === 'all') return 'Depuis le début'
  const s = from.toLocaleDateString('fr-FR', { month: 'long', year: 'numeric' })
  return s.charAt(0).toUpperCase() + s.slice(1)
}

// Courbe du rang (échelle LP) partie par partie, avec repères de tier,
// sur une période choisie (1 j / 7 j / 1 m, qu'on peut faire défiler, ou Total).
function LadderChart({ list, start }) {
  const [sel, setSel] = useState(null)
  const [rangeId, setRangeId] = useState('all')
  const [offset, setOffset] = useState(0)
  useEffect(() => setSel(null), [rangeId, offset])
  const win = chartWindow(rangeId, offset)
  const inWin = (g) => { const t = new Date(g.played_at); return t >= win.from && t < win.to }
  const shown = list.filter(inWin)
  const before = list.filter(g => new Date(g.played_at) < win.from)
  // Point de départ de la période : dernière partie avant elle (sinon le rang de départ de l'objectif)
  const base = before.length ? before[before.length - 1].value : ladder(start)
  const ghost = shown.length && base != null ? 1 : 0
  const canPrev = rangeId !== 'all' && list.length > 0 && new Date(list[0].played_at) < win.from
  const canNext = offset < 0
  const gained = shown.length && base != null ? shown[shown.length - 1].value - base : null
  const pts = [...(ghost ? [base] : []), ...shown.map(g => g.value)]
  const all = pts.length ? pts : [base ?? ladder(start) ?? 0]
  const lo = Math.floor((Math.min(...all) - 20) / 100) * 100
  const hi = Math.max(Math.ceil((Math.max(...all) + 20) / 100) * 100, lo + 200)
  const W = 320, H = 150, PAD = 10
  const nPts = pts.length
  const x = (i) => nPts > 1 ? PAD + (i / (nPts - 1)) * (W - 2 * PAD) : W / 2
  const y = (v) => H - ((v - lo) / (hi - lo)) * H
  const path = pts.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')
  const pctX = (i) => (x(i + ghost) / W) * 100 // i = indice dans `shown`
  const pctY = (v) => (y(v) / H) * 100
  // Lignes de tier (tous les 400) visibles dans la plage
  const tierLines = []
  for (let v = Math.ceil(lo / 400) * 400; v <= hi; v += 400) tierLines.push(v)
  // Rangs intermédiaires (III, II, I) en pointillés fins, sous Master (demande utilisateur)
  const divLines = []
  for (let v = Math.ceil(lo / 100) * 100; v <= hi; v += 100) if (v % 400 !== 0 && v < MASTER_VALUE) divLines.push(v)
  const selG = sel != null ? shown[sel] : null
  const tip = selG && { pct: pctX(sel), label: dateTime(selG.played_at), value: `${selG.placement}${selG.placement === 1 ? 're' : 'e'} · ${rankLabel(selG)}` }
  const hour = (iso) => new Date(iso).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })
  const labels = labelIndices(shown.length, 4).map(i => ({ pct: pctX(i), text: rangeId === '1d' ? hour(shown[i].played_at) : shortDate(shown[i].played_at) }))
  const arrow = 'w-9 h-9 rounded-full flex items-center justify-center text-dark disabled:opacity-30'

  return (
    <section className="rounded-[24px] bg-surface border border-line p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12px] text-muted">Progression du rang</p>
        {gained != null && (
          <p className="text-[12px] font-semibold" style={gained < 0 ? { color: CORAL } : undefined}>
            <span className={gained > 0 ? 'text-aurora' : gained < 0 ? '' : 'text-muted'}>{gained > 0 ? '+' : gained < 0 ? '−' : ''}{Math.abs(gained)} LP</span>
          </p>
        )}
      </div>
      <div className="relative flex p-1 mt-2.5 rounded-full bg-base border border-line" role="tablist" aria-label="Période du graphique">
        <Pill className="inset-y-1 rounded-full bg-primary" />
        {CHART_RANGES.map(r => (
          <button
            key={r.id}
            role="tab"
            aria-selected={r.id === rangeId}
            data-on={r.id === rangeId}
            onClick={() => { setRangeId(r.id); setOffset(0) }}
            className={`relative flex-1 h-8 rounded-full text-[13px] font-medium transition-colors ${r.id === rangeId ? 'text-on-primary' : 'text-muted'}`}
            style={NOMIN}
          >
            {r.label}
          </button>
        ))}
      </div>
      <div className="flex items-center justify-between mt-2">
        <button type="button" onClick={() => setOffset(o => o - 1)} disabled={!canPrev} className={`${arrow} ${rangeId === 'all' ? 'invisible' : ''}`} style={NOMIN} aria-label="Période précédente">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <p className="text-[13px] font-semibold text-dark">{windowLabel(rangeId, offset, win)}</p>
        <button type="button" onClick={() => setOffset(o => Math.min(0, o + 1))} disabled={!canNext} className={`${arrow} ${rangeId === 'all' ? 'invisible' : ''}`} style={NOMIN} aria-label="Période suivante">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6" /></svg>
        </button>
      </div>
      {shown.length === 0 ? (
        <div className="h-[150px] mt-2 rounded-[16px] border border-dashed border-line flex flex-col items-center justify-center gap-1 text-center px-4">
          <p className="text-[13px] font-medium text-dark">Aucune partie sur cette période</p>
          {canPrev && <p className="text-[11px] text-muted">Touche ‹ pour remonter dans le temps.</p>}
        </div>
      ) : (<>
      <TipRow tip={tip} hint="Touche un point pour le détail" className="mt-1" />
      <div key={`${rangeId}${offset}`} className="relative h-[150px]">
        {divLines.map(v => (
          <div key={'d' + v} className="absolute left-0 right-0 border-t border-dashed border-line-strong/60" style={{ top: `${pctY(v)}%` }}>
            <span className="absolute left-0 -top-[14px] text-[10px] text-accent">{DIVISIONS[Math.floor((v % 400) / 100)]}</span>
          </div>
        ))}
        {tierLines.map(v => (
          <div key={v} className="absolute left-0 right-0 border-t border-line-strong/80" style={{ top: `${pctY(v)}%` }}>
            <span className={`absolute right-0 text-[10px] text-accent ${pctY(v) < 12 ? 'top-[3px] left-0 right-auto' : '-top-[15px]'}`}>{v >= MASTER_VALUE ? 'Master' : tierAt(v)}</span>
          </div>
        ))}
        <svg data-line viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="absolute inset-0 w-full h-full overflow-visible" aria-hidden="true">
          <defs>
            <linearGradient id="tft-line" x1="0" x2="1" y1="0" y2="0">
              <stop offset="0" stopColor={AURORE[0]} /><stop offset="0.5" stopColor={AURORE[2]} /><stop offset="1" stopColor={AURORE[3]} />
            </linearGradient>
          </defs>
          {nPts > 1 && <path d={path} fill="none" stroke="url(#tft-line)" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />}
        </svg>
        {ghost ? (
          <span
            className="absolute w-[7px] h-[7px] -ml-[3.5px] -mt-[3.5px] rounded-full pointer-events-none border border-line-strong bg-surface"
            style={{ left: `${(x(0) / W) * 100}%`, top: `${pctY(base)}%` }}
            title="Rang avant la période"
          />
        ) : null}
        {shown.map((g, i) => (
          <span
            key={g.id}
            data-late
            className="absolute w-[7px] h-[7px] -ml-[3.5px] -mt-[3.5px] rounded-full pointer-events-none"
            style={{ left: `${pctX(i)}%`, top: `${pctY(g.value)}%`, background: g.placement <= 4 ? 'rgb(var(--color-dark))' : CORAL }}
          />
        ))}
        {selG && <Marker pctX={pctX(sel)} pctY={pctY(selG.value)} />}
        <HitZones points={shown.map((_, i) => ({ pct: pctX(i) }))} selected={sel} onSelect={setSel} label={(k) => `Partie du ${dateTime(shown[k].played_at)}`} />
      </div>
      <AxisRow key={`axe-${rangeId}${offset}`} labels={labels} />
      </>)}
    </section>
  )
}

function GoalSettings({ goal, current, onClose, onSaved, onDeleted }) {
  const [title, setTitle] = useState(goalTitle(goal))
  const [riotName, setRiotName] = useState(goal.config?.riot_name ?? '')
  const [riotTag, setRiotTag] = useState(goal.config?.riot_tag ?? '')
  const [region, setRegion] = useState(goal.config?.region ?? 'euw')
  const [start, setStart] = useState(goal.config?.start ?? { tier: 'GOLD', division: 'IV', lp: 0 })
  const [target, setTarget] = useState(() => targetOf(goal))
  const [confirmDel, setConfirmDel] = useState(false)
  const [confirmSet, setConfirmSet] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)

  // Repartir de maintenant : efface toutes les parties, le rang de départ devient le rang actuel,
  // et la synchro Riot n'importe plus que les parties jouées à partir de maintenant (config.history_from)
  const resetHistory = async () => {
    const now = new Date().toISOString()
    const c = goal.config ?? {}
    await supabase.from('tft_games').delete().eq('goal_id', goal.id)
    await supabase.from('goals').update({
      config: { ...c, history_from: now, set_start: now, past_sets: [], start: current ? { tier: current.tier, division: current.division ?? null, lp: current.lp ?? 0 } : (c.start ?? null) },
    }).eq('id', goal.id)
    onSaved()
  }

  // Nouveau set : le classement repart de zéro, les parties d'avant passent dans « Sets précédents »
  const newSet = async () => {
    const now = new Date().toISOString()
    const c = goal.config ?? {}
    const past = [...(c.past_sets ?? []), { number: c.set_number ?? null, from: c.set_start ?? goal.created_at, to: now, final: current ?? null }]
    await supabase.from('goals').update({
      config: { ...c, past_sets: past, set_start: now, set_number: c.set_number ? c.set_number + 1 : null, start: { ...SET_RESET_RANK }, live: null },
    }).eq('id', goal.id)
    onSaved()
  }

  const save = async () => {
    await supabase.from('goals').update({
      title: title.trim() || goal.title,
      config: { ...goal.config, riot_name: riotName.trim(), riot_tag: riotTag.trim().replace(/^#/, ''), region, start: { ...start, lp: Number(start.lp) || 0 }, target: { ...target, lp: Number(target.lp) || 0 } },
    }).eq('id', goal.id)
    onSaved()
  }
  const del = async () => {
    await supabase.from('goals').delete().eq('id', goal.id)
    onDeleted()
  }

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-center gap-3">
        <TftIcon size={40} />
        <p className="text-[20px] font-semibold tracking-tight text-dark">Réglages</p>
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
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-muted">Rang à atteindre</span>
        <TargetPicker value={target} onChange={setTarget} start={start} />
      </div>
      <button onClick={save} className="h-12 shrink-0 rounded-full bg-primary text-on-primary text-[14px] font-semibold">Enregistrer</button>
      <div className="rounded-[18px] bg-soft/60 border border-line p-3.5 flex flex-col gap-2">
        <p className="text-[14px] font-semibold text-dark">Nouveau set</p>
        <p className="text-[12px] text-muted leading-snug">Le classement repart de zéro à chaque set : les parties d’avant ne comptent plus et le rang repart de Fer IV. La synchro Riot le fait toute seule quand elle voit une partie d’un nouveau set.</p>
        {confirmSet ? (
          <div className="flex gap-2">
            <button onClick={() => setConfirmSet(false)} className="flex-1 h-10 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
            <button onClick={newSet} className="flex-1 h-10 rounded-full bg-primary text-on-primary text-[13px] font-semibold">Repartir de zéro</button>
          </div>
        ) : (
          <button onClick={() => setConfirmSet(true)} className="h-10 rounded-full bg-surface border border-line-strong text-dark text-[13px] font-semibold">Commencer un nouveau set</button>
        )}
      </div>
      <div className="rounded-[18px] bg-soft/60 border border-line p-3.5 flex flex-col gap-2">
        <p className="text-[14px] font-semibold text-dark">Repartir de maintenant</p>
        <p className="text-[12px] text-muted leading-snug">Efface toutes les parties enregistrées. Ton rang actuel ({current ? rankLabel(current) : 'inconnu'}) devient le point de départ, et la synchro Riot n’importera que les parties jouées à partir de maintenant.</p>
        {confirmReset ? (
          <div className="flex gap-2">
            <button onClick={() => setConfirmReset(false)} className="flex-1 h-10 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
            <button onClick={resetHistory} className="flex-1 h-10 rounded-full text-[13px] font-semibold text-white" style={{ background: CORAL }}>Tout effacer</button>
          </div>
        ) : (
          <button onClick={() => setConfirmReset(true)} className="h-10 rounded-full bg-surface border border-line-strong text-dark text-[13px] font-semibold">Effacer l’historique</button>
        )}
      </div>
      <DisableGoal goal={goal} onDone={onDeleted} />
      {confirmDel ? (
        <div className="flex gap-2">
          <button onClick={() => setConfirmDel(false)} className="flex-1 h-11 rounded-full bg-soft border border-line text-dark text-[13px] font-semibold">Annuler</button>
          <button onClick={del} className="flex-1 h-11 rounded-full text-[13px] font-semibold text-white" style={{ background: CORAL }}>Supprimer avec les parties</button>
        </div>
      ) : (
        <button onClick={() => setConfirmDel(true)} className="h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '55' }}>Supprimer l'objectif</button>
      )}
    </BottomSheet>
  )
}

function PastSetsCard({ sets }) {
  const [open, setOpen] = useState(false)
  return (
    <section className="rounded-[24px] bg-surface border border-line overflow-hidden">
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center justify-between p-4 text-left">
        <span className="text-[12px] text-muted">Sets précédents ({sets.length})</span>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="rgb(var(--color-muted))" className={open ? 'rotate-180' : ''}><path d="M7.41 8.59L12 13.17l4.59-4.58L18 10l-6 6-6-6z" /></svg>
      </button>
      {open && (
        <div className="flex flex-col gap-2 px-4 pb-4">
          {sets.map((p, i) => (
            <div key={i} className="flex items-center gap-3 rounded-[16px] bg-soft/60 border border-line p-3">
              <TierEmblem tier={p.final?.tier} division={p.final?.division} size={36} />
              <div className="flex-1 min-w-0">
                <p className="text-[14px] font-semibold text-dark">{p.number ? `Set ${p.number}` : 'Set précédent'} · {p.final ? rankLabel(p.final, { lp: false }) : 'rang inconnu'}</p>
                <p className="text-[12px] text-muted">{p.games} partie{p.games > 1 ? 's' : ''}{p.top4Rate != null ? ` · ${p.top4Rate} % top 4` : ''} · jusqu’au {shortDate(p.to)}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}

// Pastille de review : coche aurore si la review est écrite, crayon corail sinon
function ReviewDot({ done }) {
  return (
    <span
      className={`shrink-0 w-8 h-8 rounded-full flex items-center justify-center ${done ? 'bg-aurora' : 'border border-dashed'}`}
      style={done ? undefined : { borderColor: CORAL + '99' }}
      title={done ? 'Review écrite' : 'Review à écrire'}
      aria-label={done ? 'Review écrite' : 'Review à écrire'}
    >
      {done ? (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#000" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
      ) : (
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke={CORAL} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>
      )}
    </span>
  )
}

// Compos déjà jouées, de la plus fréquente à la moins fréquente (autocomplétion du champ « Compo »)
function pastComps(games, traits) {
  const count = new Map()
  for (const g of games ?? []) {
    const c = compLabel(g.comp, traits)?.trim()
    if (!c) continue
    const k = c.toLowerCase()
    const cur = count.get(k) ?? { name: c, n: 0 }
    cur.n++
    count.set(k, cur)
  }
  return [...count.values()].sort((a, b) => b.n - a.n).map(x => x.name)
}
