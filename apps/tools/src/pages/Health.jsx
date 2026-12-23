import { useMemo } from 'react'
import AppHeader from '../components/AppHeader'
import { useHealthCards } from '../components/HealthCards'
import WithingsCard from '../components/WithingsCard'
import { useAuth } from '../hooks/useAuth'

// Onglet Santé : les encarts sommeil, poids et sport (aussi sur l'accueil) + les connexions de chacun.
export default function Health() {
  const { user } = useAuth()
  const today = useMemo(() => new Date(), [])
  const { cards, sheets, refresh } = useHealthCards({ user, today })

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-base">
      <AppHeader title="Santé" />
      <main className="absolute inset-0 overflow-y-auto">
        <div className="px-4 pt-[92px] pb-10 flex flex-col gap-3 max-w-[720px] mx-auto">
          {cards}
          <h2 className="text-[15px] font-semibold tracking-tight text-dark px-1 mt-4">Connexions</h2>
          <WithingsCard onSynced={refresh} />
        </div>
      </main>
      {sheets}
    </div>
  )
}
