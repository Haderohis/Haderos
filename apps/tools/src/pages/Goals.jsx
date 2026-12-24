import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { isPC } from '../hooks/usePC'
import AppHeader from '../components/AppHeader'
import EmptyState from '../components/EmptyState'
import { useAuth } from '../hooks/useAuth'
import { DisabledGoal } from '../components/GoalOff'
import { GoalTile, NewGoalSheet, availableTypes, useGoals } from '../components/GoalsCard'

// Liste de tous les objectifs (entrée « Objectifs » du menu)
export default function Goals() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const { goals, active, disabled, games, missing } = useGoals(user)
  const [creating, setCreating] = useState(false)
  const canAdd = !missing && goals != null && availableTypes(goals).length > 0

  return (
    <div className="min-h-dvh bg-base">
      <AppHeader title="Objectifs" />
      <main className="pt-[92px] pb-28 px-4 pc:px-8 pc:pb-10">
        <div className="max-w-xl mx-auto flex flex-col gap-3 pc-page pc-grid pc:grid pc:grid-cols-2 xl:grid-cols-3 pc:gap-4">
          {goals == null ? (
            <div className="h-[184px] rounded-[24px] bg-surface border border-line animate-pulse" />
          ) : missing ? (
            <EmptyState kicker="Configuration" title="Tables à créer" subtitle="Lance supabase/goals_migration.sql dans Supabase." />
          ) : goals.length === 0 ? (
            <EmptyState kicker="Objectifs" title="Aucun objectif" subtitle={`Crée ton premier objectif avec le bouton ${isPC() ? 'en haut' : 'en bas'}.`} />
          ) : (
            <>
              {active.map(g => (
                <GoalTile key={g.id} goal={g} games={games.filter(x => x.goal_id === g.id)} onOpen={() => navigate(`/goals/${g.id}`)} />
              ))}
              {disabled.map(g => (
                <DisabledGoal key={g.id} goal={g}><GoalTile goal={g} games={games.filter(x => x.goal_id === g.id)} /></DisabledGoal>
              ))}
            </>
          )}
          {!canAdd && goals?.length > 0 && (
            <p className="text-[12px] text-muted text-center px-6 mt-1">Un seul objectif par type. D’autres types d’objectifs arrivent bientôt.</p>
          )}
        </div>
      </main>
      {canAdd && (
        <div className="fixed bottom-4 left-4 right-4 z-10 max-w-xl mx-auto pc-action">
          <button onClick={() => setCreating(true)} className="w-full h-12 bg-primary rounded-full text-on-primary text-[14px] font-semibold">
            Nouvel objectif
          </button>
        </div>
      )}
      {creating && (
        <NewGoalSheet user={user} goals={goals} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); navigate(`/goals/${id}`) }} />
      )}
    </div>
  )
}
