import { useEffect, useRef, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { type ConnectionState } from './components/BackendStatus'
import { AIChatPanel } from './components/AIChatPanel'
import { ConversationHistory } from './components/ConversationHistory'
import { DataQualitySection } from './components/DataQualitySection'
import { DatasetEmptyState } from './components/DatasetEmptyState'
import { DatasetInsightsSection } from './components/DatasetInsightsSection'
import { DatasetProfileSection } from './components/DatasetProfileSection'
import { DatasetUpload } from './components/DatasetUpload'
import { StatisticalAnalyticsSection } from './components/StatisticalAnalyticsSection'
import { DashboardLayout } from './components/layout/DashboardLayout'
import { useAuth } from './auth/AuthContext'
import {
  checkBackendHealth,
  ConversationError,
  DatasetEDAError,
  DatasetDeleteError,
  DatasetProfileError,
  deleteDataset,
  getConversation,
  getDatasetEDA,
  getDatasetProfile,
  type ConversationMessage,
  type DatasetEDAResponse,
  type DatasetProfileResponse,
  type DatasetUploadResponse,
} from './services/api'

function App() {
  const { user, authenticatedRequest } = useAuth()
  const location = useLocation()
  const [, setConnection] = useState<ConnectionState>('loading')
  const [, setConnectionError] = useState<string | null>(null)
  const [uploadedDataset, setUploadedDataset] = useState<DatasetUploadResponse | null>(null)
  const [datasetProfile, setDatasetProfile] = useState<DatasetProfileResponse | null>(null)
  const [isProfileLoading, setIsProfileLoading] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [datasetEda, setDatasetEda] = useState<DatasetEDAResponse | null>(null)
  const [isEdaLoading, setIsEdaLoading] = useState(false)
  const [edaError, setEdaError] = useState<string | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null)
  const [conversationMessages, setConversationMessages] = useState<ConversationMessage[]>([])
  const [isLoadingConversation, setIsLoadingConversation] = useState(false)
  const [conversationError, setConversationError] = useState<string | null>(null)
  const [conversationRefreshTrigger, setConversationRefreshTrigger] = useState(0)
  const profileRequestId = useRef(0)
  const edaRequestId = useRef(0)
  const conversationRequestId = useRef(0)
  const edaLoadedUploadId = useRef<string | null>(null)

  // Handle dataset passed via navigation state
  useEffect(() => {
    const state = location.state as { dataset?: DatasetUploadResponse } | null
    if (state?.dataset && state.dataset.upload_id !== uploadedDataset?.upload_id) {
      handleUploadComplete(state.dataset)
    }
  }, [location.state])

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
      const profile = await getDatasetProfile(uploadId, authenticatedRequest())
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
      const eda = await getDatasetEDA(uploadId, authenticatedRequest())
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
    setSelectedConversationId(null)
    setConversationMessages([])
    setConversationError(null)
    void loadDatasetProfile(result.upload_id)
  }

  async function loadConversationMessages(conversationId: string) {
    const requestId = ++conversationRequestId.current
    setConversationMessages([])
    setConversationError(null)
    setIsLoadingConversation(true)

    try {
      const conversation = await getConversation(conversationId, authenticatedRequest(), {
        pageSize: 100,
      })
      if (requestId === conversationRequestId.current) {
        setConversationMessages(conversation.messages)
      }
    } catch (error: unknown) {
      if (requestId === conversationRequestId.current) {
        if (error instanceof ConversationError) {
          setConversationError(error.message)
        } else {
          setConversationError('Could not load conversation messages.')
        }
      }
    } finally {
      if (requestId === conversationRequestId.current) {
        setIsLoadingConversation(false)
      }
    }
  }

  function handleSelectConversation(conversationId: string | null) {
    setSelectedConversationId(conversationId)
    setConversationMessages([])
    setConversationError(null)

    if (conversationId) {
      void loadConversationMessages(conversationId)
    }
  }

  function handleConversationCreated(conversationId: string) {
    setSelectedConversationId(conversationId)
    setConversationRefreshTrigger((n) => n + 1)
  }

  function handleConversationDeleted() {
    setSelectedConversationId(null)
    setConversationMessages([])
  }

  function refreshConversationHistory() {
    setConversationRefreshTrigger((n) => n + 1)
  }

  async function handleDeleteDataset() {
    if (!uploadedDataset || isDeleting) {
      return
    }
    if (!window.confirm(`Delete "${uploadedDataset.filename}"? This cannot be undone.`)) {
      return
    }

    setIsDeleting(true)
    setDeleteError(null)
    try {
      await deleteDataset(uploadedDataset.upload_id, authenticatedRequest())
      profileRequestId.current += 1
      edaRequestId.current += 1
      conversationRequestId.current += 1
      edaLoadedUploadId.current = null
      setUploadedDataset(null)
      setDatasetProfile(null)
      setDatasetEda(null)
      setProfileError(null)
      setEdaError(null)
      setSelectedConversationId(null)
      setConversationMessages([])
      setConversationError(null)
    } catch (error: unknown) {
      if (error instanceof DatasetDeleteError) {
        setDeleteError(error.message)
      } else if (error instanceof TypeError) {
        const message = 'Could not connect to the server to delete this dataset.'
        setDeleteError(message)
        markBackendDisconnected(message)
      } else {
        setDeleteError('The dataset could not be deleted. Please try again.')
      }
    } finally {
      setIsDeleting(false)
    }
  }

  return (
    <DashboardLayout
      pageTitle={
        location.pathname === '/workspace'
          ? 'Workspace'
          : location.pathname === '/datasets'
            ? 'My Datasets'
            : location.pathname === '/upload'
              ? 'Upload Dataset'
              : location.pathname === '/chat'
                ? 'AI Chat'
                : location.pathname === '/conversations'
                  ? 'Conversations'
                  : 'AI Data Analyst'
      }
      pageSubtitle="Analytics Workspace"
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
          onDelete={() => void handleDeleteDataset()}
          isDeleting={isDeleting}
          deleteError={deleteError}
          profile={datasetProfile}
          uploadedDataset={uploadedDataset}
        />
      )}

      <AIChatPanel
        auth={authenticatedRequest()}
        conversationId={selectedConversationId}
        conversationMessages={conversationMessages}
        conversationError={conversationError}
        dataset={uploadedDataset}
        isLoadingConversation={isLoadingConversation}
        onConversationCreated={handleConversationCreated}
        onMessageSent={refreshConversationHistory}
        sessionKey={user?.id ?? ''}
      />

      {uploadedDataset && (
        <ConversationHistory
          auth={authenticatedRequest()}
          datasetId={uploadedDataset.upload_id}
          onConversationDeleted={handleConversationDeleted}
          onSelectConversation={handleSelectConversation}
          refreshTrigger={conversationRefreshTrigger}
          selectedConversationId={selectedConversationId}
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
    </DashboardLayout>
  )
}

export default App
