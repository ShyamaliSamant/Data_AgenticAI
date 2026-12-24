import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { MissingValueChart } from './MissingValueChart'
import type { DatasetColumnProfile } from '../services/api'

describe('MissingValueChart', () => {
  const createColumn = (
    name: string,
    missingCount: number,
    missingPercentage: number,
  ): DatasetColumnProfile => ({
    name,
    dtype: 'object',
    missing_count: missingCount,
    missing_percentage: missingPercentage,
    unique_count: 100,
    category: 'categorical',
  })

  it('displays empty state when no columns have missing values', () => {
    const columns = [
      createColumn('col1', 0, 0),
      createColumn('col2', 0, 0),
    ]

    render(<MissingValueChart columns={columns} />)

    expect(screen.getByText('No Missing Values')).toBeInTheDocument()
    expect(
      screen.getByText('All columns in this dataset contain complete data'),
    ).toBeInTheDocument()
  })

  it('displays chart for columns with missing values', () => {
    const columns = [
      createColumn('col1', 10, 10),
      createColumn('col2', 5, 5),
      createColumn('col3', 0, 0),
    ]

    render(<MissingValueChart columns={columns} />)

    expect(screen.getByText('Missing Values by Column')).toBeInTheDocument()
    expect(screen.getByText('col1')).toBeInTheDocument()
    expect(screen.getByText('col2')).toBeInTheDocument()
    expect(screen.queryByText('col3')).not.toBeInTheDocument() // No missing values
  })

  it('sorts columns by missing percentage descending', () => {
    const columns = [
      createColumn('low', 5, 5),
      createColumn('high', 50, 50),
      createColumn('medium', 20, 20),
    ]

    const { container } = render(<MissingValueChart columns={columns} />)

    const columnNames = Array.from(container.querySelectorAll('.truncate')).map(
      (el) => el.textContent,
    )

    expect(columnNames[0]).toBe('high')
    expect(columnNames[1]).toBe('medium')
    expect(columnNames[2]).toBe('low')
  })

  it('limits displayed columns to maxColumnsToShow', () => {
    const columns = Array.from({ length: 15 }, (_, i) =>
      createColumn(`col${i}`, 10, 10),
    )

    render(<MissingValueChart columns={columns} maxColumnsToShow={5} />)

    const displayedColumns = screen.getAllByText(/col\d+/)
    expect(displayedColumns.length).toBe(5)
    expect(screen.getByText(/Showing top 5 of 15 columns/)).toBeInTheDocument()
  })

  it('displays missing count and percentage for each column', () => {
    const columns = [createColumn('test_col', 25, 25.5)]

    render(<MissingValueChart columns={columns} />)

    expect(screen.getByText('25 missing')).toBeInTheDocument()
    expect(screen.getByText('25.5%')).toBeInTheDocument()
  })

  it('applies critical color for >= 50% missing', () => {
    const columns = [createColumn('critical', 50, 50)]

    const { container } = render(<MissingValueChart columns={columns} />)

    const bar = container.querySelector('.bg-rose-500')
    expect(bar).toBeInTheDocument()
  })

  it('applies warning color for 20-50% missing', () => {
    const columns = [createColumn('warning', 30, 30)]

    const { container } = render(<MissingValueChart columns={columns} />)

    const bar = container.querySelector('.bg-amber-500')
    expect(bar).toBeInTheDocument()
  })

  it('applies normal color for < 20% missing', () => {
    const columns = [createColumn('normal', 10, 10)]

    const { container } = render(<MissingValueChart columns={columns} />)

    const bar = container.querySelector('.bg-sky-500')
    expect(bar).toBeInTheDocument()
  })

  it('displays legend for missing value severity', () => {
    const columns = [createColumn('col1', 10, 10)]

    render(<MissingValueChart columns={columns} />)

    expect(screen.getByText('<20% missing')).toBeInTheDocument()
    expect(screen.getByText('20-50% missing')).toBeInTheDocument()
    expect(screen.getByText('â‰¥50% missing')).toBeInTheDocument()
  })

  it('formats large missing counts with commas', () => {
    const columns = [createColumn('large', 1234567, 50)]

    render(<MissingValueChart columns={columns} />)

    expect(screen.getByText('1,234,567 missing')).toBeInTheDocument()
  })
})
