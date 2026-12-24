import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { Card } from '../components/ui/Card'
import { EmptyState } from '../components/ui/EmptyState'
import { LoadingSpinner } from '../components/ui/LoadingSpinner'
import { DashboardLayout } from '../components/layout/DashboardLayout'
import {
  listConversations,
  ConversationError,
  type ConversationSummary,
} from '../services/api'

export function DashboardHome() {
  const { authenticatedRequest } = useAuth()
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let active = true

    async function loadRecentData() {
      setIsLoading(true)
      setError(null)

      try {
        const result = await listConversations(authenticatedRequest(), {
          page: 1,
          pageSize: 5,
        })
        if (active) {
          setConversations(result.items)
        }
      } catch (err) {
        if (active) {
          if (err instanceof ConversationError) {
            setError(err.message)
          } else {
            setError('Could not load recent activity.')
          }
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    void loadRecentData()

    return () => {
      active = false
    }
  }, [authenticatedRequest])

  function formatDate(dateString: string): string {
    const date = new Date(dateString)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)
    const diffHours = Math.floor(diffMs / 3600000)
    const diffDays = Math.floor(diffMs / 86400000)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`
    if (diffHours < 24) return `${diffHours}h ago`
    if (diffDays < 7) return `${diffDays}d ago`

    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  }

  return (
    <DashboardLayout pageTitle="Dashboard" pageSubtitle="Welcome back">
      {/* Welcome Section */}
      <section className="flex flex-col gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium text-indigo-700">Your analytics workspace</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Welcome to your dashboard
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base">
            Bring your data into one place and get ready to explore clear,
            useful insights with AI-powered analysis.
          </p>
        </div>
        <Link
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          to="/upload"
        >
          <svg
            aria-hidden="true"
            className="size-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
          >
            <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4" />
          </svg>
          Upload dataset
        </Link>
      </section>

      {/* Quick Actions */}
      <section>
        <h3 className="mb-4 text-base font-semibold text-slate-900">Quick actions</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Card className="group transition-shadow hover:shadow-md" variant="interactive">
            <Link className="block p-6" to="/upload">
              <div className="mb-3 inline-flex size-10 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100">
                <svg
                  aria-hidden="true"
                  className="size-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4" />
                </svg>
              </div>
              <h4 className="text-sm font-semibold text-slate-900">Upload Dataset</h4>
              <p className="mt-1 text-sm text-slate-600">
                Add a CSV or Excel file to analyze
              </p>
            </Link>
          </Card>

          <Card className="group transition-shadow hover:shadow-md" variant="interactive">
            <Link className="block p-6" to="/chat">
              <div className="mb-3 inline-flex size-10 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 group-hover:bg-emerald-100">
                <svg
                  aria-hidden="true"
                  className="size-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <path d="M12 20a8 8 0 1 0 0-16 8 8 0 0 0 0 16Z" />
                  <path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3m.1 4h.01" />
                </svg>
              </div>
              <h4 className="text-sm font-semibold text-slate-900">AI Chat</h4>
              <p className="mt-1 text-sm text-slate-600">
                Ask questions about your data
              </p>
            </Link>
          </Card>

          <Card className="group transition-shadow hover:shadow-md" variant="interactive">
            <Link className="block p-6" to="/datasets">
              <div className="mb-3 inline-flex size-10 items-center justify-center rounded-lg bg-sky-50 text-sky-600 group-hover:bg-sky-100">
                <svg
                  aria-hidden="true"
                  className="size-5"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                >
                  <ellipse cx="12" cy="5" rx="8" ry="3" />
                  <path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" />
                </svg>
              </div>
              <h4 className="text-sm font-semibold text-slate-900">My Datasets</h4>
              <p className="mt-1 text-sm text-slate-600">
                View and manage your datasets
              </p>
            </Link>
          </Card>
        </div>
      </section>

      {/* Recent Conversations */}
      <section>
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Recent conversations</h3>
            <p className="mt-1 text-sm text-slate-500">
              Your latest AI chat sessions
            </p>
          </div>
          {conversations.length > 0 && (
            <Link
              className="text-sm font-medium text-indigo-600 hover:text-indigo-700"
              to="/conversations"
            >
              View all â†’
            </Link>
          )}
        </div>

        {isLoading ? (
          <Card>
            <div className="flex items-center justify-center p-12">
              <LoadingSpinner label="Loading conversations" />
            </div>
          </Card>
        ) : error ? (
          <Card>
            <EmptyState
              title="Could not load conversations"
              description={error}
              action={
                <button
                  className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                  onClick={() => window.location.reload()}
                  type="button"
                >
                  Try again
                </button>
              }
            />
          </Card>
        ) : conversations.length === 0 ? (
          <Card>
            <EmptyState
              icon={
                <svg
                  className="size-12 text-slate-400"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                  <path d="M9 10h6M9 14h3" />
                </svg>
              }
              title="No conversations yet"
              description="Start a conversation by uploading a dataset and asking questions in AI Chat"
              action={
                <button
                  className="inline-flex min-h-10 items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                  onClick={() => {
                    window.location.href = '/upload'
                  }}
                  type="button"
                >
                  Upload dataset
                </button>
              }
            />
          </Card>
        ) : (
          <Card>
            <div className="divide-y divide-slate-100">
              {conversations.map((conv) => (
                <Link
                  className="block p-4 transition-colors hover:bg-slate-50"
                  key={conv.id}
                  to={`/conversations?id=${conv.id}`}
                >
                  <div className="flex items-start justify-between gap-4">
                    <div className="min-w-0 flex-1">
                      <h4 className="truncate text-sm font-medium text-slate-900">
                        {conv.title}
                      </h4>
                      <p className="mt-1 text-xs text-slate-500">
                        {conv.message_count} {conv.message_count === 1 ? 'message' : 'messages'}
                      </p>
                    </div>
                    <time className="shrink-0 text-xs text-slate-500" dateTime={conv.updated_at}>
                      {formatDate(conv.updated_at)}
                    </time>
                  </div>
                </Link>
              ))}
            </div>
          </Card>
        )}
      </section>

      {/* Recent Datasets Placeholder */}
      <section>
        <div className="mb-4 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Recent datasets</h3>
            <p className="mt-1 text-sm text-slate-500">
              Your latest uploaded files
            </p>
          </div>
        </div>
        <Card>
          <EmptyState
            icon={
              <svg
                className="size-12 text-slate-400"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.5"
              >
                <ellipse cx="12" cy="5" rx="8" ry="3" />
                <path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" />
              </svg>
            }
            title="Dataset tracking coming soon"
            description="Multi-dataset management will be available in a future update"
          />
        </Card>
      </section>
    </DashboardLayout>
  )
}
