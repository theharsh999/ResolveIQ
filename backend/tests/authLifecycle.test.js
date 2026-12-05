import test from 'node:test'
import assert from 'node:assert/strict'
import { createAuthLifecycleController } from '../../frontend/src/hooks/authLifecycle.ts'
import { logoutSession } from '../src/modules/auth/auth.service.js'

const makeProfile = (id, role = 'manager') => ({
  userId: id,
  organizationId: 'org-1',
  role,
  agentId: null,
  borrowerId: null,
  profile: {
    id,
    organization_id: 'org-1',
    full_name: `User ${id}`,
    email: `${id}@example.com`,
    phone: null,
    role,
    account_status: 'active',
  },
})

test('onAuthStateChange is synchronous and schedules fetchMe outside callback (mocked)', async () => {
  let insideAuthCallback = false
  let fetchCalledInsideCallback = false
  let scheduledFn = null
  const snapshots = []

  const controller = createAuthLifecycleController({
    getSession: async () => ({ data: { session: null }, error: null }),
    refreshSession: async () => ({ data: { session: null }, error: null }),
    signOutLocal: async () => ({ error: null }),
    fetchMe: async (token) => {
      if (insideAuthCallback) fetchCalledInsideCallback = true
      return makeProfile(`u-${token}`)
    },
    apiLogout: async () => ({ localCleared: true, remoteRevoked: true, warning: null }),
    onStateChange: (s) => snapshots.push({ ...s }),
    scheduleTask: (fn) => {
      scheduledFn = fn
    },
  })

  insideAuthCallback = true
  controller.handleAuthStateChange('SIGNED_IN', {
    access_token: 'tok-1',
    user: { id: 'u-tok-1' },
  })
  insideAuthCallback = false

  assert.equal(fetchCalledInsideCallback, false)
  assert.equal(typeof scheduledFn, 'function')
  assert.equal(controller.getState().loading, true)

  scheduledFn()
  await new Promise((r) => setTimeout(r, 10))
  assert.equal(controller.getState().user?.userId, 'u-tok-1')
  assert.equal(controller.getState().loading, false)
})

test('Stale /api/auth/me response cannot overwrite newer user or signed-out state (mocked)', async () => {
  let resolveUserA
  const userAPromise = new Promise((resolve) => {
    resolveUserA = resolve
  })

  const controller = createAuthLifecycleController({
    getSession: async () => ({ data: { session: null }, error: null }),
    refreshSession: async () => ({ data: { session: null }, error: null }),
    signOutLocal: async () => ({ error: null }),
    fetchMe: async (token) => {
      if (token === 'token-A') return userAPromise
      return makeProfile('user-B')
    },
    apiLogout: async () => ({ localCleared: true, remoteRevoked: true, warning: null }),
    onStateChange: () => {},
  })

  // Start sign-in for User A (pending)
  const pendingA = controller.completeSignIn({ access_token: 'token-A', user: { id: 'user-A' } })
  // Rapidly sign out and sign in as User B before User A resolves
  controller.handleAuthStateChange('SIGNED_OUT', null)
  const resB = await controller.completeSignIn({ access_token: 'token-B', user: { id: 'user-B' } })
  assert.equal(resB.data?.userId, 'user-B')

  // Now User A's stale response arrives
  resolveUserA(makeProfile('user-A'))
  await pendingA

  assert.equal(controller.getState().session?.user.id, 'user-B')
  assert.equal(controller.getState().user?.userId, 'user-B')
})

test('Concurrent getToken calls deduplicate refreshSession when near expiry (mocked)', async () => {
  let refreshCount = 0
  const nearExpiry = Math.floor(Date.now() / 1000) + 5

  const controller = createAuthLifecycleController({
    getSession: async () => ({
      data: { session: { access_token: 'old-tok', expires_at: nearExpiry, user: { id: 'u-1' } } },
      error: null,
    }),
    refreshSession: async () => {
      refreshCount += 1
      await new Promise((r) => setTimeout(r, 15))
      return {
        data: { session: { access_token: 'fresh-tok', expires_at: nearExpiry + 3600, user: { id: 'u-1' } } },
        error: null,
      }
    },
    signOutLocal: async () => ({ error: null }),
    fetchMe: async () => makeProfile('u-1'),
    apiLogout: async () => ({ localCleared: true, remoteRevoked: true, warning: null }),
    onStateChange: () => {},
  })

  const tokens = await Promise.all([
    controller.getToken(),
    controller.getToken(),
    controller.getToken(),
    controller.getToken(),
  ])

  assert.equal(refreshCount, 1)
  assert.deepEqual(tokens, ['fresh-tok', 'fresh-tok', 'fresh-tok', 'fresh-tok'])
})

test('Component unmount during pending profile verification prevents state emission (mocked)', async () => {
  let resolveFetch
  let emissions = 0

  const controller = createAuthLifecycleController({
    getSession: async () => ({
      data: { session: { access_token: 'tok-1', user: { id: 'u-1' } } },
      error: null,
    }),
    refreshSession: async () => ({ data: { session: null }, error: null }),
    signOutLocal: async () => ({ error: null }),
    fetchMe: () =>
      new Promise((resolve) => {
        resolveFetch = resolve
      }),
    apiLogout: async () => ({ localCleared: true, remoteRevoked: true, warning: null }),
    onStateChange: () => {
      emissions += 1
    },
  })

  const initPromise = controller.initialize()
  await new Promise((r) => setTimeout(r, 5))
  const emissionsBeforeDestroy = emissions

  controller.destroy()
  resolveFetch(makeProfile('u-1'))
  await initPromise

  assert.equal(emissions, emissionsBeforeDestroy)
})

test('Suspended or unlinked user is signed out and cannot retain authenticated state (mocked)', async () => {
  let signedOutCalls = 0
  const controller = createAuthLifecycleController({
    getSession: async () => ({
      data: { session: { access_token: 'tok-susp', user: { id: 'u-susp' } } },
      error: null,
    }),
    refreshSession: async () => ({ data: { session: null }, error: null }),
    signOutLocal: async () => {
      signedOutCalls += 1
      return { error: null }
    },
    fetchMe: async () => {
      throw new Error('Account is suspended; access denied')
    },
    apiLogout: async () => ({ localCleared: true, remoteRevoked: true, warning: null }),
    onStateChange: () => {},
  })

  await controller.initialize()
  assert.equal(signedOutCalls, 1)
  assert.equal(controller.getState().session, null)
  assert.equal(controller.getState().user, null)
  assert.equal(controller.getState().authError, 'Account is suspended; access denied')
})

test('Logout clears local state immediately and surfaces Supabase signOut or remote revocation errors (mocked)', async () => {
  let resolveRemoteLogout
  const controller = createAuthLifecycleController({
    getSession: async () => ({
      data: { session: { access_token: 'tok-1', user: { id: 'u-1' } } },
      error: null,
    }),
    refreshSession: async () => ({ data: { session: null }, error: null }),
    signOutLocal: async () => ({ error: { message: 'Storage lock failed' } }),
    fetchMe: async () => makeProfile('u-1'),
    apiLogout: () =>
      new Promise((resolve) => {
        resolveRemoteLogout = resolve
      }),
    onStateChange: () => {},
  })

  await controller.initialize()
  assert.equal(controller.getState().user?.userId, 'u-1')

  const logoutPromise = controller.logout()
  // Local UI state must be cleared immediately before remote calls settle
  assert.equal(controller.getState().session, null)
  assert.equal(controller.getState().user, null)

  resolveRemoteLogout({ localCleared: true, remoteRevoked: false, warning: 'Not revoked' })
  const result = await logoutPromise

  assert.equal(result.localStateCleared, true)
  assert.equal(result.supabaseSignOutSuccess, false)
  assert.match(result.warning || '', /Storage lock failed/)
  assert.match(controller.getState().authError || '', /Storage lock failed/)
})

test('Backend logoutSession does not falsely claim remoteRevoked when admin client is unconfigured', async () => {
  const res = await logoutSession({
    organizationId: null,
    userId: 'u-1',
    role: 'manager',
    token: 'tok-1',
  })

  assert.equal(res.localCleared, true)
  assert.equal(res.remoteRevoked, false)
  assert.ok(res.warning)
})

