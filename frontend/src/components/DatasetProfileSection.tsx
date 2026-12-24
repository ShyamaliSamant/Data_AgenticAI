import { StatCard } from './StatCard'
import { Badge } from './ui/Badge'
import { DataTypeIcon, inferDataTypeCategory } from './ui/DataTypeIcon'
import type {
  DatasetColumnProfile,
  DatasetProfileResponse,
  DatasetUploadResponse,
} from '../services/api'

interface DatasetProfileSectionProps {
  uploadedDataset: DatasetUploadResponse
  profile: DatasetProfileResponse | null
  isLoading: boolean
  error: string | null
  onRetry: () => void
  onDelete: () => void
  isDeleting: boolean
  deleteError: string | null
}

interface ColumnTableProps {
  columns: DatasetColumnProfile[]
}

interface DataPreviewProps {
  profile: DatasetProfileResponse
}

function formatCellValue(value: unknown): string {
  if (value === null || value === undefined) {
    return 'â€”'
  }
  if (typeof value === 'string') {
    return value.length > 0 ? value : '""'
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value)
  }
  try {
    return JSON.stringify(value) ?? 'â€”'
  } catch {
    return 'Value unavailable'
  }
}

function ColumnTable({ columns }: ColumnTableProps) {
  if (columns.length === 0) {
    return (
      <p className="rounded-lg bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
        No column information is available for this dataset.
      </p>
    )
  }

  return (
    <div className="min-w-0 max-w-full overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full min-w-[48rem] table-fixed text-left text-sm">
        <caption className="sr-only">Dataset column types and data quality</caption>
        <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-600">
          <tr>
            <th className="w-[26%] px-4 py-3">Column</th>
            <th className="w-[16%] px-4 py-3">Data type</th>
            <th className="w-[14%] px-4 py-3">Category</th>
            <th className="w-[13%] px-4 py-3">Missing</th>
            <th className="w-[14%] px-4 py-3">Missing %</th>
            <th className="w-[17%] px-4 py-3">Unique values</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100">
          {columns.map((column, index) => {
            const dataTypeCategory = inferDataTypeCategory(column.dtype)
            return (
              <tr
                className="bg-white transition-colors hover:bg-slate-50"
                key={`${column.name}-${index}`}
              >
                <th
                  className="break-words px-4 py-3 font-medium text-slate-900"
                  scope="row"
                >
                  {column.name}
                </th>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <DataTypeIcon category={dataTypeCategory} dtype={column.dtype} size="sm" />
                    <span className="break-words text-slate-600">{column.dtype}</span>
                  </div>
                </td>
                <td className="px-4 py-3">
                  <Badge
                    variant={column.category === 'numeric' ? 'info' : 'neutral'}
                  >
                    {column.category === 'numeric' ? 'Numeric' : 'Categorical'}
                  </Badge>
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {column.missing_count.toLocaleString()}
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {column.missing_percentage.toFixed(2)}%
                </td>
                <td className="px-4 py-3 text-slate-600">
                  {column.unique_count.toLocaleString()}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

function DataPreview({ profile }: DataPreviewProps) {
  const previewRows = profile.preview.slice(0, 10)

  if (previewRows.length === 0) {
    return (
      <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
        No preview rows are available for this dataset.
      </p>
    )
  }

  if (profile.columns.length === 0) {
    return (
      <p className="rounded-lg bg-slate-50 px-4 py-8 text-center text-sm text-slate-500">
        Preview data was returned, but no column names are available to display.
      </p>
    )
  }

  return (
    <div className="space-y-3">
      <p className="text-xs text-slate-500">
        Showing {previewRows.length} of {profile.shape.rows.toLocaleString()} rows
      </p>
      <div className="min-w-0 max-w-full overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-max min-w-full text-left text-sm">
          <caption className="sr-only">
            First {previewRows.length} rows of {profile.filename}
          </caption>
          <thead className="sticky top-0 z-10 bg-slate-50 text-xs font-semibold text-slate-700 shadow-sm">
            <tr>
              <th
                className="sticky left-0 z-20 bg-slate-50 px-3 py-3 text-right"
                scope="col"
              >
                #
              </th>
              {profile.columns.map((column, index) => (
                <th
                  className="max-w-64 min-w-36 break-words px-4 py-3"
                  key={`${column.name}-${index}`}
                  scope="col"
                >
                  {column.name}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {previewRows.map((row, rowIndex) => (
              <tr className="bg-white transition-colors hover:bg-slate-50" key={rowIndex}>
                <td className="sticky left-0 z-10 bg-white px-3 py-3 text-right text-xs font-medium text-slate-500 group-hover:bg-slate-50">
                  {rowIndex + 1}
                </td>
                {profile.columns.map((column, columnIndex) => {
                  const hasValue = Object.prototype.hasOwnProperty.call(row, column.name)
                  const cellValue = hasValue ? row[column.name] : null
                  const displayValue = formatCellValue(cellValue)
                  const isEmpty = cellValue === null || cellValue === undefined

                  return (
                    <td
                      className={`max-w-64 min-w-36 break-words px-4 py-3 align-top ${
                        isEmpty ? 'italic text-slate-400' : 'text-slate-700'
                      }`}
                      key={`${column.name}-${columnIndex}`}
                    >
                      {displayValue}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

export function DatasetProfileSection({
  uploadedDataset,
  profile,
  isLoading,
  error,
  onRetry,
  onDelete,
  isDeleting,
  deleteError,
}: DatasetProfileSectionProps) {
  const heading = profile?.filename ?? uploadedDataset.filename

  return (
    <section
      aria-busy={isLoading}
      aria-labelledby="dataset-profile-heading"
      className="min-w-0 space-y-6"
      id="dataset-profile"
    >
      <div className="space-y-4" id="dataset-overview-summary">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium text-indigo-700">Dataset overview</p>
            <h2
              className="mt-1 break-words text-xl font-semibold tracking-tight text-slate-900"
              id="dataset-profile-heading"
            >
              {heading}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {uploadedDataset.file_type.toUpperCase()} dataset
            </p>
          </div>
          <button
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-rose-300 bg-white px-4 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
            disabled={isDeleting}
            onClick={onDelete}
            type="button"
          >
            {isDeleting ? 'Deletingâ€¦' : 'Delete dataset'}
          </button>
        </div>
        {deleteError && (
          <p
            className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
            role="alert"
          >
            {deleteError}
          </p>
        )}
        {!isLoading && !error && profile && (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              description="Rows in this dataset"
              icon="rows"
              label="Rows"
              value={profile.shape.rows.toLocaleString()}
            />
            <StatCard
              description="Columns in this dataset"
              icon="columns"
              label="Columns"
              value={profile.shape.columns.toLocaleString()}
            />
            <StatCard
              description="Exact duplicate rows"
              icon="duplicates"
              label="Duplicate rows"
              value={profile.quality.duplicate_rows.toLocaleString()}
            />
            <StatCard
              description="Columns with missing values"
              icon="missing"
              label="Columns with missing"
              value={profile.columns
                .filter((column) => column.missing_count > 0)
                .length.toLocaleString()}
            />
          </div>
        )}
      </div>

      {isLoading && (
        <div
          className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-5 py-6 text-sm text-slate-600 shadow-sm"
          role="status"
        >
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
          Loading dataset profileâ€¦
        </div>
      )}

      {!isLoading && error && (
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
            Retry profile
          </button>
        </div>
      )}

      {!isLoading && !error && !profile && (
        <div
          className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5 sm:flex-row sm:items-center sm:justify-between"
          role="alert"
        >
          <p className="text-sm leading-6 text-amber-900">
            Dataset information is unavailable or malformed.
          </p>
          <button
            className="inline-flex min-h-10 shrink-0 items-center justify-center rounded-lg border border-amber-300 bg-white px-4 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700"
            onClick={onRetry}
            type="button"
          >
            Retry profile
          </button>
        </div>
      )}

      {!isLoading && !error && profile && (
        <>
          <section
            aria-labelledby="columns-heading"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            id="dataset-column-information"
          >
            <div className="mb-4">
              <h3 className="text-base font-semibold text-slate-900" id="columns-heading">
                Columns
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Data types, missing values, and unique values from the profile.
              </p>
            </div>
            <ColumnTable columns={profile.columns} />
          </section>

          <section
            aria-labelledby="preview-heading"
            className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
            id="dataset-data-preview"
          >
            <div className="mb-4">
              <h3 className="text-base font-semibold text-slate-900" id="preview-heading">
                Data preview
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Showing up to the first 10 rows returned by the backend.
              </p>
            </div>
            <DataPreview profile={profile} />
          </section>
        </>
      )}
    </section>
  )
}
