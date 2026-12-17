interface BackendHealth {
  status: 'healthy'
  service: 'backend'
}

export interface DatasetUploadResponse {
  upload_id: string
  filename: string
  file_type: 'csv' | 'xlsx'
  size_bytes: number
  status: 'uploaded'
}

export interface DatasetShape {
  rows: number
  columns: number
}

export interface DatasetColumnProfile {
  name: string
  dtype: string
  missing_count: number
  missing_percentage: number
  unique_count: number
  category: 'numeric' | 'categorical'
}

export interface DatasetQualityProfile {
  total_missing_values: number
  duplicate_rows: number
  duplicate_percentage: number
}

export interface DatasetProfileResponse {
  upload_id: string
  filename: string
  file_type: 'csv' | 'xlsx'
  shape: DatasetShape
  preview: Array<Record<string, unknown>>
  columns: DatasetColumnProfile[]
  quality: DatasetQualityProfile
  numeric_columns: string[]
  categorical_columns: string[]
}

export type JsonValue =
  | string
  | number
  | boolean
  | null
  | JsonValue[]
  | { [key: string]: JsonValue }

export interface DatasetOverviewEDA {
  total_rows: number
  total_columns: number
  numeric_columns: number
  categorical_columns: number
  datetime_columns: number
  memory_usage_bytes: number
}

export interface NumericColumnEDA {
  count: number
  mean: number | null
  median: number | null
  mode: number | null
  standard_deviation: number | null
  variance: number | null
  minimum: number | null
  maximum: number | null
  percentiles: {
    '25': number | null
    '50': number | null
    '75': number | null
  }
  skewness: number | null
  missing_count: number
  infinite_count: number
}

export interface CategoryFrequency {
  value: JsonValue
  count: number
}

export interface CategoricalColumnEDA {
  count: number
  unique_count: number
  most_frequent_value: JsonValue
  most_frequent_count: number
  top_categories: CategoryFrequency[]
  missing_count: number
}

export interface DatasetEDAQuality {
  total_missing_values: number | null
  duplicate_rows: number | null
  duplicate_percentage: number | null
  completeness_percentage: number | null
}

export interface DatasetEDAInsight {
  type: string
  severity: string
  title: string
  description: string
  related_columns: string[]
}

export interface DatasetEDAResponse {
  upload_id: string
  filename: string
  file_type: 'csv' | 'xlsx'
  overview: DatasetOverviewEDA
  numeric_analysis: Record<string, NumericColumnEDA>
  categorical_analysis: Record<string, CategoricalColumnEDA>
  correlation_matrix: Record<string, Record<string, number | null>>
  correlation_message: string | null
  data_quality: DatasetEDAQuality | null
  insights: DatasetEDAInsight[] | null
}

export class DatasetUploadError extends Error {}
export class DatasetProfileError extends Error {}
export class DatasetEDAError extends Error {}

function getApiBaseUrl(): string {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '')
  if (!baseUrl) {
    throw new Error('VITE_API_BASE_URL is not configured.')
  }
  return baseUrl
}

function isBackendHealth(value: unknown): value is BackendHealth {
  return (
    typeof value === 'object' &&
    value !== null &&
    'status' in value &&
    value.status === 'healthy' &&
    'service' in value &&
    value.service === 'backend'
  )
}

function isDatasetUploadResponse(value: unknown): value is DatasetUploadResponse {
  return (
    typeof value === 'object' &&
    value !== null &&
    'upload_id' in value &&
    typeof value.upload_id === 'string' &&
    'filename' in value &&
    typeof value.filename === 'string' &&
    'file_type' in value &&
    (value.file_type === 'csv' || value.file_type === 'xlsx') &&
    'size_bytes' in value &&
    typeof value.size_bytes === 'number' &&
    Number.isSafeInteger(value.size_bytes) &&
    value.size_bytes >= 0 &&
    'status' in value &&
    value.status === 'uploaded'
  )
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isNonNegativeInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isFiniteNumberOrNull(value: unknown): value is number | null {
  return value === null || (typeof value === 'number' && Number.isFinite(value))
}

function isPercentage(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 100
}

function isJsonValue(value: unknown): value is JsonValue {
  if (
    value === null ||
    typeof value === 'string' ||
    typeof value === 'boolean' ||
    (typeof value === 'number' && Number.isFinite(value))
  ) {
    return true
  }
  if (Array.isArray(value)) {
    return value.every(isJsonValue)
  }
  return isRecord(value) && Object.values(value).every(isJsonValue)
}

function isDatasetColumnProfile(value: unknown): value is DatasetColumnProfile {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    typeof value.dtype === 'string' &&
    isNonNegativeInteger(value.missing_count) &&
    isPercentage(value.missing_percentage) &&
    isNonNegativeInteger(value.unique_count) &&
    (value.category === 'numeric' || value.category === 'categorical')
  )
}

function isDatasetProfileResponse(value: unknown): value is DatasetProfileResponse {
  return (
    isRecord(value) &&
    typeof value.upload_id === 'string' &&
    typeof value.filename === 'string' &&
    (value.file_type === 'csv' || value.file_type === 'xlsx') &&
    isRecord(value.shape) &&
    isNonNegativeInteger(value.shape.rows) &&
    isNonNegativeInteger(value.shape.columns) &&
    Array.isArray(value.preview) &&
    value.preview.every(isRecord) &&
    Array.isArray(value.columns) &&
    value.columns.every(isDatasetColumnProfile) &&
    isRecord(value.quality) &&
    isNonNegativeInteger(value.quality.total_missing_values) &&
    isNonNegativeInteger(value.quality.duplicate_rows) &&
    isPercentage(value.quality.duplicate_percentage) &&
    Array.isArray(value.numeric_columns) &&
    value.numeric_columns.every((column) => typeof column === 'string') &&
    Array.isArray(value.categorical_columns) &&
    value.categorical_columns.every((column) => typeof column === 'string')
  )
}

function isDatasetOverviewEDA(value: unknown): value is DatasetOverviewEDA {
  return (
    isRecord(value) &&
    isNonNegativeInteger(value.total_rows) &&
    isNonNegativeInteger(value.total_columns) &&
    isNonNegativeInteger(value.numeric_columns) &&
    isNonNegativeInteger(value.categorical_columns) &&
    isNonNegativeInteger(value.datetime_columns) &&
    isNonNegativeInteger(value.memory_usage_bytes)
  )
}

function isNumericColumnEDA(value: unknown): value is NumericColumnEDA {
  return (
    isRecord(value) &&
    isNonNegativeInteger(value.count) &&
    isFiniteNumberOrNull(value.mean) &&
    isFiniteNumberOrNull(value.median) &&
    isFiniteNumberOrNull(value.mode) &&
    isFiniteNumberOrNull(value.standard_deviation) &&
    isFiniteNumberOrNull(value.variance) &&
    isFiniteNumberOrNull(value.minimum) &&
    isFiniteNumberOrNull(value.maximum) &&
    isRecord(value.percentiles) &&
    isFiniteNumberOrNull(value.percentiles['25']) &&
    isFiniteNumberOrNull(value.percentiles['50']) &&
    isFiniteNumberOrNull(value.percentiles['75']) &&
    isFiniteNumberOrNull(value.skewness) &&
    isNonNegativeInteger(value.missing_count) &&
    isNonNegativeInteger(value.infinite_count)
  )
}

function isCategoryFrequency(value: unknown): value is CategoryFrequency {
  return (
    isRecord(value) &&
    isJsonValue(value.value) &&
    isNonNegativeInteger(value.count)
  )
}

function isCategoricalColumnEDA(value: unknown): value is CategoricalColumnEDA {
  return (
    isRecord(value) &&
    isNonNegativeInteger(value.count) &&
    isNonNegativeInteger(value.unique_count) &&
    isJsonValue(value.most_frequent_value) &&
    isNonNegativeInteger(value.most_frequent_count) &&
    Array.isArray(value.top_categories) &&
    value.top_categories.length <= 10 &&
    value.top_categories.every(isCategoryFrequency) &&
    isNonNegativeInteger(value.missing_count)
  )
}

function nullableNonNegativeInteger(value: unknown): number | null {
  return isNonNegativeInteger(value) ? value : null
}

function nullablePercentage(value: unknown): number | null {
  return isPercentage(value) ? value : null
}

function parseDatasetEDAQuality(value: unknown): DatasetEDAQuality | null {
  if (!isRecord(value)) {
    return null
  }

  return {
    total_missing_values: nullableNonNegativeInteger(value.total_missing_values),
    duplicate_rows: nullableNonNegativeInteger(value.duplicate_rows),
    duplicate_percentage: nullablePercentage(value.duplicate_percentage),
    completeness_percentage: nullablePercentage(value.completeness_percentage),
  }
}

function isDatasetEDAInsight(value: unknown): value is DatasetEDAInsight {
  return (
    isRecord(value) &&
    typeof value.type === 'string' &&
    typeof value.severity === 'string' &&
    typeof value.title === 'string' &&
    typeof value.description === 'string' &&
    Array.isArray(value.related_columns) &&
    value.related_columns.every((column) => typeof column === 'string')
  )
}

function isNumericAnalysis(value: unknown): value is Record<string, NumericColumnEDA> {
  return isRecord(value) && Object.values(value).every(isNumericColumnEDA)
}

function isCategoricalAnalysis(
  value: unknown,
): value is Record<string, CategoricalColumnEDA> {
  return isRecord(value) && Object.values(value).every(isCategoricalColumnEDA)
}

function isCorrelationMatrix(
  value: unknown,
): value is Record<string, Record<string, number | null>> {
  if (!isRecord(value)) {
    return false
  }

  const correlationColumns = Object.keys(value)
  return correlationColumns.every((rowName) => {
    const row = value[rowName]
    return (
      isRecord(row) &&
      Object.keys(row).length === correlationColumns.length &&
      correlationColumns.every((columnName) => {
        const coefficient = row[columnName]
        return (
          Object.prototype.hasOwnProperty.call(row, columnName) &&
          (coefficient === null ||
            (typeof coefficient === 'number' &&
              Number.isFinite(coefficient) &&
              coefficient >= -1 &&
              coefficient <= 1))
        )
      })
    )
  })
}

function parseDatasetEDAResponse(value: unknown): DatasetEDAResponse | null {
  if (!isRecord(value)) {
    return null
  }

  const {
    upload_id,
    filename,
    file_type,
    overview,
    numeric_analysis,
    categorical_analysis,
    correlation_matrix,
    correlation_message,
  } = value

  if (
    typeof upload_id !== 'string' ||
    typeof filename !== 'string' ||
    (file_type !== 'csv' && file_type !== 'xlsx') ||
    !isDatasetOverviewEDA(overview) ||
    !isNumericAnalysis(numeric_analysis) ||
    !isCategoricalAnalysis(categorical_analysis) ||
    !isCorrelationMatrix(correlation_matrix) ||
    (correlation_message !== null && typeof correlation_message !== 'string')
  ) {
    return null
  }

  return {
    upload_id,
    filename,
    file_type,
    overview,
    numeric_analysis,
    categorical_analysis,
    correlation_matrix,
    correlation_message,
    data_quality: parseDatasetEDAQuality(value.data_quality),
    insights: Array.isArray(value.insights)
      ? value.insights.filter(isDatasetEDAInsight)
      : null,
  }
}

async function getErrorDetail(response: Response): Promise<string | null> {
  const body: unknown = await response.json().catch(() => null)
  if (
    typeof body === 'object' &&
    body !== null &&
    'detail' in body &&
    typeof body.detail === 'string'
  ) {
    return body.detail
  }
  return null
}

function profileErrorMessage(status: number, detail: string | null): string {
  if (status === 400) {
    if (detail === 'Invalid upload ID.') {
      return 'This dataset reference is invalid. Upload the dataset again to create a new profile.'
    }
    return 'The dataset profile could not be loaded because the file or upload ID is invalid.'
  }
  if (status === 404) {
    return 'The uploaded dataset could not be found. Try again or upload the file again.'
  }
  if (status === 413) {
    return 'This dataset exceeds the server processing limits and cannot be profiled.'
  }
  if (status === 422) {
    if (detail === 'Workbook does not contain a readable worksheet.') {
      return 'This workbook does not contain a readable worksheet.'
    }
    return 'The dataset could not be processed. Check that the file is a readable CSV or XLSX.'
  }
  if (status >= 500) {
    return 'The server could not load the dataset profile right now. Please try again.'
  }
  return `Could not load the dataset profile (HTTP ${status}). Please try again.`
}

function edaErrorMessage(status: number, detail: string | null): string {
  if (status === 400 && detail === 'Invalid upload ID.') {
    return 'This dataset reference is invalid. Upload the dataset again to analyze it.'
  }
  if (status === 404) {
    return 'The uploaded dataset could not be found. Try uploading it again.'
  }
  if (status === 413) {
    return 'This dataset exceeds the server processing limits and cannot be analyzed.'
  }
  if (status === 422) {
    return 'The dataset could not be analyzed. Check that the file is a readable CSV or XLSX.'
  }
  if (status >= 500) {
    return 'The server could not analyze this dataset right now. Please try again.'
  }
  return `Could not load statistical analytics (HTTP ${status}). Please try again.`
}

function uploadErrorMessage(status: number, detail: string | null): string {
  if (status === 400) {
    if (detail === 'Uploaded file is empty.') {
      return 'That file is empty. Choose a non-empty CSV or XLSX file.'
    }
    if (detail === 'CSV files must use UTF-8 encoding.') {
      return 'This CSV must use UTF-8 encoding. Save it as UTF-8 and try again.'
    }
    if (detail === 'Invalid XLSX file structure.') {
      return 'This Excel workbook appears invalid or corrupted. Check the file and try again.'
    }
    return 'The server could not validate this file. Check its format and try again.'
  }
  if (status === 413) {
    return 'This file exceeds the 10 MiB upload limit.'
  }
  if (status === 415) {
    return 'Unsupported file type. Choose a .csv or .xlsx file.'
  }
  if (status >= 500) {
    return 'The server could not save this file right now. Please try again.'
  }
  return `Upload failed (HTTP ${status}). Please try again.`
}

export async function checkBackendHealth(): Promise<BackendHealth> {
  const response = await fetch(`${getApiBaseUrl()}/api/health`)
  if (!response.ok) {
    throw new Error(`Backend health check failed (${response.status}).`)
  }

  const payload: unknown = await response.json()
  if (!isBackendHealth(payload)) {
    throw new Error('Backend returned an unexpected health response.')
  }

  return payload
}

export async function uploadDataset(file: File): Promise<DatasetUploadResponse> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await fetch(`${getApiBaseUrl()}/api/datasets/upload`, {
    method: 'POST',
    body: formData,
  })

  if (!response.ok) {
    const detail = await getErrorDetail(response)
    throw new DatasetUploadError(uploadErrorMessage(response.status, detail))
  }

  const payload: unknown = await response.json()
  if (!isDatasetUploadResponse(payload)) {
    throw new Error('The server returned an unexpected upload response.')
  }

  return payload
}

export async function getDatasetProfile(
  uploadId: string,
): Promise<DatasetProfileResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/api/datasets/${encodeURIComponent(uploadId)}/profile`,
  )

  if (!response.ok) {
    const detail = await getErrorDetail(response)
    throw new DatasetProfileError(profileErrorMessage(response.status, detail))
  }

  const payload: unknown = await response.json().catch(() => null)
  if (!isDatasetProfileResponse(payload) || payload.upload_id !== uploadId) {
    throw new DatasetProfileError(
      'The server returned incomplete or unexpected dataset information. Please retry.',
    )
  }

  return payload
}

export async function getDatasetEDA(uploadId: string): Promise<DatasetEDAResponse> {
  const response = await fetch(
    `${getApiBaseUrl()}/api/datasets/${encodeURIComponent(uploadId)}/eda`,
  )

  if (!response.ok) {
    const detail = await getErrorDetail(response)
    throw new DatasetEDAError(edaErrorMessage(response.status, detail))
  }

  const payload: unknown = await response.json().catch(() => null)
  const eda = parseDatasetEDAResponse(payload)
  if (!eda || eda.upload_id !== uploadId) {
    throw new DatasetEDAError(
      'The server returned incomplete or unexpected statistical analytics. Please retry.',
    )
  }

  return eda
}
