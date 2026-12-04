import crypto from 'node:crypto'
import { AppError } from '../../middleware/errorHandler.js'
import { hashInvitationCode } from '../auth/auth.service.js'
import { assertEnum } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'

const LANGUAGES = ['Hindi', 'English', 'Marathi', 'Gujarati', 'Tamil', 'Telugu', 'Kannada', 'Bengali']
const BORROWER_STATUSES = ['active', 'resolved', 'disputed', 'inactive']

function maskPhone(phone) {
  if (!phone || phone.length < 4) return '****'
  return `${'*'.repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return null
  const [local, domain] = email.split('@')
  return `${local.slice(0, 2)}***@${domain}`
}

function formatBorrowerForRole(row, role) {
  if (role === 'agent') {
    return {
      ...row,
      phone: maskPhone(row.phone),
      email: maskEmail(row.email),
      address_line: undefined,
    }
  }
  return row
}

async function assertBorrowerAccess(db, auth, borrowerId) {
  if (auth.role === 'borrower' && auth.borrowerId !== borrowerId) {
    throw new AppError('Forbidden: you can only access your own borrower record', 403)
  }

  const { data: borrower, error } = await db
    .from('borrowers')
    .select('*')
    .eq('id', borrowerId)
    .eq('organization_id', auth.organizationId)
    .maybeSingle()

  if (error) handleDbError(error, 'Failed to fetch borrower')
  if (!borrower) throw new AppError('Borrower not found', 404)

  if (auth.role === 'agent') {
    const { data: assignedCase } = await db
      .from('recovery_cases')
      .select('id')
      .eq('borrower_id', borrowerId)
      .eq('assigned_agent_id', auth.agentId)
      .limit(1)
      .maybeSingle()

    if (!assignedCase) {
      throw new AppError('Forbidden: borrower is not assigned to you', 403)
    }
  }

  return borrower
}

export async function listBorrowers(db, auth, query) {
  const pagination = parsePagination(query)
  const search = (query.search || '').trim()

  if (auth.role === 'borrower') {
    if (!auth.borrowerId) return paginatedResponse([], 0, pagination)
    const { data, error } = await db
      .from('borrowers')
      .select('*', { count: 'exact' })
      .eq('id', auth.borrowerId)
      .eq('organization_id', auth.organizationId)

    if (error) handleDbError(error, 'Failed to load borrower profile')
    return paginatedResponse(data || [], data?.length || 0, pagination)
  }

  let builder = db
    .from('borrowers')
    .select('*', { count: 'exact' })
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (search) {
    builder = builder.or(
      `full_name.ilike.%${search}%,external_borrower_ref.ilike.%${search}%,city.ilike.%${search}%`,
    )
  }
  if (query.status) {
    builder = builder.eq('borrower_status', query.status)
  }

  const { data, error, count } = await builder
  if (error) handleDbError(error, 'Failed to list borrowers')

  const rows = (data || []).map((row) => formatBorrowerForRole(row, auth.role))
  return paginatedResponse(rows, count ?? rows.length, pagination)
}

export async function getBorrowerById(db, auth, borrowerId) {
  const borrower = await assertBorrowerAccess(db, auth, borrowerId)
  return formatBorrowerForRole(borrower, auth.role)
}

export async function createBorrower(db, auth, payload) {
  assertEnum(payload.preferred_language, LANGUAGES, 'preferred_language')
  assertEnum(payload.borrower_status, BORROWER_STATUSES, 'borrower_status')

  const { data, error } = await db
    .from('borrowers')
    .insert({
      organization_id: auth.organizationId,
      external_borrower_ref: payload.external_borrower_ref,
      full_name: payload.full_name,
      email: payload.email || null,
      phone: payload.phone,
      address_line: payload.address_line || null,
      city: payload.city,
      state: payload.state,
      postal_code: payload.postal_code || null,
      preferred_language: payload.preferred_language || 'Hindi',
      borrower_status: payload.borrower_status || 'active',
    })
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to create borrower')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'BORROWER_CREATED',
    entityType: 'borrower',
    entityId: data.id,
    newValues: { external_borrower_ref: data.external_borrower_ref, city: data.city },
  })

  return data
}

export async function updateBorrower(db, auth, borrowerId, payload) {
  const existing = await assertBorrowerAccess(db, auth, borrowerId)

  assertEnum(payload.preferred_language, LANGUAGES, 'preferred_language')
  assertEnum(payload.borrower_status, BORROWER_STATUSES, 'borrower_status')

  const allowedFields = [
    'full_name',
    'email',
    'phone',
    'address_line',
    'city',
    'state',
    'postal_code',
    'preferred_language',
    'borrower_status',
  ]

  const updates = {}
  for (const field of allowedFields) {
    if (payload[field] !== undefined) updates[field] = payload[field]
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No valid fields provided for borrower update', 400)
  }

  const { data, error } = await db
    .from('borrowers')
    .update(updates)
    .eq('id', borrowerId)
    .eq('organization_id', auth.organizationId)
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to update borrower')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'BORROWER_UPDATED',
    entityType: 'borrower',
    entityId: borrowerId,
    oldValues: { borrower_status: existing.borrower_status, preferred_language: existing.preferred_language },
    newValues: updates,
  })

  return data
}

export async function getBorrowerCases(db, auth, borrowerId) {
  await assertBorrowerAccess(db, auth, borrowerId)

  let query = db
    .from('recovery_cases')
    .select('*')
    .eq('borrower_id', borrowerId)
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })

  if (auth.role === 'agent') {
    query = query.eq('assigned_agent_id', auth.agentId)
  }

  const { data, error } = await query
  if (error) handleDbError(error, 'Failed to load borrower cases')
  return data || []
}

export async function getBorrowerPayments(db, auth, borrowerId) {
  await assertBorrowerAccess(db, auth, borrowerId)

  const { data, error } = await db
    .from('payments')
    .select('*')
    .eq('borrower_id', borrowerId)
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })

  if (error) handleDbError(error, 'Failed to load borrower payments')
  return data || []
}

export async function createBorrowerInvitation(db, auth, borrowerId, { expiresInHours = 72 } = {}) {
  const borrower = await assertBorrowerAccess(db, auth, borrowerId)
  if (borrower.user_id) {
    throw new AppError('Borrower is already linked to a user account', 409)
  }

  const hours = Math.min(168, Math.max(1, Number(expiresInHours) || 72))
  const invitationCode = crypto.randomBytes(12).toString('hex').toUpperCase()
  const codeHash = hashInvitationCode(invitationCode)
  const expiresAt = new Date(Date.now() + hours * 3600_000).toISOString()

  const { data, error } = await db
    .from('borrower_invitations')
    .insert({
      organization_id: auth.organizationId,
      borrower_id: borrowerId,
      code_hash: codeHash,
      expires_at: expiresAt,
      created_by: auth.userId,
    })
    .select('id, borrower_id, expires_at, created_at')
    .single()

  if (error) handleDbError(error, 'Failed to create borrower invitation')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'BORROWER_INVITATION_CREATED',
    entityType: 'borrower_invitation',
    entityId: data.id,
    newValues: { borrower_id: borrowerId, expires_at: expiresAt },
  })

  return {
    invitationId: data.id,
    borrowerId,
    invitationCode,
    expiresAt,
  }
}

