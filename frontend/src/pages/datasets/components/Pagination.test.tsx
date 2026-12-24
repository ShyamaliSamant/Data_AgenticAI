import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import { Pagination } from './Pagination'

describe('Pagination', () => {
  it('does not render when totalPages is 1', () => {
    const onPageChange = vi.fn()
    const { container } = render(
      <Pagination currentPage={1} onPageChange={onPageChange} totalPages={1} />,
    )

    expect(container).toBeEmptyDOMElement()
  })

  it('does not render when totalPages is 0', () => {
    const onPageChange = vi.fn()
    const { container } = render(
      <Pagination currentPage={1} onPageChange={onPageChange} totalPages={0} />,
    )

    expect(container).toBeEmptyDOMElement()
  })

  it('renders page numbers correctly', () => {
    const onPageChange = vi.fn()
    render(<Pagination currentPage={1} onPageChange={onPageChange} totalPages={3} />)

    expect(screen.getByLabelText('Page 1')).toBeInTheDocument()
    expect(screen.getByLabelText('Page 2')).toBeInTheDocument()
    expect(screen.getByLabelText('Page 3')).toBeInTheDocument()
  })

  it('highlights current page', () => {
    const onPageChange = vi.fn()
    render(<Pagination currentPage={3} onPageChange={onPageChange} totalPages={5} />)

    const page3Button = screen.getByLabelText('Page 3')
    expect(page3Button).toHaveClass('bg-indigo-600')
    expect(page3Button).toHaveClass('text-white')
    expect(page3Button).toHaveAttribute('aria-current', 'page')
  })

  it('disables Previous button on first page', () => {
    const onPageChange = vi.fn()
    render(<Pagination currentPage={1} onPageChange={onPageChange} totalPages={5} />)

    const prevButton = screen.getByLabelText('Previous page')
    expect(prevButton).toBeDisabled()
  })

  it('disables Next button on last page', () => {
    const onPageChange = vi.fn()
    render(<Pagination currentPage={5} onPageChange={onPageChange} totalPages={5} />)

    const nextButton = screen.getByLabelText('Next page')
    expect(nextButton).toBeDisabled()
  })

  it('calls onPageChange when Previous is clicked', async () => {
    const onPageChange = vi.fn()
    const user = userEvent.setup()
    render(<Pagination currentPage={3} onPageChange={onPageChange} totalPages={5} />)

    await user.click(screen.getByLabelText('Previous page'))

    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('calls onPageChange when Next is clicked', async () => {
    const onPageChange = vi.fn()
    const user = userEvent.setup()
    render(<Pagination currentPage={3} onPageChange={onPageChange} totalPages={5} />)

    await user.click(screen.getByLabelText('Next page'))

    expect(onPageChange).toHaveBeenCalledWith(4)
  })

  it('calls onPageChange when page number is clicked', async () => {
    const onPageChange = vi.fn()
    const user = userEvent.setup()
    render(<Pagination currentPage={1} onPageChange={onPageChange} totalPages={3} />)

    await user.click(screen.getByLabelText('Page 2'))

    expect(onPageChange).toHaveBeenCalledWith(2)
  })

  it('shows ellipsis for large page counts', () => {
    const onPageChange = vi.fn()
    render(<Pagination currentPage={5} onPageChange={onPageChange} totalPages={10} />)

    // Should have page 1, ellipsis, pages 4-6, ellipsis, page 10
    expect(screen.getByLabelText('Page 1')).toBeInTheDocument()
    expect(screen.getByLabelText('Page 10')).toBeInTheDocument()
    expect(screen.getAllByText('...')).toHaveLength(2)
  })

  it('does not call onPageChange when disabled Previous is clicked', async () => {
    const onPageChange = vi.fn()
    const user = userEvent.setup()
    render(<Pagination currentPage={1} onPageChange={onPageChange} totalPages={5} />)

    await user.click(screen.getByLabelText('Previous page'))

    expect(onPageChange).not.toHaveBeenCalled()
  })

  it('does not call onPageChange when disabled Next is clicked', async () => {
    const onPageChange = vi.fn()
    const user = userEvent.setup()
    render(<Pagination currentPage={5} onPageChange={onPageChange} totalPages={5} />)

    await user.click(screen.getByLabelText('Next page'))

    expect(onPageChange).not.toHaveBeenCalled()
  })
})
