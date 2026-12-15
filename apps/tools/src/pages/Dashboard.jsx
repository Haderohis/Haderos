import { useAuth } from '../hooks/useAuth'
import { useNavigate } from 'react-router-dom'

export default function Dashboard() {
  const { user, signOut } = useAuth()
  const navigate = useNavigate()

  const handleSignOut = async () => {
    await signOut()
    navigate('/login', { replace: true })
  }

  return (
    <main className="min-h-screen bg-base">
      <header className="bg-base border-b border-line px-4 py-3 flex items-center justify-between">
        <h1 className="text-lg font-semibold tracking-tight text-dark">Dashboard</h1>
        <button onClick={handleSignOut} className="btn-secondary text-sm px-3 py-1.5">
          Déconnexion
        </button>
      </header>

      <div className="max-w-2xl mx-auto px-4 py-6 space-y-4">
        <div className="card">
          <p className="text-sm text-muted">Connecté en tant que</p>
          <p className="font-medium text-dark mt-1">{user?.email}</p>
        </div>

        <div className="card">
          <h2 className="font-semibold text-dark mb-2">Démarrage rapide</h2>
          <p className="text-sm text-muted">
            Modifiez <code className="bg-soft px-1 rounded">src/pages/Dashboard.jsx</code> pour
            commencer à construire votre application.
          </p>
        </div>
      </div>
    </main>
  )
}
