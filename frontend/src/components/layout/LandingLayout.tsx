import type { ReactNode } from 'react'
import { LandingHeader } from './LandingHeader'

interface LandingLayoutProps {
  children: ReactNode
}

export function LandingLayout({ children }: LandingLayoutProps) {
  return (
    <div className="min-h-screen bg-white dark:bg-slate-900">
      <LandingHeader />
      <main>{children}</main>
    </div>
  )
}
