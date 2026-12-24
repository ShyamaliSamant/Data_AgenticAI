import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { EmptyState } from './EmptyState'

describe('EmptyState', () => {
  it('renders title', () => {
    render(<EmptyState title="No data found" />)
    expect(screen.getByText('No data found')).toBeInTheDocument()
  })

  it('renders description when provided', () => {
    render(
      <EmptyState
        description="Upload a dataset to get started"
        title="No datasets"
      />,
    )
    expect(screen.getByText('Upload a dataset to get started')).toBeInTheDocument()
  })

  it('does not render description when not provided', () => {
    const { container } = render(<EmptyState title="Empty" />)
    const descriptions = container.querySelectorAll('p')
    expect(descriptions.length).toBe(0)
  })

  it('renders icon when provided', () => {
    const icon = (
      <svg data-testid="custom-icon">
        <circle cx="12" cy="12" r="10" />
      </svg>
    )
    render(<EmptyState icon={icon} title="Empty" />)
    expect(screen.getByTestId('custom-icon')).toBeInTheDocument()
  })

  it('does not render icon container when icon not provided', () => {
    const { container } = render(<EmptyState title="Empty" />)
    const iconContainer = container.querySelector('.size-12')
    expect(iconContainer).not.toBeInTheDocument()
  })

  it('renders action when provided', () => {
    const action = <button type="button">Upload file</button>
    render(<EmptyState action={action} title="Empty" />)
    expect(screen.getByRole('button', { name: 'Upload file' })).toBeInTheDocument()
  })

  it('does not render action container when action not provided', () => {
    const { container } = render(<EmptyState title="Empty" />)
    const buttons = container.querySelectorAll('button')
    expect(buttons.length).toBe(0)
  })

  it('accepts custom className', () => {
    const { container } = render(<EmptyState className="custom-class" title="Empty" />)
    const wrapper = container.firstChild as HTMLElement
    expect(wrapper).toHaveClass('custom-class')
  })

  it('renders with centered text alignment', () => {
    const { container } = render(<EmptyState title="Empty" />)
    const wrapper = container.firstChild as HTMLElement
    expect(wrapper).toHaveClass('text-center')
  })

  it('renders complete empty state with all props', () => {
    const icon = <svg data-testid="icon" />
    const action = <button type="button">Action</button>

    render(
      <EmptyState
        action={action}
        description="Description text"
        icon={icon}
        title="Title text"
      />,
    )

    expect(screen.getByTestId('icon')).toBeInTheDocument()
    expect(screen.getByText('Title text')).toBeInTheDocument()
    expect(screen.getByText('Description text')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Action' })).toBeInTheDocument()
  })
})
