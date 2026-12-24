import { useState } from 'react'
import { BackendStatus, type ConnectionState } from '../BackendStatus'
import { useAuth } from '../../auth/AuthContext'
import { ThemeToggle } from './ThemeToggle'

interface DashboardHeaderProps {
  pageTitle?: string
  pageSubtitle?: string
}

export function DashboardHeader({ pageTitle = 'AI Data Analyst', pageSubtitle = 'Workspace' }: DashboardHeaderProps) {
  const { user, logout } = useAuth()
  const [connection] = useState<ConnectionState>('connected')
  const [connectionError] = useState<string | null>(null)

  return (
    <header className="border-b border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800">
      <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
            {pageSubtitle}
          </p>
          <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">
            {pageTitle}
          </h1>
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="text-sm sm:text-right">
            <p className="font-semibold text-slate-800 dark:text-slate-200">{user?.name}</p>
            <p className="text-xs text-slate-500 dark:text-slate-400">{user?.email}</p>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button
              className="inline-flex min-h-9 items-center justify-center rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 dark:border-slate-600 dark:bg-slate-700 dark:text-slate-200 dark:hover:bg-slate-600"
              onClick={logout}
              type="button"
            >
              Log out
            </button>
          </div>
          <BackendStatus state={connection} error={connectionError} />
        </div>
      </div>
    </header>
  )
}
