import type { QualityIssue } from '../utils/dataQualityScore'

export interface QualityRecommendationsProps {
  issues: QualityIssue[]
}

function getSeverityIcon(severity: QualityIssue['severity']) {
  switch (severity) {
    case 'high':
      return (
        <svg
          aria-hidden="true"
          className="size-5 text-rose-600"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.7"
          viewBox="0 0 24 24"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v4m0 4h.01" />
        </svg>
      )
    case 'medium':
      return (
        <svg
          aria-hidden="true"
          className="size-5 text-amber-600"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.7"
          viewBox="0 0 24 24"
        >
          <path d="m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3Z" />
          <path d="M12 9v4m0 4h.01" />
        </svg>
      )
    case 'low':
      return (
        <svg
          aria-hidden="true"
          className="size-5 text-sky-600"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.7"
          viewBox="0 0 24 24"
        >
          <circle cx="12" cy="12" r="10" />
          <path d="M12 16v-4m0-4h.01" />
        </svg>
      )
  }
}

function getSeverityLabel(severity: QualityIssue['severity']): string {
  switch (severity) {
    case 'high':
      return 'High Priority'
    case 'medium':
      return 'Medium Priority'
    case 'low':
      return 'Low Priority'
  }
}

function getSeverityBadgeClass(severity: QualityIssue['severity']): string {
  switch (severity) {
    case 'high':
      return 'border-rose-200 bg-rose-50 text-rose-800'
    case 'medium':
      return 'border-amber-200 bg-amber-50 text-amber-800'
    case 'low':
      return 'border-sky-200 bg-sky-50 text-sky-800'
  }
}

function getRecommendation(issue: QualityIssue): string | null {
  switch (issue.type) {
    case 'missing_values':
    case 'completeness':
      return 'Consider imputing missing values, removing incomplete records, or documenting why data is missing.'
    case 'duplicates':
      return 'Review and remove duplicate rows, or document if duplicates are intentional.'
    case 'empty_dataset':
      return 'Upload a dataset with rows and columns to begin analysis.'
    default:
      return null
  }
}

export function QualityRecommendations({ issues }: QualityRecommendationsProps) {
  if (issues.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white p-6">
        <div className="flex flex-col items-center justify-center py-8 text-center">
          <div className="mb-3 inline-flex size-12 items-center justify-center rounded-full bg-emerald-50">
            <svg
              aria-hidden="true"
              className="size-6 text-emerald-600"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
              viewBox="0 0 24 24"
            >
              <path d="m9 12 2 2 4-4" />
              <circle cx="12" cy="12" r="10" />
            </svg>
          </div>
          <h4 className="text-sm font-semibold text-slate-900">Great Data Quality!</h4>
          <p className="mt-1 text-sm text-slate-500">
            No major quality issues detected in this dataset
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">Quality Recommendations</h3>
        <p className="mt-1 text-xs text-slate-500">
          {issues.length} issue{issues.length === 1 ? '' : 's'} identified that may affect your
          analysis
        </p>
      </div>

      <div className="space-y-3">
        {issues.map((issue, index) => {
          const recommendation = getRecommendation(issue)

          return (
            <article
              className="rounded-lg border border-slate-200 bg-slate-50 p-4"
              key={`${issue.type}-${index}`}
            >
              <div className="flex items-start gap-3">
                <div className="shrink-0 pt-0.5">{getSeverityIcon(issue.severity)}</div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex rounded-full border px-2 py-0.5 text-xs font-medium ${getSeverityBadgeClass(issue.severity)}`}
                    >
                      {getSeverityLabel(issue.severity)}
                    </span>
                    <span className="text-xs font-medium capitalize text-slate-600">
                      {issue.type.replace(/_/g, ' ')}
                    </span>
                  </div>

                  <p className="mt-2 text-sm leading-relaxed text-slate-700">
                    {issue.message}
                  </p>

                  {issue.affectedColumns && issue.affectedColumns.length > 0 && (
                    <div className="mt-2">
                      <span className="text-xs font-medium text-slate-600">
                        Affected columns:
                      </span>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {issue.affectedColumns.map((col, colIndex) => (
                          <code
                            className="rounded bg-white px-1.5 py-0.5 text-xs font-mono text-slate-700"
                            key={`${col}-${colIndex}`}
                          >
                            {col}
                          </code>
                        ))}
                      </div>
                    </div>
                  )}

                  {recommendation && (
                    <div className="mt-3 rounded border border-slate-200 bg-white p-3">
                      <div className="flex items-start gap-2">
                        <svg
                          aria-hidden="true"
                          className="size-4 shrink-0 text-indigo-600"
                          fill="none"
                          stroke="currentColor"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                          strokeWidth="1.7"
                          viewBox="0 0 24 24"
                        >
                          <circle cx="12" cy="12" r="10" />
                          <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3m.08 4h.01" />
                        </svg>
                        <p className="text-xs leading-relaxed text-slate-600">
                          {recommendation}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
