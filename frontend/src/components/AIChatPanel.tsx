import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import {
  AIChatError,
  chatWithDataset,
  isValidDatasetId,
  UnauthorizedApiError,
  type AIChatResponse,
  type AuthenticatedRequest,
  type ConversationMessage,
  type DatasetUploadResponse,
} from '../services/api'

interface AIChatPanelProps {
  dataset: DatasetUploadResponse | null
  auth: AuthenticatedRequest
  sessionKey: string
  conversationId?: string | null
  conversationMessages?: ConversationMessage[]
  conversationError?: string | null
  isLoadingConversation?: boolean
  onConversationCreated?: (conversationId: string) => void
  onMessageSent?: () => void
}

interface ChatTurnError {
  message: string
  retryable: boolean
}

interface ChatTurn {
  id: number
  question: string
  idempotencyKey: string  // Generated once per turn, reused on retry
  response?: AIChatResponse
  error?: ChatTurnError
  isPending: boolean
}

const SUGGESTED_QUESTIONS = [
  'Summarize this dataset',
  'Which columns have missing values?',
  'What are the strongest correlations?',
]

function categoryLabel(category: AIChatResponse['query_category']): string {
  return category.replace(/_/g, ' ')
}

function errorForRequest(error: unknown): ChatTurnError {
  if (error instanceof AIChatError) {
    return { message: error.message, retryable: error.retryable }
  }
  if (error instanceof UnauthorizedApiError) {
    return { message: error.message, retryable: false }
  }
  if (error instanceof TypeError) {
    return {
      message: 'Could not connect to the server. Check your connection and try again.',
      retryable: true,
    }
  }
  return {
    message: 'The question could not be completed. Please try again.',
    retryable: false,
  }
}

function AssistantResponse({ response }: { response: AIChatResponse }) {
  const needsClarification =
    response.query_status === 'ambiguous' || response.query_status === 'unsupported'

  return (
    <div className="min-w-0 rounded-2xl rounded-tl-sm border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-sm font-semibold text-slate-900">AI assistant</p>
        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-medium capitalize text-indigo-700">
          {categoryLabel(response.query_category)}
        </span>
        {needsClarification && (
          <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
            Context clarification
          </span>
        )}
      </div>
      <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-slate-700">
        {response.answer}
      </p>

      {response.referenced_columns.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-medium text-slate-500">Referenced columns</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {response.referenced_columns.map((column, index) => (
              <li
                className="max-w-full break-all rounded-md bg-slate-100 px-2.5 py-1 text-xs text-slate-700"
                key={`${column.name}-${index}`}
              >
                {column.name}
                <span className="ml-1 text-slate-500">Â· {column.semantic_type}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {response.limitations.length > 0 && (
        <div className="mt-4 rounded-lg bg-amber-50 px-3 py-2.5">
          <p className="text-xs font-semibold text-amber-900">Limitations</p>
          <ul className="mt-1 list-inside list-disc space-y-1 text-xs leading-5 text-amber-900">
            {response.limitations.map((limitation, index) => (
              <li key={`${limitation}-${index}`}>{limitation}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

export function AIChatPanel({
  dataset,
  auth,
  sessionKey,
  conversationId,
  conversationMessages,
  conversationError,
  isLoadingConversation,
  onConversationCreated,
  onMessageSent,
}: AIChatPanelProps) {
  const instanceKey = `${sessionKey}:${dataset?.upload_id ?? ''}`
  return (
    <AIChatSession
      auth={auth}
      conversationError={conversationError}
      conversationId={conversationId}
      conversationMessages={conversationMessages}
      dataset={dataset}
      isLoadingConversation={isLoadingConversation}
      key={instanceKey}
      onConversationCreated={onConversationCreated}
      onMessageSent={onMessageSent}
      sessionKey={sessionKey}
    />
  )
}

function AIChatSession({
  dataset,
  auth,
  conversationId,
  conversationMessages,
  conversationError,
  isLoadingConversation,
  onConversationCreated,
  onMessageSent,
}: AIChatPanelProps) {
  const datasetId = dataset?.upload_id ?? null
  const [turns, setTurns] = useState<ChatTurn[]>([])
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const requestInFlight = useRef(false)
  const requestGeneration = useRef(0)
  const requestController = useRef<AbortController | null>(null)
  const nextTurnId = useRef(0)
  const conversationRef = useRef<HTMLDivElement>(null)

  // Load conversation messages into turns when they arrive
  useEffect(() => {
    if (conversationMessages && conversationMessages.length > 0) {
      const loadedTurns: ChatTurn[] = []

      for (let i = 0; i < conversationMessages.length; i += 2) {
        const userMsg = conversationMessages[i]
        const assistantMsg = conversationMessages[i + 1]

        if (userMsg?.role === 'user') {
          const turnId = ++nextTurnId.current
          const turn: ChatTurn = {
            id: turnId,
            question: userMsg.content,
            idempotencyKey: '', // Historical messages don't need new keys
            isPending: false,
          }

          if (assistantMsg?.role === 'assistant') {
            turn.response = {
              answer: assistantMsg.content,
              dataset_id: dataset?.upload_id ?? '',
              conversation_id: conversationId ?? '',
              query_category: assistantMsg.query_category ?? 'unsupported_or_ambiguous',
              query_status: assistantMsg.query_status ?? 'unsupported',
              referenced_columns: assistantMsg.referenced_columns,
              provider: assistantMsg.provider,
              model: assistantMsg.model,
              limitations: assistantMsg.limitations ?? [],
            }
          }

          loadedTurns.push(turn)
        }
      }

      setTurns(loadedTurns)
    }
    // Note: We intentionally don't clear turns when conversationMessages is empty
    // The component remounts when dataset changes (via key prop), which clears state
  }, [conversationMessages, dataset?.upload_id])

  useEffect(() => {
    return () => {
      requestGeneration.current += 1
      requestInFlight.current = false
      requestController.current?.abort()
      requestController.current = null
    }
  }, [])

  const visibleTurns = turns
  const visibleDraft = draft
  const visibleDraftLength = Array.from(visibleDraft).length
  const visibleIsSending = isSending
  const validDatasetSelected = datasetId !== null && isValidDatasetId(datasetId)
  const canSend =
    validDatasetSelected &&
    visibleDraft.trim().length > 0 &&
    visibleDraftLength <= 4000 &&
    !visibleIsSending

  useEffect(() => {
    const bottom = conversationRef.current
    if (bottom && typeof bottom.scrollIntoView === 'function') {
      bottom.scrollIntoView({ behavior: 'smooth', block: 'end' })
    }
  }, [visibleTurns, visibleIsSending])

  async function submitMessage(question = visibleDraft, retryTurnId?: number) {
    if (
      !datasetId ||
      !validDatasetSelected ||
      !question.trim() ||
      Array.from(question).length > 4000 ||
      requestInFlight.current
    ) {
      return
    }

    requestInFlight.current = true
    const requestId = datasetId
    const requestVersion = requestGeneration.current
    const controller = new AbortController()
    requestController.current = controller
    setIsSending(true)

    let turnId: number
    let idempotencyKey: string

    if (retryTurnId === undefined) {
      // New question - generate new turn ID and idempotency key
      turnId = ++nextTurnId.current
      idempotencyKey = `${auth.accessToken.substring(0, 16)}:turn-${turnId}:${Date.now()}`

      setTurns((current) => [
        ...current,
        { id: turnId, question, idempotencyKey, isPending: true },
      ])
      setDraft('')
    } else {
      // Retry - reuse existing turn and its idempotency key
      turnId = retryTurnId
      const existingTurn = turns.find((t) => t.id === retryTurnId)
      if (!existingTurn) return

      idempotencyKey = existingTurn.idempotencyKey

      setTurns((current) =>
        current.map((turn) =>
          turn.id === retryTurnId
            ? { ...turn, error: undefined, isPending: true }
            : turn,
        ),
      )
    }

    try {
      const response = await chatWithDataset(
        requestId,
        question,
        auth,
        {
          conversationId: conversationId ?? undefined,
          idempotencyKey,
          signal: controller.signal,
        },
      )
      if (requestVersion !== requestGeneration.current) {
        return
      }

      // If this was the first message and we got a conversation_id, notify parent
      if (!conversationId && response.conversation_id && onConversationCreated) {
        onConversationCreated(response.conversation_id)
      }

      // Notify parent that a message was sent (to refresh history)
      if (onMessageSent) {
        onMessageSent()
      }

      setTurns((current) =>
        current.map((turn) =>
          turn.id === turnId
            ? { ...turn, response, error: undefined, isPending: false }
            : turn,
        ),
      )
    } catch (error: unknown) {
      if (requestVersion !== requestGeneration.current) {
        return
      }
      setTurns((current) =>
        current.map((turn) =>
          turn.id === turnId
            ? { ...turn, error: errorForRequest(error), isPending: false }
            : turn,
        ),
      )
    } finally {
      if (requestVersion === requestGeneration.current) {
        requestInFlight.current = false
        if (requestController.current === controller) {
          requestController.current = null
        }
        setIsSending(false)
      }
    }
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitMessage()
  }

  function handleInputKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (
      event.key === 'Enter' &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing
    ) {
      event.preventDefault()
      void submitMessage()
    }
  }

  return (
    <section
      aria-labelledby="ai-chat-heading"
      className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      id="dataset-chat"
    >
      <div className="flex flex-col gap-3 border-b border-slate-100 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-7">
        <div>
          <p className="text-sm font-medium text-indigo-700">Dataset assistant</p>
          <h2
            className="mt-1 text-xl font-semibold tracking-tight text-slate-900"
            id="ai-chat-heading"
          >
            Ask your data
          </h2>
        </div>
        {dataset && (
          <div
            aria-label={`Active dataset: ${dataset.filename}`}
            className="flex min-w-0 items-center gap-2 self-start rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700 sm:self-center"
          >
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-emerald-500" />
            <span className="truncate">{dataset.filename}</span>
          </div>
        )}
      </div>

      <div
        aria-label="Chat conversation"
        aria-relevant="additions text"
        className="max-h-[34rem] min-h-64 space-y-5 overflow-y-auto bg-slate-50/70 px-4 py-5 sm:px-7 sm:py-6"
        role="log"
      >
        {!dataset && (
          <div className="flex min-h-52 flex-col items-center justify-center px-4 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-indigo-50 text-indigo-700">
              <svg
                aria-hidden="true"
                className="size-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.7"
              >
                <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
                <path d="M4 5.5v16M8 7h8m-8 4h8" />
              </svg>
            </span>
            <h3 className="mt-4 text-sm font-semibold text-slate-900">
              Choose a dataset to begin
            </h3>
            <p className="mt-1 max-w-sm text-sm leading-6 text-slate-500">
              Upload a CSV or Excel dataset to ask questions about its available
              summaries and analysis.
            </p>
          </div>
        )}

        {dataset && !validDatasetSelected && (
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="alert">
            The selected dataset reference is invalid. Upload the dataset again to continue.
          </p>
        )}

        {dataset && validDatasetSelected && visibleTurns.length === 0 && !isLoadingConversation && !conversationError && (
          <div className="flex min-h-52 flex-col items-center justify-center px-2 text-center">
            <span className="grid size-12 place-items-center rounded-full bg-indigo-50 text-indigo-700">
              <svg
                aria-hidden="true"
                className="size-6"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.7"
              >
                <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-4 2v-9.5A7.5 7.5 0 0 1 10.5 4h2A7.5 7.5 0 0 1 20 11.5Z" />
                <path d="M8 11h8m-8 4h5" />
              </svg>
            </span>
            <h3 className="mt-4 text-sm font-semibold text-slate-900">
              Ask a question about this dataset
            </h3>
            <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">
              Answers use the available dataset summaries and analysis. You can
              ask for an overview, column statistics, missing values, or
              correlations.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-2">
              {SUGGESTED_QUESTIONS.map((question) => (
                <button
                  className="min-h-9 rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-indigo-300 hover:bg-indigo-50 hover:text-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                  key={question}
                  onClick={() => setDraft(question)}
                  type="button"
                >
                  {question}
                </button>
              ))}
            </div>
          </div>
        )}

        {isLoadingConversation && (
          <div
            className="flex items-center justify-center gap-3 py-8 text-sm text-slate-600"
            role="status"
          >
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
            Loading conversationâ€¦
          </div>
        )}

        {conversationError && (
          <div
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            role="alert"
          >
            {conversationError}
          </div>
        )}

        {visibleTurns.map((turn) => (
          <article className="space-y-3" key={turn.id}>
            <div className="ml-auto flex max-w-[92%] items-start justify-end gap-2 sm:max-w-[80%]">
              <p className="whitespace-pre-wrap break-words rounded-2xl rounded-tr-sm bg-indigo-600 px-4 py-3 text-sm leading-6 text-white">
                {turn.question}
              </p>
              <span className="sr-only">You asked:</span>
            </div>

            {turn.isPending && (
              <div
                className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm text-slate-600 shadow-sm"
                role="status"
              >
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
                Analyzing {dataset?.filename}â€¦
              </div>
            )}

            {turn.response && <AssistantResponse response={turn.response} />}

            {turn.error && (
              <div
                className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 sm:flex-row sm:items-center sm:justify-between"
                role="alert"
              >
                <p className="text-sm leading-6 text-rose-800">{turn.error.message}</p>
                {turn.error.retryable && (
                  <button
                    className="inline-flex min-h-9 shrink-0 items-center justify-center rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-sm font-semibold text-rose-800 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                    disabled={visibleIsSending}
                    onClick={() => void submitMessage(turn.question, turn.id)}
                    type="button"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
          </article>
        ))}
        <div ref={conversationRef} />
      </div>

      <form className="border-t border-slate-100 bg-white p-4 sm:p-5" onSubmit={handleSubmit}>
        <label className="sr-only" htmlFor="ai-chat-message">
          Ask a question about {dataset?.filename ?? 'your dataset'}
        </label>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <textarea
              aria-describedby="ai-chat-help"
              className="min-h-24 w-full resize-y rounded-xl border border-slate-300 bg-white px-4 py-3 text-sm leading-6 text-slate-900 placeholder:text-slate-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              disabled={!validDatasetSelected || visibleIsSending}
              id="ai-chat-message"
              onChange={(event) => setDraft(event.currentTarget.value)}
              onKeyDown={handleInputKeyDown}
              placeholder={
                validDatasetSelected
                  ? 'Ask a question about your dataâ€¦'
                  : 'Upload a dataset to start a conversation'
              }
              value={visibleDraft}
            />
            <p className="mt-1.5 flex flex-wrap justify-between gap-x-3 text-xs text-slate-500" id="ai-chat-help">
              <span>Enter to send Â· Shift + Enter for a new line</span>
              <span>{visibleDraftLength}/4,000</span>
            </p>
          </div>
          <button
            className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none"
            disabled={!canSend}
            type="submit"
          >
            {visibleIsSending ? (
              <>
                <svg
                  aria-hidden="true"
                  className="size-4 animate-spin"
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
                Sendingâ€¦
              </>
            ) : (
              <>
                <span>Send</span>
                <svg
                  aria-hidden="true"
                  className="size-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  strokeWidth="1.8"
                >
                  <path d="m5 12 14-7-4 14-3-6-7-1Z" />
                  <path d="m12 13 7-8" />
                </svg>
              </>
            )}
          </button>
        </div>
        <p className="mt-3 text-xs leading-5 text-slate-500">
          Dataset contents are used only to answer this question. AI responses
          may be incomplete and are shown as plain text.
        </p>
      </form>
    </section>
  )
}
