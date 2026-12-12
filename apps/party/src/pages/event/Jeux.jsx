import { useEffect, useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { supabase } from '@haderos/auth'
import { Icon, Badge } from '../../lib/ui'

export const GAMES = [
  { id: 'qui-pourrait', title: 'Qui pourrait…', sub: 'Chacun vote pour un invité', meta: '3+ joueurs · 15 min', icon: 'users', bg: 'linear-gradient(135deg, #6c63ff 0%, #c4b5fd 100%)', ready: true },
  { id: 'action-verite', title: 'Action ou vérité', sub: 'Questions et défis au hasard', meta: '2+ joueurs · libre', icon: 'flame', bg: 'linear-gradient(135deg, #f97316 0%, #fbbf24 100%)', ready: true },
  { id: 'blind-test', title: 'Blind test', sub: 'Devine la chanson le plus vite', meta: '2+ joueurs · 20 min', icon: 'music', bg: 'linear-gradient(135deg, #0891b2 0%, #a5f3fc 100%)', ready: false },
  { id: 'loup-garou', title: 'Loup-garou', sub: 'Le téléphone distribue les rôles', meta: '6+ joueurs · 30 min', icon: 'moon', bg: 'linear-gradient(135deg, #211738 0%, #736694 100%)', ready: false },
]

export default function Jeux() {
  const { event, members } = useOutletContext()
  const [live, setLive] = useState(false)
  const players = members.filter(m => m.rsvp === 'yes').length

  useEffect(() => {
    supabase.from('party_game_rounds').select('status').eq('event_id', event.id).order('created_at', { ascending: false }).limit(1)
      .then(({ data }) => setLive(data?.[0]?.status === 'open'))
  }, [event.id])

  return (
    <main className="flex-1 flex flex-col gap-3 px-4 pt-3.5 pb-8">
      <div className="flex items-center gap-3 p-3.5 rounded-2xl bg-soft">
        <span className="w-10 h-10 rounded-xl bg-primary text-white flex items-center justify-center"><Icon name="dice" /></span>
        <span className="flex-1 text-[13px] leading-snug"><strong>{players} joueur{players > 1 ? 's' : ''}</strong> inscrit{players > 1 ? 's' : ''}. Lance un jeu, chacun joue sur son téléphone.</span>
      </div>
      <h2 className="mt-1.5 mx-0.5 text-[13px] font-semibold text-muted uppercase tracking-wide">Jeux disponibles</h2>
      {GAMES.map(g => {
        const inner = (
          <>
            <span className="w-12 h-12 rounded-xl text-white flex items-center justify-center shrink-0" style={{ background: g.bg }}><Icon name={g.icon} size={24} /></span>
            <span className="flex-1 min-w-0 flex flex-col gap-[3px]">
              <span className="flex items-center gap-1.5 text-sm font-semibold">
                {g.title}
                {g.id === 'qui-pourrait' && live && <Badge tone="green">En cours</Badge>}
                {!g.ready && <Badge tone="gray">Bientôt</Badge>}
              </span>
              <span className="text-xs text-muted">{g.sub}</span>
              <span className="text-[11px] font-medium text-primary">{g.meta}</span>
            </span>
            {g.ready && <span className="text-accent"><Icon name="chevron" size={20} /></span>}
          </>
        )
        return g.ready ? (
          <Link key={g.id} to={`/e/${event.id}/jeux/${g.id}`} className="flex items-center gap-3 px-3.5 py-3 bg-white rounded-[14px] text-dark">{inner}</Link>
        ) : (
          <div key={g.id} className="flex items-center gap-3 px-3.5 py-3 bg-white/60 rounded-[14px] text-dark opacity-70">{inner}</div>
        )
      })}
    </main>
  )
}
