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

