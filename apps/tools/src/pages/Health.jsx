import { useMemo } from 'react'
import AppHeader from '../components/AppHeader'
import { useHealthCards } from '../components/HealthCards'
import ConnectionsBar from '../components/ConnectionsBar'
import { useAuth } from '../hooks/useAuth'

// Onglet Santé : les connexions de chacun en haut, puis pas, poids et la dernière nuit en grand.
export default function Health() {
  const { user } = useAuth()
  const today = useMemo(() => new Date(), [])
  const { cards, sheets, refresh } = useHealthCards({ user, today, sport: false, detailed: true })

  return (
    <div className="relative w-full h-dvh overflow-hidden bg-base">
      <AppHeader title="Santé" />
      <main className="absolute inset-0 overflow-y-auto">
        <div className="px-4 pt-[92px] pb-10 flex flex-col gap-3 max-w-[720px] mx-auto">
          <ConnectionsBar user={user} onSynced={refresh} />
          {cards}
        </div>
      </main>
      {sheets}
    </div>
  )
}
