-- ResolveIQ Migration 005: PostgreSQL Role Grants for Supabase API Roles
-- Migration: 005_grants_for_supabase_roles.sql
--
-- Note: In PostgreSQL/Supabase, RLS controls row visibility, while GRANT controls
-- table-level access. `service_role` has BYPASSRLS (not SUPERUSER) and still
-- requires explicit table/schema grants when tables are created via SQL Editor.

GRANT USAGE ON SCHEMA public TO authenticated, service_role;

-- Service role (backend server only)
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;

-- Authenticated role (RLS policies strictly enforce tenant, role, and ownership)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.organizations,
  public.profiles,
  public.borrowers,
  public.agents,
  public.recovery_cases,
  public.case_assignments,
  public.payments,
  public.promise_to_pay,
  public.compliance_alerts,
  public.voice_notes,
  public.ai_recommendations,
  public.grievances,
  public.notifications,
  public.borrower_invitations
TO authenticated;

-- Append-only tables: no UPDATE/DELETE grants for authenticated users
GRANT SELECT, INSERT ON
  public.case_interactions,
  public.audit_logs
TO authenticated;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO authenticated;

