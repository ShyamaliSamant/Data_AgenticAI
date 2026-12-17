import { useEffect, useState } from 'react'
import { checkBackendHealth } from './services/api'

type ConnectionState = 'loading' | 'connected' | 'disconnected'

function App() {
  const [connection, setConnection] = useState<ConnectionState>('loading')
  const [connectionError, setConnectionError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    checkBackendHealth()
      .then(() => {
        if (active) {
          setConnection('connected')
          setConnectionError(null)
        }
      })
      .catch((error: unknown) => {
        if (active) {
          setConnection('disconnected')
          setConnectionError(
            error instanceof Error ? error.message : 'Unable to reach the backend.',
          )
        }
      })

    return () => {
      active = false
    }
  }, [])

  const statusStyles: Record<ConnectionState, string> = {
    loading: 'bg-amber-400',
    connected: 'bg-emerald-400',
    disconnected: 'bg-rose-400',
  }
  const statusLabel: Record<ConnectionState, string> = {
    loading: 'Checking backend…',
    connected: 'Backend Connected',
    disconnected: 'Backend Disconnected',
  }

  return (
    <main className="relative min-h-screen overflow-hidden bg-slate-950 text-slate-100">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(14,165,233,0.16),transparent_55%)]"
      />
      <div className="relative mx-auto flex min-h-screen w-full max-w-7xl flex-col px-6 py-7 sm:px-10 lg:px-14">
        <header className="flex items-center justify-between">
          <a className="flex items-center gap-3" href="/" aria-label="AI Data Analyst Agent home">
            <span className="grid size-10 place-items-center rounded-xl border border-cyan-300/20 bg-cyan-300/10 text-cyan-200">
              <svg
                aria-hidden="true"
                className="size-5"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <path d="M4 19V5m0 14h16M8 15v-3m4 3V8m4 7v-5m4 5V6" />
              </svg>
            </span>
            <span className="text-sm font-semibold tracking-wide text-slate-200">
              AI Data Analyst Agent
            </span>
          </a>
          <div
            aria-live="polite"
            className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs font-medium text-slate-300"
            role="status"
          >
            <span
              aria-hidden="true"
              className={`size-2 rounded-full ${statusStyles[connection]}`}
            />
            <span>{statusLabel[connection]}</span>
          </div>
        </header>

        <section className="flex flex-1 flex-col items-center justify-center py-24 text-center">
          <div className="mb-7 inline-flex items-center gap-2 rounded-full border border-cyan-200/15 bg-cyan-200/[0.06] px-3.5 py-1.5 text-xs font-medium tracking-wide text-cyan-100">
            <span className="size-1.5 rounded-full bg-cyan-300" />
            YOUR DATA, MORE CLEAR
          </div>
          <h1 className="max-w-4xl text-balance text-5xl font-semibold tracking-tight text-white sm:text-6xl lg:text-7xl">
            Make better decisions
            <span className="mt-2 block bg-gradient-to-r from-cyan-200 via-sky-300 to-indigo-300 bg-clip-text text-transparent">
              with your data.
            </span>
          </h1>
          <p className="mt-7 max-w-xl text-pretty text-base leading-7 text-slate-400 sm:text-lg">
            Chat with your dataset and discover insights.
          </p>

          <div className="mt-14 w-full max-w-2xl rounded-2xl border border-white/10 bg-slate-900/70 p-5 text-left shadow-2xl shadow-cyan-950/20 backdrop-blur sm:p-6">
            <div className="flex items-center gap-3">
              <span className="grid size-9 place-items-center rounded-lg bg-indigo-400/10 text-indigo-200">
                <svg
                  aria-hidden="true"
                  className="size-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.64 5.64l2.12 2.12m8.48 8.48 2.12 2.12m0-12.72-2.12 2.12m-8.48 8.48-2.12 2.12M15 9l-6 6m0-6 6 6" />
                </svg>
              </span>
              <div>
                <p className="text-sm font-medium text-slate-200">Your analysis workspace</p>
                <p className="mt-0.5 text-xs text-slate-500">
                  The foundations are ready for your data.
                </p>
              </div>
            </div>
            <div className="mt-5 flex items-center gap-3 rounded-xl border border-white/[0.07] bg-slate-950/70 px-4 py-3.5 text-sm text-slate-500">
              <svg
                aria-hidden="true"
                className="size-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <path d="M12 5v14m-7-7h14" />
              </svg>
              Connect a dataset to get started
            </div>
          </div>
          {connectionError && connection === 'disconnected' && (
            <p className="mt-4 max-w-xl text-sm text-rose-300" role="alert">
              {connectionError}
            </p>
          )}
        </section>

        <footer className="flex flex-col items-center justify-between gap-2 border-t border-white/[0.07] pt-5 text-xs text-slate-600 sm:flex-row">
          <span>AI Data Analyst Agent</span>
          <span>Private by design. Insight at your pace.</span>
        </footer>
      </div>
    </main>
  )
}

export default App
