import { AppError } from '../middleware/errorHandler.js'
import { supabaseAdmin } from '../config/supabase.js'

/**
 * Returns the service-role client or throws a 503 AppError if unconfigured.
 */
export function getAdminClient() {
  if (!supabaseAdmin) {
    throw new AppError('Database service is not configured yet', 503)
  }
  return supabaseAdmin
}

/**
 * Normalizes Supabase PostgREST errors into structured AppError instances
 * without leaking internal schema details or credentials.
 */
export function handleDbError(error, contextMessage = 'Database operation failed') {
  if (!error) return

  if (error.code === '23505') {
    throw new AppError('A record with this unique identifier already exists', 409)
  }
  if (error.code === '23503') {
    throw new AppError('Referenced record does not exist', 400)
  }
  if (error.code === '23514') {
    throw new AppError('Submitted values violate data constraints', 400)
  }
  if (error.code === 'PGRST116') {
    throw new AppError('Requested record not found', 404)
  }

  throw new AppError(contextMessage, 500)
}

