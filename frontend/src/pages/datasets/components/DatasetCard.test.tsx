import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it, vi } from 'vitest'
import type { DatasetSummary } from '../../../services/api'
import { DatasetCard } from './DatasetCard'

const mockDataset: DatasetSummary = {
  upload_id: '123e4567-e89b-12d3-a456-426614174000',
  filename: 'sales_data.csv',
  file_type: 'csv',
  size_bytes: 2048,
  created_at: '2024-01-15T10:30:00Z',
}

describe('DatasetCard', () => {
  it('renders dataset information correctly', () => {
    const onSelect = vi.fn()
    render(<DatasetCard dataset={mockDataset} onSelect={onSelect} />)

    expect(screen.getByText('sales_data.csv')).toBeInTheDocument()
    expect(screen.getByText('CSV')).toBeInTheDocument()
    expect(screen.getByText('2.0 KB')).toBeInTheDocument()
  })

  it('displays CSV badge with info variant', () => {
    const onSelect = vi.fn()
    render(<DatasetCard dataset={mockDataset} onSelect={onSelect} />)

    const badge = screen.getByText('CSV')
    expect(badge).toHaveClass('bg-sky-50')
    expect(badge).toHaveClass('text-sky-800')
  })

  it('displays XLSX badge with success variant', () => {
    const onSelect = vi.fn()
    const xlsxDataset: DatasetSummary = {
      ...mockDataset,
      file_type: 'xlsx',
      filename: 'report.xlsx',
    }
    render(<DatasetCard dataset={xlsxDataset} onSelect={onSelect} />)

    const badge = screen.getByText('XLSX')
    expect(badge).toHaveClass('bg-emerald-50')
    expect(badge).toHaveClass('text-emerald-800')
  })

  it('calls onSelect when clicked', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(<DatasetCard dataset={mockDataset} onSelect={onSelect} />)

    await user.click(screen.getByRole('button'))

    expect(onSelect).toHaveBeenCalledWith(mockDataset.upload_id)
    expect(onSelect).toHaveBeenCalledTimes(1)
  })

  it('calls onSelect when Enter key is pressed', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(<DatasetCard dataset={mockDataset} onSelect={onSelect} />)

    const card = screen.getByRole('button')
    card.focus()
    await user.keyboard('{Enter}')

    expect(onSelect).toHaveBeenCalledWith(mockDataset.upload_id)
  })

  it('calls onSelect when Space key is pressed', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    render(<DatasetCard dataset={mockDataset} onSelect={onSelect} />)

    const card = screen.getByRole('button')
    card.focus()
    await user.keyboard(' ')

    expect(onSelect).toHaveBeenCalledWith(mockDataset.upload_id)
  })

  it('truncates long filenames', () => {
    const onSelect = vi.fn()
    const longFilename = 'very_long_filename_that_should_be_truncated_in_the_ui.csv'
    const datasetWithLongName: DatasetSummary = {
      ...mockDataset,
      filename: longFilename,
    }
    render(<DatasetCard dataset={datasetWithLongName} onSelect={onSelect} />)

    const heading = screen.getByText(longFilename)
    expect(heading).toHaveClass('truncate')
    expect(heading).toHaveAttribute('title', longFilename)
  })

  it('is keyboard accessible', () => {
    const onSelect = vi.fn()
    render(<DatasetCard dataset={mockDataset} onSelect={onSelect} />)

    const card = screen.getByRole('button')
    expect(card).toHaveAttribute('tabIndex', '0')
  })
})
