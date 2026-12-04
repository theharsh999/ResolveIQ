-- ResolveIQ Development Seed Data (Fictional / Non-PII)
-- Run manually in Supabase SQL Editor for development/demo environments only.
-- Never run seed data automatically in production migrations.

BEGIN;

-- 1. Organization
INSERT INTO public.organizations (id, name, slug, status)
VALUES (
  '11111111-1111-4111-8111-111111111111',
  'ResolveIQ Demo Finance',
  'resolveiq-demo',
  'active'
)
ON CONFLICT (slug) DO NOTHING;

-- 2. Borrowers (Fictional sample records; user_id left NULL until linked to Supabase Auth)
INSERT INTO public.borrowers (
  id, organization_id, external_borrower_ref, full_name, email, phone,
  address_line, city, state, postal_code, preferred_language, borrower_status
)
VALUES
  ('22222222-2222-4222-8222-222222222001', '11111111-1111-4111-8111-111111111111', 'BR-1042', 'Rohan Sharma', 'rohan.sharma@example.com', '+91-9000000001', '14 Link Road, Andheri West', 'Mumbai', 'Maharashtra', '400053', 'Hindi', 'active'),
  ('22222222-2222-4222-8222-222222222002', '11111111-1111-4111-8111-111111111111', 'BR-1088', 'Neha Patil', 'neha.patil@example.com', '+91-9000000002', '22 FC Road, Shivajinagar', 'Pune', 'Maharashtra', '411004', 'Marathi', 'active'),
  ('22222222-2222-4222-8222-222222222003', '11111111-1111-4111-8111-111111111111', 'BR-1120', 'Amit Kulkarni', 'amit.kulkarni@example.com', '+91-9000000003', '8 Civil Lines', 'Nagpur', 'Maharashtra', '440001', 'Marathi', 'disputed'),
  ('22222222-2222-4222-8222-222222222004', '11111111-1111-4111-8111-111111111111', 'BR-1156', 'Sana Khan', 'sana.khan@example.com', '+91-9000000004', '5 Bandra Kurla Complex', 'Mumbai', 'Maharashtra', '400051', 'Hindi', 'active'),
  ('22222222-2222-4222-8222-222222222005', '11111111-1111-4111-8111-111111111111', 'BR-1172', 'Vikram Desai', 'vikram.desai@example.com', '+91-9000000005', '101 Ring Road', 'Surat', 'Gujarat', '395002', 'Gujarati', 'active'),
  ('22222222-2222-4222-8222-222222222006', '11111111-1111-4111-8111-111111111111', 'BR-1191', 'Ananya Iyer', 'ananya.iyer@example.com', '+91-9000000006', '42 Indiranagar 100ft Rd', 'Bengaluru', 'Karnataka', '560038', 'English', 'active'),
  ('22222222-2222-4222-8222-222222222007', '11111111-1111-4111-8111-111111111111', 'BR-1212', 'Dev Malhotra', 'dev.malhotra@example.com', '+91-9000000007', '19 Connaught Place', 'Delhi', 'Delhi', '110001', 'Hindi', 'active'),
  ('22222222-2222-4222-8222-222222222008', '11111111-1111-4111-8111-111111111111', 'BR-1235', 'Meera Joshi', 'meera.joshi@example.com', '+91-9000000008', '7 Kothrud Main Road', 'Pune', 'Maharashtra', '411038', 'Marathi', 'active')
ON CONFLICT (organization_id, external_borrower_ref) DO NOTHING;

-- 3. Recovery Cases
INSERT INTO public.recovery_cases (
  id, organization_id, case_reference, loan_account_number, borrower_id,
  outstanding_amount, due_amount, overdue_days, case_status, priority,
  risk_score, recovery_channel, last_action_at, next_followup_at, notes
)
VALUES
  ('33333333-3333-4333-8333-333333333001', '11111111-1111-4111-8111-111111111111', 'LN-2026-1042', 'LOAN-IND-1042', '22222222-2222-4222-8222-222222222001', 45000.00, 15000.00, 18, 'follow_up', 'high', 82, 'hybrid', NOW() - INTERVAL '1 day', NOW() + INTERVAL '4 hours', 'Borrower reported salary payment delay and requested callback after 6 PM.'),
  ('33333333-3333-4333-8333-333333333002', '11111111-1111-4111-8111-111111111111', 'LN-2026-1088', 'LOAN-IND-1088', '22222222-2222-4222-8222-222222222002', 22500.00, 11250.00, 7, 'promise_to_pay', 'medium', 57, 'digital', NOW() - INTERVAL '6 hours', NOW() + INTERVAL '1 day', 'Promised partial payment via UPI.'),
  ('33333333-3333-4333-8333-333333333003', '11111111-1111-4111-8111-111111111111', 'LN-2026-1120', 'LOAN-IND-1120', '22222222-2222-4222-8222-222222222003', 78000.00, 39000.00, 42, 'escalated', 'critical', 96, 'field', NOW() - INTERVAL '2 days', NOW() + INTERVAL '2 hours', 'Balance disputed; escalated for compliance review.'),
  ('33333333-3333-4333-8333-333333333004', '11111111-1111-4111-8111-111111111111', 'LN-2026-1156', 'LOAN-IND-1156', '22222222-2222-4222-8222-222222222004', 15000.00, 5000.00, 5, 'contacted', 'low', 24, 'digital', NOW() - INTERVAL '1 day', NOW() + INTERVAL '4 days', 'WhatsApp reminder delivered.'),
  ('33333333-3333-4333-8333-333333333005', '11111111-1111-4111-8111-111111111111', 'LN-2026-1172', 'LOAN-IND-1172', '22222222-2222-4222-8222-222222222005', 38400.00, 12800.00, 13, 'follow_up', 'medium', 62, 'hybrid', NOW() - INTERVAL '2 days', NOW() + INTERVAL '2 days', 'Scheduled digital follow-up.'),
  ('33333333-3333-4333-8333-333333333006', '11111111-1111-4111-8111-111111111111', 'LN-2026-1191', 'LOAN-IND-1191', '22222222-2222-4222-8222-222222222006', 12800.00, 6400.00, 4, 'contacted', 'low', 22, 'digital', NOW() - INTERVAL '12 hours', NOW() + INTERVAL '3 days', 'Initial email and SMS sent.'),
  ('33333333-3333-4333-8333-333333333007', '11111111-1111-4111-8111-111111111111', 'LN-2026-1212', 'LOAN-IND-1212', '22222222-2222-4222-8222-222222222007', 53200.00, 26600.00, 22, 'promise_to_pay', 'high', 84, 'field', NOW() - INTERVAL '1 day', NOW() + INTERVAL '1 day', 'Borrower committed to pay next installment.'),
  ('33333333-3333-4333-8333-333333333008', '11111111-1111-4111-8111-111111111111', 'LN-2026-1235', 'LOAN-IND-1235', '22222222-2222-4222-8222-222222222008', 19500.00, 6500.00, 8, 'follow_up', 'medium', 51, 'digital', NOW() - INTERVAL '3 days', NOW() + INTERVAL '5 days', 'Awaiting callback confirmation.')
ON CONFLICT (organization_id, case_reference) DO NOTHING;

-- 4. Simulated Payments (Never mark seed rows as gateway-verified)
INSERT INTO public.payments (
  id, organization_id, case_id, borrower_id, amount, payment_method,
  transaction_reference, gateway_reference, payment_status, verified_by_gateway, paid_at
)
VALUES
  ('44444444-4444-4444-8444-444444444001', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333001', '22222222-2222-4222-8222-222222222001', 12500.00, 'upi', 'SIMULATED-TXN-2026-0001', NULL, 'pending_verification', FALSE, NULL),
  ('44444444-4444-4444-8444-444444444002', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333002', '22222222-2222-4222-8222-222222222002', 22500.00, 'upi', 'SIMULATED-TXN-2026-0002', NULL, 'initiated', FALSE, NULL)
ON CONFLICT (transaction_reference) DO NOTHING;

-- 5. Promise-to-Pay Records
INSERT INTO public.promise_to_pay (
  id, organization_id, case_id, borrower_id, promised_amount, promised_date, status
)
VALUES
  ('55555555-5555-4555-8555-555555555001', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333002', '22222222-2222-4222-8222-222222222002', 22500.00, CURRENT_DATE + 1, 'active'),
  ('55555555-5555-4555-8555-555555555002', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333007', '22222222-2222-4222-8222-222222222007', 26600.00, CURRENT_DATE + 3, 'active')
ON CONFLICT (id) DO NOTHING;

-- 6. Case Interactions
INSERT INTO public.case_interactions (
  id, organization_id, case_id, interaction_type, channel, outcome, notes, interaction_at
)
VALUES
  ('66666666-6666-4666-8666-666666666001', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333001', 'call', 'phone', 'callback_requested', 'Borrower reported salary delay and requested callback after 6 PM.', NOW() - INTERVAL '1 day'),
  ('66666666-6666-4666-8666-666666666002', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333002', 'whatsapp', 'whatsapp', 'promise_recorded', 'Borrower confirmed UPI payment plan for tomorrow.', NOW() - INTERVAL '6 hours'),
  ('66666666-6666-4666-8666-666666666003', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333003', 'status_change', 'system', 'escalated', 'Case escalated due to disputed statement balance.', NOW() - INTERVAL '2 days')
ON CONFLICT (id) DO NOTHING;

-- 7. Compliance Alerts
INSERT INTO public.compliance_alerts (
  id, organization_id, case_id, alert_type, severity, description, status
)
VALUES
  ('77777777-7777-4777-8777-777777777001', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333001', 'Overdue follow-up', 'medium', 'Follow-up SLA threshold exceeded by 4 hours.', 'open'),
  ('77777777-7777-4777-8777-777777777002', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333002', 'Contact timing violation', 'high', 'Outreach attempted near restricted evening window.', 'open'),
  ('77777777-7777-4777-8777-777777777003', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333003', 'Grievance case', 'high', 'Active balance dispute requires compliance sign-off before outreach.', 'in_review')
ON CONFLICT (id) DO NOTHING;

-- 8. Voice Notes & AI Recommendations
INSERT INTO public.voice_notes (
  id, organization_id, case_id, borrower_id, storage_path, language_detected,
  transcription, extracted_reason, sentiment, classification_confidence, analysis_status, processed_at
)
VALUES
  ('88888888-8888-4888-8888-888888888001', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333001', '22222222-2222-4222-8222-222222222001', 'demo/LN-2026-1042-sample.wav', 'English', 'Sir, my salary has been delayed this month. I will be able to make the payment next week. Please call me after 6 PM.', 'Salary Delay', 'Concerned', 0.8900, 'completed', NOW() - INTERVAL '1 day')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.ai_recommendations (
  id, organization_id, case_id, voice_note_id, situation_classification, extracted_reason,
  recommended_action, explanation, model_provider, model_name, confidence,
  compliance_checked, compliance_blocked, recommendation_status
)
VALUES
  ('99999999-9999-4999-8999-999999999001', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333001', '88888888-8888-4888-8888-888888888001', 'Temporary Cash-Flow Delay', 'Salary Delay', 'Offer a flexible repayment discussion and schedule a callback after 6 PM.', 'Borrower expressed willingness to pay next week once salary is credited; evening callback respects preferred contact window.', 'demo-heuristic', 'resolveiq-nba-v1', 0.8900, TRUE, FALSE, 'pending_review')
ON CONFLICT (id) DO NOTHING;

-- 9. Grievances
INSERT INTO public.grievances (
  id, organization_id, case_id, borrower_id, category, description, status
)
VALUES
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaa001', '11111111-1111-4111-8111-111111111111', '33333333-3333-4333-8333-333333333003', '22222222-2222-4222-8222-222222222003', 'balance_dispute', 'Borrower disputes late fee calculation on statement.', 'investigating')
ON CONFLICT (id) DO NOTHING;

-- 10. Audit Logs
INSERT INTO public.audit_logs (
  id, organization_id, actor_role, action, entity_type, entity_id, metadata
)
VALUES
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbb001', '11111111-1111-4111-8111-111111111111', 'system', 'SEED_INITIALIZED', 'organization', '11111111-1111-4111-8111-111111111111', '{"source": "001_dev_seed.sql"}'::jsonb)
ON CONFLICT (id) DO NOTHING;

COMMIT;

-- ============================================================================
-- Creating Demo Auth Users & Profiles (Phase 4+ / Supabase Auth)
-- ============================================================================
-- Because public.profiles.id references auth.users(id), create demo users via
-- Supabase Dashboard (Authentication -> Users) or the Supabase Admin Auth API
-- on the backend, then insert matching rows into public.profiles (and
-- public.agents for field agents, or set public.borrowers.user_id for
-- borrower self-service accounts) under organization
-- '11111111-1111-4111-8111-111111111111':
--
-- Example (after creating users in Supabase Auth and replacing UUIDs):
--   INSERT INTO public.profiles (id, organization_id, full_name, email, role)
--   VALUES
--     ('<MANAGER_AUTH_UID>', '11111111-1111-4111-8111-111111111111', 'Aarav Mehta', 'aarav.mehta@example.com', 'manager'),
--     ('<AGENT_AUTH_UID>',   '11111111-1111-4111-8111-111111111111', 'Priya Shah',  'priya.shah@example.com',  'agent');
--
--   INSERT INTO public.agents (organization_id, profile_id, employee_code, region_city, region_state)
--   VALUES
--     ('11111111-1111-4111-8111-111111111111', '<AGENT_AUTH_UID>', 'AGT-101', 'Mumbai', 'Maharashtra');
--
--   UPDATE public.borrowers
--   SET user_id = '<BORROWER_AUTH_UID>'
--   WHERE id = '22222222-2222-4222-8222-222222222001';

