import { useState } from 'react'
import { Navigate } from 'react-router-dom'
import { Avatar } from '../../lib/ui'
import { QUI_POURRAIT, pick } from '../../lib/questions'
import { GameShell } from '../event/QuiPourrait'
import { useFreePlayers, MIN_PLAYERS } from './FreeGames'

// « Qui pourrait… » sur un seul téléphone : chacun vote à son tour, en secret.
export default function FreeQuiPourrait() {
  const [players] = useFreePlayers()
  const [asked, setAsked] = useState([])
  const [question, setQuestion] = useState(() => pick(QUI_POURRAIT))
  const [turn, setTurn] = useState(0)          // index du joueur qui vote
  const [choice, setChoice] = useState(null)
  const [votes, setVotes] = useState([])       // ids votés
  const [phase, setPhase] = useState('pass')   // pass → vote → … → results

  if (players.length < MIN_PLAYERS['qui-pourrait']) return <Navigate to="/jeux" replace />

  const voter = players[turn]

  function validate() {
    const next = [...votes, choice]
    setVotes(next)
    setChoice(null)
    if (turn + 1 < players.length) { setTurn(turn + 1); setPhase('pass') }
    else setPhase('results')
  }

  function nextQuestion() {
    const done = [...asked, question]
    setAsked(done)
    setQuestion(pick(QUI_POURRAIT, done))
    setVotes([]); setTurn(0); setChoice(null); setPhase('pass')
  }

  const card = (
    <div className="px-5 py-6 rounded-[20px] bg-white text-dark text-center shadow-xl">
      <span className="text-xs font-semibold text-primary uppercase tracking-wider">Qui pourrait…</span>
      <p className="mt-2 text-[22px] font-bold leading-snug">{question}</p>
    </div>
  )

  if (phase === 'pass') {
    return (
      <GameShell title="Qui pourrait…" backTo="/jeux">
        <main className="flex-1 flex flex-col gap-5 px-4 pt-4 pb-6">
          {card}
          <div className="flex-1 flex flex-col items-center justify-center gap-3 text-center">
            <Avatar name={voter.display_name} id={voter.user_id} size={72} ring={false} />
            <p className="text-lg font-bold">Passe le téléphone à {voter.display_name}</p>
            <p className="text-sm text-white/80">Vote {turn + 1} sur {players.length}. Les autres ne regardent pas !</p>
          </div>
          <button onClick={() => setPhase('vote')} className="h-[52px] rounded-[14px] bg-white text-primary text-[15px] font-semibold">
            C'est moi, je vote
          </button>
        </main>
      </GameShell>
    )
  }

  if (phase === 'vote') {
    return (
      <GameShell title="Qui pourrait…" backTo="/jeux">
        <main className="flex-1 flex flex-col gap-[18px] px-4 pt-4 pb-6">
          {card}
          <p className="text-center text-sm font-semibold">{voter.display_name}, à toi de choisir</p>
          <div className="grid grid-cols-4 gap-2.5">
            {players.map(p => {
              const on = choice === p.user_id
              return (
                <button key={p.user_id} onClick={() => setChoice(p.user_id)} aria-pressed={on}
                  className={`flex flex-col items-center gap-1.5 px-1 py-2.5 rounded-[14px] border-2 ${on ? 'bg-white text-dark border-white' : 'bg-white/10 text-white border-white/25'}`}>
                  <Avatar name={p.display_name} id={p.user_id} size={44} ring={false} />
                  <span className="text-xs font-semibold truncate max-w-full">{p.display_name}</span>
                </button>
              )
            })}
          </div>
          <button onClick={validate} disabled={!choice}
            className={`mt-auto h-[52px] rounded-[14px] text-[15px] font-semibold ${choice ? 'bg-white text-primary' : 'bg-white/20 text-white/85'}`}>
            {choice ? 'Valider mon vote' : 'Choisis quelqu’un'}
          </button>
        </main>
      </GameShell>
    )
  }

  // Résultats
  const tally = Object.entries(votes.reduce((acc, id) => ({ ...acc, [id]: (acc[id] ?? 0) + 1 }), {})).sort((a, b) => b[1] - a[1])
  const max = tally[0]?.[1] ?? 0
  const nameOf = id => players.find(p => p.user_id === id)?.display_name ?? '?'
  return (
    <GameShell title="Qui pourrait…" backTo="/jeux">
      <main className="flex-1 flex flex-col gap-4 px-4 pt-4 pb-6">
        <div className="p-5 rounded-[20px] bg-white text-dark shadow-xl flex flex-col gap-3">
          <span className="text-xs font-semibold text-primary uppercase tracking-wider text-center">Résultats</span>
          <p className="text-lg font-bold text-center leading-snug">Qui pourrait {question}</p>
          <ul className="flex flex-col gap-2 pt-1">
            {tally.map(([id, n]) => (
              <li key={id} className="flex items-center gap-2.5">
                <Avatar name={nameOf(id)} id={id} size={32} ring={false} />
                <span className="flex-1 flex flex-col gap-1">
                  <span className="text-sm font-semibold">{nameOf(id)}</span>
                  <span className="h-2 rounded bg-soft overflow-hidden"><span className="block h-2 bg-primary rounded" style={{ width: `${n / max * 100}%` }} /></span>
                </span>
                <span className="text-sm font-bold w-6 text-right">{n}</span>
              </li>
            ))}
          </ul>
        </div>
        <button onClick={nextQuestion} className="mt-auto h-[52px] rounded-[14px] bg-white text-primary text-[15px] font-semibold">Question suivante</button>
      </main>
    </GameShell>
  )
}
