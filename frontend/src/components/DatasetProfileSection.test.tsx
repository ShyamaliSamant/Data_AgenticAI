import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import { DatasetProfileSection } from './DatasetProfileSection'
import type { DatasetProfileResponse, DatasetUploadResponse } from '../services/api'

describe('DatasetProfileSection', () => {
  const mockUploadedDataset: DatasetUploadResponse = {
    upload_id: '123e4567-e89b-12d3-a456-426614174000',
    filename: 'test-dataset.csv',
    file_type: 'csv',
    size_bytes: 1024,
    status: 'uploaded',
  }

  const mockProfile: DatasetProfileResponse = {
    upload_id: '123e4567-e89b-12d3-a456-426614174000',
    filename: 'test-dataset.csv',
    file_type: 'csv',
    shape: { rows: 100, columns: 5 },
    preview: [
      { id: 1, name: 'Alice', age: 30, city: 'NYC', score: 85.5 },
      { id: 2, name: 'Bob', age: null, city: 'LA', score: 90.0 },
    ],
    columns: [
      {
        name: 'id',
        dtype: 'int64',
        missing_count: 0,
        missing_percentage: 0,
        unique_count: 100,
        category: 'numeric',
      },
      {
        name: 'name',
        dtype: 'object',
        missing_count: 0,
        missing_percentage: 0,
        unique_count: 100,
        category: 'categorical',
      },
      {
        name: 'age',
        dtype: 'float64',
        missing_count: 1,
        missing_percentage: 1.0,
        unique_count: 50,
        category: 'numeric',
      },
      {
        name: 'city',
        dtype: 'object',
        missing_count: 0,
        missing_percentage: 0,
        unique_count: 10,
        category: 'categorical',
      },
      {
        name: 'score',
        dtype: 'float64',
        missing_count: 0,
        missing_percentage: 0,
        unique_count: 75,
        category: 'numeric',
      },
    ],
    quality: {
      total_missing_values: 1,
      duplicate_rows: 0,
      duplicate_percentage: 0,
    },
    numeric_columns: ['id', 'age', 'score'],
    categorical_columns: ['name', 'city'],
  }

  it('renders dataset name and file type', () => {
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    expect(screen.getByText('test-dataset.csv')).toBeInTheDocument()
    expect(screen.getByText('CSV dataset')).toBeInTheDocument()
  })

  it('renders stat cards with correct values', () => {
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    // Check for unique stat card labels
    expect(screen.getByText('Rows')).toBeInTheDocument()
    expect(screen.getByText('Duplicate rows')).toBeInTheDocument()
    expect(screen.getByText('Columns with missing')).toBeInTheDocument()
    expect(screen.getByText('Rows in this dataset')).toBeInTheDocument()
  })

  it('renders column table with data type icons', () => {
    const { container } = render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    // Check column names are present (using getAllByText since they appear in both tables)
    expect(screen.getAllByText('id').length).toBeGreaterThan(0)
    expect(screen.getAllByText('name').length).toBeGreaterThan(0)
    expect(screen.getAllByText('age').length).toBeGreaterThan(0)

    // Check data type icons are rendered (SVG elements)
    const svgs = container.querySelectorAll('svg')
    expect(svgs.length).toBeGreaterThan(0)
  })

  it('renders category badges', () => {
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    const numericBadges = screen.getAllByText('Numeric')
    const categoricalBadges = screen.getAllByText('Categorical')

    expect(numericBadges.length).toBe(3) // id, age, score
    expect(categoricalBadges.length).toBe(2) // name, city
  })

  it('renders data preview with row numbers', () => {
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    // Check row counter column header
    expect(screen.getByText('#')).toBeInTheDocument()

    // Check preview data values
    expect(screen.getByText('Alice')).toBeInTheDocument()
    expect(screen.getByText('Bob')).toBeInTheDocument()
    expect(screen.getByText('NYC')).toBeInTheDocument()
  })

  it('displays preview row count information', () => {
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    expect(screen.getByText(/Showing 2 of 100 rows/)).toBeInTheDocument()
  })

  it('shows loading state', () => {
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={true}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={null}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    expect(screen.getByText(/Loading dataset profile/)).toBeInTheDocument()
  })

  it('shows error state with retry button', () => {
    const onRetry = vi.fn()
    render(
      <DatasetProfileSection
        deleteError={null}
        error="Failed to load profile"
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={onRetry}
        profile={null}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    expect(screen.getByText('Failed to load profile')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Retry profile/i })).toBeInTheDocument()
  })

  it('renders delete button', () => {
    const onDelete = vi.fn()
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={onDelete}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    expect(screen.getByRole('button', { name: /Delete dataset/i })).toBeInTheDocument()
  })

  it('shows deleting state on delete button', () => {
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={true}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    expect(screen.getByText('Deletingâ€¦')).toBeInTheDocument()
  })

  it('displays delete error when present', () => {
    render(
      <DatasetProfileSection
        deleteError="Failed to delete dataset"
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    expect(screen.getByText('Failed to delete dataset')).toBeInTheDocument()
  })

  it('handles empty column list gracefully', () => {
    const emptyProfile = { ...mockProfile, columns: [], preview: [] }
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={emptyProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    expect(
      screen.getByText(/No column information is available/),
    ).toBeInTheDocument()
  })

  it('handles empty preview data gracefully', () => {
    const emptyPreviewProfile = { ...mockProfile, preview: [] }
    render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={emptyPreviewProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    expect(screen.getByText(/No preview rows are available/)).toBeInTheDocument()
  })

  it('renders sticky table headers with appropriate classes', () => {
    const { container } = render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    // Check for sticky header in columns table
    const columnTableHeader = container.querySelector(
      'table thead.sticky',
    )
    expect(columnTableHeader).toBeInTheDocument()
  })

  it('displays null values with italic styling in preview', () => {
    const { container } = render(
      <DatasetProfileSection
        deleteError={null}
        error={null}
        isDeleting={false}
        isLoading={false}
        onDelete={vi.fn()}
        onRetry={vi.fn()}
        profile={mockProfile}
        uploadedDataset={mockUploadedDataset}
      />,
    )

    // The age column has a null value in row 2
    const italicCells = container.querySelectorAll('td.italic')
    expect(italicCells.length).toBeGreaterThan(0)
  })
})
