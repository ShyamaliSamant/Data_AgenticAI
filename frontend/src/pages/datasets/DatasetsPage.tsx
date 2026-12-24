import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../auth/AuthContext'
import { DashboardLayout } from '../../components/layout/DashboardLayout'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { LoadingSpinner } from '../../components/ui/LoadingSpinner'
import {
  listDatasets,
  DatasetListError,
  type DatasetSummary,
  type DatasetUploadResponse,
} from '../../services/api'
import { DatasetCard } from './components/DatasetCard'
import { Pagination } from './components/Pagination'

const PAGE_SIZE = 20

export function DatasetsPage() {
  const { authenticatedRequest } = useAuth()
  const navigate = useNavigate()

  const [datasets, setDatasets] = useState<DatasetSummary[]>([])
  const [page, setPage] = useState(1)
  const [totalDatasets, setTotalDatasets] = useState(0)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [reloadTrigger, setReloadTrigger] = useState(0)

  useEffect(() => {
    let active = true

    async function loadDatasets() {
      setIsLoading(true)
      setError(null)

      try {
        const result = await listDatasets(authenticatedRequest(), {
          page,
          pageSize: PAGE_SIZE,
        })

        if (active) {
          setDatasets(result.items)
          setTotalDatasets(result.total)
        }
      } catch (err) {
        if (active) {
          if (err instanceof DatasetListError) {
            setError(err.message)
          } else if (err instanceof TypeError) {
            setError('Could not connect to the server. Please check your connection.')
          } else {
            setError('Failed to load datasets. Please try again.')
          }
        }
      } finally {
        if (active) {
          setIsLoading(false)
        }
      }
    }

    void loadDatasets()

    return () => {
      active = false
    }
  }, [authenticatedRequest, page, reloadTrigger])

  const handleSelectDataset = (uploadId: string) => {
    // Find the selected dataset to pass as state
    const selected = datasets.find((d) => d.upload_id === uploadId)
    if (selected) {
      // Convert DatasetSummary to DatasetUploadResponse format for workspace
      const datasetForWorkspace: DatasetUploadResponse = {
        upload_id: selected.upload_id,
        filename: selected.filename,
        file_type: selected.file_type,
        size_bytes: selected.size_bytes,
        status: 'uploaded',
      }

      // Navigate to workspace with dataset state
      navigate('/workspace', { state: { dataset: datasetForWorkspace } })
    }
  }

  const handlePageChange = (newPage: number) => {
    setPage(newPage)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const handleRetry = () => {
    setReloadTrigger((t) => t + 1)
  }

  const totalPages = Math.ceil(totalDatasets / PAGE_SIZE)

  return (
    <DashboardLayout pageTitle="My Datasets" pageSubtitle="Browse and manage your datasets">
      {/* Header */}
      <section className="flex flex-col gap-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-8">
        <div>
          <p className="text-sm font-medium text-indigo-700">Your data library</p>
          <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            My Datasets
          </h2>
          <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base">
            Browse, select, and analyze your uploaded datasets
          </p>
        </div>
        <button
          className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
          onClick={() => navigate('/upload')}
          type="button"
        >
          <svg
            aria-hidden="true"
            className="size-4"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            viewBox="0 0 24 24"
          >
            <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4" />
          </svg>
          Upload dataset
        </button>
      </section>

      {/* Content */}
      {isLoading ? (
        <Card>
          <div className="flex items-center justify-center p-12">
            <LoadingSpinner label="Loading datasets" />
          </div>
        </Card>
      ) : error ? (
        <Card>
          <EmptyState
            action={
              <button
                className="inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                onClick={handleRetry}
                type="button"
              >
                Try again
              </button>
            }
            description={error}
            icon={
              <svg
                className="size-6"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.5"
                viewBox="0 0 24 24"
              >
                <circle cx="12" cy="12" r="10" />
                <path d="M12 8v4m0 4h.01" />
              </svg>
            }
            title="Failed to load datasets"
          />
        </Card>
      ) : datasets.length === 0 ? (
        <Card>
          <EmptyState
            action={
              <button
                className="inline-flex min-h-10 items-center justify-center rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
                onClick={() => navigate('/upload')}
                type="button"
              >
                Upload your first dataset
              </button>
            }
            description="Upload a CSV or Excel file to get started with AI-powered data analysis"
            icon={
              <svg
                className="size-6"
                fill="none"
                stroke="currentColor"
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth="1.5"
                viewBox="0 0 24 24"
              >
                <ellipse cx="12" cy="5" rx="8" ry="3" />
                <path d="M4 5v7c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12v7c0 1.7 3.6 3 8 3s8-1.3 8-3v-7" />
              </svg>
            }
            title="No datasets yet"
          />
        </Card>
      ) : (
        <>
          {/* Dataset Grid */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {datasets.map((dataset) => (
              <DatasetCard
                dataset={dataset}
                key={dataset.upload_id}
                onSelect={handleSelectDataset}
              />
            ))}
          </div>

          {/* Pagination */}
          {totalPages > 1 && (
            <div className="flex justify-center">
              <Pagination
                currentPage={page}
                onPageChange={handlePageChange}
                totalPages={totalPages}
              />
            </div>
          )}

          {/* Results Summary */}
          <div className="text-center text-sm text-slate-500">
            Showing {(page - 1) * PAGE_SIZE + 1} to{' '}
            {Math.min(page * PAGE_SIZE, totalDatasets)} of {totalDatasets} datasets
          </div>
        </>
      )}
    </DashboardLayout>
  )
}
