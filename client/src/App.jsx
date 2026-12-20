import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './AuthContext'
import Header from './components/Header'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'

// Loaded on demand: this page pulls in Recharts, the largest dependency.
const MonitorDetail = lazy(() => import('./pages/MonitorDetail'))

export default function App() {
  const { user, loading } = useAuth()
  if (loading) return <p className="container muted">Loading…</p>

  return (
    <>
      <Header />
      {user ? (
        <Suspense fallback={<p className="container muted">Loading…</p>}>
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/monitors/:id" element={<MonitorDetail />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      ) : (
        <Login />
      )}
    </>
  )
}
