import { render, screen } from '@testing-library/react'
import { BrowserRouter } from 'react-router-dom'
import { describe, expect, it, vi } from 'vitest'
import { AuthProvider } from '../../auth/AuthContext'
import { ThemeProvider } from '../../contexts/ThemeContext'
import { DashboardLayout } from './DashboardLayout'

vi.mock('../BackendStatus', () => ({
  BackendStatus: () => <div data-testid="backend-status">Backend Status</div>,
}))

function TestWrapper({ children }: { children: React.ReactNode }) {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>{children}</AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  )
}

describe('DashboardLayout', () => {
  it('renders children content', () => {
    render(
      <TestWrapper>
        <DashboardLayout>
          <div>Test Content</div>
        </DashboardLayout>
      </TestWrapper>,
    )

    expect(screen.getByText('Test Content')).toBeInTheDocument()
  })

  it('renders with custom page title', () => {
    render(
      <TestWrapper>
        <DashboardLayout pageTitle="Custom Page">
          <div>Content</div>
        </DashboardLayout>
      </TestWrapper>,
    )

    expect(screen.getByText('Custom Page')).toBeInTheDocument()
  })

  it('renders with custom page subtitle', () => {
    render(
      <TestWrapper>
        <DashboardLayout pageSubtitle="Custom Subtitle">
          <div>Content</div>
        </DashboardLayout>
      </TestWrapper>,
    )

    expect(screen.getByText('Custom Subtitle')).toBeInTheDocument()
  })

  it('renders sidebar navigation', () => {
    render(
      <TestWrapper>
        <DashboardLayout>
          <div>Content</div>
        </DashboardLayout>
      </TestWrapper>,
    )

    expect(screen.getByText('Data Analyst AI')).toBeInTheDocument()
    expect(screen.getByText('Dashboard')).toBeInTheDocument()
    expect(screen.getByText('My Datasets')).toBeInTheDocument()
  })

  it('renders header with default title', () => {
    render(
      <TestWrapper>
        <DashboardLayout>
          <div>Content</div>
        </DashboardLayout>
      </TestWrapper>,
    )

    expect(screen.getByRole('heading', { name: 'AI Data Analyst' })).toBeInTheDocument()
    expect(screen.getAllByText('Workspace').length).toBeGreaterThan(0)
  })
})
