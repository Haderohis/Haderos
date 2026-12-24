import { useEffect, useMemo, useState } from 'react'
import RevealText from '../components/RevealText'
import { useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet'
import EmptyState from '../components/EmptyState'
import AnimatedNumber from '../components/AnimatedNumber'
import { SAMPLE_QUESTIONS, parseQuestions, questionsToText } from '../lib/surveyQuestions'
import { teinte } from '../lib/palette'

// « Le Grand Sondage » : jeu de sondage en équipes (on a demandé à 100 personnes…).
// Un téléphone qui passe de main en main, ou un animateur qui tient le téléphone.
// Manche : l'équipe active propose des réponses (saisie ou toucher la case) ; 3 erreurs → l'autre équipe
// peut voler la cagnotte en une seule proposition. Les points de la manche vont à l'équipe qui gagne.
// Questions : exemples intégrés + questions importées (texte collé), stockées sur l'appareil.

const NOMIN = { minWidth: 0, minHeight: 0 }
const CORAL = teinte('#FF5A5F')
const TEAM_COLORS = ['#7FD4F0', '#FF8A4C', '#B7A9F7', '#F3A6C8', '#3FD68A', '#FFC23D'].map(teinte)
const MAX_STRIKES = 3
const LS_GAME = 'survey_game'
const LS_QUESTIONS = 'survey_questions'

function shuffle(arr) {
  const a = [...arr]
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] }
  return a
}

// Pioche en évitant les questions déjà jouées (mémorisées sur l'appareil) ; on repart de zéro quand tout a été joué.
const LS_PLAYED = 'survey_played'
function pickQuestions(pool, n) {
  const played = new Set(loadJSON(LS_PLAYED, []))
  let fresh = pool.filter(q => !played.has(q.q))
  if (fresh.length < n) { played.clear(); fresh = pool }
  const qs = shuffle(fresh).slice(0, n)
  qs.forEach(q => played.add(q.q))
  saveJSON(LS_PLAYED, [...played])
  return qs
}

function loadJSON(key, fallback) {
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? fallback } catch { return fallback }
}
function saveJSON(key, v) {
  try { if (v == null) localStorage.removeItem(key); else localStorage.setItem(key, JSON.stringify(v)) } catch { /* quota */ }
}

// ─── Page ───────────────────────────────────────────────────────────────────

export default function SurveyGame() {
  const navigate = useNavigate()
  const [custom, setCustom] = useState(() => loadJSON(LS_QUESTIONS, []))
  const [useSamples, setUseSamples] = useState(() => loadJSON(LS_QUESTIONS + '_samples', true))
  const [game, setGame] = useState(() => loadJSON(LS_GAME, null))
  const [questionsOpen, setQuestionsOpen] = useState(false)

  const pool = useMemo(() => [...custom, ...(useSamples ? SAMPLE_QUESTIONS : [])], [custom, useSamples])

  useEffect(() => saveJSON(LS_GAME, game), [game])
  useEffect(() => saveJSON(LS_QUESTIONS, custom), [custom])
  useEffect(() => saveJSON(LS_QUESTIONS + '_samples', useSamples), [useSamples])

  const quit = () => setGame(null)

  return (
    <div className="min-h-dvh bg-base">
      <header className="fixed top-0 inset-x-0 z-30 h-[76px] flex items-center px-4 glass-header pc:left-side pc:px-gut">
        <button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/games'))} className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark pc:static pc:translate-x-0 pc:ml-4 pc:text-[24px] whitespace-nowrap overflow-hidden"><RevealText text="Le Grand Sondage" /></h1>
        {game && (
          <button onClick={quit} style={NOMIN} className="ml-auto h-9 px-3 rounded-full bg-surface border border-line text-[12px] font-semibold text-muted">Quitter</button>
        )}
      </header>

      <main className="pt-[92px] pb-10 px-4 pc:px-8">
        <div className="max-w-xl mx-auto flex flex-col gap-4 pc:max-w-3xl">
          {!game ? (
            <Setup pool={pool} customCount={custom.length} useSamples={useSamples}
              onQuestions={() => setQuestionsOpen(true)}
              onStart={(teams, rounds) => {
                const qs = pickQuestions(pool, rounds)
                setGame({ teams: teams.map((t, i) => ({ ...t, score: 0, color: TEAM_COLORS[i % TEAM_COLORS.length] })), questions: qs, round: 0, ...newRound(0, teams.length) })
              }} />
          ) : game.round >= game.questions.length ? (
            <EndScreen game={game} onReplay={() => {
              const qs = pickQuestions(pool, game.questions.length)
              setGame({ ...game, teams: game.teams.map(t => ({ ...t, score: 0 })), questions: qs, round: 0, ...newRound(0, game.teams.length) })
            }} onQuit={quit} />
          ) : (
            <Round game={game} setGame={setGame} />
          )}
        </div>
      </main>

      {questionsOpen && (
        <QuestionsSheet custom={custom} setCustom={setCustom} useSamples={useSamples} setUseSamples={setUseSamples}
          onClose={() => setQuestionsOpen(false)} />
      )}
    </div>
  )
}

// État d'une nouvelle manche : l'équipe qui commence tourne à chaque manche
function newRound(round, nTeams) {
  return { start: round % nTeams, log: [], phase: 'play' }
}

// Rejoue le journal de la manche (réponses attribuées, fautes, changements de tour) :
// permet l'annulation et garde l'état simple à sauvegarder.
function deriveRound(game, nAnswers) {
  const n = game.teams.length
  const found = {}
  const strikes = Array(n).fill(0)
  const pts = Array(n).fill(0)
  let active = game.start ?? 0
  const out = (t) => strikes[t] >= MAX_STRIKES
  const nextFrom = (t) => { for (let k = 1; k <= n; k++) { const c = (t + k) % n; if (!out(c)) return c } return -1 }
  for (const a of game.log ?? []) {
    if (a.type === 'turn') active = a.team
    else if (a.type === 'ans') { found[a.i] = a.team; active = nextFrom(a.team) }
    else if (a.type === 'ko') { strikes[a.team]++; active = nextFrom(a.team) }
  }
  const allFound = Object.keys(found).length === nAnswers
  const done = game.phase === 'done' || allFound || active === -1
  return { found, strikes, pts, active, allFound, done, allOut: active === -1 }
}

// ─── Préparation : équipes / joueurs ───────────────────────────────────────

function Setup({ pool, customCount, useSamples, onStart, onQuestions }) {
  const saved = loadJSON(LS_GAME + '_teams', null)
  const [teams, setTeams] = useState(saved ?? [{ name: 'Équipe 1', players: '' }, { name: 'Équipe 2', players: '' }])
  const [rounds, setRounds] = useState(5)
  const maxRounds = pool.length
  const valid = teams.length >= 2 && teams.every(t => t.name.trim()) && pool.length > 0

  const update = (i, patch) => setTeams(ts => ts.map((t, j) => (j === i ? { ...t, ...patch } : t)))

  return (
    <>
      <section className="relative overflow-hidden rounded-[24px] bg-surface border border-line p-5">
        <div className="absolute inset-0 bg-aurora opacity-[0.08] pointer-events-none" />
        <p className="relative text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Nouvelle partie</p>
        <p className="relative text-[22px] font-semibold tracking-tight text-dark leading-tight mt-1">On a demandé à 100 personnes…</p>
        <p className="relative text-[13px] text-muted mt-1.5">Le téléphone est tenu par l’animateur : il voit les réponses, les équipes répondent à l’oral chacune leur tour. 3 fautes et l’équipe est éliminée de la manche.</p>
      </section>

      <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-[12px] text-muted">Équipes ou joueurs</p>
          <span className="text-[12px] text-accent">{teams.length} / 6</span>
        </div>
        {teams.map((t, i) => (
          <div key={i} className="rounded-[18px] bg-soft/60 border border-line p-3 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <span className="w-3 h-3 rounded-full shrink-0" style={{ background: TEAM_COLORS[i % TEAM_COLORS.length] }} />
              <input value={t.name} onChange={e => update(i, { name: e.target.value })} placeholder={`Équipe ${i + 1}`}
                className="flex-1 min-w-0 bg-transparent text-[16px] font-semibold text-dark outline-none placeholder:text-accent" />
              {teams.length > 2 && (
                <button onClick={() => setTeams(ts => ts.filter((_, j) => j !== i))} style={NOMIN} className="w-8 h-8 rounded-full bg-elevated flex items-center justify-center text-muted" aria-label="Retirer">
                  <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
                </button>
              )}
            </div>
            <input value={t.players} onChange={e => update(i, { players: e.target.value })} placeholder="Joueurs (optionnel) : Léa, Tom…"
              className="bg-elevated rounded-[12px] h-10 px-3 text-[13px] text-dark outline-none placeholder:text-accent" />
          </div>
        ))}
        {teams.length < 6 && (
          <button onClick={() => setTeams(ts => [...ts, { name: `Équipe ${ts.length + 1}`, players: '' }])}
            className="h-11 rounded-full border border-dashed border-line-strong text-[13px] font-semibold text-muted">+ Ajouter une équipe</button>
        )}
      </section>

      <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-[12px] text-muted">Manches</p>
          <div className="flex items-center gap-2">
            <button onClick={() => setRounds(r => Math.max(1, r - 1))} style={NOMIN} className="w-9 h-9 rounded-full bg-elevated border border-line text-dark text-[18px]">−</button>
            <span className="w-8 text-center text-[18px] font-semibold text-dark">{Math.min(rounds, maxRounds)}</span>
            <button onClick={() => setRounds(r => Math.min(maxRounds, r + 1))} style={NOMIN} className="w-9 h-9 rounded-full bg-elevated border border-line text-dark text-[18px]">+</button>
          </div>
        </div>
        <button onClick={onQuestions} style={NOMIN} className="h-11 rounded-[14px] bg-soft border border-line px-4 flex items-center justify-between text-left">
          <span className="text-[13px] text-dark font-medium">Questions</span>
          <span className="text-[12px] text-muted">{pool.length} dispo · {customCount} à toi{useSamples ? ' + intégrées' : ''} ›</span>
        </button>
      </section>

      {pool.length === 0 && <EmptyState size="sm" kicker="Questions" title="Aucune question" subtitle="Ajoute tes questions ou réactive les questions intégrées." />}

      <button disabled={!valid} onClick={() => { saveJSON(LS_GAME + '_teams', teams); onStart(teams.map(t => ({ name: t.name.trim(), players: t.players.trim() })), Math.min(rounds, maxRounds)) }}
        className="h-12 rounded-full bg-primary text-on-primary text-[15px] font-semibold disabled:opacity-40">Lancer la partie</button>
    </>
  )
}

// ─── Manche (mode animateur) ───────────────────────────────────────────────
// Le téléphone est tenu par l'animateur : il voit toutes les réponses, les équipes répondent
// à l'oral chacune leur tour, il touche la bonne réponse pour l'attribuer ou marque une faute.

function Round({ game, setGame }) {
  const q = game.questions[game.round]
  const answers = [...q.answers].sort((a, b) => b.points - a.points)
  const [flash, setFlash] = useState(null) // 'ok' | 'ko'
  const st = deriveRound(game, answers.length)
  for (const [i, t] of Object.entries(st.found)) st.pts[t] += answers[i].points
  const team = st.active >= 0 ? game.teams[st.active] : null
  const log = game.log ?? []

  const blink = (k) => { setFlash(k); setTimeout(() => setFlash(null), 650) }
  const push = (a) => setGame(g => ({ ...g, log: [...(g.log ?? []), a] }))

  const assign = (i) => {
    if (st.done || st.found[i] != null) return
    blink('ok'); push({ type: 'ans', i, team: st.active })
  }
  const fault = () => { if (st.done) return; blink('ko'); push({ type: 'ko', team: st.active }) }
  const setTurn = (t) => { if (st.done || t === st.active || st.strikes[t] >= MAX_STRIKES) return; push({ type: 'turn', team: t }) }
  const undo = () => setGame(g => ({ ...g, phase: 'play', log: (g.log ?? []).slice(0, -1) }))
  const end = () => setGame(g => ({ ...g, phase: 'done' }))
  const next = () => setGame(g => ({
    ...g, teams: g.teams.map((t, i) => ({ ...t, score: t.score + st.pts[i] })),
    round: g.round + 1, ...newRound(g.round + 1, g.teams.length),
  }))

  return (
    <>
      <Scoreboard teams={game.teams} active={st.done ? -1 : st.active} roundPts={st.pts} strikes={st.strikes} onPick={setTurn} />

      <section className={`relative overflow-hidden rounded-[24px] bg-surface border p-5 transition-colors ${flash === 'ko' ? 'border-danger' : flash === 'ok' ? 'border-success' : 'border-line'}`}>
        <div className="absolute inset-0 bg-aurora opacity-[0.07] pointer-events-none" />
        <p className="relative text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Manche {game.round + 1} / {game.questions.length} · On a demandé à 100 personnes</p>
        <p className="relative text-[21px] font-semibold tracking-tight text-dark leading-snug mt-1.5">{q.q}</p>
        <p className="relative text-[11px] text-accent mt-2">Lis la question à voix haute. Les réponses ci-dessous sont pour toi, l’animateur.</p>
      </section>

      {!st.done && team && (
        <div className="rounded-[18px] border px-4 py-3 flex items-center gap-3" style={{ borderColor: team.color + '66', background: team.color + '14' }}>
          <span className="w-3 h-3 rounded-full shrink-0" style={{ background: team.color }} />
          <p className="flex-1 min-w-0 text-[14px] text-dark">
            À <span className="font-semibold" style={{ color: team.color }}>{team.name}</span> de répondre
            {team.players ? <span className="text-muted"> · {team.players}</span> : null}
          </p>
          <span className="text-[12px] tabular-nums" style={{ color: st.strikes[st.active] ? CORAL : undefined }}>
            {'✕'.repeat(st.strikes[st.active])}<span className="text-muted/40">{'✕'.repeat(MAX_STRIKES - st.strikes[st.active])}</span>
          </span>
        </div>
      )}

      {/* Réponses : visibles par l'animateur, un tap attribue la réponse à l'équipe dont c'est le tour */}
      <section className="grid grid-cols-1 gap-2">
        {answers.map((a, i) => {
          const owner = st.found[i] != null ? game.teams[st.found[i]] : null
          return (
            <button key={i} onClick={() => assign(i)} disabled={!!owner || st.done}
              className={`relative min-h-14 py-2 rounded-[16px] border flex items-center gap-3 px-3 text-left overflow-hidden transition-colors ${owner ? 'bg-surface' : 'bg-elevated border-line'}`}
              style={owner ? { borderColor: owner.color + '88' } : undefined}>
              {owner && <span className="absolute inset-0 pointer-events-none" style={{ background: owner.color, opacity: 0.12 }} />}
              <span className="relative w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-semibold shrink-0"
                style={owner ? { background: owner.color, color: '#000' } : undefined}>
                <span className={owner ? '' : 'w-8 h-8 rounded-full bg-soft text-muted flex items-center justify-center'}>{i + 1}</span>
              </span>
              <span className="relative flex-1 min-w-0">
                <span className={`block truncate text-[16px] font-semibold ${owner ? 'text-dark' : st.done ? 'text-muted' : 'text-dark/80'}`}>{a.text}</span>
                {owner && <span className="block text-[11px] font-semibold" style={{ color: owner.color }}>{owner.name}</span>}
              </span>
              <span className={`relative text-[18px] font-semibold tabular-nums ${owner ? 'text-dark' : 'text-muted'}`}>{a.points}</span>
            </button>
          )
        })}
      </section>

      {st.done ? (
        <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3">
          <p className="text-[15px] text-dark">
            {st.allFound ? 'Tableau complet ! ' : st.allOut ? 'Toutes les équipes ont 3 fautes. ' : 'Manche terminée. '}
          </p>
          <div className="flex flex-col gap-1.5">
            {game.teams.map((t, i) => (
              <div key={i} className="flex items-center justify-between text-[14px]">
                <span className="font-semibold" style={{ color: t.color }}>{t.name}</span>
                <span className="text-dark tabular-nums">+{st.pts[i]}</span>
              </div>
            ))}
          </div>
          <div className="flex gap-2">
            {log.length > 0 && <button onClick={undo} className="h-12 px-4 rounded-full bg-elevated border border-line text-[13px] font-semibold text-muted">Annuler</button>}
            <button onClick={next} className="flex-1 h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold">
              {game.round + 1 >= game.questions.length ? 'Voir les résultats' : 'Manche suivante'}
            </button>
          </div>
        </section>
      ) : (
        <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3">
          <button onClick={fault} className="h-12 rounded-full border text-[14px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '66', background: CORAL + '10' }}>
            ✕ Faute pour {team?.name}
          </button>
          <div className="flex gap-2">
            <button onClick={undo} disabled={!log.length} className="flex-1 h-11 rounded-full bg-elevated border border-line text-[13px] font-semibold text-muted disabled:opacity-40">Annuler</button>
            <button onClick={end} className="flex-1 h-11 rounded-full bg-elevated border border-line-strong text-[13px] font-semibold text-dark">Terminer la manche</button>
          </div>
          <p className="text-[11px] text-accent">Touche une réponse pour la donner à l’équipe dont c’est le tour, puis le tour passe à la suivante. 3 fautes et l’équipe ne joue plus de la manche. Touche une équipe en haut pour lui donner la main.</p>
        </section>
      )}
    </>
  )
}

function Scoreboard({ teams, active, roundPts, strikes, onPick }) {
  return (
    <div className={`grid gap-2 ${teams.length >= 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {teams.map((t, i) => {
        const out = strikes && strikes[i] >= MAX_STRIKES
        return (
          <button key={i} onClick={() => onPick?.(i)} style={{ ...NOMIN, borderColor: i === active ? t.color : 'rgb(var(--color-dark) / 0.08)', background: i === active ? t.color + '14' : undefined }}
            className={`rounded-[18px] bg-surface border p-3 text-left transition-colors ${out ? 'opacity-45' : ''}`}>
            <p className="text-[12px] font-semibold truncate" style={{ color: t.color }}>{t.name}</p>
            <p className="text-[22px] font-semibold text-dark leading-tight"><AnimatedNumber value={t.score + (roundPts?.[i] ?? 0)} /></p>
            {strikes && (
              <p className="text-[10px] tracking-[0.15em] h-3 leading-3" style={{ color: CORAL }}>{'✕'.repeat(strikes[i])}</p>
            )}
          </button>
        )
      })}
    </div>
  )
}

// ─── Fin de partie ─────────────────────────────────────────────────────────

function EndScreen({ game, onReplay, onQuit }) {
  const ranked = [...game.teams].sort((a, b) => b.score - a.score)
  const tie = ranked.length > 1 && ranked[0].score === ranked[1].score
  return (
    <>
      <section className="relative overflow-hidden rounded-[24px] bg-surface border border-line p-6 text-center">
        <div className="absolute inset-0 bg-aurora opacity-[0.12] pointer-events-none" />
        <p className="relative text-[11px] font-medium uppercase tracking-[0.12em] text-aurora">Fin de partie</p>
        <p className="relative text-[30px] font-semibold tracking-tight text-dark leading-tight mt-2">{tie ? 'Égalité !' : `${ranked[0].name} gagne !`}</p>
        <p className="relative text-[48px] font-semibold leading-none mt-3" style={{ color: ranked[0].color }}><AnimatedNumber value={ranked[0].score} /></p>
        <p className="relative text-[12px] text-muted mt-1">points</p>
      </section>
      <section className="rounded-[24px] bg-surface border border-line overflow-hidden">
        {ranked.map((t, i) => (
          <div key={i} className="flex items-center gap-3 px-4 h-14 border-b border-line last:border-0">
            <span className="w-7 text-[15px] font-semibold text-muted">{i + 1}</span>
            <span className="w-3 h-3 rounded-full" style={{ background: t.color }} />
            <span className="flex-1 text-[15px] font-semibold text-dark truncate">{t.name}</span>
            <span className="text-[17px] font-semibold text-dark tabular-nums">{t.score}</span>
          </div>
        ))}
      </section>
      <button onClick={onReplay} className="h-12 rounded-full bg-primary text-on-primary text-[15px] font-semibold">Rejouer avec les mêmes équipes</button>
      <button onClick={onQuit} className="h-12 rounded-full bg-surface border border-line-strong text-dark text-[14px] font-semibold">Nouvelle partie</button>
    </>
  )
}

// ─── Questions : import par texte collé ────────────────────────────────────

function QuestionsSheet({ custom, setCustom, useSamples, setUseSamples, onClose }) {
  const [text, setText] = useState('')
  const [msg, setMsg] = useState('')
  const parsed = useMemo(() => parseQuestions(text), [text])

  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[20px] font-semibold tracking-tight text-dark">Questions</p>
          <p className="text-[12px] text-muted mt-0.5">{custom.length} question{custom.length > 1 ? 's' : ''} à toi, enregistrées sur ce téléphone</p>
        </div>
        <button onClick={onClose} className="w-9 h-9 rounded-full bg-soft flex items-center justify-center text-muted shrink-0" style={NOMIN} aria-label="Fermer">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>

      <button onClick={() => setUseSamples(v => !v)} className="h-12 rounded-[14px] bg-soft border border-line px-4 flex items-center justify-between">
        <span className="text-[14px] text-dark">Utiliser les {SAMPLE_QUESTIONS.length} questions intégrées</span>
        <span className={`w-11 h-6 rounded-full p-0.5 transition-colors ${useSamples ? 'bg-primary' : 'bg-elevated border border-line-strong'}`}>
          <span className={`block w-5 h-5 rounded-full transition-transform ${useSamples ? 'translate-x-5 bg-[rgb(var(--color-on-primary))]' : 'bg-muted'}`} />
        </span>
      </button>

      <div className="flex flex-col gap-1.5">
        <p className="text-[12px] font-medium text-muted">Ajouter des questions (colle ton texte)</p>
        <textarea value={text} onChange={e => { setText(e.target.value); setMsg('') }} rows={8}
          placeholder={'? Une chose qu’on emporte à la plage\nServiette | 38\nCrème solaire | 27 | creme, solaire\nParasol | 15\n\n? Question suivante…'}
          className="bg-soft rounded-[14px] px-4 py-3 text-[13px] text-dark font-mono outline-none placeholder:text-accent resize-none" />
        <p className="text-[11px] text-accent">Une question par bloc : « ? » puis la question, puis une réponse par ligne « Réponse | points » (variantes acceptées après un 2e « | », séparées par des virgules). Le JSON marche aussi.</p>
      </div>
      <button disabled={!parsed.length} onClick={() => { setCustom(c => [...c, ...parsed]); setMsg(`${parsed.length} question${parsed.length > 1 ? 's' : ''} ajoutée${parsed.length > 1 ? 's' : ''}.`); setText('') }}
        className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">
        {parsed.length ? `Ajouter ${parsed.length} question${parsed.length > 1 ? 's' : ''}` : 'Ajouter'}
      </button>
      {msg && <p className="text-[13px] text-success">{msg}</p>}

      {custom.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-[12px] font-medium text-muted">Mes questions</p>
          {custom.map((q, i) => (
            <div key={i} className="rounded-[14px] bg-surface border border-line px-3 py-2.5 flex items-center gap-2">
              <div className="flex-1 min-w-0">
                <p className="text-[13px] font-semibold text-dark truncate">{q.q}</p>
                <p className="text-[11px] text-muted truncate">{q.answers.map(a => `${a.text} ${a.points}`).join(' · ')}</p>
              </div>
              <button onClick={() => setCustom(c => c.filter((_, j) => j !== i))} style={NOMIN} className="w-8 h-8 rounded-full bg-elevated flex items-center justify-center text-muted shrink-0" aria-label="Supprimer">
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
              </button>
            </div>
          ))}
          <button onClick={() => navigator.clipboard?.writeText(questionsToText(custom))} className="h-10 rounded-full bg-elevated border border-line text-[12px] font-semibold text-dark">Copier mes questions (sauvegarde)</button>
        </div>
      )}
    </BottomSheet>
  )
}
