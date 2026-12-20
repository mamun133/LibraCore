-- ==============================================================================
-- LibraCore — RPC Delta Guard, Waitlist Notify & Loans Update Hardening
-- Migration: 20261211030000_rpc_and_waitlist_notify_hardening.sql
-- Hardens:
--   1. public.adjust_book_copies: restricts p_delta strictly to -1 or +1
--   2. public.notify_next_waitlisted_member: allows returning members to safely
--      notify the next FIFO waitlisted member without weakening notifications RLS
--   3. public.loans renew_count CHECK constraint: aligns cap with library_settings (<= 10)
--   4. public.guard_loans_member_update trigger: prevents non-admin members from
--      self-waiving fines, lowering fine_amount, or arbitrarily extending due_date
-- ==============================================================================

-- 1. HARDEN ATOMIC COPY INVENTORY ADJUSTMENT RPC (p_delta IN (-1, 1))
CREATE OR REPLACE FUNCTION public.adjust_book_copies(
  p_book_id uuid,
  p_delta integer
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_new_available integer;
BEGIN
  IF p_delta NOT IN (-1, 1) THEN
    RAISE EXCEPTION 'Invalid copy adjustment delta: must be -1 or 1';
  END IF;

  UPDATE public.books
  SET available_copies = LEAST(
    GREATEST(total_copies, 0),
    GREATEST(0, COALESCE(available_copies, 0) + p_delta)
  )
  WHERE id = p_book_id
  RETURNING available_copies INTO v_new_available;

  RETURN COALESCE(v_new_available, 0);
END;
$$;

GRANT EXECUTE ON FUNCTION public.adjust_book_copies(uuid, integer) TO authenticated;

-- 2. SAFE CROSS-MEMBER WAITLIST NOTIFICATION RPC (SECURITY DEFINER)
CREATE OR REPLACE FUNCTION public.notify_next_waitlisted_member(
  p_book_id uuid,
  p_book_title text DEFAULT 'Your reserved book'
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_next_user_id uuid;
  v_caller_id uuid := auth.uid();
BEGIN
  IF v_caller_id IS NULL THEN
    RETURN false;
  END IF;

  SELECT user_id
  INTO v_next_user_id
  FROM public.reservations
  WHERE book_id = p_book_id
    AND status = 'waiting'
    AND user_id <> v_caller_id
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_next_user_id IS NULL THEN
    RETURN false;
  END IF;

  INSERT INTO public.notifications (user_id, title, description, type, href, read)
  VALUES (
    v_next_user_id,
    'Reserved Book Now Available',
    '"' || COALESCE(NULLIF(trim(p_book_title), ''), 'Your reserved book') || '" has been returned and is ready to borrow.',
    'academic',
    '/books/' || p_book_id::text,
    false
  );

  RETURN true;
END;
$$;

GRANT EXECUTE ON FUNCTION public.notify_next_waitlisted_member(uuid, text) TO authenticated;

-- 3. ALIGN LOANS.RENEW_COUNT CHECK CONSTRAINT WITH LIBRARY_SETTINGS (0..10)
ALTER TABLE public.loans
  DROP CONSTRAINT IF EXISTS loans_renew_count_check;
ALTER TABLE public.loans
  ADD CONSTRAINT loans_renew_count_check CHECK (renew_count >= 0 AND renew_count <= 10);

-- 4. PREVENT NON-ADMIN MEMBERS FROM SELF-WAIVING FINES OR TAMPERING WITH LOAN FIELDS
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

  IF NEW.renew_count IS DISTINCT FROM OLD.renew_count THEN
    IF NEW.renew_count < OLD.renew_count OR NEW.renew_count > OLD.renew_count + 1 THEN
      RAISE EXCEPTION 'Invalid renewal count transition';
    END IF;
    IF NEW.renew_count > v_max_renewals THEN
      RAISE EXCEPTION 'Maximum renewals (%) exceeded', v_max_renewals;
    END IF;
  END IF;

  IF NEW.due_date IS DISTINCT FROM OLD.due_date THEN
    IF NEW.due_date > GREATEST(OLD.due_date, now()) + interval '14 days' THEN
      RAISE EXCEPTION 'Due date extension exceeds allowed renewal window';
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
