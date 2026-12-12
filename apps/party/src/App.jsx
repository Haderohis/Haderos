import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ProtectedRoute } from '@haderos/auth'

const Soirees = lazy(() => import('./pages/Soirees'))
const CreateEvent = lazy(() => import('./pages/CreateEvent'))
const Invite = lazy(() => import('./pages/Invite'))
const EventLayout = lazy(() => import('./pages/event/EventLayout'))
const Infos = lazy(() => import('./pages/event/Infos'))
const Apports = lazy(() => import('./pages/event/Apports'))
const Couchage = lazy(() => import('./pages/event/Couchage'))
const Jeux = lazy(() => import('./pages/event/Jeux'))
const QuiPourrait = lazy(() => import('./pages/event/QuiPourrait'))
const ActionVerite = lazy(() => import('./pages/event/ActionVerite'))
const Login = lazy(() => import('./pages/Login'))
const ResetPassword = lazy(() => import('./pages/ResetPassword'))

const P = ({ children }) => <ProtectedRoute>{children}</ProtectedRoute>

export default function App() {
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Suspense fallback={null}>
        <Routes>
          <Route path="/" element={<P><Soirees /></P>} />
          <Route path="/new" element={<P><CreateEvent /></P>} />
          <Route path="/i/:code" element={<Invite />} />
          <Route path="/e/:id/edit" element={<P><CreateEvent /></P>} />
          <Route path="/e/:id" element={<P><EventLayout /></P>}>
            <Route index element={<Infos />} />
            <Route path="apports" element={<Apports />} />
            <Route path="couchage" element={<Couchage />} />
            <Route path="jeux" element={<Jeux />} />
            <Route path="jeux/qui-pourrait" element={<QuiPourrait />} />
            <Route path="jeux/action-verite" element={<ActionVerite />} />
          </Route>
          <Route path="/login" element={<Login />} />
          <Route path="/reset-password" element={<ResetPassword />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  )
}
