import { createClient } from '@supabase/supabase-js'
import { env } from './env.js'

const hasPublicConfig = Boolean(env.supabaseUrl && env.supabasePublishableKey)
const hasAdminConfig = Boolean(env.supabaseUrl && env.supabaseServiceRoleKey)

/**
 * Public Supabase client (respects RLS) for unauthenticated/public operations.
 * Null until SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are configured.
 */
export const supabase = hasPublicConfig
  ? createClient(env.supabaseUrl, env.supabasePublishableKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null

/**
 * Service-role Supabase client for privileged server-side operations.
 * Never expose this client or SUPABASE_SERVICE_ROLE_KEY to the frontend.
 */
export const supabaseAdmin = hasAdminConfig
  ? createClient(env.supabaseUrl, env.supabaseServiceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    })
  : null

/**
 * Creates a per-request Supabase client scoped to the caller's JWT so RLS applies.
 */
export function createUserSupabaseClient(accessToken) {
  if (!hasPublicConfig) {
    throw new Error('Supabase public configuration is not set')
  }
  return createClient(env.supabaseUrl, env.supabasePublishableKey, {
    global: {
      headers: accessToken ? { Authorization: `Bearer ${accessToken}` } : {},
    },
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  })
}

export const getSupabaseStatus = () => ({
  urlConfigured: Boolean(env.supabaseUrl),
  publishableKeyConfigured: Boolean(env.supabasePublishableKey),
  serviceRoleKeyConfigured: Boolean(env.supabaseServiceRoleKey),
  ready: hasPublicConfig,
  adminReady: hasAdminConfig,
})

/**
 * Safe database connectivity check.
 * Distinguishes: missing_credentials, unreachable, schema_missing, permission_denied, connected.
 * Never returns credentials or raw sensitive database errors.
 */
export async function checkDatabaseConnectivity() {
  const client = supabaseAdmin || supabase
  if (!client) {
    return {
      configured: false,
      connected: false,
      status: 'missing_credentials',
      message: 'Supabase credentials are not configured in environment variables yet.',
    }
  }

  try {
    const { error, status } = await client
      .from('organizations')
      .select('id', { count: 'exact', head: true })

    if (error) {
      const code = error.code || ''
      const messageLower = (error.message || '').toLowerCase()

      if (code === '42P01' || code === 'PGRST205') {
        return {
          configured: true,
          connected: false,
          status: 'schema_missing',
          message: 'Connected to Supabase, but required schema migrations have not been applied.',
        }
      }

      if (
        status === 401 ||
        status === 403 ||
        code === '42501' ||
        code === 'PGRST301' ||
        messageLower.includes('permission denied') ||
        messageLower.includes('jwt') ||
        messageLower.includes('invalid api key')
      ) {
        return {
          configured: true,
          connected: false,
          status: 'permission_denied',
          message: 'Supabase rejected the query due to permissions, RLS, or invalid API key.',
        }
      }

      if (messageLower.includes('fetch failed') || messageLower.includes('network')) {
        return {
          configured: true,
          connected: false,
          status: 'unreachable',
          message: 'Unable to reach Supabase service.',
        }
      }

      return {
        configured: true,
        connected: false,
        status: 'unreachable',
        message: 'Supabase connectivity check could not complete.',
      }
    }

    return {
      configured: true,
      connected: true,
      status: 'connected',
      message: 'Supabase PostgreSQL connection verified.',
    }
  } catch {
    return {
      configured: true,
      connected: false,
      status: 'unreachable',
      message: 'Unable to reach Supabase service.',
    }
  }
}
