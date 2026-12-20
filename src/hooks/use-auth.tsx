"use client";

import {
  createContext,
  useContext,
  useEffect,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import type { AppRole, Profile } from "@/integrations/supabase/types";

export interface StoredSessionData {
  userId: string;
  email: string;
  fullName: string;
  role: AppRole;
  avatarUrl?: string;
}

export interface AuthContextValue {
  user: User | null;
  session: Session | null;
  profile: Profile | null;
  role: AppRole | null;
  loading: boolean;
  signingOut: boolean;
  isAdmin: boolean;
  isSuspended: boolean;
  signIn: (email: string, password?: string) => Promise<{ error: Error | null; role: AppRole }>;
  signUp: (email: string, password: string, fullName: string) => Promise<{ error: Error | null }>;
  signInWithGoogle: (redirectTo?: string) => Promise<{ error: Error | null; isUnconfigured?: boolean }>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  updateProfile: (updates: Partial<Profile>) => Promise<{ error: Error | null; profile?: Profile }>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function setSessionCookie(data: StoredSessionData | null) {
  if (typeof document === "undefined") return;
  if (!data) {
    document.cookie = "libris_session=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
    try {
      localStorage.removeItem("libris_session");
    } catch {}
    try {
      sessionStorage.removeItem("libris_session");
    } catch {}
    // Purge any Supabase auth tokens in storage and cookies to prevent ghost re-hydration
    try {
      const keysToRemove: string[] = [];
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (key && (key.startsWith("sb-") || key.includes("-auth-token") || key.includes("supabase"))) {
          keysToRemove.push(key);
        }
      }
      keysToRemove.forEach((k) => {
        try { localStorage.removeItem(k); } catch {}
      });
    } catch {}
    try {
      for (let i = sessionStorage.length - 1; i >= 0; i--) {
        const key = sessionStorage.key(i);
        if (key && (key.startsWith("sb-") || key.includes("-auth-token") || key.includes("supabase"))) {
          try { sessionStorage.removeItem(key); } catch {}
        }
      }
    } catch {}
    try {
      const cookies = document.cookie.split(";");
      for (const c of cookies) {
        const cookieName = c.split("=")[0].trim();
        if (cookieName.startsWith("sb-") || cookieName.includes("-auth-token") || cookieName === "libris_session") {
          document.cookie = `${cookieName}=; path=/; max-age=0; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax`;
        }
      }
    } catch {}
  } else {
    // SECURITY & PROTOCOL GUARD: Never serialize base64 data URLs into cookies to prevent HTTP 431 (Header Too Large)
    const sanitizedData: StoredSessionData = {
      ...data,
      avatarUrl: data.avatarUrl && !data.avatarUrl.startsWith("data:") ? data.avatarUrl : undefined,
    };
    const val = encodeURIComponent(JSON.stringify(sanitizedData));
    const isProduction = process.env.NODE_ENV === "production";
    const secureFlag = isProduction ? "; Secure" : "";
    document.cookie = `libris_session=${val}; path=/; max-age=604800; SameSite=Lax${secureFlag}`;
    try {
      localStorage.setItem("libris_session", JSON.stringify(data));
    } catch {}
  }
}

function getStoredSession(): StoredSessionData | null {
  if (typeof window === "undefined") return null;

  // 1. Direct localStorage check
  try {
    const raw = localStorage.getItem("libris_session");
    if (raw) {
      let parsed = JSON.parse(raw);
      if (typeof parsed === "string") {
        try { parsed = JSON.parse(parsed); } catch {}
      }
      if (parsed && typeof parsed === "object" && (parsed.userId || parsed.email)) return parsed;
    }
  } catch {}

  // 2. Direct sessionStorage check
  try {
    const raw = sessionStorage.getItem("libris_session");
    if (raw) {
      let parsed = JSON.parse(raw);
      if (typeof parsed === "string") {
        try { parsed = JSON.parse(parsed); } catch {}
      }
      if (parsed && typeof parsed === "object" && (parsed.userId || parsed.email)) return parsed;
    }
  } catch {}

  // 3. Resilient multi-pass cookie decode (handles raw, single, and double URL encoded formats)
  try {
    const match = document.cookie.match(/(?:^|;\s*)libris_session=([^;]+)/);
    if (match) {
      let str = match[1];
      for (let i = 0; i < 5; i++) {
        try {
          const parsed = JSON.parse(str);
          if (parsed && typeof parsed === "object" && (parsed.userId || parsed.email)) return parsed;
          if (typeof parsed === "string") {
            str = parsed;
            continue;
          }
        } catch {
          try {
            const decoded = decodeURIComponent(str);
            if (decoded === str) break;
            str = decoded;
          } catch {
            break;
          }
        }
      }
    }
  } catch {}

  // 4. Fallback to Supabase auth token stored in localStorage
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && (key.startsWith("sb-") || key.includes("-auth-token"))) {
        const item = localStorage.getItem(key);
        if (item) {
          let parsed: any = null;
          try { parsed = JSON.parse(item); } catch {}
          if (typeof parsed === "string") {
            try { parsed = JSON.parse(parsed); } catch {}
          }
          const u = parsed?.user || parsed?.currentSession?.user;
          if (u && u.id) {
            const meta = u.user_metadata || {};
            const fullName = meta.full_name || meta.name || u.email?.split("@")[0] || "Scholar";
            return {
              userId: u.id,
              email: u.email || "",
              fullName,
              role: (meta.role as AppRole) || "user",
              avatarUrl: meta.avatar_url || meta.picture || undefined,
            };
          }
        }
      }
    }
  } catch {}

  // 5. Fallback to Supabase auth token stored in cookies
  try {
    const cookies = document.cookie.split(";");
    for (const c of cookies) {
      const trimmed = c.trim();
      if (trimmed.startsWith("sb-") && trimmed.includes("-auth-token=")) {
        const val = trimmed.split("=")[1];
        if (val) {
          let str = val;
          for (let i = 0; i < 3; i++) {
            try {
              let parsed = JSON.parse(str);
              if (typeof parsed === "string") {
                try { parsed = JSON.parse(parsed); } catch {}
              }
              const u = parsed?.user || parsed?.currentSession?.user;
              if (u && u.id) {
                const meta = u.user_metadata || {};
                const fullName = meta.full_name || meta.name || u.email?.split("@")[0] || "Scholar";
                return {
                  userId: u.id,
                  email: u.email || "",
                  fullName,
                  role: (meta.role as AppRole) || "user",
                  avatarUrl: meta.avatar_url || meta.picture || undefined,
                };
              }
            } catch {
              try {
                const dec = decodeURIComponent(str);
                if (dec === str) break;
                str = dec;
              } catch {
                break;
              }
            }
          }
        }
      }
    }
  } catch {}

  return null;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [role, setRole] = useState<AppRole | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [signingOut, setSigningOut] = useState<boolean>(false);

  // Apply stored session data to state
  const applySessionData = useCallback((data: StoredSessionData) => {
    const hydratedUser: User = {
      id: data.userId,
      email: data.email,
      aud: "authenticated",
      role: "authenticated",
      app_metadata: { role: data.role },
      user_metadata: { full_name: data.fullName, role: data.role },
      created_at: new Date().toISOString(),
    } as any;

    const cleanAvatar =
      data.avatarUrl && !data.avatarUrl.includes("images.unsplash.com")
        ? data.avatarUrl
        : null;

    if (data.avatarUrl && data.avatarUrl.includes("images.unsplash.com")) {
      data.avatarUrl = undefined;
      setSessionCookie(data);
    }

    const hydratedProfile: Profile = {
      id: data.userId,
      name: data.fullName,
      full_name: data.fullName,
      email: data.email,
      avatar_url: cleanAvatar,
      phone: null,
      bio: null,
      academic_title: null,
      institution: null,
      department: null,
      research_interests: [],
      role: data.role,
      is_suspended: false,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    };

    setUser(hydratedUser);
    setProfile(hydratedProfile);
    setRole(data.role);
    setLoading(false);
    setSessionCookie({ ...data, avatarUrl: cleanAvatar || undefined });
  }, []);

  const signIn = useCallback(
    async (email: string, password?: string): Promise<{ error: Error | null; role: AppRole }> => {
      setLoading(true);
      const cleanEmail = email.trim().toLowerCase();

      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: password || "",
        });

        if (error) {
          setLoading(false);
          return { error: new Error(error.message), role: "user" };
        }

        if (data.session && data.user) {
          setSession(data.session);
          setUser(data.user);

          // Fetch profile and role from live Supabase
          const { data: profData } = await supabase
            .from("profiles")
            .select("*")
            .eq("id", data.user.id)
            .maybeSingle();

          const { data: roleData } = await supabase
            .from("user_roles")
            .select("role")
            .eq("user_id", data.user.id)
            .maybeSingle();

          const prof: any = profData;

          if (prof?.is_suspended) {
            await supabase.auth.signOut().catch(() => {});
            setSession(null);
            setUser(null);
            setProfile(null);
            setRole(null);
            setSessionCookie(null);
            setLoading(false);
            return {
              error: new Error("Your account has been suspended. Please contact library administration."),
              role: "user",
            };
          }

          const resolvedRole: AppRole = (roleData as any)?.role || prof?.role || "user";
          setRole(resolvedRole);
          if (prof) setProfile(prof as Profile);

          setSessionCookie({
            userId: data.user.id,
            email: data.user.email || cleanEmail,
            fullName: prof?.full_name || data.user.user_metadata?.full_name || cleanEmail,
            role: resolvedRole,
            avatarUrl: prof?.avatar_url || undefined,
          });

          setLoading(false);
          return { error: null, role: resolvedRole };
        }
      } catch (err: any) {
        setLoading(false);
        return { error: new Error(err?.message || "Failed to sign in with Supabase credentials"), role: "user" };
      }

      setLoading(false);
      return { error: new Error("Authentication failed. Please verify your credentials."), role: "user" };
    },
    []
  );

  const signUp = useCallback(
    async (email: string, password: string, fullName: string): Promise<{ error: Error | null }> => {
      setLoading(true);
      const cleanEmail = email.trim().toLowerCase();

      try {
        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              role: "user",
            },
          },
        });

        if (error) {
          setLoading(false);
          return { error: new Error(error.message) };
        }

        if (data?.user) {
          // Create profile record in public.profiles table
          try {
            await (supabase.from("profiles") as any).upsert({
              id: data.user.id,
              name: fullName.trim(),
              full_name: fullName.trim(),
              email: cleanEmail,
              role: "user",
              is_suspended: false,
              created_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            });
          } catch {
            // Silently ignore or rely on trigger
          }

          try {
            await (supabase.from("user_roles") as any).upsert({
              user_id: data.user.id,
              role: "user",
            });
          } catch {
            // Silently ignore or rely on trigger
          }

          if (data.session) {
            setSession(data.session);
            setUser(data.user);
            setRole("user");
          }

          applySessionData({
            userId: data.user.id,
            email: cleanEmail,
            fullName: fullName.trim(),
            role: "user",
          });
        }
      } catch (err: any) {
        setLoading(false);
        return { error: new Error(err?.message || "Failed to complete Supabase registration") };
      }

      setLoading(false);
      return { error: null };
    },
    [applySessionData]
  );

  const signInWithGoogle = useCallback(
    async (targetRedirect?: string): Promise<{ error: Error | null; isUnconfigured?: boolean }> => {
      try {
        const origin = typeof window !== "undefined" ? window.location.origin : "";
        const destination = targetRedirect && targetRedirect !== "/" ? targetRedirect : "/dashboard";
        const callbackUrl = `${origin}/auth/callback?next=${encodeURIComponent(destination)}`;

        // 1. Proactive provider verification: probe server-side endpoint to check if Google is enabled in Supabase
        try {
          const statusRes = await fetch("/api/auth/google-status");
          if (statusRes.ok) {
            const statusData = await statusRes.json();
            if (statusData && statusData.enabled === false) {
              return {
                error: new Error(
                  statusData.message ||
                    "Unsupported provider: provider is not enabled in Supabase project dashboard."
                ),
                isUnconfigured: true,
              };
            }
          }
        } catch {
          // If status probe network encounters a transient glitch, proceed to Supabase OAuth with safeguards
        }

        // 2. Request OAuth authorization with skipBrowserRedirect: true so we retain full control
        const { data, error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: {
            redirectTo: callbackUrl,
            skipBrowserRedirect: true,
            queryParams: {
              access_type: "offline",
              prompt: "consent",
            },
          },
        });

        if (error) {
          const isUnconfigured =
            error.message.toLowerCase().includes("provider is not enabled") ||
            error.message.toLowerCase().includes("validation_failed");
          return { error: new Error(error.message), isUnconfigured };
        }

        if (data?.url) {
          // 3. Double-guard: inspect the authorize URL directly if possible
          try {
            const directCheck = await fetch(data.url, { method: "GET", redirect: "manual" });
            if (directCheck.status === 400) {
              const errBody = await directCheck.json().catch(() => null);
              if (
                errBody?.msg?.toLowerCase().includes("provider is not enabled") ||
                errBody?.error_code === "validation_failed"
              ) {
                return {
                  error: new Error(errBody.msg || "Unsupported provider: provider is not enabled"),
                  isUnconfigured: true,
                };
              }
            }
          } catch {
            // Opaque or CORS redirect means provider is active
          }

          // Safe navigation to provider
          if (typeof window !== "undefined") {
            window.location.assign(data.url);
          }
        }

        return { error: null };
      } catch (err: any) {
        return {
          error: new Error(err?.message || "Failed to initiate Google authentication"),
        };
      }
    },
    []
  );

  const signOut = useCallback(async () => {
    setSigningOut(true);
    setSessionCookie(null);
    try {
      // Race timeout guard (1200ms) so network stalls or browser lock issues never stall logout
      const signOutPromise = supabase.auth.signOut();
      const timeoutPromise = new Promise((resolve) => setTimeout(resolve, 1200));
      await Promise.race([signOutPromise, timeoutPromise]);
    } catch (err) {
      console.warn("Supabase auth signOut warning:", err);
    }
    setSession(null);
    setUser(null);
    setProfile(null);
    setRole(null);
    setSessionCookie(null);
  }, []);

  const syncUserProfile = useCallback(
    async (currentUser: User) => {
      try {
        const { data: profData } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", currentUser.id)
          .maybeSingle();

        const { data: roleData } = await supabase
          .from("user_roles")
          .select("role")
          .eq("user_id", currentUser.id)
          .maybeSingle();

        let prof: any = profData;

        if (prof?.is_suspended) {
          await supabase.auth.signOut().catch(() => {});
          setSession(null);
          setUser(null);
          setProfile(null);
          setRole(null);
          setSessionCookie(null);
          return;
        }

        const meta = currentUser.user_metadata || {};
        const metaFullName =
          meta.full_name ||
          meta.name ||
          [meta.given_name, meta.family_name].filter(Boolean).join(" ") ||
          currentUser.email?.split("@")[0] ||
          "Scholar";
        const metaAvatar = meta.avatar_url || meta.picture || null;
        const resolvedRole: AppRole =
          (roleData as any)?.role ||
          prof?.role ||
          "user";

        // If no profile found in database, synthesize & upsert
        if (!prof) {
          try {
            const { data: newProf } = await (supabase.from("profiles") as any)
              .upsert({
                id: currentUser.id,
                name: metaFullName,
                full_name: metaFullName,
                email: currentUser.email || "",
                avatar_url: metaAvatar,
                role: resolvedRole,
                is_suspended: false,
                academic_title: null,
                institution: null,
                department: null,
                research_interests: [],
              })
              .select("*")
              .maybeSingle();

            if (newProf) prof = newProf;

            await (supabase.from("user_roles") as any).upsert({
              user_id: currentUser.id,
              role: resolvedRole,
            });
          } catch {}
        }

        const liveAvatar =
          prof?.avatar_url && !prof.avatar_url.includes("images.unsplash.com")
            ? prof.avatar_url
            : metaAvatar && !metaAvatar.includes("images.unsplash.com")
            ? metaAvatar
            : undefined;

        if (prof) {
          setProfile({ ...prof, avatar_url: liveAvatar || null } as Profile);
        } else {
          setProfile({
            id: currentUser.id,
            name: metaFullName,
            full_name: metaFullName,
            email: currentUser.email || "",
            avatar_url: liveAvatar || null,
            phone: null,
            bio: null,
            academic_title: null,
            institution: null,
            department: null,
            research_interests: [],
            role: resolvedRole,
            is_suspended: false,
            created_at: new Date().toISOString(),
            updated_at: new Date().toISOString(),
          });
        }

        setRole(resolvedRole);
        setSessionCookie({
          userId: currentUser.id,
          email: currentUser.email || "",
          fullName: prof?.full_name || prof?.name || metaFullName,
          role: resolvedRole,
          avatarUrl: liveAvatar,
        });
      } catch (err) {
        console.error("Failed to sync user profile in useAuth:", err);
      }
    },
    []
  );

  const refresh = useCallback(async () => {
    try {
      const { data: { session: currentSession } } = await supabase.auth.getSession();
      if (currentSession?.user) {
        setSession(currentSession);
        setUser(currentSession.user);
        await syncUserProfile(currentSession.user);
        setLoading(false);
        return;
      }
    } catch {}

    const stored = getStoredSession();
    if (stored) {
      applySessionData(stored);
      setLoading(false);
      return;
    }
    setLoading(false);
  }, [applySessionData, syncUserProfile]);

  // Initial load
  useEffect(() => {
    let isMounted = true;

    const stored = getStoredSession();
    if (stored) {
      applySessionData(stored);
      if (isMounted) setLoading(false);
    } else {
      if (isMounted) setLoading(false);
    }

    // Call getSession with a race timeout guard (2500ms) so slow locks never stall rendering,
    // while distinguishing a real null session from a timeout so stale ghost sessions get cleared.
    const sessionPromise = supabase.auth
      .getSession()
      .then((res) => ({ timedOut: false, data: res.data, error: res.error }));
    const timeoutPromise = new Promise<{ timedOut: true; data: { session: null }; error: null }>((resolve) =>
      setTimeout(() => resolve({ timedOut: true, data: { session: null }, error: null }), 2500)
    );

    Promise.race([sessionPromise, timeoutPromise])
      .then(async ({ timedOut, data }: any) => {
        if (!isMounted) return;
        const initialSession = data?.session;
        if (initialSession?.user) {
          setSession(initialSession);
          setUser(initialSession.user);
          // Sync profile in background without blocking rendering
          syncUserProfile(initialSession.user).catch(() => {});
        } else if (!timedOut) {
          // Real Supabase session is gone/expired — clear any stale localStorage ghost session
          // so the UI never pretends to be logged in and surprise-redirects on /admin.
          setSession(null);
          setUser(null);
          setProfile(null);
          setRole(null);
          setSessionCookie(null);
        }
        setLoading(false);
      })
      .catch(() => {
        if (isMounted) setLoading(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, nextSession) => {
      if (!isMounted) return;
      if (nextSession?.user) {
        setSession(nextSession);
        setUser(nextSession.user);
        syncUserProfile(nextSession.user).catch(() => {});
        setLoading(false);
      } else if (event === "SIGNED_OUT" || event === "INITIAL_SESSION") {
        setSession(null);
        setUser(null);
        setProfile(null);
        setRole(null);
        setSessionCookie(null);
        setLoading(false);
      }
    });

    // Hard safety guard: Never allow the app to be stuck on loading for more than 500ms
    const safetyTimer = setTimeout(() => {
      if (isMounted) setLoading(false);
    }, 500);

    return () => {
      isMounted = false;
      clearTimeout(safetyTimer);
      subscription.unsubscribe();
    };
  }, [applySessionData, syncUserProfile]);

  const updateProfile = useCallback(
    async (updates: Partial<Profile>): Promise<{ error: Error | null; profile?: Profile }> => {
      if (!user) {
        return { error: new Error("No authenticated user found") };
      }

      // Strip privileged/immutable fields so updateProfile can never escalate role or suspension
      const {
        role: _ignoredRole,
        is_suspended: _ignoredSuspended,
        id: _ignoredId,
        email: _ignoredEmail,
        created_at: _ignoredCreatedAt,
        ...safeUpdates
      } = updates as Partial<Profile>;
      void _ignoredRole;
      void _ignoredSuspended;
      void _ignoredId;
      void _ignoredEmail;
      void _ignoredCreatedAt;

      try {
        const { data, error } = await (supabase
          .from("profiles") as any)
          .update(safeUpdates)
          .eq("id", user.id)
          .select("*")
          .maybeSingle();

        if (error) {
          // Fallback local update (e.g. for demo sessions or offline mode)
          const merged: Profile = {
            ...(profile || ({} as Profile)),
            ...safeUpdates,
            id: user.id,
            updated_at: new Date().toISOString(),
          } as Profile;

          setProfile(merged);
          setSessionCookie({
            userId: user.id,
            email: merged.email || user.email || "",
            fullName: merged.full_name || merged.name || "Scholar",
            role: merged.role || role || "user",
            avatarUrl: merged.avatar_url || undefined,
          });

          return { error: null, profile: merged };
        }

        const updated = (data as any) as Profile;
        setProfile(updated);
        setSessionCookie({
          userId: user.id,
          email: updated.email || user.email || "",
          fullName: updated.full_name || updated.name || "Scholar",
          role: updated.role || role || "user",
          avatarUrl: updated.avatar_url || undefined,
        });

        return { error: null, profile: updated };
      } catch {
        // Fallback local update (using sanitized safeUpdates only)
        const merged: Profile = {
          ...(profile || ({} as Profile)),
          ...safeUpdates,
          id: user.id,
          updated_at: new Date().toISOString(),
        } as Profile;

        setProfile(merged);
        setSessionCookie({
          userId: user.id,
          email: merged.email || user.email || "",
          fullName: merged.full_name || merged.name || "Scholar",
          role: merged.role || role || "user",
          avatarUrl: merged.avatar_url || undefined,
        });

        return { error: null, profile: merged };
      }
    },
    [user, profile, role]
  );

  const value: AuthContextValue = {
    user,
    session,
    profile,
    role,
    loading,
    signingOut,
    isAdmin: role === "admin",
    isSuspended: profile?.is_suspended ?? false,
    signIn,
    signUp,
    signInWithGoogle,
    signOut,
    refresh,
    updateProfile,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
