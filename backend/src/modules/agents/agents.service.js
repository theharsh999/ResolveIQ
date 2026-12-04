import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum } from '../../middleware/validate.js'
import { getAdminClient, handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'

const ASSIGNMENT_CLOSE_STATUSES = ['completed', 'unassigned']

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

export async function assignCaseToAgent(auth, { case_id, agent_id, reason }) {
  const admin = getAdminClient()

  const [caseRes, agentRes] = await Promise.all([
    admin
      .from('recovery_cases')
      .select('id, organization_id, assigned_agent_id, case_status')
      .eq('id', case_id)
      .eq('organization_id', auth.organizationId)
      .maybeSingle(),
    admin
      .from('agents')
      .select('id, organization_id, availability_status, current_workload, max_active_cases')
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
  if (!['available', 'busy'].includes(targetAgent.availability_status)) {
    throw new AppError(`Agent is currently ${targetAgent.availability_status} and cannot accept cases`, 400)
  }

  if (caseRes.data.assigned_agent_id === agent_id) {
    throw new AppError('Case is already assigned to this agent', 409)
  }

  if (targetAgent.current_workload >= targetAgent.max_active_cases) {
    throw new AppError('Agent has reached maximum active case capacity', 409)
  }

  // Close existing active assignment if reassigning
  const { data: prevAssignment } = await admin
    .from('case_assignments')
    .select('id, agent_id')
    .eq('case_id', case_id)
    .eq('assignment_status', 'active')
    .maybeSingle()

  if (prevAssignment) {
    const { error: closeErr } = await admin
      .from('case_assignments')
      .update({ assignment_status: 'reassigned', ended_at: new Date().toISOString() })
      .eq('id', prevAssignment.id)
    if (closeErr) handleDbError(closeErr, 'Failed to close previous assignment')

    const { data: prevAgent } = await admin
      .from('agents')
      .select('current_workload')
      .eq('id', prevAssignment.agent_id)
      .single()

    if (prevAgent) {
      await admin
        .from('agents')
        .update({ current_workload: Math.max(0, prevAgent.current_workload - 1) })
        .eq('id', prevAssignment.agent_id)
    }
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

  const nextStatus = caseRes.data.case_status === 'new' ? 'assigned' : caseRes.data.case_status
  await admin
    .from('recovery_cases')
    .update({
      assigned_agent_id: agent_id,
      case_status: nextStatus,
      last_action_at: new Date().toISOString(),
    })
    .eq('id', case_id)

  await admin
    .from('agents')
    .update({ current_workload: targetAgent.current_workload + 1 })
    .eq('id', agent_id)

  await recordAuditLog({
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: prevAssignment ? 'CASE_REASSIGNED' : 'CASE_ASSIGNED',
    entityType: 'case_assignment',
    entityId: assignment.id,
    oldValues: prevAssignment ? { agent_id: prevAssignment.agent_id } : null,
    newValues: { case_id, agent_id, reason: reason || null },
  })

  return assignment
}

export async function updateAssignmentStatus(auth, assignmentId, { assignment_status, reason }) {
  assertEnum(assignment_status, ASSIGNMENT_CLOSE_STATUSES, 'assignment_status')
  const admin = getAdminClient()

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
    .select('*')
    .single()

  if (updateErr) handleDbError(updateErr, 'Failed to update assignment')

  if (assignment_status === 'unassigned') {
    await admin
      .from('recovery_cases')
      .update({ assigned_agent_id: null })
      .eq('id', existing.case_id)
  }

  const { data: agent } = await admin
    .from('agents')
    .select('current_workload')
    .eq('id', existing.agent_id)
    .single()

  if (agent) {
    await admin
      .from('agents')
      .update({ current_workload: Math.max(0, agent.current_workload - 1) })
      .eq('id', existing.agent_id)
  }

  await recordAuditLog({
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

