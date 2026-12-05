import crypto from 'node:crypto'
import { supabase, supabaseAdmin } from '../../config/supabase.js'
import { AppError } from '../../middleware/errorHandler.js'
import { recordAuditLog } from '../../utils/audit.js'

export function hashInvitationCode(code) {
  return crypto.createHash('sha256').update(String(code).trim()).digest('hex')
}

export async function loginWithPassword({ email, password }) {
  if (!supabase) {
    throw new AppError('Authentication service is not configured yet', 503)
  }

  const { data, error } = await supabase.auth.signInWithPassword({ email, password })
  if (error || !data?.session || !data?.user) {
    throw new AppError('Invalid email or password', 401)
  }

  const reader = supabaseAdmin || supabase
  const { data: profile, error: profileError } = await reader
    .from('profiles')
    .select('id, organization_id, full_name, email, phone, role, account_status')
    .eq('id', data.user.id)
    .single()

  if (profileError || !profile) {
    throw new AppError('User profile not found', 403)
  }

  if (profile.account_status !== 'active') {
    throw new AppError(`Account is ${profile.account_status}; login denied`, 403)
  }

  await recordAuditLog({
    organizationId: profile.organization_id,
    actorId: profile.id,
    actorRole: profile.role,
    action: 'AUTH_LOGIN',
    entityType: 'profile',
    entityId: profile.id,
    critical: false,
  })

  return {
    accessToken: data.session.access_token,
    refreshToken: data.session.refresh_token,
    expiresAt: data.session.expires_at,
    user: {
      id: profile.id,
      email: profile.email,
      fullName: profile.full_name,
      role: profile.role,
      organizationId: profile.organization_id,
      accountStatus: profile.account_status,
    },
  }
}

/**
 * Registers a borrower account strictly via an organization-issued one-time invitation code.
 * Claims the invitation before creating any Auth user, rejects expired/revoked/used
 * invitations, and runs explicit compensating cleanup (inspecting all { error } results)
 * across Supabase Auth and PostgREST on failure.
 */
export async function registerBorrower(
  { email, password, fullName, phone, invitationCode },
  adminClient = supabaseAdmin,
) {
  if (!adminClient) {
    throw new AppError('Registration requires server-side Supabase admin configuration', 503)
  }

  if (!invitationCode || String(invitationCode).trim().length < 8) {
    throw new AppError('A valid borrower invitation code is required', 400)
  }

  const codeHash = hashInvitationCode(invitationCode)
  const { data: invitation, error: invError } = await adminClient
    .from('borrower_invitations')
    .select('id, organization_id, borrower_id, expires_at, revoked_at, used_at')
    .eq('code_hash', codeHash)
    .maybeSingle()

  if (invError || !invitation) {
    throw new AppError('Invalid or unrecognized borrower invitation code', 400)
  }

  if (invitation.revoked_at) {
    throw new AppError('This borrower invitation code has been revoked', 403)
  }

  if (invitation.used_at) {
    throw new AppError('This borrower invitation code has already been used', 409)
  }

  const nowIso = new Date().toISOString()
  if (new Date(invitation.expires_at).getTime() <= Date.now()) {
    throw new AppError('This borrower invitation code has expired', 400)
  }

  // Single-use conditional claim before creating any Auth user to prevent race conditions
  const { data: claimed, error: claimErr } = await adminClient
    .from('borrower_invitations')
    .update({ used_at: nowIso })
    .eq('id', invitation.id)
    .is('used_at', null)
    .is('revoked_at', null)
    .gt('expires_at', nowIso)
    .select('id, organization_id, borrower_id')
    .maybeSingle()

  if (claimErr || !claimed) {
    throw new AppError('This borrower invitation code is no longer available', 409)
  }

  let createdAuthUserId = null
  let createdProfileId = null
  let linkedBorrowerId = null
  let finalizedUsedBy = false

  const releaseInvitation = async (reason) => {
    try {
      let query = adminClient
        .from('borrower_invitations')
        .update({ used_at: null, used_by: null })
        .eq('id', claimed.id)

      query = finalizedUsedBy && createdProfileId
        ? query.eq('used_by', createdProfileId)
        : query.is('used_by', null)

      const { data: releasedRow, error: releaseErr } = await query.select('id').maybeSingle()

      if (releaseErr || !releasedRow) {
        const failure = {
          stage: 'release_invitation',
          reason,
          invitationId: claimed.id,
          borrowerId: claimed.borrower_id,
          organizationId: claimed.organization_id,
          error: releaseErr?.message || 'Claimed invitation row was not released',
        }
        console.error('[registerBorrower cleanup failure]', failure)
        return { released: false, failure }
      }

      return { released: true, failure: null }
    } catch (err) {
      const failure = {
        stage: 'release_invitation',
        reason,
        invitationId: claimed.id,
        borrowerId: claimed.borrower_id,
        organizationId: claimed.organization_id,
        error: err?.message || 'Unexpected error releasing invitation claim',
      }
      console.error('[registerBorrower cleanup failure]', failure)
      return { released: false, failure }
    }
  }

  const runCompensation = async (reason) => {
    const failures = []
    let borrowerUnlinked = !linkedBorrowerId

    if (linkedBorrowerId && createdProfileId) {
      try {
        // Guard with eq('user_id', createdProfileId) so an unrelated or pre-existing link is never cleared
        const { data: unlinked, error: unlinkErr } = await adminClient
          .from('borrowers')
          .update({ user_id: null })
          .eq('id', linkedBorrowerId)
          .eq('organization_id', claimed.organization_id)
          .eq('user_id', createdProfileId)
          .select('id')
          .maybeSingle()

        if (unlinkErr || !unlinked) {
          const failure = {
            stage: 'unlink_borrower',
            reason,
            invitationId: claimed.id,
            borrowerId: linkedBorrowerId,
            profileId: createdProfileId,
            organizationId: claimed.organization_id,
            error: unlinkErr?.message || 'Borrower unlink returned no row',
          }
          console.error('[registerBorrower cleanup failure]', failure)
          failures.push(failure)
        } else {
          borrowerUnlinked = true
        }
      } catch (err) {
        const failure = {
          stage: 'unlink_borrower',
          reason,
          invitationId: claimed.id,
          borrowerId: linkedBorrowerId,
          profileId: createdProfileId,
          organizationId: claimed.organization_id,
          error: err?.message || 'Unexpected error unlinking borrower',
        }
        console.error('[registerBorrower cleanup failure]', failure)
        failures.push(failure)
      }
    }

    if (createdProfileId && borrowerUnlinked) {
      try {
        const { error: profileDelErr } = await adminClient
          .from('profiles')
          .delete()
          .eq('id', createdProfileId)

        if (profileDelErr) {
          const failure = {
            stage: 'delete_profile',
            reason,
            invitationId: claimed.id,
            profileId: createdProfileId,
            organizationId: claimed.organization_id,
            error: profileDelErr.message || 'Failed to delete profile during compensation',
          }
          console.error('[registerBorrower cleanup failure]', failure)
          failures.push(failure)
        }
      } catch (err) {
        const failure = {
          stage: 'delete_profile',
          reason,
          invitationId: claimed.id,
          profileId: createdProfileId,
          organizationId: claimed.organization_id,
          error: err?.message || 'Unexpected error deleting profile',
        }
        console.error('[registerBorrower cleanup failure]', failure)
        failures.push(failure)
      }
    }

    if (createdAuthUserId && borrowerUnlinked) {
      try {
        const { error: authDelErr } = await adminClient.auth.admin.deleteUser(createdAuthUserId)
        if (authDelErr) {
          const failure = {
            stage: 'delete_auth_user',
            reason,
            invitationId: claimed.id,
            authUserId: createdAuthUserId,
            borrowerId: claimed.borrower_id,
            organizationId: claimed.organization_id,
            error: authDelErr.message || 'Failed to delete Auth user during compensation',
          }
          console.error('[registerBorrower cleanup failure]', failure)
          failures.push(failure)
        }
      } catch (err) {
        const failure = {
          stage: 'delete_auth_user',
          reason,
          invitationId: claimed.id,
          authUserId: createdAuthUserId,
          borrowerId: claimed.borrower_id,
          organizationId: claimed.organization_id,
          error: err?.message || 'Unexpected error deleting Auth user',
        }
        console.error('[registerBorrower cleanup failure]', failure)
        failures.push(failure)
      }
    }

    if (borrowerUnlinked) {
      const releaseResult = await releaseInvitation(reason)
      if (!releaseResult.released && releaseResult.failure) {
        failures.push(releaseResult.failure)
      }
    }

    return {
      rollbackSucceeded: failures.length === 0,
      failures,
    }
  }

  const { data: borrower, error: borrowerErr } = await adminClient
    .from('borrowers')
    .select('id, organization_id, user_id')
    .eq('id', claimed.borrower_id)
    .eq('organization_id', claimed.organization_id)
    .maybeSingle()

  if (borrowerErr || !borrower) {
    const compensation = await runCompensation('borrower_not_found')
    throw new AppError(
      'Linked borrower record not found',
      404,
      compensation.rollbackSucceeded
        ? undefined
        : { rollbackSucceeded: false, reconciliationRequired: true, failedSteps: compensation.failures.map((f) => f.stage) },
    )
  }

  if (borrower.user_id) {
    const compensation = await runCompensation('borrower_already_linked')
    throw new AppError(
      'This borrower record is already linked to an account',
      409,
      compensation.rollbackSucceeded
        ? undefined
        : { rollbackSucceeded: false, reconciliationRequired: true, failedSteps: compensation.failures.map((f) => f.stage) },
    )
  }

  const { data: created, error: authError } = await adminClient.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  })

  if (authError || !created?.user) {
    const compensation = await runCompensation('auth_create_failed')
    throw new AppError(
      authError?.message || 'Unable to register user',
      400,
      compensation.rollbackSucceeded
        ? undefined
        : { rollbackSucceeded: false, reconciliationRequired: true, failedSteps: compensation.failures.map((f) => f.stage) },
    )
  }
  createdAuthUserId = created.user.id

  const { data: profile, error: profileError } = await adminClient
    .from('profiles')
    .insert({
      id: created.user.id,
      organization_id: claimed.organization_id,
      full_name: fullName,
      email,
      phone: phone || null,
      role: 'borrower',
      account_status: 'active',
    })
    .select('id, organization_id, full_name, email, role, account_status')
    .single()

  if (profileError || !profile) {
    const compensation = await runCompensation('profile_insert_failed')
    throw new AppError(
      'Failed to create user profile',
      500,
      compensation.rollbackSucceeded
        ? undefined
        : { rollbackSucceeded: false, reconciliationRequired: true, failedSteps: compensation.failures.map((f) => f.stage) },
    )
  }
  createdProfileId = profile.id

  // Conditionally link borrower only if still unlinked (user_id IS NULL)
  const { data: linkedBorrower, error: linkErr } = await adminClient
    .from('borrowers')
    .update({ user_id: profile.id })
    .eq('id', borrower.id)
    .eq('organization_id', claimed.organization_id)
    .is('user_id', null)
    .select('id')
    .maybeSingle()

  if (linkErr || !linkedBorrower) {
    const compensation = await runCompensation('borrower_link_failed')
    throw new AppError(
      'Borrower record could not be linked; it may already be claimed',
      409,
      compensation.rollbackSucceeded
        ? undefined
        : { rollbackSucceeded: false, reconciliationRequired: true, failedSteps: compensation.failures.map((f) => f.stage) },
    )
  }
  linkedBorrowerId = linkedBorrower.id

  const { data: finalizedInv, error: usedByErr } = await adminClient
    .from('borrower_invitations')
    .update({ used_by: profile.id })
    .eq('id', claimed.id)
    .is('used_by', null)
    .select('id')
    .maybeSingle()

  if (usedByErr || !finalizedInv) {
    const compensation = await runCompensation('used_by_update_failed')
    throw new AppError(
      'Failed to finalize borrower invitation bookkeeping',
      500,
      compensation.rollbackSucceeded
        ? undefined
        : { rollbackSucceeded: false, reconciliationRequired: true, failedSteps: compensation.failures.map((f) => f.stage) },
    )
  }
  finalizedUsedBy = true

  try {
    await recordAuditLog({
      dbClient: adminClient,
      organizationId: claimed.organization_id,
      actorId: profile.id,
      actorRole: 'borrower',
      action: 'AUTH_REGISTER_BORROWER',
      entityType: 'borrower',
      entityId: borrower.id,
      newValues: { profile_id: profile.id, invitation_id: claimed.id },
    })
  } catch (err) {
    const compensation = await runCompensation('audit_log_failed')
    throw new AppError(
      err?.message || 'Audit logging failed during borrower registration',
      500,
      compensation.rollbackSucceeded
        ? undefined
        : { rollbackSucceeded: false, reconciliationRequired: true, failedSteps: compensation.failures.map((f) => f.stage) },
    )
  }

  return { profile, borrowerId: borrower.id }
}

export async function createStaffUser({ adminAuth, email, password, fullName, phone, role, employeeCode }) {
  if (!supabaseAdmin) {
    throw new AppError('Admin user management requires Supabase service-role configuration', 503)
  }

  const allowedStaffRoles = ['admin', 'manager', 'agent', 'borrower']
  if (!allowedStaffRoles.includes(role)) {
    throw new AppError(`Invalid role. Allowed: ${allowedStaffRoles.join(', ')}`, 400)
  }

  const { data: created, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  })

  if (authError || !created?.user) {
    throw new AppError(authError?.message || 'Failed to create auth user', 400)
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .insert({
      id: created.user.id,
      organization_id: adminAuth.organizationId,
      full_name: fullName,
      email,
      phone: phone || null,
      role,
      account_status: 'active',
    })
    .select('id, organization_id, full_name, email, phone, role, account_status')
    .single()

  if (profileError) {
    const { error: delErr } = await supabaseAdmin.auth.admin.deleteUser(created.user.id)
    if (delErr) {
      console.error('[createStaffUser cleanup failure]', {
        stage: 'delete_auth_user',
        authUserId: created.user.id,
        organizationId: adminAuth.organizationId,
        error: delErr.message,
      })
    }
    throw new AppError('Failed to create staff profile', 500)
  }

  if (role === 'agent') {
    await supabaseAdmin.from('agents').insert({
      organization_id: adminAuth.organizationId,
      profile_id: profile.id,
      employee_code: employeeCode || `AGT-${created.user.id.slice(0, 6).toUpperCase()}`,
      availability_status: 'available',
    })
  }

  await recordAuditLog({
    organizationId: adminAuth.organizationId,
    actorId: adminAuth.userId,
    actorRole: adminAuth.role,
    action: 'ADMIN_CREATE_USER',
    entityType: 'profile',
    entityId: profile.id,
    newValues: { role, email },
  })

  return { profile }
}

export async function logoutSession(auth) {
  let remoteRevoked = false
  let warning = null

  if (supabaseAdmin && auth?.token) {
    try {
      const { error: signOutError } = await supabaseAdmin.auth.admin.signOut(auth.token)
      if (signOutError) {
        warning = 'Remote session revocation failed; clear local session on client.'
      } else {
        remoteRevoked = true
      }
    } catch {
      warning = 'Remote session revocation failed; clear local session on client.'
    }
  } else {
    warning = 'Supabase admin client unavailable; remote session revocation was not performed.'
  }

  await recordAuditLog({
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'AUTH_LOGOUT',
    entityType: 'profile',
    entityId: auth.userId,
    metadata: { remoteRevoked },
    critical: false,
  })

  return {
    localCleared: true,
    remoteRevoked,
    warning,
  }
}
