import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { LoadingSpinner } from './LoadingSpinner'

describe('LoadingSpinner', () => {
  it('renders with default label', () => {
    render(<LoadingSpinner />)
    expect(screen.getByRole('status')).toBeInTheDocument()
    expect(screen.getByLabelText('Loading')).toBeInTheDocument()
  })

  it('renders with custom label', () => {
    render(<LoadingSpinner label="Processing data" />)
    expect(screen.getByLabelText('Processing data')).toBeInTheDocument()
  })

  it('has aria-live for accessibility', () => {
    render(<LoadingSpinner />)
    const status = screen.getByRole('status')
    expect(status).toHaveAttribute('aria-live', 'polite')
  })

  it('renders small size', () => {
    const { container } = render(<LoadingSpinner size="sm" />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('size-4')
  })

  it('renders medium size by default', () => {
    const { container } = render(<LoadingSpinner />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('size-5')
  })

  it('renders large size', () => {
    const { container } = render(<LoadingSpinner size="lg" />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('size-6')
  })

  it('has spin animation', () => {
    const { container } = render(<LoadingSpinner />)
    const svg = container.querySelector('svg')
    expect(svg).toHaveClass('animate-spin')
  })

  it('accepts custom className', () => {
    render(<LoadingSpinner className="custom-class" />)
    expect(screen.getByRole('status')).toHaveClass('custom-class')
  })

  it('hides label text visually but keeps it for screen readers', () => {
    render(<LoadingSpinner label="Custom loading" />)
    const hiddenLabel = screen.getByText('Custom loading')
    expect(hiddenLabel).toHaveClass('sr-only')
  })

  it('forwards other HTML div attributes', () => {
    render(<LoadingSpinner data-testid="test-spinner" />)
    expect(screen.getByTestId('test-spinner')).toBeInTheDocument()
  })
})
