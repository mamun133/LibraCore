-- ==============================================================================
-- LibraCore — Auth, Profile & Role Privilege Escalation Hardening
-- Migration: 20261211040000_auth_and_role_hardening.sql
-- Hardens:
--   1. public.handle_new_user(): ignores user-supplied raw_user_meta_data->>'role'
--      and always assigns 'user' on signup
--   2. public.guard_profiles_member_update(): blocks non-admins from changing
--      profiles.role or profiles.is_suspended via direct REST API calls
--   3. public.admin_set_user_role(): atomic admin-only RPC that updates
--      profiles.role AND replaces user_roles rows so demoting an admin
--      actually revokes admin privileges
-- ==============================================================================

-- 1. HARDEN SIGNUP TRIGGER: ALWAYS ASSIGN 'user' ROLE
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  display_name text;
BEGIN
  display_name := COALESCE(
    NEW.raw_user_meta_data->>'full_name',
    NEW.raw_user_meta_data->>'name',
    split_part(NEW.email, '@', 1)
  );

  INSERT INTO public.profiles (id, name, full_name, email, avatar_url, role)
  VALUES (
    NEW.id,
    display_name,
    display_name,
    NEW.email,
    NEW.raw_user_meta_data->>'avatar_url',
    'user'::public.app_role
  )
  ON CONFLICT (id) DO UPDATE
  SET email = EXCLUDED.email,
      name = COALESCE(NULLIF(EXCLUDED.name, ''), profiles.name),
      full_name = COALESCE(NULLIF(EXCLUDED.full_name, ''), profiles.full_name);

  INSERT INTO public.user_roles (user_id, role)
  VALUES (NEW.id, 'user'::public.app_role)
  ON CONFLICT (user_id, role) DO NOTHING;

  RETURN NEW;
END;
$$;

-- 2. PREVENT NON-ADMIN USERS FROM SELF-PROMOTING OR UN-SUSPENDING VIA PROFILES UPDATE
CREATE OR REPLACE FUNCTION public.guard_profiles_member_update()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
BEGIN
  -- Allow service_role / SQL migrations (auth.uid() IS NULL)
  IF v_uid IS NULL THEN
    RETURN NEW;
  END IF;

  IF public.has_role(v_uid, 'admin') THEN
    RETURN NEW;
  END IF;

  IF NEW.role IS DISTINCT FROM OLD.role THEN
    RAISE EXCEPTION 'Only administrators can change account roles';
  END IF;

  IF NEW.is_suspended IS DISTINCT FROM OLD.is_suspended THEN
    RAISE EXCEPTION 'Only administrators can change account suspension status';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_guard_profiles_member_update ON public.profiles;
CREATE TRIGGER trg_guard_profiles_member_update
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW
  EXECUTE FUNCTION public.guard_profiles_member_update();

-- 3. ALLOW ADMINS TO DELETE OLD USER_ROLES ROWS & PROVIDE ATOMIC ROLE-SETTER RPC
GRANT DELETE ON public.user_roles TO authenticated;

DROP POLICY IF EXISTS "user_roles_delete_admin" ON public.user_roles;
CREATE POLICY "user_roles_delete_admin"
  ON public.user_roles FOR DELETE
  TO authenticated
  USING (public.has_role((SELECT auth.uid()), 'admin'));

CREATE OR REPLACE FUNCTION public.admin_set_user_role(
  p_target_user_id uuid,
  p_role public.app_role
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_caller_id uuid := auth.uid();
BEGIN
  IF v_caller_id IS NULL OR NOT public.has_role(v_caller_id, 'admin') THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;

  IF p_target_user_id = v_caller_id THEN
    RAISE EXCEPTION 'You cannot modify your own administrative role';
  END IF;

  UPDATE public.profiles
  SET role = p_role,
      updated_at = now()
  WHERE id = p_target_user_id;

  DELETE FROM public.user_roles
  WHERE user_id = p_target_user_id;

  INSERT INTO public.user_roles (user_id, role)
  VALUES (p_target_user_id, p_role)
  ON CONFLICT (user_id, role) DO NOTHING;
END;
$$;

GRANT EXECUTE ON FUNCTION public.admin_set_user_role(uuid, public.app_role) TO authenticated;
