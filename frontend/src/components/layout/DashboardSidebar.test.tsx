import { render, screen } from '@testing-library/react'
import { BrowserRouter, MemoryRouter } from 'react-router-dom'
import { describe, expect, it } from 'vitest'
import { DashboardSidebar } from './DashboardSidebar'

describe('DashboardSidebar', () => {
  it('renders application name and branding', () => {
    render(
      <BrowserRouter>
        <DashboardSidebar />
      </BrowserRouter>,
    )

    expect(screen.getByText('Data Analyst AI')).toBeInTheDocument()
    expect(screen.getByText('Agent workspace')).toBeInTheDocument()
  })

  it('renders all navigation items', () => {
    render(
      <BrowserRouter>
        <DashboardSidebar />
      </BrowserRouter>,
    )

    expect(screen.getByText('Dashboard')).toBeInTheDocument()
    expect(screen.getByText('My Datasets')).toBeInTheDocument()
    expect(screen.getByText('Upload Dataset')).toBeInTheDocument()
    expect(screen.getByText('AI Chat')).toBeInTheDocument()
    expect(screen.getByText('Conversations')).toBeInTheDocument()
  })

  it('highlights active navigation item on dashboard', () => {
    render(
      <MemoryRouter initialEntries={['/dashboard']}>
        <DashboardSidebar />
      </MemoryRouter>,
    )

    const dashboardLink = screen.getByText('Dashboard').closest('a')
    expect(dashboardLink).toHaveAttribute('aria-current', 'page')
    expect(dashboardLink).toHaveClass('bg-indigo-600')
  })

  it('highlights active navigation item on datasets page', () => {
    render(
      <MemoryRouter initialEntries={['/datasets']}>
        <DashboardSidebar />
      </MemoryRouter>,
    )

    const datasetsLink = screen.getByText('My Datasets').closest('a')
    expect(datasetsLink).toHaveAttribute('aria-current', 'page')
    expect(datasetsLink).toHaveClass('bg-indigo-600')
  })

  it('highlights active navigation item on chat page', () => {
    render(
      <MemoryRouter initialEntries={['/chat']}>
        <DashboardSidebar />
      </MemoryRouter>,
    )

    const chatLink = screen.getByText('AI Chat').closest('a')
    expect(chatLink).toHaveAttribute('aria-current', 'page')
  })

  it('renders getting started hint', () => {
    render(
      <BrowserRouter>
        <DashboardSidebar />
      </BrowserRouter>,
    )

    expect(screen.getByText('Just getting started?')).toBeInTheDocument()
    expect(
      screen.getByText('Add a dataset to begin exploring your data.'),
    ).toBeInTheDocument()
  })

  it('links to correct paths', () => {
    render(
      <BrowserRouter>
        <DashboardSidebar />
      </BrowserRouter>,
    )

    expect(screen.getByText('Dashboard').closest('a')).toHaveAttribute('href', '/dashboard')
    expect(screen.getByText('My Datasets').closest('a')).toHaveAttribute('href', '/datasets')
    expect(screen.getByText('Upload Dataset').closest('a')).toHaveAttribute('href', '/upload')
    expect(screen.getByText('AI Chat').closest('a')).toHaveAttribute('href', '/chat')
    expect(screen.getByText('Conversations').closest('a')).toHaveAttribute('href', '/conversations')
  })
})
