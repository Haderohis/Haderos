import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BottomSheet from '../components/BottomSheet'
import EmptyState from '../components/EmptyState'
import AnimatedNumber from '../components/AnimatedNumber'
import { SAMPLE_QUESTIONS, parseQuestions, questionsToText } from '../lib/surveyQuestions'

// « Le Grand Sondage » : jeu de sondage en équipes (on a demandé à 100 personnes…).
// Un téléphone qui passe de main en main, ou un animateur qui tient le téléphone.
// Manche : l'équipe active propose des réponses (saisie ou toucher la case) ; 3 erreurs → l'autre équipe
// peut voler la cagnotte en une seule proposition. Les points de la manche vont à l'équipe qui gagne.
// Questions : exemples intégrés + questions importées (texte collé), stockées sur l'appareil.

const NOMIN = { minWidth: 0, minHeight: 0 }
const CORAL = '#FF5A5F'
const TEAM_COLORS = ['#7FD4F0', '#FF8A4C', '#B7A9F7', '#F3A6C8', '#3FD68A', '#FFC23D']
const MAX_STRIKES = 3
const LS_GAME = 'survey_game'
const LS_QUESTIONS = 'survey_questions'

const norm = (s) => (s ?? '').toString().normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
  .replace(/\b(le|la|les|un|une|des|du|de|d|l)\b/g, '').replace(/\s+/g, ' ').trim()
  .replace(/s\b/g, '') // pluriel simple

function matchAnswer(guess, answers, revealed) {
  const g = norm(guess)
  if (!g) return -1
  return answers.findIndex((a, i) => !revealed.includes(i) && [a.text, ...(a.alias ?? [])].some(t => {
    const n = norm(t)
    return n === g || (g.length >= 4 && (n.includes(g) || g.includes(n)))
  }))
}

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
      <header className="fixed top-0 inset-x-0 z-30 h-[76px] flex items-center px-4 glass-header">
        <button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate('/games'))} className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark">Le Grand Sondage</h1>
        {game && (
          <button onClick={quit} style={NOMIN} className="ml-auto h-9 px-3 rounded-full bg-surface border border-line text-[12px] font-semibold text-muted">Quitter</button>
        )}
      </header>

      <main className="pt-[92px] pb-10 px-4">
        <div className="max-w-xl mx-auto flex flex-col gap-4">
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
  return { active: round % nTeams, revealed: [], strikes: 0, phase: 'play', pot: 0, steal: null, winner: null }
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
        <p className="relative text-[13px] text-muted mt-1.5">Trouvez les réponses les plus données. 3 erreurs et l’autre équipe peut voler les points de la manche.</p>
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

// ─── Manche ────────────────────────────────────────────────────────────────

function Round({ game, setGame }) {
  const q = game.questions[game.round]
  const answers = [...q.answers].sort((a, b) => b.points - a.points)
  const [guess, setGuess] = useState('')
  const [flash, setFlash] = useState(null) // 'ok' | 'ko'
  const team = game.teams[game.active]
  const stealer = game.steal != null ? game.teams[game.steal] : null
  const allFound = game.revealed.length === answers.length
  const roundPoints = game.revealed.reduce((n, i) => n + answers[i].points, 0)

  const set = (patch) => setGame(g => ({ ...g, ...patch }))
  const blink = (k) => { setFlash(k); setTimeout(() => setFlash(null), 650) }

  const award = (teamIdx, extraRevealed) => {
    setGame(g => {
      const revealed = extraRevealed ?? g.revealed
      const pot = revealed.reduce((n, i) => n + answers[i].points, 0)
      return { ...g, revealed, phase: 'done', winner: teamIdx, pot, teams: g.teams.map((t, i) => (i === teamIdx ? { ...t, score: t.score + pot } : t)) }
    })
  }

  const reveal = (i) => {
    if (game.phase === 'done' || game.revealed.includes(i)) return
    blink('ok')
    if (game.phase === 'steal') { award(game.steal, [...game.revealed, i]); return }
    const revealed = [...game.revealed, i]
    if (revealed.length === answers.length) award(game.active, revealed)
    else set({ revealed })
  }

  const strike = () => {
    if (game.phase === 'done') return
    blink('ko')
    if (game.phase === 'steal') { award(game.active); return } // vol raté : l'équipe active garde la cagnotte
    const strikes = game.strikes + 1
    if (strikes >= MAX_STRIKES) set({ strikes, phase: 'steal', steal: (game.active + 1) % game.teams.length })
    else set({ strikes })
  }

  const submit = (e) => {
    e.preventDefault()
    const i = matchAnswer(guess, answers, game.revealed)
    setGuess('')
    if (i >= 0) reveal(i); else strike()
  }

  const next = () => setGame(g => ({ ...g, round: g.round + 1, ...newRound(g.round + 1, g.teams.length) }))

  return (
    <>
      <Scoreboard teams={game.teams} active={game.phase === 'steal' ? game.steal : game.active} />

      <section className={`relative overflow-hidden rounded-[24px] bg-surface border p-5 transition-colors ${flash === 'ko' ? 'border-[#FF5A5F]' : flash === 'ok' ? 'border-[#3FD68A]' : 'border-line'}`}>
        <div className="absolute inset-0 bg-aurora opacity-[0.07] pointer-events-none" />
        <p className="relative text-[11px] font-medium uppercase tracking-[0.12em] text-aurora w-fit">Manche {game.round + 1} / {game.questions.length} · On a demandé à 100 personnes</p>
        <p className="relative text-[21px] font-semibold tracking-tight text-dark leading-snug mt-1.5">{q.q}</p>
        <div className="relative flex items-center justify-between mt-3">
          <p className="text-[12px] text-muted">Points de la manche</p>
          <p className="text-[22px] font-semibold text-dark"><AnimatedNumber value={roundPoints} /></p>
        </div>
      </section>

      {/* Tableau des réponses */}
      <section className="grid grid-cols-1 gap-2">
        {answers.map((a, i) => {
          const shown = game.revealed.includes(i) || game.phase === 'done'
          const found = game.revealed.includes(i)
          return (
            <button key={i} onClick={() => reveal(i)} disabled={shown}
              className={`relative h-14 rounded-[16px] border flex items-center gap-3 px-3 text-left overflow-hidden ${found ? 'bg-surface border-line-strong' : shown ? 'bg-surface/50 border-line' : 'bg-elevated border-line'}`}>
              {found && <span className="absolute inset-0 bg-aurora opacity-[0.12] pointer-events-none" />}
              <span className={`relative w-8 h-8 rounded-full flex items-center justify-center text-[13px] font-semibold shrink-0 ${found ? 'bg-aurora text-black' : 'bg-soft text-muted'}`}>{i + 1}</span>
              <span className={`relative flex-1 min-w-0 truncate text-[16px] font-semibold ${shown ? (found ? 'text-dark' : 'text-muted') : 'text-accent'}`}>
                {shown ? a.text : '• • •'}
              </span>
              <span className={`relative text-[18px] font-semibold tabular-nums ${shown ? (found ? 'text-dark' : 'text-muted') : 'text-transparent'}`}>{a.points}</span>
            </button>
          )
        })}
      </section>

      {/* Erreurs */}
      <div className="flex items-center justify-center gap-2">
        {Array.from({ length: MAX_STRIKES }, (_, i) => (
          <span key={i} className="w-11 h-11 rounded-full border-2 flex items-center justify-center text-[18px] font-bold"
            style={{ borderColor: i < game.strikes ? CORAL : 'rgb(var(--color-dark) / 0.15)', color: i < game.strikes ? CORAL : 'transparent', background: i < game.strikes ? CORAL + '1A' : 'transparent' }}>✕</span>
        ))}
      </div>

      {game.phase === 'done' ? (
        <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3">
          <p className="text-[15px] text-dark">
            {allFound && game.winner === game.active && game.steal == null ? 'Tableau complet ! ' : game.steal != null && game.winner === game.steal ? 'Vol réussi ! ' : game.steal != null ? 'Vol raté. ' : ''}
            <span className="font-semibold" style={{ color: game.teams[game.winner].color }}>{game.teams[game.winner].name}</span> remporte {game.pot} points.
          </p>
          <button onClick={next} className="h-12 rounded-full bg-primary text-on-primary text-[14px] font-semibold">
            {game.round + 1 >= game.questions.length ? 'Voir les résultats' : 'Manche suivante'}
          </button>
        </section>
      ) : (
        <section className="rounded-[24px] bg-surface border border-line p-4 flex flex-col gap-3">
          <p className="text-[13px] text-muted">
            {game.phase === 'steal'
              ? <>Vol ! <span className="font-semibold" style={{ color: stealer.color }}>{stealer.name}</span> a <b className="text-dark">une seule</b> proposition pour prendre les points.</>
              : <>À <span className="font-semibold" style={{ color: team.color }}>{team.name}</span> de répondre{team.players ? ` (${team.players})` : ''}.</>}
          </p>
          <form onSubmit={submit} className="flex gap-2">
            <input value={guess} onChange={e => setGuess(e.target.value)} placeholder="Taper une réponse…"
              className="flex-1 min-w-0 h-12 rounded-full bg-soft border border-transparent focus:border-line-strong px-4 text-[15px] text-dark outline-none placeholder:text-accent" />
            <button type="submit" disabled={!guess.trim()} className="h-12 px-5 rounded-full bg-primary text-on-primary text-[14px] font-semibold disabled:opacity-40">Valider</button>
          </form>
          <div className="flex gap-2">
            <button onClick={strike} className="flex-1 h-11 rounded-full border text-[13px] font-semibold" style={{ color: CORAL, borderColor: CORAL + '66' }}>✕ Mauvaise réponse</button>
            {game.phase === 'play' && (
              <button onClick={() => award(game.active)} className="flex-1 h-11 rounded-full bg-elevated border border-line-strong text-[13px] font-semibold text-dark">Arrêter la manche</button>
            )}
          </div>
          <p className="text-[11px] text-accent">Animateur : touche une case pour la révéler si la réponse est bonne mais formulée autrement.</p>
        </section>
      )}
    </>
  )
}

function Scoreboard({ teams, active }) {
  return (
    <div className={`grid gap-2 ${teams.length > 3 ? 'grid-cols-3' : teams.length === 3 ? 'grid-cols-3' : 'grid-cols-2'}`}>
      {teams.map((t, i) => (
        <div key={i} className="rounded-[18px] bg-surface border p-3 transition-colors"
          style={{ borderColor: i === active ? t.color : 'rgb(var(--color-dark) / 0.08)', background: i === active ? t.color + '14' : undefined }}>
          <p className="text-[12px] font-semibold truncate" style={{ color: t.color }}>{t.name}</p>
          <p className="text-[22px] font-semibold text-dark leading-tight"><AnimatedNumber value={t.score} /></p>
        </div>
      ))}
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
      {msg && <p className="text-[13px] text-[#3FD68A]">{msg}</p>}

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
