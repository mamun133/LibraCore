-- Purge all initial dummy/seed books and demo accounts while preserving real user accounts.
-- Safe and idempotent to run in Supabase SQL Editor or via `supabase db push`.

BEGIN;

-- 1. Remove seeded/dummy books (by known seed IDs, sample-data paths, or dummy.pdf / SoundHelix URLs)
DELETE FROM public.books
WHERE id IN (
  '2175300b-b0a2-4e0e-9c0d-819bfc55dc90',
  '0e8cd401-a574-4d95-ab57-69c4fbeee31d',
  'cea646d7-c08a-4634-8669-943712964ff9',
  'b07df934-fa88-4023-9762-eff7df61de6b',
  'dc82e0e2-5a53-4bd5-9934-d3bba2beb53d',
  'b3c944c7-4cc1-4e88-9970-e175d3f25c8c'
)
OR file_url LIKE 'sample-data/%'
OR file_url LIKE '%/dummy.pdf'
OR file_url LIKE '%SoundHelix-Song%';

-- 2. Remove demo accounts (admin@libris.ai, student@libris.ai, scholar.google@libris.ai)
--    Strictly preserves all real user accounts.
DELETE FROM public.user_roles
WHERE user_id IN (
  'a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000003'
);

DELETE FROM public.profiles
WHERE id IN (
  'a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000003'
)
OR email IN ('admin@libris.ai', 'student@libris.ai', 'scholar.google@libris.ai');

DELETE FROM auth.users
WHERE id IN (
  'a0000000-0000-0000-0000-000000000001',
  'a0000000-0000-0000-0000-000000000002',
  '00000000-0000-0000-0000-000000000003'
)
OR email IN ('admin@libris.ai', 'student@libris.ai', 'scholar.google@libris.ai');

-- 3. Clear placeholder archivist email in library_settings if still set to demo default
UPDATE public.library_settings
SET archivist_email = ''
WHERE archivist_email = 'admin@libris.ai';

-- 4. Clear fabricated default profile fields stamped by legacy OAuth/auth fallback on real accounts
UPDATE public.profiles
SET
  institution = CASE WHEN institution = 'Institute of Advanced Scientific Research' THEN NULL ELSE institution END,
  department = CASE WHEN department = 'Department of Computer Science & Mathematics' THEN NULL ELSE department END,
  academic_title = CASE WHEN academic_title = 'Scholar / Researcher' THEN NULL ELSE academic_title END,
  bio = CASE WHEN bio = 'Scholar & Research Fellow at LibraCore Digital Knowledge Repository.' THEN NULL ELSE bio END
WHERE institution = 'Institute of Advanced Scientific Research'
   OR department = 'Department of Computer Science & Mathematics'
   OR academic_title = 'Scholar / Researcher'
   OR bio = 'Scholar & Research Fellow at LibraCore Digital Knowledge Repository.';

COMMIT;
