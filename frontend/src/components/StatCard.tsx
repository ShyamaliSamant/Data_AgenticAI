interface StatCardProps {
  label: string
  value: string
  description: string
  icon: 'rows' | 'columns' | 'duplicates' | 'missing'
}

interface StatIconProps {
  name: StatCardProps['icon']
}

const iconStyles: Record<StatCardProps['icon'], string> = {
  rows: 'bg-sky-50 text-sky-700',
  columns: 'bg-indigo-50 text-indigo-700',
  duplicates: 'bg-amber-50 text-amber-700',
  missing: 'bg-emerald-50 text-emerald-700',
}

function StatIcon({ name }: StatIconProps) {
  const icons: Record<StatCardProps['icon'], React.ReactNode> = {
    rows: (
      <>
        <path d="M4 5h16M4 12h16M4 19h16" />
        <circle cx="7" cy="5" r=".6" fill="currentColor" />
        <circle cx="7" cy="12" r=".6" fill="currentColor" />
        <circle cx="7" cy="19" r=".6" fill="currentColor" />
      </>
    ),
    columns: (
      <>
        <rect x="3" y="4" width="18" height="16" rx="2" />
        <path d="M3 9h18M9 9v11m6-11v11" />
      </>
    ),
    duplicates: (
      <>
        <rect x="8" y="8" width="12" height="12" rx="2" />
        <path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" />
      </>
    ),
    missing: (
      <>
        <path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z" />
        <path d="M12 8v5m0 3h.01" />
      </>
    ),
  }

  return (
    <svg
      aria-hidden="true"
      className="size-5"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.7"
    >
      {icons[name]}
    </svg>
  )
}

export function StatCard({ label, value, description, icon }: StatCardProps) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <h3 className="text-sm font-medium text-slate-600">{label}</h3>
        <span className={`grid size-9 place-items-center rounded-lg ${iconStyles[icon]}`}>
          <StatIcon name={icon} />
        </span>
      </div>
      <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-500">{description}</p>
    </article>
  )
}
