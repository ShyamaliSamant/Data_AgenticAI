import { describe, expect, it, vi } from 'vitest'
import {
  AIChatError,
  chatWithDataset,
  checkBackendHealth,
  DatasetProfileError,
  deleteDataset,
  getDatasetEDA,
  getDatasetProfile,
  UnauthorizedApiError,
  uploadDataset,
  type AuthenticatedRequest,
} from './api'

const uploadId = '00000000-0000-4000-8000-000000000001'
const auth: AuthenticatedRequest = {
  accessToken: 'in-memory-access-token',
  onUnauthorized: vi.fn(),
}

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

describe('authenticated API client', () => {
  it('adds Bearer credentials to upload, profile, EDA, and delete requests', async () => {
    const responses = [
      jsonResponse({
        upload_id: uploadId,
        filename: 'data.csv',
        file_type: 'csv',
        size_bytes: 8,
        status: 'uploaded',
      }),
      jsonResponse({
        upload_id: uploadId,
        filename: 'data.csv',
        file_type: 'csv',
        shape: { rows: 0, columns: 0 },
        preview: [],
        columns: [],
        quality: {
          total_missing_values: 0,
          duplicate_rows: 0,
          duplicate_percentage: 0,
        },
        numeric_columns: [],
        categorical_columns: [],
      }),
      jsonResponse({
        upload_id: uploadId,
        filename: 'data.csv',
        file_type: 'csv',
        overview: {
          total_rows: 0,
          total_columns: 0,
          numeric_columns: 0,
          categorical_columns: 0,
          datetime_columns: 0,
          memory_usage_bytes: 0,
        },
        numeric_analysis: {},
        categorical_analysis: {},
        correlation_matrix: {},
        correlation_message: null,
        data_quality: {
          total_missing_values: 0,
          duplicate_rows: 0,
          duplicate_percentage: 0,
          completeness_percentage: 100,
        },
        insights: [],
      }),
      new Response(null, { status: 204 }),
    ]
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        responses.shift()!,
    )
    vi.stubGlobal('fetch', fetchMock)

    await uploadDataset(new File(['value\n'], 'data.csv'), auth)
    await getDatasetProfile(uploadId, auth)
    await getDatasetEDA(uploadId, auth)
    await deleteDataset(uploadId, auth)

    expect(fetchMock).toHaveBeenCalledTimes(4)
    for (const [, init] of fetchMock.mock.calls) {
      expect(new Headers(init?.headers).get('Authorization')).toBe(
        'Bearer in-memory-access-token',
      )
    }
  })

  it('clears authentication through the callback on 401', async () => {
    const onUnauthorized = vi.fn()
    const fetchMock = vi.fn(async () => jsonResponse({ detail: 'Unauthorized' }, 401))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      getDatasetProfile(uploadId, {
        accessToken: 'in-memory-access-token',
        onUnauthorized,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedApiError)
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it.each([403, 404])(
    'does not clear authentication on HTTP %i',
    async (status) => {
      const onUnauthorized = vi.fn()
      const fetchMock = vi.fn(
        async (_input: RequestInfo | URL, _init?: RequestInit) =>
          jsonResponse({ detail: 'Not available.' }, status),
      )
      vi.stubGlobal('fetch', fetchMock)

      await expect(
        getDatasetProfile(uploadId, {
          accessToken: 'in-memory-access-token',
          onUnauthorized,
        }),
      ).rejects.toBeInstanceOf(DatasetProfileError)
      expect(onUnauthorized).not.toHaveBeenCalled()
    },
  )

  it('does not attach credentials to the public health endpoint', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({ status: 'healthy', service: 'backend' }),
    )
    vi.stubGlobal('fetch', fetchMock)

    await checkBackendHealth()

    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).has('Authorization'))
      .toBe(false)
  })

  it('propagates network failures for the calling UI to handle', async () => {
    const fetchMock = vi.fn(async () => {
      throw new TypeError('network failure')
    })
    vi.stubGlobal('fetch', fetchMock)

    await expect(uploadDataset(new File(['value\n'], 'data.csv'), auth))
      .rejects.toThrow(TypeError)
  })

  it('sends authenticated AI chat requests and validates the response contract', async () => {
    const responseBody = {
      answer: 'The mean age is 30.',
      dataset_id: uploadId,
      conversation_id: '11111111-2222-3333-4444-555555555555',
      query_category: 'column_statistics',
      query_status: 'classified',
      referenced_columns: [{ name: 'age', semantic_type: 'numeric' }],
      provider: 'groq',
      model: 'test-model',
      limitations: ['Some columns were omitted.'],
    }
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(responseBody),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await chatWithDataset(uploadId, 'What is the mean age?', auth)

    expect(result).toEqual(responseBody)
    expect(String(fetchMock.mock.calls[0][0])).toBe(
      'http://localhost:8000/api/ai/chat',
    )
    expect(new Headers(fetchMock.mock.calls[0][1]?.headers).get('Authorization'))
      .toBe('Bearer in-memory-access-token')
    expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({
      dataset_id: uploadId,
      message: 'What is the mean age?',
    })
  })

  it('clears authentication on an AI chat 401 response', async () => {
    const onUnauthorized = vi.fn()
    const fetchMock = vi.fn(async () => jsonResponse({ detail: 'Unauthorized' }, 401))
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      chatWithDataset(uploadId, 'Summarize this dataset.', {
        accessToken: 'in-memory-access-token',
        onUnauthorized,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedApiError)
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it('does not send an AI chat request when the in-memory token is empty', async () => {
    const onUnauthorized = vi.fn()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(
      chatWithDataset(uploadId, 'Summarize this dataset.', {
        accessToken: ' ',
        onUnauthorized,
      }),
    ).rejects.toBeInstanceOf(UnauthorizedApiError)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(onUnauthorized).toHaveBeenCalledOnce()
  })

  it.each([
    [403, false, 'Your account cannot access this chat request.'],
    [404, false, 'This dataset is no longer available'],
    [422, false, 'The chat request is invalid.'],
    [429, true, 'The AI service is rate limited.'],
    [503, true, 'The AI service is temporarily unavailable'],
    [500, true, 'The AI service could not answer right now.'],
  ])(
    'maps AI chat HTTP %i to a safe error with retryable=%s',
    async (status, retryable, expectedMessage) => {
      const fetchMock = vi.fn(
        async () =>
          jsonResponse(
            { detail: 'Internal traceback and provider credentials' },
            status,
          ),
      )
      vi.stubGlobal('fetch', fetchMock)

      const error = await chatWithDataset(
        uploadId,
        'Summarize this dataset.',
        auth,
      ).catch((caught: unknown) => caught)

      expect(error).toBeInstanceOf(AIChatError)
      expect((error as AIChatError).retryable).toBe(retryable)
      expect((error as Error).message).toContain(expectedMessage)
      expect((error as Error).message).not.toContain('credentials')
      expect((error as Error).message).not.toContain('traceback')
    },
  )

  it('rejects invalid input and malformed or mismatched chat responses', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    await expect(chatWithDataset('not-a-uuid', 'Question?', auth))
      .rejects.toBeInstanceOf(AIChatError)
    await expect(chatWithDataset(uploadId, '   ', auth))
      .rejects.toBeInstanceOf(AIChatError)
    expect(fetchMock).not.toHaveBeenCalled()

    fetchMock.mockResolvedValueOnce(
      jsonResponse({
        answer: 'A response for another dataset.',
        dataset_id: '00000000-0000-4000-8000-000000000099',
        conversation_id: '22222222-3333-4444-5555-666666666666',
        query_category: 'dataset_overview',
        query_status: 'classified',
        referenced_columns: [],
        provider: null,
        model: null,
        limitations: [],
      }),
    )
    await expect(chatWithDataset(uploadId, 'Summarize this dataset.', auth))
      .rejects.toBeInstanceOf(AIChatError)
  })

  it('accepts omitted optional provider and model response fields', async () => {
    const optionalFieldsOmitted = {
      answer: 'The dataset has two rows.',
      dataset_id: uploadId,
      conversation_id: '33333333-4444-5555-6666-777777777777',
      query_category: 'dataset_overview',
      query_status: 'classified',
      referenced_columns: [],
      limitations: [],
    }
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse(optionalFieldsOmitted),
    )
    vi.stubGlobal('fetch', fetchMock)

    const result = await chatWithDataset(
      uploadId,
      'Summarize this dataset.',
      auth,
    )

    expect(result.provider).toBeUndefined()
    expect(result.model).toBeUndefined()
  })

  it('counts message characters consistently with the backend for Unicode text', async () => {
    const fetchMock = vi.fn(
      async (_input: RequestInfo | URL, _init?: RequestInit) =>
        jsonResponse({
          answer: 'The question was accepted.',
          dataset_id: uploadId,
          conversation_id: '44444444-5555-6666-7777-888888888888',
          query_category: 'dataset_overview',
          query_status: 'classified',
          referenced_columns: [],
          limitations: [],
        }),
    )
    vi.stubGlobal('fetch', fetchMock)
    const message = 'ðŸ˜€'.repeat(2001)

    await chatWithDataset(uploadId, message, auth)

    expect(fetchMock).toHaveBeenCalledOnce()
  })
})
