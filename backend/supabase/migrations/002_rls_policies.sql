-- ResolveIQ Row Level Security (RLS) Policies & Privilege Protection
-- Migration: 002_rls_policies.sql

-- ============================================================================
-- Helper Functions (SECURITY DEFINER with pinned search_path)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.current_user_org_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT organization_id
  FROM public.profiles
  WHERE id = auth.uid() AND account_status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role
  FROM public.profiles
  WHERE id = auth.uid() AND account_status = 'active'
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_agent_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.agents
  WHERE profile_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.current_borrower_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT id
  FROM public.borrowers
  WHERE user_id = auth.uid()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_org_manager_or_admin(target_org_id UUID)
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.profiles
    WHERE id = auth.uid()
      AND organization_id = target_org_id
      AND account_status = 'active'
      AND role IN ('admin', 'manager')
  );
$$;

-- Prevent authenticated users from escalating their own role, org, or status
CREATE OR REPLACE FUNCTION public.prevent_profile_privilege_escalation()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.current_user_role() <> 'admin' THEN
    IF NEW.role IS DISTINCT FROM OLD.role
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.account_status IS DISTINCT FROM OLD.account_status THEN
      RAISE EXCEPTION 'Unauthorized: cannot modify role, organization, or account status';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

CREATE TRIGGER trg_profiles_prevent_privilege_escalation
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_profile_privilege_escalation();

-- ============================================================================
-- Enable RLS on ALL application tables
-- ============================================================================
ALTER TABLE public.organizations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.borrowers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promise_to_pay ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_interactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compliance_alerts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.voice_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_recommendations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grievances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

-- ============================================================================
-- 1. Organizations
-- ============================================================================
CREATE POLICY organizations_select_own
  ON public.organizations FOR SELECT
  TO authenticated
  USING (id = public.current_user_org_id());

-- ============================================================================
-- 2. Profiles
-- ============================================================================
CREATE POLICY profiles_select_self_or_manager
  ON public.profiles FOR SELECT
  TO authenticated
  USING (
    id = auth.uid()
    OR public.is_org_manager_or_admin(organization_id)
  );

CREATE POLICY profiles_update_self
  ON public.profiles FOR UPDATE
  TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid());

CREATE POLICY profiles_admin_manage_org
  ON public.profiles FOR ALL
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND public.current_user_role() = 'admin'
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND public.current_user_role() = 'admin'
  );

-- ============================================================================
-- 3. Borrowers
-- ============================================================================
CREATE POLICY borrowers_manager_admin_all
  ON public.borrowers FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY borrowers_agent_select_assigned
  ON public.borrowers FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND public.current_user_role() = 'agent'
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.borrower_id = borrowers.id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

CREATE POLICY borrowers_self_select
  ON public.borrowers FOR SELECT
  TO authenticated
  USING (user_id = auth.uid());

-- ============================================================================
-- 4. Agents
-- ============================================================================
CREATE POLICY agents_manager_admin_all
  ON public.agents FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY agents_self_select_and_status
  ON public.agents FOR SELECT
  TO authenticated
  USING (profile_id = auth.uid());

CREATE POLICY agents_self_update_availability
  ON public.agents FOR UPDATE
  TO authenticated
  USING (profile_id = auth.uid())
  WITH CHECK (profile_id = auth.uid());

-- ============================================================================
-- 5. Recovery Cases
-- ============================================================================
CREATE POLICY cases_manager_admin_all
  ON public.recovery_cases FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY cases_agent_select_assigned
  ON public.recovery_cases FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND assigned_agent_id = public.current_agent_id()
  );

CREATE POLICY cases_agent_update_assigned
  ON public.recovery_cases FOR UPDATE
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND assigned_agent_id = public.current_agent_id()
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND assigned_agent_id = public.current_agent_id()
  );

CREATE POLICY cases_borrower_select_own
  ON public.recovery_cases FOR SELECT
  TO authenticated
  USING (borrower_id = public.current_borrower_id());

-- ============================================================================
-- 6. Case Assignments (History preserved)
-- ============================================================================
CREATE POLICY assignments_manager_admin_all
  ON public.case_assignments FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY assignments_agent_select_own
  ON public.case_assignments FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND agent_id = public.current_agent_id()
  );

-- ============================================================================
-- 7. Payments (Borrowers can only initiate unverified payments)
-- ============================================================================
CREATE POLICY payments_manager_admin_all
  ON public.payments FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY payments_agent_select_assigned
  ON public.payments FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = payments.case_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

CREATE POLICY payments_borrower_select_own
  ON public.payments FOR SELECT
  TO authenticated
  USING (borrower_id = public.current_borrower_id());

CREATE POLICY payments_borrower_initiate_own
  ON public.payments FOR INSERT
  TO authenticated
  WITH CHECK (
    borrower_id = public.current_borrower_id()
    AND payment_status = 'initiated'
    AND verified_by_gateway = FALSE
  );

-- ============================================================================
-- 8. Promise-to-Pay
-- ============================================================================
CREATE POLICY ptp_manager_admin_all
  ON public.promise_to_pay FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY ptp_agent_manage_assigned
  ON public.promise_to_pay FOR ALL
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = promise_to_pay.case_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  )
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = promise_to_pay.case_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

CREATE POLICY ptp_borrower_select_insert_own
  ON public.promise_to_pay FOR SELECT
  TO authenticated
  USING (borrower_id = public.current_borrower_id());

CREATE POLICY ptp_borrower_insert_own
  ON public.promise_to_pay FOR INSERT
  TO authenticated
  WITH CHECK (
    borrower_id = public.current_borrower_id()
    AND status = 'active'
  );

-- ============================================================================
-- 9. Case Interactions (Append-only for agents/managers)
-- ============================================================================
CREATE POLICY interactions_manager_admin_select_insert
  ON public.case_interactions FOR SELECT
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id));

CREATE POLICY interactions_manager_admin_insert
  ON public.case_interactions FOR INSERT
  TO authenticated
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY interactions_agent_select_assigned
  ON public.case_interactions FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = case_interactions.case_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

CREATE POLICY interactions_agent_insert_assigned
  ON public.case_interactions FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND actor_id = auth.uid()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = case_interactions.case_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

-- ============================================================================
-- 10. Compliance Alerts
-- ============================================================================
CREATE POLICY compliance_manager_admin_all
  ON public.compliance_alerts FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY compliance_agent_select_own
  ON public.compliance_alerts FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND agent_id = public.current_agent_id()
  );

-- ============================================================================
-- 11. Audit Logs (Immutable: SELECT + INSERT only, no UPDATE/DELETE)
-- ============================================================================
CREATE POLICY audit_logs_manager_admin_select
  ON public.audit_logs FOR SELECT
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id));

CREATE POLICY audit_logs_org_insert
  ON public.audit_logs FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND actor_id = auth.uid()
  );

-- ============================================================================
-- 12. Voice Notes
-- ============================================================================
CREATE POLICY voice_notes_manager_admin_all
  ON public.voice_notes FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY voice_notes_agent_select_assigned
  ON public.voice_notes FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = voice_notes.case_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

CREATE POLICY voice_notes_borrower_own
  ON public.voice_notes FOR SELECT
  TO authenticated
  USING (borrower_id = public.current_borrower_id());

CREATE POLICY voice_notes_borrower_insert_own
  ON public.voice_notes FOR INSERT
  TO authenticated
  WITH CHECK (borrower_id = public.current_borrower_id());

-- ============================================================================
-- 13. AI Recommendations
-- ============================================================================
CREATE POLICY ai_recommendations_manager_admin_all
  ON public.ai_recommendations FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY ai_recommendations_agent_select_assigned
  ON public.ai_recommendations FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = ai_recommendations.case_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

-- ============================================================================
-- 14. Grievances & Disputes
-- ============================================================================
CREATE POLICY grievances_manager_admin_all
  ON public.grievances FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY grievances_agent_select_insert_assigned
  ON public.grievances FOR SELECT
  TO authenticated
  USING (
    organization_id = public.current_user_org_id()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = grievances.case_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

CREATE POLICY grievances_agent_insert_assigned
  ON public.grievances FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = grievances.case_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

CREATE POLICY grievances_borrower_select_own
  ON public.grievances FOR SELECT
  TO authenticated
  USING (borrower_id = public.current_borrower_id());

CREATE POLICY grievances_borrower_insert_own
  ON public.grievances FOR INSERT
  TO authenticated
  WITH CHECK (
    borrower_id = public.current_borrower_id()
    AND status = 'open'
  );

-- ============================================================================
-- 15. Notifications
-- ============================================================================
CREATE POLICY notifications_manager_admin_all
  ON public.notifications FOR ALL
  TO authenticated
  USING (public.is_org_manager_or_admin(organization_id))
  WITH CHECK (public.is_org_manager_or_admin(organization_id));

CREATE POLICY notifications_recipient_select_own
  ON public.notifications FOR SELECT
  TO authenticated
  USING (
    recipient_profile_id = auth.uid()
    OR recipient_borrower_id = public.current_borrower_id()
  );

