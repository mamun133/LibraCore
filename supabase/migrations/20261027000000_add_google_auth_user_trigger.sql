-- ==============================================================================
-- LibraCore - Google Auth & Universal User Profile Synchronization Trigger
-- Migration: 20261027000000_add_google_auth_user_trigger.sql
-- ==============================================================================

-- 1. Create or replace the handle_new_user function to automatically extract
-- Google OAuth metadata (picture, full_name, name, email) and assign default role
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  user_role_val public.app_role;
  display_name text;
  avatar_val text;
BEGIN
  -- Determine display name from Google / OAuth metadata or email
  display_name := COALESCE(
    NULLIF(TRIM(NEW.raw_user_meta_data->>'full_name'), ''),
    NULLIF(TRIM(NEW.raw_user_meta_data->>'name'), ''),
    split_part(NEW.email, '@', 1),
    'Scholar'
  );

  -- Determine avatar URL from Google OAuth (picture or avatar_url)
  avatar_val := COALESCE(
    NEW.raw_user_meta_data->>'avatar_url',
    NEW.raw_user_meta_data->>'picture'
  );

  -- Determine role (default to user)
  BEGIN
    user_role_val := COALESCE((NEW.raw_user_meta_data->>'role')::public.app_role, 'user'::public.app_role);
  EXCEPTION WHEN OTHERS THEN
    user_role_val := 'user'::public.app_role;
  END;

  -- Upsert profile record in public.profiles
  INSERT INTO public.profiles (
    id,
    name,
    full_name,
    email,
    avatar_url,
    role,
    is_suspended,
    academic_title,
    institution,
    department,
    research_interests,
    created_at,
    updated_at
  )
  VALUES (
    NEW.id,
    display_name,
    display_name,
    NEW.email,
    avatar_val,
    user_role_val,
    false,
    'Scholar / Researcher',
    'Institute of Advanced Scientific Research',
    'Department of Computer Science & Mathematics',
    ARRAY['Digital Libraries', 'Information Retrieval', 'Machine Learning'],
    COALESCE(NEW.created_at, now()),
    now()
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      name = COALESCE(NULLIF(EXCLUDED.name, ''), profiles.name),
      full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), profiles.full_name),
      avatar_url = COALESCE(EXCLUDED.avatar_url, profiles.avatar_url),
      updated_at = now();

  -- Upsert default user role in public.user_roles
  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, user_role_val)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 2. Drop existing trigger if present and recreate on auth.users
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- 3. Backfill any existing users in auth.users missing from public.profiles
INSERT INTO public.profiles (
  id,
  name,
  full_name,
  email,
  avatar_url,
  role,
  is_suspended,
  academic_title,
  institution,
  department,
  research_interests,
  created_at,
  updated_at
)
SELECT 
  u.id,
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''), NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''), split_part(u.email, '@', 1), 'Scholar'),
  COALESCE(NULLIF(TRIM(u.raw_user_meta_data->>'full_name'), ''), NULLIF(TRIM(u.raw_user_meta_data->>'name'), ''), split_part(u.email, '@', 1), 'Scholar'),
  u.email,
  COALESCE(u.raw_user_meta_data->>'avatar_url', u.raw_user_meta_data->>'picture'),
  'user'::public.app_role,
  false,
  'Scholar / Researcher',
  'Institute of Advanced Scientific Research',
  'Department of Computer Science & Mathematics',
  ARRAY['Digital Libraries', 'Information Retrieval', 'Machine Learning'],
  COALESCE(u.created_at, now()),
  now()
FROM auth.users u
ON CONFLICT (id) DO UPDATE
SET email = EXCLUDED.email,
    avatar_url = COALESCE(EXCLUDED.avatar_url, profiles.avatar_url);

INSERT INTO public.user_roles (user_id, role)
SELECT u.id, 'user'::public.app_role
FROM auth.users u
ON CONFLICT (user_id, role) DO NOTHING;
