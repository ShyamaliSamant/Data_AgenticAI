interface BackendHealth {
  status: 'healthy'
  service: 'backend'
}

export interface UserPublic {
  id: string
  name: string
  email: string
  created_at: string
  updated_at: string
  is_active: boolean
}

export interface LoginResponse {
  access_token: string
  token_type: 'bearer'
  expires_in: number
  user: UserPublic
}

export interface AuthenticatedRequest {
  accessToken: string
  onUnauthorized: () => void
}

export interface DatasetUploadResponse {
  upload_id: string
  filename: string
  file_type: 'csv' | 'xlsx'
  size_bytes: number
  status: 'uploaded'
}

export interface DatasetSummary {
  upload_id: string
  filename: string
  file_type: 'csv' | 'xlsx'
  size_bytes: number
  created_at: string
}

export interface DatasetListResponse {
  items: DatasetSummary[]
  page: number
  page_size: number
  total: number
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

export type AIQueryCategory =
  | 'dataset_overview'
  | 'column_statistics'
  | 'missing_values'
  | 'duplicate_analysis'
  | 'correlation'
  | 'comparison'
  | 'trend_analysis'
  | 'chart_recommendation'
  | 'unsupported_or_ambiguous'

export type AIQueryStatus = 'classified' | 'ambiguous' | 'unsupported'

export interface AIColumnReference {
  name: string
  semantic_type: 'numeric' | 'categorical' | 'datetime' | 'boolean'
}

export interface AIChatResponse {
  answer: string
  dataset_id: string
  conversation_id: string
  query_category: AIQueryCategory
  query_status: AIQueryStatus
  referenced_columns: AIColumnReference[]
  provider?: 'gemini' | 'groq' | 'openai' | null
  model?: string | null
  limitations: string[]
}

export class DatasetUploadError extends Error {}
export class DatasetProfileError extends Error {}
export class DatasetEDAError extends Error {}
export class DatasetDeleteError extends Error {}
export class DatasetListError extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.name = 'DatasetListError'
    this.status = status
  }
}
export class AuthenticationRequestError extends Error {}
export class UnauthorizedApiError extends Error {}
export class AIChatError extends Error {
  readonly status: number
  readonly retryable: boolean

  constructor(
    message: string,
    status: number,
    retryable: boolean,
  ) {
    super(message)
    this.name = 'AIChatError'
    this.status = status
    this.retryable = retryable
  }
}

function getApiBaseUrl(): string {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '')
  if (!baseUrl) {
    throw new Error('VITE_API_BASE_URL is not configured.')
  }
  return baseUrl
}

async function apiRequest(
  path: string,
  init: RequestInit = {},
  auth?: AuthenticatedRequest,
): Promise<Response> {
  const headers = new Headers(init.headers)
  if (auth) {
    headers.set('Authorization', `Bearer ${auth.accessToken}`)
  }

  const response = await fetch(`${getApiBaseUrl()}${path}`, {
    ...init,
    headers,
  })

  if (response.status === 401 && auth) {
    auth.onUnauthorized()
    throw new UnauthorizedApiError('Your session has expired. Please sign in again.')
  }

  return response
}

function isUserPublic(value: unknown): value is UserPublic {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.email === 'string' &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string' &&
    typeof value.is_active === 'boolean'
  )
}

function authenticationErrorMessage(status: number): string {
  if (status === 401) {
    return 'Invalid email or password.'
  }
  if (status === 409) {
    return 'An account with this email is already registered.'
  }
  if (status === 422) {
    return 'Check the submitted information and try again.'
  }
  if (status >= 500) {
    return 'The authentication service is unavailable. Please try again.'
  }
  return 'The request could not be completed. Please try again.'
}

export async function registerUser(
  name: string,
  email: string,
  password: string,
): Promise<UserPublic> {
  const response = await apiRequest('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name, email, password }),
  })

  if (!response.ok) {
    throw new AuthenticationRequestError(
      authenticationErrorMessage(response.status),
    )
  }

  const user: unknown = await response.json().catch(() => null)
  if (!isUserPublic(user)) {
    throw new AuthenticationRequestError(
      'The server returned an unexpected registration response.',
    )
  }
  return user
}

export async function loginUser(
  email: string,
  password: string,
): Promise<LoginResponse> {
  const response = await apiRequest('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  })

  if (!response.ok) {
    throw new AuthenticationRequestError(
      authenticationErrorMessage(response.status),
    )
  }

  const result: unknown = await response.json().catch(() => null)
  if (
    !isRecord(result) ||
    typeof result.access_token !== 'string' ||
    result.access_token.length === 0 ||
    result.token_type !== 'bearer' ||
    typeof result.expires_in !== 'number' ||
    !Number.isSafeInteger(result.expires_in) ||
    result.expires_in <= 0 ||
    !isUserPublic(result.user)
  ) {
    throw new AuthenticationRequestError(
      'The server returned an unexpected login response.',
    )
  }

  return {
    access_token: result.access_token,
    token_type: result.token_type,
    expires_in: result.expires_in,
    user: result.user,
  }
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

export function isValidDatasetId(value: string): boolean {
  return /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i.test(value)
}

function isAIQueryCategory(value: unknown): value is AIQueryCategory {
  return (
    value === 'dataset_overview' ||
    value === 'column_statistics' ||
    value === 'missing_values' ||
    value === 'duplicate_analysis' ||
    value === 'correlation' ||
    value === 'comparison' ||
    value === 'trend_analysis' ||
    value === 'chart_recommendation' ||
    value === 'unsupported_or_ambiguous'
  )
}

function isAIColumnReference(value: unknown): value is AIColumnReference {
  return (
    isRecord(value) &&
    typeof value.name === 'string' &&
    value.name.length > 0 &&
    value.name.length <= 256 &&
    (value.semantic_type === 'numeric' ||
      value.semantic_type === 'categorical' ||
      value.semantic_type === 'datetime' ||
      value.semantic_type === 'boolean')
  )
}

function isAIChatResponse(
  value: unknown,
  expectedDatasetId: string,
): value is AIChatResponse {
  return (
    isRecord(value) &&
    typeof value.answer === 'string' &&
    value.answer.trim().length > 0 &&
    value.answer.length <= 8000 &&
    typeof value.dataset_id === 'string' &&
    value.dataset_id.toLowerCase() === expectedDatasetId.toLowerCase() &&
    typeof value.conversation_id === 'string' &&
    isValidDatasetId(value.conversation_id) &&
    isAIQueryCategory(value.query_category) &&
    (value.query_status === 'classified' ||
      value.query_status === 'ambiguous' ||
      value.query_status === 'unsupported') &&
    Array.isArray(value.referenced_columns) &&
    value.referenced_columns.every(isAIColumnReference) &&
    (value.provider === undefined ||
      value.provider === null ||
      value.provider === 'gemini' ||
      value.provider === 'groq' ||
      value.provider === 'openai') &&
    (value.model === undefined ||
      value.model === null ||
      (typeof value.model === 'string' && value.model.length <= 200)) &&
    Array.isArray(value.limitations) &&
    value.limitations.every((limitation) => typeof limitation === 'string')
  )
}

function aiChatErrorMessage(status: number): string {
  if (status === 403) {
    return 'Your account cannot access this chat request. Please check your account and try again.'
  }
  if (status === 404) {
    return 'This dataset is no longer available to your account. Select or upload an available dataset.'
  }
  if (status === 422) {
    return 'The chat request is invalid. Keep your question within 4,000 characters and try again.'
  }
  if (status === 413) {
    return 'The request or dataset context is too large for chat. Try a shorter question or a smaller dataset.'
  }
  if (status === 429) {
    return 'The AI service is rate limited. Please try again shortly.'
  }
  if (status === 503) {
    return 'The AI service is temporarily unavailable or rate limited. Please try again shortly.'
  }
  if (status === 502) {
    return 'The AI service returned a response that could not be used. Please try again.'
  }
  if (status >= 500) {
    return 'The AI service could not answer right now. Please try again.'
  }
  return 'Your question could not be sent. Please review it and try again.'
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
  const response = await apiRequest('/api/health')
  if (!response.ok) {
    throw new Error(`Backend health check failed (${response.status}).`)
  }

  const payload: unknown = await response.json()
  if (!isBackendHealth(payload)) {
    throw new Error('Backend returned an unexpected health response.')
  }

  return payload
}

export async function uploadDataset(
  file: File,
  auth: AuthenticatedRequest,
): Promise<DatasetUploadResponse> {
  const formData = new FormData()
  formData.append('file', file)

  const response = await apiRequest('/api/datasets/upload', {
    method: 'POST',
    body: formData,
  }, auth)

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
  auth: AuthenticatedRequest,
): Promise<DatasetProfileResponse> {
  const response = await apiRequest(
    `/api/datasets/${encodeURIComponent(uploadId)}/profile`,
    {},
    auth,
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

export async function getDatasetEDA(
  uploadId: string,
  auth: AuthenticatedRequest,
): Promise<DatasetEDAResponse> {
  const response = await apiRequest(
    `/api/datasets/${encodeURIComponent(uploadId)}/eda`,
    {},
    auth,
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

export async function deleteDataset(
  uploadId: string,
  auth: AuthenticatedRequest,
): Promise<void> {
  const response = await apiRequest(
    `/api/datasets/${encodeURIComponent(uploadId)}`,
    { method: 'DELETE' },
    auth,
  )

  if (!response.ok) {
    const detail = await getErrorDetail(response)
    if (response.status === 404) {
      throw new DatasetDeleteError(
        'This dataset could not be found. It may already have been deleted.',
      )
    }
    if (response.status >= 500) {
      throw new DatasetDeleteError(
        'The server could not delete this dataset right now. Please try again.',
      )
    }
    throw new DatasetDeleteError(
      detail ?? `Could not delete the dataset (HTTP ${response.status}).`,
    )
  }
}

export async function listDatasets(
  auth: AuthenticatedRequest,
  options?: { page?: number; pageSize?: number },
): Promise<DatasetListResponse> {
  const page = options?.page ?? 1
  const pageSize = options?.pageSize ?? 20

  const params = new URLSearchParams({
    page: String(page),
    page_size: String(pageSize),
  })

  const response = await apiRequest(
    `/api/datasets?${params.toString()}`,
    { method: 'GET' },
    auth,
  )

  if (!response.ok) {
    if (response.status === 422) {
      throw new DatasetListError(
        'Invalid pagination parameters.',
        response.status,
      )
    }
    if (response.status === 503) {
      throw new DatasetListError(
        'Dataset service is temporarily unavailable.',
        response.status,
      )
    }
    throw new DatasetListError(
      'Failed to load datasets.',
      response.status,
    )
  }

  const data: unknown = await response.json()

  if (
    !isRecord(data) ||
    !Array.isArray(data.items) ||
    typeof data.page !== 'number' ||
    typeof data.page_size !== 'number' ||
    typeof data.total !== 'number'
  ) {
    throw new DatasetListError(
      'Dataset list response format is invalid.',
      response.status,
    )
  }

  return data as unknown as DatasetListResponse
}

export interface ConversationSummary {
  id: string
  dataset_id: string
  title: string
  created_at: string
  updated_at: string
  message_count: number
}

export interface ConversationListResult {
  items: ConversationSummary[]
  page: number
  page_size: number
  total: number
}

export interface ConversationMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  query_category: AIQueryCategory | null
  query_status: AIQueryStatus | null
  referenced_columns: AIColumnReference[]
  limitations: string[] | null
  provider: 'gemini' | 'groq' | 'openai' | null
  model: string | null
  created_at: string
}

export interface ConversationDetail {
  id: string
  dataset_id: string
  title: string
  created_at: string
  updated_at: string
  message_count: number
  messages: ConversationMessage[]
  message_page: number
  message_page_size: number
}

export class ConversationError extends Error {}

function isConversationSummary(value: unknown): value is ConversationSummary {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isValidDatasetId(value.id) &&
    typeof value.dataset_id === 'string' &&
    isValidDatasetId(value.dataset_id) &&
    typeof value.title === 'string' &&
    value.title.length > 0 &&
    value.title.length <= 120 &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string' &&
    typeof value.message_count === 'number' &&
    Number.isSafeInteger(value.message_count) &&
    value.message_count >= 0
  )
}

function isConversationListResult(value: unknown): value is ConversationListResult {
  return (
    isRecord(value) &&
    Array.isArray(value.items) &&
    value.items.every(isConversationSummary) &&
    value.items.length <= 100 &&
    typeof value.page === 'number' &&
    Number.isSafeInteger(value.page) &&
    value.page >= 1 &&
    typeof value.page_size === 'number' &&
    Number.isSafeInteger(value.page_size) &&
    value.page_size >= 1 &&
    value.page_size <= 100 &&
    typeof value.total === 'number' &&
    Number.isSafeInteger(value.total) &&
    value.total >= 0
  )
}

function isConversationMessage(value: unknown): value is ConversationMessage {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isValidDatasetId(value.id) &&
    (value.role === 'user' || value.role === 'assistant') &&
    typeof value.content === 'string' &&
    value.content.length > 0 &&
    value.content.length <= 8000 &&
    (value.query_category === null || isAIQueryCategory(value.query_category)) &&
    (value.query_status === null ||
      value.query_status === 'classified' ||
      value.query_status === 'ambiguous' ||
      value.query_status === 'unsupported') &&
    Array.isArray(value.referenced_columns) &&
    value.referenced_columns.every(isAIColumnReference) &&
    (value.limitations === null ||
      (Array.isArray(value.limitations) &&
        value.limitations.every((l) => typeof l === 'string'))) &&
    (value.provider === null ||
      value.provider === 'gemini' ||
      value.provider === 'groq' ||
      value.provider === 'openai') &&
    (value.model === null ||
      (typeof value.model === 'string' && value.model.length <= 200)) &&
    typeof value.created_at === 'string'
  )
}

function isConversationDetail(value: unknown): value is ConversationDetail {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    isValidDatasetId(value.id) &&
    typeof value.dataset_id === 'string' &&
    isValidDatasetId(value.dataset_id) &&
    typeof value.title === 'string' &&
    value.title.length > 0 &&
    value.title.length <= 120 &&
    typeof value.created_at === 'string' &&
    typeof value.updated_at === 'string' &&
    typeof value.message_count === 'number' &&
    Number.isSafeInteger(value.message_count) &&
    value.message_count >= 0 &&
    Array.isArray(value.messages) &&
    value.messages.every(isConversationMessage) &&
    value.messages.length <= 100 &&
    typeof value.message_page === 'number' &&
    Number.isSafeInteger(value.message_page) &&
    value.message_page >= 1 &&
    typeof value.message_page_size === 'number' &&
    Number.isSafeInteger(value.message_page_size) &&
    value.message_page_size >= 1 &&
    value.message_page_size <= 100
  )
}

function conversationErrorMessage(status: number): string {
  if (status === 404) {
    return 'This conversation could not be found.'
  }
  if (status === 409) {
    return 'This conversation request conflicts with an existing conversation.'
  }
  if (status === 422) {
    return 'The conversation request is invalid. Please check the title and try again.'
  }
  if (status === 503) {
    return 'Conversation storage is temporarily unavailable. Please try again.'
  }
  if (status >= 500) {
    return 'The conversation service is temporarily unavailable. Please try again.'
  }
  return 'The conversation request could not be completed. Please try again.'
}

export async function listConversations(
  auth: AuthenticatedRequest,
  options?: {
    page?: number
    pageSize?: number
    datasetId?: string
  },
): Promise<ConversationListResult> {
  const params = new URLSearchParams()
  if (options?.page) params.set('page', String(options.page))
  if (options?.pageSize) params.set('page_size', String(options.pageSize))
  if (options?.datasetId) params.set('dataset_id', options.datasetId)

  const query = params.toString()
  const response = await apiRequest(
    `/api/conversations${query ? `?${query}` : ''}`,
    {},
    auth,
  )

  if (!response.ok) {
    throw new ConversationError(conversationErrorMessage(response.status))
  }

  const payload: unknown = await response.json().catch(() => null)
  if (!isConversationListResult(payload)) {
    throw new ConversationError(
      'The server returned an unexpected conversation list.',
    )
  }

  return payload
}

export async function getConversation(
  conversationId: string,
  auth: AuthenticatedRequest,
  options?: {
    page?: number
    pageSize?: number
  },
): Promise<ConversationDetail> {
  if (!isValidDatasetId(conversationId)) {
    throw new ConversationError('Invalid conversation ID.')
  }

  const params = new URLSearchParams()
  if (options?.page) params.set('page', String(options.page))
  if (options?.pageSize) params.set('page_size', String(options.pageSize))

  const query = params.toString()
  const response = await apiRequest(
    `/api/conversations/${encodeURIComponent(conversationId)}${query ? `?${query}` : ''}`,
    {},
    auth,
  )

  if (!response.ok) {
    throw new ConversationError(conversationErrorMessage(response.status))
  }

  const payload: unknown = await response.json().catch(() => null)
  if (!isConversationDetail(payload) || payload.id !== conversationId) {
    throw new ConversationError(
      'The server returned unexpected conversation details.',
    )
  }

  return payload
}

export async function createConversation(
  datasetId: string,
  title: string,
  auth: AuthenticatedRequest,
  idempotencyKey?: string,
): Promise<ConversationSummary> {
  if (!isValidDatasetId(datasetId)) {
    throw new ConversationError('Invalid dataset ID.')
  }

  const trimmedTitle = title.trim()
  if (!trimmedTitle || trimmedTitle.length > 120) {
    throw new ConversationError('Conversation title must be between 1 and 120 characters.')
  }

  const response = await apiRequest(
    '/api/conversations',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        dataset_id: datasetId,
        title: trimmedTitle,
        ...(idempotencyKey && { idempotency_key: idempotencyKey }),
      }),
    },
    auth,
  )

  if (!response.ok) {
    throw new ConversationError(conversationErrorMessage(response.status))
  }

  const payload: unknown = await response.json().catch(() => null)
  if (!isConversationSummary(payload) || payload.dataset_id !== datasetId) {
    throw new ConversationError(
      'The server returned an unexpected conversation.',
    )
  }

  return payload
}

export async function renameConversation(
  conversationId: string,
  title: string,
  auth: AuthenticatedRequest,
): Promise<ConversationSummary> {
  if (!isValidDatasetId(conversationId)) {
    throw new ConversationError('Invalid conversation ID.')
  }

  const trimmedTitle = title.trim()
  if (!trimmedTitle || trimmedTitle.length > 120) {
    throw new ConversationError('Conversation title must be between 1 and 120 characters.')
  }

  const response = await apiRequest(
    `/api/conversations/${encodeURIComponent(conversationId)}`,
    {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title: trimmedTitle }),
    },
    auth,
  )

  if (!response.ok) {
    throw new ConversationError(conversationErrorMessage(response.status))
  }

  const payload: unknown = await response.json().catch(() => null)
  if (!isConversationSummary(payload) || payload.id !== conversationId) {
    throw new ConversationError(
      'The server returned an unexpected conversation.',
    )
  }

  return payload
}

export async function deleteConversation(
  conversationId: string,
  auth: AuthenticatedRequest,
): Promise<void> {
  if (!isValidDatasetId(conversationId)) {
    throw new ConversationError('Invalid conversation ID.')
  }

  const response = await apiRequest(
    `/api/conversations/${encodeURIComponent(conversationId)}`,
    { method: 'DELETE' },
    auth,
  )

  if (!response.ok) {
    if (response.status === 404) {
      throw new ConversationError(
        'This conversation could not be found. It may already have been deleted.',
      )
    }
    throw new ConversationError(conversationErrorMessage(response.status))
  }
}

export async function chatWithDataset(
  datasetId: string,
  message: string,
  auth: AuthenticatedRequest,
  options?: {
    conversationId?: string
    idempotencyKey?: string
    signal?: AbortSignal
  },
): Promise<AIChatResponse> {
  if (!auth.accessToken.trim()) {
    auth.onUnauthorized()
    throw new UnauthorizedApiError(
      'Your session has expired. Please sign in again.',
    )
  }
  if (!isValidDatasetId(datasetId)) {
    throw new AIChatError(
      'Select a valid dataset before sending a question.',
      422,
      false,
    )
  }
  if (options?.conversationId && !isValidDatasetId(options.conversationId)) {
    throw new AIChatError(
      'Invalid conversation ID.',
      422,
      false,
    )
  }
  if (!message.trim() || Array.from(message).length > 4000) {
    throw new AIChatError(
      'Enter a question of 4,000 characters or fewer.',
      422,
      false,
    )
  }

  const requestBody: {
    dataset_id: string
    message: string
    conversation_id?: string
    idempotency_key?: string
  } = {
    dataset_id: datasetId,
    message,
  }

  if (options?.conversationId) {
    requestBody.conversation_id = options.conversationId
  }
  if (options?.idempotencyKey) {
    requestBody.idempotency_key = options.idempotencyKey
  }

  const response = await apiRequest(
    '/api/ai/chat',
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody),
      signal: options?.signal,
    },
    auth,
  )

  if (!response.ok) {
    const retryable =
      response.status === 429 ||
      response.status === 502 ||
      response.status >= 500
    throw new AIChatError(
      aiChatErrorMessage(response.status),
      response.status,
      retryable,
    )
  }

  const payload: unknown = await response.json().catch(() => null)
  if (!isAIChatResponse(payload, datasetId)) {
    throw new AIChatError(
      'The server returned an unexpected chat response. Please try again.',
      response.status,
      false,
    )
  }

  return payload
}
