import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'
import { formatBorrowerForRole } from '../borrowers/borrowers.service.js'

const CASE_STATUSES = [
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
const PRIORITIES = ['low', 'medium', 'high', 'critical']
const CHANNELS = ['digital', 'field', 'hybrid']
const SORT_FIELDS = ['created_at', 'outstanding_amount', 'overdue_days', 'risk_score', 'next_followup_at']
const SORT_ORDERS = ['asc', 'desc']
const FOLLOWUP_FILTERS = ['overdue', 'today', 'upcoming', 'unscheduled']
const PROTECTED_CASE_CREATE_FIELDS = [
  'id',
  'organization_id',
  'assigned_agent_id',
  'case_status',
  'case_created_at',
  'last_action_at',
  'created_at',
  'updated_at',
]
const PROTECTED_CASE_UPDATE_FIELDS = [
  'id',
  'organization_id',
  'assigned_agent_id',
  'borrower_id',
  'case_reference',
  'loan_account_number',
  'outstanding_amount',
  'due_amount',
  'overdue_days',
  'risk_score',
  'case_created_at',
  'last_action_at',
  'created_at',
  'updated_at',
]

const ALLOWED_TRANSITIONS = {
  new: ['assigned', 'contacted', 'follow_up', 'disputed', 'closed'],
  assigned: ['contacted', 'follow_up', 'promise_to_pay', 'escalated', 'disputed', 'resolved', 'closed'],
  contacted: ['follow_up', 'promise_to_pay', 'escalated', 'disputed', 'resolved', 'closed'],
  follow_up: ['contacted', 'promise_to_pay', 'escalated', 'disputed', 'resolved', 'closed'],
  promise_to_pay: ['follow_up', 'escalated', 'disputed', 'resolved', 'closed'],
  escalated: ['follow_up', 'disputed', 'resolved', 'closed'],
  disputed: ['follow_up', 'escalated', 'resolved', 'closed'],
  resolved: ['closed'],
  closed: [],
}

export function formatCaseForRole(caseRow, role) {
  if (!caseRow || role !== 'borrower') return caseRow
  return {
    id: caseRow.id,
    case_reference: caseRow.case_reference,
    loan_account_number: caseRow.loan_account_number,
    borrower_id: caseRow.borrower_id,
    outstanding_amount: caseRow.outstanding_amount,
    due_amount: caseRow.due_amount,
    overdue_days: caseRow.overdue_days,
    case_status: caseRow.case_status,
    case_created_at: caseRow.case_created_at,
    next_followup_at: caseRow.next_followup_at,
    created_at: caseRow.created_at,
    updated_at: caseRow.updated_at,
    ...(caseRow.borrowers ? { borrowers: caseRow.borrowers } : {}),
  }
}

export async function assertCaseAccess(db, auth, caseId) {
  const { data: caseRow, error } = await db
    .from('recovery_cases')
    .select('*')
    .eq('id', caseId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (error) handleDbError(error, 'Failed to fetch recovery case')
  if (!caseRow) throw new AppError('Recovery case not found', 404)

  if (auth.role === 'agent' && caseRow.assigned_agent_id !== auth.agentId) {
    throw new AppError('Forbidden: case is not assigned to you', 403)
  }

  if (auth.role === 'borrower' && caseRow.borrower_id !== auth.borrowerId) {
    throw new AppError('Forbidden: you can only access your own cases', 403)
  }

  return caseRow
}

export async function listCases(db, auth, query) {
  const pagination = parsePagination(query)

  const sortBy = query.sortBy || 'created_at'
  const sortOrder = query.sortOrder || 'desc'
  assertEnum(sortBy, SORT_FIELDS, 'sortBy')
  assertEnum(sortOrder, SORT_ORDERS, 'sortOrder')
  assertEnum(query.priority, PRIORITIES, 'priority')
  assertEnum(query.status, CASE_STATUSES, 'status')
  assertEnum(query.channel, CHANNELS, 'channel')
  assertEnum(query.followup, FOLLOWUP_FILTERS, 'followup')

  const selectClause =
    auth.role === 'borrower'
      ? '*, borrowers!fk_cases_org_borrower(id, external_borrower_ref, full_name, city, state, preferred_language)'
      : '*, borrowers!fk_cases_org_borrower(id, external_borrower_ref, full_name, city, state, preferred_language), agents!fk_cases_org_agent(id, employee_code, availability_status, profiles(full_name))'

  let builder = db
    .from('recovery_cases')
    .select(selectClause, { count: 'exact' })
    .eq('organization_id', auth.organizationId)
    .order(sortBy, { ascending: sortOrder === 'asc' })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (auth.role === 'agent') {
    if (!auth.agentId) return paginatedResponse([], 0, pagination)
    builder = builder.eq('assigned_agent_id', auth.agentId)
  } else if (auth.role === 'borrower') {
    if (!auth.borrowerId) return paginatedResponse([], 0, pagination)
    builder = builder.eq('borrower_id', auth.borrowerId)
  }

  if (query.priority) builder = builder.eq('priority', query.priority)
  if (query.status) builder = builder.eq('case_status', query.status)
  if (query.channel) builder = builder.eq('recovery_channel', query.channel)
  if (query.assignedAgentId && ['admin', 'manager'].includes(auth.role)) {
    if (query.assignedAgentId === 'unassigned') {
      builder = builder.is('assigned_agent_id', null)
    } else {
      builder = builder.eq('assigned_agent_id', query.assignedAgentId)
    }
  }
  if (query.minOverdueDays !== undefined && query.minOverdueDays !== '') {
    builder = builder.gte('overdue_days', Number.parseInt(query.minOverdueDays, 10) || 0)
  }
  if (query.maxOverdueDays !== undefined && query.maxOverdueDays !== '') {
    builder = builder.lte('overdue_days', Number.parseInt(query.maxOverdueDays, 10) || 0)
  }
  if (query.minRiskScore !== undefined && query.minRiskScore !== '') {
    const minRisk = Number.parseInt(query.minRiskScore, 10)
    if (!Number.isInteger(minRisk) || minRisk < 0 || minRisk > 100) {
      throw new AppError('minRiskScore must be an integer between 0 and 100', 400)
    }
    builder = builder.gte('risk_score', minRisk)
  }
  if (query.maxRiskScore !== undefined && query.maxRiskScore !== '') {
    const maxRisk = Number.parseInt(query.maxRiskScore, 10)
    if (!Number.isInteger(maxRisk) || maxRisk < 0 || maxRisk > 100) {
      throw new AppError('maxRiskScore must be an integer between 0 and 100', 400)
    }
    builder = builder.lte('risk_score', maxRisk)
  }
  if (query.followup) {
    const now = new Date()
    const nowIso = now.toISOString()
    if (query.followup === 'overdue') {
      builder = builder.lt('next_followup_at', nowIso)
    } else if (query.followup === 'today') {
      const start = new Date(now)
      start.setHours(0, 0, 0, 0)
      const end = new Date(now)
      end.setHours(23, 59, 59, 999)
      builder = builder.gte('next_followup_at', start.toISOString()).lte('next_followup_at', end.toISOString())
    } else if (query.followup === 'upcoming') {
      builder = builder.gt('next_followup_at', nowIso)
    } else if (query.followup === 'unscheduled') {
      builder = builder.is('next_followup_at', null)
    }
  }

  const term = (query.search || '').trim().replace(/[(),]/g, '')
  if (term) {
    let borrowerLookup = db
      .from('borrowers')
      .select('id')
      .eq('organization_id', auth.organizationId)
      .ilike('full_name', `%${term}%`)
    if (auth.role === 'borrower') {
      borrowerLookup = borrowerLookup.eq('id', auth.borrowerId)
    }
    const { data: matchingBorrowers, error: borrowerErr } = await borrowerLookup
    if (borrowerErr) handleDbError(borrowerErr, 'Failed to search matching borrowers')

    const matchingBorrowerIds = (matchingBorrowers || []).map((b) => b.id)
    if (matchingBorrowerIds.length > 0) {
      builder = builder.or(
        `case_reference.ilike.%${term}%,loan_account_number.ilike.%${term}%,borrower_id.in.(${matchingBorrowerIds.join(',')})`,
      )
    } else {
      builder = builder.or(`case_reference.ilike.%${term}%,loan_account_number.ilike.%${term}%`)
    }
  }

  const { data, error, count } = await builder
  if (error) handleDbError(error, 'Failed to list recovery cases')

  const rows = (data || []).map((row) => formatCaseForRole(row, auth.role))
  return paginatedResponse(rows, count ?? rows.length, pagination)
}

export async function getCaseById(db, auth, caseId) {
  const row = await assertCaseAccess(db, auth, caseId)
  return formatCaseForRole(row, auth.role)
}

export async function getCaseDetails(db, auth, caseId) {
  const caseRow = await assertCaseAccess(db, auth, caseId)

  let assignmentsQuery = null
  if (auth.role !== 'borrower') {
    assignmentsQuery = db
      .from('case_assignments')
      .select('*, agents!fk_assignments_org_agent(id, employee_code, profiles(full_name))')
      .eq('case_id', caseId)
      .eq('organization_id', auth.organizationId)
      .order('assigned_at', { ascending: false })
    if (auth.role === 'agent') {
      assignmentsQuery = assignmentsQuery.eq('agent_id', auth.agentId)
    }
  }

  let complianceQuery = null
  if (auth.role !== 'borrower') {
    complianceQuery = db
      .from('compliance_alerts')
      .select('*')
      .eq('case_id', caseId)
      .eq('organization_id', auth.organizationId)
      .order('created_at', { ascending: false })
    if (auth.role === 'agent') {
      complianceQuery = complianceQuery.eq('agent_id', auth.agentId)
    }
  }

  const [
    borrowerRes,
    agentRes,
    interactionsRes,
    promisesRes,
    paymentsRes,
    grievancesRes,
    complianceRes,
    assignmentsRes,
  ] = await Promise.all([
    db
      .from('borrowers')
      .select('*')
      .eq('id', caseRow.borrower_id)
      .eq('organization_id', auth.organizationId)
      .single(),
    caseRow.assigned_agent_id && auth.role !== 'borrower'
      ? db
          .from('agents')
          .select('id, employee_code, availability_status, current_workload, max_active_cases, profiles(full_name, email, phone)')
          .eq('id', caseRow.assigned_agent_id)
          .eq('organization_id', auth.organizationId)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    auth.role !== 'borrower'
      ? db
          .from('case_interactions')
          .select('*')
          .eq('case_id', caseId)
          .eq('organization_id', auth.organizationId)
          .order('interaction_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    db
      .from('promise_to_pay')
      .select('*')
      .eq('case_id', caseId)
      .eq('organization_id', auth.organizationId)
      .order('promised_date', { ascending: false }),
    db
      .from('payments')
      .select('*')
      .eq('case_id', caseId)
      .eq('organization_id', auth.organizationId)
      .order('created_at', { ascending: false }),
    db
      .from('grievances')
      .select('*')
      .eq('case_id', caseId)
      .eq('organization_id', auth.organizationId)
      .order('created_at', { ascending: false }),
    complianceQuery || Promise.resolve({ data: [], error: null }),
    assignmentsQuery || Promise.resolve({ data: [], error: null }),
  ])

  if (borrowerRes.error) handleDbError(borrowerRes.error, 'Failed to load case borrower')
  if (agentRes.error) handleDbError(agentRes.error, 'Failed to load assigned agent')
  if (interactionsRes.error) handleDbError(interactionsRes.error, 'Failed to load case interactions')
  if (promisesRes.error) handleDbError(promisesRes.error, 'Failed to load case promises')
  if (paymentsRes.error) handleDbError(paymentsRes.error, 'Failed to load case payments')
  if (grievancesRes.error) handleDbError(grievancesRes.error, 'Failed to load case grievances')
  if (complianceRes.error) handleDbError(complianceRes.error, 'Failed to load case compliance alerts')
  if (assignmentsRes.error) handleDbError(assignmentsRes.error, 'Failed to load case assignment history')

  const interactions = interactionsRes.data || []
  const promises = promisesRes.data || []
  const payments = paymentsRes.data || []
  const grievances = grievancesRes.data || []
  const complianceAlerts = complianceRes.data || []
  const assignments = assignmentsRes.data || []

  const timeline = [
    ...interactions.map((x) => ({
      eventType: 'interaction',
      timestamp: x.interaction_at,
      data: x,
    })),
    ...promises.map((x) => ({
      eventType: 'promise_to_pay',
      timestamp: x.created_at,
      data: x,
    })),
    ...payments.map((x) => ({
      eventType: 'payment',
      timestamp: x.paid_at || x.created_at,
      data: x,
    })),
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

  const totalConfirmedPaid = payments
    .filter((p) => p.payment_status === 'confirmed' && p.verified_by_gateway === true)
    .reduce((sum, p) => sum + Number(p.amount || 0), 0)

  const pendingPayments = payments.filter((p) =>
    ['initiated', 'pending_verification'].includes(p.payment_status),
  )
  const unconfirmedPaymentsAmount = pendingPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)

  return {
    caseRecord: formatCaseForRole(caseRow, auth.role),
    borrower: formatBorrowerForRole(borrowerRes.data, auth.role),
    assignedAgent: agentRes.data || null,
    allowedStatusTransitions: auth.role === 'borrower' ? [] : ALLOWED_TRANSITIONS[caseRow.case_status] || [],
    summary: {
      totalConfirmedPaid,
      unconfirmedPaymentsAmount,
      pendingPaymentsCount: pendingPayments.length,
      activePromisesCount: promises.filter((p) => p.status === 'active').length,
      fulfilledPromisesCount: promises.filter((p) => p.status === 'fulfilled').length,
      missedPromisesCount: promises.filter((p) => p.status === 'missed').length,
      unresolvedGrievancesCount: grievances.filter((g) => ['open', 'investigating'].includes(g.status)).length,
      resolvedGrievancesCount: grievances.filter((g) => ['resolved', 'rejected'].includes(g.status)).length,
      unresolvedComplianceAlertsCount: complianceAlerts.filter((a) => ['open', 'in_review'].includes(a.status)).length,
      resolvedComplianceAlertsCount: complianceAlerts.filter((a) => ['resolved', 'dismissed'].includes(a.status)).length,
    },
    timeline,
    interactions,
    promises,
    payments,
    grievances,
    complianceAlerts,
    assignments,
  }
}

export async function createCase(db, auth, payload) {
  for (const protectedField of PROTECTED_CASE_CREATE_FIELDS) {
    if (payload[protectedField] !== undefined) {
      throw new AppError(`Protected field ${protectedField} cannot be supplied`, 400)
    }
  }

  assertEnum(payload.priority, PRIORITIES, 'priority')
  assertEnum(payload.recovery_channel, CHANNELS, 'recovery_channel')

  const { data: borrower, error: borrowerErr } = await db
    .from('borrowers')
    .select('id')
    .eq('id', payload.borrower_id)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (borrowerErr) handleDbError(borrowerErr, 'Failed to validate borrower')
  if (!borrower) throw new AppError('Borrower not found in your organization', 404)

  const { data, error } = await db
    .from('recovery_cases')
    .insert({
      organization_id: auth.organizationId,
      case_reference: payload.case_reference,
      loan_account_number: payload.loan_account_number,
      borrower_id: payload.borrower_id,
      outstanding_amount: payload.outstanding_amount,
      due_amount: payload.due_amount,
      overdue_days: payload.overdue_days ?? 0,
      case_status: 'new',
      priority: payload.priority || 'medium',
      risk_score: payload.risk_score ?? 50,
      recovery_channel: payload.recovery_channel || 'digital',
      next_followup_at: payload.next_followup_at || null,
      notes: payload.notes || null,
    })
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to create recovery case')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'CASE_CREATED',
    entityType: 'recovery_case',
    entityId: data.id,
    newValues: { case_reference: data.case_reference, loan_account_number: data.loan_account_number },
  })

  return data
}

export async function updateCase(db, auth, caseId, payload) {
  const existing = await assertCaseAccess(db, auth, caseId)

  if (auth.role === 'borrower') {
    throw new AppError('Forbidden: borrowers cannot modify recovery cases directly', 403)
  }

  for (const protectedField of PROTECTED_CASE_UPDATE_FIELDS) {
    if (payload[protectedField] !== undefined) {
      throw new AppError(`Protected field ${protectedField} cannot be modified`, 400)
    }
  }

  assertEnum(payload.case_status, CASE_STATUSES, 'case_status')
  assertEnum(payload.priority, PRIORITIES, 'priority')
  assertEnum(payload.recovery_channel, CHANNELS, 'recovery_channel')

  if (payload.case_status && payload.case_status !== existing.case_status) {
    const allowedNext = ALLOWED_TRANSITIONS[existing.case_status] || []
    if (!allowedNext.includes(payload.case_status)) {
      throw new AppError(
        `Invalid case status transition from ${existing.case_status} to ${payload.case_status}`,
        400,
      )
    }
  }

  const allowedForAgent = ['case_status', 'next_followup_at', 'notes']
  const allowedForManager = [...allowedForAgent, 'priority', 'recovery_channel']

  if (auth.role === 'agent') {
    for (const managerOnlyField of ['priority', 'recovery_channel']) {
      if (payload[managerOnlyField] !== undefined) {
        throw new AppError(`Forbidden: agents cannot modify ${managerOnlyField}`, 403)
      }
    }
  }

  if (payload.next_followup_at !== undefined && payload.next_followup_at !== null && payload.next_followup_at !== '') {
    const parsedFollowup = new Date(payload.next_followup_at)
    if (Number.isNaN(parsedFollowup.getTime())) {
      throw new AppError('next_followup_at must be a valid date/time', 400)
    }
  }

  const allowedFields = auth.role === 'agent' ? allowedForAgent : allowedForManager

  const updates = { last_action_at: new Date().toISOString() }
  let hasFieldUpdate = false
  for (const field of allowedFields) {
    if (payload[field] !== undefined) {
      updates[field] =
        field === 'next_followup_at' && payload[field] === ''
          ? null
          : field === 'notes' && typeof payload[field] === 'string'
            ? payload[field].trim() || null
            : payload[field]
      hasFieldUpdate = true
    }
  }

  if (!hasFieldUpdate) {
    throw new AppError('No permitted fields provided for case update', 400)
  }

  const { data, error } = await db
    .from('recovery_cases')
    .update(updates)
    .eq('id', caseId)
    .eq('organization_id', auth.organizationId)
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to update recovery case')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'CASE_UPDATED',
    entityType: 'recovery_case',
    entityId: caseId,
    oldValues: { case_status: existing.case_status, priority: existing.priority },
    newValues: updates,
  })

  return data
}

export async function getCaseTimeline(db, auth, caseId) {
  await assertCaseAccess(db, auth, caseId)

  const [interactionsRes, promisesRes, paymentsRes] = await Promise.all([
    auth.role !== 'borrower'
      ? db
          .from('case_interactions')
          .select('*')
          .eq('case_id', caseId)
          .eq('organization_id', auth.organizationId)
          .order('interaction_at', { ascending: false })
      : Promise.resolve({ data: [], error: null }),
    db
      .from('promise_to_pay')
      .select('*')
      .eq('case_id', caseId)
      .eq('organization_id', auth.organizationId)
      .order('created_at', { ascending: false }),
    db
      .from('payments')
      .select('*')
      .eq('case_id', caseId)
      .eq('organization_id', auth.organizationId)
      .order('created_at', { ascending: false }),
  ])

  if (interactionsRes.error) handleDbError(interactionsRes.error, 'Failed to load case interactions')
  if (promisesRes.error) handleDbError(promisesRes.error, 'Failed to load case promises')
  if (paymentsRes.error) handleDbError(paymentsRes.error, 'Failed to load case payments')

  const timeline = [
    ...(interactionsRes.data || []).map((x) => ({
      eventType: 'interaction',
      timestamp: x.interaction_at,
      data: x,
    })),
    ...(promisesRes.data || []).map((x) => ({
      eventType: 'promise_to_pay',
      timestamp: x.created_at,
      data: x,
    })),
    ...(paymentsRes.data || []).map((x) => ({
      eventType: 'payment',
      timestamp: x.paid_at || x.created_at,
      data: x,
    })),
  ].sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime())

  return timeline
}

export async function getCaseInteractions(db, auth, caseId) {
  await assertCaseAccess(db, auth, caseId)

  if (auth.role === 'borrower') {
    throw new AppError('Forbidden: internal case interactions are not visible to borrowers', 403)
  }

  const { data, error } = await db
    .from('case_interactions')
    .select('*')
    .eq('case_id', caseId)
    .eq('organization_id', auth.organizationId)
    .order('interaction_at', { ascending: false })

  if (error) handleDbError(error, 'Failed to load interactions')
  return data || []
}

export async function getCaseRecommendations(db, auth, caseId) {
  await assertCaseAccess(db, auth, caseId)

  if (auth.role === 'borrower') {
    throw new AppError('Forbidden: internal AI recommendations are not visible to borrowers', 403)
  }

  const { data, error } = await db
    .from('ai_recommendations')
    .select('*')
    .eq('case_id', caseId)
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })

  if (error) handleDbError(error, 'Failed to load AI recommendations')
  return data || []
}

export async function getCaseVoiceNotes(db, auth, caseId) {
  await assertCaseAccess(db, auth, caseId)

  const { data, error } = await db
    .from('voice_notes')
    .select('*')
    .eq('case_id', caseId)
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })

  if (error) handleDbError(error, 'Failed to load case voice notes')
  return data || []
}

