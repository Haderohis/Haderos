import { useCallback, useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { supabase } from '@haderos/auth'
import { Icon, Avatar, Spinner, ErrorBox } from '../../lib/ui'
import { QUI_POURRAIT, pick } from '../../lib/questions'

export function GameShell({ title, backTo, children }) {
  return (
    <div className="min-h-[100dvh] flex flex-col text-white" style={{ background: 'linear-gradient(160deg, #6c63ff 0%, #4c3f8f 100%)' }}>
      <div className="max-w-lg w-full mx-auto flex-1 flex flex-col">
        <header className="flex items-center justify-between px-2 pt-3 pb-1">
          <Link to={backTo} aria-label="Quitter le jeu" className="w-11 h-11 flex items-center justify-center rounded-xl"><Icon name="x" /></Link>
          <div className="text-[17px] font-semibold">{title}</div>
          <div className="w-11 h-11" />
        </header>
        {children}
      </div>
    </div>
  )
}

export default function QuiPourrait() {
  const { event, members, user } = useOutletContext()
  const [rounds, setRounds] = useState(null)
  const [votes, setVotes] = useState([])
  const [choice, setChoice] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const players = members.filter(m => m.rsvp === 'yes' || m.rsvp === 'maybe')
  const round = rounds?.[0]

  const load = useCallback(async () => {
    const { data: r, error } = await supabase.from('party_game_rounds').select('*')
      .eq('event_id', event.id).eq('game', 'qui_pourrait').order('created_at', { ascending: false }).limit(30)
    if (error) { setError(error.message); setRounds([]); return }
    setRounds(r ?? [])
    if (r?.[0]) {
      const { data: v } = await supabase.from('party_game_votes').select('*').eq('round_id', r[0].id)
      setVotes(v ?? [])
    } else setVotes([])
  }, [event.id])

  useEffect(() => {
    load()
    const ch = supabase.channel(`game-${event.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'party_game_rounds', filter: `event_id=eq.${event.id}` }, load)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'party_game_votes', filter: `event_id=eq.${event.id}` }, load)
      .subscribe()
    return () => { supabase.removeChannel(ch) }
  }, [event.id, load])

  // Nouvelle question → on remet le choix à zéro
  useEffect(() => { setChoice(null) }, [round?.id])

  const myVote = votes.find(v => v.voter_id === user.id)

  async function newRound() {
    setBusy(true); setError('')
    if (round?.status === 'open') await supabase.from('party_game_rounds').update({ status: 'closed' }).eq('id', round.id)
    const question = pick(QUI_POURRAIT, (rounds ?? []).map(r => r.question))
    const { error } = await supabase.from('party_game_rounds').insert({ event_id: event.id, game: 'qui_pourrait', question })
    setBusy(false)
    if (error) setError(error.message)
    load()
  }

  async function vote() {
    if (!choice) return
    setBusy(true)
    const { error } = await supabase.from('party_game_votes')
      .upsert({ round_id: round.id, event_id: event.id, voter_id: user.id, target_id: choice })
    setBusy(false)
    if (error) setError(error.message)
    load()
  }

  async function reveal() {
    await supabase.from('party_game_rounds').update({ status: 'closed' }).eq('id', round.id)
    load()
  }

  const back = `/e/${event.id}/jeux`
  if (rounds === null) return <GameShell title="Qui pourrait…" backTo={back}><Spinner /></GameShell>

  const nameOf = id => members.find(m => m.user_id === id)?.display_name ?? '?'

  // Pas de partie, ou résultats de la dernière question
  if (!round || round.status === 'closed') {
    const tally = Object.entries(votes.reduce((acc, v) => ({ ...acc, [v.target_id]: (acc[v.target_id] ?? 0) + 1 }), {}))
      .sort((a, b) => b[1] - a[1])
    const max = tally[0]?.[1] ?? 0
    return (
      <GameShell title="Qui pourrait…" backTo={back}>
        <main className="flex-1 flex flex-col gap-4 px-4 pt-4 pb-6">
          {round ? (
            <div className="p-5 rounded-[20px] bg-white text-dark shadow-xl flex flex-col gap-3">
              <span className="text-xs font-semibold text-primary uppercase tracking-wider text-center">Résultats</span>
              <p className="text-lg font-bold text-center leading-snug">Qui pourrait {round.question}</p>
              {tally.length === 0 ? <p className="text-sm text-muted text-center">Personne n'a voté.</p> : (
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
              )}
            </div>
          ) : (
            <div className="p-6 rounded-[20px] bg-white text-dark text-center shadow-xl flex flex-col gap-2">
              <span className="text-xs font-semibold text-primary uppercase tracking-wider">Comment on joue</span>
              <p className="text-sm text-muted leading-relaxed">Une question s'affiche sur tous les téléphones. Chacun vote en secret pour l'invité qui correspond le mieux, puis on révèle les résultats.</p>
            </div>
          )}
          <ErrorBox>{error}</ErrorBox>
          <button onClick={newRound} disabled={busy} className="mt-auto h-[52px] rounded-[14px] bg-white text-primary text-[15px] font-semibold disabled:opacity-60">
            {round ? 'Question suivante' : 'Lancer la partie'}
          </button>
        </main>
      </GameShell>
    )
  }

  // Question en cours
  return (
    <GameShell title="Qui pourrait…" backTo={back}>
      <main className="flex-1 flex flex-col gap-[18px] px-4 pt-4 pb-6">
        <div className="px-5 py-6 rounded-[20px] bg-white text-dark text-center shadow-xl">
          <span className="text-xs font-semibold text-primary uppercase tracking-wider">Qui pourrait…</span>
          <p className="mt-2 text-[22px] font-bold leading-snug">{round.question}</p>
        </div>
        <div className="grid grid-cols-4 gap-2.5">
          {players.map(p => {
            const on = (choice ?? myVote?.target_id) === p.user_id
            return (
              <button key={p.user_id} onClick={() => setChoice(p.user_id)} aria-pressed={on}
                className={`flex flex-col items-center gap-1.5 px-1 py-2.5 rounded-[14px] border-2 ${on ? 'bg-white text-dark border-white' : 'bg-white/10 text-white border-white/25'}`}>
                <Avatar name={p.display_name} id={p.user_id} size={44} ring={false} />
                <span className="text-xs font-semibold truncate max-w-full">{p.user_id === user.id ? 'Moi' : p.display_name}</span>
              </button>
            )
          })}
        </div>
        <ErrorBox>{error}</ErrorBox>
        <div className="mt-auto flex flex-col gap-2.5">
          <div className="flex justify-center items-center gap-2 text-[13px] font-medium">
            <span aria-hidden="true" className="w-2 h-2 rounded-full bg-green-400" />{votes.length} / {players.length} ont voté
          </div>
          <button onClick={vote} disabled={busy || !choice || choice === myVote?.target_id}
            className={`h-[52px] rounded-[14px] text-[15px] font-semibold ${choice && choice !== myVote?.target_id ? 'bg-white text-primary' : 'bg-white/20 text-white/85'}`}>
            {myVote && (!choice || choice === myVote.target_id) ? 'Vote enregistré' : choice ? 'Valider mon vote' : 'Choisis quelqu’un'}
          </button>
          <div className="flex gap-2">
            <button onClick={reveal} className="flex-1 h-11 rounded-xl bg-white/15 text-white text-sm font-semibold">Voir les résultats</button>
            <button onClick={newRound} disabled={busy} className="flex-1 h-11 rounded-xl bg-white/15 text-white text-sm font-semibold">Passer</button>
          </div>
        </div>
      </main>
    </GameShell>
  )
}
