import type { DatasetUploadResponse } from '../services/api'

interface DatasetEmptyStateProps {
  uploadedDataset: DatasetUploadResponse | null
}

export function DatasetEmptyState({ uploadedDataset }: DatasetEmptyStateProps) {
  if (uploadedDataset) {
    return (
      <article className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-indigo-50 text-indigo-700">
            <svg
              aria-hidden="true"
              className="size-5"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth="1.7"
            >
              <path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z" />
              <path d="M14 3v6h6" />
            </svg>
          </span>
          <div className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-slate-900">
              {uploadedDataset.filename}
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              {uploadedDataset.file_type.toUpperCase()} ·{' '}
              {uploadedDataset.size_bytes.toLocaleString()} bytes
            </p>
          </div>
        </div>
        <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800">
          <span aria-hidden="true" className="size-1.5 rounded-full bg-emerald-500" />
          Uploaded
        </span>
      </article>
    )
  }

  return (
    <div className="flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-slate-100 text-slate-500">
        <svg
          aria-hidden="true"
          className="size-6"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth="1.7"
        >
          <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
          <path d="M4 5.5v16M8 7h8m-8 4h8m-8 4h5" />
        </svg>
      </span>
      <h3 className="mt-4 text-sm font-semibold text-slate-900">No datasets yet</h3>
      <p className="mt-1 max-w-md text-sm leading-6 text-slate-500">
        Upload your first CSV or Excel file to get started. Your most recent
        dataset will appear here.
      </p>
    </div>
  )
}
