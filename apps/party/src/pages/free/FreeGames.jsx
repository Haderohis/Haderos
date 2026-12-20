import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Page, Header, BackLink, Icon, Avatar, Badge, inputCls } from '../../lib/ui'
import { GAMES } from '../event/Jeux'

const KEY = 'party_free_players'

// Joueurs d'une partie libre (sans soirée), gardés sur ce téléphone.
export function useFreePlayers() {
  const [players, setPlayers] = useState(() => {
    try { return JSON.parse(localStorage.getItem(KEY)) ?? [] } catch { return [] }
  })
  useEffect(() => { localStorage.setItem(KEY, JSON.stringify(players)) }, [players])
  return [players, setPlayers]
}

// Minimum de joueurs pour lancer chaque jeu
export const MIN_PLAYERS = { 'qui-pourrait': 3, 'action-verite': 2 }

export default function FreeGames() {
  const [players, setPlayers] = useFreePlayers()
  const [name, setName] = useState('')

  function add(e) {
    e.preventDefault()
    const n = name.trim()
    if (!n) return
    setPlayers(p => [...p, { user_id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, display_name: n }])
    setName('')
  }
  const remove = id => setPlayers(p => p.filter(x => x.user_id !== id))

  return (
    <Page>
      <Header title="Jeux" left={<BackLink to="/" />} />
      <main className="flex-1 flex flex-col gap-3 px-4 pt-3.5 pb-8">
        <section className="flex flex-col gap-3 p-3.5 bg-white rounded-2xl">
          <div className="flex justify-between items-baseline">
            <h2 className="text-base font-bold">Joueurs</h2>
            <span className="text-xs text-muted">{players.length} joueur{players.length > 1 ? 's' : ''}</span>
          </div>
          <form onSubmit={add} className="flex gap-2">
            <input className={inputCls} value={name} onChange={e => setName(e.target.value)} placeholder="Prénom du joueur" aria-label="Prénom du joueur" />
            <button type="submit" disabled={!name.trim()} aria-label="Ajouter le joueur"
              className="w-12 h-12 shrink-0 rounded-xl bg-primary text-white flex items-center justify-center disabled:opacity-50">
              <Icon name="plus" size={20} />
            </button>
          </form>
          {players.length > 0 ? (
            <div className="flex flex-wrap gap-1.5">
              {players.map(p => (
                <span key={p.user_id} className="inline-flex items-center gap-1.5 pl-0.5 pr-1 py-0.5 rounded-full bg-soft text-[13px] font-semibold">
                  <Avatar name={p.display_name} id={p.user_id} size={26} ring={false} />
                  {p.display_name}
                  <button aria-label={`Retirer ${p.display_name}`} onClick={() => remove(p.user_id)} className="w-6 h-6 flex items-center justify-center text-muted">
                    <Icon name="x" size={14} />
                  </button>
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-muted">Ajoute les personnes autour de toi, puis choisis un jeu. On se passe le téléphone.</p>
          )}
          {players.length > 0 && (
            <button onClick={() => setPlayers([])} className="self-start text-xs font-semibold text-muted">Tout effacer</button>
          )}
        </section>

        <h2 className="mt-1.5 mx-0.5 text-[13px] font-semibold text-muted uppercase tracking-wide">Jeux</h2>
        {GAMES.map(g => {
          const min = MIN_PLAYERS[g.id]
          const ready = g.ready && players.length >= min
          const inner = (
            <>
              <span className="w-12 h-12 rounded-xl text-white flex items-center justify-center shrink-0" style={{ background: g.bg }}><Icon name={g.icon} size={24} /></span>
              <span className="flex-1 min-w-0 flex flex-col gap-[3px]">
                <span className="flex items-center gap-1.5 text-sm font-semibold">
                  {g.title}
                  {!g.ready && <Badge tone="gray">Bientôt</Badge>}
                </span>
                <span className="text-xs text-muted">{g.sub}</span>
                <span className="text-[11px] font-medium text-primary">
                  {g.ready && !ready ? `Ajoute au moins ${min} joueurs` : g.meta}
                </span>
              </span>
              {ready && <span className="text-accent"><Icon name="chevron" size={20} /></span>}
            </>
          )
          return ready ? (
            <Link key={g.id} to={`/jeux/${g.id}`} className="flex items-center gap-3 px-3.5 py-3 bg-white rounded-[14px] text-dark">{inner}</Link>
          ) : (
            <div key={g.id} className="flex items-center gap-3 px-3.5 py-3 bg-white/60 rounded-[14px] text-dark opacity-70">{inner}</div>
          )
        })}
      </main>
    </Page>
  )
}
