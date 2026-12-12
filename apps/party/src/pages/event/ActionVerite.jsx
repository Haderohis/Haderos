import { useState } from 'react'
import { useOutletContext } from 'react-router-dom'
import { Avatar } from '../../lib/ui'
import { ACTIONS, VERITES, pick } from '../../lib/questions'
import { GameShell } from './QuiPourrait'

// Jeu local : un téléphone qui tourne, désigne un joueur au hasard parmi les inscrits.
export default function ActionVerite() {
  const { event, members } = useOutletContext()
  return <ActionVeriteGame players={members.filter(m => m.rsvp === 'yes')} backTo={`/e/${event.id}/jeux`} />
}

// players : [{ user_id, display_name }]
export function ActionVeriteGame({ players, backTo }) {
  const [player, setPlayer] = useState(null)
  const [card, setCard] = useState(null) // { kind, text }
  const [seen, setSeen] = useState([])

  function nextPlayer() {
    const pool = players.filter(p => p.user_id !== player?.user_id)
    const list = pool.length ? pool : players
    setPlayer(list[Math.floor(Math.random() * list.length)] ?? null)
    setCard(null)
  }
  function draw(kind) {
    const text = pick(kind === 'action' ? ACTIONS : VERITES, seen)
    setSeen(s => [...s, text])
    setCard({ kind, text })
  }

  return (
    <GameShell title="Action ou vérité" backTo={backTo}>
      <main className="flex-1 flex flex-col gap-5 px-4 pt-4 pb-6">
        {player ? (
          <div className="flex flex-col items-center gap-2 pt-2">
            <Avatar name={player.display_name} id={player.user_id} size={64} ring={false} />
            <span className="text-lg font-bold">À {player.display_name} de jouer</span>
          </div>
        ) : (
          <p className="text-center text-sm text-white/85 pt-4">Pose le téléphone au milieu et tire un joueur au hasard.</p>
        )}

        {card && (
          <div className="px-5 py-6 rounded-[20px] bg-white text-dark text-center shadow-xl">
            <span className="text-xs font-semibold text-primary uppercase tracking-wider">{card.kind === 'action' ? 'Action' : 'Vérité'}</span>
            <p className="mt-2 text-xl font-bold leading-snug">{card.text}</p>
          </div>
        )}

        <div className="mt-auto flex flex-col gap-2.5">
          {player && (
            <div className="flex gap-2.5">
              <button onClick={() => draw('verite')} className="flex-1 h-[52px] rounded-[14px] bg-white text-primary text-[15px] font-semibold">Vérité</button>
              <button onClick={() => draw('action')} className="flex-1 h-[52px] rounded-[14px] bg-white text-primary text-[15px] font-semibold">Action</button>
            </div>
          )}
          <button onClick={nextPlayer} disabled={players.length === 0}
            className="h-11 rounded-xl bg-white/15 text-white text-sm font-semibold disabled:opacity-50">
            {player ? 'Joueur suivant' : 'Tirer un joueur'}
          </button>
        </div>
      </main>
    </GameShell>
  )
}
