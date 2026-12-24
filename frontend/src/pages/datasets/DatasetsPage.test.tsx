import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest'
import * as AuthContext from '../../auth/AuthContext'
import { ThemeProvider } from '../../contexts/ThemeContext'
import { DatasetsPage } from './DatasetsPage'

function jsonResponse(value: unknown, status = 200): Response {
  return new Response(JSON.stringify(value), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

const mockAuthenticatedRequest = () => ({
  accessToken: 'test-token',
  onUnauthorized: vi.fn(),
})

function renderPage() {
  return render(
    <MemoryRouter initialEntries={['/datasets']}>
      <ThemeProvider>
        <Routes>
          <Route element={<DatasetsPage />} path="/datasets" />
          <Route element={<div>Workspace Page</div>} path="/workspace" />
          <Route element={<div>Upload Page</div>} path="/upload" />
        </Routes>
      </ThemeProvider>
    </MemoryRouter>,
  )
}

describe('DatasetsPage', () => {
  beforeEach(() => {
    vi.resetAllMocks()
    // Mock window.scrollTo
    window.scrollTo = vi.fn()
    // Mock window.matchMedia (needed after vi.resetAllMocks)
    window.matchMedia = vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    }))
    // Mock useAuth hook
    vi.spyOn(AuthContext, 'useAuth').mockReturnValue({
      user: {
        id: 'test-user',
        name: 'Test User',
        email: 'test@example.com',
        created_at: '2024-01-01T00:00:00Z',
        updated_at: '2024-01-01T00:00:00Z',
        is_active: true,
      },
      isAuthenticated: true,
      isInitializing: false,
      accessToken: 'test-token',
      authenticatedRequest: mockAuthenticatedRequest,
      login: vi.fn(),
      register: vi.fn(),
      logout: vi.fn(),
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('renders page title and description', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        items: [],
        page: 1,
        page_size: 20,
        total: 0,
      }),
    )

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('Browse, select, and analyze your uploaded datasets')).toBeInTheDocument()
    })
  })

  it('shows loading state initially', () => {
    globalThis.fetch = vi.fn(() => new Promise(() => {})) as unknown as typeof fetch // Never resolves

    renderPage()

    expect(screen.getByText('Loading datasets')).toBeInTheDocument()
  })

  it('displays empty state when no datasets exist', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        items: [],
        page: 1,
        page_size: 20,
        total: 0,
      }),
    )

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('No datasets yet')).toBeInTheDocument()
    })

    expect(screen.getByText('Upload a CSV or Excel file to get started with AI-powered data analysis')).toBeInTheDocument()
    expect(screen.getByText('Upload your first dataset')).toBeInTheDocument()
  })

  it('displays dataset cards when datasets exist', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        items: [
          {
            upload_id: '123',
            filename: 'sales.csv',
            file_type: 'csv',
            size_bytes: 1024,
            created_at: '2024-01-15T10:00:00Z',
          },
          {
            upload_id: '456',
            filename: 'inventory.xlsx',
            file_type: 'xlsx',
            size_bytes: 2048,
            created_at: '2024-01-14T09:00:00Z',
          },
        ],
        page: 1,
        page_size: 20,
        total: 2,
      }),
    )

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('sales.csv')).toBeInTheDocument()
    })

    expect(screen.getByText('inventory.xlsx')).toBeInTheDocument()
    expect(screen.getByText('Showing 1 to 2 of 2 datasets')).toBeInTheDocument()
  })

  it('displays error state when API fails', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new Error('Network error'))

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('Failed to load datasets')).toBeInTheDocument()
    })

    expect(screen.getByText('Failed to load datasets. Please try again.')).toBeInTheDocument()
    expect(screen.getByText('Try again')).toBeInTheDocument()
  })

  it('handles 503 error with appropriate message', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({ detail: 'Service unavailable' }, 503),
    )

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('Dataset service is temporarily unavailable.')).toBeInTheDocument()
    })
  })

  it('handles network errors gracefully', async () => {
    globalThis.fetch = vi.fn().mockRejectedValue(new TypeError('Failed to fetch'))

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('Could not connect to the server. Please check your connection.')).toBeInTheDocument()
    })
  })

  it('retries loading datasets when Try again is clicked', async () => {
    const fetchMock = vi.fn()
      .mockRejectedValueOnce(new Error('Network error'))
      .mockResolvedValueOnce(
        jsonResponse({
          items: [],
          page: 1,
          page_size: 20,
          total: 0,
        }),
      )

    globalThis.fetch = fetchMock

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('Try again')).toBeInTheDocument()
    })

    const user = userEvent.setup()
    await user.click(screen.getByText('Try again'))

    // Wait for loading to disappear
    await waitFor(() => {
      expect(screen.queryByText('Loading datasets')).not.toBeInTheDocument()
    })

    // Verify empty state is shown
    expect(screen.getByText('No datasets yet')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('navigates to workspace when dataset card is clicked', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        items: [
          {
            upload_id: '123',
            filename: 'sales.csv',
            file_type: 'csv',
            size_bytes: 1024,
            created_at: '2024-01-15T10:00:00Z',
          },
        ],
        page: 1,
        page_size: 20,
        total: 1,
      }),
    )

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('sales.csv')).toBeInTheDocument()
    })

    const user = userEvent.setup()
    // Click the card itself (not other buttons on page)
    await user.click(screen.getByText('sales.csv'))

    await waitFor(() => {
      expect(screen.getByText('Workspace Page')).toBeInTheDocument()
    })
  })

  it('navigates to upload page when Upload button is clicked', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        items: [],
        page: 1,
        page_size: 20,
        total: 0,
      }),
    )

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('No datasets yet')).toBeInTheDocument()
    })

    const user = userEvent.setup()
    const uploadButtons = screen.getAllByText(/Upload/)
    await user.click(uploadButtons[0]) // Click header upload button

    await waitFor(() => {
      expect(screen.getByText('Upload Page')).toBeInTheDocument()
    })
  })

  it('displays pagination when multiple pages exist', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        items: Array.from({ length: 20 }, (_, i) => ({
          upload_id: `id-${i}`,
          filename: `file-${i}.csv`,
          file_type: 'csv',
          size_bytes: 1024,
          created_at: '2024-01-15T10:00:00Z',
        })),
        page: 1,
        page_size: 20,
        total: 50,
      }),
    )

    renderPage()

    await waitFor(() => {
      expect(screen.getByLabelText('Page 1')).toBeInTheDocument()
    })

    expect(screen.getByLabelText('Next page')).toBeInTheDocument()
    expect(screen.getByText('Showing 1 to 20 of 50 datasets')).toBeInTheDocument()
  })

  it('fetches next page when pagination Next is clicked', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(
        jsonResponse({
          items: Array.from({ length: 20 }, (_, i) => ({
            upload_id: `id-${i}`,
            filename: `file-${i}.csv`,
            file_type: 'csv',
            size_bytes: 1024,
            created_at: '2024-01-15T10:00:00Z',
          })),
          page: 1,
          page_size: 20,
          total: 50,
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          items: Array.from({ length: 20 }, (_, i) => ({
            upload_id: `id-${i + 20}`,
            filename: `file-${i + 20}.csv`,
            file_type: 'csv',
            size_bytes: 1024,
            created_at: '2024-01-15T10:00:00Z',
          })),
          page: 2,
          page_size: 20,
          total: 50,
        }),
      )

    globalThis.fetch = fetchMock

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('file-0.csv')).toBeInTheDocument()
    })

    const user = userEvent.setup()
    await user.click(screen.getByLabelText('Next page'))

    await waitFor(() => {
      expect(screen.getByText('file-20.csv')).toBeInTheDocument()
    })

    expect(screen.getByText('Showing 21 to 40 of 50 datasets')).toBeInTheDocument()
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('does not show pagination when only one page exists', async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(
      jsonResponse({
        items: [
          {
            upload_id: '123',
            filename: 'sales.csv',
            file_type: 'csv',
            size_bytes: 1024,
            created_at: '2024-01-15T10:00:00Z',
          },
        ],
        page: 1,
        page_size: 20,
        total: 1,
      }),
    )

    renderPage()

    await waitFor(() => {
      expect(screen.getByText('sales.csv')).toBeInTheDocument()
    })

    expect(screen.queryByLabelText('Next page')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Previous page')).not.toBeInTheDocument()
  })
})
