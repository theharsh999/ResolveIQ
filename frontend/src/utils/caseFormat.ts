import type { CaseChannel, CasePriority, CaseStatus } from '@/types/api'

export const CASE_STATUS_OPTIONS: CaseStatus[] = [
  'new',
  'assigned',
  'contacted',
  'follow_up',
  'promise_to_pay',
  'escalated',
  'disputed',
  'resolved',
  'closed',
]

export const CASE_PRIORITY_OPTIONS: CasePriority[] = ['low', 'medium', 'high', 'critical']
export const CASE_CHANNEL_OPTIONS: CaseChannel[] = ['digital', 'field', 'hybrid']

const STATUS_LABELS: Record<string, string> = {
  new: 'New',
  assigned: 'Assigned',
  contacted: 'Contacted',
  follow_up: 'Follow-up',
  promise_to_pay: 'Promise to Pay',
  escalated: 'Escalated',
  disputed: 'Disputed',
  resolved: 'Resolved',
  closed: 'Closed',
}

const PRIORITY_TONES: Record<string, number> = {
  low: 0,
  medium: 1,
  high: 2,
  critical: 3,
}

const STATUS_TONES: Record<string, number> = {
  resolved: 0,
  closed: 0,
  promise_to_pay: 0,
  new: 1,
  assigned: 1,
  contacted: 1,
  follow_up: 2,
  escalated: 3,
  disputed: 3,
}

export function formatCaseLabel(value: string | null | undefined): string {
  if (!value) return '—'
  if (STATUS_LABELS[value]) return STATUS_LABELS[value]
  return value
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ')
}

export function priorityTone(priority: string): number {
  return PRIORITY_TONES[priority] ?? 1
}

export function caseStatusTone(status: string): number {
  return STATUS_TONES[status] ?? 1
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return 'Not scheduled'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return date.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

export function toDatetimeLocalValue(iso: string | null | undefined): string {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

