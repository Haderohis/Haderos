import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import EmptyState from '../components/EmptyState'
import RevealText from '../components/RevealText'
import TftGuide from '../components/guide/TftGuide'
import { useAuth } from '../hooks/useAuth'
import { supabase } from '../lib/supabase'
import { useGoalsOff } from '../lib/goalsOff'

// « Lancer une game » (demande utilisateur 2026-12-23) : guide ouvert depuis Challenge TFT.
// LoL et Valorant plus tard (demande utilisateur 2026-12-23).
export default function GameGuide() {
  const { id } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [goal, setGoal] = useState(undefined)
  const off = useGoalsOff(user).includes(id)

  useEffect(() => {
    if (!user) return
    let alive = true
    supabase.from('goals').select('id, kind').eq('id', id).maybeSingle().then(({ data }) => { if (alive) setGoal(data ?? null) })
    return () => { alive = false }
  }, [id, user])

  return (
    <div className="min-h-dvh bg-base">
      <header className="fixed top-0 inset-x-0 z-30 h-[76px] flex items-center px-4 glass-header pc:left-side pc:px-gut">
        <button onClick={() => (window.history.state?.idx > 0 ? navigate(-1) : navigate(`/goals/${id}`))} className="w-11 h-11 rounded-full bg-surface border border-line flex items-center justify-center text-dark" aria-label="Retour">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        </button>
        <h1 className="absolute left-1/2 -translate-x-1/2 text-[18px] font-semibold tracking-tight text-dark pc:static pc:translate-x-0 pc:ml-4 pc:text-[24px] whitespace-nowrap overflow-hidden"><RevealText text="Guide de game" /></h1>
      </header>
      <main className="pt-[92px] pb-10 px-4 pc:px-8">
        <div className="max-w-xl mx-auto flex flex-col gap-4 pc-page">
          {goal === undefined ? <div className="h-[200px] rounded-[24px] bg-surface border border-line animate-pulse" />
            : off ? <EmptyState kicker="Désactivé" title="Objectif en pause" subtitle="Réactive Challenge TFT dans Objectifs pour ouvrir son guide." />
            : goal?.kind === 'tft_master' ? <TftGuide goal={goal} />
            : <EmptyState kicker="Guide" title="Introuvable" subtitle="Le guide n’existe que pour Challenge TFT." />}
        </div>
      </main>
    </div>
  )
}
