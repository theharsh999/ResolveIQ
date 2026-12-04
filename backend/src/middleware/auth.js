import { createUserSupabaseClient, supabase, supabaseAdmin } from '../config/supabase.js'
import { AppError } from './errorHandler.js'

/**
 * Validates the Supabase JWT from the Authorization Bearer header,
 * loads the user's trusted profile, role, and organization from PostgreSQL,
 * and attaches `req.auth` and `req.db` (RLS-scoped Supabase client).
 */
export async function requireAuth(req, _res, next) {
  try {
    const authHeader = req.headers.authorization || ''
    if (!authHeader.startsWith('Bearer ')) {
      throw new AppError('Authentication required: missing Bearer token', 401)
    }

    const token = authHeader.slice(7).trim()
    if (!token) {
      throw new AppError('Authentication required: empty token', 401)
    }

    const verifier = supabase || supabaseAdmin
    if (!verifier) {
      throw new AppError('Authentication service is not configured yet', 503)
    }

    const { data: userData, error: userError } = await verifier.auth.getUser(token)
    if (userError || !userData?.user) {
      throw new AppError('Invalid or expired authentication token', 401)
    }

    const user = userData.user
    const userClient = createUserSupabaseClient(token)
    const profileReader = supabaseAdmin || userClient

    const { data: profile, error: profileError } = await profileReader
      .from('profiles')
      .select('id, organization_id, full_name, email, phone, role, account_status')
      .eq('id', user.id)
      .single()

    if (profileError || !profile) {
      throw new AppError('User profile not found or inaccessible', 403)
    }

    if (profile.account_status !== 'active') {
      throw new AppError(`Account is ${profile.account_status}; access denied`, 403)
    }

    let agentId = null
    let borrowerId = null

    if (profile.role === 'agent') {
      const { data: agentRow, error: agentErr } = await profileReader
        .from('agents')
        .select('id')
        .eq('profile_id', user.id)
        .eq('organization_id', profile.organization_id)
        .maybeSingle()
      if (agentErr || !agentRow) {
        throw new AppError('Agent account is not linked to an active agent profile', 403)
      }
      agentId = agentRow.id
    } else if (profile.role === 'borrower') {
      const { data: borrowerRow, error: borrowerErr } = await profileReader
        .from('borrowers')
        .select('id')
        .eq('user_id', user.id)
        .eq('organization_id', profile.organization_id)
        .maybeSingle()
      if (borrowerErr || !borrowerRow) {
        throw new AppError('Borrower account is not linked to a verified borrower record', 403)
      }
      borrowerId = borrowerRow.id
    }

    req.auth = {
      token,
      user,
      profile,
      userId: profile.id,
      organizationId: profile.organization_id,
      role: profile.role,
      agentId,
      borrowerId,
    }
    req.db = userClient

    return next()
  } catch (err) {
    return next(err)
  }
}

/**
 * Role-based access control middleware.
 * Never trusts roles supplied by the client; reads `req.auth.role` loaded from DB.
 */
export function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.auth) {
      return next(new AppError('Authentication required', 401))
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(new AppError('Forbidden: insufficient role permissions', 403))
    }
    return next()
  }
}
