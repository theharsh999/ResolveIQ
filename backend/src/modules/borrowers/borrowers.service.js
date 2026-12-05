import crypto from 'node:crypto'
import { AppError } from '../../middleware/errorHandler.js'
import { hashInvitationCode } from '../auth/auth.service.js'
import { assertEnum } from '../../middleware/validate.js'
import { handleDbError } from '../../services/dbService.js'
import { recordAuditLog } from '../../utils/audit.js'
import { buildLanguageCue } from '../../utils/language.js'
import { paginatedResponse, parsePagination } from '../../utils/pagination.js'

const LANGUAGES = ['Hindi', 'English', 'Marathi', 'Gujarati', 'Tamil', 'Telugu', 'Kannada', 'Bengali']
const BORROWER_STATUSES = ['active', 'resolved', 'disputed', 'inactive']
const PRIORITY_RANK = { low: 1, medium: 2, high: 3, critical: 4 }
const PROTECTED_BORROWER_FIELDS = ['id', 'organization_id', 'user_id', 'external_borrower_ref', 'created_at', 'updated_at']
const PROTECTED_BORROWER_SELF_FIELDS = [...PROTECTED_BORROWER_FIELDS, 'full_name', 'borrower_status']
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function sanitizeBorrowerCaseItem(c, role) {
  if (!c || role !== 'borrower') return c
  return {
    id: c.id,
    case_reference: c.case_reference,
    loan_account_number: c.loan_account_number,
    outstanding_amount: c.outstanding_amount,
    due_amount: c.due_amount,
    overdue_days: c.overdue_days,
    case_status: c.case_status,
    case_created_at: c.case_created_at,
    next_followup_at: c.next_followup_at,
    created_at: c.created_at,
    updated_at: c.updated_at,
  }
}

function maskPhone(phone) {
  if (!phone || phone.length < 4) return '****'
  return `${'*'.repeat(Math.max(0, phone.length - 4))}${phone.slice(-4)}`
}

function maskEmail(email) {
  if (!email || !email.includes('@')) return null
  const [local, domain] = email.split('@')
  return `${local.slice(0, 2)}***@${domain}`
}

function validateBorrowerFields(payload, { isCreate = false } = {}) {
  const trimmed = { ...payload }
  for (const key of ['external_borrower_ref', 'full_name', 'phone', 'email', 'address_line', 'city', 'state', 'postal_code']) {
    if (typeof trimmed[key] === 'string') {
      trimmed[key] = trimmed[key].trim()
    }
  }

  if (isCreate) {
    for (const reqField of ['external_borrower_ref', 'full_name', 'phone', 'city', 'state']) {
      if (!trimmed[reqField]) {
        throw new AppError(`${reqField} cannot be empty`, 400)
      }
    }
  } else {
    for (const nonBlankField of ['full_name', 'phone', 'city', 'state']) {
      if (trimmed[nonBlankField] !== undefined && !trimmed[nonBlankField]) {
        throw new AppError(`${nonBlankField} cannot be empty`, 400)
      }
    }
  }

  if (trimmed.phone !== undefined) {
    const digits = String(trimmed.phone).replace(/\D/g, '')
    if (digits.length < 7 || digits.length > 15) {
      throw new AppError('phone must contain between 7 and 15 digits', 400)
    }
  }

  if (trimmed.email !== undefined && trimmed.email !== null && trimmed.email !== '') {
    if (!EMAIL_REGEX.test(trimmed.email)) {
      throw new AppError('email must be a valid email address', 400)
    }
  }

  assertEnum(trimmed.preferred_language, LANGUAGES, 'preferred_language')
  assertEnum(trimmed.borrower_status, BORROWER_STATUSES, 'borrower_status')

  return trimmed
}

function summarizeBorrowerCases(cases = [], role = 'manager') {
  const activeCases = cases.filter((c) => !['resolved', 'closed'].includes(c.case_status))
  const totalOutstanding = activeCases.reduce((sum, c) => sum + Number(c.outstanding_amount || 0), 0)

  let highestPriority = null
  let maxRiskScore = null
  if (role !== 'borrower') {
    for (const c of activeCases) {
      if (c.priority && (!highestPriority || (PRIORITY_RANK[c.priority] || 0) > (PRIORITY_RANK[highestPriority] || 0))) {
        highestPriority = c.priority
      }
      if (typeof c.risk_score === 'number' && (maxRiskScore === null || c.risk_score > maxRiskScore)) {
        maxRiskScore = c.risk_score
      }
    }
  }

  return {
    totalCases: cases.length,
    activeCasesCount: activeCases.length,
    totalOutstanding,
    highestPriority: role === 'borrower' ? null : highestPriority,
    maxRiskScore: role === 'borrower' ? null : maxRiskScore,
    latestCaseReference: cases[0]?.case_reference || null,
    latestCaseStatus: cases[0]?.case_status || null,
  }
}

export function formatBorrowerForRole(row, role) {
  const { recovery_cases: rawCases, ...rest } = row
  const caseSummary = Array.isArray(rawCases) ? summarizeBorrowerCases(rawCases, role) : undefined

  const base = caseSummary ? { ...rest, caseSummary } : rest

  if (role === 'agent') {
    return {
      ...base,
      phone: maskPhone(base.phone),
      email: maskEmail(base.email),
      address_line: undefined,
    }
  }
  return base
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
  const search = (query.search || '').trim().replace(/[(),]/g, '')

  if (auth.role === 'borrower') {
    if (!auth.borrowerId) return paginatedResponse([], 0, pagination)
    const { data, error } = await db
      .from('borrowers')
      .select('*, recovery_cases!fk_cases_org_borrower(id, case_reference, outstanding_amount, overdue_days, case_status, priority, risk_score)', {
        count: 'exact',
      })
      .eq('id', auth.borrowerId)
      .eq('organization_id', auth.organizationId)

    if (error) handleDbError(error, 'Failed to load borrower profile')
    const rows = (data || []).map((row) => formatBorrowerForRole(row, auth.role))
    return paginatedResponse(rows, rows.length, pagination)
  }

  let builder = db
    .from('borrowers')
    .select(
      '*, recovery_cases!fk_cases_org_borrower(id, case_reference, outstanding_amount, overdue_days, case_status, priority, risk_score)',
      { count: 'exact' },
    )
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })
    .range(pagination.offset, pagination.offset + pagination.limit - 1)

  if (search) {
    builder = builder.or(
      `full_name.ilike.%${search}%,external_borrower_ref.ilike.%${search}%,city.ilike.%${search}%,email.ilike.%${search}%,phone.ilike.%${search}%`,
    )
  }
  if (query.status) {
    assertEnum(query.status, BORROWER_STATUSES, 'status')
    builder = builder.eq('borrower_status', query.status)
  }
  if (query.language) {
    assertEnum(query.language, LANGUAGES, 'language')
    builder = builder.eq('preferred_language', query.language)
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

export async function getBorrowerDetails(db, auth, borrowerId) {
  const borrower = await assertBorrowerAccess(db, auth, borrowerId)

  let casesQuery = db
    .from('recovery_cases')
    .select('*')
    .eq('borrower_id', borrowerId)
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })

  if (auth.role === 'agent') {
    casesQuery = casesQuery.eq('assigned_agent_id', auth.agentId)
  }

  const { data: casesData, error: casesErr } = await casesQuery
  if (casesErr) handleDbError(casesErr, 'Failed to load borrower cases')
  const cases = casesData || []
  const visibleCaseIds = cases.map((c) => c.id)

  const [paymentsRes, promisesRes, grievancesRes, interactionsRes] = await Promise.all([
    db
      .from('payments')
      .select('*')
      .eq('borrower_id', borrowerId)
      .eq('organization_id', auth.organizationId)
      .order('created_at', { ascending: false }),
    db
      .from('promise_to_pay')
      .select('*')
      .eq('borrower_id', borrowerId)
      .eq('organization_id', auth.organizationId)
      .order('promised_date', { ascending: false }),
    db
      .from('grievances')
      .select('*')
      .eq('borrower_id', borrowerId)
      .eq('organization_id', auth.organizationId)
      .order('created_at', { ascending: false }),
    visibleCaseIds.length > 0
      ? db
          .from('case_interactions')
          .select('*')
          .in('case_id', visibleCaseIds)
          .eq('organization_id', auth.organizationId)
          .order('interaction_at', { ascending: false })
          .limit(25)
      : Promise.resolve({ data: [], error: null }),
  ])

  if (paymentsRes.error) handleDbError(paymentsRes.error, 'Failed to load borrower payments')
  if (promisesRes.error) handleDbError(promisesRes.error, 'Failed to load borrower promises')
  if (grievancesRes.error) handleDbError(grievancesRes.error, 'Failed to load borrower grievances')
  if (interactionsRes.error) handleDbError(interactionsRes.error, 'Failed to load borrower interactions')

  const filterByCaseScope = (items) =>
    auth.role === 'agent' ? (items || []).filter((item) => visibleCaseIds.includes(item.case_id)) : items || []

  const payments = filterByCaseScope(paymentsRes.data)
  const promises = filterByCaseScope(promisesRes.data)
  const grievances = filterByCaseScope(grievancesRes.data)
  const interactions = auth.role === 'borrower' ? [] : interactionsRes.data || []
  const sanitizedCases = cases.map((c) => sanitizeBorrowerCaseItem(c, auth.role))

  const caseSummary = summarizeBorrowerCases(cases, auth.role)
  const totalConfirmedPaid = payments
    .filter((p) => p.payment_status === 'confirmed' && p.verified_by_gateway)
    .reduce((sum, p) => sum + Number(p.amount || 0), 0)

  return {
    borrower: formatBorrowerForRole(borrower, auth.role),
    summary: {
      ...caseSummary,
      totalConfirmedPaid,
      pendingPaymentsCount: payments.filter((p) =>
        ['initiated', 'pending_verification'].includes(p.payment_status),
      ).length,
      activePromisesCount: promises.filter((p) => p.status === 'active').length,
      openGrievancesCount: grievances.filter((g) =>
        ['open', 'investigating'].includes(g.status),
      ).length,
    },
    cases: sanitizedCases,
    payments,
    promises,
    interactions,
    grievances,
  }
}

export async function createBorrower(db, auth, payload) {
  for (const protectedField of ['id', 'organization_id', 'user_id', 'created_at', 'updated_at']) {
    if (payload[protectedField] !== undefined) {
      throw new AppError(`Protected field ${protectedField} cannot be supplied`, 400)
    }
  }

  const cleaned = validateBorrowerFields(payload, { isCreate: true })

  const { data, error } = await db
    .from('borrowers')
    .insert({
      organization_id: auth.organizationId,
      external_borrower_ref: cleaned.external_borrower_ref,
      full_name: cleaned.full_name,
      email: cleaned.email || null,
      phone: cleaned.phone,
      address_line: cleaned.address_line || null,
      city: cleaned.city,
      state: cleaned.state,
      postal_code: cleaned.postal_code || null,
      preferred_language: cleaned.preferred_language || 'Hindi',
      borrower_status: cleaned.borrower_status || 'active',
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
  for (const protectedField of PROTECTED_BORROWER_FIELDS) {
    if (payload[protectedField] !== undefined) {
      throw new AppError(`Protected field ${protectedField} cannot be modified`, 400)
    }
  }

  const existing = await assertBorrowerAccess(db, auth, borrowerId)
  const cleaned = validateBorrowerFields(payload, { isCreate: false })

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
    if (cleaned[field] !== undefined) {
      updates[field] = cleaned[field] === '' && ['email', 'address_line', 'postal_code'].includes(field)
        ? null
        : cleaned[field]
    }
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
  return (data || []).map((c) => sanitizeBorrowerCaseItem(c, auth.role))
}

export async function getBorrowerPayments(db, auth, borrowerId) {
  await assertBorrowerAccess(db, auth, borrowerId)

  let assignedCaseIds = null
  if (auth.role === 'agent') {
    const { data: assignedCases, error: casesErr } = await db
      .from('recovery_cases')
      .select('id')
      .eq('borrower_id', borrowerId)
      .eq('organization_id', auth.organizationId)
      .eq('assigned_agent_id', auth.agentId)

    if (casesErr) handleDbError(casesErr, 'Failed to verify agent case scope')
    assignedCaseIds = (assignedCases || []).map((c) => c.id)
    if (assignedCaseIds.length === 0) return []
  }

  let query = db
    .from('payments')
    .select('*')
    .eq('borrower_id', borrowerId)
    .eq('organization_id', auth.organizationId)
    .order('created_at', { ascending: false })

  if (assignedCaseIds) {
    query = query.in('case_id', assignedCaseIds)
  }

  const { data, error } = await query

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

function buildBorrowerAssistance({ borrower, cases, payments, promises, grievances }) {
  const activeCases = cases.filter((c) => !['resolved', 'closed'].includes(c.case_status))
  const openGrievances = grievances.filter((g) => ['open', 'investigating'].includes(g.status))
  const pendingPayments = payments.filter((p) =>
    ['initiated', 'pending_verification'].includes(p.payment_status),
  )
  const activePromises = promises.filter((p) => p.status === 'active')

  const steps = []
  if (openGrievances.length > 0) {
    steps.push({
      id: 'grievance-open',
      title: 'Grievance Under Review',
      message: `You have ${openGrievances.length} active grievance/dispute ticket(s). Our team is reviewing your request before closing the balance discussion.`,
      actionType: 'grievances',
      actionLabel: 'Track Grievances',
    })
  }
  if (pendingPayments.length > 0) {
    const pendingSum = pendingPayments.reduce((s, p) => s + Number(p.amount || 0), 0)
    steps.push({
      id: 'payment-pending',
      title: 'Payment Verification Pending',
      message: `${pendingPayments.length} payment request(s) totaling ₹${pendingSum.toLocaleString('en-IN')} are initiated or awaiting verification. No live gateway confirmation has settled yet.`,
      actionType: 'payments',
      actionLabel: 'View Payments',
    })
  }
  if (activePromises.length > 0) {
    const earliest = [...activePromises].sort((a, b) =>
      String(a.promised_date).localeCompare(String(b.promised_date)),
    )[0]
    steps.push({
      id: 'promise-active',
      title: 'Active Promise-to-Pay Scheduled',
      message: `You have an active commitment of ₹${Number(earliest.promised_amount).toLocaleString('en-IN')} scheduled for ${earliest.promised_date}.`,
      actionType: 'promises',
      actionLabel: 'View Promise Status',
    })
  } else if (activeCases.length > 0) {
    const totalDue = activeCases.reduce((s, c) => s + Number(c.due_amount || 0), 0)
    steps.push({
      id: 'repayment-options',
      title: 'Flexible Self-Service Repayment Options',
      message: `You can record a payment request or schedule a convenient promise-to-pay date toward your ₹${totalDue.toLocaleString('en-IN')} due amount, or report any statement discrepancy.`,
      actionType: 'promises',
      actionLabel: 'Create Promise to Pay',
    })
  }

  return {
    guidanceType: 'rule_based_self_service',
    aiGenerationConfigured: false,
    supportNotice:
      'Need to dispute an amount or report an issue? Submit a formal grievance anytime—your case record stays visible while under review.',
    steps,
    languageGuidance: buildLanguageCue(borrower?.preferred_language),
  }
}

export async function getBorrowerDashboard(db, auth) {
  if (!auth.borrowerId) {
    throw new AppError('Borrower record not linked to your account', 403)
  }

  const details = await getBorrowerDetails(db, auth, auth.borrowerId)
  const { borrower, cases, payments, promises, grievances } = details
  const activeCases = cases.filter((c) => !['resolved', 'closed'].includes(c.case_status))

  const totalOutstanding = activeCases.reduce((s, c) => s + Number(c.outstanding_amount || 0), 0)
  const totalDue = activeCases.reduce((s, c) => s + Number(c.due_amount || 0), 0)
  const totalConfirmedPaid = payments
    .filter((p) => p.payment_status === 'confirmed' && p.verified_by_gateway === true)
    .reduce((s, p) => s + Number(p.amount || 0), 0)
  const pendingPayments = payments.filter((p) =>
    ['initiated', 'pending_verification'].includes(p.payment_status),
  )
  const pendingPaymentsAmount = pendingPayments.reduce((s, p) => s + Number(p.amount || 0), 0)
  const activePromises = promises.filter((p) => p.status === 'active')
  const activePromisesAmount = activePromises.reduce((s, p) => s + Number(p.promised_amount || 0), 0)
  const openGrievances = grievances.filter((g) => ['open', 'investigating'].includes(g.status))

  const upcomingDates = [
    ...activePromises.map((p) => p.promised_date),
    ...activeCases.map((c) => c.next_followup_at).filter(Boolean),
  ].sort((a, b) => new Date(a).getTime() - new Date(b).getTime())

  const reminders = []
  for (const c of activeCases) {
    if (c.overdue_days > 0) {
      reminders.push({
        id: `rem-overdue-${c.id}`,
        caseId: c.id,
        caseReference: c.case_reference,
        type: 'overdue',
        title: `${c.case_reference} · Payment Overdue (${c.overdue_days} days)`,
        detail: `Current due: ₹${Number(c.due_amount || 0).toLocaleString('en-IN')} of ₹${Number(c.outstanding_amount || 0).toLocaleString('en-IN')} outstanding.`,
        date: c.next_followup_at || c.updated_at,
      })
    } else if (c.next_followup_at) {
      reminders.push({
        id: `rem-upcoming-${c.id}`,
        caseId: c.id,
        caseReference: c.case_reference,
        type: 'upcoming',
        title: `${c.case_reference} · Upcoming Due Date`,
        detail: `Scheduled follow-up/due reminder for ₹${Number(c.due_amount || 0).toLocaleString('en-IN')}.`,
        date: c.next_followup_at,
      })
    }
  }
  for (const p of activePromises) {
    reminders.push({
      id: `rem-ptp-${p.id}`,
      caseId: p.case_id,
      type: 'promise',
      title: `Active Promise-to-Pay · ₹${Number(p.promised_amount).toLocaleString('en-IN')}`,
      detail: `Committed repayment date: ${p.promised_date}`,
      date: p.promised_date,
    })
  }

  return {
    borrower,
    kpis: {
      activeCasesCount: activeCases.length,
      totalCasesCount: cases.length,
      totalOutstanding,
      totalDue,
      totalConfirmedPaid,
      pendingPaymentsCount: pendingPayments.length,
      pendingPaymentsAmount,
      activePromisesCount: activePromises.length,
      activePromisesAmount,
      openGrievancesCount: openGrievances.length,
      nextDueDate: upcomingDates[0] || null,
    },
    cases,
    recentPayments: payments.slice(0, 6),
    activePromises,
    openGrievances,
    reminders,
    assistance: buildBorrowerAssistance({ borrower, cases, payments, promises, grievances }),
  }
}

export async function getBorrowerNotifications(db, auth) {
  if (!auth.borrowerId) {
    throw new AppError('Borrower record not linked to your account', 403)
  }

  const [dbNotificationsRes, details] = await Promise.all([
    db
      .from('notifications')
      .select('*')
      .eq('organization_id', auth.organizationId)
      .or(`recipient_borrower_id.eq.${auth.borrowerId},recipient_profile_id.eq.${auth.userId}`)
      .order('created_at', { ascending: false })
      .limit(30),
    getBorrowerDetails(db, auth, auth.borrowerId),
  ])

  if (dbNotificationsRes.error) handleDbError(dbNotificationsRes.error, 'Failed to load borrower notifications')

  const updates = []
  const seenKeys = new Set()
  const addUpdate = (key, item) => {
    if (seenKeys.has(key)) return
    seenKeys.add(key)
    updates.push(item)
  }

  for (const c of details.cases.filter((x) => !['resolved', 'closed'].includes(x.case_status))) {
    addUpdate(`case-${c.id}`, {
      id: `notif-case-${c.id}`,
      type: c.overdue_days > 0 ? 'overdue_repayment' : 'upcoming_repayment',
      caseId: c.id,
      title: c.overdue_days > 0 ? `Overdue repayment · ${c.case_reference}` : `Repayment status · ${c.case_reference}`,
      detail: `Outstanding ₹${Number(c.outstanding_amount || 0).toLocaleString('en-IN')} (Due ₹${Number(c.due_amount || 0).toLocaleString('en-IN')}).`,
      timestamp: c.next_followup_at || c.updated_at,
    })
  }
  for (const pay of details.payments.slice(0, 5)) {
    addUpdate(`pay-${pay.id}`, {
      id: `notif-pay-${pay.id}`,
      type: 'payment_status',
      caseId: pay.case_id,
      title: `Payment ${pay.payment_status.replace(/_/g, ' ')} · ₹${Number(pay.amount || 0).toLocaleString('en-IN')}`,
      detail: pay.verified_by_gateway
        ? `Ref ${pay.transaction_reference} confirmed.`
        : `Ref ${pay.transaction_reference} awaiting verification.`,
      timestamp: pay.paid_at || pay.created_at,
    })
  }
  for (const p of details.promises.slice(0, 5)) {
    addUpdate(`ptp-${p.id}`, {
      id: `notif-ptp-${p.id}`,
      type: 'promise_update',
      caseId: p.case_id,
      title: `Promise-to-pay ${p.status} · ₹${Number(p.promised_amount || 0).toLocaleString('en-IN')}`,
      detail: `Scheduled date: ${p.promised_date}`,
      timestamp: p.fulfilled_at || p.created_at,
    })
  }
  for (const g of details.grievances.slice(0, 5)) {
    addUpdate(`grievance-${g.id}`, {
      id: `notif-grievance-${g.id}`,
      type: 'grievance_update',
      caseId: g.case_id,
      title: `Grievance ${g.status} · ${g.category.replace(/_/g, ' ')}`,
      detail: g.resolution_notes || g.description,
      timestamp: g.resolved_at || g.created_at,
    })
  }

  return {
    dbNotifications: dbNotificationsRes.data || [],
    updates: updates.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()),
    supportsReadTracking: false,
  }
}

export async function updateMyBorrowerProfile(db, auth, payload) {
  if (!auth.borrowerId) {
    throw new AppError('Borrower record not linked to your account', 403)
  }

  for (const protectedField of PROTECTED_BORROWER_SELF_FIELDS) {
    if (payload[protectedField] !== undefined) {
      throw new AppError(`Protected field ${protectedField} cannot be modified`, 400)
    }
  }

  const existing = await assertBorrowerAccess(db, auth, auth.borrowerId)
  const cleaned = validateBorrowerFields(payload, { isCreate: false })

  const allowedSelfFields = [
    'phone',
    'email',
    'address_line',
    'city',
    'state',
    'postal_code',
    'preferred_language',
  ]

  const updates = {}
  for (const field of allowedSelfFields) {
    if (cleaned[field] !== undefined) {
      updates[field] =
        cleaned[field] === '' && ['email', 'address_line', 'postal_code'].includes(field)
          ? null
          : cleaned[field]
    }
  }

  if (Object.keys(updates).length === 0) {
    throw new AppError('No permitted profile fields provided for update', 400)
  }

  const { data, error } = await db
    .from('borrowers')
    .update(updates)
    .eq('id', auth.borrowerId)
    .eq('organization_id', auth.organizationId)
    .select('*')
    .single()

  if (error) handleDbError(error, 'Failed to update your borrower profile')

  await recordAuditLog({
    dbClient: db,
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'BORROWER_SELF_PROFILE_UPDATED',
    entityType: 'borrower',
    entityId: auth.borrowerId,
    oldValues: {
      preferred_language: existing.preferred_language,
      city: existing.city,
    },
    newValues: updates,
  })

  return data
}
