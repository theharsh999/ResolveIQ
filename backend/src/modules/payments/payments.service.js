import crypto from 'node:crypto'
import { AppError } from '../../middleware/errorHandler.js'
import { assertEnum, assertPositiveNumber } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'
import { assertCaseAccess } from '../cases/cases.service.js'

const PAYMENT_METHODS = ['upi', 'card', 'netbanking', 'cash', 'bank_transfer', 'other']

export async function listPayments(db, auth, query) {
  const pagination = parsePagination(query)

  if (query.caseId) {
    await assertCaseAccess(db, auth, query.caseId)
  }

  let assignedCaseIds = null
  if (auth.role === 'agent' && !query.caseId) {
    const { data: assignedCases, error: caseErr } = await db
      .from('recovery_cases')
      .select('id')
      .eq('organization_id', auth.organizationId)
      .eq('assigned_agent_id', auth.agentId)
    if (caseErr) handleDbError(caseErr, 'Failed to verify agent case scope')
    assignedCaseIds = (assignedCases || []).map((c) => c.id)
    if (assignedCaseIds.length === 0) return paginatedResponse([], 0, pagination)
  }

  let builder = db
    .from('payments')
    .select('*', { count: 'exact' })
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (auth.role === 'borrower') {
    if (!auth.borrowerId) return paginatedResponse([], 0, pagination)
    builder = builder.eq('borrower_id', auth.borrowerId)
  } else if (assignedCaseIds) {
    builder = builder.in('case_id', assignedCaseIds)
  }
  if (query.status) builder = builder.eq('payment_status', query.status)
  if (query.caseId) builder = builder.eq('case_id', query.caseId)

  const { data, error, count } = await builder
  if (error) handleDbError(error, 'Failed to load payments')
  return paginatedResponse(data || [], count ?? (data?.length || 0), pagination)
}

export async function getPaymentById(db, auth, paymentId) {
  const { data, error } = await db
    .from('payments')
    .select('*')
    .eq('id', paymentId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (error) handleDbError(error, 'Failed to fetch payment')
  if (!data) throw new AppError('Payment record not found', 404)

  if (auth.role === 'borrower' && data.borrower_id !== auth.borrowerId) {
    throw new AppError('Forbidden: you can only view your own payments', 403)
  }

  return data
}

/**
 * Initiates a payment request without marking it confirmed.
 * Gateway webhook/provider verification is required in a later phase to confirm funds.
 */
export async function initiatePayment(db, auth, payload) {
  const caseRow = await assertCaseAccess(db, auth, payload.case_id)
  const amount = assertPositiveNumber(payload.amount, 'amount')
  assertEnum(payload.payment_method, PAYMENT_METHODS, 'payment_method')

  if (['resolved', 'closed'].includes(caseRow.case_status)) {
    throw new AppError('Cannot initiate payment for a resolved or closed case', 400)
  }
  if (Number(caseRow.outstanding_amount || 0) > 0 && amount > Number(caseRow.outstanding_amount)) {
    throw new AppError('Payment amount cannot exceed the current outstanding balance', 400)
  }

  const transactionReference = `PAY-INIT-${crypto.randomUUID().slice(0, 12).toUpperCase()}`

  const { data, error } = await db
    .from('payments')
    .insert({
      organization_id: auth.organizationId,
      case_id: caseRow.id,
      borrower_id: caseRow.borrower_id,
      amount,
      currency: 'INR',
      payment_method: payload.payment_method,
      transaction_reference: transactionReference,
      gateway_reference: null,
      payment_status: 'initiated',
      verified_by_gateway: false,
      paid_at: null,
    })
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to initiate payment')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'PAYMENT_INITIATED',
    entityType: 'payment',
    entityId: data.id,
    newValues: {
      case_id: caseRow.id,
      amount,
      payment_method: payload.payment_method,
      payment_status: 'initiated',
      verified_by_gateway: false,
    },
  })

  return {
    payment: data,
    verificationRequired: true,
    message: 'Payment initiated. Awaiting trusted payment gateway confirmation.',
  }
}

