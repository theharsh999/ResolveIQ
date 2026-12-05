import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum, assertPositiveNumber } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { assertCaseAccess } from '../cases/cases.service.js'

const PROMISE_STATUSES = ['active', 'fulfilled', 'missed', 'cancelled']
const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/

export async function createPromiseForCase(db, auth, caseId, payload) {
  const caseRow = await assertCaseAccess(db, auth, caseId)
  if (['resolved', 'closed'].includes(caseRow.case_status)) {
    throw new AppError('Cannot record a promise-to-pay on a resolved or closed case', 400)
  }
  const amount = assertPositiveNumber(payload.promised_amount, 'promised_amount')
  if (Number(caseRow.outstanding_amount || 0) > 0 && amount > Number(caseRow.outstanding_amount)) {
    throw new AppError('Promised amount cannot exceed the current outstanding balance', 400)
  }
  if (!DATE_REGEX.test(String(payload.promised_date || '')) || Number.isNaN(new Date(payload.promised_date).getTime())) {
    throw new AppError('promised_date must be a valid YYYY-MM-DD date', 400)
  }
  const todayIso = new Date().toISOString().slice(0, 10)
  if (payload.promised_date < todayIso) {
    throw new AppError('promised_date cannot be in the past', 400)
  }

  const { data: existingActive, error: activeErr } = await db
    .from('promise_to_pay')
    .select('id')
    .eq('case_id', caseRow.id)
    .eq('organization_id', auth.organizationId)
    .eq('status', 'active')
    .limit(1)
    .maybeSingle()

  if (activeErr) handleDbError(activeErr, 'Failed to verify existing active promises')
  if (existingActive) {
    throw new AppError('An active promise-to-pay already exists for this case', 409)
  }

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

