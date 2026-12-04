-- ResolveIQ Follow-Up Migration: Column-Specific ON DELETE SET NULL & Borrower Invitations
-- Migration: 004_borrower_linking_and_fk_fixes.sql
--
-- Strategy: 003_security_integrity_fixes.sql is preserved intact; this follow-up
-- migration replaces composite FKs that used `ON DELETE SET NULL` (which in
-- PostgreSQL would attempt to NULL out NOT NULL organization_id) with
-- column-specific `ON DELETE SET NULL (<nullable_fk_column>)` (PostgreSQL 15+).

-- ============================================================================
-- 1. Fix Composite Foreign Keys to Use Column-Specific ON DELETE SET NULL
-- ============================================================================
ALTER TABLE public.recovery_cases
  DROP CONSTRAINT IF EXISTS fk_cases_org_agent,
  ADD CONSTRAINT fk_cases_org_agent
    FOREIGN KEY (organization_id, assigned_agent_id)
    REFERENCES public.agents(organization_id, id)
    ON DELETE SET NULL (assigned_agent_id);

ALTER TABLE public.case_assignments
  DROP CONSTRAINT IF EXISTS fk_assignments_org_assigned_by,
  ADD CONSTRAINT fk_assignments_org_assigned_by
    FOREIGN KEY (organization_id, assigned_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (assigned_by);

ALTER TABLE public.promise_to_pay
  DROP CONSTRAINT IF EXISTS fk_ptp_org_created_by,
  ADD CONSTRAINT fk_ptp_org_created_by
    FOREIGN KEY (organization_id, created_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (created_by);

ALTER TABLE public.case_interactions
  DROP CONSTRAINT IF EXISTS fk_interactions_org_actor,
  ADD CONSTRAINT fk_interactions_org_actor
    FOREIGN KEY (organization_id, actor_id)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (actor_id);

ALTER TABLE public.compliance_alerts
  DROP CONSTRAINT IF EXISTS fk_alerts_org_case,
  DROP CONSTRAINT IF EXISTS fk_alerts_org_agent,
  DROP CONSTRAINT IF EXISTS fk_alerts_org_resolved_by,
  ADD CONSTRAINT fk_alerts_org_case
    FOREIGN KEY (organization_id, case_id)
    REFERENCES public.recovery_cases(organization_id, id)
    ON DELETE SET NULL (case_id),
  ADD CONSTRAINT fk_alerts_org_agent
    FOREIGN KEY (organization_id, agent_id)
    REFERENCES public.agents(organization_id, id)
    ON DELETE SET NULL (agent_id),
  ADD CONSTRAINT fk_alerts_org_resolved_by
    FOREIGN KEY (organization_id, resolved_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (resolved_by);

ALTER TABLE public.voice_notes
  DROP CONSTRAINT IF EXISTS fk_voice_org_uploaded_by,
  ADD CONSTRAINT fk_voice_org_uploaded_by
    FOREIGN KEY (organization_id, uploaded_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (uploaded_by);

ALTER TABLE public.ai_recommendations
  DROP CONSTRAINT IF EXISTS fk_ai_org_voice,
  DROP CONSTRAINT IF EXISTS fk_ai_org_reviewed_by,
  ADD CONSTRAINT fk_ai_org_voice
    FOREIGN KEY (organization_id, voice_note_id)
    REFERENCES public.voice_notes(organization_id, id)
    ON DELETE SET NULL (voice_note_id),
  ADD CONSTRAINT fk_ai_org_reviewed_by
    FOREIGN KEY (organization_id, reviewed_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (reviewed_by);

ALTER TABLE public.grievances
  DROP CONSTRAINT IF EXISTS fk_grievances_org_raised_by,
  DROP CONSTRAINT IF EXISTS fk_grievances_org_resolved_by,
  ADD CONSTRAINT fk_grievances_org_raised_by
    FOREIGN KEY (organization_id, raised_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (raised_by),
  ADD CONSTRAINT fk_grievances_org_resolved_by
    FOREIGN KEY (organization_id, resolved_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (resolved_by);

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS fk_notifications_org_case,
  DROP CONSTRAINT IF EXISTS fk_notifications_org_profile,
  DROP CONSTRAINT IF EXISTS fk_notifications_org_borrower,
  ADD CONSTRAINT fk_notifications_org_case
    FOREIGN KEY (organization_id, case_id)
    REFERENCES public.recovery_cases(organization_id, id)
    ON DELETE SET NULL (case_id),
  ADD CONSTRAINT fk_notifications_org_profile
    FOREIGN KEY (organization_id, recipient_profile_id)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (recipient_profile_id),
  ADD CONSTRAINT fk_notifications_org_borrower
    FOREIGN KEY (organization_id, recipient_borrower_id)
    REFERENCES public.borrowers(organization_id, id)
    ON DELETE SET NULL (recipient_borrower_id);

-- ============================================================================
-- 2. Secure Borrower Registration Invitations (Verified Identity Linking)
-- ============================================================================
CREATE TABLE IF NOT EXISTS public.borrower_invitations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  borrower_id UUID NOT NULL,
  code_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  used_at TIMESTAMPTZ,
  used_by UUID,
  created_by UUID,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT fk_borrower_invitations_org_borrower
    FOREIGN KEY (organization_id, borrower_id)
    REFERENCES public.borrowers(organization_id, id)
    ON DELETE CASCADE,
  CONSTRAINT fk_borrower_invitations_org_used_by
    FOREIGN KEY (organization_id, used_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (used_by),
  CONSTRAINT fk_borrower_invitations_org_created_by
    FOREIGN KEY (organization_id, created_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL (created_by)
);

CREATE INDEX IF NOT EXISTS idx_borrower_invitations_borrower
  ON public.borrower_invitations(borrower_id, used_at);

ALTER TABLE public.borrower_invitations ENABLE ROW LEVEL SECURITY;

CREATE POLICY borrower_invitations_manager_admin_all
  ON public.borrower_invitations FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

-- ============================================================================
-- 3. Transactional Database Audit Triggers (Same-Transaction ACID Guarantee)
--    If audit_logs insertion fails, PostgreSQL rolls back the entire mutation.
--    Note: DELETE operations are intentionally unsupported in Express APIs to
--    preserve recovery history, but AFTER DELETE coverage ensures any direct
--    admin/service-role or cascade delete is also atomically audited.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.log_row_audit_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_entity_id UUID;
  v_actor_id UUID;
  v_actor_role TEXT;
  v_old JSONB;
  v_new JSONB;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v_org_id := OLD.organization_id;
    v_entity_id := OLD.id;
    v_old := to_jsonb(OLD);
    v_new := NULL;
  ELSIF TG_OP = 'UPDATE' THEN
    v_org_id := NEW.organization_id;
    v_entity_id := NEW.id;
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
  ELSE
    v_org_id := NEW.organization_id;
    v_entity_id := NEW.id;
    v_old := NULL;
    v_new := to_jsonb(NEW);
  END IF;

  IF auth.uid() IS NOT NULL THEN
    v_actor_id := auth.uid();
    v_actor_role := public.current_user_role();
  ELSE
    v_actor_id := NULL;
    v_actor_role := 'service_role';
  END IF;

  INSERT INTO public.audit_logs (
    organization_id,
    actor_id,
    actor_role,
    action,
    entity_type,
    entity_id,
    old_values,
    new_values,
    metadata
  )
  VALUES (
    v_org_id,
    v_actor_id,
    v_actor_role,
    'DB_' || TG_OP || '_' || UPPER(TG_TABLE_NAME),
    TG_TABLE_NAME,
    v_entity_id,
    v_old,
    v_new,
    jsonb_build_object('source', 'db_trigger', 'table', TG_TABLE_NAME)
  );

  IF TG_OP = 'DELETE' THEN
    RETURN OLD;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_audit_borrowers
  AFTER INSERT OR UPDATE OR DELETE ON public.borrowers
  FOR EACH ROW EXECUTE FUNCTION public.log_row_audit_event();

CREATE TRIGGER trg_audit_recovery_cases
  AFTER INSERT OR UPDATE OR DELETE ON public.recovery_cases
  FOR EACH ROW EXECUTE FUNCTION public.log_row_audit_event();

CREATE TRIGGER trg_audit_case_assignments
  AFTER INSERT OR UPDATE OR DELETE ON public.case_assignments
  FOR EACH ROW EXECUTE FUNCTION public.log_row_audit_event();

CREATE TRIGGER trg_audit_payments
  AFTER INSERT OR UPDATE OR DELETE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.log_row_audit_event();

CREATE TRIGGER trg_audit_promise_to_pay
  AFTER INSERT OR UPDATE OR DELETE ON public.promise_to_pay
  FOR EACH ROW EXECUTE FUNCTION public.log_row_audit_event();

CREATE TRIGGER trg_audit_grievances
  AFTER INSERT OR UPDATE OR DELETE ON public.grievances
  FOR EACH ROW EXECUTE FUNCTION public.log_row_audit_event();

CREATE TRIGGER trg_audit_compliance_alerts
  AFTER INSERT OR UPDATE OR DELETE ON public.compliance_alerts
  FOR EACH ROW EXECUTE FUNCTION public.log_row_audit_event();

