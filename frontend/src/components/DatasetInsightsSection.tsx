import type { DatasetEDAResponse, DatasetEDAInsight } from '../services/api'

interface DatasetInsightsSectionProps {
  hasDataset: boolean
  data: DatasetEDAResponse | null
  isProfileLoading: boolean
  isLoading: boolean
  error: string | null
}

function severityStyle(severity: string): string {
  switch (severity.toLowerCase()) {
    case 'high':
      return 'bg-rose-50 text-rose-800 ring-rose-200'
    case 'warning':
      return 'bg-amber-50 text-amber-800 ring-amber-200'
    case 'info':
      return 'bg-sky-50 text-sky-800 ring-sky-200'
    default:
      return 'bg-slate-100 text-slate-700 ring-slate-200'
  }
}

function insightDescription(insight: DatasetEDAInsight): string {
  const description = insight.description
  const isHighCorrelation = insight.type === 'high_correlation'
  const includesCaveat =
    /correlation does not (?:imply|establish) causation/i.test(description)

  return isHighCorrelation && !includesCaveat
    ? `${description} Correlation does not establish causation.`
    : description
}

function InsightCard({ insight }: { insight: DatasetEDAInsight }) {
  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {insight.type.replace(/_/g, ' ')}
          </p>
          <h3 className="mt-1 break-words text-base font-semibold text-slate-900">
            {insight.title}
          </h3>
        </div>
        <span
          aria-label={`Severity: ${insight.severity}`}
          className={`inline-flex shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold capitalize ring-1 ring-inset ${severityStyle(insight.severity)}`}
        >
          {insight.severity}
        </span>
      </div>
      <p className="mt-3 break-words text-sm leading-6 text-slate-600">
        {insightDescription(insight)}
      </p>
      {insight.related_columns.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-medium text-slate-500">Related columns</p>
          <ul className="mt-2 flex flex-wrap gap-2">
            {insight.related_columns.map((column, index) => (
              <li
                className="max-w-full break-all rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700"
                key={`${column}-${index}`}
              >
                {column}
              </li>
            ))}
          </ul>
        </div>
      )}
    </article>
  )
}

export function DatasetInsightsSection({
  hasDataset,
  data,
  isProfileLoading,
  isLoading,
  error,
}: DatasetInsightsSectionProps) {
  const isBusy = isProfileLoading || isLoading

  return (
    <section
      aria-busy={isBusy}
      aria-labelledby="dataset-insights-heading"
      className="min-w-0 space-y-5"
      id="dataset-automated-insights"
    >
      <div>
        <p className="text-sm font-medium text-indigo-700">Automated insights</p>
        <h2
          className="mt-1 text-xl font-semibold tracking-tight text-slate-900"
          id="dataset-insights-heading"
        >
          Automated dataset insights
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Rule-based observations returned by the backend for this dataset.
        </p>
      </div>

      {!hasDataset && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
          <p className="text-sm font-medium text-slate-800">No dataset selected</p>
          <p className="mt-1 text-sm text-slate-500">
            Upload a dataset to view its returned observations.
          </p>
        </div>
      )}

      {hasDataset && isBusy && (
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600" role="status">
          Loading insights for the selected dataset…
        </div>
      )}

      {hasDataset && !isBusy && error && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-6 text-sm text-amber-900" role="status">
          Insights are unavailable because the EDA request failed. Retry in Statistical Analytics.
        </div>
      )}

      {hasDataset && !isBusy && !error && !data && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-6 text-sm text-amber-900" role="status">
          Insight information is unavailable until EDA data loads.
        </div>
      )}

      {hasDataset && !isBusy && !error && data && data.insights === null && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-6 text-sm text-amber-900" role="status">
          The EDA response did not include insight information.
        </div>
      )}

      {hasDataset && !isBusy && !error && data && data.insights?.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
          <p className="text-sm font-medium text-slate-800">No insights returned</p>
          <p className="mt-1 text-sm text-slate-500">
            The backend returned no valid rule-based observations for this dataset.
          </p>
        </div>
      )}

      {hasDataset && !isBusy && !error && data && (data.insights?.length ?? 0) > 0 && (
        <div className="grid min-w-0 gap-4 lg:grid-cols-2">
          {data.insights?.map((insight, index) => (
            <InsightCard
              insight={insight}
              key={`${insight.type}-${insight.title}-${index}`}
            />
          ))}
        </div>
      )}
    </section>
  )
}
