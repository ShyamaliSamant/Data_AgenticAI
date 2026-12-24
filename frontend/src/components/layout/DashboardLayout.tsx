import type { ReactNode } from 'react'
import { DashboardHeader } from './DashboardHeader'
import { DashboardSidebar } from './DashboardSidebar'

interface DashboardLayoutProps {
  children: ReactNode
  pageTitle?: string
  pageSubtitle?: string
}

export function DashboardLayout({ children, pageTitle, pageSubtitle }: DashboardLayoutProps) {
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-900 dark:text-slate-100 lg:flex">
      <DashboardSidebar />

      <div className="min-w-0 flex-1">
        <DashboardHeader pageTitle={pageTitle} pageSubtitle={pageSubtitle} />

        <main className="mx-auto max-w-7xl space-y-8 px-5 py-8 sm:px-8 sm:py-10">
          {children}
        </main>
      </div>
    </div>
  )
}
