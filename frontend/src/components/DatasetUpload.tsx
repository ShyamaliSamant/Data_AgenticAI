import { useRef, useState, type DragEvent } from 'react'
import {
  DatasetUploadError,
  type DatasetUploadResponse,
  uploadDataset,
} from '../services/api'
import { useAuth } from '../auth/AuthContext'

const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

interface DatasetUploadProps {
  onUploadComplete: (result: DatasetUploadResponse) => void
  onConnectionError: () => void
}

function formatFileSize(sizeBytes: number): string {
  if (sizeBytes < 1024 * 1024) {
    const kilobytes = Math.max(1, Math.round(sizeBytes / 1024))
    return `${kilobytes} KB`
  }
  return `${(sizeBytes / (1024 * 1024)).toFixed(2)} MiB`
}

function validationMessage(file: File): string | null {
  const extensionSeparator = file.name.lastIndexOf('.')
  const extension =
    extensionSeparator >= 0 ? file.name.slice(extensionSeparator + 1).toLowerCase() : ''
  if (extension !== 'csv' && extension !== 'xlsx') {
    return 'Unsupported file type. Choose a .csv or .xlsx file.'
  }
  if (file.size === 0) {
    return 'That file is empty. Choose a non-empty CSV or XLSX file.'
  }
  if (file.size > MAX_FILE_SIZE_BYTES) {
    return 'This file exceeds the 10 MiB upload limit.'
  }
  return null
}

export function DatasetUpload({
  onUploadComplete,
  onConnectionError,
}: DatasetUploadProps) {
  const { authenticatedRequest } = useAuth()
  const inputRef = useRef<HTMLInputElement>(null)
  const uploadInProgress = useRef(false)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [uploadResult, setUploadResult] = useState<DatasetUploadResponse | null>(null)

  function resetFileInput() {
    if (inputRef.current) {
      inputRef.current.value = ''
    }
  }

  function selectFile(file: File | undefined) {
    if (!file) {
      return
    }

    resetFileInput()
    setUploadResult(null)
    const validationError = validationMessage(file)
    setErrorMessage(validationError)
    setSelectedFile(validationError ? null : file)
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault()
    setIsDragging(false)
    if (uploadInProgress.current) {
      return
    }

    const files = Array.from(event.dataTransfer.files)
    if (files.length !== 1) {
      setSelectedFile(null)
      setUploadResult(null)
      setErrorMessage('Choose one dataset file at a time.')
      return
    }
    selectFile(files[0])
  }

  async function handleUpload() {
    if (!selectedFile || uploadInProgress.current) {
      return
    }

    uploadInProgress.current = true
    setIsUploading(true)
    setErrorMessage(null)
    setUploadResult(null)
    try {
      const result = await uploadDataset(selectedFile, authenticatedRequest())
      setUploadResult(result)
      setSelectedFile(null)
      onUploadComplete(result)
      resetFileInput()
    } catch (error: unknown) {
      if (error instanceof DatasetUploadError) {
        setErrorMessage(error.message)
      } else if (error instanceof TypeError) {
        setErrorMessage('Could not connect to the server. Check your connection and try again.')
        onConnectionError()
      } else {
        setErrorMessage('The upload could not be completed. Please try again.')
      }
    } finally {
      uploadInProgress.current = false
      setIsUploading(false)
    }
  }

  function removeSelectedFile() {
    setSelectedFile(null)
    setErrorMessage(null)
    setUploadResult(null)
    resetFileInput()
  }

  return (
    <section
      aria-labelledby="dataset-upload-heading"
      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
      id="dataset-upload"
    >
      <div className="mb-5">
        <h2
          className="text-base font-semibold text-slate-900"
          id="dataset-upload-heading"
        >
          Upload a dataset
        </h2>
        <p className="mt-1 text-sm leading-6 text-slate-500">
          Add a CSV or Excel workbook to your workspace. Files are limited to 10 MiB.
        </p>
      </div>

      <div
        aria-label="Dataset file drop area"
        className={`flex flex-col items-center rounded-xl border-2 border-dashed px-5 py-8 text-center transition-colors sm:py-10 ${
          isDragging
            ? 'border-indigo-500 bg-indigo-50'
            : 'border-slate-300 bg-slate-50/70'
        }`}
        aria-disabled={isUploading}
        onDragEnter={() => {
          if (!uploadInProgress.current) {
            setIsDragging(true)
          }
        }}
        onDragLeave={() => setIsDragging(false)}
        onDragOver={(event) => {
          event.preventDefault()
          if (!uploadInProgress.current) {
            setIsDragging(true)
          }
        }}
        onDrop={handleDrop}
        role="group"
      >
        <span className="grid size-11 place-items-center rounded-full bg-indigo-50 text-indigo-700">
          <svg
            aria-hidden="true"
            className="size-5"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.8"
          >
            <path d="M12 16V4m0 0L7 9m5-5 5 5M4 16v4h16v-4" />
          </svg>
        </span>
        <p className="mt-3 text-sm font-medium text-slate-800">
          Drag and drop your file here
        </p>
        <p className="mt-1 text-sm text-slate-500">or</p>
        <button
          className="mt-3 inline-flex min-h-10 items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60"
          disabled={isUploading}
          onClick={() => inputRef.current?.click()}
          type="button"
        >
          Browse files
        </button>
        <input
          accept=".csv,.xlsx"
          aria-hidden="true"
          aria-describedby="dataset-upload-guidance"
          className="hidden"
          disabled={isUploading}
          onChange={(event) => selectFile(event.currentTarget.files?.[0])}
          ref={inputRef}
          tabIndex={-1}
          type="file"
        />
        <p className="mt-3 text-xs text-slate-500" id="dataset-upload-guidance">
          CSV or XLSX Â· Maximum file size 10 MiB
        </p>
      </div>

      {selectedFile && (
        <div className="mt-4 flex flex-col gap-3 rounded-lg border border-slate-200 bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600">
              <svg
                aria-hidden="true"
                className="size-4"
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
              <p className="truncate text-sm font-medium text-slate-800">
                {selectedFile.name}
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                {formatFileSize(selectedFile.size)}
              </p>
            </div>
          </div>
          <button
            className="self-start rounded-md px-2 py-1 text-sm font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 sm:self-auto"
            disabled={isUploading}
            onClick={removeSelectedFile}
            type="button"
          >
            Remove
          </button>
        </div>
      )}

      {errorMessage && (
        <p className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800" role="alert">
          {errorMessage}
        </p>
      )}

      {uploadResult && (
        <div
          className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3"
          role="status"
        >
          <p className="text-sm font-semibold text-emerald-900">
            Upload complete: {uploadResult.filename}
          </p>
          <p className="mt-1 break-all text-xs text-emerald-800">
            Upload ID: {uploadResult.upload_id}
          </p>
        </div>
      )}

      <div className="mt-5 flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs leading-5 text-slate-500">
          The server checks file contents and size before saving.
        </p>
        <button
          className="inline-flex min-h-10 shrink-0 items-center justify-center gap-2 rounded-lg bg-indigo-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-600 disabled:cursor-not-allowed disabled:bg-slate-300 disabled:text-slate-600 disabled:shadow-none"
          disabled={!selectedFile || isUploading}
          onClick={handleUpload}
          type="button"
        >
          {isUploading && (
            <svg
              aria-hidden="true"
              className="size-4 animate-spin"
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
          )}
          {isUploading ? 'Uploadingâ€¦' : 'Upload dataset'}
        </button>
      </div>
    </section>
  )
}
