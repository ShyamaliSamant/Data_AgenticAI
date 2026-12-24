import type { PropsWithChildren } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { DashboardRoutes } from '../routes/DashboardRoutes'
import { useAuth } from './AuthContext'
import { LoginPage, RegisterPage } from './AuthPages'

function AuthenticationLoading() {
  return (
    <main className="grid min-h-screen place-items-center bg-slate-50 px-4">
      <p className="text-sm font-medium text-slate-600" role="status">
        Checking sign-inâ€¦
      </p>
    </main>
  )
}

function PublicOnlyRoute({ children }: PropsWithChildren) {
  const { isAuthenticated, isInitializing } = useAuth()

  if (isInitializing) {
    return <AuthenticationLoading />
  }
  if (isAuthenticated) {
    return <Navigate replace to="/dashboard" />
  }
  return children
}

export function AuthRoutes() {
  return (
    <Routes>
      <Route
        element={
          <PublicOnlyRoute>
            <LoginPage />
          </PublicOnlyRoute>
        }
        path="/login"
      />
      <Route
        element={
          <PublicOnlyRoute>
            <RegisterPage />
          </PublicOnlyRoute>
        }
        path="/register"
      />
      <Route
        element={<DashboardRoutes />}
        path="*"
      />
    </Routes>
  )
}
