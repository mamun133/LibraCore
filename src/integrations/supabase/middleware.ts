import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "./types";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://placeholder.supabase.co";
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "placeholder-anon-key";

/**
 * Session refresh and role-based route guard middleware.
 * Runs on Edge runtime (Cloudflare Workers / Pages & Next.js).
 */
export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  });

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        supabaseResponse = NextResponse.next({
          request,
        });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  // IMPORTANT: Do not run code between createServerClient and
  // supabase.auth.getUser().
  let verifiedUser: any = null;
  let activeUser = null;
  let activeRole: string | null = null;

  try {
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (
      authError &&
      (authError.code === "refresh_token_not_found" ||
        authError.code === "invalid_refresh_token" ||
        authError.message?.toLowerCase().includes("refresh token"))
    ) {
      // Purge stale Supabase auth cookies so the browser stops retrying a revoked refresh token
      request.cookies.getAll().forEach((cookie) => {
        if (cookie.name.startsWith("sb-") || cookie.name === "libris_session") {
          supabaseResponse.cookies.set(cookie.name, "", {
            path: "/",
            maxAge: 0,
            expires: new Date(0),
          });
        }
      });
    } else {
      verifiedUser = user;
      activeUser = user;
    }
  } catch {}

  // Fallback to libris_session cookie for resilient client session hydration
  if (!activeUser) {
    const rawCookie = request.cookies.get("libris_session")?.value;
    if (rawCookie) {
      let str = rawCookie;
      for (let i = 0; i < 5; i++) {
        try {
          const parsed = JSON.parse(str);
          if (parsed && typeof parsed === "object" && (parsed.userId || parsed.id)) {
            activeUser = { id: parsed.userId || parsed.id, email: parsed.email } as any;
            activeRole = parsed.role || "user";
            break;
          }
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
  }

  const pathname = request.nextUrl.pathname;

  // Skip redirect logic during build-time static page generation
  if (
    process.env.NEXT_PHASE === "phase-production-build" ||
    request.headers.has("x-prerender-revalidate") ||
    pathname.startsWith("/_not-found")
  ) {
    return supabaseResponse;
  }

  // Allow auth callbacks and API routes to pass through untouched
  if (pathname.startsWith("/auth/") || pathname.startsWith("/api/")) {
    return supabaseResponse;
  }

  // Redirect verified authenticated users away from /login and /register
  // (Requires verifiedUser to prevent infinite /admin <-> /login loops with stale cookies)
  if (pathname === "/login" || pathname === "/register") {
    if (verifiedUser) {
      const url = request.nextUrl.clone();
      url.pathname = activeRole === "admin" ? "/admin" : "/";
      return NextResponse.redirect(url);
    }
    return supabaseResponse;
  }

  // Public routes: /reset-password is accessible without signing in
  if (pathname === "/reset-password") {
    return supabaseResponse;
  }

  // Canonicalize /landing to / so the index route (/) is always the landing page for guests
  if (pathname === "/landing") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // Root URL (/) is accessible to both guests and members:
  // - If unauthenticated: src/app/page.tsx renders the Landing Page
  // - If authenticated: src/app/page.tsx renders the Catalog Explorer ("this screen")
  if (pathname === "/") {
    return supabaseResponse;
  }

  // Protect all internal academic repository routes:
  // /dashboard, /admin, /catalog, /books, /categories
  // If unauthenticated, redirect to the landing page at /
  const isProtectedPath =
    pathname.startsWith("/dashboard") ||
    pathname.startsWith("/admin") ||
    pathname.startsWith("/catalog") ||
    pathname.startsWith("/books") ||
    pathname.startsWith("/categories");

  if (isProtectedPath && !activeUser) {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    return NextResponse.redirect(url);
  }

  // Protect /admin routes (strictly requires verified Supabase Auth session + DB 'admin' role)
  if (pathname.startsWith("/admin")) {
    if (!verifiedUser?.id) {
      const url = request.nextUrl.clone();
      url.pathname = "/login";
      url.searchParams.set("redirectTo", pathname);
      return NextResponse.redirect(url);
    }

    const { data: roleData } = await supabase
      .from("user_roles")
      .select("role")
      .eq("user_id", verifiedUser.id)
      .eq("role", "admin")
      .maybeSingle();

    let hasAdmin = !!roleData;
    if (!hasAdmin) {
      const { data: profData } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", verifiedUser.id)
        .eq("role", "admin")
        .maybeSingle();
      hasAdmin = !!profData;
    }

    if (!hasAdmin) {
      const url = request.nextUrl.clone();
      url.pathname = "/dashboard";
      return NextResponse.redirect(url);
    }
  }

  return supabaseResponse;
}
