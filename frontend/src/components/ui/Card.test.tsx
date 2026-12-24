import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Card } from './Card'

describe('Card', () => {
  it('renders children correctly', () => {
    render(<Card>Card content</Card>)
    expect(screen.getByText('Card content')).toBeInTheDocument()
  })

  it('renders standard variant by default', () => {
    const { container } = render(<Card>Standard</Card>)
    const card = container.firstChild as HTMLElement
    expect(card).toHaveClass('border-slate-200')
    expect(card).not.toHaveClass('shadow-sm')
  })

  it('renders elevated variant with shadow', () => {
    const { container } = render(<Card variant="elevated">Elevated</Card>)
    const card = container.firstChild as HTMLElement
    expect(card).toHaveClass('shadow-sm')
  })

  it('renders interactive variant with hover styles', () => {
    const { container } = render(<Card variant="interactive">Interactive</Card>)
    const card = container.firstChild as HTMLElement
    expect(card).toHaveClass('hover:border-slate-300')
    expect(card).toHaveClass('cursor-pointer')
  })

  it('accepts custom className', () => {
    const { container } = render(<Card className="custom-class">Custom</Card>)
    const card = container.firstChild as HTMLElement
    expect(card).toHaveClass('custom-class')
  })

  it('forwards other HTML div attributes', () => {
    const { container } = render(
      <Card data-testid="test-card" role="article">
        Content
      </Card>,
    )
    const card = container.firstChild as HTMLElement
    expect(card).toHaveAttribute('data-testid', 'test-card')
    expect(card).toHaveAttribute('role', 'article')
  })

  it('applies rounded corners', () => {
    const { container } = render(<Card>Content</Card>)
    const card = container.firstChild as HTMLElement
    expect(card).toHaveClass('rounded-xl')
  })
})
