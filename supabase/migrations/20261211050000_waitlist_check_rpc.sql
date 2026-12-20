-- ==============================================================================
-- LibraCore — Waitlist Queue Check RPC for Loan Renewal
-- Migration: 20261211050000_waitlist_check_rpc.sql
-- Adds: public.has_other_waitlist_member(p_book_id) SECURITY DEFINER RPC so
--       regular members (whose RLS hides other members' reservations) can check
--       whether another member is waiting before renewing a loan, without
--       exposing any personal details of waiting members.
-- ==============================================================================

CREATE OR REPLACE FUNCTION public.has_other_waitlist_member(
  p_book_id uuid
)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.reservations
    WHERE book_id = p_book_id
      AND status = 'waiting'
      AND user_id <> auth.uid()
  );
$$;

GRANT EXECUTE ON FUNCTION public.has_other_waitlist_member(uuid) TO authenticated;
