-- ResolveIQ Initial Database Schema (Supabase PostgreSQL)
-- Migration: 001_initial_schema.sql

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Shared updated_at trigger function
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- ============================================================================
-- 1. Organizations (Multi-tenant isolation)
-- ============================================================================
CREATE TABLE public.organizations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'inactive', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TRIGGER trg_organizations_updated_at
  BEFORE UPDATE ON public.organizations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 2. User Profiles & Roles (Linked to Supabase Auth)
-- ============================================================================
CREATE TABLE public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  role TEXT NOT NULL CHECK (role IN ('admin', 'manager', 'agent', 'borrower')),
  account_status TEXT NOT NULL DEFAULT 'active' CHECK (account_status IN ('active', 'inactive', 'suspended')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, email)
);

CREATE INDEX idx_profiles_org_role ON public.profiles(organization_id, role);

CREATE TRIGGER trg_profiles_updated_at
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 3. Borrowers
-- ============================================================================
CREATE TABLE public.borrowers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  user_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  external_borrower_ref TEXT NOT NULL,
  full_name TEXT NOT NULL,
  email TEXT,
  phone TEXT NOT NULL,
  address_line TEXT,
  city TEXT NOT NULL,
  state TEXT NOT NULL,
  postal_code TEXT,
  preferred_language TEXT NOT NULL DEFAULT 'Hindi' CHECK (preferred_language IN ('Hindi', 'English', 'Marathi', 'Gujarati', 'Tamil', 'Telugu', 'Kannada', 'Bengali')),
  borrower_status TEXT NOT NULL DEFAULT 'active' CHECK (borrower_status IN ('active', 'resolved', 'disputed', 'inactive')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, external_borrower_ref)
);

CREATE INDEX idx_borrowers_org_city ON public.borrowers(organization_id, city, state);
CREATE INDEX idx_borrowers_user_id ON public.borrowers(user_id);

CREATE TRIGGER trg_borrowers_updated_at
  BEFORE UPDATE ON public.borrowers
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 4. Agents
-- ============================================================================
CREATE TABLE public.agents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  profile_id UUID NOT NULL UNIQUE REFERENCES public.profiles(id) ON DELETE CASCADE,
  employee_code TEXT NOT NULL,
  availability_status TEXT NOT NULL DEFAULT 'available' CHECK (availability_status IN ('available', 'busy', 'offline', 'on_leave')),
  max_active_cases INTEGER NOT NULL DEFAULT 25 CHECK (max_active_cases > 0),
  current_workload INTEGER NOT NULL DEFAULT 0 CHECK (current_workload >= 0),
  region_city TEXT,
  region_state TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, employee_code)
);

CREATE INDEX idx_agents_org_availability ON public.agents(organization_id, availability_status);

CREATE TRIGGER trg_agents_updated_at
  BEFORE UPDATE ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 5. Recovery Cases
-- ============================================================================
CREATE TABLE public.recovery_cases (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_reference TEXT NOT NULL,
  loan_account_number TEXT NOT NULL,
  borrower_id UUID NOT NULL REFERENCES public.borrowers(id) ON DELETE RESTRICT,
  assigned_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  outstanding_amount NUMERIC(14, 2) NOT NULL CHECK (outstanding_amount >= 0),
  due_amount NUMERIC(14, 2) NOT NULL CHECK (due_amount >= 0),
  overdue_days INTEGER NOT NULL DEFAULT 0 CHECK (overdue_days >= 0),
  case_status TEXT NOT NULL DEFAULT 'new' CHECK (case_status IN ('new', 'assigned', 'contacted', 'follow_up', 'promise_to_pay', 'escalated', 'disputed', 'resolved', 'closed')),
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  risk_score INTEGER NOT NULL DEFAULT 50 CHECK (risk_score BETWEEN 0 AND 100),
  recovery_channel TEXT NOT NULL DEFAULT 'digital' CHECK (recovery_channel IN ('digital', 'field', 'hybrid')),
  case_created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_action_at TIMESTAMPTZ,
  next_followup_at TIMESTAMPTZ,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (organization_id, case_reference)
);

-- Prevent duplicate active cases for the same loan account within an organization
CREATE UNIQUE INDEX idx_unique_active_loan_case
  ON public.recovery_cases(organization_id, loan_account_number)
  WHERE case_status NOT IN ('resolved', 'closed');

CREATE INDEX idx_cases_org_status_priority ON public.recovery_cases(organization_id, case_status, priority);
CREATE INDEX idx_cases_borrower_id ON public.recovery_cases(borrower_id);
CREATE INDEX idx_cases_assigned_agent ON public.recovery_cases(assigned_agent_id);
CREATE INDEX idx_cases_next_followup ON public.recovery_cases(next_followup_at);

CREATE TRIGGER trg_recovery_cases_updated_at
  BEFORE UPDATE ON public.recovery_cases
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 6. Case Assignment History
-- ============================================================================
CREATE TABLE public.case_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL REFERENCES public.recovery_cases(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE RESTRICT,
  assigned_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  assignment_status TEXT NOT NULL DEFAULT 'active' CHECK (assignment_status IN ('active', 'reassigned', 'completed', 'unassigned')),
  reason TEXT,
  assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX idx_unique_active_case_assignment
  ON public.case_assignments(case_id)
  WHERE assignment_status = 'active';

CREATE INDEX idx_case_assignments_agent ON public.case_assignments(agent_id, assignment_status);

-- ============================================================================
-- 7. Payments (Gateway-verified confirmation only)
-- ============================================================================
CREATE TABLE public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL REFERENCES public.recovery_cases(id) ON DELETE RESTRICT,
  borrower_id UUID NOT NULL REFERENCES public.borrowers(id) ON DELETE RESTRICT,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount > 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  payment_method TEXT NOT NULL CHECK (payment_method IN ('upi', 'card', 'netbanking', 'cash', 'bank_transfer', 'other')),
  transaction_reference TEXT NOT NULL UNIQUE,
  gateway_reference TEXT,
  payment_status TEXT NOT NULL DEFAULT 'initiated' CHECK (payment_status IN ('initiated', 'pending_verification', 'confirmed', 'failed', 'refunded')),
  verified_by_gateway BOOLEAN NOT NULL DEFAULT FALSE,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_payments_case_status ON public.payments(case_id, payment_status);
CREATE INDEX idx_payments_borrower ON public.payments(borrower_id);

CREATE TRIGGER trg_payments_updated_at
  BEFORE UPDATE ON public.payments
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 8. Promise-to-Pay Records
-- ============================================================================
CREATE TABLE public.promise_to_pay (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL REFERENCES public.recovery_cases(id) ON DELETE CASCADE,
  borrower_id UUID NOT NULL REFERENCES public.borrowers(id) ON DELETE RESTRICT,
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  promised_amount NUMERIC(14, 2) NOT NULL CHECK (promised_amount > 0),
  promised_date DATE NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'fulfilled', 'missed', 'cancelled')),
  fulfilled_at TIMESTAMPTZ,
  missed_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ptp_case_status_date ON public.promise_to_pay(case_id, status, promised_date);

CREATE TRIGGER trg_promise_to_pay_updated_at
  BEFORE UPDATE ON public.promise_to_pay
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 9. Interactions & Activity History (Append-only)
-- ============================================================================
CREATE TABLE public.case_interactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL REFERENCES public.recovery_cases(id) ON DELETE CASCADE,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  interaction_type TEXT NOT NULL CHECK (interaction_type IN ('call', 'visit', 'whatsapp', 'sms', 'email', 'callback_scheduled', 'note', 'status_change')),
  channel TEXT NOT NULL CHECK (channel IN ('field', 'phone', 'whatsapp', 'sms', 'email', 'portal', 'system')),
  outcome TEXT,
  notes TEXT,
  gps_latitude NUMERIC(9, 6),
  gps_longitude NUMERIC(9, 6),
  interaction_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_interactions_case_time ON public.case_interactions(case_id, interaction_at DESC);

-- ============================================================================
-- 10. Compliance Alerts
-- ============================================================================
CREATE TABLE public.compliance_alerts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_id UUID REFERENCES public.recovery_cases(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  alert_type TEXT NOT NULL,
  severity TEXT NOT NULL CHECK (severity IN ('low', 'medium', 'high', 'critical')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'resolved', 'dismissed')),
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolution_notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  resolved_at TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_compliance_alerts_org_status ON public.compliance_alerts(organization_id, status, severity);

CREATE TRIGGER trg_compliance_alerts_updated_at
  BEFORE UPDATE ON public.compliance_alerts
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 11. Audit Logs (Immutable trail)
-- ============================================================================
CREATE TABLE public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  actor_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  actor_role TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id UUID,
  old_values JSONB,
  new_values JSONB,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_audit_logs_org_time ON public.audit_logs(organization_id, created_at DESC);
CREATE INDEX idx_audit_logs_entity ON public.audit_logs(entity_type, entity_id);

-- ============================================================================
-- 12. Voice Intelligence (Audio stored in Supabase Storage)
-- ============================================================================
CREATE TABLE public.voice_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL REFERENCES public.recovery_cases(id) ON DELETE CASCADE,
  borrower_id UUID NOT NULL REFERENCES public.borrowers(id) ON DELETE RESTRICT,
  uploaded_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  storage_bucket TEXT NOT NULL DEFAULT 'voice-notes',
  storage_path TEXT NOT NULL,
  language_detected TEXT,
  transcription TEXT,
  extracted_reason TEXT,
  sentiment TEXT,
  classification_confidence NUMERIC(5, 4) CHECK (classification_confidence BETWEEN 0 AND 1),
  analysis_status TEXT NOT NULL DEFAULT 'pending' CHECK (analysis_status IN ('pending', 'processing', 'completed', 'failed')),
  processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_voice_notes_case_status ON public.voice_notes(case_id, analysis_status);

CREATE TRIGGER trg_voice_notes_updated_at
  BEFORE UPDATE ON public.voice_notes
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 13. Borrower Situation & AI Recommendations (Explainable & Compliance-gated)
-- ============================================================================
CREATE TABLE public.ai_recommendations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL REFERENCES public.recovery_cases(id) ON DELETE CASCADE,
  voice_note_id UUID REFERENCES public.voice_notes(id) ON DELETE SET NULL,
  situation_classification TEXT NOT NULL,
  extracted_reason TEXT,
  recommended_action TEXT NOT NULL,
  explanation TEXT NOT NULL,
  model_provider TEXT,
  model_name TEXT,
  confidence NUMERIC(5, 4) CHECK (confidence BETWEEN 0 AND 1),
  compliance_checked BOOLEAN NOT NULL DEFAULT FALSE,
  compliance_blocked BOOLEAN NOT NULL DEFAULT FALSE,
  compliance_block_reason TEXT,
  recommendation_status TEXT NOT NULL DEFAULT 'pending_review' CHECK (recommendation_status IN ('pending_review', 'approved', 'rejected', 'executed', 'blocked_by_compliance')),
  reviewed_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  reviewed_at TIMESTAMPTZ,
  metadata JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_ai_recommendations_case_status ON public.ai_recommendations(case_id, recommendation_status);

CREATE TRIGGER trg_ai_recommendations_updated_at
  BEFORE UPDATE ON public.ai_recommendations
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 14. Grievances & Disputes
-- ============================================================================
CREATE TABLE public.grievances (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_id UUID NOT NULL REFERENCES public.recovery_cases(id) ON DELETE CASCADE,
  borrower_id UUID NOT NULL REFERENCES public.borrowers(id) ON DELETE RESTRICT,
  raised_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  category TEXT NOT NULL CHECK (category IN ('balance_dispute', 'harassment_complaint', 'payment_not_reflected', 'incorrect_contact_timing', 'other')),
  description TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'rejected')),
  resolution_notes TEXT,
  resolved_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  resolved_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_grievances_case_status ON public.grievances(case_id, status);

CREATE TRIGGER trg_grievances_updated_at
  BEFORE UPDATE ON public.grievances
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- ============================================================================
-- 15. Notifications
-- ============================================================================
CREATE TABLE public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id UUID NOT NULL REFERENCES public.organizations(id) ON DELETE RESTRICT,
  case_id UUID REFERENCES public.recovery_cases(id) ON DELETE SET NULL,
  recipient_profile_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  recipient_borrower_id UUID REFERENCES public.borrowers(id) ON DELETE SET NULL,
  channel TEXT NOT NULL CHECK (channel IN ('sms', 'whatsapp', 'email', 'in_app', 'push')),
  notification_type TEXT NOT NULL,
  message_body TEXT NOT NULL,
  template_ref TEXT,
  delivery_status TEXT NOT NULL DEFAULT 'queued' CHECK (delivery_status IN ('queued', 'sent', 'delivered', 'failed')),
  provider_reference TEXT,
  error_message TEXT,
  sent_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX idx_notifications_org_status ON public.notifications(organization_id, delivery_status);

CREATE TRIGGER trg_notifications_updated_at
  BEFORE UPDATE ON public.notifications
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

