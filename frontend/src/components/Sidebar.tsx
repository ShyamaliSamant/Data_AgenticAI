interface NavigationItem {
  label: string
  icon: 'dashboard' | 'datasets' | 'explorer' | 'insights' | 'settings'
  active?: boolean
}

const navigationItems: NavigationItem[] = [
  { label: 'Dashboard', icon: 'dashboard', active: true },
  { label: 'My Datasets', icon: 'datasets' },
  { label: 'Data Explorer', icon: 'explorer' },
  { label: 'Insights', icon: 'insights' },
  { label: 'Settings', icon: 'settings' },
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
    explorer: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 9h18M9 9v11m6-11v11" />
      </>
    ),
    insights: (
      <>
        <path d="m12 3 1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8L12 3Z" />
        <path d="m19 15 .9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9L19 15ZM5 15l.7 1.3L7 17l-1.3.7L5 19l-.7-1.3L3 17l1.3-.7L5 15Z" />
      </>
    ),
    settings: (
      <>
        <circle cx="12" cy="12" r="3" />
        <path d="m19.4 15 .1.1 1.4 1.1-1.4 2.4-1.7-.7a8 8 0 0 1-1.5.9l-.3 1.8h-2.8l-.3-1.8a8 8 0 0 1-1.5-.9l-1.7.7-1.4-2.4 1.4-1.1a7 7 0 0 1 0-1.8l-1.4-1.1 1.4-2.4 1.7.7a8 8 0 0 1 1.5-.9l.3-1.8h2.8l.3 1.8a8 8 0 0 1 1.5.9l1.7-.7 1.4 2.4-1.4 1.1a7 7 0 0 1 0 1.8Z" />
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

export function Sidebar() {
  return (
    <aside className="border-b border-slate-200 bg-white lg:min-h-screen lg:w-64 lg:shrink-0 lg:border-b-0 lg:border-r">
      <div className="flex h-full flex-col lg:sticky lg:top-0 lg:h-screen">
        <div className="flex items-center gap-3 px-5 py-5 sm:px-7 lg:px-6">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-indigo-600 text-white shadow-sm shadow-indigo-200">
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
            <p className="truncate text-sm font-semibold text-slate-900">
              AI Data Analyst
            </p>
            <p className="mt-0.5 text-xs text-slate-500">Agent workspace</p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="px-3 pb-3 lg:px-4 lg:pt-5">
          <p className="hidden px-3 pb-2 text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-500 lg:block">
            Workspace
          </p>
          <ul className="flex gap-1 overflow-x-auto lg:flex-col lg:overflow-visible">
            {navigationItems.map((item) => (
              <li className="shrink-0" key={item.label}>
                <button
                  aria-current={item.active ? 'page' : undefined}
                  className={`inline-flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                    item.active
                      ? 'bg-indigo-50 text-indigo-700'
                      : 'cursor-not-allowed text-slate-500'
                  }`}
                  disabled={!item.active}
                  title={item.active ? undefined : 'Available in a later phase.'}
                  type="button"
                >
                  <NavigationIcon name={item.icon} />
                  <span>{item.label}</span>
                  {!item.active && (
                    <span className="ml-auto hidden rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500 lg:inline">
                      Soon
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </nav>

        <div className="mt-auto hidden border-t border-slate-100 px-6 py-5 lg:block">
          <p className="text-xs font-medium text-slate-700">Just getting started?</p>
          <p className="mt-1 text-xs leading-5 text-slate-500">
            Add a dataset to begin exploring your data.
          </p>
        </div>
      </div>
    </aside>
  )
}
