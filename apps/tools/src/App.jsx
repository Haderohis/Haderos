import { Component, lazy as reactLazy, Suspense, useEffect } from 'react'
import { BrowserRouter, Route } from 'react-router-dom'
import { ThemeProvider } from './contexts/ThemeContext'
import { ProtectedRoute } from './components/ProtectedRoute'
import PageTransition from './components/PageTransition'
import { Sidebar } from './components/Drawer'
import RestTimerHost from './components/RestTimer'
import { useAuth } from './hooks/useAuth'
import { rememberFor } from './lib/remember'
import { refreshTabs } from './lib/tabs'

// Après une mise en prod, les anciens fichiers de pages (noms hashés) n'existent plus sur le serveur :
// une app restée ouverte échouait à charger l'onglet et affichait une page noire. On recharge alors
// la page une fois (garde de 30 s dans sessionStorage pour ne pas boucler) pour récupérer la nouvelle version.
let preloading = false
const RELOAD_KEY = 'chunk_reload_at'
function reloadOnce() {
  const last = Number(sessionStorage.getItem(RELOAD_KEY) || 0)
  if (Date.now() - last < 30000) return false
  sessionStorage.setItem(RELOAD_KEY, String(Date.now()))
  window.location.reload()
  return true
}
if (typeof window !== 'undefined') {
  window.addEventListener('vite:preloadError', (e) => {
    if (preloading) return // chargement d'avance raté (hors ligne…) : l'onglet sera redemandé à l'ouverture
    if (reloadOnce()) e.preventDefault()
  })
}
const lazy = (load) => reactLazy(() => load().catch((err) => {
  if (reloadOnce()) return new Promise(() => {}) // la page se recharge
  throw err
}))

const Home = lazy(() => import('./pages/Home'))
const Login = lazy(() => import('./pages/Login'))
const Dashboard = lazy(() => import('./pages/Dashboard'))
const Checklist = lazy(() => import('./pages/Checklist'))
const Expenses = lazy(() => import('./pages/Expenses'))
const Settings = lazy(() => import('./pages/Settings'))
const Collection = lazy(() => import('./pages/Collection'))
const Sport = lazy(() => import('./pages/Sport'))
const Calendar = lazy(() => import('./pages/Calendar'))
const Kitchen = lazy(() => import('./pages/Kitchen'))
const Print3D = lazy(() => import('./pages/Print3D'))
const Languages = lazy(() => import('./pages/Languages'))
const Timeline = lazy(() => import('./pages/Timeline'))
const Travel = lazy(() => import('./pages/Travel'))
const Trip = lazy(() => import('./pages/Trip'))
const Photos = lazy(() => import('./pages/Photos'))
const Games = lazy(() => import('./pages/Games'))
const SurveyGame = lazy(() => import('./pages/SurveyGame'))
const FlagGame = lazy(() => import('./pages/FlagGame'))
const Goal = lazy(() => import('./pages/Goal'))
const GameGuide = lazy(() => import('./pages/GameGuide'))
const Goals = lazy(() => import('./pages/Goals'))
const Health = lazy(() => import('./pages/Health'))
const Withings = lazy(() => import('./pages/Withings'))
const Fitbit = lazy(() => import('./pages/Fitbit'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))

// Une fois l'app affichée et au repos, les onglets du menu sont chargés d'avance, un par un :
// le premier passage sur un onglet n'attend plus le téléchargement de son code.
const NEXT_PAGES = [
  () => import('./pages/Calendar'), () => import('./pages/Sport'), () => import('./pages/Health'),
  () => import('./pages/Goals'), () => import('./pages/Goal'), () => import('./pages/GameGuide'), () => import('./pages/Photos'),
  () => import('./pages/Collection'), () => import('./pages/Kitchen'), () => import('./pages/Print3D'), () => import('./pages/Languages'), () => import('./pages/Timeline'),
  () => import('./pages/Travel'), () => import('./pages/Games'), () => import('./pages/Settings'), () => import('./pages/Home'),
]
const whenIdle = () => new Promise(r => ('requestIdleCallback' in window ? requestIdleCallback(r, { timeout: 4000 }) : setTimeout(r, 300)))
async function preloadPages() {
  if (preloading || navigator.connection?.saveData) return
  preloading = true
  try {
    for (const load of NEXT_PAGES) {
      await whenIdle()
      if (!navigator.onLine) break
      await load()
    }
  } catch { /* réseau coupé : rien à faire, l'onglet se chargera à l'ouverture */ }
  preloading = false
}

function Session() {
  const { user, loading } = useAuth()
  const id = user?.id ?? null
  useEffect(() => {
    if (loading) return
    rememberFor(id)
    if (!id) return
    const t = setTimeout(preloadPages, 2500) // après les animations et les requêtes du premier écran
    return () => clearTimeout(t)
  }, [id, loading])
  // Onglets affichés : relus à l'ouverture et au retour dans l'app, pour suivre un choix fait sur un autre appareil
  useEffect(() => {
    if (!id) return
    refreshTabs()
    const onShow = () => { if (document.visibilityState === 'visible') refreshTabs() }
    document.addEventListener('visibilitychange', onShow)
    return () => document.removeEventListener('visibilitychange', onShow)
  }, [id])
  return null
}

export default function App() {
  return (
    <ThemeProvider>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Session />
      <RestTimerHost />
      <Sidebar />
      <PageErrorBoundary>
      <Suspense fallback={null}>
        <PageTransition>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/health" element={<ProtectedRoute><Health /></ProtectedRoute>} />
          <Route path="/withings" element={<Withings />} />
          <Route path="/fitbit" element={<Fitbit />} />
          <Route path="/checklist" element={<Checklist />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/collection" element={<ProtectedRoute><Collection /></ProtectedRoute>} />
          <Route path="/sport" element={<ProtectedRoute><Sport /></ProtectedRoute>} />
          <Route path="/calendar" element={<ProtectedRoute><Calendar /></ProtectedRoute>} />
          <Route path="/kitchen" element={<ProtectedRoute><Kitchen /></ProtectedRoute>} />
          <Route path="/impression-3d" element={<ProtectedRoute><Print3D /></ProtectedRoute>} />
          <Route path="/langues" element={<ProtectedRoute><Languages /></ProtectedRoute>} />
          <Route path="/timeline" element={<ProtectedRoute><Timeline /></ProtectedRoute>} />
          <Route path="/travel" element={<ProtectedRoute><Travel /></ProtectedRoute>} />
          <Route path="/travel/:id" element={<ProtectedRoute><Trip /></ProtectedRoute>} />
          <Route path="/photos" element={<ProtectedRoute><Photos /></ProtectedRoute>} />
          <Route path="/games" element={<ProtectedRoute><Games /></ProtectedRoute>} />
          <Route path="/games/sondage" element={<ProtectedRoute><SurveyGame /></ProtectedRoute>} />
          <Route path="/games/flags" element={<ProtectedRoute><FlagGame /></ProtectedRoute>} />
          <Route path="/goals" element={<ProtectedRoute><Goals /></ProtectedRoute>} />
          <Route path="/goals/:id" element={<ProtectedRoute><Goal /></ProtectedRoute>} />
          <Route path="/goals/:id/guide" element={<ProtectedRoute><GameGuide /></ProtectedRoute>} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
        </PageTransition>
      </Suspense>
      </PageErrorBoundary>
    </BrowserRouter>
    </ThemeProvider>
  )
}

// Filet de sécurité : si une page plante quand même, on propose de recharger au lieu d'un écran noir
class PageErrorBoundary extends Component {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <div className="min-h-screen bg-base flex flex-col items-center justify-center gap-4 px-8 text-center">
        <p className="text-[18px] font-semibold tracking-tight text-dark">La page n’a pas pu se charger</p>
        <p className="text-[13px] text-muted">Une nouvelle version de l’app est sans doute disponible.</p>
        <button onClick={() => { sessionStorage.removeItem(RELOAD_KEY); window.location.reload() }} className="h-12 px-6 rounded-full bg-primary text-on-primary text-[14px] font-semibold">
          Recharger
        </button>
      </div>
    )
  }
}
