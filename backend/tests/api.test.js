import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import app from '../src/app.js'
import { requireRole } from '../src/middleware/auth.js'
import { hashInvitationCode, registerBorrower } from '../src/modules/auth/auth.service.js'
import { getBorrowerById } from '../src/modules/borrowers/borrowers.service.js'
import { assertCaseAccess, updateCase } from '../src/modules/cases/cases.service.js'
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
            const created = { id: `generated-${table}-1`, ...insertPayload }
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
        not() {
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
            const created = { id: `generated-${table}-1`, ...insertPayload }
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
