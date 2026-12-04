import { supabaseAdmin } from '../config/supabase.js'
import { AppError } from '../middleware/errorHandler.js'

/**
 * Records an immutable audit trail entry.
 * Uses authenticated user's client when available (DB trigger enforces actor_id/actor_role/org_id),
 * or falls back to supabaseAdmin for privileged/system operations with explicit actor attribution.
 * Never silently swallows failures on critical mutations.
 */
export async function recordAuditLog({
  dbClient = null,
  organizationId,
  actorId = null,
  actorRole = null,
  action,
  entityType,
  entityId = null,
  oldValues = null,
  newValues = null,
  metadata = null,
  critical = true,
}) {
  const client = dbClient || supabaseAdmin
  if (!client || !organizationId) {
    if (critical) {
      throw new AppError('Audit logging failed: missing database client or organization context', 500)
    }
    return
  }

  if (!dbClient && !actorId && actorRole !== 'system') {
    if (critical) {
      throw new AppError('Audit logging failed: service-role audit entry requires explicit actor attribution', 500)
    }
    return
  }

  const { error } = await client.from('audit_logs').insert({
    organization_id: organizationId,
    actor_id: actorId,
    actor_role: actorRole,
    action,
    entity_type: entityType,
    entity_id: entityId,
    old_values: oldValues,
    new_values: newValues,
    metadata,
  })

  if (error && critical) {
    throw new AppError('Audit logging failed; operation could not be recorded', 500)
  }
}
