import { QualityScoreCard } from './QualityScoreCard'
import { MissingValueChart } from './MissingValueChart'
import { QualityRecommendations } from './QualityRecommendations'
import { calculateDataQualityScore } from '../utils/dataQualityScore'
import type { DatasetEDAResponse, DatasetProfileResponse } from '../services/api'

interface DataQualitySectionProps {
  hasDataset: boolean
  profile: DatasetProfileResponse | null
  eda: DatasetEDAResponse | null
  isProfileLoading: boolean
  isEdaLoading: boolean
  edaError: string | null
}

function formatCount(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? value.toLocaleString()
    : 'Unavailable'
}

function formatPercentage(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value)
    ? `${value.toFixed(2)}%`
    : 'Unavailable'
}

function QualityMetric({
  label,
  value,
  detail,
}: {
  label: string
  value: string
  detail: string
}) {
  return (
    <article className="min-w-0 rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <h3 className="text-sm font-medium text-slate-600">{label}</h3>
      <p className="mt-3 break-words text-2xl font-semibold tracking-tight text-slate-900">
        {value}
      </p>
      <p className="mt-2 text-xs text-slate-500">{detail}</p>
    </article>
  )
}

export function DataQualitySection({
  hasDataset,
  profile,
  eda,
  isProfileLoading,
  isEdaLoading,
  edaError,
}: DataQualitySectionProps) {
  const missingColumns =
    profile?.columns.filter(
      (column) =>
        typeof column.missing_count === 'number' && column.missing_count > 0,
    ) ?? []
  const quality = eda?.data_quality
  const totalMissing =
    quality?.total_missing_values ?? profile?.quality.total_missing_values ?? null
  const duplicateRows =
    quality?.duplicate_rows ?? profile?.quality.duplicate_rows ?? null
  const duplicatePercentage =
    quality?.duplicate_percentage ?? profile?.quality.duplicate_percentage ?? null
  const completeness = quality?.completeness_percentage ?? null

  // Calculate quality score when profile is available
  const qualityScore = profile ? calculateDataQualityScore(profile) : null

  return (
    <section
      aria-busy={isProfileLoading || isEdaLoading}
      aria-labelledby="data-quality-heading"
      className="min-w-0 space-y-5"
      id="dataset-data-quality"
    >
      <div>
        <p className="text-sm font-medium text-indigo-700">Data quality</p>
        <h2
          className="mt-1 text-xl font-semibold tracking-tight text-slate-900"
          id="data-quality-heading"
        >
          Dataset data quality
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Reported completeness, missing-value, and duplicate-row metrics. No quality score is inferred.
        </p>
      </div>

      {!hasDataset && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-8 text-center">
          <p className="text-sm font-medium text-slate-800">No dataset selected</p>
          <p className="mt-1 text-sm text-slate-500">
            Upload a dataset to inspect its reported quality metrics.
          </p>
        </div>
      )}

      {hasDataset && isProfileLoading && (
        <div className="rounded-xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600" role="status">
          Loading dataset quality informationâ€¦
        </div>
      )}

      {hasDataset && !isProfileLoading && !profile && (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-5 py-6 text-sm text-amber-900" role="status">
          Dataset quality details are unavailable until the dataset profile loads.
        </div>
      )}

      {hasDataset && profile && (
        <>
          {isEdaLoading && (
            <p className="text-sm text-slate-500" role="status">
              EDA quality metrics are loading; available profile metrics are shown.
            </p>
          )}
          {edaError && (
            <p className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900" role="status">
              EDA-specific quality metrics are unavailable. Available profile quality information is retained; retry in Statistical Analytics.
            </p>
          )}

          {/* Quality Score Card */}
          {qualityScore && <QualityScoreCard qualityScore={qualityScore} />}

          {/* Quality Recommendations */}
          {qualityScore && <QualityRecommendations issues={qualityScore.issues} />}

          {/* Missing Value Chart */}
          {profile.columns.length > 0 && (
            <MissingValueChart columns={profile.columns} maxColumnsToShow={10} />
          )}

          <div className="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <QualityMetric
              detail="Rows reported by the dataset profile"
              label="Total rows"
              value={formatCount(profile.shape.rows)}
            />
            <QualityMetric
              detail="Columns reported by the dataset profile"
              label="Total columns"
              value={formatCount(profile.shape.columns)}
            />
            <QualityMetric
              detail="Missing cells reported by profile or EDA"
              label="Total missing values"
              value={formatCount(totalMissing)}
            />
            <QualityMetric
              detail="Columns with one or more missing values"
              label="Columns containing missing values"
              value={formatCount(missingColumns.length)}
            />
            <QualityMetric
              detail="Exact duplicate rows reported by profile or EDA"
              label="Duplicate rows"
              value={formatCount(duplicateRows)}
            />
            <QualityMetric
              detail="Duplicate percentage returned by profile or EDA"
              label="Duplicate percentage"
              value={formatPercentage(duplicatePercentage)}
            />
            <QualityMetric
              detail={
                completeness === null && isEdaLoading
                  ? 'Waiting for the EDA response'
                  : 'Completeness percentage returned by EDA'
              }
              label="Completeness"
              value={formatPercentage(completeness)}
            />
          </div>

          <section
            aria-labelledby="column-quality-heading"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
          >
            <div className="mb-4">
              <h3
                className="text-base font-semibold text-slate-900"
                id="column-quality-heading"
              >
                Column-level missing values
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Counts and percentages are reported by the dataset profile.
              </p>
            </div>
            {profile.columns.length === 0 ? (
              <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                No columns are available for column-level quality details.
              </p>
            ) : (
              <div className="min-w-0 max-w-full overflow-x-auto rounded-lg border border-slate-200">
                <table className="w-full min-w-[36rem] text-left text-sm">
                  <caption className="sr-only">
                    Missing-value counts and percentages by dataset column
                  </caption>
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
                    <tr>
                      <th className="px-4 py-3" scope="col">Column</th>
                      <th className="px-4 py-3" scope="col">Missing values</th>
                      <th className="px-4 py-3" scope="col">Missing %</th>
                      <th className="px-4 py-3" scope="col">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {profile.columns.map((column, index) => {
                      const count =
                        typeof column.missing_count === 'number' &&
                        Number.isFinite(column.missing_count)
                          ? column.missing_count
                          : null
                      const hasMissing = count !== null && count > 0
                      return (
                        <tr className="bg-white" key={`${column.name}-${index}`}>
                          <th
                            className="max-w-64 break-words px-4 py-3 font-medium text-slate-900"
                            scope="row"
                          >
                            {column.name}
                          </th>
                          <td className="px-4 py-3 text-slate-600">
                            {formatCount(count)}
                          </td>
                          <td className="px-4 py-3 text-slate-600">
                            {formatPercentage(column.missing_percentage)}
                          </td>
                          <td className="px-4 py-3">
                            {hasMissing ? (
                              <span className="inline-flex rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                                Missing values reported
                              </span>
                            ) : count === 0 ? (
                              <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                                None reported
                              </span>
                            ) : (
                              <span className="text-xs text-slate-500">Unavailable</span>
                            )}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </section>
  )
}
