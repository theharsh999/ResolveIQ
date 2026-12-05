export type UserRole = 'admin' | 'manager' | 'agent' | 'borrower'

export interface TrustedUserProfile {
  id: string
  organization_id: string
  full_name: string
  email: string
  phone: string | null
  role: UserRole
  account_status: 'active' | 'inactive' | 'suspended'
}

export interface AuthMeData {
  userId: string
  organizationId: string
  role: UserRole
  agentId: string | null
  borrowerId: string | null
  profile: TrustedUserProfile
}

export interface DashboardOverviewData {
  range: {
    from: string
    to: string
  }
  kpis: {
    currentOutstanding: number
    paymentsCollectedInPeriod: number
    casesOpenedInPeriod: number
    casesResolvedInPeriod: number
    activeCasesCount: number
    overdueCasesCount: number
    highRiskBorrowersCount: number
    periodCollectionRate: number
    promiseFulfilmentRate: number
  }
  agentWorkloads: Array<{
    id: string
    employee_code: string
    availability_status: string
    current_workload: number
    max_active_cases: number
  }>
}

export interface RiskDistributionItem {
  name: string
  level: 'low' | 'medium' | 'high' | 'critical'
  count: number
  percentage: number
}

export interface RiskDistributionData {
  total: number
  distribution: RiskDistributionItem[]
}

export interface RecoveryPipelineStage {
  stage: string
  count: number
}

export interface RecoveryPipelineData {
  totalCases: number
  stages: RecoveryPipelineStage[]
}

export interface RecoveryPerformancePoint {
  date: string
  outstanding: number
  recovered: number
}

export interface RecoveryPerformanceData {
  days: number
  range: {
    from: string
    to: string
  }
  series: RecoveryPerformancePoint[]
}

export interface RecentActivityEvent {
  type: 'interaction' | 'compliance_alert'
  id: string
  caseId: string | null
  title: string
  detail: string
  timestamp: string
}

export interface RecentActivityData {
  events: RecentActivityEvent[]
}

export type BorrowerLanguage =
  | 'Hindi'
  | 'English'
  | 'Marathi'
  | 'Gujarati'
  | 'Tamil'
  | 'Telugu'
  | 'Kannada'
  | 'Bengali'

export type BorrowerStatus = 'active' | 'resolved' | 'disputed' | 'inactive'

export interface BorrowerCaseSummary {
  totalCases: number
  activeCasesCount: number
  totalOutstanding: number
  highestPriority: 'low' | 'medium' | 'high' | 'critical' | null
  maxRiskScore: number | null
  latestCaseReference: string | null
  latestCaseStatus: string | null
}

export interface BorrowerRecord {
  id: string
  organization_id: string
  user_id: string | null
  external_borrower_ref: string
  full_name: string
  email: string | null
  phone: string
  address_line: string | null
  city: string
  state: string
  postal_code: string | null
  preferred_language: BorrowerLanguage
  borrower_status: BorrowerStatus
  created_at: string
  updated_at: string
  caseSummary?: BorrowerCaseSummary
}

export interface BorrowerCreatePayload {
  external_borrower_ref: string
  full_name: string
  phone: string
  email?: string
  address_line?: string
  city: string
  state: string
  postal_code?: string
  preferred_language?: BorrowerLanguage
  borrower_status?: BorrowerStatus
}

export interface BorrowerUpdatePayload {
  full_name?: string
  phone?: string
  email?: string | null
  address_line?: string | null
  city?: string
  state?: string
  postal_code?: string | null
  preferred_language?: BorrowerLanguage
  borrower_status?: BorrowerStatus
}

export interface BorrowerCaseItem {
  id: string
  case_reference: string
  loan_account_number: string
  outstanding_amount: number
  due_amount: number
  overdue_days: number
  case_status: string
  priority: 'low' | 'medium' | 'high' | 'critical'
  risk_score: number
  recovery_channel: string
  next_followup_at: string | null
  created_at: string
}

export interface BorrowerPaymentItem {
  id: string
  case_id: string
  amount: number
  currency: string
  payment_method: string
  transaction_reference: string
  gateway_reference: string | null
  payment_status: string
  verified_by_gateway: boolean
  paid_at: string | null
  created_at: string
}

export interface BorrowerPromiseItem {
  id: string
  case_id: string
  promised_amount: number
  promised_date: string
  status: string
  fulfilled_at: string | null
  missed_reason: string | null
  created_at: string
}

export interface BorrowerInteractionItem {
  id: string
  case_id: string
  interaction_type: string
  channel: string
  outcome: string | null
  notes: string | null
  interaction_at: string
}

export interface BorrowerGrievanceItem {
  id: string
  case_id: string
  category: string
  description: string
  status: string
  resolution_notes: string | null
  created_at: string
}

export interface BorrowerDetailsData {
  borrower: BorrowerRecord
  summary: BorrowerCaseSummary & {
    totalConfirmedPaid: number
    pendingPaymentsCount: number
    activePromisesCount: number
    openGrievancesCount: number
  }
  cases: BorrowerCaseItem[]
  payments: BorrowerPaymentItem[]
  promises: BorrowerPromiseItem[]
  interactions: BorrowerInteractionItem[]
  grievances: BorrowerGrievanceItem[]
}

export type CaseStatus =
  | 'new'
  | 'assigned'
  | 'contacted'
  | 'follow_up'
  | 'promise_to_pay'
  | 'escalated'
  | 'disputed'
  | 'resolved'
  | 'closed'

export type CasePriority = 'low' | 'medium' | 'high' | 'critical'
export type CaseChannel = 'digital' | 'field' | 'hybrid'

export interface AgentSummaryRecord {
  id: string
  employee_code: string
  availability_status: 'available' | 'busy' | 'offline' | 'on_leave'
  current_workload?: number
  max_active_cases?: number
  region_city?: string | null
  region_state?: string | null
  profiles: {
    full_name: string
    email?: string | null
    phone?: string | null
    account_status?: string
  } | null
}

export interface RecoveryCaseRecord {
  id: string
  organization_id: string
  case_reference: string
  loan_account_number: string
  borrower_id: string
  assigned_agent_id: string | null
  outstanding_amount: number
  due_amount: number
  overdue_days: number
  case_status: CaseStatus
  priority: CasePriority
  risk_score: number
  recovery_channel: CaseChannel
  case_created_at: string
  last_action_at: string | null
  next_followup_at: string | null
  notes: string | null
  created_at: string
  updated_at: string
}

export interface RecoveryCaseListItem extends RecoveryCaseRecord {
  borrowers: {
    id: string
    external_borrower_ref?: string
    full_name: string
    city: string
    state: string
    preferred_language: BorrowerLanguage
  } | null
  agents?: {
    id: string
    employee_code: string
    availability_status: string
    profiles: { full_name: string } | null
  } | null
}

export interface CaseUpdatePayload {
  case_status?: CaseStatus
  priority?: CasePriority
  recovery_channel?: CaseChannel
  next_followup_at?: string | null
  notes?: string | null
}

export interface CaseTimelineItem {
  eventType: 'interaction' | 'promise_to_pay' | 'payment'
  timestamp: string
  data: Record<string, unknown>
}

export interface CaseComplianceAlertItem {
  id: string
  case_id: string | null
  agent_id: string | null
  alert_type: string
  severity: 'low' | 'medium' | 'high' | 'critical'
  description: string
  status: 'open' | 'in_review' | 'resolved' | 'dismissed'
  resolution_notes: string | null
  created_at: string
  resolved_at: string | null
}

export interface CaseAssignmentItem {
  id: string
  case_id: string
  agent_id: string
  assignment_status: 'active' | 'reassigned' | 'completed' | 'unassigned'
  reason: string | null
  assigned_at: string
  ended_at: string | null
  agents?: {
    id: string
    employee_code: string
    profiles: { full_name: string } | null
  } | null
}

export interface CaseDetailsData {
  caseRecord: RecoveryCaseRecord
  borrower: BorrowerRecord
  assignedAgent: AgentSummaryRecord | null
  allowedStatusTransitions: CaseStatus[]
  summary: {
    totalConfirmedPaid: number
    unconfirmedPaymentsAmount: number
    pendingPaymentsCount: number
    activePromisesCount: number
    fulfilledPromisesCount: number
    missedPromisesCount: number
    unresolvedGrievancesCount: number
    resolvedGrievancesCount: number
    unresolvedComplianceAlertsCount: number
    resolvedComplianceAlertsCount: number
  }
  timeline: CaseTimelineItem[]
  interactions: BorrowerInteractionItem[]
  promises: BorrowerPromiseItem[]
  payments: BorrowerPaymentItem[]
  grievances: BorrowerGrievanceItem[]
  complianceAlerts: CaseComplianceAlertItem[]
  assignments: CaseAssignmentItem[]
}

export type AgentAvailabilityStatus = 'available' | 'busy' | 'offline' | 'on_leave'

export interface AgentDashboardData {
  agent: AgentSummaryRecord
  kpis: {
    assignedActiveCases: number
    totalAssignedCases: number
    todayFollowupsCount: number
    overdueFollowupsCount: number
    casesResolvedCount: number
    activePromisesCount: number
    activePromisesAmount: number
    confirmedCollected: number
    pendingVerificationAmount: number
    pendingPaymentsCount: number
    totalAssignedOutstanding: number
    currentWorkload: number
    maxActiveCases: number
    availabilityStatus: AgentAvailabilityStatus
    openComplianceAlertsCount: number
    promiseFulfilmentRate: number
  }
  charts: {
    collectionPerformanceOverTime: Array<{ date: string; confirmed: number; unverified: number }>
    statusDistribution: Array<{ status: string; count: number }>
    followupCompletion: Array<{ label: string; count: number }>
    interactionsLast14d: number
  }
}

export interface AssistantRuleRecommendation {
  id: string
  source: 'rule_based_engine'
  modelExecuted: false
  confidence: null
  priorityRank: number
  situationClassification: string
  recommendedAction: string
  explanation: string
  suggestedChannel: string
  followupTiming: string
  complianceWarning: boolean
  complianceNote: string
}

export interface AssistantStoredRecommendation {
  id: string
  source: 'stored_recommendation'
  modelExecuted: boolean
  modelProvider: string | null
  modelName: string | null
  confidence: number | null
  situationClassification: string
  extractedReason: string | null
  recommendedAction: string
  explanation: string
  complianceChecked: boolean
  complianceBlocked: boolean
  complianceBlockReason: string | null
  recommendationStatus: string
  voiceNoteId: string | null
  createdAt: string
}

export interface LanguageCue {
  preferredLanguage: string
  guidanceType: 'rule_based_language_template'
  aiTranslationExecuted: false
  greeting: string
  sampleOpener: string
  guidance: string
}

export interface CaseAssistantData {
  caseId: string
  caseReference: string
  loanAccountNumber?: string
  caseStatus: string
  nextFollowupAt?: string | null
  borrowerId?: string
  borrowerName: string
  borrowerLocation?: string | null
  primaryRecommendation: AssistantRuleRecommendation | null
  ruleBasedRecommendations: AssistantRuleRecommendation[]
  storedRecommendations: AssistantStoredRecommendation[]
  languageGuidance: LanguageCue
  contextSnapshot: {
    overdueDays: number
    outstandingAmount: number
    dueAmount: number
    riskScore: number
    priority: string
    recoveryChannel: string
    openGrievancesCount: number
    unresolvedComplianceAlertsCount: number
    activePromisesCount: number
    pendingPaymentsCount: number
  }
}

export interface AgentAssistantQueueData {
  items: CaseAssistantData[]
  ruleEngineActive: boolean
  aiGenerationConfigured: boolean
}

export interface VoiceNoteRecord {
  id: string
  case_id: string
  borrower_id: string
  storage_bucket: string
  storage_path: string
  language_detected: string | null
  transcription: string | null
  extracted_reason: string | null
  sentiment: string | null
  classification_confidence: number | null
  analysis_status: 'pending' | 'processing' | 'completed' | 'failed'
  processed_at: string | null
  created_at: string
  playbackUrl?: string | null
}

export interface AgentVoiceNotesData {
  cases: Array<{
    id: string
    case_reference: string
    loan_account_number: string
    borrowers: {
      id: string
      full_name: string
      preferred_language: BorrowerLanguage
    } | null
  }>
  notes: VoiceNoteRecord[]
  aiConfigured: boolean
  message: string
}

export interface AgentNotificationsData {
  dbNotifications: Array<{
    id: string
    case_id: string | null
    channel: string
    notification_type: string
    message_body: string
    delivery_status: string
    sent_at: string | null
    created_at: string
  }>
  alerts: Array<{
    id: string
    type: 'assignment' | 'overdue_followup' | 'upcoming_followup'
    caseId: string
    caseReference?: string
    title: string
    detail: string
    timestamp: string
  }>
  supportsReadTracking: boolean
}

export interface BorrowerSelfUpdatePayload {
  phone?: string
  email?: string | null
  address_line?: string | null
  city?: string
  state?: string
  postal_code?: string | null
  preferred_language?: BorrowerLanguage
}

export interface BorrowerDashboardData {
  borrower: BorrowerRecord
  kpis: {
    activeCasesCount: number
    totalCasesCount: number
    totalOutstanding: number
    totalDue: number
    totalConfirmedPaid: number
    pendingPaymentsCount: number
    pendingPaymentsAmount: number
    activePromisesCount: number
    activePromisesAmount: number
    openGrievancesCount: number
    nextDueDate: string | null
  }
  cases: BorrowerCaseItem[]
  recentPayments: BorrowerPaymentItem[]
  activePromises: BorrowerPromiseItem[]
  openGrievances: BorrowerGrievanceItem[]
  reminders: Array<{
    id: string
    caseId: string
    caseReference?: string
    type: 'overdue' | 'upcoming' | 'promise'
    title: string
    detail: string
    date: string
  }>
  assistance: {
    guidanceType: 'rule_based_self_service'
    aiGenerationConfigured: false
    supportNotice: string
    steps: Array<{
      id: string
      title: string
      message: string
      actionType: 'grievances' | 'payments' | 'promises'
      actionLabel: string
    }>
    languageGuidance: LanguageCue & { borrowerWelcome?: string }
  }
}

export interface BorrowerNotificationsData {
  dbNotifications: Array<{
    id: string
    case_id: string | null
    channel: string
    notification_type: string
    message_body: string
    delivery_status: string
    sent_at: string | null
    created_at: string
  }>
  updates: Array<{
    id: string
    type: string
    caseId: string
    title: string
    detail: string
    timestamp: string
  }>
  supportsReadTracking: boolean
}

