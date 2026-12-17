import { useEffect, useRef, useState } from 'react'
import { BackendStatus, type ConnectionState } from './components/BackendStatus'
import { DataQualitySection } from './components/DataQualitySection'
import { DatasetEmptyState } from './components/DatasetEmptyState'
import { DatasetInsightsSection } from './components/DatasetInsightsSection'
import { DatasetProfileSection } from './components/DatasetProfileSection'
import { DatasetUpload } from './components/DatasetUpload'
import { Sidebar } from './components/Sidebar'
import { StatisticalAnalyticsSection } from './components/StatisticalAnalyticsSection'
import {
  checkBackendHealth,
  DatasetEDAError,
  DatasetProfileError,
  getDatasetEDA,
  getDatasetProfile,
  type DatasetEDAResponse,
  type DatasetProfileResponse,
  type DatasetUploadResponse,
} from './services/api'

function App() {
  const [connection, setConnection] = useState<ConnectionState>('loading')
  const [connectionError, setConnectionError] = useState<string | null>(null)
  const [uploadedDataset, setUploadedDataset] = useState<DatasetUploadResponse | null>(null)
  const [datasetProfile, setDatasetProfile] = useState<DatasetProfileResponse | null>(null)
  const [isProfileLoading, setIsProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [datasetEda, setDatasetEda] = useState<DatasetEDAResponse | null>(null)
  const [isEdaLoading, setIsEdaLoading] = useState(false)
  const [edaError, setEdaError] = useState<string | null>(null)
  const profileRequestId = useRef(0)
  const edaRequestId = useRef(0)
  const edaLoadedUploadId = useRef<string | null>(null)

  function markBackendConnected() {
    setConnection('connected')
    setConnectionError(null)
  }

  function markBackendDisconnected(message: string) {
    setConnection('disconnected')
    setConnectionError(message)
  }

  useEffect(() => {
    let active = true

    checkBackendHealth()
      .then(() => {
        if (active) {
          markBackendConnected()
        }
      })
      .catch((error: unknown) => {
        if (active) {
          markBackendDisconnected(
            error instanceof TypeError
              ? 'Could not connect to the backend.'
              : error instanceof Error
                ? error.message
                : 'Unable to reach the backend.',
          )
        }
      })

    return () => {
      active = false
    }
  }, [])

  async function loadDatasetProfile(uploadId: string) {
    const requestId = ++profileRequestId.current
    setDatasetProfile(null)
    setProfileError(null)
    setIsProfileLoading(true)

    try {
      const profile = await getDatasetProfile(uploadId)
      if (requestId === profileRequestId.current) {
        setDatasetProfile(profile)
        markBackendConnected()
        void loadDatasetEda(uploadId)
      }
    } catch (error: unknown) {
      if (requestId === profileRequestId.current) {
        if (error instanceof DatasetProfileError) {
          setProfileError(error.message)
        } else if (error instanceof TypeError) {
          const message = 'Could not connect to the server to load this profile. Please retry.'
          setProfileError(message)
          markBackendDisconnected(message)
        } else {
          setProfileError('The dataset profile could not be loaded. Please retry.')
        }
      }
    } finally {
      if (requestId === profileRequestId.current) {
        setIsProfileLoading(false)
      }
    }
  }

  async function loadDatasetEda(uploadId: string, force = false) {
    if (!force && edaLoadedUploadId.current === uploadId) {
      return
    }

    const requestId = ++edaRequestId.current
    setDatasetEda(null)
    setEdaError(null)
    setIsEdaLoading(true)

    try {
      const eda = await getDatasetEDA(uploadId)
      if (requestId === edaRequestId.current) {
        setDatasetEda(eda)
        edaLoadedUploadId.current = uploadId
        markBackendConnected()
      }
    } catch (error: unknown) {
      if (requestId === edaRequestId.current) {
        if (error instanceof DatasetEDAError) {
          setEdaError(error.message)
        } else if (error instanceof TypeError) {
          const message = 'Could not connect to the server to load statistical analytics. Please retry.'
          setEdaError(message)
          markBackendDisconnected(message)
        } else {
          setEdaError('Statistical analytics could not be loaded. Please retry.')
        }
      }
    } finally {
      if (requestId === edaRequestId.current) {
        setIsEdaLoading(false)
      }
    }
  }

  function handleUploadComplete(result: DatasetUploadResponse) {
    markBackendConnected()
    edaRequestId.current += 1
    edaLoadedUploadId.current = null
    setUploadedDataset(result)
    setDatasetEda(null)
    setIsEdaLoading(false)
    setEdaError(null)
    void loadDatasetProfile(result.upload_id)
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 lg:flex">
      <Sidebar />

      <div className="min-w-0 flex-1">
        <header className="border-b border-slate-200 bg-white">
          <div className="mx-auto flex max-w-7xl flex-col gap-3 px-5 py-5 sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-500">
                Workspace
              </p>
              <h1 className="mt-1 text-xl font-semibold tracking-tight text-slate-900">
                AI Data Analyst
              </h1>
            </div>
            <BackendStatus state={connection} error={connectionError} />
          </div>
        </header>

        <main
          id="dashboard"
          className="mx-auto max-w-7xl space-y-8 px-5 py-8 sm:px-8 sm:py-10"
        >
          <section className="flex flex-col gap-6 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="max-w-2xl">
              <p className="text-sm font-medium text-indigo-700">Your analytics workspace</p>
              <h2 className="mt-2 text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
                Welcome to your dashboard
              </h2>
              <p className="mt-3 text-sm leading-6 text-slate-600 sm:text-base">
                Bring your data into one place and get ready to explore clear,
                useful insights.
              </p>
            </div>
            <a
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600"
              href="#dataset-upload"
            >
              <svg
                aria-hidden="true"
                className="size-4"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
              >
                <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4" />
              </svg>
              Upload dataset
            </a>
          </section>

          <DatasetUpload
            onConnectionError={() =>
              markBackendDisconnected(
                'Could not connect to the backend. Check your connection and try again.',
              )
            }
            onUploadComplete={handleUploadComplete}
          />

          {uploadedDataset && (
            <DatasetProfileSection
              error={profileError}
              isLoading={isProfileLoading}
              onRetry={() => void loadDatasetProfile(uploadedDataset.upload_id)}
              profile={datasetProfile}
              uploadedDataset={uploadedDataset}
            />
          )}

          <StatisticalAnalyticsSection
            data={datasetEda}
            error={edaError}
            hasDataset={uploadedDataset !== null}
            isLoading={isEdaLoading}
            isProfileLoading={isProfileLoading}
            onRetry={() => {
              if (uploadedDataset) {
                void loadDatasetEda(uploadedDataset.upload_id, true)
              }
            }}
            profileReady={datasetProfile?.upload_id === uploadedDataset?.upload_id}
          />

          <DataQualitySection
            eda={datasetEda}
            edaError={edaError}
            hasDataset={uploadedDataset !== null}
            isEdaLoading={isEdaLoading}
            isProfileLoading={isProfileLoading}
            profile={datasetProfile}
          />

          <DatasetInsightsSection
            data={datasetEda}
            error={edaError}
            hasDataset={uploadedDataset !== null}
            isLoading={isEdaLoading}
            isProfileLoading={isProfileLoading}
          />

          <section aria-labelledby="recent-heading">
            <div className="mb-4 flex items-center justify-between gap-4">
              <div>
                <h2 id="recent-heading" className="text-base font-semibold text-slate-900">
                  Recent datasets
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Your latest work will be listed here.
                </p>
              </div>
            </div>
            <DatasetEmptyState uploadedDataset={uploadedDataset} />
          </section>
        </main>
      </div>
    </div>
  )
}

export default App
