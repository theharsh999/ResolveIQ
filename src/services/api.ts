const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:5001/api'

export interface HealthResponse {
  success: boolean
  service: string
  status: string
  environment: string
  timestamp: string
  uptimeSeconds: number
  supabase: {
    urlConfigured: boolean
    publishableKeyConfigured: boolean
    serviceRoleKeyConfigured: boolean
    ready: boolean
    adminReady?: boolean
  }
}

export interface ApiResponse<T> {
  success: boolean
  data: T
}

export interface PaginatedApiResponse<T> {
  success: boolean
  data: T[]
  pagination: {
    page: number
    limit: number
    total: number
    totalPages: number
  }
}

let accessTokenProvider: (() => string | null) | null = null

export function setApiTokenProvider(provider: (() => string | null) | null) {
  accessTokenProvider = provider
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = accessTokenProvider?.() || null
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers as Record<string, string> | undefined),
  }

  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers,
  })

  const data = await response.json().catch(() => null)

  if (!response.ok) {
    const message = data?.error?.message || `Request failed with status ${response.status}`
    throw new Error(message)
  }

  return data as T
}

export const api = {
  getHealth: () => request<HealthResponse>('/health'),
  auth: {
    login: (email: string, password: string) =>
      request<ApiResponse<{ accessToken: string; refreshToken: string; user: Record<string, unknown> }>>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }) },
      ),
    me: () => request<ApiResponse<Record<string, unknown>>>('/auth/me'),
    logout: () => request<ApiResponse<{ loggedOut: boolean }>>('/auth/logout', { method: 'POST' }),
  },
  dashboard: {
    overview: (range = '30d') =>
      request<ApiResponse<Record<string, unknown>>>(`/dashboard/overview?range=${encodeURIComponent(range)}`),
    analytics: (range = '30d') =>
      request<ApiResponse<Record<string, unknown>>>(`/dashboard/analytics?range=${encodeURIComponent(range)}`),
    performance: (range = '30d') =>
      request<ApiResponse<Record<string, unknown>>>(
        `/dashboard/recovery-performance?range=${encodeURIComponent(range)}`,
      ),
    riskDistribution: () => request<ApiResponse<Record<string, unknown>>>('/dashboard/risk-distribution'),
    pipeline: () => request<ApiResponse<Record<string, unknown>>>('/dashboard/recovery-pipeline'),
    recentActivity: (limit = 15) =>
      request<ApiResponse<Record<string, unknown>>>(`/dashboard/recent-activity?limit=${limit}`),
  },
  cases: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/cases${params}`),
    getById: (id: string) => request<ApiResponse<Record<string, unknown>>>(`/cases/${id}`),
    timeline: (id: string) => request<ApiResponse<Record<string, unknown>[]>>(`/cases/${id}/timeline`),
    recommendations: (id: string) =>
      request<ApiResponse<Record<string, unknown>[]>>(`/cases/${id}/recommendations`),
  },
  borrowers: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/borrowers${params}`),
    getById: (id: string) => request<ApiResponse<Record<string, unknown>>>(`/borrowers/${id}`),
  },
  payments: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/payments${params}`),
    initiate: (payload: { case_id: string; amount: number; payment_method: string }) =>
      request<ApiResponse<Record<string, unknown>>>('/payments/initiate', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
  grievances: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/grievances${params}`),
    create: (payload: { case_id: string; category: string; description: string }) =>
      request<ApiResponse<Record<string, unknown>>>('/grievances', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
  compliance: {
    alerts: (params = '') =>
      request<PaginatedApiResponse<Record<string, unknown>>>(`/compliance/alerts${params}`),
    auditLogs: (params = '') =>
      request<PaginatedApiResponse<Record<string, unknown>>>(`/audit-logs${params}`),
  },
}
