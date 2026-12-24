import { Navigate, Route, Routes } from 'react-router-dom'
import App from '../App'
import { DashboardHome } from '../pages/DashboardHome'
import { DatasetsPage } from '../pages/datasets/DatasetsPage'
import { LandingPage } from '../pages/public/LandingPage'
import { useAuth } from '../auth/AuthContext'

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isInitializing } = useAuth()

  if (isInitializing) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-4">
        <p className="text-sm font-medium text-slate-600" role="status">
          Checking sign-inâ€¦
        </p>
      </main>
    )
  }

  if (!isAuthenticated) {
    return <Navigate replace to="/" />
  }

  return <>{children}</>
}

function RootPage() {
  const { isAuthenticated, isInitializing } = useAuth()

  if (isInitializing) {
    return (
      <main className="grid min-h-screen place-items-center bg-slate-50 px-4">
        <p className="text-sm font-medium text-slate-600" role="status">
          Loadingâ€¦
        </p>
      </main>
    )
  }

  return isAuthenticated ? <Navigate replace to="/dashboard" /> : <LandingPage />
}

export function DashboardRoutes() {
  return (
    <Routes>
      <Route element={<RootPage />} path="/" />
      <Route element={<RequireAuth><DashboardHome /></RequireAuth>} path="/dashboard" />
      <Route element={<RequireAuth><App /></RequireAuth>} path="/workspace" />
      <Route element={<RequireAuth><DatasetsPage /></RequireAuth>} path="/datasets" />
      <Route element={<RequireAuth><App /></RequireAuth>} path="/upload" />
      <Route element={<RequireAuth><App /></RequireAuth>} path="/chat" />
      <Route element={<RequireAuth><App /></RequireAuth>} path="/conversations" />
      <Route element={<Navigate replace to="/" />} path="*" />
    </Routes>
  )
}
