import { useEffect, useState } from 'react'
import {
  ConversationError,
  deleteConversation,
  listConversations,
  renameConversation,
  type AuthenticatedRequest,
  type ConversationSummary,
} from '../services/api'

interface ConversationHistoryProps {
  auth: AuthenticatedRequest
  datasetId: string | null
  selectedConversationId: string | null
  onSelectConversation: (conversationId: string | null) => void
  onConversationDeleted?: () => void
  refreshTrigger?: number
}

function formatTimestamp(timestamp: string): string {
  try {
    const date = new Date(timestamp)
    const now = new Date()
    const diffMs = now.getTime() - date.getTime()
    const diffMins = Math.floor(diffMs / 60000)

    if (diffMins < 1) return 'Just now'
    if (diffMins < 60) return `${diffMins}m ago`

    const diffHours = Math.floor(diffMins / 60)
    if (diffHours < 24) return `${diffHours}h ago`

    const diffDays = Math.floor(diffHours / 24)
    if (diffDays < 7) return `${diffDays}d ago`

    return date.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: date.getFullYear() !== now.getFullYear() ? 'numeric' : undefined,
    })
  } catch {
    return 'Unknown'
  }
}

export function ConversationHistory({
  auth,
  datasetId,
  selectedConversationId,
  onSelectConversation,
  onConversationDeleted,
  refreshTrigger,
}: ConversationHistoryProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [renamingId, setRenamingId] = useState<string | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [deletingId, setDeletingId] = useState<string | null>(null)

  useEffect(() => {
    if (!datasetId) {
      setConversations([])
      setError(null)
      return
    }

    let active = true
    setIsLoading(true)
    setError(null)

    listConversations(auth, { datasetId, pageSize: 50 })
      .then((result) => {
        if (active) {
          setConversations(result.items)
          setIsLoading(false)
        }
      })
      .catch((err: unknown) => {
        if (active) {
          if (err instanceof ConversationError) {
            setError(err.message)
          } else {
            setError('Could not load conversation history.')
          }
          setIsLoading(false)
        }
      })

    return () => {
      active = false
    }
  }, [auth, datasetId, refreshTrigger])

  async function handleRename(conversationId: string) {
    if (!renameValue.trim() || renameValue.trim().length > 120) {
      return
    }

    setRenamingId(conversationId)
    try {
      const updated = await renameConversation(conversationId, renameValue.trim(), auth)
      setConversations((current) =>
        current.map((conv) => (conv.id === conversationId ? updated : conv)),
      )
      setRenamingId(null)
      setRenameValue('')
    } catch (err: unknown) {
      setRenamingId(null)
      if (err instanceof ConversationError) {
        alert(err.message)
      } else {
        alert('Could not rename the conversation.')
      }
    }
  }

  async function handleDelete(conversationId: string, title: string) {
    if (!window.confirm(`Delete "${title}"? This cannot be undone.`)) {
      return
    }

    setDeletingId(conversationId)
    try {
      await deleteConversation(conversationId, auth)
      setConversations((current) => current.filter((conv) => conv.id !== conversationId))
      if (selectedConversationId === conversationId) {
        onSelectConversation(null)
        onConversationDeleted?.()
      }
    } catch (err: unknown) {
      if (err instanceof ConversationError) {
        alert(err.message)
      } else {
        alert('Could not delete the conversation.')
      }
    } finally {
      setDeletingId(null)
    }
  }

  function startRename(conversation: ConversationSummary) {
    setRenamingId(conversation.id)
    setRenameValue(conversation.title)
  }

  function cancelRename() {
    setRenamingId(null)
    setRenameValue('')
  }

  if (!datasetId) {
    return (
      <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Conversation history
          </h3>
        </div>
        <p className="mt-3 text-sm text-slate-500">
          Upload a dataset to view conversation history.
        </p>
      </aside>
    )
  }

  if (isLoading) {
    return (
      <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Conversation history
          </h3>
        </div>
        <div className="mt-3 flex items-center gap-2 text-sm text-slate-600">
          <svg
            aria-hidden="true"
            className="size-4 animate-spin text-indigo-600"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z"
            />
          </svg>
          Loading conversationsâ€¦
        </div>
      </aside>
    )
  }

  if (error) {
    return (
      <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-semibold text-slate-900">
            Conversation history
          </h3>
        </div>
        <p className="mt-3 text-sm text-rose-600" role="alert">
          {error}
        </p>
      </aside>
    )
  }

  return (
    <aside className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-900">
          Conversation history
        </h3>
        <button
          className="text-xs font-medium text-indigo-700 hover:text-indigo-800"
          onClick={() => onSelectConversation(null)}
          type="button"
        >
          + New
        </button>
      </div>

      {conversations.length === 0 ? (
        <p className="mt-3 text-sm text-slate-500">
          No conversations yet. Start by asking a question about your dataset.
        </p>
      ) : (
        <ul className="mt-3 space-y-2">
          {conversations.map((conversation) => (
            <li key={conversation.id}>
              {renamingId === conversation.id ? (
                <div className="rounded-lg border border-slate-200 p-2">
                  <input
                    autoFocus
                    className="w-full rounded border border-slate-300 px-2 py-1 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                    maxLength={120}
                    onChange={(e) => setRenameValue(e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        void handleRename(conversation.id)
                      } else if (e.key === 'Escape') {
                        cancelRename()
                      }
                    }}
                    value={renameValue}
                  />
                  <div className="mt-2 flex gap-2">
                    <button
                      className="flex-1 rounded bg-indigo-600 px-2 py-1 text-xs font-medium text-white hover:bg-indigo-700"
                      onClick={() => void handleRename(conversation.id)}
                      type="button"
                    >
                      Save
                    </button>
                    <button
                      className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                      onClick={cancelRename}
                      type="button"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  className={`group w-full rounded-lg border p-3 text-left transition-colors ${
                    selectedConversationId === conversation.id
                      ? 'border-indigo-300 bg-indigo-50'
                      : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                  }`}
                  onClick={() => onSelectConversation(conversation.id)}
                  type="button"
                >
                  <div className="flex items-start justify-between gap-2">
                    <p
                      className={`min-w-0 flex-1 truncate text-sm font-medium ${
                        selectedConversationId === conversation.id
                          ? 'text-indigo-900'
                          : 'text-slate-900'
                      }`}
                    >
                      {conversation.title}
                    </p>
                    <div className="flex shrink-0 gap-1">
                      <button
                        className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                        onClick={(e) => {
                          e.stopPropagation()
                          startRename(conversation)
                        }}
                        title="Rename conversation"
                        type="button"
                      >
                        <svg
                          aria-hidden="true"
                          className="size-3.5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        >
                          <path d="M12 20h9M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4L16.5 3.5z" />
                        </svg>
                      </button>
                      <button
                        className="rounded p-1 text-slate-400 hover:bg-rose-100 hover:text-rose-600"
                        disabled={deletingId === conversation.id}
                        onClick={(e) => {
                          e.stopPropagation()
                          void handleDelete(conversation.id, conversation.title)
                        }}
                        title="Delete conversation"
                        type="button"
                      >
                        <svg
                          aria-hidden="true"
                          className="size-3.5"
                          viewBox="0 0 24 24"
                          fill="none"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="2"
                        >
                          <path d="M3 6h18M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M10 11v6M14 11v6" />
                        </svg>
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                    <span>{formatTimestamp(conversation.updated_at)}</span>
                    <span>Â·</span>
                    <span>{conversation.message_count} messages</span>
                  </div>
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </aside>
  )
}
