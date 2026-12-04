import type { CaseStatus, RecoveryCase, RiskLevel, VoiceAnalysis } from '@/types/recovery'
import { relative } from '@/utils/format'

export const risks: RiskLevel[] = ['Low', 'Medium', 'High', 'Critical']
export const riskColors = ['#129988', '#69a1ed', '#eab65c', '#dd777a']
export const riskShares = [48, 32, 15, 5]

const rawCases: Array<[string, string, number, number, RiskLevel, string, string, CaseStatus, string, number]> = [
  ['Rohan Sharma', '1042', 45000, 18, 'High', 'Priya Shah', 'Today, 3:30 PM', 'Follow-up', 'Mumbai', 82],
  ['Neha Patil', '1088', 22500, 7, 'Medium', 'Rahul Verma', 'Tomorrow', 'Promise to Pay', 'Pune', 57],
  ['Amit Kulkarni', '1120', 78000, 42, 'Critical', 'Sneha Rao', 'Today, 1:00 PM', 'Escalated', 'Nagpur', 96],
  ['Sana Khan', '1156', 15000, 5, 'Low', 'Arjun Mehta', relative(4), 'Contacted', 'Mumbai', 24],
  ['Vikram Desai', '1172', 38400, 13, 'Medium', 'Priya Shah', relative(2), 'Follow-up', 'Surat', 62],
  ['Ananya Iyer', '1191', 12800, 4, 'Low', 'Rahul Verma', relative(3), 'Contacted', 'Bengaluru', 22],
  ['Dev Malhotra', '1212', 53200, 22, 'High', 'Sneha Rao', relative(1), 'Promise to Pay', 'Delhi', 84],
  ['Meera Joshi', '1235', 19500, 8, 'Medium', 'Arjun Mehta', relative(5), 'Follow-up', 'Pune', 51],
]

export const cases: RecoveryCase[] = rawCases.map(
  ([name, id, amount, dpd, risk, agent, next, status, city, score]) => ({
    name,
    id: `LN-2026-${id}`,
    amount,
    dpd,
    risk,
    agent,
    next,
    status,
    city,
    score,
    email: `${name.toLowerCase().replace(' ', '.')}@example.com`,
  }),
)

export const activity: string[][] = [
  ['Sample payment of ₹12,500 logged', 'Rohan Sharma · 12 min ago'],
  ['High-risk case assigned to Priya Shah', 'Agent allocation · 38 min ago'],
  ['Borrower requested a callback', 'Neha Patil · 1 hour ago'],
  ['AI recommendation generated', 'LN-2026-1120 · 2 hours ago'],
  ['Overdue follow-up alert raised', 'Compliance · 3 hours ago'],
]

export const recommendation =
  "Offer a flexible repayment discussion and schedule a callback during the borrower's preferred time."

export const alertTypes = [
  'Overdue follow-up',
  'Contact timing violation',
  'Excessive follow-up',
  'Grievance case',
]

export const rangeOptions = ['Last 7 Days', 'Last 30 Days', 'Last 90 Days']

export const performanceAmounts = [
  [1.55, 2.07, 1.96, 2.18, 2.06, 2.45, 2.31, 2.52, 2.37, 2.48],
  [0.58, 0.76, 0.7, 1.03, 0.96, 1.24, 1.19, 1.53, 1.42, 1.72],
]

export const pipelineStages: Array<[string, number]> = [
  ['Total Assigned', 1284],
  ['Contacted', 1032],
  ['Promise to Pay', 648],
  ['Payment Received', 492],
  ['Resolved', 418],
]

export const sentimentCities: Array<[string, string, number]> = [
  ['Mumbai', 'Maharashtra', 62],
  ['Pune', 'Maharashtra', 69],
  ['Surat', 'Gujarat', 75],
  ['Bengaluru', 'Karnataka', 72],
  ['Delhi', 'Delhi', 58],
  ['Nagpur', 'Maharashtra', 66],
]

export const sampleVoiceAnalysis: VoiceAnalysis = {
  language: 'English',
  transcript:
    '“Sir, my salary has been delayed this month. I will be able to make the payment next week. Please call me after 6 PM.”',
  reason: 'Salary Delay',
  sentiment: 'Concerned',
  paymentIntent: 'Likely',
  preferredCallback: 'After 6 PM',
  summary: 'Summary: A salary delay is affecting repayment timing; the borrower expects to pay next week.',
  suggestedAction: 'Suggested action: Schedule a callback and discuss a suitable repayment plan.',
}

