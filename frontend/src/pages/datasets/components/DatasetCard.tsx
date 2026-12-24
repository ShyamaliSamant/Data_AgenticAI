import { Card } from '../../../components/ui/Card'
import { Badge } from '../../../components/ui/Badge'
import type { DatasetSummary } from '../../../services/api'
import { formatFileSize, formatRelativeDate } from '../../../utils/formatting'

export interface DatasetCardProps {
  dataset: DatasetSummary
  onSelect: (uploadId: string) => void
}

export function DatasetCard({ dataset, onSelect }: DatasetCardProps) {
  const fileTypeBadgeVariant = dataset.file_type === 'csv' ? 'info' : 'success'

  return (
    <Card
      className="group cursor-pointer transition-shadow hover:shadow-md"
      onClick={() => onSelect(dataset.upload_id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          onSelect(dataset.upload_id)
        }
      }}
      role="button"
      tabIndex={0}
      variant="interactive"
    >
      <div className="p-6">
        {/* File Icon */}
        <div className="mb-4 inline-flex size-12 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600 group-hover:bg-indigo-100">
          <svg
            aria-hidden="true"
            className="size-6"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path d="M9 12h6m-6 4h6m2 5H7a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h5.586a1 1 0 0 1 .707.293l5.414 5.414a1 1 0 0 1 .293.707V19a2 2 0 0 1-2 2z" />
          </svg>
        </div>

        {/* Filename */}
        <h3 className="truncate text-base font-semibold text-slate-900" title={dataset.filename}>
          {dataset.filename}
        </h3>

        {/* Metadata */}
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <Badge variant={fileTypeBadgeVariant}>
            {dataset.file_type.toUpperCase()}
          </Badge>
          <span className="text-xs text-slate-500">
            {formatFileSize(dataset.size_bytes)}
          </span>
          <span className="text-xs text-slate-400">â€¢</span>
          <time className="text-xs text-slate-500" dateTime={dataset.created_at}>
            {formatRelativeDate(dataset.created_at)}
          </time>
        </div>
      </div>
    </Card>
  )
}
