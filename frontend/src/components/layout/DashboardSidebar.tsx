import { Link, useLocation } from 'react-router-dom'

interface NavigationItem {
  label: string
  icon: 'dashboard' | 'datasets' | 'upload' | 'chat' | 'conversations'
  path: string
}

const navigationItems: NavigationItem[] = [
  { label: 'Dashboard', icon: 'dashboard', path: '/dashboard' },
  { label: 'My Datasets', icon: 'datasets', path: '/datasets' },
  { label: 'Upload Dataset', icon: 'upload', path: '/upload' },
  { label: 'AI Chat', icon: 'chat', path: '/chat' },
  { label: 'Conversations', icon: 'conversations', path: '/conversations' },
]

function NavigationIcon({ name }: { name: NavigationItem['icon'] }) {
  const paths: Record<NavigationItem['icon'], React.ReactNode> = {
    dashboard: (
      <>
        <rect x="3.5" y="3.5" width="7" height="7" rx="1.5" />
        <rect x="13.5" y="3.5" width="7" height="4" rx="1.5" />
        <rect x="13.5" y="10.5" width="7" height="10" rx="1.5" />
        <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      </>
    ),
    datasets: (
      <>
        <ellipse cx="12" cy="5" rx="8" ry="3" />
        <path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" />
      </>
    ),
    upload: (
      <>
        <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4" />
      </>
    ),
    chat: (
      <>
        <path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z" />
        <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m.1 4h.01" />
      </>
    ),
    conversations: (
      <>
        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
        <path d="M9 10h6M9 14h3" />
      </>
    ),
  }

  return (
    <svg
      aria-hidden="true"
      className="size-[18px] shrink-0"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
    >
      {paths[name]}
    </svg>
  )
}

export function DashboardSidebar() {
  const location = useLocation()

  return (
    <aside className="border-b border-slate-200 bg-slate-900 dark:bg-slate-800 lg:min-h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r lg:border-slate-800 dark:lg:border-slate-700">
      <div className="flex h-full flex-col lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center gap-3 px-5 py-5 sm:px-7 lg:px-6">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-900/50">
            <svg
              aria-hidden="true"
              className="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.8"
            >
              <path d="M4 19V5m0 14h16M8 15v-3m4 3V8m4 7v-5m4 5V6" />
            </svg>
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white">
              Data Analyst AI
            </p>
            <p className="mt-0.5 text-xs text-slate-400">Agent workspace</p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="px-3 pb-3 lg:px-4 lg:pt-5">
          <p className="hidden px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 lg:block">
            Workspace
          </p>
          <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {navigationItems.map((item) => {
              const isActive = location.pathname === item.path
              return (
                <li className="shrink-0" key={item.label}>
                  <Link
                    aria-current={isActive ? 'page' : undefined}
                    className={`inline-flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                      isActive
                        ? 'bg-indigo-600 text-white'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-slate-100 dark:hover:bg-slate-700'
                    }`}
                    to={item.path}
                  >
                    <NavigationIcon name={item.icon} />
                    <span>{item.label}</span>
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="mt-auto hidden border-t border-slate-800 dark:border-slate-700 px-6 py-5 lg:block">
          <p className="text-xs font-medium text-slate-300">Just getting started?</p>
          <p className="mt-1 text-xs leading-5 text-slate-500 dark:text-slate-400">
            Add a dataset to begin exploring your data.
          </p>
        </div>
      </div>
    </aside>
  )
}
