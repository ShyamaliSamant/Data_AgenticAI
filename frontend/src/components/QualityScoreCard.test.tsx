import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { QualityScoreCard } from './QualityScoreCard'
import type { DataQualityScore } from '../utils/dataQualityScore'

describe('QualityScoreCard', () => {
  it('renders grade A with correct styling', () => {
    const qualityScore: DataQualityScore = {
      score: 95.5,
      grade: 'A',
      completenessPercentage: 98.0,
      duplicatePercentage: 1.0,
      issues: [],
    }

    const { container } = render(<QualityScoreCard qualityScore={qualityScore} />)

    expect(screen.getByText('A')).toBeInTheDocument()
    expect(screen.getByText('96/100')).toBeInTheDocument()
    expect(screen.getByText('98.0%')).toBeInTheDocument()
    expect(screen.getByText('1.0%')).toBeInTheDocument()

    const gradeElement = container.querySelector('.text-emerald-600')
    expect(gradeElement).toBeInTheDocument()
  })

  it('displays completeness with progress bar', () => {
    const qualityScore: DataQualityScore = {
      score: 85,
      grade: 'B',
      completenessPercentage: 90.5,
      duplicatePercentage: 0,
      issues: [],
    }

    render(<QualityScoreCard qualityScore={qualityScore} />)

    expect(screen.getByText('90.5%')).toBeInTheDocument()
    expect(screen.getByText('Percentage of cells with values')).toBeInTheDocument()
  })

  it('displays duplicate percentage with progress bar', () => {
    const qualityScore: DataQualityScore = {
      score: 70,
      grade: 'C',
      completenessPercentage: 85,
      duplicatePercentage: 15.3,
      issues: [{ type: 'duplicates', severity: 'high', message: 'High duplicates' }],
    }

    render(<QualityScoreCard qualityScore={qualityScore} />)

    expect(screen.getByText('15.3%')).toBeInTheDocument()
    expect(screen.getByText('Percentage of duplicate rows')).toBeInTheDocument()
  })

  it('displays issue count with warning badge when issues exist', () => {
    const qualityScore: DataQualityScore = {
      score: 75,
      grade: 'C',
      completenessPercentage: 80,
      duplicatePercentage: 5,
      issues: [
        { type: 'missing_values', severity: 'low', message: 'Some missing' },
        { type: 'duplicates', severity: 'low', message: 'Some duplicates' },
      ],
    }

    render(<QualityScoreCard qualityScore={qualityScore} />)

    expect(screen.getByText('2 issues detected')).toBeInTheDocument()
  })

  it('displays issue count with success badge when no issues', () => {
    const qualityScore: DataQualityScore = {
      score: 100,
      grade: 'A',
      completenessPercentage: 100,
      duplicatePercentage: 0,
      issues: [],
    }

    render(<QualityScoreCard qualityScore={qualityScore} />)

    expect(screen.getByText('0 issues detected')).toBeInTheDocument()
  })

  it('displays disclaimer about score being non-standard', () => {
    const qualityScore: DataQualityScore = {
      score: 90,
      grade: 'A',
      completenessPercentage: 95,
      duplicatePercentage: 0,
      issues: [],
    }

    render(<QualityScoreCard qualityScore={qualityScore} />)

    expect(
      screen.getByText(/not an industry-standard data quality measurement/i),
    ).toBeInTheDocument()
  })

  it('renders all grades with correct colors', () => {
    const grades: Array<{ grade: 'A' | 'B' | 'C' | 'D' | 'F'; expectedClass: string }> = [
      { grade: 'A', expectedClass: 'text-emerald-600' },
      { grade: 'B', expectedClass: 'text-sky-600' },
      { grade: 'C', expectedClass: 'text-amber-600' },
      { grade: 'D', expectedClass: 'text-orange-600' },
      { grade: 'F', expectedClass: 'text-rose-600' },
    ]

    grades.forEach(({ grade, expectedClass }) => {
      const qualityScore: DataQualityScore = {
        score: 50,
        grade,
        completenessPercentage: 50,
        duplicatePercentage: 0,
        issues: [],
      }

      const { container } = render(<QualityScoreCard qualityScore={qualityScore} />)
      const gradeElement = container.querySelector(`.${expectedClass}`)
      expect(gradeElement).toBeInTheDocument()
    })
  })
})
