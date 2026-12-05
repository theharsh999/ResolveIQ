-- ResolveIQ Migration 006: Allow Agents to Insert Voice Notes for Assigned Cases
-- Preserves tenant, role, uploader, case-borrower, and agent-assignment isolation.

DROP POLICY IF EXISTS voice_notes_agent_insert_assigned ON public.voice_notes;

CREATE POLICY voice_notes_agent_insert_assigned
  ON public.voice_notes FOR INSERT
  TO authenticated
  WITH CHECK (
    organization_id = public.current_user_org_id()
    AND public.current_user_role() = 'agent'
    AND (uploaded_by IS NULL OR uploaded_by = auth.uid())
    AND EXISTS (
      SELECT 1 FROM public.recovery_cases rc
      WHERE rc.id = voice_notes.case_id
        AND rc.organization_id = public.current_user_org_id()
        AND rc.borrower_id = voice_notes.borrower_id
        AND rc.assigned_agent_id = public.current_agent_id()
    )
  );

