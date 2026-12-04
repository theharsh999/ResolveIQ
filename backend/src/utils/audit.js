import { supabaseAdmin } from '../config/supabase.js'

/**
 * Records an immutable audit trail entry.
 * Uses authenticated user's client when available (DB trigger enforces actor_id/actor_role/org_id),
 * or falls back to supabaseAdmin for system-level events.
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
}) {
  const client = dbClient || supabaseAdmin
  if (!client || !organizationId) return

  try {
    await client.from('audit_logs').insert({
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
  } catch {
    // Audit logging should not crash a primary read/health flow, though mutations should stay reliable.
  }
}

