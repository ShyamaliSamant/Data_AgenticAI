import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Badge } from './Badge'

describe('Badge', () => {
  it('renders children correctly', () => {
    render(<Badge>Badge text</Badge>)
    expect(screen.getByText('Badge text')).toBeInTheDocument()
  })

  it('renders neutral variant by default', () => {
    const { container } = render(<Badge>Neutral</Badge>)
    const badge = container.firstChild as HTMLElement
    expect(badge).toHaveClass('bg-slate-100')
    expect(badge).toHaveClass('text-slate-700')
  })

  it('renders success variant', () => {
    const { container } = render(<Badge variant="success">Success</Badge>)
    const badge = container.firstChild as HTMLElement
    expect(badge).toHaveClass('bg-emerald-50')
    expect(badge).toHaveClass('text-emerald-800')
  })

  it('renders warning variant', () => {
    const { container } = render(<Badge variant="warning">Warning</Badge>)
    const badge = container.firstChild as HTMLElement
    expect(badge).toHaveClass('bg-amber-50')
    expect(badge).toHaveClass('text-amber-800')
  })

  it('renders error variant', () => {
    const { container } = render(<Badge variant="error">Error</Badge>)
    const badge = container.firstChild as HTMLElement
    expect(badge).toHaveClass('bg-rose-50')
    expect(badge).toHaveClass('text-rose-800')
  })

  it('renders info variant', () => {
    const { container } = render(<Badge variant="info">Info</Badge>)
    const badge = container.firstChild as HTMLElement
    expect(badge).toHaveClass('bg-sky-50')
    expect(badge).toHaveClass('text-sky-800')
  })

  it('renders primary variant', () => {
    const { container } = render(<Badge variant="primary">Primary</Badge>)
    const badge = container.firstChild as HTMLElement
    expect(badge).toHaveClass('bg-indigo-50')
    expect(badge).toHaveClass('text-indigo-700')
  })

  it('accepts custom className', () => {
    const { container } = render(<Badge className="custom-class">Custom</Badge>)
    const badge = container.firstChild as HTMLElement
    expect(badge).toHaveClass('custom-class')
  })

  it('renders as inline-flex with rounded-full', () => {
    const { container } = render(<Badge>Badge</Badge>)
    const badge = container.firstChild as HTMLElement
    expect(badge).toHaveClass('inline-flex')
    expect(badge).toHaveClass('rounded-full')
  })

  it('forwards other HTML span attributes', () => {
    const { container } = render(
      <Badge data-testid="test-badge" title="Test badge">
        Badge
      </Badge>,
    )
    const badge = container.firstChild as HTMLElement
    expect(badge).toHaveAttribute('data-testid', 'test-badge')
    expect(badge).toHaveAttribute('title', 'Test badge')
  })
})
