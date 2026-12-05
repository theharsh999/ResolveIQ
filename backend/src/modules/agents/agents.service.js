import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum } from '../../middleware/validate.js'
import { getAdminClient, handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'

const ASSIGNMENT_CLOSE_STATUSES = ['completed', 'unassigned']
const AVAILABILITY_STATUSES = ['available', 'busy', 'offline', 'on_leave']
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export async function adjustAgentWorkload(admin, organizationId, agentId, delta) {
  const { data: row, error: fetchErr } = await admin
    .from('agents')
    .select('id, current_workload')
    .eq('id', agentId)
    .eq('organization_id', organizationId)
    .maybeSingle()

  if (fetchErr) return { data: null, error: fetchErr, conflict: false }
  if (!row) {
    return {
      data: null,
      error: new AppError('Agent not found during workload adjustment', 404),
      conflict: false,
    }
  }

  const nextWorkload = Math.max(0, Number(row.current_workload ?? 0) + delta)
  const { data: updated, error: updErr } = await admin
    .from('agents')
    .update({ current_workload: nextWorkload })
    .eq('id', agentId)
    .eq('organization_id', organizationId)
    .eq('current_workload', row.current_workload)
    .select('id, current_workload')
    .maybeSingle()

  if (updErr) return { data: null, error: updErr, conflict: false }
  if (!updated) {
    return {
      data: null,
      error: new AppError('Concurrent agent workload modification detected', 409),
      conflict: true,
    }
  }

  return { data: updated, error: null, conflict: false, nextWorkload: updated.current_workload }
}

function throwWithRollbackDetails(err, rollbackFailures) {
  if (rollbackFailures.length === 0) throw err
  const appErr =
    err instanceof AppError
      ? err
      : new AppError(err?.message || 'Assignment operation failed', err?.statusCode || 500)
  appErr.details = {
    ...(appErr.details && typeof appErr.details === 'object' ? appErr.details : {}),
    rollbackSucceeded: false,
    reconciliationRequired: true,
    rollbackFailures,
  }
  throw appErr
}

async function runCompensationStep(failures, context, step, action) {
  try {
    const result = await action()
    if (result?.error) {
      const failure = {
        step,
        conflict: Boolean(result.conflict),
        error: result.error.message || String(result.error),
      }
      failures.push(failure)
      console.error('[assignment rollback failure]', { ...context, ...failure })
      return false
    }
    if (result?.requireRow && !result?.data) {
      const failure = {
        step,
        conflict: true,
        error: 'Concurrent state change detected during rollback (0 rows affected)',
      }
      failures.push(failure)
      console.error('[assignment rollback failure]', { ...context, ...failure })
      return false
    }
    return true
  } catch (compErr) {
    const failure = {
      step,
      conflict: false,
      error: compErr?.message || String(compErr),
    }
    failures.push(failure)
    console.error('[assignment rollback failure]', { ...context, ...failure })
    return false
  }
}

export async function listAgents(db, auth) {
  let builder = db
    .from('agents')
    .select('*, profiles(full_name, email, phone, account_status)')
    .eq('organization_id', auth.organizationId)
    .order('employee_code', { ascending: true })

  if (auth.role === 'agent') {
    builder = builder.eq('profile_id', auth.userId)
  }

  const { data, error } = await builder
  if (error) handleDbError(error, 'Failed to list agents')
  return data || []
}

export async function getAgentById(db, auth, agentId) {
  if (auth.role === 'agent' && auth.agentId !== agentId) {
    throw new AppError('Forbidden: agents can only view their own agent profile', 403)
  }

  const { data, error } = await db
    .from('agents')
    .select('*, profiles(full_name, email, phone, account_status)')
    .eq('id', agentId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (error) handleDbError(error, 'Failed to load agent')
  if (!data) throw new AppError('Agent not found', 404)
  return data
}

export async function getAgentCases(db, auth, agentId) {
  await getAgentById(db, auth, agentId)

  const { data, error } = await db
    .from('recovery_cases')
    .select('*')
    .eq('assigned_agent_id', agentId)
    .eq('organization_id', auth.organizationId)
    .order('next_followup_at', { ascending: true })

  if (error) handleDbError(error, 'Failed to load agent cases')
  return data || []
}

export async function assignCaseToAgent(auth, { case_id, agent_id, reason }, adminClient = null) {
  if (!UUID_REGEX.test(String(case_id || '')) || !UUID_REGEX.test(String(agent_id || ''))) {
    throw new AppError('Valid case_id and agent_id UUIDs are required', 400)
  }

  const admin = adminClient || getAdminClient()

  const [caseRes, agentRes] = await Promise.all([
    admin
      .from('recovery_cases')
      .select('id, organization_id, assigned_agent_id, case_status')
      .eq('id', case_id)
      .eq('organization_id', auth.organizationId)
      .maybeSingle(),
    admin
      .from('agents')
      .select('id, organization_id, availability_status, current_workload, max_active_cases, profiles(account_status)')
      .eq('id', agent_id)
      .eq('organization_id', auth.organizationId)
      .maybeSingle(),
  ])

  if (caseRes.error) handleDbError(caseRes.error, 'Failed to load case for assignment')
  if (!caseRes.data) throw new AppError('Recovery case not found in your organization', 404)
  if (['resolved', 'closed'].includes(caseRes.data.case_status)) {
    throw new AppError('Cannot assign a resolved or closed case', 400)
  }

  if (agentRes.error) handleDbError(agentRes.error, 'Failed to load agent for assignment')
  if (!agentRes.data) throw new AppError('Agent not found in your organization', 404)

  const targetAgent = agentRes.data
  if (targetAgent.profiles && targetAgent.profiles.account_status !== 'active') {
    throw new AppError(`Agent account is ${targetAgent.profiles.account_status} and cannot receive cases`, 400)
  }
  if (!['available', 'busy'].includes(targetAgent.availability_status)) {
    throw new AppError(`Agent is currently ${targetAgent.availability_status} and cannot accept cases`, 400)
  }

  if (caseRes.data.assigned_agent_id === agent_id) {
    throw new AppError('Case is already assigned to this agent', 409)
  }

  if (targetAgent.current_workload >= targetAgent.max_active_cases) {
    throw new AppError('Agent has reached maximum active case capacity', 409)
  }

  // Atomically reserve capacity slot on target agent before mutating assignments
  const { data: claimedAgent, error: claimErr } = await admin
    .from('agents')
    .update({ current_workload: targetAgent.current_workload + 1 })
    .eq('id', agent_id)
    .eq('organization_id', auth.organizationId)
    .eq('current_workload', targetAgent.current_workload)
    .eq('max_active_cases', targetAgent.max_active_cases)
    .in('availability_status', ['available', 'busy'])
    .select('id, current_workload, max_active_cases')
    .maybeSingle()

  if (claimErr) handleDbError(claimErr, 'Failed to reserve agent workload capacity')
  if (!claimedAgent) {
    throw new AppError('Agent workload or availability changed concurrently; please retry assignment', 409)
  }

  const now = new Date().toISOString()
  let closedPrevAssignment = null
  let createdAssignmentId = null
  let updatedCase = false
  let decrementedPrevAgent = false

  const rollback = async () => {
    const failures = []
    const ctx = { operation: 'assignCaseToAgent', organizationId: auth.organizationId, caseId: case_id, agentId: agent_id }

    if (decrementedPrevAgent && closedPrevAssignment) {
      await runCompensationStep(failures, ctx, 'restore_previous_agent_workload', () =>
        adjustAgentWorkload(admin, auth.organizationId, closedPrevAssignment.agent_id, +1),
      )
    }
    if (updatedCase) {
      await runCompensationStep(failures, ctx, 'restore_case_assignment_ref', async () => {
        const res = await admin
          .from('recovery_cases')
          .update({
            assigned_agent_id: caseRes.data.assigned_agent_id,
            case_status: caseRes.data.case_status,
          })
          .eq('id', case_id)
          .eq('organization_id', auth.organizationId)
          .eq('assigned_agent_id', agent_id)
          .select('id')
          .maybeSingle()
        return { ...res, requireRow: true }
      })
    }
    if (createdAssignmentId) {
      await runCompensationStep(failures, ctx, 'delete_created_assignment', async () => {
        const res = await admin
          .from('case_assignments')
          .delete()
          .eq('id', createdAssignmentId)
          .eq('organization_id', auth.organizationId)
        return { error: res.error }
      })
    }
    if (closedPrevAssignment) {
      await runCompensationStep(failures, ctx, 'reopen_previous_assignment', async () => {
        const res = await admin
          .from('case_assignments')
          .update({ assignment_status: 'active', ended_at: null })
          .eq('id', closedPrevAssignment.id)
          .eq('organization_id', auth.organizationId)
          .eq('assignment_status', 'reassigned')
          .select('id')
          .maybeSingle()
        return { ...res, requireRow: true }
      })
    }
    await runCompensationStep(failures, ctx, 'release_target_agent_workload', () =>
      adjustAgentWorkload(admin, auth.organizationId, agent_id, -1),
    )

    return failures
  }

  try {
    const { data: prevAssignment, error: prevFetchErr } = await admin
      .from('case_assignments')
      .select('id, agent_id')
      .eq('case_id', case_id)
      .eq('organization_id', auth.organizationId)
      .eq('assignment_status', 'active')
      .maybeSingle()

    if (prevFetchErr) handleDbError(prevFetchErr, 'Failed to check active case assignment')

    if (prevAssignment) {
      const { data: closedPrev, error: closeErr } = await admin
        .from('case_assignments')
        .update({ assignment_status: 'reassigned', ended_at: now })
        .eq('id', prevAssignment.id)
        .eq('organization_id', auth.organizationId)
        .eq('assignment_status', 'active')
        .select('id, agent_id')
        .maybeSingle()
      if (closeErr) handleDbError(closeErr, 'Failed to close previous assignment')
      if (!closedPrev) {
        throw new AppError('Case assignment changed concurrently; please retry', 409)
      }
      closedPrevAssignment = closedPrev
    }

    const { data: assignment, error: insertErr } = await admin
      .from('case_assignments')
      .insert({
        organization_id: auth.organizationId,
        case_id,
        agent_id,
        assigned_by: auth.userId,
        assignment_status: 'active',
        reason: reason || null,
      })
      .select('*')
      .single()

    if (insertErr) handleDbError(insertErr, 'Failed to create case assignment')
    createdAssignmentId = assignment.id

    const nextStatus = caseRes.data.case_status === 'new' ? 'assigned' : caseRes.data.case_status
    const { error: caseUpdateErr } = await admin
      .from('recovery_cases')
      .update({
        assigned_agent_id: agent_id,
        case_status: nextStatus,
        last_action_at: now,
      })
      .eq('id', case_id)
      .eq('organization_id', auth.organizationId)

    if (caseUpdateErr) handleDbError(caseUpdateErr, 'Failed to update case assignment reference')
    updatedCase = true

    if (closedPrevAssignment) {
      const decRes = await adjustAgentWorkload(
        admin,
        auth.organizationId,
        closedPrevAssignment.agent_id,
        -1,
      )
      if (decRes.error) {
        if (decRes.error instanceof AppError) throw decRes.error
        handleDbError(decRes.error, 'Failed to update previous agent workload')
      }
      decrementedPrevAgent = true
    }

    await recordAuditLog({
      dbClient: adminClient ? admin : null,
      organizationId: auth.organizationId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: closedPrevAssignment ? 'CASE_REASSIGNED' : 'CASE_ASSIGNED',
      entityType: 'case_assignment',
      entityId: assignment.id,
      oldValues: closedPrevAssignment ? { agent_id: closedPrevAssignment.agent_id } : null,
      newValues: { case_id, agent_id, reason: reason || null },
    })

    return assignment
  } catch (err) {
    const rollbackFailures = await rollback()
    throwWithRollbackDetails(err, rollbackFailures)
  }
}

export async function updateAssignmentStatus(auth, assignmentId, { assignment_status, reason }, adminClient = null) {
  assertEnum(assignment_status, ASSIGNMENT_CLOSE_STATUSES, 'assignment_status')
  const admin = adminClient || getAdminClient()

  const { data: existing, error: fetchErr } = await admin
    .from('case_assignments')
    .select('*')
    .eq('id', assignmentId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (fetchErr) handleDbError(fetchErr, 'Failed to load assignment')
  if (!existing) throw new AppError('Assignment not found', 404)
  if (existing.assignment_status !== 'active') {
    throw new AppError('Only active assignments can be updated', 400)
  }

  const { data: updated, error: updateErr } = await admin
    .from('case_assignments')
    .update({
      assignment_status,
      reason: reason || existing.reason,
      ended_at: new Date().toISOString(),
    })
    .eq('id', assignmentId)
    .eq('organization_id', auth.organizationId)
    .eq('assignment_status', 'active')
    .select('*')
    .maybeSingle()

  if (updateErr) handleDbError(updateErr, 'Failed to update assignment')
  if (!updated) {
    throw new AppError('Assignment was already updated concurrently', 409)
  }

  let clearedCaseAgent = false
  let decrementedAgent = false

  const rollback = async () => {
    const failures = []
    const ctx = {
      operation: 'updateAssignmentStatus',
      organizationId: auth.organizationId,
      assignmentId,
      caseId: existing.case_id,
      agentId: existing.agent_id,
    }

    if (decrementedAgent) {
      await runCompensationStep(failures, ctx, 'restore_agent_workload', () =>
        adjustAgentWorkload(admin, auth.organizationId, existing.agent_id, +1),
      )
    }
    if (clearedCaseAgent) {
      await runCompensationStep(failures, ctx, 'restore_case_assigned_agent', async () => {
        const res = await admin
          .from('recovery_cases')
          .update({ assigned_agent_id: existing.agent_id })
          .eq('id', existing.case_id)
          .eq('organization_id', auth.organizationId)
          .is('assigned_agent_id', null)
          .select('id')
          .maybeSingle()
        return { ...res, requireRow: true }
      })
    }
    await runCompensationStep(failures, ctx, 'reopen_assignment_status', async () => {
      const res = await admin
        .from('case_assignments')
        .update({
          assignment_status: 'active',
          reason: existing.reason,
          ended_at: null,
        })
        .eq('id', assignmentId)
        .eq('organization_id', auth.organizationId)
        .eq('assignment_status', assignment_status)
        .select('id')
        .maybeSingle()
      return { ...res, requireRow: true }
    })

    return failures
  }

  try {
    if (assignment_status === 'unassigned') {
      const { error: caseErr } = await admin
        .from('recovery_cases')
        .update({ assigned_agent_id: null })
        .eq('id', existing.case_id)
        .eq('organization_id', auth.organizationId)
      if (caseErr) handleDbError(caseErr, 'Failed to unassign case reference')
      clearedCaseAgent = true
    }

    const decRes = await adjustAgentWorkload(
      admin,
      auth.organizationId,
      existing.agent_id,
      -1,
    )
    if (decRes.error) {
      if (decRes.error instanceof AppError) throw decRes.error
      handleDbError(decRes.error, 'Failed to decrement agent workload')
    }
    decrementedAgent = true

    await recordAuditLog({
      dbClient: adminClient ? admin : null,
      organizationId: auth.organizationId,
      actorId: auth.userId,
      actorRole: auth.role,
      action: 'ASSIGNMENT_UPDATED',
      entityType: 'case_assignment',
      entityId: assignmentId,
      oldValues: { assignment_status: existing.assignment_status },
      newValues: { assignment_status },
    })

    return updated
  } catch (err) {
    const rollbackFailures = await rollback()
    throwWithRollbackDetails(err, rollbackFailures)
  }
}

export async function getAssignmentHistory(db, auth, query) {
  const pagination = parsePagination(query)

  let builder = db
    .from('case_assignments')
    .select('*', { count: 'exact' })
    .eq('organization_id', auth.organizationId)
    .order('assigned_at', { ascending: false })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (auth.role === 'agent') {
    builder = builder.eq('agent_id', auth.agentId)
  } else if (query.caseId) {
    builder = builder.eq('case_id', query.caseId)
  }

  const { data, error, count } = await builder
  if (error) handleDbError(error, 'Failed to load assignment history')
  return paginatedResponse(data || [], count ?? (data?.length || 0), pagination)
}

export async function getAgentDashboard(db, auth) {
  if (!auth.agentId) {
    throw new AppError('Agent profile not found for authenticated user', 403)
  }

  const [agentRes, casesRes] = await Promise.all([
    db
      .from('agents')
      .select('*, profiles(full_name, email, phone, account_status)')
      .eq('id', auth.agentId)
      .eq('organization_id', auth.organizationId)
      .single(),
    db
      .from('recovery_cases')
      .select('*')
      .eq('organization_id', auth.organizationId)
      .eq('assigned_agent_id', auth.agentId)
      .order('next_followup_at', { ascending: true }),
  ])

  if (agentRes.error) handleDbError(agentRes.error, 'Failed to load agent profile')
  if (casesRes.error) handleDbError(casesRes.error, 'Failed to load assigned recovery cases')

  const agent = agentRes.data
  const cases = casesRes.data || []
  const caseIds = cases.map((c) => c.id)

  let payments = []
  let promises = []
  let interactions = []
  let complianceAlerts = []

  if (caseIds.length > 0) {
    const [paymentsRes, promisesRes, interactionsRes, alertsRes] = await Promise.all([
      db
        .from('payments')
        .select('*')
        .in('case_id', caseIds)
        .eq('organization_id', auth.organizationId)
        .order('created_at', { ascending: false }),
      db
        .from('promise_to_pay')
        .select('*')
        .in('case_id', caseIds)
        .eq('organization_id', auth.organizationId)
        .order('promised_date', { ascending: false }),
      db
        .from('case_interactions')
        .select('*')
        .in('case_id', caseIds)
        .eq('organization_id', auth.organizationId)
        .order('interaction_at', { ascending: false })
        .limit(100),
      db
        .from('compliance_alerts')
        .select('*')
        .eq('organization_id', auth.organizationId)
        .eq('agent_id', auth.agentId)
        .in('status', ['open', 'in_review']),
    ])

    if (paymentsRes.error) handleDbError(paymentsRes.error, 'Failed to load agent payments')
    if (promisesRes.error) handleDbError(promisesRes.error, 'Failed to load agent promises')
    if (interactionsRes.error) handleDbError(interactionsRes.error, 'Failed to load agent interactions')
    if (alertsRes.error) handleDbError(alertsRes.error, 'Failed to load agent compliance alerts')

    payments = paymentsRes.data || []
    promises = promisesRes.data || []
    interactions = interactionsRes.data || []
    complianceAlerts = alertsRes.data || []
  }

  const now = new Date()
  const nowMs = now.getTime()
  const startOfToday = new Date(now)
  startOfToday.setHours(0, 0, 0, 0)
  const endOfToday = new Date(now)
  endOfToday.setHours(23, 59, 59, 999)
  const startMs = startOfToday.getTime()
  const endMs = endOfToday.getTime()

  const activeCases = cases.filter((c) => !['resolved', 'closed'].includes(c.case_status))
  const resolvedCases = cases.filter((c) => ['resolved', 'closed'].includes(c.case_status))

  let todayFollowupsCount = 0
  let overdueFollowupsCount = 0
  let upcomingFollowupsCount = 0
  let unscheduledFollowupsCount = 0

  for (const c of activeCases) {
    if (!c.next_followup_at) {
      unscheduledFollowupsCount += 1
      continue
    }
    const ms = new Date(c.next_followup_at).getTime()
    if (!Number.isFinite(ms)) {
      unscheduledFollowupsCount += 1
    } else if (ms < nowMs) {
      overdueFollowupsCount += 1
      if (ms >= startMs && ms <= endMs) todayFollowupsCount += 1
    } else if (ms >= startMs && ms <= endMs) {
      todayFollowupsCount += 1
    } else {
      upcomingFollowupsCount += 1
    }
  }

  const activePromises = promises.filter((p) => p.status === 'active')
  const fulfilledPromises = promises.filter((p) => p.status === 'fulfilled')
  const evaluatedPromises = promises.filter((p) => ['fulfilled', 'missed'].includes(p.status))
  const promiseFulfilmentRate =
    evaluatedPromises.length > 0
      ? Number(((fulfilledPromises.length / evaluatedPromises.length) * 100).toFixed(1))
      : 0

  const confirmedPayments = payments.filter(
    (p) => p.payment_status === 'confirmed' && p.verified_by_gateway === true,
  )
  const pendingPayments = payments.filter((p) =>
    ['initiated', 'pending_verification'].includes(p.payment_status),
  )

  const confirmedCollected = confirmedPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  const pendingVerificationAmount = pendingPayments.reduce((sum, p) => sum + Number(p.amount || 0), 0)
  const totalAssignedOutstanding = activeCases.reduce(
    (sum, c) => sum + Number(c.outstanding_amount || 0),
    0,
  )
  const activePromisesAmount = activePromises.reduce(
    (sum, p) => sum + Number(p.promised_amount || 0),
    0,
  )

  const statusCounts = new Map()
  for (const c of cases) {
    statusCounts.set(c.case_status, (statusCounts.get(c.case_status) || 0) + 1)
  }
  const statusDistribution = [...statusCounts.entries()].map(([status, count]) => ({
    status,
    count,
  }))

  const collectionBuckets = new Map()
  for (const p of payments) {
    const key = String(p.paid_at || p.created_at).slice(0, 10)
    const entry = collectionBuckets.get(key) || { date: key, confirmed: 0, unverified: 0 }
    if (p.payment_status === 'confirmed' && p.verified_by_gateway === true) {
      entry.confirmed += Number(p.amount || 0)
    } else if (['initiated', 'pending_verification'].includes(p.payment_status)) {
      entry.unverified += Number(p.amount || 0)
    }
    collectionBuckets.set(key, entry)
  }
  const collectionPerformanceOverTime = [...collectionBuckets.values()].sort((a, b) =>
    a.date.localeCompare(b.date),
  )

  const cutoff14d = nowMs - 14 * 86_400_000
  const recentInteractionsCount = interactions.filter((i) => {
    const ms = new Date(i.interaction_at).getTime()
    return Number.isFinite(ms) && ms >= cutoff14d
  }).length

  return {
    agent,
    kpis: {
      assignedActiveCases: activeCases.length,
      totalAssignedCases: cases.length,
      todayFollowupsCount,
      overdueFollowupsCount,
      casesResolvedCount: resolvedCases.length,
      activePromisesCount: activePromises.length,
      activePromisesAmount,
      confirmedCollected,
      pendingVerificationAmount,
      pendingPaymentsCount: pendingPayments.length,
      totalAssignedOutstanding,
      currentWorkload: agent.current_workload,
      maxActiveCases: agent.max_active_cases,
      availabilityStatus: agent.availability_status,
      openComplianceAlertsCount: complianceAlerts.length,
      promiseFulfilmentRate,
    },
    charts: {
      collectionPerformanceOverTime,
      statusDistribution,
      followupCompletion: [
        { label: 'Overdue', count: overdueFollowupsCount },
        { label: 'Due Today', count: todayFollowupsCount },
        { label: 'Upcoming', count: upcomingFollowupsCount },
        { label: 'Unscheduled', count: unscheduledFollowupsCount },
      ],
      interactionsLast14d: recentInteractionsCount,
    },
  }
}

export async function updateAgentAvailability(db, auth, payload) {
  if (!auth.agentId) {
    throw new AppError('Agent profile not found for authenticated user', 403)
  }
  assertEnum(payload.availability_status, AVAILABILITY_STATUSES, 'availability_status')

  const { data: existing, error: fetchErr } = await db
    .from('agents')
    .select('id, availability_status')
    .eq('id', auth.agentId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (fetchErr) handleDbError(fetchErr, 'Failed to load agent availability')
  if (!existing) throw new AppError('Agent record not found', 404)

  const { data: updated, error: updateErr } = await db
    .from('agents')
    .update({ availability_status: payload.availability_status })
    .eq('id', auth.agentId)
    .eq('organization_id', auth.organizationId)
    .select('*, profiles(full_name, email, phone, account_status)')
    .single()

  if (updateErr) handleDbError(updateErr, 'Failed to update agent availability')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'AGENT_AVAILABILITY_UPDATED',
    entityType: 'agent',
    entityId: auth.agentId,
    oldValues: { availability_status: existing.availability_status },
    newValues: { availability_status: updated.availability_status },
  })

  return updated
}

export async function getAgentNotifications(db, auth) {
  if (!auth.agentId) {
    throw new AppError('Agent profile not found for authenticated user', 403)
  }

  const next24hIso = new Date(Date.now() + 24 * 3600_000).toISOString()

  const [dbNotificationsRes, assignmentsRes, followupsRes] = await Promise.all([
    db
      .from('notifications')
      .select('*')
      .eq('organization_id', auth.organizationId)
      .eq('recipient_profile_id', auth.userId)
      .order('created_at', { ascending: false })
      .limit(30),
    db
      .from('case_assignments')
      .select('id, case_id, assignment_status, reason, assigned_at')
      .eq('organization_id', auth.organizationId)
      .eq('agent_id', auth.agentId)
      .eq('assignment_status', 'active')
      .order('assigned_at', { ascending: false })
      .limit(15),
    db
      .from('recovery_cases')
      .select('id, case_reference, loan_account_number, next_followup_at, case_status, priority')
      .eq('organization_id', auth.organizationId)
      .eq('assigned_agent_id', auth.agentId)
      .not('case_status', 'in', '("resolved","closed")')
      .not('next_followup_at', 'is', null)
      .lte('next_followup_at', next24hIso)
      .order('next_followup_at', { ascending: true }),
  ])

  if (dbNotificationsRes.error) handleDbError(dbNotificationsRes.error, 'Failed to load notifications')
  if (assignmentsRes.error) handleDbError(assignmentsRes.error, 'Failed to load assignment notifications')
  if (followupsRes.error) handleDbError(followupsRes.error, 'Failed to load follow-up reminders')

  const nowMs = Date.now()
  const assignmentAlerts = (assignmentsRes.data || []).map((a) => ({
    id: `assign-${a.id}`,
    type: 'assignment',
    caseId: a.case_id,
    title: 'Active case assignment',
    detail: a.reason || 'Assigned to your active recovery queue.',
    timestamp: a.assigned_at,
  }))

  const followupAlerts = (followupsRes.data || []).map((c) => {
    const isOverdue = new Date(c.next_followup_at).getTime() < nowMs
    return {
      id: `followup-${c.id}`,
      type: isOverdue ? 'overdue_followup' : 'upcoming_followup',
      caseId: c.id,
      caseReference: c.case_reference,
      title: isOverdue
        ? `Overdue follow-up · ${c.case_reference}`
        : `Upcoming follow-up · ${c.case_reference}`,
      detail: `Priority: ${c.priority} · Due ${new Date(c.next_followup_at).toLocaleString('en-IN')}`,
      timestamp: c.next_followup_at,
    }
  })

  return {
    dbNotifications: dbNotificationsRes.data || [],
    alerts: [...followupAlerts, ...assignmentAlerts].sort(
      (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime(),
    ),
    supportsReadTracking: false,
  }
}

export async function getAgentVoiceNotes(db, auth) {
  if (!auth.agentId) {
    throw new AppError('Agent profile not found for authenticated user', 403)
  }

  const { data: assignedCases, error: casesErr } = await db
    .from('recovery_cases')
    .select('id, case_reference, loan_account_number, borrowers!fk_cases_org_borrower(id, full_name, preferred_language)')
    .eq('organization_id', auth.organizationId)
    .eq('assigned_agent_id', auth.agentId)
    .order('created_at', { ascending: false })

  if (casesErr) handleDbError(casesErr, 'Failed to load assigned cases for voice notes')

  const cases = assignedCases || []
  if (cases.length === 0) {
    return {
      cases: [],
      notes: [],
      aiConfigured: false,
      message: 'No assigned cases available for voice notes.',
    }
  }

  const caseIds = cases.map((c) => c.id)
  const { data: notes, error: notesErr } = await db
    .from('voice_notes')
    .select('*')
    .eq('organization_id', auth.organizationId)
    .in('case_id', caseIds)
    .order('created_at', { ascending: false })

  if (notesErr) handleDbError(notesErr, 'Failed to load voice notes')

  return {
    cases,
    notes: notes || [],
    aiConfigured: false,
    message:
      'External speech-to-text and AI sentiment workers are not configured yet. Audio upload URLs (when bucket is provisioned), playback URLs, and stored metadata remain operational.',
  }
}

