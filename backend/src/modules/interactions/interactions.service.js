import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'
import { assertCaseAccess } from '../cases/cases.service.js'

const INTERACTION_TYPES = [
  'call',
  'visit',
  'whatsapp',
  'sms',
  'email',
  'callback_scheduled',
  'note',
  'status_change',
]
const CHANNELS = ['field', 'phone', 'whatsapp', 'sms', 'email', 'portal', 'system']

export async function createInteraction(db, auth, caseId, payload) {
  if (auth.role === 'borrower') {
    throw new AppError('Forbidden: borrowers cannot log agent interactions', 403)
  }

  const caseRow = await assertCaseAccess(db, auth, caseId)
  assertEnum(payload.interaction_type, INTERACTION_TYPES, 'interaction_type')
  assertEnum(payload.channel, CHANNELS, 'channel')

  const { data, error } = await db
    .from('case_interactions')
    .insert({
      organization_id: auth.organizationId,
      case_id: caseRow.id,
      actor_id: auth.userId,
      interaction_type: payload.interaction_type,
      channel: payload.channel,
      outcome: payload.outcome || null,
      notes: payload.notes || null,
      gps_latitude: payload.gps_latitude ?? null,
      gps_longitude: payload.gps_longitude ?? null,
      interaction_at: payload.interaction_at || new Date().toISOString(),
    })
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to record interaction')

  const caseUpdates = { last_action_at: data.interaction_at }
  if (payload.next_followup_at) {
    caseUpdates.next_followup_at = payload.next_followup_at
  }
  await db
    .from('recovery_cases')
    .update(caseUpdates)
    .eq('id', caseRow.id)
    .eq('organization_id', auth.organizationId)

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'INTERACTION_RECORDED',
    entityType: 'case_interaction',
    entityId: data.id,
    newValues: { case_id: caseRow.id, interaction_type: data.interaction_type, channel: data.channel },
  })

  return data
}

export async function listInteractions(db, auth, query) {
  if (auth.role === 'borrower') {
    throw new AppError('Forbidden: use case timeline for borrower-visible history', 403)
  }

  const pagination = parsePagination(query)
  let builder = db
    .from('case_interactions')
    .select('*', { count: 'exact' })
    .eq('organization_id', auth.organizationId)
    .order('interaction_at', { ascending: false })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (query.caseId) builder = builder.eq('case_id', query.caseId)
  if (query.channel) builder = builder.eq('channel', query.channel)

  const { data, error, count } = await builder
  if (error) handleDbError(error, 'Failed to list interactions')
  return paginatedResponse(data || [], count ?? (data?.length || 0), pagination)
}

