import test from 'node:test'
import assert from 'node:assert/strict'
import app from '../src/app.js'
import { requireRole } from '../src/middleware/auth.js'
import { assertCaseAccess, updateCase } from '../src/modules/cases/cases.service.js'
import { getBorrowerById } from '../src/modules/borrowers/borrowers.service.js'
import { initiatePayment } from '../src/modules/payments/payments.service.js'

function startServer() {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      resolve({ server, baseUrl: `http://localhost:${server.address().port}` })
    })
  })
}

function createMockDb(records = {}) {
  return {
    from(table) {
      let rows = [...(records[table] || [])]
      let mode = 'select'
      let insertPayload = null
      let updatePayload = null
      const filters = []

      const chain = {
        select() {
          return chain
        },
        insert(payload) {
          mode = 'insert'
          insertPayload = payload
          return chain
        },
        update(payload) {
          mode = 'update'
          updatePayload = payload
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
        not() {
          return chain
        },
        gte() {
          return chain
        },
        lte() {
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
        async maybeSingle() {
          const matched = rows.filter((r) => filters.every((fn) => fn(r)))
          return { data: matched[0] || null, error: null }
        },
        async single() {
          if (mode === 'insert') {
            return { data: { id: 'generated-uuid-1', ...insertPayload }, error: null }
          }
          if (mode === 'update') {
            const matched = rows.filter((r) => filters.every((fn) => fn(r)))
            return { data: matched[0] ? { ...matched[0], ...updatePayload } : null, error: null }
          }
          const matched = rows.filter((r) => filters.every((fn) => fn(r)))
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
    const body = await res.json()
    assert.equal(body.success, false)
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

test('POST /api/auth/login validates missing credentials with 400', async () => {
  const { server, baseUrl } = await startServer()
  try {
    const res = await fetch(`${baseUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: 'user@example.com' }),
    })
    assert.equal(res.status, 400)
    const body = await res.json()
    assert.equal(body.success, false)
    assert.deepEqual(body.error.details.missing, ['password'])
  } finally {
    server.close()
  }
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

test('Agent can access assigned case and is denied unassigned or cross-org case', async () => {
  const db = createMockDb({
    recovery_cases: [
      { id: 'case-1', organization_id: 'org-1', assigned_agent_id: 'agent-1', borrower_id: 'b-1', case_status: 'assigned' },
      { id: 'case-2', organization_id: 'org-1', assigned_agent_id: 'agent-2', borrower_id: 'b-2', case_status: 'assigned' },
      { id: 'case-3', organization_id: 'org-2', assigned_agent_id: 'agent-1', borrower_id: 'b-3', case_status: 'assigned' },
    ],
  })

  const agentAuth = { role: 'agent', organizationId: 'org-1', agentId: 'agent-1', userId: 'u-1' }

  const ownCase = await assertCaseAccess(db, agentAuth, 'case-1')
  assert.equal(ownCase.id, 'case-1')

  await assert.rejects(() => assertCaseAccess(db, agentAuth, 'case-2'), { statusCode: 403 })
  await assert.rejects(() => assertCaseAccess(db, agentAuth, 'case-3'), { statusCode: 404 })
})

test('Borrower can view own record and is denied another borrower record', async () => {
  const db = createMockDb({
    borrowers: [
      { id: 'b-1', organization_id: 'org-1', full_name: 'Rohan', phone: '+919000000001' },
      { id: 'b-2', organization_id: 'org-1', full_name: 'Neha', phone: '+919000000002' },
    ],
  })

  const borrowerAuth = { role: 'borrower', organizationId: 'org-1', borrowerId: 'b-1', userId: 'u-b1' }

  const own = await getBorrowerById(db, borrowerAuth, 'b-1')
  assert.equal(own.id, 'b-1')

  await assert.rejects(() => getBorrowerById(db, borrowerAuth, 'b-2'), { statusCode: 403 })
})

test('Payment initiation always sets initiated status and verified_by_gateway=false', async () => {
  const db = createMockDb({
    recovery_cases: [
      { id: 'case-1', organization_id: 'org-1', borrower_id: 'b-1', case_status: 'follow_up' },
    ],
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

