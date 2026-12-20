-- ==============================================================================
-- LibraCore — Persistent Library Settings & Real-Time Notifications Migration
-- Migration: 20261211010000_library_settings_and_notifications.sql
-- Adds:
--   1. public.library_settings (singleton institutional & circulation policy row)
--   2. public.notifications (cross-device, cross-user real-time notifications)
-- ==============================================================================

-- 1. LIBRARY SETTINGS SINGLETON TABLE
CREATE TABLE IF NOT EXISTS public.library_settings (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  repo_name text NOT NULL DEFAULT 'LibraCore Digital Library & Repository',
  institution text NOT NULL DEFAULT 'Central Academic Archives',
  archivist_email text NOT NULL DEFAULT 'admin@libris.ai',
  classification_standard text NOT NULL DEFAULT 'Dewey Decimal & Library of Congress',
  access_policy text NOT NULL DEFAULT 'hybrid' CHECK (access_policy IN ('open', 'hybrid', 'restricted')),
  default_currency text NOT NULL DEFAULT 'USD',
  -- Circulation Policies
  default_loan_days integer NOT NULL DEFAULT 14 CHECK (default_loan_days >= 1 AND default_loan_days <= 90),
  max_active_loans integer NOT NULL DEFAULT 5 CHECK (max_active_loans >= 1 AND max_active_loans <= 50),
  max_renewals integer NOT NULL DEFAULT 3 CHECK (max_renewals >= 0 AND max_renewals <= 10),
  daily_fine_usd numeric(10, 2) NOT NULL DEFAULT 0.50 CHECK (daily_fine_usd >= 0),
  -- AI & Storage & Security Policies
  ai_primary_model text NOT NULL DEFAULT 'gemini-3.5-flash',
  ai_timeout_ms integer NOT NULL DEFAULT 20000 CHECK (ai_timeout_ms >= 5000 AND ai_timeout_ms <= 60000),
  ai_grounding_enabled boolean NOT NULL DEFAULT true,
  ai_auto_abstract boolean NOT NULL DEFAULT true,
  max_file_size_mb integer NOT NULL DEFAULT 50 CHECK (max_file_size_mb >= 1 AND max_file_size_mb <= 500),
  max_cover_size_mb integer NOT NULL DEFAULT 5 CHECK (max_cover_size_mb >= 1 AND max_cover_size_mb <= 25),
  storage_alert_threshold integer NOT NULL DEFAULT 80 CHECK (storage_alert_threshold >= 50 AND storage_alert_threshold <= 99),
  auto_approve_users boolean NOT NULL DEFAULT true,
  enforce_institutional_email boolean NOT NULL DEFAULT false,
  session_timeout_days integer NOT NULL DEFAULT 14 CHECK (session_timeout_days >= 1 AND session_timeout_days <= 90),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.library_settings TO anon, authenticated;
GRANT INSERT, UPDATE ON public.library_settings TO authenticated;
GRANT ALL ON public.library_settings TO service_role;
ALTER TABLE public.library_settings ENABLE ROW LEVEL SECURITY;

DROP TRIGGER IF EXISTS library_settings_updated_at ON public.library_settings;
CREATE TRIGGER library_settings_updated_at
  BEFORE UPDATE ON public.library_settings
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP POLICY IF EXISTS "library_settings_select_all" ON public.library_settings;
CREATE POLICY "library_settings_select_all"
  ON public.library_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "library_settings_admin_insert" ON public.library_settings;
CREATE POLICY "library_settings_admin_insert"
  ON public.library_settings FOR INSERT
  TO authenticated
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

DROP POLICY IF EXISTS "library_settings_admin_update" ON public.library_settings;
CREATE POLICY "library_settings_admin_update"
  ON public.library_settings FOR UPDATE
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'))
  WITH CHECK (public.has_role((SELECT auth.uid()), 'admin'));

INSERT INTO public.library_settings (id)
VALUES (1)
ON CONFLICT (id) DO NOTHING;

-- 2. REAL-TIME USER NOTIFICATIONS TABLE
CREATE TABLE IF NOT EXISTS public.notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL,
  description text NOT NULL,
  type text NOT NULL DEFAULT 'academic' CHECK (type IN ('academic', 'system', 'ai')),
  href text NOT NULL DEFAULT '/dashboard',
  read boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_notifications_user_created
  ON public.notifications (user_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_notifications_user_unread
  ON public.notifications (user_id)
  WHERE read = false;

GRANT SELECT, INSERT, UPDATE, DELETE ON public.notifications TO authenticated;
GRANT ALL ON public.notifications TO service_role;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "notifications_select_own" ON public.notifications;
CREATE POLICY "notifications_select_own"
  ON public.notifications FOR SELECT
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "notifications_insert_own_or_admin" ON public.notifications;
CREATE POLICY "notifications_insert_own_or_admin"
  ON public.notifications FOR INSERT
  TO authenticated
  WITH CHECK (
    (SELECT auth.uid()) = user_id
    OR public.has_role((SELECT auth.uid()), 'admin')
  );

DROP POLICY IF EXISTS "notifications_update_own" ON public.notifications;
CREATE POLICY "notifications_update_own"
  ON public.notifications FOR UPDATE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id)
  WITH CHECK ((SELECT auth.uid()) = user_id);

DROP POLICY IF EXISTS "notifications_delete_own" ON public.notifications;
CREATE POLICY "notifications_delete_own"
  ON public.notifications FOR DELETE
  TO authenticated
  USING ((SELECT auth.uid()) = user_id);

-- Safely add public.notifications to supabase_realtime publication if present
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_publication WHERE pubname = 'supabase_realtime') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_publication_tables
      WHERE pubname = 'supabase_realtime'
        AND schemaname = 'public'
        AND tablename = 'notifications'
    ) THEN
      ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
    END IF;
  END IF;
END
$$;
