import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StatCard } from './StatCard'

describe('StatCard', () => {
  it('renders label, value, and description', () => {
    render(
      <StatCard
        description="Test description"
        icon="rows"
        label="Test Label"
        value="1,234"
      />,
    )

    expect(screen.getByText('Test Label')).toBeInTheDocument()
    expect(screen.getByText('1,234')).toBeInTheDocument()
    expect(screen.getByText('Test description')).toBeInTheDocument()
  })

  it('renders rows icon', () => {
    const { container } = render(
      <StatCard description="Rows" icon="rows" label="Rows" value="100" />,
    )
    const icon = container.querySelector('.bg-sky-50')
    expect(icon).toBeInTheDocument()
  })

  it('renders columns icon', () => {
    const { container } = render(
      <StatCard description="Columns" icon="columns" label="Columns" value="10" />,
    )
    const icon = container.querySelector('.bg-indigo-50')
    expect(icon).toBeInTheDocument()
  })

  it('renders duplicates icon', () => {
    const { container } = render(
      <StatCard
        description="Duplicates"
        icon="duplicates"
        label="Duplicates"
        value="5"
      />,
    )
    const icon = container.querySelector('.bg-amber-50')
    expect(icon).toBeInTheDocument()
  })

  it('renders missing icon', () => {
    const { container } = render(
      <StatCard description="Missing" icon="missing" label="Missing" value="0" />,
    )
    const icon = container.querySelector('.bg-emerald-50')
    expect(icon).toBeInTheDocument()
  })

  it('renders as article element', () => {
    const { container } = render(
      <StatCard description="Test" icon="rows" label="Test" value="123" />,
    )
    const article = container.querySelector('article')
    expect(article).toBeInTheDocument()
  })

  it('displays value with large font', () => {
    render(
      <StatCard description="Test" icon="rows" label="Test" value="999,999" />,
    )
    const value = screen.getByText('999,999')
    expect(value).toHaveClass('text-3xl')
  })

  it('displays label with medium font', () => {
    render(
      <StatCard description="Test" icon="rows" label="Test Label" value="123" />,
    )
    const label = screen.getByText('Test Label')
    expect(label).toHaveClass('text-sm')
  })

  it('displays description with small font', () => {
    render(
      <StatCard
        description="Test description text"
        icon="rows"
        label="Test"
        value="123"
      />,
    )
    const description = screen.getByText('Test description text')
    expect(description).toHaveClass('text-xs')
  })
})
