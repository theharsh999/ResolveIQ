-- ResolveIQ Migration 007: Allow Borrowers to Update Permitted Self-Service Profile Fields
-- Restricts updates to the borrower's own linked row and locks protected tenant/status/identity fields.

CREATE OR REPLACE FUNCTION public.prevent_borrower_protected_field_updates()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NOT NULL AND public.current_user_role() = 'borrower' THEN
    IF NEW.id IS DISTINCT FROM OLD.id
       OR NEW.organization_id IS DISTINCT FROM OLD.organization_id
       OR NEW.user_id IS DISTINCT FROM OLD.user_id
       OR NEW.external_borrower_ref IS DISTINCT FROM OLD.external_borrower_ref
       OR NEW.full_name IS DISTINCT FROM OLD.full_name
       OR NEW.borrower_status IS DISTINCT FROM OLD.borrower_status
       OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
      RAISE EXCEPTION 'Unauthorized: borrowers may only update contact details and preferred language';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_borrowers_restrict_self_update ON public.borrowers;
CREATE TRIGGER trg_borrowers_restrict_self_update
  BEFORE UPDATE ON public.borrowers
  FOR EACH ROW EXECUTE FUNCTION public.prevent_borrower_protected_field_updates();

DROP POLICY IF EXISTS borrowers_self_update ON public.borrowers;
CREATE POLICY borrowers_self_update
  ON public.borrowers FOR UPDATE
  TO authenticated
  USING (
    user_id = auth.uid()
    AND organization_id = public.current_user_org_id()
    AND public.current_user_role() = 'borrower'
  )
  WITH CHECK (
    user_id = auth.uid()
    AND organization_id = public.current_user_org_id()
    AND public.current_user_role() = 'borrower'
  );

