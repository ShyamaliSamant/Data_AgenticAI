import type { DatasetProfileResponse } from '../services/api'

export type QualityGrade = 'A' | 'B' | 'C' | 'D' | 'F'

export interface QualityIssue {
  type: 'missing_values' | 'duplicates' | 'completeness' | 'empty_dataset'
  severity: 'high' | 'medium' | 'low'
  message: string
  affectedColumns?: string[]
}

export interface DataQualityScore {
  score: number // 0-100
  grade: QualityGrade
  completenessPercentage: number
  duplicatePercentage: number
  issues: QualityIssue[]
}

/**
 * Calculate data quality score from dataset profile.
 *
 * This is a simplified quality metric for UI purposes only.
 * It is NOT a standardized industry metric and should not be
 * presented as such to end users.
 *
 * Formula:
 * - Start with completeness percentage (% of non-missing cells)
 * - Subtract duplicate penalty: 2x duplicate percentage (up to 30 points)
 * - Final score capped at 0-100
 *
 * Example:
 * - Completeness: 100%, Duplicates: 20%
 * - Penalty: min(30, 20 * 2) = 30
 * - Score: 100 - 30 = 70 (Grade C)
 *
 * Grading scale:
 * - A: 90-100 (Excellent)
 * - B: 80-89  (Good)
 * - C: 70-79  (Fair)
 * - D: 60-69  (Poor)
 * - F: 0-59   (Failing)
 */
export function calculateDataQualityScore(
  profile: DatasetProfileResponse,
): DataQualityScore {
  const issues: QualityIssue[] = []

  // Validate input dimensions
  const rows = profile.shape.rows
  const columns = profile.shape.columns

  if (
    !Number.isFinite(rows) ||
    !Number.isFinite(columns) ||
    rows < 0 ||
    columns < 0
  ) {
    issues.push({
      type: 'empty_dataset',
      severity: 'high',
      message: 'Dataset has invalid dimensions',
    })

    return {
      score: 0,
      grade: 'F',
      completenessPercentage: 0,
      duplicatePercentage: 0,
      issues,
    }
  }

  // Handle empty datasets
  if (rows === 0 || columns === 0) {
    issues.push({
      type: 'empty_dataset',
      severity: 'high',
      message: 'Dataset is empty - no rows or columns to analyze',
    })

    return {
      score: 0,
      grade: 'F',
      completenessPercentage: 0,
      duplicatePercentage: 0,
      issues,
    }
  }

  const totalCells = rows * columns

  // Validate missing cells
  const missingCells = profile.quality.total_missing_values
  if (!Number.isFinite(missingCells) || missingCells < 0) {
    issues.push({
      type: 'empty_dataset',
      severity: 'high',
      message: 'Dataset has invalid missing value count',
    })

    return {
      score: 0,
      grade: 'F',
      completenessPercentage: 0,
      duplicatePercentage: 0,
      issues,
    }
  }

  // Validate duplicate metrics
  const duplicateRows = profile.quality.duplicate_rows
  let duplicatePercentage = profile.quality.duplicate_percentage

  if (!Number.isFinite(duplicatePercentage) || duplicatePercentage < 0) {
    duplicatePercentage = 0
  }

  // Cap duplicate percentage at 100
  duplicatePercentage = Math.min(100, duplicatePercentage)

  // Calculate completeness (percentage of non-missing cells)
  const nonMissingCells = Math.max(0, Math.min(totalCells, totalCells - missingCells))
  const completenessPercentage = (nonMissingCells / totalCells) * 100

  // Validate completeness
  if (!Number.isFinite(completenessPercentage)) {
    issues.push({
      type: 'empty_dataset',
      severity: 'high',
      message: 'Dataset has invalid completeness calculation',
    })

    return {
      score: 0,
      grade: 'F',
      completenessPercentage: 0,
      duplicatePercentage: 0,
      issues,
    }
  }

  // Start with completeness as base score
  let score = completenessPercentage

  // Apply duplicate penalty (2x the duplicate percentage, up to 30 points)
  const duplicatePenalty = Math.min(30, duplicatePercentage * 2)
  score = score - duplicatePenalty

  // Ensure score is finite and within bounds
  if (!Number.isFinite(score)) {
    score = 0
  }

  score = Math.max(0, Math.min(100, score))

  // Round to 2 decimal places
  score = Math.round(score * 100) / 100

  // Round to 2 decimal places
  score = Math.round(score * 100) / 100

  // Determine grade
  const grade: QualityGrade =
    score >= 90 ? 'A' : score >= 80 ? 'B' : score >= 70 ? 'C' : score >= 60 ? 'D' : 'F'

  // Identify issues
  if (completenessPercentage < 100) {
    const columnsWithMissing = profile.columns.filter((col) => col.missing_count > 0)

    if (completenessPercentage < 70) {
      issues.push({
        type: 'completeness',
        severity: 'high',
        message: `Low data completeness: ${completenessPercentage.toFixed(1)}% of cells contain values`,
        affectedColumns: columnsWithMissing.slice(0, 5).map((col) => col.name),
      })
    } else if (completenessPercentage < 90) {
      issues.push({
        type: 'completeness',
        severity: 'medium',
        message: `Moderate missing values: ${(100 - completenessPercentage).toFixed(1)}% of cells are empty`,
        affectedColumns: columnsWithMissing.slice(0, 5).map((col) => col.name),
      })
    } else {
      const safeMissingCells = Number.isFinite(missingCells) ? missingCells : 0
      issues.push({
        type: 'missing_values',
        severity: 'low',
        message: `${safeMissingCells.toLocaleString()} missing value${safeMissingCells === 1 ? '' : 's'} detected`,
        affectedColumns: columnsWithMissing.slice(0, 5).map((col) => col.name),
      })
    }
  }

  if (Number.isFinite(duplicateRows) && duplicateRows > 0) {
    if (duplicatePercentage >= 10) {
      issues.push({
        type: 'duplicates',
        severity: 'high',
        message: `High duplicate rate: ${duplicatePercentage.toFixed(1)}% of rows are exact duplicates`,
      })
    } else if (duplicatePercentage >= 5) {
      issues.push({
        type: 'duplicates',
        severity: 'medium',
        message: `${duplicateRows.toLocaleString()} duplicate row${duplicateRows === 1 ? '' : 's'} found (${duplicatePercentage.toFixed(1)}%)`,
      })
    } else {
      issues.push({
        type: 'duplicates',
        severity: 'low',
        message: `${duplicateRows.toLocaleString()} duplicate row${duplicateRows === 1 ? '' : 's'} detected`,
      })
    }
  }

  return {
    score,
    grade,
    completenessPercentage: Math.round(completenessPercentage * 100) / 100,
    duplicatePercentage: Math.round(duplicatePercentage * 100) / 100,
    issues,
  }
}

/**
 * Get human-readable description for quality grade
 */
export function getGradeDescription(grade: QualityGrade): string {
  const descriptions: Record<QualityGrade, string> = {
    A: 'Excellent data quality',
    B: 'Good data quality',
    C: 'Fair data quality',
    D: 'Poor data quality',
    F: 'Failing data quality',
  }
  return descriptions[grade]
}

/**
 * Get color class for quality grade
 */
export function getGradeColor(grade: QualityGrade): string {
  const colors: Record<QualityGrade, string> = {
    A: 'text-emerald-600',
    B: 'text-sky-600',
    C: 'text-amber-600',
    D: 'text-orange-600',
    F: 'text-rose-600',
  }
  return colors[grade]
}

/**
 * Get background color class for quality grade
 */
export function getGradeBgColor(grade: QualityGrade): string {
  const colors: Record<QualityGrade, string> = {
    A: 'bg-emerald-50',
    B: 'bg-sky-50',
    C: 'bg-amber-50',
    D: 'bg-orange-50',
    F: 'bg-rose-50',
  }
  return colors[grade]
}
