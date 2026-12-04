-- ResolveIQ Database Security Audit & Integrity Fixes
-- Migration: 003_security_integrity_fixes.sql

-- ============================================================================
-- 1. Agent Self-Update Restrictions
--    Agents may only update their own availability_status; protected fields
--    (organization_id, profile_id, employee_code, current_workload, max_active_cases)
--    are locked for non-admin/non-manager users.
-- ============================================================================
CREATE OR REPLACE FUNCTION public.prevent_agent_protected_field_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.current_user_role() = 'agent' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.profile_id IS DISTINCT FROM OLD.profile_id
       OR NEW.employee_code IS DISTINCT FROM OLD.employee_code
       OR NEW.max_active_cases IS DISTINCT FROM OLD.max_active_cases
       OR NEW.current_workload IS DISTINCT FROM OLD.current_workload
       OR NEW.region_city IS DISTINCT FROM OLD.region_city
       OR NEW.region_state IS DISTINCT FROM OLD.region_state
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Unauthorized: agents may only update availability_status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_agents_restrict_self_update
  BEFORE UPDATE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.prevent_agent_protected_field_updates();

DROP POLICY IF EXISTS agents_self_update_availability ON public.agents;
CREATE POLICY agents_self_update_availability
  ON public.agents FOR UPDATE
  TO authenticated
  USING (
    profile_id = auth.uid()
    AND organization_id = public.current_user_org_id()
    AND public.current_user_role() = 'agent'
  )
  WITH CHECK (
    profile_id = auth.uid()
    AND organization_id = public.current_user_org_id()
    AND public.current_user_role() = 'agent'
  );

-- ============================================================================
-- 2. Enforce Organization & Case-Borrower Consistency via Composite Keys
-- ============================================================================
ALTER TABLE public.profiles
  ADD CONSTRAINT uq_profiles_org_id UNIQUE (organization_id, id);

ALTER TABLE public.borrowers
  ADD CONSTRAINT uq_borrowers_org_id UNIQUE (organization_id, id);

ALTER TABLE public.agents
  ADD CONSTRAINT uq_agents_org_id UNIQUE (organization_id, id);

ALTER TABLE public.recovery_cases
  ADD CONSTRAINT uq_recovery_cases_org_id UNIQUE (organization_id, id);

ALTER TABLE public.recovery_cases
  ADD CONSTRAINT uq_recovery_cases_org_id_borrower UNIQUE (organization_id, id, borrower_id);

ALTER TABLE public.voice_notes
  ADD CONSTRAINT uq_voice_notes_org_id UNIQUE (organization_id, id);

-- recovery_cases -> borrowers & agents in same organization
ALTER TABLE public.recovery_cases
  ADD CONSTRAINT fk_cases_org_borrower
    FOREIGN KEY (organization_id, borrower_id)
    REFERENCES public.borrowers(organization_id, id)
    ON DELETE RESTRICT,
  ADD CONSTRAINT fk_cases_org_agent
    FOREIGN KEY (organization_id, assigned_agent_id)
    REFERENCES public.agents(organization_id, id)
    ON DELETE SET NULL;

-- case_assignments -> cases, agents & assigned_by in same organization
ALTER TABLE public.case_assignments
  ADD CONSTRAINT fk_assignments_org_case
    FOREIGN KEY (organization_id, case_id)
    REFERENCES public.recovery_cases(organization_id, id)
    ON DELETE CASCADE,
  ADD CONSTRAINT fk_assignments_org_agent
    FOREIGN KEY (organization_id, agent_id)
    REFERENCES public.agents(organization_id, id)
    ON DELETE RESTRICT,
  ADD CONSTRAINT fk_assignments_org_assigned_by
    FOREIGN KEY (organization_id, assigned_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL;

-- payments -> case, borrower & organization must all match
ALTER TABLE public.payments
  ADD CONSTRAINT fk_payments_org_case_borrower
    FOREIGN KEY (organization_id, case_id, borrower_id)
    REFERENCES public.recovery_cases(organization_id, id, borrower_id)
    ON DELETE RESTRICT;

-- promise_to_pay -> case, borrower, organization & created_by must match
ALTER TABLE public.promise_to_pay
  ADD CONSTRAINT fk_ptp_org_case_borrower
    FOREIGN KEY (organization_id, case_id, borrower_id)
    REFERENCES public.recovery_cases(organization_id, id, borrower_id)
    ON DELETE CASCADE,
  ADD CONSTRAINT fk_ptp_org_created_by
    FOREIGN KEY (organization_id, created_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL;

-- case_interactions -> case & actor in same organization
ALTER TABLE public.case_interactions
  ADD CONSTRAINT fk_interactions_org_case
    FOREIGN KEY (organization_id, case_id)
    REFERENCES public.recovery_cases(organization_id, id)
    ON DELETE CASCADE,
  ADD CONSTRAINT fk_interactions_org_actor
    FOREIGN KEY (organization_id, actor_id)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL;

-- compliance_alerts -> case, agent & resolved_by in same organization
ALTER TABLE public.compliance_alerts
  ADD CONSTRAINT fk_alerts_org_case
    FOREIGN KEY (organization_id, case_id)
    REFERENCES public.recovery_cases(organization_id, id)
    ON DELETE SET NULL,
  ADD CONSTRAINT fk_alerts_org_agent
    FOREIGN KEY (organization_id, agent_id)
    REFERENCES public.agents(organization_id, id)
    ON DELETE SET NULL,
  ADD CONSTRAINT fk_alerts_org_resolved_by
    FOREIGN KEY (organization_id, resolved_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL;

-- voice_notes -> case, borrower, organization & uploaded_by must match
ALTER TABLE public.voice_notes
  ADD CONSTRAINT fk_voice_org_case_borrower
    FOREIGN KEY (organization_id, case_id, borrower_id)
    REFERENCES public.recovery_cases(organization_id, id, borrower_id)
    ON DELETE CASCADE,
  ADD CONSTRAINT fk_voice_org_uploaded_by
    FOREIGN KEY (organization_id, uploaded_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL;

-- ai_recommendations -> case, voice_note & reviewed_by in same organization
ALTER TABLE public.ai_recommendations
  ADD CONSTRAINT fk_ai_org_case
    FOREIGN KEY (organization_id, case_id)
    REFERENCES public.recovery_cases(organization_id, id)
    ON DELETE CASCADE,
  ADD CONSTRAINT fk_ai_org_voice
    FOREIGN KEY (organization_id, voice_note_id)
    REFERENCES public.voice_notes(organization_id, id)
    ON DELETE SET NULL,
  ADD CONSTRAINT fk_ai_org_reviewed_by
    FOREIGN KEY (organization_id, reviewed_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL;

-- grievances -> case, borrower, organization, raised_by & resolved_by must match
ALTER TABLE public.grievances
  ADD CONSTRAINT fk_grievances_org_case_borrower
    FOREIGN KEY (organization_id, case_id, borrower_id)
    REFERENCES public.recovery_cases(organization_id, id, borrower_id)
    ON DELETE CASCADE,
  ADD CONSTRAINT fk_grievances_org_raised_by
    FOREIGN KEY (organization_id, raised_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL,
  ADD CONSTRAINT fk_grievances_org_resolved_by
    FOREIGN KEY (organization_id, resolved_by)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL;

-- notifications -> case, recipient_profile & recipient_borrower in same organization
ALTER TABLE public.notifications
  ADD CONSTRAINT fk_notifications_org_case
    FOREIGN KEY (organization_id, case_id)
    REFERENCES public.recovery_cases(organization_id, id)
    ON DELETE SET NULL,
  ADD CONSTRAINT fk_notifications_org_profile
    FOREIGN KEY (organization_id, recipient_profile_id)
    REFERENCES public.profiles(organization_id, id)
    ON DELETE SET NULL,
  ADD CONSTRAINT fk_notifications_org_borrower
    FOREIGN KEY (organization_id, recipient_borrower_id)
    REFERENCES public.borrowers(organization_id, id)
    ON DELETE SET NULL;

-- ============================================================================
-- 3. Strengthen Borrower Payment Insertion Policy
-- ============================================================================
DROP POLICY IF EXISTS payments_borrower_initiate_own ON public.payments;
CREATE POLICY payments_borrower_initiate_own
  ON public.payments FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND borrower_id = public.current_borrower_id()
    AND payment_status = 'initiated'
    AND verified_by_gateway = FALSE
    AND paid_at IS NULL
    AND gateway_reference IS NULL
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = payments.case_id
        AND rc.borrower_id = public.current_borrower_id()
        AND rc.organization_id = public.current_user_org_id()
    )
  );

-- ============================================================================
-- 4. Strengthen Borrower-Created Records (promise_to_pay, grievances, voice_notes)
-- ============================================================================
DROP POLICY IF EXISTS ptp_borrower_insert_own ON public.promise_to_pay;
CREATE POLICY ptp_borrower_insert_own
  ON public.promise_to_pay FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND borrower_id = public.current_borrower_id()
    AND status = 'active'
    AND (created_by IS NULL OR created_by = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = promise_to_pay.case_id
        AND rc.borrower_id = public.current_borrower_id()
        AND rc.organization_id = public.current_user_org_id()
    )
  );

DROP POLICY IF EXISTS grievances_borrower_insert_own ON public.grievances;
CREATE POLICY grievances_borrower_insert_own
  ON public.grievances FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND borrower_id = public.current_borrower_id()
    AND status = 'open'
    AND (raised_by IS NULL OR raised_by = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = grievances.case_id
        AND rc.borrower_id = public.current_borrower_id()
        AND rc.organization_id = public.current_user_org_id()
    )
  );

DROP POLICY IF EXISTS voice_notes_borrower_insert_own ON public.voice_notes;
CREATE POLICY voice_notes_borrower_insert_own
  ON public.voice_notes FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND borrower_id = public.current_borrower_id()
    AND analysis_status = 'pending'
    AND (uploaded_by IS NULL OR uploaded_by = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = voice_notes.case_id
        AND rc.borrower_id = public.current_borrower_id()
        AND rc.organization_id = public.current_user_org_id()
    )
  );

-- ============================================================================
-- 5. Audit Log Integrity & Immutability
-- ============================================================================
CREATE OR REPLACE FUNCTION public.enforce_audit_log_actor()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_org_id UUID;
  v_role TEXT;
BEGIN
  IF auth.uid() IS NOT NULL THEN
    v_org_id := public.current_user_org_id();
    v_role := public.current_user_role();

    IF v_org_id IS NULL OR v_role IS NULL THEN
      RAISE EXCEPTION 'Unauthorized: active user profile required to write audit logs';
    END IF;

    NEW.actor_id := auth.uid();
    NEW.actor_role := v_role;
    NEW.organization_id := v_org_id;
  END IF;

  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_audit_logs_enforce_actor
  BEFORE INSERT ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.enforce_audit_log_actor();

CREATE OR REPLACE FUNCTION public.prevent_audit_log_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  RAISE EXCEPTION 'Audit logs are immutable and cannot be updated or deleted';
END;
$$;

CREATE TRIGGER trg_audit_logs_immutable
  BEFORE UPDATE OR DELETE ON public.audit_logs
  FOR EACH ROW EXECUTE FUNCTION public.prevent_audit_log_mutation();

DROP POLICY IF EXISTS audit_logs_org_insert ON public.audit_logs;
CREATE POLICY audit_logs_org_insert
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND (actor_id IS NULL OR actor_id = auth.uid())
  );

