import { handleDbError } from '../../services/dbService.js'

export function parseDateRange(query = {}) {
  const rangeMap = { '7d': 7, '30d': 30, '90d': 90 }
  const days = rangeMap[query.range] || Number.parseInt(query.days, 10) || 30
  const to = query.to ? new Date(query.to) : new Date()
  const from = query.from ? new Date(query.from) : new Date(to.getTime() - days * 86_400_000)
  return { days, from: from.toISOString(), to: to.toISOString() }
}

function isWithinRange(isoTimestamp, fromMs, toMs) {
  if (!isoTimestamp) return false
  const ms = new Date(isoTimestamp).getTime()
  return Number.isFinite(ms) && ms >= fromMs && ms <= toMs
}

export async function getOverview(db, orgId, query) {
  const { from, to } = parseDateRange(query)
  const fromMs = new Date(from).getTime()
  const toMs = new Date(to).getTime()
  const fromDate = from.slice(0, 10)
  const toDate = to.slice(0, 10)

  const [casesRes, paymentsRes, ptpRes, agentsRes] = await Promise.all([
    db
      .from('recovery_cases')
      .select(
        'id, outstanding_amount, due_amount, overdue_days, case_status, priority, risk_score, case_created_at, updated_at',
      )
      .eq('organization_id', orgId),
    db
      .from('payments')
      .select('id, amount, payment_status, verified_by_gateway, paid_at, created_at')
      .eq('organization_id', orgId)
      .eq('payment_status', 'confirmed')
      .eq('verified_by_gateway', true),
    db
      .from('promise_to_pay')
      .select('id, status, promised_date')
      .eq('organization_id', orgId)
      .gte('promised_date', fromDate)
      .lte('promised_date', toDate),
    db
      .from('agents')
      .select('id, employee_code, availability_status, current_workload, max_active_cases')
      .eq('organization_id', orgId),
  ])

  if (casesRes.error) handleDbError(casesRes.error, 'Failed to load recovery cases for overview')
  if (paymentsRes.error) handleDbError(paymentsRes.error, 'Failed to load payments for overview')
  if (ptpRes.error) handleDbError(ptpRes.error, 'Failed to load promises for overview')
  if (agentsRes.error) handleDbError(agentsRes.error, 'Failed to load agents for overview')

  const cases = casesRes.data || []
  const confirmedPayments = paymentsRes.data || []
  const periodPromises = ptpRes.data || []
  const agents = agentsRes.data || []

  // Current active portfolio snapshot (independent of period creation filter)
  const activeCases = cases.filter((c) => !['resolved', 'closed'].includes(c.case_status))
  const currentOutstanding = activeCases.reduce(
    (sum, c) => sum + Number(c.outstanding_amount || 0),
    0,
  )
  const overdueCases = activeCases.filter((c) => c.overdue_days > 0)
  const highRiskCount = activeCases.filter((c) => ['high', 'critical'].includes(c.priority)).length

  // Period-bounded metrics (strictly within [from, to])
  const paymentsInPeriod = confirmedPayments.filter((p) =>
    isWithinRange(p.paid_at || p.created_at, fromMs, toMs),
  )
  const paymentsCollectedInPeriod = paymentsInPeriod.reduce(
    (sum, p) => sum + Number(p.amount || 0),
    0,
  )
  const casesOpenedInPeriod = cases.filter((c) =>
    isWithinRange(c.case_created_at, fromMs, toMs),
  ).length
  const casesResolvedInPeriod = cases.filter(
    (c) =>
      ['resolved', 'closed'].includes(c.case_status) &&
      isWithinRange(c.updated_at, fromMs, toMs),
  ).length

  const periodBase = currentOutstanding + paymentsCollectedInPeriod
  const periodCollectionRate =
    periodBase > 0 ? Number(((paymentsCollectedInPeriod / periodBase) * 100).toFixed(1)) : 0

  const fulfilledPromises = periodPromises.filter((p) => p.status === 'fulfilled').length
  const promiseFulfilmentRate =
    periodPromises.length > 0
      ? Number(((fulfilledPromises / periodPromises.length) * 100).toFixed(1))
      : 0

  return {
    range: { from, to },
    kpis: {
      currentOutstanding,
      paymentsCollectedInPeriod,
      casesOpenedInPeriod,
      casesResolvedInPeriod,
      activeCasesCount: activeCases.length,
      overdueCasesCount: overdueCases.length,
      highRiskBorrowersCount: highRiskCount,
      periodCollectionRate,
      promiseFulfilmentRate,
    },
    agentWorkloads: agents,
  }
}

export async function getRecoveryPerformance(db, orgId, query) {
  const { days, from, to } = parseDateRange(query)
  const fromMs = new Date(from).getTime()
  const toMs = new Date(to).getTime()

  const [casesRes, paymentsRes] = await Promise.all([
    db
      .from('recovery_cases')
      .select('outstanding_amount, case_created_at')
      .eq('organization_id', orgId)
      .gte('case_created_at', from)
      .lte('case_created_at', to),
    db
      .from('payments')
      .select('amount, paid_at, created_at')
      .eq('organization_id', orgId)
      .eq('payment_status', 'confirmed')
      .eq('verified_by_gateway', true),
  ])

  if (casesRes.error) handleDbError(casesRes.error, 'Failed to load performance cases')
  if (paymentsRes.error) handleDbError(paymentsRes.error, 'Failed to load performance payments')

  const buckets = new Map()
  for (const row of casesRes.data || []) {
    const key = String(row.case_created_at).slice(0, 10)
    const entry = buckets.get(key) || { date: key, outstanding: 0, recovered: 0 }
    entry.outstanding += Number(row.outstanding_amount || 0)
    buckets.set(key, entry)
  }

  for (const row of paymentsRes.data || []) {
    const paymentTimestamp = row.paid_at || row.created_at
    if (!isWithinRange(paymentTimestamp, fromMs, toMs)) continue
    const key = String(paymentTimestamp).slice(0, 10)
    const entry = buckets.get(key) || { date: key, outstanding: 0, recovered: 0 }
    entry.recovered += Number(row.amount || 0)
    buckets.set(key, entry)
  }

  const series = [...buckets.values()].sort((a, b) => a.date.localeCompare(b.date))
  return { days, range: { from, to }, series }
}

export async function getRiskDistribution(db, orgId) {
  const { data, error } = await db
    .from('recovery_cases')
    .select('priority')
    .eq('organization_id', orgId)
    .not('case_status', 'in', '("resolved","closed")')

  if (error) handleDbError(error, 'Failed to load risk distribution')

  const rows = data || []
  const total = rows.length
  const counts = { low: 0, medium: 0, high: 0, critical: 0 }
  for (const row of rows) {
    if (row.priority in counts) counts[row.priority] += 1
  }

  const distribution = Object.entries(counts).map(([level, count]) => ({
    name: `${level.charAt(0).toUpperCase()}${level.slice(1)} Risk`,
    level,
    count,
    percentage: total > 0 ? Number(((count / total) * 100).toFixed(1)) : 0,
  }))

  return { total, distribution }
}

export async function getRecoveryPipeline(db, orgId) {
  const [casesRes, paymentsRes] = await Promise.all([
    db.from('recovery_cases').select('id, case_status, assigned_agent_id').eq('organization_id', orgId),
    db
      .from('payments')
      .select('case_id')
      .eq('organization_id', orgId)
      .eq('payment_status', 'confirmed')
      .eq('verified_by_gateway', true),
  ])

  if (casesRes.error) handleDbError(casesRes.error, 'Failed to load recovery pipeline')
  if (paymentsRes.error) handleDbError(paymentsRes.error, 'Failed to load payment pipeline')

  const cases = casesRes.data || []
  const paidCaseIds = new Set((paymentsRes.data || []).map((p) => p.case_id))

  const stages = [
    { stage: 'Total Assigned', count: cases.filter((c) => c.assigned_agent_id !== null).length },
    {
      stage: 'Contacted',
      count: cases.filter((c) =>
        ['contacted', 'follow_up', 'promise_to_pay', 'resolved', 'closed'].includes(c.case_status),
      ).length,
    },
    { stage: 'Promise to Pay', count: cases.filter((c) => c.case_status === 'promise_to_pay').length },
    { stage: 'Payment Received', count: paidCaseIds.size },
    { stage: 'Resolved', count: cases.filter((c) => ['resolved', 'closed'].includes(c.case_status)).length },
  ]

  return { totalCases: cases.length, stages }
}

export async function getRecentActivity(db, orgId, limit = 15) {
  const [interactionsRes, alertsRes] = await Promise.all([
    db
      .from('case_interactions')
      .select('id, case_id, interaction_type, channel, outcome, notes, interaction_at')
      .eq('organization_id', orgId)
      .order('interaction_at', { ascending: false })
      .limit(limit),
    db
      .from('compliance_alerts')
      .select('id, case_id, alert_type, severity, status, created_at')
      .eq('organization_id', orgId)
      .order('created_at', { ascending: false })
      .limit(limit),
  ])

  if (interactionsRes.error) handleDbError(interactionsRes.error, 'Failed to load recent interactions')
  if (alertsRes.error) handleDbError(alertsRes.error, 'Failed to load recent alerts')

  const events = [
    ...(interactionsRes.data || []).map((item) => ({
      type: 'interaction',
      id: item.id,
      caseId: item.case_id,
      title: `${item.interaction_type} (${item.channel})`,
      detail: item.outcome || item.notes || '',
      timestamp: item.interaction_at,
    })),
    ...(alertsRes.data || []).map((item) => ({
      type: 'compliance_alert',
      id: item.id,
      caseId: item.case_id,
      title: item.alert_type,
      detail: `${item.severity} · ${item.status}`,
      timestamp: item.created_at,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())
    .slice(0, limit)

  return { events }
}

export async function getAnalytics(db, orgId, query) {
  const [overview, performance, riskDistribution, pipeline] = await Promise.all([
    getOverview(db, orgId, query),
    getRecoveryPerformance(db, orgId, query),
    getRiskDistribution(db, orgId),
    getRecoveryPipeline(db, orgId),
  ])

  return { overview, performance, riskDistribution, pipeline }
}
