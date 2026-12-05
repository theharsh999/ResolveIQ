import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'
import { assertCaseAccess } from '../cases/cases.service.js'

const ALERT_REVIEW_STATUSES = ['in_review', 'resolved', 'dismissed']

export async function listComplianceAlerts(db, auth, query) {
  const pagination = parsePagination(query)

  if (query.caseId) {
    await assertCaseAccess(db, auth, query.caseId)
  }

  let builder = db
    .from('compliance_alerts')
    .select('*', { count: 'exact' })
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (auth.role === 'agent') {
    builder = builder.eq('agent_id', auth.agentId)
  }
  if (query.caseId) builder = builder.eq('case_id', query.caseId)
  if (query.status) builder = builder.eq('status', query.status)
  if (query.severity) builder = builder.eq('severity', query.severity)

  const { data, error, count } = await builder
  if (error) handleDbError(error, 'Failed to list compliance alerts')
  return paginatedResponse(data || [], count ?? (data?.length || 0), pagination)
}

export async function reviewComplianceAlert(db, auth, alertId, payload) {
  assertEnum(payload.status, ALERT_REVIEW_STATUSES, 'status')

  const { data: existing, error: fetchErr } = await db
    .from('compliance_alerts')
    .select('*')
    .eq('id', alertId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (fetchErr) handleDbError(fetchErr, 'Failed to load compliance alert')
  if (!existing) throw new AppError('Compliance alert not found', 404)

  const isFinal = ['resolved', 'dismissed'].includes(payload.status)
  const { data, error } = await db
    .from('compliance_alerts')
    .update({
      status: payload.status,
      resolution_notes: payload.resolution_notes || existing.resolution_notes,
      resolved_by: isFinal ? auth.userId : existing.resolved_by,
      resolved_at: isFinal ? new Date().toISOString() : existing.resolved_at,
    })
    .eq('id', alertId)
    .eq('organization_id', auth.organizationId)
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to review compliance alert')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'COMPLIANCE_ALERT_REVIEWED',
    entityType: 'compliance_alert',
    entityId: alertId,
    oldValues: { status: existing.status },
    newValues: { status: data.status, resolution_notes: data.resolution_notes },
  })

  return data
}

export async function listAuditLogs(db, auth, query) {
  const pagination = parsePagination(query)

  let builder = db
    .from('audit_logs')
    .select('*', { count: 'exact' })
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (query.entityType) builder = builder.eq('entity_type', query.entityType)
  if (query.action) builder = builder.eq('action', query.action)

  const { data, error, count } = await builder
  if (error) handleDbError(error, 'Failed to load audit logs')
  return paginatedResponse(data || [], count ?? (data?.length || 0), pagination)
}

