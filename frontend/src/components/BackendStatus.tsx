export type ConnectionState = 'loading' | 'connected' | 'disconnected'

interface BackendStatusProps {
  state: ConnectionState
  error: string | null
}

const stateLabels: Record<ConnectionState, string> = {
  loading: 'Checking backend',
  connected: 'Backend connected',
  disconnected: 'Backend disconnected',
}

const stateStyles: Record<ConnectionState, string> = {
  loading: 'bg-amber-500',
  connected: 'bg-emerald-500',
  disconnected: 'bg-rose-500',
}

export function BackendStatus({ state, error }: BackendStatusProps) {
  return (
    <div className="flex flex-col items-start gap-1 sm:items-end">
      <div
        aria-live="polite"
        className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
        role="status"
      >
        <span
          aria-hidden="true"
          className={`size-2 rounded-full ${stateStyles[state]}`}
        />
        {stateLabels[state]}
      </div>
      {state === 'disconnected' && error && (
        <p className="max-w-xs text-xs text-rose-700" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}
