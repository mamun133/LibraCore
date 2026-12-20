-- ==============================================================================
-- LibraCore — Loan Renewal & Overdue Fine Protection Hardening
-- Migration: 20261211060000_loan_renewal_and_borrow_hardening.sql
-- Hardens:
--   1. public.guard_loans_member_update():
--      - Blocks non-admin members from renewing already-overdue loans or loans
--        with unsettled fines (prevents wiping accrued overdue fines by pushing
--        due_date into the future).
--      - Requires renew_count to increment by 1 whenever due_date is extended
--        (prevents infinite due_date extension without incrementing renew_count).
--      - Blocks modifying due_date/renew_count/status on already-returned loans.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.guard_loans_member_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_is_admin boolean := false;
  v_max_renewals integer := 3;
BEGIN
  -- Allow service_role / SQL migrations (auth.uid() IS NULL)
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  v_is_admin := public.has_role(v_uid, 'admin');
  IF v_is_admin THEN
    RETURN NEW;
  END IF;

  -- Non-admins may never reassign loan ownership or book reference
  IF NEW.user_id IS DISTINCT FROM OLD.user_id OR NEW.book_id IS DISTINCT FROM OLD.book_id THEN
    RAISE EXCEPTION 'Members cannot reassign loan ownership or book reference';
  END IF;

  -- Non-admins may never modify an already-returned loan
  IF OLD.status = 'returned' THEN
    RAISE EXCEPTION 'Returned loans cannot be modified by members';
  END IF;

  -- Non-admins may never mark fines as paid/waived or edit admin settlement metadata
  IF NEW.fine_status IN ('paid', 'waived') AND NEW.fine_status IS DISTINCT FROM OLD.fine_status THEN
    RAISE EXCEPTION 'Only administrators can mark fines as paid or waived';
  END IF;

  IF NEW.fine_settled_at IS DISTINCT FROM OLD.fine_settled_at
     OR NEW.fine_note IS DISTINCT FROM OLD.fine_note
     OR NEW.issued_by IS DISTINCT FROM OLD.issued_by THEN
    RAISE EXCEPTION 'Only administrators can modify fine settlement or issuer metadata';
  END IF;

  -- Non-admins cannot reduce an already recorded fine_amount
  IF COALESCE(NEW.fine_amount, 0) < COALESCE(OLD.fine_amount, 0) THEN
    RAISE EXCEPTION 'Members cannot reduce recorded fine amounts';
  END IF;

  -- Enforce renewal ceiling and due_date extension bounds for non-admins
  SELECT COALESCE(max_renewals, 3) INTO v_max_renewals
  FROM public.library_settings
  WHERE id = 1;

  IF NEW.due_date IS DISTINCT FROM OLD.due_date THEN
    -- Block renewing overdue loans or loans with unsettled fines
    IF OLD.due_date < now() OR OLD.status = 'overdue' THEN
      RAISE EXCEPTION 'Overdue loans cannot be renewed; please return the book instead';
    END IF;
    IF COALESCE(OLD.fine_amount, 0) > 0 AND OLD.fine_status NOT IN ('paid', 'waived') THEN
      RAISE EXCEPTION 'Loans with unpaid fines cannot be renewed';
    END IF;
    -- Extending due_date must consume exactly one renewal
    IF NEW.renew_count IS NOT DISTINCT FROM OLD.renew_count
       OR NEW.renew_count <> OLD.renew_count + 1 THEN
      RAISE EXCEPTION 'Extending due date requires incrementing renew_count by 1';
    END IF;
    IF NEW.due_date > GREATEST(OLD.due_date, now()) + interval '14 days' THEN
      RAISE EXCEPTION 'Due date extension exceeds allowed renewal window';
    END IF;
  END IF;

  IF NEW.renew_count IS DISTINCT FROM OLD.renew_count THEN
    IF NEW.renew_count < OLD.renew_count OR NEW.renew_count > OLD.renew_count + 1 THEN
      RAISE EXCEPTION 'Invalid renewal count transition';
    END IF;
    IF NEW.renew_count > v_max_renewals THEN
      RAISE EXCEPTION 'Maximum renewals (%) exceeded', v_max_renewals;
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_loans_member_update ON public.loans;
CREATE TRIGGER trg_guard_loans_member_update
  BEFORE UPDATE ON public.loans
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_loans_member_update();
