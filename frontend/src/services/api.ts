interface BackendHealth {
  status: 'healthy'
  service: 'backend'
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

export async function checkBackendHealth(): Promise<BackendHealth> {
  const baseUrl = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, '')
  if (!baseUrl) {
    throw new Error('VITE_API_BASE_URL is not configured.')
  }

  const response = await fetch(`${baseUrl}/api/health`)
  if (!response.ok) {
    throw new Error(`Backend health check failed (${response.status}).`)
  }

  const payload: unknown = await response.json()
  if (!isBackendHealth(payload)) {
    throw new Error('Backend returned an unexpected health response.')
  }

  return payload
}
