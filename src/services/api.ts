import type {
  AuthMeData,
  DashboardOverviewData,
  RecentActivityData,
  RecoveryPerformanceData,
  RecoveryPipelineData,
  RiskDistributionData,
} from '@/types/api'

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

export interface DatabaseHealthResponse {
  success: boolean
  service: string
  timestamp: string
  database: {
    configured: boolean
    connected: boolean
    status: 'missing_credentials' | 'unreachable' | 'schema_missing' | 'permission_denied' | 'connected'
    message: string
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

export type TokenProvider = () => string | null | Promise<string | null>

let accessTokenProvider: TokenProvider | null = null

export function setApiTokenProvider(provider: TokenProvider | null) {
  accessTokenProvider = provider
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = (await accessTokenProvider?.()) || null
  const headers = new Headers(options.headers)

  if (!headers.has('Content-Type') && options.body !== undefined) {
    headers.set('Content-Type', 'application/json')
  }
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`)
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
  getDatabaseHealth: () => request<DatabaseHealthResponse>('/health/db'),
  auth: {
    login: (email: string, password: string) =>
      request<ApiResponse<{ accessToken: string; refreshToken: string; expiresAt: number; user: Record<string, unknown> }>>(
        '/auth/login',
        { method: 'POST', body: JSON.stringify({ email, password }) },
      ),
    register: (payload: {
      email: string
      password: string
      fullName: string
      phone?: string
      invitationCode: string
    }) =>
      request<ApiResponse<{ profile: Record<string, unknown>; borrowerId: string }>>('/auth/register', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    me: () => request<ApiResponse<AuthMeData>>('/auth/me'),
    logout: () => request<ApiResponse<{ loggedOut: boolean }>>('/auth/logout', { method: 'POST' }),
    createAdminUser: (payload: {
      email: string
      password: string
      fullName: string
      phone?: string
      role: 'admin' | 'manager' | 'agent' | 'borrower'
      employeeCode?: string
    }) =>
      request<ApiResponse<{ profile: Record<string, unknown> }>>('/auth/admin/users', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
  dashboard: {
    overview: (range = '30d') =>
      request<ApiResponse<DashboardOverviewData>>(`/dashboard/overview?range=${encodeURIComponent(range)}`),
    analytics: (range = '30d') =>
      request<ApiResponse<Record<string, unknown>>>(`/dashboard/analytics?range=${encodeURIComponent(range)}`),
    performance: (range = '30d') =>
      request<ApiResponse<RecoveryPerformanceData>>(
        `/dashboard/recovery-performance?range=${encodeURIComponent(range)}`,
      ),
    riskDistribution: () => request<ApiResponse<RiskDistributionData>>('/dashboard/risk-distribution'),
    pipeline: () => request<ApiResponse<RecoveryPipelineData>>('/dashboard/recovery-pipeline'),
    recentActivity: (limit = 15) =>
      request<ApiResponse<RecentActivityData>>(`/dashboard/recent-activity?limit=${limit}`),
  },
  borrowers: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/borrowers${params}`),
    getById: (id: string) => request<ApiResponse<Record<string, unknown>>>(`/borrowers/${id}`),
    create: (payload: Record<string, unknown>) =>
      request<ApiResponse<Record<string, unknown>>>('/borrowers', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: Record<string, unknown>) =>
      request<ApiResponse<Record<string, unknown>>>(`/borrowers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    cases: (id: string) => request<ApiResponse<Record<string, unknown>[]>>(`/borrowers/${id}/cases`),
    payments: (id: string) => request<ApiResponse<Record<string, unknown>[]>>(`/borrowers/${id}/payments`),
    invite: (id: string, payload: { expiresInHours?: number } = {}) =>
      request<ApiResponse<{ invitationId: string; borrowerId: string; invitationCode: string; expiresAt: string }>>(
        `/borrowers/${id}/invite`,
        { method: 'POST', body: JSON.stringify(payload) },
      ),
  },
  cases: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/cases${params}`),
    getById: (id: string) => request<ApiResponse<Record<string, unknown>>>(`/cases/${id}`),
    create: (payload: Record<string, unknown>) =>
      request<ApiResponse<Record<string, unknown>>>('/cases', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: Record<string, unknown>) =>
      request<ApiResponse<Record<string, unknown>>>(`/cases/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    timeline: (id: string) => request<ApiResponse<Record<string, unknown>[]>>(`/cases/${id}/timeline`),
    interactions: (id: string) => request<ApiResponse<Record<string, unknown>[]>>(`/cases/${id}/interactions`),
    addInteraction: (id: string, payload: Record<string, unknown>) =>
      request<ApiResponse<Record<string, unknown>>>(`/cases/${id}/interactions`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    promises: (id: string) => request<ApiResponse<Record<string, unknown>[]>>(`/cases/${id}/promises`),
    addPromise: (id: string, payload: { promised_amount: number; promised_date: string }) =>
      request<ApiResponse<Record<string, unknown>>>(`/cases/${id}/promises`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    recommendations: (id: string) =>
      request<ApiResponse<Record<string, unknown>[]>>(`/cases/${id}/recommendations`),
  },
  agents: {
    list: () => request<ApiResponse<Record<string, unknown>[]>>('/agents'),
    getById: (id: string) => request<ApiResponse<Record<string, unknown>>>(`/agents/${id}`),
    cases: (id: string) => request<ApiResponse<Record<string, unknown>[]>>(`/agents/${id}/cases`),
  },
  assignments: {
    history: (params = '') =>
      request<PaginatedApiResponse<Record<string, unknown>>>(`/assignments/history${params}`),
    create: (payload: { case_id: string; agent_id: string; reason?: string }) =>
      request<ApiResponse<Record<string, unknown>>>('/assignments', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: { assignment_status: 'completed' | 'unassigned'; reason?: string }) =>
      request<ApiResponse<Record<string, unknown>>>(`/assignments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  },
  interactions: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/interactions${params}`),
  },
  promises: {
    update: (id: string, payload: { status: string; missed_reason?: string }) =>
      request<ApiResponse<Record<string, unknown>>>(`/promises/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  },
  payments: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/payments${params}`),
    history: (params = '') =>
      request<PaginatedApiResponse<Record<string, unknown>>>(`/payments/history${params}`),
    getById: (id: string) => request<ApiResponse<Record<string, unknown>>>(`/payments/${id}`),
    initiate: (payload: { case_id: string; amount: number; payment_method: string }) =>
      request<ApiResponse<Record<string, unknown>>>('/payments/initiate', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
  grievances: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/grievances${params}`),
    getById: (id: string) => request<ApiResponse<Record<string, unknown>>>(`/grievances/${id}`),
    create: (payload: { case_id: string; category: string; description: string }) =>
      request<ApiResponse<Record<string, unknown>>>('/grievances', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: { status: string; resolution_notes?: string }) =>
      request<ApiResponse<Record<string, unknown>>>(`/grievances/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  },
  compliance: {
    alerts: (params = '') =>
      request<PaginatedApiResponse<Record<string, unknown>>>(`/compliance/alerts${params}`),
    reviewAlert: (id: string, payload: { status: string; resolution_notes?: string }) =>
      request<ApiResponse<Record<string, unknown>>>(`/compliance/alerts/${id}/review`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    auditLogs: (params = '') =>
      request<PaginatedApiResponse<Record<string, unknown>>>(`/audit-logs${params}`),
  },
  voice: {
    createUploadUrl: (payload: {
      case_id: string
      mime_type: string
      file_size_bytes: number
      file_name?: string
      language?: string
    }) =>
      request<ApiResponse<Record<string, unknown>>>('/voice/upload-url', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    analyze: (voiceNoteId: string) =>
      request<ApiResponse<Record<string, unknown>>>('/voice/analyze', {
        method: 'POST',
        body: JSON.stringify({ voice_note_id: voiceNoteId }),
      }),
    getById: (id: string) => request<ApiResponse<Record<string, unknown>>>(`/voice/${id}`),
  },
}
