import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum, assertPositiveNumber } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { assertCaseAccess } from '../cases/cases.service.js'

const PROMISE_STATUSES = ['active', 'fulfilled', 'missed', 'cancelled']

export async function createPromiseForCase(db, auth, caseId, payload) {
  const caseRow = await assertCaseAccess(db, auth, caseId)
  const amount = assertPositiveNumber(payload.promised_amount, 'promised_amount')

  const { data, error } = await db
    .from('promise_to_pay')
    .insert({
      organization_id: auth.organizationId,
      case_id: caseRow.id,
      borrower_id: caseRow.borrower_id,
      created_by: auth.userId,
      promised_amount: amount,
      promised_date: payload.promised_date,
      status: 'active',
    })
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to record promise to pay')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'PROMISE_CREATED',
    entityType: 'promise_to_pay',
    entityId: data.id,
    newValues: { case_id: caseRow.id, promised_amount: amount, promised_date: payload.promised_date },
  })

  return data
}

export async function listPromisesForCase(db, auth, caseId) {
  await assertCaseAccess(db, auth, caseId)

  const { data, error } = await db
    .from('promise_to_pay')
    .select('*')
    .eq('case_id', caseId)
    .eq('organization_id', auth.organizationId)
    .order('promised_date', { ascending: false })

  if (error) handleDbError(error, 'Failed to load promise-to-pay records')
  return data || []
}

export async function updatePromiseStatus(db, auth, promiseId, payload) {
  if (auth.role === 'borrower') {
    throw new AppError('Forbidden: borrowers cannot update promise fulfilment status', 403)
  }

  assertEnum(payload.status, PROMISE_STATUSES, 'status')

  const { data: existing, error: fetchErr } = await db
    .from('promise_to_pay')
    .select('*')
    .eq('id', promiseId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (fetchErr) handleDbError(fetchErr, 'Failed to fetch promise record')
  if (!existing) throw new AppError('Promise-to-pay record not found', 404)

  await assertCaseAccess(db, auth, existing.case_id)

  const updates = {
    status: payload.status,
    fulfilled_at: payload.status === 'fulfilled' ? new Date().toISOString() : existing.fulfilled_at,
    missed_reason: payload.status === 'missed' ? payload.missed_reason || null : existing.missed_reason,
  }

  const { data, error } = await db
    .from('promise_to_pay')
    .update(updates)
    .eq('id', promiseId)
    .eq('organization_id', auth.organizationId)
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to update promise-to-pay status')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'PROMISE_STATUS_UPDATED',
    entityType: 'promise_to_pay',
    entityId: promiseId,
    oldValues: { status: existing.status },
    newValues: { status: data.status },
  })

  return data
}

