export type RiskLevel = 'Low' | 'Medium' | 'High' | 'Critical'

export type CaseStatus = 'Follow-up' | 'Promise to Pay' | 'Escalated' | 'Contacted'

export interface Borrower {
  id: string
  name: string
  email: string
  city: string
  preferredLanguage: 'Hindi' | 'Marathi' | 'English'
}

export interface Agent {
  id: string
  name: string
  role: string
  initials: string
}

export interface RecoveryCase {
  id: string
  name: string
  amount: number
  dpd: number
  risk: RiskLevel
  agent: string
  next: string
  status: CaseStatus
  city: string
  score: number
  email: string
}

export type Case = RecoveryCase

export interface Activity {
  title: string
  meta: string
}

export interface Payment {
  title: string
  meta: string
  amount: number
  loanId: string
  status: 'Sample Entry' | 'Promise'
}

export interface ComplianceAlert {
  index: number
  caseId: string
  agent: string
  alertType: string
  severity: 'High' | 'Medium'
  date: string
  resolved: boolean
}

export interface VoiceAnalysis {
  language: 'Hindi' | 'English' | 'Marathi'
  transcript: string
  reason: string
  sentiment: string
  paymentIntent: string
  preferredCallback: string
  summary: string
  suggestedAction: string
}

export interface DialogState {
  type: string
  c?: RecoveryCase
  alert?: number
}

