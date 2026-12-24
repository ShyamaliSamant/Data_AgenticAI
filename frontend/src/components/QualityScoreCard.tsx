import { Badge } from './ui/Badge'
import {
  getGradeColor,
  getGradeBgColor,
  getGradeDescription,
  type DataQualityScore,
} from '../utils/dataQualityScore'

export interface QualityScoreCardProps {
  qualityScore: DataQualityScore
}

export function QualityScoreCard({ qualityScore }: QualityScoreCardProps) {
  const { score, grade, completenessPercentage, duplicatePercentage, issues } = qualityScore

  const gradeColor = getGradeColor(grade)
  const gradeBgColor = getGradeBgColor(grade)
  const gradeDescription = getGradeDescription(grade)

  return (
    <article className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1">
          <h3 className="text-sm font-medium text-slate-600">Overall Quality Score</h3>
          <p className="mt-1 text-xs text-slate-500">
            Calculated from completeness and duplicate metrics
          </p>
        </div>
        <div
          className={`flex size-20 flex-col items-center justify-center rounded-lg ${gradeBgColor}`}
        >
          <span className={`text-4xl font-bold ${gradeColor}`}>{grade}</span>
          <span className="mt-0.5 text-xs font-medium text-slate-600">{score.toFixed(0)}/100</span>
        </div>
      </div>

      <div className="mt-6 grid gap-4 sm:grid-cols-2">
        <div className="rounded-lg bg-slate-50 p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-slate-600">Completeness</span>
            <span className="text-lg font-semibold text-slate-900">
              {completenessPercentage.toFixed(1)}%
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-emerald-500 transition-all"
              style={{ width: `${completenessPercentage}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Percentage of cells with values
          </p>
        </div>

        <div className="rounded-lg bg-slate-50 p-4">
          <div className="flex items-baseline justify-between">
            <span className="text-xs font-medium text-slate-600">Duplicates</span>
            <span className="text-lg font-semibold text-slate-900">
              {duplicatePercentage.toFixed(1)}%
            </span>
          </div>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-200">
            <div
              className="h-full rounded-full bg-rose-500 transition-all"
              style={{ width: `${Math.min(100, duplicatePercentage)}%` }}
            />
          </div>
          <p className="mt-2 text-xs text-slate-500">
            Percentage of duplicate rows
          </p>
        </div>
      </div>

      <div className="mt-6 flex items-center gap-3">
        <Badge variant={issues.length > 0 ? 'warning' : 'success'}>
          {issues.length} {issues.length === 1 ? 'issue' : 'issues'} detected
        </Badge>
        <span className="text-xs text-slate-500">{gradeDescription}</span>
      </div>

      <p className="mt-4 text-xs italic text-slate-500">
        Note: This score is a simplified metric for visualization purposes and is not an
        industry-standard data quality measurement.
      </p>
    </article>
  )
}
