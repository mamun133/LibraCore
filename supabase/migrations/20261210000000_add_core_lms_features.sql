-- ==============================================================================
-- LibraCore — Core Library Management System (LMS) Schema Migration
-- Migration: 20261210000000_add_core_lms_features.sql
-- Adds: Copy Inventory, Loans (Borrow/Return/Overdue/Fine), Reservations (Waitlist),
--       Book Reviews & Ratings, Cloud Reading Progress, and Book Requests.
-- ==============================================================================

-- 1. ADD COPY INVENTORY COLUMNS TO BOOKS
ALTER TABLE public.books
  ADD COLUMN IF NOT EXISTS total_copies integer NOT NULL DEFAULT 3 CHECK (total_copies >= 0),
  ADD COLUMN IF NOT EXISTS available_copies integer NOT NULL DEFAULT 3 CHECK (available_copies >= 0);

-- 2. LOANS TABLE (Borrow / Return / Renew / Overdue / Fine)
CREATE TABLE IF NOT EXISTS public.loans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'borrowed' CHECK (status IN ('borrowed', 'returned', 'overdue')),
  borrowed_at timestamptz NOT NULL DEFAULT now(),
  due_date timestamptz NOT NULL DEFAULT (now() + interval '14 days'),
  returned_at timestamptz,
  renew_count integer NOT NULL DEFAULT 0 CHECK (renew_count >= 0 AND renew_count <= 3),
  fine_amount numeric(10, 2) NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_loans_user_id ON public.loans (user_id);
CREATE INDEX IF NOT EXISTS idx_loans_book_id ON public.loans (book_id);
CREATE INDEX IF NOT EXISTS idx_loans_status ON public.loans (status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.loans TO authenticated;
GRANT ALL ON public.loans TO service_role;
ALTER TABLE public.loans ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS loans_updated_at ON public.loans;
CREATE TRIGGER loans_updated_at
  BEFORE UPDATE ON public.loans
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

CREATE POLICY "loans_select_own_or_admin"
  ON public.loans FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'));

CREATE POLICY "loans_insert_own"
  ON public.loans FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "loans_update_own_or_admin"
  ON public.loans FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'));

-- 3. RESERVATIONS / WAITLIST TABLE
CREATE TABLE IF NOT EXISTS public.reservations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting', 'fulfilled', 'cancelled')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reservations_user_id ON public.reservations (user_id);
CREATE INDEX IF NOT EXISTS idx_reservations_book_id ON public.reservations (book_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reservations TO authenticated;
GRANT ALL ON public.reservations TO service_role;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reservations_select_own_or_admin"
  ON public.reservations FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'));

CREATE POLICY "reservations_insert_own"
  ON public.reservations FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "reservations_update_own_or_admin"
  ON public.reservations FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'));

-- 4. BOOK REVIEWS & RATINGS TABLE
CREATE TABLE IF NOT EXISTS public.book_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  reviewer_name text NOT NULL DEFAULT 'Library Member',
  rating integer NOT NULL CHECK (rating >= 1 AND rating <= 5),
  comment text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, book_id)
);

CREATE INDEX IF NOT EXISTS idx_book_reviews_book_id ON public.book_reviews (book_id);
CREATE INDEX IF NOT EXISTS idx_book_reviews_user_id ON public.book_reviews (user_id);

GRANT SELECT ON public.book_reviews TO anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.book_reviews TO authenticated;
GRANT ALL ON public.book_reviews TO service_role;
ALTER TABLE public.book_reviews ENABLE ROW LEVEL SECURITY;

CREATE POLICY "book_reviews_select_all"
  ON public.book_reviews FOR SELECT
  USING (true);

CREATE POLICY "book_reviews_insert_own"
  ON public.book_reviews FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "book_reviews_update_own"
  ON public.book_reviews FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "book_reviews_delete_own_or_admin"
  ON public.book_reviews FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'));

-- 5. CLOUD READING PROGRESS TABLE
CREATE TABLE IF NOT EXISTS public.reading_progress (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  book_id uuid NOT NULL REFERENCES public.books(id) ON DELETE CASCADE,
  current_page integer NOT NULL DEFAULT 1 CHECK (current_page >= 1),
  total_pages integer NOT NULL DEFAULT 1 CHECK (total_pages >= 1),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, book_id)
);

CREATE INDEX IF NOT EXISTS idx_reading_progress_user_id ON public.reading_progress (user_id);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.reading_progress TO authenticated;
GRANT ALL ON public.reading_progress TO service_role;
ALTER TABLE public.reading_progress ENABLE ROW LEVEL SECURITY;

CREATE POLICY "reading_progress_own"
  ON public.reading_progress FOR ALL
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

-- 6. BOOK REQUESTS TABLE (Member Acquisition Requests)
CREATE TABLE IF NOT EXISTS public.book_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  requester_name text NOT NULL DEFAULT 'Library Member',
  title text NOT NULL,
  author text NOT NULL,
  isbn text,
  notes text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected', 'fulfilled')),
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_book_requests_user_id ON public.book_requests (user_id);
CREATE INDEX IF NOT EXISTS idx_book_requests_status ON public.book_requests (status);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.book_requests TO authenticated;
GRANT ALL ON public.book_requests TO service_role;
ALTER TABLE public.book_requests ENABLE ROW LEVEL SECURITY;

CREATE POLICY "book_requests_select_own_or_admin"
  ON public.book_requests FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id OR public.has_role((SELECT auth.uid()), 'admin'));

CREATE POLICY "book_requests_insert_own"
  ON public.book_requests FOR INSERT
  TO authenticated
  WITH CHECK ((SELECT auth.uid()) = user_id);

CREATE POLICY "book_requests_update_admin"
  ON public.book_requests FOR UPDATE
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));
