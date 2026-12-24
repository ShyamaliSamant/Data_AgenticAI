import type { DatasetColumnProfile } from '../services/api'

export interface MissingValueChartProps {
  columns: DatasetColumnProfile[]
  maxColumnsToShow?: number
}

export function MissingValueChart({
  columns,
  maxColumnsToShow = 10,
}: MissingValueChartProps) {
  // Filter columns with missing values and sort by missing percentage (descending)
  const columnsWithMissing = columns
    .filter((col) => col.missing_count > 0)
    .sort((a, b) => b.missing_percentage - a.missing_percentage)
    .slice(0, maxColumnsToShow)

  if (columnsWithMissing.length === 0) {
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
              <path d="M12 3 20 6v5c0 5-3.4 8.3-8 10-4.6-1.7-8-5-8-10V6l8-3Z" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </div>
          <h4 className="text-sm font-semibold text-slate-900">No Missing Values</h4>
          <p className="mt-1 text-sm text-slate-500">
            All columns in this dataset contain complete data
          </p>
        </div>
      </div>
    )
  }

  const maxMissingPercentage = Math.max(
    ...columnsWithMissing.map((col) => col.missing_percentage),
    1,
  )

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-6">
      <div className="mb-4">
        <h3 className="text-sm font-semibold text-slate-900">
          Missing Values by Column
        </h3>
        <p className="mt-1 text-xs text-slate-500">
          Top {columnsWithMissing.length} column{columnsWithMissing.length === 1 ? '' : 's'} with
          missing data
        </p>
      </div>

      <div className="space-y-3">
        {columnsWithMissing.map((column, index) => {
          const barWidth = (column.missing_percentage / maxMissingPercentage) * 100
          const isCritical = column.missing_percentage >= 50
          const isWarning = column.missing_percentage >= 20 && column.missing_percentage < 50

          return (
            <div
              className="grid min-w-0 grid-cols-[minmax(8rem,1fr)_minmax(12rem,2fr)_auto] items-center gap-3"
              key={`${column.name}-${index}`}
            >
              <span
                className="truncate text-xs font-medium text-slate-700"
                title={column.name}
              >
                {column.name}
              </span>

              <div className="relative">
                <div className="h-7 overflow-hidden rounded bg-slate-100">
                  <div
                    className={`h-full transition-all ${
                      isCritical
                        ? 'bg-rose-500'
                        : isWarning
                          ? 'bg-amber-500'
                          : 'bg-sky-500'
                    }`}
                    style={{ width: `${barWidth}%` }}
                  />
                </div>
                <div className="absolute inset-0 flex items-center px-2">
                  <span className="text-xs font-medium text-slate-700">
                    {column.missing_count.toLocaleString()} missing
                  </span>
                </div>
              </div>

              <span className="min-w-14 text-right text-xs font-semibold tabular-nums text-slate-900">
                {column.missing_percentage.toFixed(1)}%
              </span>
            </div>
          )
        })}
      </div>

      {columns.filter((col) => col.missing_count > 0).length > maxColumnsToShow && (
        <p className="mt-4 text-xs italic text-slate-500">
          Showing top {maxColumnsToShow} of{' '}
          {columns.filter((col) => col.missing_count > 0).length} columns with missing values
        </p>
      )}

      <div className="mt-6 flex items-center gap-4 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-sm bg-sky-500" />
          <span className="text-xs text-slate-600">&lt;20% missing</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-sm bg-amber-500" />
          <span className="text-xs text-slate-600">20-50% missing</span>
        </div>
        <div className="flex items-center gap-2">
          <div className="h-3 w-3 rounded-sm bg-rose-500" />
          <span className="text-xs text-slate-600">&ge;50% missing</span>
        </div>
      </div>
    </div>
  )
}
