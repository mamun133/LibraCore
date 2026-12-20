import type { User } from "@supabase/supabase-js";

/**
 * Fast synchronous heuristic from JWT/user metadata.
 * Use `checkUserHasPassword(supabase, user)` whenever you need the
 * authoritative database check of `auth.users.encrypted_password`.
 */
export function userHasPassword(user: User | null | undefined): boolean {
  if (!user) return false;

  if (user.user_metadata?.has_password === true) {
    return true;
  }

  const providers = user.app_metadata?.providers;
  if (Array.isArray(providers) && providers.includes("email")) {
    return true;
  }

  if (user.app_metadata?.provider === "email") {
    return true;
  }

  if (
    Array.isArray(user.identities) &&
    user.identities.some((identity) => identity.provider === "email")
  ) {
    return true;
  }

  return false;
}

/**
 * Authoritative async check via `public.user_has_password()` RPC, which inspects
 * `auth.users.encrypted_password` for `auth.uid()`. Works even for Google OAuth
 * users who previously set a password before `user_metadata.has_password` existed.
 */
export async function checkUserHasPassword(
  client: {
    rpc: (fn: "user_has_password") => PromiseLike<{ data: unknown; error: unknown }>;
  },
  user: User | null | undefined
): Promise<boolean> {
  if (!user) return false;

  try {
    const { data, error } = await client.rpc("user_has_password");
    if (!error && typeof data === "boolean") {
      return data;
    }
  } catch (err) {
    console.warn("[auth-password] RPC check fallback:", err);
  }

  return userHasPassword(user);
}

/**
 * Sanitizes a post-auth redirect target so it can only navigate within the app.
 */
export function sanitizeNextPath(rawNext: string | null | undefined): string {
  if (!rawNext || !rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return "/";
  }
  return rawNext;
}
