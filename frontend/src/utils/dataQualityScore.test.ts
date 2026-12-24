import { describe, it, expect } from 'vitest'
import {
  calculateDataQualityScore,
  getGradeDescription,
  getGradeColor,
  getGradeBgColor,
} from './dataQualityScore'
import type { DatasetProfileResponse } from '../services/api'

function createMockProfile(overrides?: Partial<DatasetProfileResponse>): DatasetProfileResponse {
  return {
    upload_id: 'test-id',
    filename: 'test.csv',
    file_type: 'csv',
    shape: { rows: 100, columns: 5 },
    preview: [],
    columns: [
      {
        name: 'col1',
        dtype: 'int64',
        missing_count: 0,
        missing_percentage: 0,
        unique_count: 100,
        category: 'numeric',
      },
      {
        name: 'col2',
        dtype: 'object',
        missing_count: 10,
        missing_percentage: 10,
        unique_count: 90,
        category: 'categorical',
      },
    ],
    quality: {
      total_missing_values: 10,
      duplicate_rows: 0,
      duplicate_percentage: 0,
    },
    numeric_columns: ['col1'],
    categorical_columns: ['col2'],
    ...overrides,
  }
}

describe('calculateDataQualityScore', () => {
  it('calculates perfect score for complete dataset with no duplicates', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
      columns: [
        {
          name: 'col1',
          dtype: 'int64',
          missing_count: 0,
          missing_percentage: 0,
          unique_count: 100,
          category: 'numeric',
        },
      ],
    })

    const result = calculateDataQualityScore(profile)

    expect(result.score).toBe(100) // 100% completeness - 0 penalty = 100
    expect(result.grade).toBe('A')
    expect(result.completenessPercentage).toBe(100)
    expect(result.duplicatePercentage).toBe(0)
    expect(result.issues).toHaveLength(0)
  })

  it('assigns grade A for score >= 90', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 50, // 5% missing (95% complete)
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)
    expect(result.score).toBeGreaterThanOrEqual(90)
    expect(result.score).toBeLessThanOrEqual(100)
    expect(result.grade).toBe('A')
  })

  it('assigns grade B for score 80-89', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 150, // 15% missing (85% complete)
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)
    expect(result.score).toBeGreaterThanOrEqual(80)
    expect(result.score).toBeLessThan(90)
    expect(result.grade).toBe('B')
  })

  it('assigns grade C for score 70-79', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 250, // 25% missing (75% complete)
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)
    expect(result.score).toBeGreaterThanOrEqual(70)
    expect(result.score).toBeLessThan(80)
    expect(result.grade).toBe('C')
  })

  it('assigns grade D for score 60-69', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 350, // 35% missing (65% complete)
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)
    expect(result.score).toBeGreaterThanOrEqual(60)
    expect(result.score).toBeLessThan(70)
    expect(result.grade).toBe('D')
  })

  it('assigns grade F for score < 60', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 500, // 50% missing
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)
    expect(result.score).toBeLessThan(60)
    expect(result.grade).toBe('F')
  })

  it('applies duplicate penalty correctly', () => {
    const profileNoDuplicates = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const profileWithDuplicates = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 10,
        duplicate_percentage: 10,
      },
    })

    const scoreNoDuplicates = calculateDataQualityScore(profileNoDuplicates)
    const scoreWithDuplicates = calculateDataQualityScore(profileWithDuplicates)

    // Duplicate penalty is 2x percentage (10% * 2 = 20 points)
    expect(scoreNoDuplicates.score - scoreWithDuplicates.score).toBe(20)
  })

  it('caps duplicate penalty at 30 points', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 50,
        duplicate_percentage: 50, // Should only subtract 30 points max
      },
    })

    const result = calculateDataQualityScore(profile)

    // 100% completeness - 30 (capped penalty) = 70
    expect(result.score).toBe(70)
  })

  it('handles empty dataset with zero rows', () => {
    const profile = createMockProfile({
      shape: { rows: 0, columns: 5 },
      quality: {
        total_missing_values: 0,
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)

    expect(result.score).toBe(0)
    expect(result.grade).toBe('F')
    expect(result.completenessPercentage).toBe(0)
    expect(result.issues).toHaveLength(1)
    expect(result.issues[0].type).toBe('empty_dataset')
  })

  it('handles empty dataset with zero columns', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 0 },
      quality: {
        total_missing_values: 0,
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)

    expect(result.score).toBe(0)
    expect(result.grade).toBe('F')
    expect(result.issues[0].type).toBe('empty_dataset')
  })

  it('identifies high severity completeness issue', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 400, // 40% missing (60% complete)
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
      columns: [
        {
          name: 'problematic_col',
          dtype: 'object',
          missing_count: 400,
          missing_percentage: 40,
          unique_count: 50,
          category: 'categorical',
        },
      ],
    })

    const result = calculateDataQualityScore(profile)

    const completenessIssue = result.issues.find((i) => i.type === 'completeness')
    expect(completenessIssue).toBeDefined()
    expect(completenessIssue?.severity).toBe('high')
    expect(completenessIssue?.affectedColumns).toContain('problematic_col')
  })

  it('identifies medium severity completeness issue', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 150, // 15% missing (85% complete)
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)

    const completenessIssue = result.issues.find((i) => i.type === 'completeness')
    expect(completenessIssue).toBeDefined()
    expect(completenessIssue?.severity).toBe('medium')
  })

  it('identifies low severity missing values issue', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 50, // 5% missing (95% complete)
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
      columns: [
        {
          name: 'col1',
          dtype: 'int64',
          missing_count: 50,
          missing_percentage: 5,
          unique_count: 50,
          category: 'numeric',
        },
      ],
    })

    const result = calculateDataQualityScore(profile)

    const missingIssue = result.issues.find((i) => i.type === 'missing_values')
    expect(missingIssue).toBeDefined()
    expect(missingIssue?.severity).toBe('low')
  })

  it('identifies high severity duplicate issue', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 15,
        duplicate_percentage: 15,
      },
    })

    const result = calculateDataQualityScore(profile)

    const duplicateIssue = result.issues.find((i) => i.type === 'duplicates')
    expect(duplicateIssue).toBeDefined()
    expect(duplicateIssue?.severity).toBe('high')
  })

  it('identifies medium severity duplicate issue', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 7,
        duplicate_percentage: 7,
      },
    })

    const result = calculateDataQualityScore(profile)

    const duplicateIssue = result.issues.find((i) => i.type === 'duplicates')
    expect(duplicateIssue).toBeDefined()
    expect(duplicateIssue?.severity).toBe('medium')
  })

  it('identifies low severity duplicate issue', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 2,
        duplicate_percentage: 2,
      },
    })

    const result = calculateDataQualityScore(profile)

    const duplicateIssue = result.issues.find((i) => i.type === 'duplicates')
    expect(duplicateIssue).toBeDefined()
    expect(duplicateIssue?.severity).toBe('low')
  })

  it('limits affected columns to 5 in issues', () => {
    const columns = Array.from({ length: 10 }, (_, i) => ({
      name: `col${i}`,
      dtype: 'object',
      missing_count: 10,
      missing_percentage: 10,
      unique_count: 90,
      category: 'categorical' as const,
    }))

    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      columns,
      quality: {
        total_missing_values: 100,
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)
    const issue = result.issues.find((i) => i.affectedColumns)

    expect(issue?.affectedColumns).toBeDefined()
    expect(issue?.affectedColumns?.length).toBeLessThanOrEqual(5)
  })

  it('handles datasets with no issues', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
      columns: [
        {
          name: 'perfect_col',
          dtype: 'int64',
          missing_count: 0,
          missing_percentage: 0,
          unique_count: 100,
          category: 'numeric',
        },
      ],
    })

    const result = calculateDataQualityScore(profile)

    expect(result.issues).toHaveLength(0)
  })

  it('never produces NaN or Infinity', () => {
    const edgeCases = [
      { rows: 0, columns: 0 },
      { rows: 1, columns: 1 },
      { rows: 100000, columns: 200 },
    ]

    edgeCases.forEach(({ rows, columns }) => {
      const profile = createMockProfile({
        shape: { rows, columns },
        quality: {
          total_missing_values: 0,
          duplicate_rows: 0,
          duplicate_percentage: 0,
        },
      })

      const result = calculateDataQualityScore(profile)

      expect(Number.isFinite(result.score)).toBe(true)
      expect(Number.isFinite(result.completenessPercentage)).toBe(true)
      expect(Number.isNaN(result.score)).toBe(false)
      expect(Number.isNaN(result.completenessPercentage)).toBe(false)
    })
  })

  it('calculates correct score for 100% completeness with 20% duplicates', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 0,
        duplicate_rows: 20,
        duplicate_percentage: 20,
      },
    })

    const result = calculateDataQualityScore(profile)

    // Formula: 100% - min(30, 20 * 2) = 100 - 30 = 70
    expect(result.score).toBe(70)
    expect(result.grade).toBe('C')
    expect(result.completenessPercentage).toBe(100)
    expect(result.duplicatePercentage).toBe(20)
  })

  it('handles NaN duplicate percentage safely', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 0,
        duplicate_percentage: NaN,
      },
    })

    const result = calculateDataQualityScore(profile)

    expect(Number.isFinite(result.score)).toBe(true)
    expect(Number.isFinite(result.duplicatePercentage)).toBe(true)
    expect(result.score).toBe(100) // No penalty applied
    expect(result.duplicatePercentage).toBe(0)
  })

  it('handles Infinity duplicate percentage safely', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 0,
        duplicate_percentage: Infinity,
      },
    })

    const result = calculateDataQualityScore(profile)

    expect(Number.isFinite(result.score)).toBe(true)
    expect(Number.isFinite(result.duplicatePercentage)).toBe(true)
    expect(result.score).toBe(100) // Infinity treated as 0
    expect(result.duplicatePercentage).toBe(0)
  })

  it('handles negative duplicate percentage safely', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 0,
        duplicate_percentage: -10,
      },
    })

    const result = calculateDataQualityScore(profile)

    expect(result.score).toBe(100)
    expect(result.duplicatePercentage).toBe(0) // Negative treated as 0
  })

  it('handles NaN missing value count safely', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: NaN,
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)

    expect(result.score).toBe(0)
    expect(result.grade).toBe('F')
    expect(result.issues.length).toBeGreaterThan(0)
    expect(result.issues[0].message).toContain('invalid missing value count')
  })

  it('handles invalid dimensions safely', () => {
    const invalidDimensions = [
      { rows: NaN, columns: 10 },
      { rows: 100, columns: Infinity },
      { rows: -1, columns: 10 },
      { rows: 100, columns: -5 },
    ]

    invalidDimensions.forEach((shape) => {
      const profile = createMockProfile({
        shape,
        quality: {
          total_missing_values: 0,
          duplicate_rows: 0,
          duplicate_percentage: 0,
        },
      })

      const result = calculateDataQualityScore(profile)

      expect(result.score).toBe(0)
      expect(result.grade).toBe('F')
      expect(result.issues[0].message).toContain('invalid dimensions')
    })
  })

  it('caps duplicate percentage above 100 at 100', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 500,
        duplicate_percentage: 500, // Invalid but should be handled
      },
    })

    const result = calculateDataQualityScore(profile)

    expect(result.duplicatePercentage).toBe(100)
    expect(Number.isFinite(result.score)).toBe(true)
    expect(result.score).toBeGreaterThanOrEqual(0)
  })

  it('ensures score never exceeds 100', () => {
    const profile = createMockProfile({
      quality: {
        total_missing_values: 0,
        duplicate_rows: 0,
        duplicate_percentage: 0,
      },
    })

    const result = calculateDataQualityScore(profile)

    expect(result.score).toBeLessThanOrEqual(100)
  })

  it('ensures score never goes below 0', () => {
    const profile = createMockProfile({
      shape: { rows: 100, columns: 10 },
      quality: {
        total_missing_values: 1000, // All cells missing
        duplicate_rows: 50,
        duplicate_percentage: 50,
      },
    })

    const result = calculateDataQualityScore(profile)

    expect(result.score).toBeGreaterThanOrEqual(0)
  })
})

describe('getGradeDescription', () => {
  it('returns correct descriptions for all grades', () => {
    expect(getGradeDescription('A')).toBe('Excellent data quality')
    expect(getGradeDescription('B')).toBe('Good data quality')
    expect(getGradeDescription('C')).toBe('Fair data quality')
    expect(getGradeDescription('D')).toBe('Poor data quality')
    expect(getGradeDescription('F')).toBe('Failing data quality')
  })
})

describe('getGradeColor', () => {
  it('returns correct color classes for all grades', () => {
    expect(getGradeColor('A')).toBe('text-emerald-600')
    expect(getGradeColor('B')).toBe('text-sky-600')
    expect(getGradeColor('C')).toBe('text-amber-600')
    expect(getGradeColor('D')).toBe('text-orange-600')
    expect(getGradeColor('F')).toBe('text-rose-600')
  })
})

describe('getGradeBgColor', () => {
  it('returns correct background color classes for all grades', () => {
    expect(getGradeBgColor('A')).toBe('bg-emerald-50')
    expect(getGradeBgColor('B')).toBe('bg-sky-50')
    expect(getGradeBgColor('C')).toBe('bg-amber-50')
    expect(getGradeBgColor('D')).toBe('bg-orange-50')
    expect(getGradeBgColor('F')).toBe('bg-rose-50')
  })
})
