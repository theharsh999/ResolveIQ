import { supabase, supabaseAdmin } from '../../config/supabase.js'
import { AppError } from '../../middleware/errorHandler.js'
import { recordAuditLog } from '../../utils/audit.js'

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

export async function registerBorrower({ email, password, fullName, phone, organizationSlug }) {
  if (!supabaseAdmin) {
    throw new AppError('Registration requires server-side Supabase admin configuration', 503)
  }

  const slug = organizationSlug || 'resolveiq-demo'
  const { data: org, error: orgError } = await supabaseAdmin
    .from('organizations')
    .select('id, status')
    .eq('slug', slug)
    .single()

  if (orgError || !org || org.status !== 'active') {
    throw new AppError('Target organization not found or inactive', 404)
  }

  const { data: created, error: authError } = await supabaseAdmin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: fullName },
  })

  if (authError || !created?.user) {
    throw new AppError(authError?.message || 'Unable to register user', 400)
  }

  const { data: profile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .insert({
      id: created.user.id,
      organization_id: org.id,
      full_name: fullName,
      email,
      phone: phone || null,
      role: 'borrower', // Never trust client-supplied role during self-registration
      account_status: 'active',
    })
    .select('id, organization_id, full_name, email, role, account_status')
    .single()

  if (profileError) {
    await supabaseAdmin.auth.admin.deleteUser(created.user.id).catch(() => {})
    throw new AppError('Failed to create user profile', 500)
  }

  await recordAuditLog({
    organizationId: org.id,
    actorId: profile.id,
    actorRole: 'borrower',
    action: 'AUTH_REGISTER_BORROWER',
    entityType: 'profile',
    entityId: profile.id,
  })

  return { profile }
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
    await supabaseAdmin.auth.admin.deleteUser(created.user.id).catch(() => {})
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
  if (supabaseAdmin && auth?.token) {
    await supabaseAdmin.auth.admin.signOut(auth.token).catch(() => {})
  }
  await recordAuditLog({
    organizationId: auth.organizationId,
    actorId: auth.userId,
    actorRole: auth.role,
    action: 'AUTH_LOGOUT',
    entityType: 'profile',
    entityId: auth.userId,
  })
  return { loggedOut: true }
}

