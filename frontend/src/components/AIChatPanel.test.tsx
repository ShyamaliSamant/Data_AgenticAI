import { act, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { AIChatPanel } from './AIChatPanel'
import type {
  AIChatResponse,
  AuthenticatedRequest,
  DatasetUploadResponse,
} from '../services/api'

const datasetId = '00000000-0000-4000-8000-000000000001'
const secondDatasetId = '00000000-0000-4000-8000-000000000002'
const dataset: DatasetUploadResponse = {
  upload_id: datasetId,
  filename: 'customers.csv',
  file_type: 'csv',
  size_bytes: 256,
  status: 'uploaded',
}
const secondDataset: DatasetUploadResponse = {
  ...dataset,
  upload_id: secondDatasetId,
  filename: 'orders.xlsx',
  file_type: 'xlsx',
}
const response: AIChatResponse = {
  answer: 'The mean age is 30.',
  dataset_id: datasetId,
  conversation_id: '11111111-2222-3333-4444-555555555555',
  query_category: 'column_statistics',
  query_status: 'classified',
  referenced_columns: [{ name: 'age', semantic_type: 'numeric' }],
  provider: 'groq',
  model: 'test-model',
  limitations: ['Some columns were omitted to respect context limits.'],
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

function testAuth(onUnauthorized = vi.fn()): AuthenticatedRequest {
  return { accessToken: 'in-memory-chat-token', onUnauthorized }
}

function renderChat(
  selectedDataset: DatasetUploadResponse | null = dataset,
  auth = testAuth(),
  sessionKey = 'user-a',
) {
  return render(
    <AIChatPanel
      auth={auth}
      dataset={selectedDataset}
      sessionKey={sessionKey}
    />,
  )
}

describe('AI dataset chat panel', () => {
  it('shows an empty state and prevents sending without a dataset', () => {
    renderChat(null)

    expect(screen.getByText('Choose a dataset to begin')).toBeTruthy()
    expect(screen.getByRole('textbox')).toHaveProperty('disabled', true)
    expect(screen.getByRole('button', { name: 'Send' })).toHaveProperty(
      'disabled',
      true,
    )
  })

  it('renders the user question and structured AI response as plain text', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(response),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderChat()
    expect(screen.getByLabelText('Active dataset: customers.csv')).toBeTruthy()
    await user.type(screen.getByRole('textbox'), 'What is the mean age?')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByText('The mean age is 30.')).toBeTruthy()
    expect(screen.getByText('column statistics')).toBeTruthy()
    const referencedColumn = screen.getAllByRole('listitem')[0]
    expect(referencedColumn.textContent).toContain('age')
    expect(referencedColumn.textContent).toContain('numeric')
    expect(
      screen.getByText('Some columns were omitted to respect context limits.'),
    ).toBeTruthy()
    expect(fetchMock).toHaveBeenCalledOnce()
    expect(
      JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).dataset_id,
    ).toBe(datasetId)
  })

  it('does not send a blank question', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderChat()
    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: '   ' },
    })

    expect(screen.getByRole('button', { name: 'Send' })).toHaveProperty(
      'disabled',
      true,
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('disables submission above the backend character limit', () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderChat()

    fireEvent.change(screen.getByRole('textbox'), {
      target: { value: 'x'.repeat(4001) },
    })

    expect(screen.getByRole('button', { name: 'Send' })).toHaveProperty(
      'disabled',
      true,
    )
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('keeps prior messages visible while loading and prevents duplicate submits', async () => {
    let resolveResponse!: (result: Response) => void
    const pendingResponse = new Promise<Response>((resolve) => {
      resolveResponse = resolve
    })
    const fetchMock = vi.fn(() => pendingResponse)
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderChat()
    await user.type(screen.getByRole('textbox'), 'Summarize this dataset')
    const form = screen.getByRole('textbox').closest('form')
    expect(form).not.toBeNull()
    fireEvent.submit(form!)
    fireEvent.submit(form!)

    expect(screen.getByText('Summarize this dataset')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain('Analyzing')
    expect(fetchMock).toHaveBeenCalledOnce()

    resolveResponse(jsonResponse(response))
    expect(await screen.findByText('The mean age is 30.')).toBeTruthy()
  })

  it('clears conversation when the selected dataset changes and ignores stale replies', async () => {
    let resolveResponse!: (result: Response) => void
    let requestSignal: AbortSignal | undefined
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) => {
        requestSignal = init?.signal ?? undefined
        return new Promise<Response>((resolve) => {
          resolveResponse = resolve
        })
      },
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    const view = renderChat()

    await user.type(screen.getByRole('textbox'), 'Question for customers')
    fireEvent.submit(screen.getByRole('textbox').closest('form')!)
    expect(screen.getByText('Question for customers')).toBeTruthy()

    view.rerender(
      <AIChatPanel
        auth={testAuth()}
        dataset={secondDataset}
        sessionKey="user-a"
      />,
    )

    expect(screen.queryByText('Question for customers')).toBeNull()
    expect(screen.getByLabelText('Active dataset: orders.xlsx')).toBeTruthy()
    expect(screen.getByText('Ask a question about this dataset')).toBeTruthy()
    expect(requestSignal?.aborted).toBe(true)

    await act(async () => {
      resolveResponse(jsonResponse({ ...response, answer: 'Stale answer.' }))
      await Promise.resolve()
    })
    expect(screen.queryByText('Stale answer.')).toBeNull()
  })

  it('clears conversation when the authenticated user session changes', async () => {
    let resolveResponse!: (result: Response) => void
    let requestSignal: AbortSignal | undefined
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) => {
        requestSignal = init?.signal ?? undefined
        return new Promise<Response>((resolve) => {
          resolveResponse = resolve
        })
      },
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    const view = renderChat()

    await user.type(screen.getByRole('textbox'), 'Question for user A')
    fireEvent.submit(screen.getByRole('textbox').closest('form')!)
    expect(screen.getByText('Question for user A')).toBeTruthy()

    view.rerender(
      <AIChatPanel
        auth={testAuth()}
        dataset={dataset}
        sessionKey="user-b"
      />,
    )

    expect(screen.queryByText('Question for user A')).toBeNull()
    expect(requestSignal?.aborted).toBe(true)
    await act(async () => {
      resolveResponse(jsonResponse(response))
      await Promise.resolve()
    })
    expect(screen.queryByText('The mean age is 30.')).toBeNull()
  })

  it('aborts a pending request and ignores its result when unmounted', async () => {
    let resolveResponse!: (result: Response) => void
    let requestSignal: AbortSignal | undefined
    const fetchMock = vi.fn(
      (_input: RequestInfo | URL, init?: RequestInit) => {
        requestSignal = init?.signal ?? undefined
        return new Promise<Response>((resolve) => {
          resolveResponse = resolve
        })
      },
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    const view = renderChat()

    await user.type(screen.getByRole('textbox'), 'A pending question')
    fireEvent.submit(screen.getByRole('textbox').closest('form')!)
    expect(requestSignal?.aborted).toBe(false)

    view.unmount()

    expect(requestSignal?.aborted).toBe(true)
    await act(async () => {
      resolveResponse(jsonResponse(response))
      await Promise.resolve()
    })
  })

  it('clears the conversation when the selected dataset is removed', async () => {
    const fetchMock = vi.fn(async () => jsonResponse(response))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    const view = renderChat()

    await user.type(screen.getByRole('textbox'), 'What is the mean age?')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('The mean age is 30.')).toBeTruthy()

    view.rerender(
      <AIChatPanel auth={testAuth()} dataset={null} sessionKey="user-a" />,
    )

    expect(screen.queryByText('The mean age is 30.')).toBeNull()
    expect(screen.getByText('Choose a dataset to begin')).toBeTruthy()
    expect(screen.getByRole('textbox')).toHaveProperty('disabled', true)
  })

  it('uses Enter to send and Shift+Enter to insert a newline', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(response),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()
    renderChat()
    const input = screen.getByRole('textbox')

    await user.type(input, 'Compare ages')
    await user.keyboard('{Shift>}{Enter}{/Shift}')
    await user.type(input, 'by region')
    expect(input).toHaveProperty('value', 'Compare ages\nby region')
    await user.keyboard('{Enter}')

    await waitFor(() => expect(fetchMock).toHaveBeenCalledOnce())
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body)).message).toBe(
      'Compare ages\nby region',
    )
  })

  it('handles unauthorized responses through the existing auth callback', async () => {
    const onUnauthorized = vi.fn()
    const fetchMock = vi.fn(async () =>
      jsonResponse({ detail: 'Could not validate credentials.' }, 401),
    )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderChat(dataset, testAuth(onUnauthorized))
    await user.type(screen.getByRole('textbox'), 'Summarize this dataset')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'Your session has expired. Please sign in again.',
    )
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('retries transient errors without duplicating existing messages', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ ...response, answer: 'First successful answer.' }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ detail: 'Provider details must not be shown.' }, 503),
      )
      .mockResolvedValueOnce(
        jsonResponse({ ...response, answer: 'Retry succeeded.' }),
      )
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderChat()
    await user.type(screen.getByRole('textbox'), 'First question')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByText('First successful answer.')).toBeTruthy()

    await user.type(screen.getByRole('textbox'), 'Second question')
    await user.click(screen.getByRole('button', { name: 'Send' }))
    expect(await screen.findByRole('button', { name: 'Retry' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Retry' }))

    expect(await screen.findByText('Retry succeeded.')).toBeTruthy()
    expect(screen.getAllByText('First question')).toHaveLength(1)
    expect(screen.getAllByText('First successful answer.')).toHaveLength(1)
    expect(screen.getAllByText('Second question')).toHaveLength(1)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(
      screen.queryByText('Provider details must not be shown.'),
    ).toBeNull()
  })

  it('shows a useful retryable message for network failures', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('private token or request details')
    })
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderChat()
    await user.type(screen.getByRole('textbox'), 'Summarize this dataset')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    const error = await screen.findByRole('alert')
    expect(error.textContent).toContain('Could not connect to the server.')
    expect(error.textContent).not.toContain('private token')
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })

  it('renders AI output as text rather than HTML', async () => {
    const unsafeResponse = {
      ...response,
      answer: '<img src=x onerror=alert(1)>',
    }
    const fetchMock = vi.fn(async () => jsonResponse(unsafeResponse))
    vi.stubGlobal('fetch', fetchMock)
    const user = userEvent.setup()

    renderChat()
    await user.type(screen.getByRole('textbox'), 'Show the answer')
    await user.click(screen.getByRole('button', { name: 'Send' }))

    expect(await screen.findByText('<img src=x onerror=alert(1)>')).toBeTruthy()
    expect(document.querySelector('#dataset-chat img')).toBeNull()
  })

  it('uses responsive, scrollable conversation layout classes', () => {
    renderChat()

    const conversation = screen.getByRole('log')
    const panel = screen.getByRole('region', { name: 'Ask your data' })
    expect(conversation.className).toContain('overflow-y-auto')
    expect(panel.className).toContain('min-w-0')
    expect(panel.querySelector('form > div')?.className).toContain('sm:flex-row')
  })
})
