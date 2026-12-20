-- ==============================================================================
-- LibraCore - Storage Buckets Setup & RLS Access Policies
-- Migration: 20261111000000_storage_setup.sql
-- ==============================================================================

-- 1. Create Storage Buckets (library-files for PDFs/manuscripts, book-covers for covers)
-- Note: In Supabase, storage.objects already has RLS enabled by default.
-- ALTER TABLE storage.objects is NOT permitted for standard database roles (owned by supabase_storage_admin).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES 
  (
    'book-covers',
    'book-covers',
    true,
    10485760, -- 10MB
    ARRAY['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/svg+xml']
  ),
  (
    'library-files',
    'library-files',
    true, -- Open access read for students, scholars, teachers; Admin-only write
    104857600, -- 100MB
    ARRAY['application/pdf', 'application/epub+zip', 'audio/mpeg', 'audio/wav', 'audio/mp3', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword', 'text/plain']
  )
ON CONFLICT (id) DO UPDATE
SET 
  public = EXCLUDED.public,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Storage RLS Policies for book-covers (Public Read, Admin Write)
DROP POLICY IF EXISTS "Public book-covers access" ON storage.objects;
CREATE POLICY "Public book-covers access"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'book-covers');

DROP POLICY IF EXISTS "Admin book-covers insert" ON storage.objects;
CREATE POLICY "Admin book-covers insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'book-covers' AND (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text = 'admin') OR
      EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text = 'admin')
    )
  );

DROP POLICY IF EXISTS "Admin book-covers update" ON storage.objects;
CREATE POLICY "Admin book-covers update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'book-covers' AND (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text = 'admin') OR
      EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text = 'admin')
    )
  )
  WITH CHECK (
    bucket_id = 'book-covers' AND (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text = 'admin') OR
      EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text = 'admin')
    )
  );

DROP POLICY IF EXISTS "Admin book-covers delete" ON storage.objects;
CREATE POLICY "Admin book-covers delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'book-covers' AND (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text = 'admin') OR
      EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text = 'admin')
    )
  );

-- 3. Storage RLS Policies for library-files (Public/Student Read, Admin Write)
DROP POLICY IF EXISTS "Authenticated library-files select" ON storage.objects;
DROP POLICY IF EXISTS "Public library-files access" ON storage.objects;
CREATE POLICY "Public library-files access"
  ON storage.objects FOR SELECT
  USING (bucket_id = 'library-files');

DROP POLICY IF EXISTS "Admin library-files insert" ON storage.objects;
CREATE POLICY "Admin library-files insert"
  ON storage.objects FOR INSERT
  TO authenticated
  WITH CHECK (
    bucket_id = 'library-files' AND (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text = 'admin') OR
      EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text = 'admin')
    )
  );

DROP POLICY IF EXISTS "Admin library-files update" ON storage.objects;
CREATE POLICY "Admin library-files update"
  ON storage.objects FOR UPDATE
  TO authenticated
  USING (
    bucket_id = 'library-files' AND (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text = 'admin') OR
      EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text = 'admin')
    )
  )
  WITH CHECK (
    bucket_id = 'library-files' AND (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text = 'admin') OR
      EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text = 'admin')
    )
  );

DROP POLICY IF EXISTS "Admin library-files delete" ON storage.objects;
CREATE POLICY "Admin library-files delete"
  ON storage.objects FOR DELETE
  TO authenticated
  USING (
    bucket_id = 'library-files' AND (
      EXISTS (SELECT 1 FROM public.profiles WHERE id = auth.uid() AND role::text = 'admin') OR
      EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role::text = 'admin')
    )
  );


