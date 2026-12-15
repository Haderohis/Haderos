import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, useLocation } from 'react-router-dom'
import { ThemeProvider } from './contexts/ThemeContext'
import { ProtectedRoute } from './components/ProtectedRoute'
import ScrollToTop from './components/ScrollToTop'
import RestTimerHost from './components/RestTimer'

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
const Goal = lazy(() => import('./pages/Goal'))
const Goals = lazy(() => import('./pages/Goals'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))

export default function App() {
  return (
    <ThemeProvider>
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <ScrollToTop />
      <RestTimerHost />
      <Suspense fallback={null}>
        <PageFade>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="/checklist" element={<Checklist />} />
          <Route path="/expenses" element={<Expenses />} />
          <Route path="/settings" element={<Settings />} />
          <Route path="/collection" element={<ProtectedRoute><Collection /></ProtectedRoute>} />
          <Route path="/sport" element={<ProtectedRoute><Sport /></ProtectedRoute>} />
          <Route path="/calendar" element={<ProtectedRoute><Calendar /></ProtectedRoute>} />
          <Route path="/kitchen" element={<ProtectedRoute><Kitchen /></ProtectedRoute>} />
          <Route path="/goals" element={<ProtectedRoute><Goals /></ProtectedRoute>} />
          <Route path="/goals/:id" element={<ProtectedRoute><Goal /></ProtectedRoute>} />
          <Route
            path="/dashboard"
            element={
              <ProtectedRoute>
                <Dashboard />
              </ProtectedRoute>
            }
          />
        </Routes>
        </PageFade>
      </Suspense>
    </BrowserRouter>
    </ThemeProvider>
  )
}

// Fondu à chaque changement de page (la clé relance l'animation CSS)
function PageFade({ children }) {
  const { pathname } = useLocation()
  return <div key={pathname} className="page-in">{children}</div>
}
