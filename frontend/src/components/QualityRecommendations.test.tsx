import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QualityRecommendations } from './QualityRecommendations'
import type { QualityIssue } from '../utils/dataQualityScore'

describe('QualityRecommendations', () => {
  it('displays success state when no issues', () => {
    render(<QualityRecommendations issues={[]} />)

    expect(screen.getByText('Great Data Quality!')).toBeInTheDocument()
    expect(
      screen.getByText('No major quality issues detected in this dataset'),
    ).toBeInTheDocument()
  })

  it('displays issue count in header', () => {
    const issues: QualityIssue[] = [
      { type: 'missing_values', severity: 'low', message: 'Some missing values' },
      { type: 'duplicates', severity: 'medium', message: 'Duplicate rows found' },
    ]

    render(<QualityRecommendations issues={issues} />)

    expect(screen.getByText('2 issues identified that may affect your analysis')).toBeInTheDocument()
  })

  it('displays high severity issue with correct styling', () => {
    const issues: QualityIssue[] = [
      {
        type: 'completeness',
        severity: 'high',
        message: 'Low data completeness',
      },
    ]

    const { container } = render(<QualityRecommendations issues={issues} />)

    expect(screen.getByText('High Priority')).toBeInTheDocument()
    expect(screen.getByText('Low data completeness')).toBeInTheDocument()

    const badge = container.querySelector('.border-rose-200')
    expect(badge).toBeInTheDocument()
  })

  it('displays medium severity issue with correct styling', () => {
    const issues: QualityIssue[] = [
      {
        type: 'duplicates',
        severity: 'medium',
        message: 'Moderate duplicates found',
      },
    ]

    const { container } = render(<QualityRecommendations issues={issues} />)

    expect(screen.getByText('Medium Priority')).toBeInTheDocument()

    const badge = container.querySelector('.border-amber-200')
    expect(badge).toBeInTheDocument()
  })

  it('displays low severity issue with correct styling', () => {
    const issues: QualityIssue[] = [
      {
        type: 'missing_values',
        severity: 'low',
        message: 'Few missing values',
      },
    ]

    const { container } = render(<QualityRecommendations issues={issues} />)

    expect(screen.getByText('Low Priority')).toBeInTheDocument()

    const badge = container.querySelector('.border-sky-200')
    expect(badge).toBeInTheDocument()
  })

  it('displays affected columns when provided', () => {
    const issues: QualityIssue[] = [
      {
        type: 'missing_values',
        severity: 'medium',
        message: 'Missing values detected',
        affectedColumns: ['age', 'income', 'city'],
      },
    ]

    render(<QualityRecommendations issues={issues} />)

    expect(screen.getByText('Affected columns:')).toBeInTheDocument()
    expect(screen.getByText('age')).toBeInTheDocument()
    expect(screen.getByText('income')).toBeInTheDocument()
    expect(screen.getByText('city')).toBeInTheDocument()
  })

  it('displays recommendation for missing values issue', () => {
    const issues: QualityIssue[] = [
      {
        type: 'missing_values',
        severity: 'low',
        message: 'Some missing values',
      },
    ]

    render(<QualityRecommendations issues={issues} />)

    expect(
      screen.getByText(/Consider imputing missing values/i),
    ).toBeInTheDocument()
  })

  it('displays recommendation for duplicates issue', () => {
    const issues: QualityIssue[] = [
      {
        type: 'duplicates',
        severity: 'high',
        message: 'Many duplicates',
      },
    ]

    render(<QualityRecommendations issues={issues} />)

    expect(
      screen.getByText(/Review and remove duplicate rows/i),
    ).toBeInTheDocument()
  })

  it('displays recommendation for empty dataset issue', () => {
    const issues: QualityIssue[] = [
      {
        type: 'empty_dataset',
        severity: 'high',
        message: 'Dataset is empty',
      },
    ]

    render(<QualityRecommendations issues={issues} />)

    expect(
      screen.getByText(/Upload a dataset with rows and columns/i),
    ).toBeInTheDocument()
  })

  it('displays recommendation for completeness issue', () => {
    const issues: QualityIssue[] = [
      {
        type: 'completeness',
        severity: 'high',
        message: 'Low completeness',
      },
    ]

    render(<QualityRecommendations issues={issues} />)

    expect(
      screen.getByText(/Consider imputing missing values/i),
    ).toBeInTheDocument()
  })

  it('renders multiple issues', () => {
    const issues: QualityIssue[] = [
      { type: 'missing_values', severity: 'low', message: 'Missing data' },
      { type: 'duplicates', severity: 'medium', message: 'Duplicate rows' },
      { type: 'completeness', severity: 'high', message: 'Low completeness' },
    ]

    render(<QualityRecommendations issues={issues} />)

    expect(screen.getByText('Missing data')).toBeInTheDocument()
    expect(screen.getByText('Duplicate rows')).toBeInTheDocument()
    expect(screen.getByText('Low completeness')).toBeInTheDocument()
  })

  it('displays type label with underscores replaced by spaces', () => {
    const issues: QualityIssue[] = [
      { type: 'missing_values', severity: 'low', message: 'Test' },
    ]

    render(<QualityRecommendations issues={issues} />)

    expect(screen.getByText('missing values')).toBeInTheDocument()
  })
})
