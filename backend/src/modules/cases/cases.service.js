import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'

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

  let builder = db
    .from('recovery_cases')
    .select('*, borrowers(id, full_name, city, state, preferred_language)', { count: 'exact' })
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })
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
  if (query.assignedAgentId && ['admin', 'manager'].includes(auth.role)) {
    builder = builder.eq('assigned_agent_id', query.assignedAgentId)
  }
  if (query.minOverdueDays !== undefined) {
    builder = builder.gte('overdue_days', Number.parseInt(query.minOverdueDays, 10) || 0)
  }
  if (query.maxOverdueDays !== undefined) {
    builder = builder.lte('overdue_days', Number.parseInt(query.maxOverdueDays, 10) || 0)
  }
  if (query.search) {
    const term = query.search.trim()
    builder = builder.or(`case_reference.ilike.%${term}%,loan_account_number.ilike.%${term}%`)
  }

  const { data, error, count } = await builder
  if (error) handleDbError(error, 'Failed to list recovery cases')

  return paginatedResponse(data || [], count ?? (data?.length || 0), pagination)
}

export async function getCaseById(db, auth, caseId) {
  return assertCaseAccess(db, auth, caseId)
}

export async function createCase(db, auth, payload) {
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
  const allowedForManager = [
    ...allowedForAgent,
    'priority',
    'risk_score',
    'recovery_channel',
    'due_amount',
    'outstanding_amount',
    'overdue_days',
  ]
  const allowedFields = auth.role === 'agent' ? allowedForAgent : allowedForManager

  const updates = { last_action_at: new Date().toISOString() }
  let hasFieldUpdate = false
  for (const field of allowedFields) {
    if (payload[field] !== undefined) {
      updates[field] = payload[field]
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
    db
      .from('case_interactions')
      .select('*')
      .eq('case_id', caseId)
      .eq('organization_id', auth.organizationId)
      .order('interaction_at', { ascending: false }),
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

