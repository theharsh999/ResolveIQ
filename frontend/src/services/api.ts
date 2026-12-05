import type {
  AgentAssistantQueueData,
  AgentAvailabilityStatus,
  AgentDashboardData,
  AgentNotificationsData,
  AgentSummaryRecord,
  AgentVoiceNotesData,
  AuthMeData,
  BorrowerCaseItem,
  BorrowerCreatePayload,
  BorrowerDashboardData,
  BorrowerDetailsData,
  BorrowerGrievanceItem,
  BorrowerInteractionItem,
  BorrowerNotificationsData,
  BorrowerPaymentItem,
  BorrowerPromiseItem,
  BorrowerRecord,
  BorrowerSelfUpdatePayload,
  BorrowerUpdatePayload,
  CaseAssistantData,
  CaseAssignmentItem,
  CaseDetailsData,
  CaseUpdatePayload,
  DashboardOverviewData,
  RecentActivityData,
  RecoveryCaseListItem,
  RecoveryCaseRecord,
  RecoveryPerformanceData,
  RecoveryPipelineData,
  RiskDistributionData,
  VoiceNoteRecord,
} from '@/types/api'

const API_BASE_URL = (
  import.meta.env.VITE_API_BASE_URL ||
  (import.meta.env.DEV ? 'http://localhost:5001/api' : '')
).replace(/\/+$/, '')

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

export interface LogoutResponseData {
  localCleared: boolean
  remoteRevoked: boolean
  warning: string | null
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
  if (!API_BASE_URL) {
    throw new Error('Backend API URL (VITE_API_BASE_URL) is not configured for this build.')
  }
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
    me: (accessToken?: string) =>
      request<ApiResponse<AuthMeData>>('/auth/me', {
        headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
      }),
    logout: (accessToken?: string) =>
      request<ApiResponse<LogoutResponseData>>(
        '/auth/logout',
        {
          method: 'POST',
          headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : undefined,
        },
      ),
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
    list: (params?: {
      page?: number
      limit?: number
      search?: string
      status?: string
      language?: string
    }) => {
      const sp = new URLSearchParams()
      if (params?.page) sp.set('page', String(params.page))
      if (params?.limit) sp.set('limit', String(params.limit))
      if (params?.search) sp.set('search', params.search)
      if (params?.status) sp.set('status', params.status)
      if (params?.language) sp.set('language', params.language)
      const qs = sp.toString()
      return request<PaginatedApiResponse<BorrowerRecord>>(`/borrowers${qs ? `?${qs}` : ''}`)
    },
    getById: (id: string) => request<ApiResponse<BorrowerRecord>>(`/borrowers/${id}`),
    getDetails: (id: string) => request<ApiResponse<BorrowerDetailsData>>(`/borrowers/${id}/details`),
    create: (payload: BorrowerCreatePayload) =>
      request<ApiResponse<BorrowerRecord>>('/borrowers', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: Partial<BorrowerUpdatePayload>) =>
      request<ApiResponse<BorrowerRecord>>(`/borrowers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    cases: (id: string) => request<ApiResponse<BorrowerCaseItem[]>>(`/borrowers/${id}/cases`),
    payments: (id: string) => request<ApiResponse<BorrowerPaymentItem[]>>(`/borrowers/${id}/payments`),
    invite: (id: string, payload: { expiresInHours?: number } = {}) =>
      request<ApiResponse<{ invitationId: string; borrowerId: string; invitationCode: string; expiresAt: string }>>(
        `/borrowers/${id}/invite`,
        { method: 'POST', body: JSON.stringify(payload) },
      ),
    myDashboard: () => request<ApiResponse<BorrowerDashboardData>>('/borrowers/me/dashboard'),
    myNotifications: () => request<ApiResponse<BorrowerNotificationsData>>('/borrowers/me/notifications'),
    updateMyProfile: (payload: BorrowerSelfUpdatePayload) =>
      request<ApiResponse<BorrowerRecord>>('/borrowers/me/profile', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  },
  cases: {
    list: (params?: {
      page?: number
      limit?: number
      search?: string
      status?: string
      priority?: string
      channel?: string
      assignedAgentId?: string
      minRiskScore?: number
      maxRiskScore?: number
      followup?: 'overdue' | 'today' | 'upcoming' | 'unscheduled'
      sortBy?: 'created_at' | 'outstanding_amount' | 'overdue_days' | 'risk_score' | 'next_followup_at'
      sortOrder?: 'asc' | 'desc'
    }) => {
      const sp = new URLSearchParams()
      if (params?.page) sp.set('page', String(params.page))
      if (params?.limit) sp.set('limit', String(params.limit))
      if (params?.search) sp.set('search', params.search)
      if (params?.status) sp.set('status', params.status)
      if (params?.priority) sp.set('priority', params.priority)
      if (params?.channel) sp.set('channel', params.channel)
      if (params?.assignedAgentId) sp.set('assignedAgentId', params.assignedAgentId)
      if (params?.minRiskScore !== undefined) sp.set('minRiskScore', String(params.minRiskScore))
      if (params?.maxRiskScore !== undefined) sp.set('maxRiskScore', String(params.maxRiskScore))
      if (params?.followup) sp.set('followup', params.followup)
      if (params?.sortBy) sp.set('sortBy', params.sortBy)
      if (params?.sortOrder) sp.set('sortOrder', params.sortOrder)
      const qs = sp.toString()
      return request<PaginatedApiResponse<RecoveryCaseListItem>>(`/cases${qs ? `?${qs}` : ''}`)
    },
    getById: (id: string) => request<ApiResponse<RecoveryCaseRecord>>(`/cases/${id}`),
    getDetails: (id: string) => request<ApiResponse<CaseDetailsData>>(`/cases/${id}/details`),
    assistant: (id: string) => request<ApiResponse<CaseAssistantData>>(`/cases/${id}/assistant`),
    voiceNotes: (id: string) => request<ApiResponse<VoiceNoteRecord[]>>(`/cases/${id}/voice-notes`),
    create: (payload: Record<string, unknown>) =>
      request<ApiResponse<RecoveryCaseRecord>>('/cases', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: CaseUpdatePayload) =>
      request<ApiResponse<RecoveryCaseRecord>>(`/cases/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
    timeline: (id: string) => request<ApiResponse<Record<string, unknown>[]>>(`/cases/${id}/timeline`),
    interactions: (id: string) => request<ApiResponse<BorrowerInteractionItem[]>>(`/cases/${id}/interactions`),
    addInteraction: (
      id: string,
      payload: {
        interaction_type: string
        channel: string
        outcome?: string
        notes?: string
        next_followup_at?: string
        gps_latitude?: number
        gps_longitude?: number
      },
    ) =>
      request<ApiResponse<BorrowerInteractionItem>>(`/cases/${id}/interactions`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    promises: (id: string) => request<ApiResponse<BorrowerPromiseItem[]>>(`/cases/${id}/promises`),
    addPromise: (id: string, payload: { promised_amount: number; promised_date: string }) =>
      request<ApiResponse<BorrowerPromiseItem>>(`/cases/${id}/promises`, {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    recommendations: (id: string) =>
      request<ApiResponse<Record<string, unknown>[]>>(`/cases/${id}/recommendations`),
  },
  agents: {
    list: () => request<ApiResponse<AgentSummaryRecord[]>>('/agents'),
    getById: (id: string) => request<ApiResponse<AgentSummaryRecord>>(`/agents/${id}`),
    cases: (id: string) => request<ApiResponse<RecoveryCaseRecord[]>>(`/agents/${id}/cases`),
    myDashboard: () => request<ApiResponse<AgentDashboardData>>('/agents/me/dashboard'),
    updateAvailability: (availability_status: AgentAvailabilityStatus) =>
      request<ApiResponse<AgentSummaryRecord>>('/agents/me/availability', {
        method: 'PATCH',
        body: JSON.stringify({ availability_status }),
      }),
    myNotifications: () => request<ApiResponse<AgentNotificationsData>>('/agents/me/notifications'),
    myAssistant: () => request<ApiResponse<AgentAssistantQueueData>>('/agents/me/assistant'),
    myVoiceNotes: () => request<ApiResponse<AgentVoiceNotesData>>('/agents/me/voice-notes'),
  },
  assignments: {
    history: (params = '') =>
      request<PaginatedApiResponse<CaseAssignmentItem>>(`/assignments/history${params}`),
    create: (payload: { case_id: string; agent_id: string; reason?: string }) =>
      request<ApiResponse<CaseAssignmentItem>>('/assignments', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    update: (id: string, payload: { assignment_status: 'completed' | 'unassigned'; reason?: string }) =>
      request<ApiResponse<CaseAssignmentItem>>(`/assignments/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  },
  interactions: {
    list: (params = '') => request<PaginatedApiResponse<Record<string, unknown>>>(`/interactions${params}`),
  },
  promises: {
    update: (id: string, payload: { status: 'active' | 'fulfilled' | 'missed' | 'cancelled'; missed_reason?: string }) =>
      request<ApiResponse<BorrowerPromiseItem>>(`/promises/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      }),
  },
  payments: {
    list: (params = '') => request<PaginatedApiResponse<BorrowerPaymentItem>>(`/payments${params}`),
    history: (params = '') =>
      request<PaginatedApiResponse<BorrowerPaymentItem>>(`/payments/history${params}`),
    getById: (id: string) => request<ApiResponse<BorrowerPaymentItem>>(`/payments/${id}`),
    initiate: (payload: { case_id: string; amount: number; payment_method: string }) =>
      request<
        ApiResponse<{
          payment: BorrowerPaymentItem
          verificationRequired: boolean
          message: string
        }>
      >('/payments/initiate', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
  },
  grievances: {
    list: (params = '') => request<PaginatedApiResponse<BorrowerGrievanceItem>>(`/grievances${params}`),
    getById: (id: string) => request<ApiResponse<BorrowerGrievanceItem>>(`/grievances/${id}`),
    create: (payload: { case_id: string; category: string; description: string }) =>
      request<ApiResponse<BorrowerGrievanceItem>>('/grievances', {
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
      request<
        ApiResponse<{
          voiceNote: VoiceNoteRecord
          upload: { bucket: string; path: string; signedUrl: string | null; token: string | null }
        }>
      >('/voice/upload-url', {
        method: 'POST',
        body: JSON.stringify(payload),
      }),
    analyze: (voiceNoteId: string) =>
      request<
        ApiResponse<{
          voiceNoteId: string
          analysisStatus: string
          status: string
          queued: boolean
          aiConfigured: boolean
          message: string
        }>
      >('/voice/analyze', {
        method: 'POST',
        body: JSON.stringify({ voice_note_id: voiceNoteId }),
      }),
    getById: (id: string) => request<ApiResponse<VoiceNoteRecord>>(`/voice/${id}`),
  },
}
