-- ==============================================================================
-- LibraCore — Circulation Hardening Migration
-- Migration: 20261211000000_circulation_hardening.sql
-- Adds: Fine settlement tracking (fine_status, fine_settled_at, fine_note),
--       Admin manual issue support (issued_by + admin insert RLS),
--       Atomic copy adjustment RPC (adjust_book_copies), and performance indexes.
-- ==============================================================================

-- 1. EXTEND LOANS TABLE WITH FINE SETTLEMENT & ISSUER METADATA
ALTER TABLE public.loans
  ADD COLUMN IF NOT EXISTS fine_status text NOT NULL DEFAULT 'none'
    CHECK (fine_status IN ('none', 'unpaid', 'paid', 'waived')),
  ADD COLUMN IF NOT EXISTS fine_settled_at timestamptz,
  ADD COLUMN IF NOT EXISTS fine_note text,
  ADD COLUMN IF NOT EXISTS issued_by uuid REFERENCES auth.users(id) ON DELETE SET NULL;

-- Backfill existing loans that have a fine > 0 and no settlement status yet
UPDATE public.loans
SET fine_status = 'unpaid'
WHERE fine_amount > 0 AND fine_status = 'none';

-- 2. ALLOW ADMINS TO ISSUE LOANS ON BEHALF OF MEMBERS
DROP POLICY IF EXISTS "loans_insert_own" ON public.loans;
DROP POLICY IF EXISTS "loans_insert_own_or_admin" ON public.loans;
CREATE POLICY "loans_insert_own_or_admin"
  ON public.loans FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR public.has_role((SELECT auth.uid()), 'admin')
  );

-- 3. ATOMIC COPY INVENTORY ADJUSTMENT RPC (SECURITY DEFINER)
-- Ensures regular members returning/borrowing books can safely update available_copies
-- without requiring broad UPDATE privileges on public.books.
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

-- 4. PARTIAL INDEXES FOR FAST ACTIVE-LOAN & FIFO WAITLIST QUERIES
CREATE INDEX IF NOT EXISTS idx_loans_active_by_user
  ON public.loans (user_id, book_id)
  WHERE status <> 'returned';

CREATE INDEX IF NOT EXISTS idx_reservations_waiting_fifo
  ON public.reservations (book_id, created_at ASC)
  WHERE status = 'waiting';
