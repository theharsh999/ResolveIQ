import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'
import { assertCaseAccess } from '../cases/cases.service.js'

const GRIEVANCE_CATEGORIES = [
  'balance_dispute',
  'harassment_complaint',
  'payment_not_reflected',
  'incorrect_contact_timing',
  'other',
]
const GRIEVANCE_STATUSES = ['open', 'investigating', 'resolved', 'rejected']

export async function createGrievance(db, auth, payload) {
  const caseRow = await assertCaseAccess(db, auth, payload.case_id)
  assertEnum(payload.category, GRIEVANCE_CATEGORIES, 'category')

  const { data, error } = await db
    .from('grievances')
    .insert({
      organization_id: auth.organizationId,
      case_id: caseRow.id,
      borrower_id: caseRow.borrower_id,
      raised_by: auth.userId,
      category: payload.category,
      description: payload.description,
      status: 'open',
    })
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to submit grievance')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'GRIEVANCE_CREATED',
    entityType: 'grievance',
    entityId: data.id,
    newValues: { case_id: caseRow.id, category: data.category },
  })

  return data
}

export async function listGrievances(db, auth, query) {
  const pagination = parsePagination(query)

  let builder = db
    .from('grievances')
    .select('*', { count: 'exact' })
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (auth.role === 'borrower') {
    if (!auth.borrowerId) return paginatedResponse([], 0, pagination)
    builder = builder.eq('borrower_id', auth.borrowerId)
  }
  if (query.status) builder = builder.eq('status', query.status)
  if (query.caseId) builder = builder.eq('case_id', query.caseId)

  const { data, error, count } = await builder
  if (error) handleDbError(error, 'Failed to list grievances')
  return paginatedResponse(data || [], count ?? (data?.length || 0), pagination)
}

export async function getGrievanceById(db, auth, grievanceId) {
  const { data, error } = await db
    .from('grievances')
    .select('*')
    .eq('id', grievanceId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (error) handleDbError(error, 'Failed to load grievance')
  if (!data) throw new AppError('Grievance not found', 404)

  if (auth.role === 'borrower' && data.borrower_id !== auth.borrowerId) {
    throw new AppError('Forbidden: you can only view your own grievances', 403)
  }
  if (auth.role === 'agent') {
    await assertCaseAccess(db, auth, data.case_id)
  }

  return data
}

export async function updateGrievance(db, auth, grievanceId, payload) {
  const existing = await getGrievanceById(db, auth, grievanceId)
  assertEnum(payload.status, GRIEVANCE_STATUSES, 'status')

  const isClosing = ['resolved', 'rejected'].includes(payload.status)
  const updates = {
    status: payload.status,
    resolution_notes: payload.resolution_notes ?? existing.resolution_notes,
    resolved_by: isClosing ? auth.userId : existing.resolved_by,
    resolved_at: isClosing ? new Date().toISOString() : existing.resolved_at,
  }

  const { data, error } = await db
    .from('grievances')
    .update(updates)
    .eq('id', grievanceId)
    .eq('organization_id', auth.organizationId)
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to update grievance')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'GRIEVANCE_UPDATED',
    entityType: 'grievance',
    entityId: grievanceId,
    oldValues: { status: existing.status },
    newValues: { status: data.status },
  })

  return data
}

