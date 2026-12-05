import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import app from '../src/app.js'
import { requireRole } from '../src/middleware/auth.js'
import { hashInvitationCode, registerBorrower } from '../src/modules/auth/auth.service.js'
import {
  createBorrower,
  createBorrowerInvitation,
  getBorrowerById,
  getBorrowerCases,
  getBorrowerDashboard,
  getBorrowerDetails,
  getBorrowerNotifications,
  getBorrowerPayments,
  updateBorrower,
  updateMyBorrowerProfile,
} from '../src/modules/borrowers/borrowers.service.js'
import { createGrievance } from '../src/modules/grievances/grievances.service.js'
import {
  assertCaseAccess,
  getCaseDetails,
  getCaseInteractions,
  getCaseVoiceNotes,
  updateCase,
} from '../src/modules/cases/cases.service.js'
import {
  adjustAgentWorkload,
  assignCaseToAgent,
  getAgentDashboard,
  getAgentNotifications,
  getAgentVoiceNotes,
  updateAgentAvailability,
  updateAssignmentStatus,
} from '../src/modules/agents/agents.service.js'
import { getAgentAssistantQueue, getCaseAssistant } from '../src/modules/agents/assistant.service.js'
import { createInteraction } from '../src/modules/interactions/interactions.service.js'
import { createPromiseForCase, updatePromiseStatus } from '../src/modules/promises/promises.service.js'
import { listComplianceAlerts } from '../src/modules/compliance/compliance.service.js'
import { getOverview } from '../src/modules/dashboard/dashboard.service.js'
import { initiatePayment } from '../src/modules/payments/payments.service.js'
import { triggerVoiceAnalysis } from '../src/modules/voice/voice.service.js'
import { recordAuditLog } from '../src/utils/audit.js'

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      resolve({ server, baseUrl: `http://localhost:${server.address().port}` })
    })
  })
}

function createMockDb(records = {}, options = {}) {
  const store = Object.fromEntries(
    Object.entries(records).map(([k, v]) => [k, v.map((row) => ({ ...row }))]),
  )

  let userCounter = 0
  let insertCounter = 0
  const deletedAuthUsers = []
  return {
    store,
    deletedAuthUsers,
    auth: {
      admin: {
        async createUser({ email }) {
          userCounter += 1
          return { data: { user: { id: `auth-user-${userCounter}`, email } }, error: null }
        },
        async deleteUser(userId) {
          if (options.failAuthDelete) {
            return { data: null, error: { message: 'simulated auth delete failure' } }
          }
          deletedAuthUsers.push(userId)
          return { data: {}, error: null }
        },
      },
    },
    from(table) {
      let mode = 'select'
      let insertPayload = null
      let updatePayload = null
      const filters = []

      const applyFilters = () =>
        (store[table] || []).filter((r) => filters.every((fn) => fn(r)))

      const chain = {
        select() {
          return chain
        },
        insert(payload) {
          mode = 'insert'
          insertPayload = payload
          const promise = (async () => {
            if (options.failInsertTables?.includes(table)) {
              return { data: null, error: { message: 'simulated insert failure' } }
            }
            const created = { id: `generated-${table}-${++insertCounter}`, ...insertPayload }
            store[table] = [...(store[table] || []), created]
            return { data: created, error: null }
          })()
          chain.then = promise.then.bind(promise)
          chain.single = async () => promise
          return chain
        },
        update(payload) {
          mode = 'update'
          updatePayload = payload
          return chain
        },
        delete() {
          mode = 'delete'
          return chain
        },
        eq(col, val) {
          filters.push((r) => r[col] === val)
          return chain
        },
        neq(col, val) {
          filters.push((r) => r[col] !== val)
          return chain
        },
        is(col, val) {
          filters.push((r) => (r[col] ?? null) === val)
          return chain
        },
        in(col, vals) {
          filters.push((r) => Array.isArray(vals) && vals.includes(r[col]))
          return chain
        },
        not(col, op, val) {
          if (op === 'is' && val === null) {
            filters.push((r) => (r[col] ?? null) !== null)
          } else if (op === 'in' && typeof val === 'string') {
            const list = val
              .replace(/^\(|\)$/g, '')
              .split(',')
              .map((s) => s.trim().replace(/^"|"$/g, ''))
            filters.push((r) => !list.includes(String(r[col] ?? '')))
          }
          return chain
        },
        gte(col, val) {
          filters.push((r) => String(r[col] ?? '') >= String(val))
          return chain
        },
        gt(col, val) {
          filters.push((r) => String(r[col] ?? '') > String(val))
          return chain
        },
        lte(col, val) {
          filters.push((r) => String(r[col] ?? '') <= String(val))
          return chain
        },
        or() {
          return chain
        },
        order() {
          return chain
        },
        limit() {
          return chain
        },
        range() {
          return chain
        },
        then(resolve, reject) {
          if (mode === 'delete') {
            if (options.failDeleteTables?.includes(table)) {
              return Promise.resolve({ data: null, error: { message: 'simulated delete failure' } }).then(resolve, reject)
            }
            const toDelete = new Set(applyFilters())
            store[table] = (store[table] || []).filter((r) => !toDelete.has(r))
            return Promise.resolve({ data: [...toDelete], error: null }).then(resolve, reject)
          }
          if (mode === 'update') {
            if (options.failUpdate?.(table, updatePayload)) {
              return Promise.resolve({ data: null, error: { message: 'simulated update failure' } }).then(resolve, reject)
            }
            const matched = applyFilters()
            for (const row of matched) Object.assign(row, updatePayload)
            return Promise.resolve({ data: matched, error: null }).then(resolve, reject)
          }
          return Promise.resolve({ data: applyFilters(), error: null }).then(resolve, reject)
        },
        async maybeSingle() {
          if (mode === 'update') {
            if (options.failUpdate?.(table, updatePayload)) {
              return { data: null, error: { message: 'simulated update failure' } }
            }
            const matched = applyFilters()
            if (!matched[0]) return { data: null, error: null }
            Object.assign(matched[0], updatePayload)
            return { data: { ...matched[0] }, error: null }
          }
          const matched = applyFilters()
          return { data: matched[0] || null, error: null }
        },
        async single() {
          if (mode === 'insert') {
            if (options.failInsertTables?.includes(table)) {
              return { data: null, error: { message: 'simulated insert failure' } }
            }
            const created = { id: `generated-${table}-${++insertCounter}`, ...insertPayload }
            store[table] = [...(store[table] || []), created]
            return { data: created, error: null }
          }
          if (mode === 'update') {
            const matched = applyFilters()
            if (!matched[0]) return { data: null, error: null }
            Object.assign(matched[0], updatePayload)
            return { data: { ...matched[0] }, error: null }
          }
          const matched = applyFilters()
          return { data: matched[0] || null, error: null }
        },
      }
      return chain
    },
  }
}

test('GET /api/health returns 200', async () => {
  const { server, baseUrl } = await startServer()
  try {
    const res = await fetch(`${baseUrl}/api/health`)
    assert.equal(res.status, 200)
    const body = await res.json()
    assert.equal(body.success, true)
    assert.equal(body.status, 'ok')
  } finally {
    server.close()
  }
})

test('Unknown API route returns 404 JSON error', async () => {
  const { server, baseUrl } = await startServer()
  try {
    const res = await fetch(`${baseUrl}/api/does-not-exist`)
    assert.equal(res.status, 404)
  } finally {
    server.close()
  }
})

test('Protected endpoints reject missing Bearer token with 401', async () => {
  const { server, baseUrl } = await startServer()
  const endpoints = [
    ['GET', '/api/auth/me'],
    ['GET', '/api/dashboard/overview'],
    ['GET', '/api/cases'],
    ['GET', '/api/borrowers'],
    ['GET', '/api/agents'],
    ['GET', '/api/payments'],
    ['GET', '/api/grievances'],
    ['GET', '/api/compliance/alerts'],
    ['GET', '/api/audit-logs'],
  ]
  try {
    for (const [method, path] of endpoints) {
      const res = await fetch(`${baseUrl}${path}`, { method })
      assert.equal(res.status, 401, `${method} ${path} should return 401 without token`)
    }
  } finally {
    server.close()
  }
})

test('POST /api/auth/register requires invitationCode', async () => {
  const { server, baseUrl } = await startServer()
  try {
    const res = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: 'borrower@example.com',
        password: 'Password123!',
        fullName: 'Rohan Sharma',
      }),
    })
    assert.equal(res.status, 400)
    const body = await res.json()
    assert.deepEqual(body.error.details.missing, ['invitationCode'])
  } finally {
    server.close()
  }
})

test('Borrower registration links verified borrower via invitation code and ignores client borrowerId', async () => {
  const rawCode = 'INVITE-CODE-2026'
  const db = createMockDb({
    borrower_invitations: [
      {
        id: 'inv-1',
        organization_id: 'org-1',
        borrower_id: 'b-real',
        code_hash: hashInvitationCode(rawCode),
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        used_at: null,
      },
    ],
    borrowers: [
      { id: 'b-real', organization_id: 'org-1', user_id: null, full_name: 'Rohan Sharma' },
      { id: 'b-other', organization_id: 'org-1', user_id: null, full_name: 'Other Borrower' },
    ],
    profiles: [],
    audit_logs: [],
  })

  const result = await registerBorrower(
    {
      email: 'rohan@example.com',
      password: 'Password123!',
      fullName: 'Rohan Sharma',
      borrowerId: 'b-other', // Should be ignored
      invitationCode: rawCode,
    },
    db,
  )

  assert.equal(result.borrowerId, 'b-real')
  assert.equal(db.store.borrowers[0].user_id, 'auth-user-1')
  assert.equal(db.store.borrowers[1].user_id, null)
  assert.ok(db.store.borrower_invitations[0].used_at)
})

test('Simultaneous borrower registrations cannot consume the same single-use invitation', async () => {
  const rawCode = 'RACE-INVITE-2026'
  const db = createMockDb({
    borrower_invitations: [
      {
        id: 'inv-race',
        organization_id: 'org-1',
        borrower_id: 'b-race',
        code_hash: hashInvitationCode(rawCode),
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        revoked_at: null,
        used_at: null,
      },
    ],
    borrowers: [
      { id: 'b-race', organization_id: 'org-1', user_id: null, full_name: 'Race Borrower' },
    ],
    profiles: [],
    audit_logs: [],
  })

  const results = await Promise.allSettled([
    registerBorrower({ email: 'r1@example.com', password: 'Password123!', fullName: 'R1', invitationCode: rawCode }, db),
    registerBorrower({ email: 'r2@example.com', password: 'Password123!', fullName: 'R2', invitationCode: rawCode }, db),
  ])

  const fulfilled = results.filter((r) => r.status === 'fulfilled')
  const rejected = results.filter((r) => r.status === 'rejected')
  assert.equal(fulfilled.length, 1)
  assert.equal(rejected.length, 1)
  assert.equal(rejected[0].reason.statusCode, 409)
})

test('Revoked and expired borrower invitations are rejected before creating Auth users', async () => {
  const revokedCode = 'REVOKED-2026'
  const expiredCode = 'EXPIRED-2026'
  const db = createMockDb({
    borrower_invitations: [
      {
        id: 'inv-revoked',
        organization_id: 'org-1',
        borrower_id: 'b-1',
        code_hash: hashInvitationCode(revokedCode),
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        revoked_at: new Date().toISOString(),
        used_at: null,
      },
      {
        id: 'inv-expired',
        organization_id: 'org-1',
        borrower_id: 'b-2',
        code_hash: hashInvitationCode(expiredCode),
        expires_at: new Date(Date.now() - 60_000).toISOString(),
        revoked_at: null,
        used_at: null,
      },
    ],
  })

  await assert.rejects(
    () => registerBorrower({ email: 'a@example.com', password: 'Password123!', fullName: 'A', invitationCode: revokedCode }, db),
    { statusCode: 403 },
  )
  await assert.rejects(
    () => registerBorrower({ email: 'b@example.com', password: 'Password123!', fullName: 'B', invitationCode: expiredCode }, db),
    { statusCode: 400 },
  )
})

test('requireRole enforces RBAC for manager, agent, borrower, and admin', () => {
  const runRoleCheck = (allowed, role) =>
    new Promise((resolve) => {
      const middleware = requireRole(...allowed)
      middleware({ auth: { role } }, {}, (err) => resolve(err || null))
    })

  return Promise.all([
    runRoleCheck(['admin', 'manager'], 'manager').then((err) => assert.equal(err, null)),
    runRoleCheck(['admin', 'manager'], 'agent').then((err) => assert.equal(err.statusCode, 403)),
    runRoleCheck(['admin', 'manager'], 'borrower').then((err) => assert.equal(err.statusCode, 403)),
    runRoleCheck(['admin'], 'manager').then((err) => assert.equal(err.statusCode, 403)),
  ])
})

test('Agent can access assigned case, sees masked borrower contact, and is denied cross-org/unassigned cases', async () => {
  const db = createMockDb({
    recovery_cases: [
      { id: 'case-1', organization_id: 'org-1', assigned_agent_id: 'agent-1', borrower_id: 'b-1', case_status: 'assigned' },
      { id: 'case-2', organization_id: 'org-1', assigned_agent_id: 'agent-2', borrower_id: 'b-2', case_status: 'assigned' },
      { id: 'case-3', organization_id: 'org-2', assigned_agent_id: 'agent-1', borrower_id: 'b-3', case_status: 'assigned' },
    ],
    borrowers: [
      { id: 'b-1', organization_id: 'org-1', full_name: 'Rohan', phone: '+919876543210', email: 'rohan@example.com' },
    ],
  })

  const agentAuth = { role: 'agent', organizationId: 'org-1', agentId: 'agent-1', userId: 'u-1' }

  const ownCase = await assertCaseAccess(db, agentAuth, 'case-1')
  assert.equal(ownCase.id, 'case-1')

  const maskedBorrower = await getBorrowerById(db, agentAuth, 'b-1')
  assert.equal(maskedBorrower.phone.endsWith('3210'), true)
  assert.equal(maskedBorrower.phone.includes('987654'), false)

  await assert.rejects(() => assertCaseAccess(db, agentAuth, 'case-2'), { statusCode: 403 })
  await assert.rejects(() => assertCaseAccess(db, agentAuth, 'case-3'), { statusCode: 404 })
})

test('Payment initiation always sets initiated status and verified_by_gateway=false', async () => {
  const db = createMockDb({
    recovery_cases: [
      { id: 'case-1', organization_id: 'org-1', borrower_id: 'b-1', case_status: 'follow_up' },
    ],
    audit_logs: [],
  })
  const borrowerAuth = { role: 'borrower', organizationId: 'org-1', borrowerId: 'b-1', userId: 'u-b1' }

  const result = await initiatePayment(db, borrowerAuth, {
    case_id: 'case-1',
    amount: 5000,
    payment_method: 'upi',
  })

  assert.equal(result.verificationRequired, true)
  assert.equal(result.payment.payment_status, 'initiated')
  assert.equal(result.payment.verified_by_gateway, false)
  assert.equal(result.payment.gateway_reference, null)
})

test('Audit-log failure handling throws AppError on critical mutations and requires actor attribution', async () => {
  const failingDb = createMockDb({}, { failInsertTables: ['audit_logs'] })

  await assert.rejects(
    () =>
      recordAuditLog({
        dbClient: failingDb,
        organizationId: 'org-1',
        actorId: 'u-1',
        actorRole: 'manager',
        action: 'CASE_UPDATED',
        entityType: 'recovery_case',
      }),
    { statusCode: 500 },
  )

  await assert.rejects(
    () =>
      recordAuditLog({
        dbClient: null,
        organizationId: 'org-1',
        actorId: null,
        actorRole: 'manager',
        action: 'ADMIN_ACTION',
        entityType: 'profile',
      }),
    { statusCode: 500 },
  )
})

test('Dashboard overview separates currentOutstanding from period-filtered paymentsCollectedInPeriod', async () => {
  const now = new Date()
  const tenDaysAgo = new Date(now.getTime() - 10 * 86_400_000).toISOString()
  const fortyDaysAgo = new Date(now.getTime() - 40 * 86_400_000).toISOString()

  const db = createMockDb({
    recovery_cases: [
      { id: 'c-1', organization_id: 'org-1', outstanding_amount: 45000, overdue_days: 42, case_status: 'escalated', priority: 'critical', case_created_at: fortyDaysAgo, updated_at: tenDaysAgo },
      { id: 'c-2', organization_id: 'org-1', outstanding_amount: 15000, overdue_days: 5, case_status: 'contacted', priority: 'low', case_created_at: tenDaysAgo, updated_at: tenDaysAgo },
    ],
    payments: [
      { id: 'p-1', organization_id: 'org-1', amount: 12000, payment_status: 'confirmed', verified_by_gateway: true, paid_at: tenDaysAgo, created_at: tenDaysAgo },
      { id: 'p-old', organization_id: 'org-1', amount: 8000, payment_status: 'confirmed', verified_by_gateway: true, paid_at: fortyDaysAgo, created_at: fortyDaysAgo },
    ],
    promise_to_pay: [
      { id: 'ptp-1', organization_id: 'org-1', status: 'fulfilled', promised_date: tenDaysAgo.slice(0, 10) },
    ],
    agents: [],
  })

  const overview = await getOverview(db, 'org-1', { range: '30d' })
  assert.equal(overview.kpis.currentOutstanding, 60000)
  assert.equal(overview.kpis.paymentsCollectedInPeriod, 12000)
  assert.equal(overview.kpis.casesOpenedInPeriod, 1)
  assert.equal(overview.kpis.promiseFulfilmentRate, 100)
})

test('Voice AI analyze returns honest pending_implementation status without fabricating results', async () => {
  const db = createMockDb({
    voice_notes: [
      { id: 'v-1', organization_id: 'org-1', case_id: 'case-1', analysis_status: 'pending' },
    ],
    recovery_cases: [
      { id: 'case-1', organization_id: 'org-1', borrower_id: 'b-1', assigned_agent_id: 'agent-1' },
    ],
  })
  const managerAuth = { role: 'manager', organizationId: 'org-1', userId: 'u-m1' }

  const res = await triggerVoiceAnalysis(db, managerAuth, { voice_note_id: 'v-1' })
  assert.equal(res.status, 'pending_implementation')
  assert.equal(res.queued, false)
  assert.equal(res.aiConfigured, false)
})

test('Case status transition validation blocks invalid transitions', async () => {
  const db = createMockDb({
    recovery_cases: [
      { id: 'case-1', organization_id: 'org-1', borrower_id: 'b-1', case_status: 'closed', priority: 'low' },
    ],
  })
  const managerAuth = { role: 'manager', organizationId: 'org-1', userId: 'u-m1' }

  await assert.rejects(
    () => updateCase(db, managerAuth, 'case-1', { case_status: 'follow_up' }),
    { statusCode: 400 },
  )
})

test('Migration 004 fixes composite ON DELETE SET NULL FKs, adds borrower_invitations RLS & audit triggers', () => {
  const m4 = fs.readFileSync('supabase/migrations/004_borrower_linking_and_fk_fixes.sql', 'utf8')
  const columnSpecificMatches = m4.match(/ON DELETE SET NULL \(\w+\)/g) || []
  assert.equal(columnSpecificMatches.length >= 15, true)
  assert.match(m4, /CREATE TABLE IF NOT EXISTS public\.borrower_invitations/)
  assert.match(m4, /revoked_at TIMESTAMPTZ/)
  assert.match(m4, /ALTER TABLE public\.borrower_invitations ENABLE ROW LEVEL SECURITY/)
  assert.match(m4, /CREATE OR REPLACE FUNCTION public\.log_row_audit_event/)
  const triggerMatches = m4.match(/AFTER INSERT OR UPDATE OR DELETE ON public\.\w+/g) || []
  assert.equal(triggerMatches.length, 7)
  assert.doesNotMatch(m4, /COALESCE\s*\(\s*NEW\s*,\s*OLD\s*\)/i)
})

test('Borrower already linked returns 409 and releases invitation claim (mocked)', async () => {
  const rawCode = 'LINKED-INVITE-2026'
  const db = createMockDb({
    borrower_invitations: [
      {
        id: 'inv-linked',
        organization_id: 'org-1',
        borrower_id: 'b-linked',
        code_hash: hashInvitationCode(rawCode),
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        revoked_at: null,
        used_at: null,
      },
    ],
    borrowers: [
      { id: 'b-linked', organization_id: 'org-1', user_id: 'existing-user-id' },
    ],
  })

  await assert.rejects(
    () => registerBorrower({ email: 'new@example.com', password: 'Password123!', fullName: 'New', invitationCode: rawCode }, db),
    { statusCode: 409 },
  )

  assert.equal(db.store.borrower_invitations[0].used_at, null)
  assert.equal(db.store.borrower_invitations[0].used_by, null)
  assert.equal(db.store.borrowers[0].user_id, 'existing-user-id')
})

test('used_by update failure runs full compensating rollback without claiming success (mocked)', async () => {
  const rawCode = 'USEDBY-FAIL-2026'
  const db = createMockDb(
    {
      borrower_invitations: [
        {
          id: 'inv-usedby',
          organization_id: 'org-1',
          borrower_id: 'b-usedby',
          code_hash: hashInvitationCode(rawCode),
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          revoked_at: null,
          used_at: null,
        },
      ],
      borrowers: [
        { id: 'b-usedby', organization_id: 'org-1', user_id: null },
      ],
      profiles: [],
    },
    {
      failUpdate: (table, payload) => table === 'borrower_invitations' && payload.used_by && payload.used_at === undefined,
    },
  )

  await assert.rejects(
    () => registerBorrower({ email: 'u@example.com', password: 'Password123!', fullName: 'U', invitationCode: rawCode }, db),
    { statusCode: 500 },
  )

  assert.equal(db.store.borrowers[0].user_id, null)
  assert.equal(db.store.profiles.length, 0)
  assert.deepEqual(db.deletedAuthUsers, ['auth-user-1'])
  assert.equal(db.store.borrower_invitations[0].used_at, null)
  assert.equal(db.store.borrower_invitations[0].used_by, null)
})

test('Profile insertion failure deletes created Auth user and releases invitation claim (mocked)', async () => {
  const rawCode = 'PROFILE-FAIL-2026'
  const db = createMockDb(
    {
      borrower_invitations: [
        {
          id: 'inv-prof',
          organization_id: 'org-1',
          borrower_id: 'b-prof',
          code_hash: hashInvitationCode(rawCode),
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          revoked_at: null,
          used_at: null,
        },
      ],
      borrowers: [{ id: 'b-prof', organization_id: 'org-1', user_id: null }],
      profiles: [],
    },
    { failInsertTables: ['profiles'] },
  )

  await assert.rejects(
    () => registerBorrower({ email: 'p@example.com', password: 'Password123!', fullName: 'P', invitationCode: rawCode }, db),
    { statusCode: 500 },
  )

  assert.deepEqual(db.deletedAuthUsers, ['auth-user-1'])
  assert.equal(db.store.borrower_invitations[0].used_at, null)
})

test('Auth-user deletion returning Supabase error surfaces rollbackSucceeded=false (mocked)', async () => {
  const rawCode = 'AUTHDEL-FAIL-2026'
  const db = createMockDb(
    {
      borrower_invitations: [
        {
          id: 'inv-authdel',
          organization_id: 'org-1',
          borrower_id: 'b-authdel',
          code_hash: hashInvitationCode(rawCode),
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          revoked_at: null,
          used_at: null,
        },
      ],
      borrowers: [{ id: 'b-authdel', organization_id: 'org-1', user_id: null }],
      profiles: [],
    },
    { failInsertTables: ['profiles'], failAuthDelete: true },
  )

  await assert.rejects(
    () => registerBorrower({ email: 'd@example.com', password: 'Password123!', fullName: 'D', invitationCode: rawCode }, db),
    (err) => {
      assert.equal(err.statusCode, 500)
      assert.equal(err.details?.rollbackSucceeded, false)
      assert.equal(err.details?.reconciliationRequired, true)
      assert.ok(err.details?.failedSteps.includes('delete_auth_user'))
      return true
    },
  )
})

test('Borrower-linking failure rolls back profile, Auth user, and invitation claim (mocked)', async () => {
  const rawCode = 'LINK-FAIL-2026'
  const db = createMockDb(
    {
      borrower_invitations: [
        {
          id: 'inv-linkfail',
          organization_id: 'org-1',
          borrower_id: 'b-linkfail',
          code_hash: hashInvitationCode(rawCode),
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          revoked_at: null,
          used_at: null,
        },
      ],
      borrowers: [{ id: 'b-linkfail', organization_id: 'org-1', user_id: null }],
      profiles: [],
    },
    {
      failUpdate: (table, payload) => table === 'borrowers' && payload.user_id !== null,
    },
  )

  await assert.rejects(
    () => registerBorrower({ email: 'l@example.com', password: 'Password123!', fullName: 'L', invitationCode: rawCode }, db),
    { statusCode: 409 },
  )

  assert.equal(db.store.profiles.length, 0)
  assert.deepEqual(db.deletedAuthUsers, ['auth-user-1'])
  assert.equal(db.store.borrower_invitations[0].used_at, null)
})

test('Invitation release failure records reconciliationRequired=true and rollbackSucceeded=false (mocked)', async () => {
  const rawCode = 'RELEASE-FAIL-2026'
  const db = createMockDb(
    {
      borrower_invitations: [
        {
          id: 'inv-relfail',
          organization_id: 'org-1',
          borrower_id: 'b-relfail',
          code_hash: hashInvitationCode(rawCode),
          expires_at: new Date(Date.now() + 3600_000).toISOString(),
          revoked_at: null,
          used_at: null,
        },
      ],
      borrowers: [{ id: 'b-relfail', organization_id: 'org-1', user_id: 'already-linked' }],
    },
    {
      failUpdate: (table, payload) => table === 'borrower_invitations' && payload.used_at === null,
    },
  )

  await assert.rejects(
    () => registerBorrower({ email: 'rf@example.com', password: 'Password123!', fullName: 'RF', invitationCode: rawCode }, db),
    (err) => {
      assert.equal(err.statusCode, 409)
      assert.equal(err.details?.rollbackSucceeded, false)
      assert.equal(err.details?.reconciliationRequired, true)
      assert.ok(err.details?.failedSteps.includes('release_invitation'))
      return true
    },
  )
})

test('Sequential redemption of the same invitation is rejected with 409 (mocked)', async () => {
  const rawCode = 'ONCE-ONLY-2026'
  const db = createMockDb({
    borrower_invitations: [
      {
        id: 'inv-once',
        organization_id: 'org-1',
        borrower_id: 'b-once',
        code_hash: hashInvitationCode(rawCode),
        expires_at: new Date(Date.now() + 3600_000).toISOString(),
        revoked_at: null,
        used_at: null,
      },
    ],
    borrowers: [{ id: 'b-once', organization_id: 'org-1', user_id: null }],
    profiles: [],
    audit_logs: [],
  })

  const first = await registerBorrower(
    { email: 'first@example.com', password: 'Password123!', fullName: 'First', invitationCode: rawCode },
    db,
  )
  assert.equal(first.borrowerId, 'b-once')

  await assert.rejects(
    () => registerBorrower({ email: 'second@example.com', password: 'Password123!', fullName: 'Second', invitationCode: rawCode }, db),
    { statusCode: 409 },
  )
})

test('createBorrower and updateBorrower validate input and reject protected fields (mocked)', async () => {
  const db = createMockDb({
    borrowers: [
      { id: 'b-1', organization_id: 'org-1', external_borrower_ref: 'BR-1', full_name: 'Old Name', phone: '+919876543210', city: 'Mumbai', state: 'Maharashtra', borrower_status: 'active', preferred_language: 'Hindi' },
    ],
    audit_logs: [],
  })
  const managerAuth = { role: 'manager', organizationId: 'org-1', userId: 'u-m1' }

  await assert.rejects(
    () => createBorrower(db, managerAuth, { external_borrower_ref: 'BR-2', full_name: 'Test', phone: '123', city: 'Pune', state: 'MH' }),
    { statusCode: 400 },
  )
  await assert.rejects(
    () => createBorrower(db, managerAuth, { external_borrower_ref: 'BR-2', full_name: 'Test', phone: '+919876543210', city: 'Pune', state: 'MH', organization_id: 'org-2' }),
    { statusCode: 400 },
  )
  await assert.rejects(
    () => updateBorrower(db, managerAuth, 'b-1', { external_borrower_ref: 'BR-CHANGED' }),
    { statusCode: 400 },
  )

  const updated = await updateBorrower(db, managerAuth, 'b-1', { full_name: 'Updated Name' })
  assert.equal(updated.full_name, 'Updated Name')
})

test('getBorrowerDetails aggregates cases, payments, promises, interactions, and grievances (mocked)', async () => {
  const db = createMockDb({
    borrowers: [
      { id: 'b-1', organization_id: 'org-1', external_borrower_ref: 'BR-1', full_name: 'Rohan', phone: '+919876543210', city: 'Mumbai', state: 'Maharashtra' },
    ],
    recovery_cases: [
      { id: 'c-1', organization_id: 'org-1', borrower_id: 'b-1', assigned_agent_id: 'agent-1', outstanding_amount: 45000, case_status: 'follow_up', priority: 'high', risk_score: 82 },
    ],
    payments: [
      { id: 'p-1', organization_id: 'org-1', borrower_id: 'b-1', case_id: 'c-1', amount: 5000, payment_status: 'confirmed', verified_by_gateway: true },
    ],
    promise_to_pay: [
      { id: 'ptp-1', organization_id: 'org-1', borrower_id: 'b-1', case_id: 'c-1', promised_amount: 10000, status: 'active' },
    ],
    grievances: [],
    case_interactions: [
      { id: 'int-1', organization_id: 'org-1', case_id: 'c-1', interaction_type: 'call', channel: 'phone' },
    ],
  })
  const managerAuth = { role: 'manager', organizationId: 'org-1', userId: 'u-m1' }

  const details = await getBorrowerDetails(db, managerAuth, 'b-1')
  assert.equal(details.summary.totalOutstanding, 45000)
  assert.equal(details.summary.totalConfirmedPaid, 5000)
  assert.equal(details.summary.activePromisesCount, 1)
  assert.equal(details.interactions.length, 1)
})

test('getBorrowerDetails and getBorrowerPayments enforce agent case scoping and borrower isolation (mocked)', async () => {
  const db = createMockDb({
    borrowers: [
      { id: 'b-1', organization_id: 'org-1', external_borrower_ref: 'BR-1', full_name: 'Rohan', phone: '+919876543210', email: 'rohan@example.com', address_line: 'Secret St', city: 'Mumbai', state: 'Maharashtra' },
      { id: 'b-2', organization_id: 'org-1', external_borrower_ref: 'BR-2', full_name: 'Other', phone: '+919800000001', city: 'Pune', state: 'Maharashtra' },
    ],
    recovery_cases: [
      { id: 'c-1', organization_id: 'org-1', borrower_id: 'b-1', assigned_agent_id: 'agent-1', outstanding_amount: 15000, case_status: 'assigned', priority: 'high', risk_score: 75 },
      { id: 'c-2', organization_id: 'org-1', borrower_id: 'b-1', assigned_agent_id: 'agent-2', outstanding_amount: 90000, case_status: 'assigned', priority: 'critical', risk_score: 95 },
    ],
    payments: [
      { id: 'p-1', organization_id: 'org-1', borrower_id: 'b-1', case_id: 'c-1', amount: 2500, payment_status: 'confirmed', verified_by_gateway: true },
      { id: 'p-2', organization_id: 'org-1', borrower_id: 'b-1', case_id: 'c-2', amount: 50000, payment_status: 'confirmed', verified_by_gateway: true },
    ],
    promise_to_pay: [
      { id: 'ptp-1', organization_id: 'org-1', borrower_id: 'b-1', case_id: 'c-1', promised_amount: 3000, status: 'active' },
      { id: 'ptp-2', organization_id: 'org-1', borrower_id: 'b-1', case_id: 'c-2', promised_amount: 40000, status: 'active' },
    ],
    grievances: [
      { id: 'g-1', organization_id: 'org-1', borrower_id: 'b-1', case_id: 'c-1', status: 'open' },
      { id: 'g-2', organization_id: 'org-1', borrower_id: 'b-1', case_id: 'c-2', status: 'open' },
    ],
    case_interactions: [
      { id: 'i-1', organization_id: 'org-1', case_id: 'c-1', interaction_type: 'call', channel: 'phone' },
      { id: 'i-2', organization_id: 'org-1', case_id: 'c-2', interaction_type: 'call', channel: 'phone' },
    ],
  })

  const agentAuth = { role: 'agent', organizationId: 'org-1', agentId: 'agent-1', userId: 'u-a1' }
  const borrowerAuth = { role: 'borrower', organizationId: 'org-1', borrowerId: 'b-1', userId: 'u-b1' }

  const agentDetails = await getBorrowerDetails(db, agentAuth, 'b-1')
  assert.equal(agentDetails.borrower.address_line, undefined)
  assert.equal(agentDetails.borrower.phone.includes('987654'), false)
  assert.deepEqual(agentDetails.cases.map((c) => c.id), ['c-1'])
  assert.deepEqual(agentDetails.payments.map((p) => p.id), ['p-1'])
  assert.deepEqual(agentDetails.promises.map((p) => p.id), ['ptp-1'])
  assert.deepEqual(agentDetails.grievances.map((g) => g.id), ['g-1'])
  assert.deepEqual(agentDetails.interactions.map((i) => i.id), ['i-1'])
  assert.equal(agentDetails.summary.totalOutstanding, 15000)

  const agentPayments = await getBorrowerPayments(db, agentAuth, 'b-1')
  assert.deepEqual(agentPayments.map((p) => p.id), ['p-1'])

  const agentCases = await getBorrowerCases(db, agentAuth, 'b-1')
  assert.deepEqual(agentCases.map((c) => c.id), ['c-1'])

  await assert.rejects(() => getBorrowerDetails(db, agentAuth, 'b-2'), { statusCode: 403 })
  await assert.rejects(() => getBorrowerDetails(db, borrowerAuth, 'b-2'), { statusCode: 403 })
  await assert.rejects(() => getBorrowerCases(db, borrowerAuth, 'b-2'), { statusCode: 403 })
  await assert.rejects(() => getBorrowerPayments(db, borrowerAuth, 'b-2'), { statusCode: 403 })
})

test('createBorrowerInvitation stores only code_hash and does not log plaintext code in audit_logs (mocked)', async () => {
  const db = createMockDb({
    borrowers: [
      { id: 'b-unlinked', organization_id: 'org-1', user_id: null },
      { id: 'b-linked', organization_id: 'org-1', user_id: 'u-b1' },
    ],
    borrower_invitations: [],
    audit_logs: [],
  })
  const managerAuth = { role: 'manager', organizationId: 'org-1', userId: 'u-m1' }

  const result = await createBorrowerInvitation(db, managerAuth, 'b-unlinked', { expiresInHours: 48 })
  assert.ok(result.invitationCode)
  assert.equal(db.store.borrower_invitations.length, 1)
  assert.equal(db.store.borrower_invitations[0].code_hash, hashInvitationCode(result.invitationCode))
  assert.equal(db.store.borrower_invitations[0].invitationCode, undefined)

  const auditEntry = db.store.audit_logs[0]
  assert.equal(auditEntry.action, 'BORROWER_INVITATION_CREATED')
  assert.equal(JSON.stringify(auditEntry).includes(result.invitationCode), false)

  await assert.rejects(() => createBorrowerInvitation(db, managerAuth, 'b-linked'), { statusCode: 409 })
})

test('updateCase blocks protected fields and enforces role field permissions (mocked)', async () => {
  const db = createMockDb({
    recovery_cases: [
      {
        id: 'c-1',
        organization_id: 'org-1',
        borrower_id: 'b-1',
        assigned_agent_id: 'agent-1',
        case_status: 'assigned',
        priority: 'medium',
        recovery_channel: 'digital',
        outstanding_amount: 45000,
        due_amount: 15000,
        risk_score: 70,
      },
    ],
    audit_logs: [],
  })

  const managerAuth = { role: 'manager', organizationId: 'org-1', userId: 'u-m1' }
  const agentAuth = { role: 'agent', organizationId: 'org-1', agentId: 'agent-1', userId: 'u-a1' }
  const borrowerAuth = { role: 'borrower', organizationId: 'org-1', borrowerId: 'b-1', userId: 'u-b1' }

  await assert.rejects(() => updateCase(db, borrowerAuth, 'c-1', { case_status: 'contacted' }), { statusCode: 403 })
  await assert.rejects(() => updateCase(db, managerAuth, 'c-1', { assigned_agent_id: 'agent-2' }), { statusCode: 400 })
  await assert.rejects(() => updateCase(db, managerAuth, 'c-1', { outstanding_amount: 100 }), { statusCode: 400 })
  await assert.rejects(() => updateCase(db, managerAuth, 'c-1', { risk_score: 10 }), { statusCode: 400 })
  await assert.rejects(() => updateCase(db, managerAuth, 'c-1', { organization_id: 'org-2' }), { statusCode: 400 })
  await assert.rejects(() => updateCase(db, agentAuth, 'c-1', { priority: 'critical' }), { statusCode: 403 })

  const updated = await updateCase(db, managerAuth, 'c-1', {
    case_status: 'follow_up',
    priority: 'high',
    notes: 'Callback scheduled',
  })
  assert.equal(updated.case_status, 'follow_up')
  assert.equal(updated.priority, 'high')
  assert.equal(db.store.audit_logs.length, 1)
  assert.equal(db.store.audit_logs[0].action, 'CASE_UPDATED')
})

test('getCaseDetails enforces role scoping, payment verification truth, and compliance boundaries (mocked)', async () => {
  const db = createMockDb({
    borrowers: [
      {
        id: 'b-1',
        organization_id: 'org-1',
        external_borrower_ref: 'BR-1042',
        full_name: 'Rohan Sharma',
        phone: '+919876543210',
        email: 'rohan@example.com',
        address_line: 'Secret Line 14',
        city: 'Mumbai',
        state: 'Maharashtra',
        preferred_language: 'Hindi',
        borrower_status: 'active',
      },
    ],
    agents: [
      { id: 'agent-1', organization_id: 'org-1', employee_code: 'AGT-101', availability_status: 'available' },
    ],
    recovery_cases: [
      {
        id: 'c-1',
        organization_id: 'org-1',
        case_reference: 'LN-2026-1042',
        loan_account_number: 'LOAN-1042',
        borrower_id: 'b-1',
        assigned_agent_id: 'agent-1',
        outstanding_amount: 45000,
        due_amount: 15000,
        overdue_days: 18,
        case_status: 'follow_up',
        priority: 'high',
        risk_score: 82,
        recovery_channel: 'hybrid',
      },
      {
        id: 'c-other-org',
        organization_id: 'org-2',
        borrower_id: 'b-2',
        assigned_agent_id: 'agent-9',
        case_status: 'assigned',
      },
    ],
    case_interactions: [
      { id: 'int-1', organization_id: 'org-1', case_id: 'c-1', interaction_type: 'call', channel: 'phone', interaction_at: '2026-12-04T10:00:00Z' },
    ],
    promise_to_pay: [
      { id: 'ptp-1', organization_id: 'org-1', case_id: 'c-1', promised_amount: 15000, promised_date: '2026-12-10', status: 'active', created_at: '2026-12-04T09:00:00Z' },
    ],
    payments: [
      { id: 'pay-init', organization_id: 'org-1', case_id: 'c-1', amount: 12500, payment_status: 'pending_verification', verified_by_gateway: false, created_at: '2026-12-04T08:00:00Z' },
      { id: 'pay-conf', organization_id: 'org-1', case_id: 'c-1', amount: 5000, payment_status: 'confirmed', verified_by_gateway: true, paid_at: '2026-12-03T08:00:00Z', created_at: '2026-12-03T08:00:00Z' },
    ],
    grievances: [
      { id: 'g-1', organization_id: 'org-1', case_id: 'c-1', status: 'investigating', category: 'balance_dispute' },
    ],
    compliance_alerts: [
      { id: 'al-1', organization_id: 'org-1', case_id: 'c-1', agent_id: 'agent-1', status: 'open', severity: 'high' },
      { id: 'al-other-agent', organization_id: 'org-1', case_id: 'c-1', agent_id: 'agent-2', status: 'open', severity: 'low' },
    ],
    case_assignments: [
      { id: 'as-1', organization_id: 'org-1', case_id: 'c-1', agent_id: 'agent-1', assignment_status: 'active', assigned_at: '2026-12-01T00:00:00Z' },
    ],
  })

  const agentAuth = { role: 'agent', organizationId: 'org-1', agentId: 'agent-1', userId: 'u-a1' }
  const borrowerAuth = { role: 'borrower', organizationId: 'org-1', borrowerId: 'b-1', userId: 'u-b1' }

  const agentDetails = await getCaseDetails(db, agentAuth, 'c-1')
  assert.equal(agentDetails.borrower.address_line, undefined)
  assert.equal(agentDetails.borrower.phone.includes('987654'), false)
  assert.equal(agentDetails.summary.totalConfirmedPaid, 5000)
  assert.equal(agentDetails.summary.unconfirmedPaymentsAmount, 12500)
  assert.deepEqual(agentDetails.complianceAlerts.map((a) => a.id), ['al-1'])

  const borrowerDetails = await getCaseDetails(db, borrowerAuth, 'c-1')
  assert.equal(borrowerDetails.assignedAgent, null)
  assert.deepEqual(borrowerDetails.interactions, [])
  assert.deepEqual(borrowerDetails.complianceAlerts, [])
  assert.deepEqual(borrowerDetails.assignments, [])
  assert.equal(borrowerDetails.payments.length, 2)

  await assert.rejects(() => getCaseDetails(db, agentAuth, 'c-other-org'), { statusCode: 404 })
  await assert.rejects(() => listComplianceAlerts(db, agentAuth, { caseId: 'c-other-org' }), { statusCode: 404 })
})

test('assignCaseToAgent prevents concurrent capacity overflow, rejects suspended agents, and rolls back on failure (mocked)', async () => {
  const orgId = '11111111-1111-4111-8111-111111111111'
  const c1 = '33333333-3333-4333-8333-333333333001'
  const c2 = '33333333-3333-4333-8333-333333333002'
  const a1 = '09a23399-8f9b-4c9c-a9b2-6e65d54a3001'
  const aSuspended = '09a23399-8f9b-4c9c-a9b2-6e65d54a3002'
  const managerAuth = { role: 'manager', organizationId: orgId, userId: 'u-m1' }

  const db = createMockDb({
    recovery_cases: [
      { id: c1, organization_id: orgId, assigned_agent_id: null, case_status: 'new' },
      { id: c2, organization_id: orgId, assigned_agent_id: null, case_status: 'new' },
    ],
    agents: [
      { id: a1, organization_id: orgId, availability_status: 'available', current_workload: 0, max_active_cases: 1, profiles: { account_status: 'active' } },
      { id: aSuspended, organization_id: orgId, availability_status: 'available', current_workload: 0, max_active_cases: 10, profiles: { account_status: 'suspended' } },
    ],
    case_assignments: [],
    audit_logs: [],
  })

  await assert.rejects(
    () => assignCaseToAgent(managerAuth, { case_id: c1, agent_id: aSuspended }, db),
    { statusCode: 400 },
  )

  const results = await Promise.allSettled([
    assignCaseToAgent(managerAuth, { case_id: c1, agent_id: a1, reason: 'Concurrent 1' }, db),
    assignCaseToAgent(managerAuth, { case_id: c2, agent_id: a1, reason: 'Concurrent 2' }, db),
  ])

  const fulfilled = results.filter((r) => r.status === 'fulfilled')
  const rejected = results.filter((r) => r.status === 'rejected')
  assert.equal(fulfilled.length, 1)
  assert.equal(rejected.length, 1)
  assert.equal(rejected[0].reason.statusCode, 409)
  assert.equal(db.store.agents.find((a) => a.id === a1).current_workload, 1)
  assert.equal(db.store.case_assignments.length, 1)

  const assignmentId = fulfilled[0].value.id
  const unassignResults = await Promise.allSettled([
    updateAssignmentStatus(managerAuth, assignmentId, { assignment_status: 'unassigned', reason: 'Done' }, db),
    updateAssignmentStatus(managerAuth, assignmentId, { assignment_status: 'unassigned', reason: 'Double' }, db),
  ])
  assert.equal(unassignResults.filter((r) => r.status === 'fulfilled').length, 1)
  assert.equal(db.store.agents.find((a) => a.id === a1).current_workload, 0)

  const rollbackDb = createMockDb(
    {
      recovery_cases: [{ id: c1, organization_id: orgId, assigned_agent_id: null, case_status: 'new' }],
      agents: [{ id: a1, organization_id: orgId, availability_status: 'available', current_workload: 0, max_active_cases: 5, profiles: { account_status: 'active' } }],
      case_assignments: [],
      audit_logs: [],
    },
    { failInsertTables: ['case_assignments'] },
  )
  await assert.rejects(
    () => assignCaseToAgent(managerAuth, { case_id: c1, agent_id: a1 }, rollbackDb),
  )
  assert.equal(rollbackDb.store.agents[0].current_workload, 0)
})

test('getCaseInteractions, createInteraction, and promise workflow enforce RBAC and validation (mocked)', async () => {
  const db = createMockDb({
    recovery_cases: [
      { id: 'c-1', organization_id: 'org-1', borrower_id: 'b-1', assigned_agent_id: 'agent-1', case_status: 'follow_up' },
      { id: 'c-closed', organization_id: 'org-1', borrower_id: 'b-1', assigned_agent_id: 'agent-1', case_status: 'closed' },
    ],
    case_interactions: [{ id: 'i-1', organization_id: 'org-1', case_id: 'c-1' }],
    promise_to_pay: [{ id: 'p-1', organization_id: 'org-1', case_id: 'c-1', status: 'active' }],
    audit_logs: [],
  })

  const agentAuth = { role: 'agent', organizationId: 'org-1', agentId: 'agent-1', userId: 'u-a1' }
  const borrowerAuth = { role: 'borrower', organizationId: 'org-1', borrowerId: 'b-1', userId: 'u-b1' }

  await assert.rejects(() => getCaseInteractions(db, borrowerAuth, 'c-1'), { statusCode: 403 })
  await assert.rejects(
    () => createInteraction(db, agentAuth, 'c-1', { interaction_type: 'call', channel: 'phone', next_followup_at: 'bad-date' }),
    { statusCode: 400 },
  )
  await assert.rejects(
    () => createPromiseForCase(db, agentAuth, 'c-closed', { promised_amount: 1000, promised_date: '2026-12-20' }),
    { statusCode: 400 },
  )
  await assert.rejects(
    () => createPromiseForCase(db, agentAuth, 'c-1', { promised_amount: 1000, promised_date: 'not-a-date' }),
    { statusCode: 400 },
  )
  await assert.rejects(
    () => updatePromiseStatus(db, borrowerAuth, 'p-1', { status: 'fulfilled' }),
    { statusCode: 403 },
  )

  const okPromise = await updatePromiseStatus(db, agentAuth, 'p-1', { status: 'fulfilled' })
  assert.equal(okPromise.status, 'fulfilled')
})

test('adjustAgentWorkload reports 409 concurrency conflict when CAS update affects zero rows without Supabase error (mocked)', async () => {
  const orgId = '11111111-1111-4111-8111-111111111111'
  const agentId = '09a23399-8f9b-4c9c-a9b2-6e65d54a3001'
  const caseId = '33333333-3333-4333-8333-333333333001'
  const assignId = '44444444-4444-4444-8444-444444444001'
  const managerAuth = { role: 'manager', organizationId: orgId, userId: 'u-m1' }

  const baseDb = createMockDb({
    agents: [{ id: agentId, organization_id: orgId, current_workload: 2 }],
    recovery_cases: [{ id: caseId, organization_id: orgId, assigned_agent_id: agentId, case_status: 'assigned' }],
    case_assignments: [{ id: assignId, organization_id: orgId, case_id: caseId, agent_id: agentId, assignment_status: 'active', reason: 'initial' }],
    audit_logs: [],
  })

  // Simulate another request mutating current_workload right after select() reads 2
  const racingDb = {
    ...baseDb,
    from(table) {
      const inner = baseDb.from(table)
      if (table !== 'agents') return inner
      let isUpdate = false
      const wrapped = new Proxy(inner, {
        get(target, prop) {
          if (prop === 'update') {
            return (payload) => {
              isUpdate = true
              baseDb.store.agents[0] = { ...baseDb.store.agents[0], current_workload: 99 }
              return wrappedUpdate(target.update(payload))
            }
          }
          const val = target[prop]
          return typeof val === 'function' ? val.bind(target) : val
        },
      })
      function wrappedUpdate(uChain) {
        return new Proxy(uChain, {
          get(target, prop) {
            if (prop === 'maybeSingle' && isUpdate) {
              return async () => target.maybeSingle()
            }
            const val = target[prop]
            if (typeof val === 'function') {
              return (...args) => {
                const next = val.apply(target, args)
                return next === target ? wrappedUpdate(target) : next
              }
            }
            return val
          },
        })
      }
      return wrapped
    },
  }

  const casRes = await adjustAgentWorkload(racingDb, orgId, agentId, -1)
  assert.equal(casRes.data, null)
  assert.equal(casRes.conflict, true)
  assert.equal(casRes.error.statusCode, 409)
  assert.equal(baseDb.store.agents[0].current_workload, 99)

  // Reset workload and verify updateAssignmentStatus surfaces 409 conflict and rolls back case/assignment cleanly
  baseDb.store.agents[0].current_workload = 2
  let flipOnce = true
  const unassignRaceDb = {
    ...baseDb,
    from(table) {
      const inner = baseDb.from(table)
      if (table !== 'agents') return inner
      return new Proxy(inner, {
        get(target, prop) {
          if (prop === 'update') {
            return (payload) => {
              if (flipOnce && payload.current_workload === 1) {
                flipOnce = false
                baseDb.store.agents[0] = { ...baseDb.store.agents[0], current_workload: 5 }
              }
              return target.update(payload)
            }
          }
          const val = target[prop]
          return typeof val === 'function' ? val.bind(target) : val
        },
      })
    },
  }

  await assert.rejects(
    () => updateAssignmentStatus(managerAuth, assignId, { assignment_status: 'unassigned' }, unassignRaceDb),
    { statusCode: 409 },
  )
  assert.equal(baseDb.store.agents[0].current_workload, 5)
  assert.equal(baseDb.store.recovery_cases[0].assigned_agent_id, agentId)
  assert.equal(baseDb.store.case_assignments[0].assignment_status, 'active')
})

test('assignCaseToAgent detects rollback CAS conflict, avoids overwriting newer workload, and supports reassignment (mocked)', async () => {
  const orgId = '11111111-1111-4111-8111-111111111111'
  const c1 = '33333333-3333-4333-8333-333333333001'
  const a1 = '09a23399-8f9b-4c9c-a9b2-6e65d54a3001'
  const a2 = '09a23399-8f9b-4c9c-a9b2-6e65d54a3002'
  const managerAuth = { role: 'manager', organizationId: orgId, userId: 'u-m1' }

  // 1. Force audit_logs insert failure so rollback runs, and force zero-row CAS on release_target_agent_workload
  const baseDb = createMockDb(
    {
      recovery_cases: [{ id: c1, organization_id: orgId, assigned_agent_id: null, case_status: 'new' }],
      agents: [{ id: a1, organization_id: orgId, availability_status: 'available', current_workload: 0, max_active_cases: 5, profiles: { account_status: 'active' } }],
      case_assignments: [],
      audit_logs: [],
    },
    { failInsertTables: ['audit_logs'] },
  )

  let rollbackRaceTriggered = false
  const dbWithRollbackConflict = {
    ...baseDb,
    from(table) {
      const inner = baseDb.from(table)
      if (table !== 'agents') return inner
      return new Proxy(inner, {
        get(target, prop) {
          if (prop === 'update') {
            return (payload) => {
              // On rollback decrement (delta -1 when workload is 1 -> 0), simulate concurrent bump before update matches
              if (!rollbackRaceTriggered && payload.current_workload === 0) {
                rollbackRaceTriggered = true
                baseDb.store.agents[0] = { ...baseDb.store.agents[0], current_workload: 3 }
              }
              return target.update(payload)
            }
          }
          const val = target[prop]
          return typeof val === 'function' ? val.bind(target) : val
        },
      })
    },
  }

  await assert.rejects(
    () => assignCaseToAgent(managerAuth, { case_id: c1, agent_id: a1, reason: 'Rollback CAS test' }, dbWithRollbackConflict),
    (err) => {
      assert.equal(err.details?.rollbackSucceeded, false)
      assert.equal(err.details?.reconciliationRequired, true)
      assert.equal(
        err.details?.rollbackFailures?.some(
          (f) => f.step === 'release_target_agent_workload' && f.conflict === true,
        ),
        true,
      )
      return true
    },
  )
  // Newer concurrent workload (3) was NOT overwritten back to 0
  assert.equal(baseDb.store.agents[0].current_workload, 3)

  // 2. Verify normal assign -> reassign -> unassign flow preserves exact workload counts
  const cleanDb = createMockDb({
    recovery_cases: [{ id: c1, organization_id: orgId, assigned_agent_id: null, case_status: 'new' }],
    agents: [
      { id: a1, organization_id: orgId, availability_status: 'available', current_workload: 0, max_active_cases: 5, profiles: { account_status: 'active' } },
      { id: a2, organization_id: orgId, availability_status: 'available', current_workload: 1, max_active_cases: 5, profiles: { account_status: 'active' } },
    ],
    case_assignments: [],
    audit_logs: [],
  })

  await assignCaseToAgent(managerAuth, { case_id: c1, agent_id: a1, reason: 'Initial' }, cleanDb)
  assert.equal(cleanDb.store.agents.find((a) => a.id === a1).current_workload, 1)
  assert.equal(cleanDb.store.recovery_cases[0].case_status, 'assigned')

  const reassigned = await assignCaseToAgent(managerAuth, { case_id: c1, agent_id: a2, reason: 'Handover' }, cleanDb)
  assert.equal(cleanDb.store.agents.find((a) => a.id === a1).current_workload, 0)
  assert.equal(cleanDb.store.agents.find((a) => a.id === a2).current_workload, 2)
  assert.equal(cleanDb.store.recovery_cases[0].assigned_agent_id, a2)

  await updateAssignmentStatus(managerAuth, reassigned.id, { assignment_status: 'unassigned', reason: 'Closed check' }, cleanDb)
  assert.equal(cleanDb.store.agents.find((a) => a.id === a2).current_workload, 1)
  assert.equal(cleanDb.store.recovery_cases[0].assigned_agent_id, null)
})

test('getAgentDashboard, updateAgentAvailability, and getAgentNotifications enforce isolation and compute live KPIs (mocked)', async () => {
  const orgId = 'org-1'
  const agentId = 'agent-1'
  const agentAuth = { role: 'agent', organizationId: orgId, agentId, userId: 'u-a1' }
  const now = new Date()
  const yesterday = new Date(now.getTime() - 86_400_000).toISOString()
  const inTwoHours = new Date(now.getTime() + 2 * 3600_000).toISOString()

  const db = createMockDb({
    agents: [
      { id: agentId, organization_id: orgId, employee_code: 'AGT-101', availability_status: 'available', current_workload: 2, max_active_cases: 25, profiles: { full_name: 'Priya' } },
    ],
    recovery_cases: [
      { id: 'c-1', organization_id: orgId, case_reference: 'LN-1', assigned_agent_id: agentId, borrower_id: 'b-1', outstanding_amount: 40000, due_amount: 10000, overdue_days: 15, case_status: 'follow_up', priority: 'high', risk_score: 82, next_followup_at: yesterday },
      { id: 'c-2', organization_id: orgId, case_reference: 'LN-2', assigned_agent_id: agentId, borrower_id: 'b-2', outstanding_amount: 10000, due_amount: 5000, overdue_days: 2, case_status: 'resolved', priority: 'low', risk_score: 20, next_followup_at: null },
      { id: 'c-other', organization_id: orgId, case_reference: 'LN-OTHER', assigned_agent_id: 'agent-2', borrower_id: 'b-3', outstanding_amount: 999999, due_amount: 99999, overdue_days: 60, case_status: 'escalated', priority: 'critical', risk_score: 99, next_followup_at: inTwoHours },
    ],
    payments: [
      { id: 'p-conf', organization_id: orgId, case_id: 'c-1', amount: 5000, payment_status: 'confirmed', verified_by_gateway: true, paid_at: yesterday, created_at: yesterday },
      { id: 'p-init', organization_id: orgId, case_id: 'c-1', amount: 12000, payment_status: 'initiated', verified_by_gateway: false, created_at: now.toISOString() },
      { id: 'p-other', organization_id: orgId, case_id: 'c-other', amount: 500000, payment_status: 'confirmed', verified_by_gateway: true, paid_at: yesterday, created_at: yesterday },
    ],
    promise_to_pay: [
      { id: 'ptp-1', organization_id: orgId, case_id: 'c-1', promised_amount: 8000, promised_date: '2026-12-20', status: 'active' },
      { id: 'ptp-2', organization_id: orgId, case_id: 'c-2', promised_amount: 10000, promised_date: '2026-12-01', status: 'fulfilled' },
    ],
    case_interactions: [
      { id: 'i-1', organization_id: orgId, case_id: 'c-1', interaction_type: 'call', channel: 'phone', interaction_at: yesterday },
    ],
    compliance_alerts: [
      { id: 'al-1', organization_id: orgId, agent_id: agentId, case_id: 'c-1', status: 'open', alert_type: 'Overdue SLA' },
    ],
    notifications: [
      { id: 'n-1', organization_id: orgId, recipient_profile_id: 'u-a1', channel: 'in_app', notification_type: 'assignment', message_body: 'Assigned LN-1', delivery_status: 'delivered', created_at: yesterday },
    ],
    case_assignments: [
      { id: 'as-1', organization_id: orgId, case_id: 'c-1', agent_id: agentId, assignment_status: 'active', reason: 'Assigned', assigned_at: yesterday },
    ],
    audit_logs: [],
  })

  const dash = await getAgentDashboard(db, agentAuth)
  assert.equal(dash.kpis.assignedActiveCases, 1)
  assert.equal(dash.kpis.casesResolvedCount, 1)
  assert.equal(dash.kpis.overdueFollowupsCount, 1)
  assert.equal(dash.kpis.confirmedCollected, 5000)
  assert.equal(dash.kpis.pendingVerificationAmount, 12000)
  assert.equal(dash.kpis.activePromisesCount, 1)
  assert.equal(dash.kpis.promiseFulfilmentRate, 100)
  assert.equal(dash.kpis.totalAssignedOutstanding, 40000)

  await assert.rejects(() => updateAgentAvailability(db, agentAuth, { availability_status: 'invalid' }), { statusCode: 400 })
  const updatedAgent = await updateAgentAvailability(db, agentAuth, { availability_status: 'busy' })
  assert.equal(updatedAgent.availability_status, 'busy')
  assert.equal(db.store.audit_logs[0].action, 'AGENT_AVAILABILITY_UPDATED')

  const notifs = await getAgentNotifications(db, agentAuth)
  assert.equal(notifs.supportsReadTracking, false)
  assert.equal(notifs.dbNotifications.length, 1)
  assert.equal(notifs.alerts.some((a) => a.type === 'overdue_followup' && a.caseId === 'c-1'), true)
})

test('Agent AI Assistant, Voice Notes, and GPS validation remain honest and role-scoped (mocked)', async () => {
  const orgId = 'org-1'
  const agentId = 'agent-1'
  const agentAuth = { role: 'agent', organizationId: orgId, agentId, userId: 'u-a1' }
  const borrowerAuth = { role: 'borrower', organizationId: orgId, borrowerId: 'b-1', userId: 'u-b1' }

  const db = createMockDb({
    borrowers: [
      { id: 'b-1', organization_id: orgId, full_name: 'Rohan', phone: '+919876543210', email: 'r@example.com', preferred_language: 'Hindi', city: 'Mumbai', state: 'MH' },
    ],
    recovery_cases: [
      { id: 'c-1', organization_id: orgId, case_reference: 'LN-1', loan_account_number: 'L-1', borrower_id: 'b-1', assigned_agent_id: agentId, outstanding_amount: 45000, due_amount: 15000, overdue_days: 18, case_status: 'disputed', priority: 'high', risk_score: 88, recovery_channel: 'hybrid' },
      { id: 'c-unassigned', organization_id: orgId, case_reference: 'LN-2', borrower_id: 'b-1', assigned_agent_id: 'agent-2', case_status: 'assigned' },
    ],
    grievances: [
      { id: 'g-1', organization_id: orgId, case_id: 'c-1', status: 'open', category: 'balance_dispute' },
    ],
    compliance_alerts: [],
    payments: [],
    promise_to_pay: [],
    case_interactions: [],
    ai_recommendations: [
      { id: 'rec-1', organization_id: orgId, case_id: 'c-1', situation_classification: 'Balance Dispute', recommended_action: 'Review statement', explanation: 'Stored note', model_provider: 'demo-heuristic', model_name: 'resolveiq-nba-v1', confidence: 0.85, compliance_checked: true, compliance_blocked: false, recommendation_status: 'pending_review', created_at: '2026-12-04T00:00:00Z' },
    ],
    voice_notes: [
      { id: 'v-1', organization_id: orgId, case_id: 'c-1', borrower_id: 'b-1', storage_bucket: 'voice-notes', storage_path: 'a.wav', analysis_status: 'pending', created_at: '2026-12-04T00:00:00Z' },
      { id: 'v-2', organization_id: orgId, case_id: 'c-unassigned', borrower_id: 'b-1', storage_bucket: 'voice-notes', storage_path: 'b.wav', analysis_status: 'pending', created_at: '2026-12-04T00:00:00Z' },
    ],
    audit_logs: [],
  })

  const caseGuide = await getCaseAssistant(db, agentAuth, 'c-1')
  assert.equal(caseGuide.primaryRecommendation.complianceWarning, true)
  assert.equal(caseGuide.primaryRecommendation.modelExecuted, false)
  assert.equal(caseGuide.primaryRecommendation.confidence, null)
  assert.equal(caseGuide.storedRecommendations.length, 1)
  assert.equal(caseGuide.languageGuidance.preferredLanguage, 'Hindi')

  const queue = await getAgentAssistantQueue(db, agentAuth)
  assert.equal(queue.aiGenerationConfigured, false)
  assert.equal(queue.items.length, 1)
  assert.equal(queue.items[0].caseId, 'c-1')

  await assert.rejects(() => getCaseAssistant(db, borrowerAuth, 'c-1'), { statusCode: 403 })
  await assert.rejects(() => getCaseAssistant(db, agentAuth, 'c-unassigned'), { statusCode: 403 })
  await assert.rejects(() => getCaseVoiceNotes(db, agentAuth, 'c-unassigned'), { statusCode: 403 })

  const voiceData = await getAgentVoiceNotes(db, agentAuth)
  assert.equal(voiceData.aiConfigured, false)
  assert.deepEqual(voiceData.notes.map((n) => n.id), ['v-1'])

  await assert.rejects(
    () => createInteraction(db, agentAuth, 'c-1', { interaction_type: 'visit', channel: 'field', gps_latitude: 120 }),
    { statusCode: 400 },
  )
  const okVisit = await createInteraction(db, agentAuth, 'c-1', {
    interaction_type: 'visit',
    channel: 'field',
    outcome: 'visited_premise',
    gps_latitude: 19.076,
    gps_longitude: 72.8777,
  })
  assert.equal(okVisit.gps_latitude, 19.076)
})

test('Borrower Portal hides internal fields, enforces self-service guards, and supports cross-role visibility (mocked)', async () => {
  const orgId = '11111111-1111-4111-8111-111111111111'
  const bId = '22222222-2222-4222-8222-222222222001'
  const cId = '33333333-3333-4333-8333-333333333001'
  const aId = '09a23399-8f9b-4c9c-a9b2-6e65d54a3001'
  const borrowerAuth = { role: 'borrower', organizationId: orgId, borrowerId: bId, userId: 'u-b1' }
  const agentAuth = { role: 'agent', organizationId: orgId, agentId: aId, userId: 'u-a1' }
  const managerAuth = { role: 'manager', organizationId: orgId, userId: 'u-m1' }
  const futureDate = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10)
  const pastDate = '2020-01-01'

  const db = createMockDb({
    borrowers: [
      { id: bId, organization_id: orgId, external_borrower_ref: 'BR-1', full_name: 'Rohan', phone: '+919876543210', email: 'rohan@example.com', city: 'Mumbai', state: 'Maharashtra', preferred_language: 'Hindi', borrower_status: 'active' },
    ],
    agents: [
      { id: aId, organization_id: orgId, employee_code: 'AGT-101', availability_status: 'available', current_workload: 1, max_active_cases: 25, profiles: { full_name: 'Priya' } },
    ],
    recovery_cases: [
      { id: cId, organization_id: orgId, case_reference: 'LN-1042', loan_account_number: 'LOAN-1042', borrower_id: bId, assigned_agent_id: aId, outstanding_amount: 45000, due_amount: 15000, overdue_days: 18, case_status: 'follow_up', priority: 'critical', risk_score: 95, recovery_channel: 'field', notes: 'INTERNAL AGENT NOTE' },
    ],
    payments: [
      { id: 'pay-1', organization_id: orgId, case_id: cId, borrower_id: bId, amount: 5000, payment_method: 'upi', transaction_reference: 'TXN-1', payment_status: 'confirmed', verified_by_gateway: true, paid_at: '2026-12-01T00:00:00Z', created_at: '2026-12-01T00:00:00Z' },
    ],
    promise_to_pay: [],
    grievances: [],
    case_interactions: [{ id: 'int-1', organization_id: orgId, case_id: cId, notes: 'Secret call note', interaction_at: '2026-12-02T00:00:00Z' }],
    compliance_alerts: [{ id: 'al-1', organization_id: orgId, case_id: cId, agent_id: aId, status: 'open', alert_type: 'SLA' }],
    notifications: [],
    case_assignments: [{ id: 'as-1', organization_id: orgId, case_id: cId, agent_id: aId, assignment_status: 'active', assigned_at: '2026-12-01T00:00:00Z' }],
    audit_logs: [],
  })

  // 1. Internal fields stripped from borrower views
  const brwDash = await getBorrowerDashboard(db, borrowerAuth)
  assert.equal(brwDash.cases[0].risk_score, undefined)
  assert.equal(brwDash.cases[0].priority, undefined)
  assert.equal(brwDash.cases[0].notes, undefined)
  assert.equal(brwDash.cases[0].assigned_agent_id, undefined)
  assert.equal(brwDash.kpis.totalConfirmedPaid, 5000)
  assert.equal(brwDash.assistance.aiGenerationConfigured, false)

  const brwCaseDetails = await getCaseDetails(db, borrowerAuth, cId)
  assert.equal(brwCaseDetails.caseRecord.risk_score, undefined)
  assert.equal(brwCaseDetails.caseRecord.notes, undefined)
  assert.deepEqual(brwCaseDetails.interactions, [])
  assert.deepEqual(brwCaseDetails.complianceAlerts, [])

  // 2. Payment overpayment & promise balance/date/duplicate validation
  await assert.rejects(
    () => initiatePayment(db, borrowerAuth, { case_id: cId, amount: 90000, payment_method: 'upi' }),
    { statusCode: 400 },
  )
  await assert.rejects(
    () => createPromiseForCase(db, borrowerAuth, cId, { promised_amount: 90000, promised_date: futureDate }),
    { statusCode: 400 },
  )
  await assert.rejects(
    () => createPromiseForCase(db, borrowerAuth, cId, { promised_amount: 5000, promised_date: pastDate }),
    { statusCode: 400 },
  )
  const ptp = await createPromiseForCase(db, borrowerAuth, cId, { promised_amount: 10000, promised_date: futureDate })
  assert.equal(ptp.status, 'active')
  await assert.rejects(
    () => createPromiseForCase(db, borrowerAuth, cId, { promised_amount: 5000, promised_date: futureDate }),
    { statusCode: 409 },
  )

  // 3. Grievance guards + cross-role visibility for agent and manager
  await assert.rejects(
    () => createGrievance(db, borrowerAuth, { case_id: cId, category: 'balance_dispute', description: 'Too short' }),
    { statusCode: 400 },
  )
  await assert.rejects(
    () => createGrievance(db, borrowerAuth, { case_id: cId, category: 'balance_dispute', description: 'Statement amount mismatch on EMI 3', status: 'resolved' }),
    { statusCode: 400 },
  )
  const grv = await createGrievance(db, borrowerAuth, {
    case_id: cId,
    category: 'balance_dispute',
    description: 'Late fee applied even after timely UPI payment.',
  })
  assert.equal(grv.status, 'open')

  const agentView = await getCaseDetails(db, agentAuth, cId)
  const managerView = await getCaseDetails(db, managerAuth, cId)
  assert.equal(agentView.promises.length, 1)
  assert.equal(agentView.grievances.length, 1)
  assert.equal(managerView.grievances[0].id, grv.id)

  // 4. Borrower self-profile update blocks protected fields & allows language/contact update
  await assert.rejects(
    () => updateMyBorrowerProfile(db, borrowerAuth, { borrower_status: 'resolved' }),
    { statusCode: 400 },
  )
  await assert.rejects(
    () => updateMyBorrowerProfile(db, borrowerAuth, { full_name: 'Hacked Name' }),
    { statusCode: 400 },
  )
  const updatedProfile = await updateMyBorrowerProfile(db, borrowerAuth, {
    preferred_language: 'Marathi',
    city: 'Pune',
  })
  assert.equal(updatedProfile.preferred_language, 'Marathi')

  const notifs = await getBorrowerNotifications(db, borrowerAuth)
  assert.equal(notifs.supportsReadTracking, false)
  assert.equal(notifs.updates.some((u) => u.type === 'grievance_update'), true)
})
