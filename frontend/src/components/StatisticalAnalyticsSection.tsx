import type {
  CategoricalColumnEDA,
  DatasetEDAResponse,
  JsonValue,
  NumericColumnEDA,
} from '../services/api'

interface StatisticalAnalyticsSectionProps {
  hasDataset: boolean
  isProfileLoading: boolean
  profileReady: boolean
  data: DatasetEDAResponse | null
  isLoading: boolean
  error: string | null
  onRetry: () => void
}

const numberFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 4,
})

const memoryFormatter = new Intl.NumberFormat(undefined, {
  maximumFractionDigits: 1,
})

function formatNumber(value: number | null): string {
  return value === null ? '—' : numberFormatter.format(value)
}

function formatMemory(bytes: number): string {
  if (bytes < 1024) {
    return `${bytes.toLocaleString()} B`
  }
  const kilobytes = bytes / 1024
  if (kilobytes < 1024) {
    return `${memoryFormatter.format(kilobytes)} KB`
  }
  return `${memoryFormatter.format(kilobytes / 1024)} MB`
}

function formatCategory(value: JsonValue): string {
  if (value === null) {
    return 'null'
  }
  if (typeof value === 'string') {
    return value.length > 0 ? value : '""'
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  try {
    return JSON.stringify(value)
  } catch {
    return 'Value unavailable'
  }
}

function SummaryCard({
  label,
  value,
  description,
}: {
  label: string
  value: string
  description: string
}) {
  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-medium text-slate-600">{label}</h3>
      <p className="mt-3 break-words text-2xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-500">{description}</p>
    </article>
  )
}

function NumericStatisticsTable({
  columns,
}: {
  columns: Record<string, NumericColumnEDA>
}) {
  const entries = Object.entries(columns)
  if (entries.length === 0) {
    return (
      <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
        No numeric column statistics were returned for this dataset.
      </p>
    )
  }

  return (
    <div className="min-w-0 max-w-full overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[84rem] text-left text-sm">
        <caption className="sr-only">
          Numeric statistics returned by the EDA service
        </caption>
        <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
          <tr>
            <th className="sticky left-0 bg-slate-50 px-4 py-3" scope="col">
              Column
            </th>
            <th className="px-4 py-3" scope="col">Count</th>
            <th className="px-4 py-3" scope="col">Mean</th>
            <th className="px-4 py-3" scope="col">Median</th>
            <th className="px-4 py-3" scope="col">Mode</th>
            <th className="px-4 py-3" scope="col">Std. dev.</th>
            <th className="px-4 py-3" scope="col">Variance</th>
            <th className="px-4 py-3" scope="col">Minimum</th>
            <th className="px-4 py-3" scope="col">25th pct.</th>
            <th className="px-4 py-3" scope="col">75th pct.</th>
            <th className="px-4 py-3" scope="col">Maximum</th>
            <th className="px-4 py-3" scope="col">Skewness</th>
            <th className="px-4 py-3" scope="col">Missing</th>
            <th className="px-4 py-3" scope="col">Infinite</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {entries.map(([name, stats]) => (
            <tr className="bg-white" key={name}>
              <th
                className="sticky left-0 max-w-48 break-words bg-white px-4 py-3 font-medium text-slate-900"
                scope="row"
              >
                {name}
              </th>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {stats.count.toLocaleString()}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatNumber(stats.mean)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatNumber(stats.median)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatNumber(stats.mode)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {formatNumber(stats.standard_deviation)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {formatNumber(stats.variance)}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatNumber(stats.minimum)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {formatNumber(stats.percentiles['25'])}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {formatNumber(stats.percentiles['75'])}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatNumber(stats.maximum)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">{formatNumber(stats.skewness)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {stats.missing_count.toLocaleString()}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-slate-600">
                {stats.infinite_count.toLocaleString()}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CategoryFrequencyChart({
  columns,
}: {
  columns: Record<string, CategoricalColumnEDA>
}) {
  const entries = Object.entries(columns)
  if (entries.length === 0) {
    return (
      <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
        No categorical columns were returned for this dataset.
      </p>
    )
  }

  return (
    <div className="grid min-w-0 gap-4 lg:grid-cols-2">
      {entries.map(([name, stats]) => {
        const maxCount = Math.max(...stats.top_categories.map(({ count }) => count), 0)
        return (
          <article className="min-w-0 rounded-xl border border-slate-200 p-4" key={name}>
            <div className="mb-4 flex items-start justify-between gap-3">
              <h4 className="break-words text-sm font-semibold text-slate-900">{name}</h4>
              <span className="shrink-0 text-xs text-slate-500">
                {stats.count.toLocaleString()} values · {stats.unique_count.toLocaleString()} unique
              </span>
            </div>
            {stats.top_categories.length === 0 ? (
              <p className="text-sm text-slate-500">No category frequencies are available.</p>
            ) : (
              <ul className="space-y-3">
                {stats.top_categories.map((category, index) => {
                  const label = formatCategory(category.value)
                  const width = maxCount > 0 ? (category.count / maxCount) * 100 : 0
                  return (
                    <li
                      className="grid min-w-0 grid-cols-[minmax(4rem,1fr)_minmax(4rem,2fr)_auto] items-center gap-3"
                      key={`${label}-${index}`}
                      title={`${label}: ${category.count.toLocaleString()}`}
                    >
                      <span className="truncate text-xs text-slate-700" title={label}>
                        {label}
                      </span>
                      <span
                        aria-hidden="true"
                        className="h-2.5 overflow-hidden rounded-full bg-slate-100"
                      >
                        <span
                          className="block h-full rounded-full bg-indigo-500"
                          style={{ width: `${width}%` }}
                        />
                      </span>
                      <span className="min-w-10 text-right text-xs tabular-nums text-slate-600">
                        {category.count.toLocaleString()}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </article>
        )
      })}
    </div>
  )
}

function correlationColor(value: number): string {
  const strength = Math.min(1, Math.abs(value))
  const endpoint = value < 0 ? [37, 99, 235] : [225, 29, 72]
  const channels = endpoint.map((channel) =>
    Math.round(255 + (channel - 255) * strength),
  )
  return `rgb(${channels.join(', ')})`
}

function CorrelationMatrix({
  matrix,
  message,
}: {
  matrix: DatasetEDAResponse['correlation_matrix']
  message: string | null
}) {
  const allColumns = Object.keys(matrix)
  if (allColumns.length < 2) {
    return (
      <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
        {message ?? 'Correlation data is unavailable for this dataset.'}
      </p>
    )
  }

  const columns = allColumns.slice(0, 20)
  const hiddenCount = allColumns.length - columns.length

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-slate-600">
        <span className="font-medium text-slate-700">Pearson correlation</span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-sm bg-blue-600" />
          Negative
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-sm border border-slate-200 bg-white" />
          Zero
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="size-3 rounded-sm bg-rose-600" />
          Positive
        </span>
      </div>
      {hiddenCount > 0 && (
        <p className="text-xs text-slate-500">
          Showing the first {columns.length} of {allColumns.length} correlated columns to keep the
          matrix readable.
        </p>
      )}
      <div className="min-w-0 max-w-full overflow-auto rounded-lg border border-slate-200">
        <table className="w-max min-w-full border-separate border-spacing-0 text-center text-xs">
          <caption className="sr-only">
            Pearson correlation coefficients; correlation does not imply causation
          </caption>
          <thead>
            <tr>
              <th
                className="sticky left-0 top-0 z-20 min-w-32 bg-slate-50 px-3 py-3 text-left font-semibold text-slate-700"
                scope="col"
              >
                Column
              </th>
              {columns.map((column) => (
                <th
                  className="sticky top-0 z-10 max-w-32 min-w-24 break-words bg-slate-50 px-2 py-3 font-semibold text-slate-700"
                  key={column}
                  scope="col"
                  title={column}
                >
                  {column}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {columns.map((rowName) => (
              <tr key={rowName}>
                <th
                  className="sticky left-0 z-10 max-w-40 break-words bg-slate-50 px-3 py-2 text-left font-medium text-slate-700"
                  scope="row"
                  title={rowName}
                >
                  {rowName}
                </th>
                {columns.map((columnName) => {
                  const value = matrix[rowName][columnName]
                  const label =
                    value === null
                      ? `${rowName} and ${columnName}: unavailable`
                      : `${rowName} and ${columnName}: ${formatNumber(value)}`
                  return (
                    <td
                      aria-label={label}
                      className={`min-w-24 px-2 py-2 tabular-nums ${
                        value !== null && Math.abs(value) >= 0.65
                          ? 'font-semibold text-white'
                          : 'text-slate-900'
                      }`}
                      key={columnName}
                      style={{
                        backgroundColor: value === null ? '#f1f5f9' : correlationColor(value),
                      }}
                      title={label}
                    >
                      {formatNumber(value)}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-slate-500">
        Correlation describes association and does not establish causation.
      </p>
    </div>
  )
}

export function StatisticalAnalyticsSection({
  hasDataset,
  isProfileLoading,
  profileReady,
  data,
  isLoading,
  error,
  onRetry,
}: StatisticalAnalyticsSectionProps) {
  return (
    <section
      aria-busy={isLoading}
      aria-labelledby="statistical-analytics-heading"
      className="min-w-0 space-y-5"
      id="statistical-analytics"
    >
      <div>
        <p className="text-sm font-medium text-indigo-700">Statistical analytics</p>
        <h2
          className="mt-1 text-xl font-semibold tracking-tight text-slate-900"
          id="statistical-analytics-heading"
        >
          Explore dataset statistics
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Calculated statistics and relationships from the selected dataset.
        </p>
      </div>

      {!hasDataset && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
          <p className="text-sm font-medium text-slate-800">No dataset selected</p>
          <p className="mt-1 text-sm text-slate-500">
            Upload a dataset to load its statistical analytics.
          </p>
        </div>
      )}

      {hasDataset && isProfileLoading && (
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600">
          Statistical analytics will load after the dataset profile.
        </div>
      )}

      {hasDataset && !isProfileLoading && !profileReady && (
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600">
          Load the dataset profile before statistical analytics can be requested.
        </div>
      )}

      {hasDataset && profileReady && isLoading && (
        <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600 shadow-sm" role="status">
          <svg
            aria-hidden="true"
            className="size-5 animate-spin text-indigo-600"
            viewBox="0 0 24 24"
            fill="none"
          >
            <circle
              className="opacity-25"
              cx="12"
              cy="12"
              r="10"
              stroke="currentColor"
              strokeWidth="4"
            />
            <path
              className="opacity-75"
              fill="currentColor"
              d="M4 12a8 8 0 0 1 8-8V0C5.373 0 0 5.373 0 12h4Z"
            />
          </svg>
          Loading statistical analytics…
        </div>
      )}

      {hasDataset && profileReady && !isLoading && error && (
        <div
          className="flex flex-col gap-4 rounded-xl border border-rose-200 bg-rose-50 p-5 sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <p className="text-sm leading-6 text-rose-800">{error}</p>
          <button
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700"
            onClick={onRetry}
            type="button"
          >
            Retry analytics
          </button>
        </div>
      )}

      {hasDataset && profileReady && !isLoading && !error && !data && (
        <div
          className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <p className="text-sm leading-6 text-amber-900">
            Statistical analytics are unavailable or malformed.
          </p>
          <button
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
            onClick={onRetry}
            type="button"
          >
            Retry analytics
          </button>
        </div>
      )}

      {hasDataset && profileReady && !isLoading && !error && data && (
        <>
          <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <SummaryCard
              description="Rows included in analysis"
              label="Rows"
              value={data.overview.total_rows.toLocaleString()}
            />
            <SummaryCard
              description="Numeric columns analyzed"
              label="Numeric columns"
              value={data.overview.numeric_columns.toLocaleString()}
            />
            <SummaryCard
              description="Categorical columns analyzed"
              label="Categorical columns"
              value={data.overview.categorical_columns.toLocaleString()}
            />
            <SummaryCard
              description={`${data.overview.datetime_columns.toLocaleString()} datetime columns · estimated memory`}
              label="Dataset memory"
              value={formatMemory(data.overview.memory_usage_bytes)}
            />
          </div>

          <section
            aria-labelledby="numeric-statistics-heading"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="mb-4">
              <h3 className="text-base font-semibold text-slate-900" id="numeric-statistics-heading">
                Numeric statistics
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Descriptive measures returned for each numeric column. Unavailable values are shown as an em dash.
              </p>
            </div>
            <NumericStatisticsTable columns={data.numeric_analysis} />
          </section>

          <section
            aria-labelledby="categorical-frequencies-heading"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="mb-4">
              <h3
                className="text-base font-semibold text-slate-900"
                id="categorical-frequencies-heading"
              >
                Categorical frequencies
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Top categories and counts returned by the backend; bars compare only those returned counts.
              </p>
            </div>
            <CategoryFrequencyChart columns={data.categorical_analysis} />
          </section>

          <section
            aria-labelledby="correlation-heading"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="mb-4">
              <h3 className="text-base font-semibold text-slate-900" id="correlation-heading">
                Pearson correlation
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Coefficients range from −1 (negative) to +1 (positive).
              </p>
            </div>
            <CorrelationMatrix
              matrix={data.correlation_matrix}
              message={data.correlation_message}
            />
          </section>
        </>
      )}
    </section>
  )
}
