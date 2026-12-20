-- =============================================================================
-- Migration: 20261212020000_user_has_password_rpc.sql
-- Purpose:   Provide an authoritative, privacy-safe RPC that checks whether the
--            currently authenticated user already has a password hash stored in
--            auth.users.encrypted_password (including OAuth users who added a
--            password previously without an "email" identity/provider entry).
-- =============================================================================

CREATE OR REPLACE FUNCTION public.user_has_password()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT COALESCE(
    (
      SELECT (u.encrypted_password IS NOT NULL AND u.encrypted_password <> '')
      FROM auth.users AS u
      WHERE u.id = auth.uid()
    ),
    false
  );
$$;

REVOKE ALL ON FUNCTION public.user_has_password() FROM PUBLIC;
REVOKE ALL ON FUNCTION public.user_has_password() FROM anon;
GRANT EXECUTE ON FUNCTION public.user_has_password() TO authenticated;
