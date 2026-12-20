import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import { checkUserHasPassword } from "@/lib/auth-password";
import type { Database } from "@/integrations/supabase/types";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const error = searchParams.get("error");
  const errorDescription = searchParams.get("error_description");

  // Determine redirect target (default to scholar dashboard)
  let next = searchParams.get("next") ?? "/dashboard";
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) {
    next = "/dashboard";
  }
  if (next === "/" || next.startsWith("/login")) {
    next = "/dashboard";
  }

  // Handle explicit OAuth errors from provider
  if (error || errorDescription) {
    const errorMsg =
      errorDescription || error || "Google authentication was cancelled or failed.";
    return NextResponse.redirect(
      `${origin}/login?error=${encodeURIComponent(errorMsg)}`
    );
  }

  if (code) {
    const forwardedHost = request.headers.get("x-forwarded-host");
    const isLocalEnv = process.env.NODE_ENV === "development";
    let targetOrigin = origin;
    if (!isLocalEnv && forwardedHost) {
      targetOrigin = `https://${forwardedHost}`;
    }

    const redirectUrl = `${targetOrigin}${next}`;
    const response = NextResponse.redirect(redirectUrl);

    // Create Supabase SSR client directly bound to the redirect response
    // so ALL session tokens (access_token, refresh_token, sb-*-auth-token) are written to response headers
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://puqhgzyzvheicbwngjfx.supabase.co";
    const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

    const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet: Array<{ name: string; value: string; options?: any }>) {
          cookiesToSet.forEach(({ name, value, options }) => {
            response.cookies.set(name, value, options);
          });
        },
      },
    });

    const { data, error: exchangeError } = await supabase.auth.exchangeCodeForSession(code);

    if (!exchangeError && data?.session?.user) {
      const user = data.session.user;
      const metadata = user.user_metadata || {};
      const rawFullName =
        metadata.full_name ||
        metadata.name ||
        [metadata.given_name, metadata.family_name].filter(Boolean).join(" ");
      const displayName =
        rawFullName?.trim() || user.email?.split("@")[0] || "Scholar";
      const avatarUrl = metadata.avatar_url || metadata.picture || null;

      let userRole = "user";

      // Synchronize profile and role in public tables
      try {
        const { data: existingProfile } = await supabase
          .from("profiles")
          .select("id, role, full_name, avatar_url, is_suspended")
          .eq("id", user.id)
          .maybeSingle();

        if ((existingProfile as any)?.is_suspended) {
          await supabase.auth.signOut().catch(() => {});
          return NextResponse.redirect(
            `${targetOrigin}/login?error=${encodeURIComponent(
              "Your account has been suspended. Please contact library administration."
            )}`
          );
        }

        if (existingProfile) {
          userRole = (existingProfile as any).role || "user";
          if (avatarUrl && !(existingProfile as any).avatar_url) {
            await (supabase.from("profiles") as any)
              .update({ avatar_url: avatarUrl })
              .eq("id", user.id);
          }
        } else {
          await (supabase.from("profiles") as any).insert({
            id: user.id,
            name: displayName,
            full_name: displayName,
            email: user.email || "",
            avatar_url: avatarUrl,
            role: "user",
            is_suspended: false,
            academic_title: null,
            institution: null,
            department: null,
            research_interests: [],
          });

          await (supabase.from("user_roles") as any)
            .insert({
              user_id: user.id,
              role: "user",
            })
            .select()
            .maybeSingle();
        }
      } catch (profileErr) {
        console.error("Profile sync error in auth/callback:", profileErr);
      }

      // Persist libris_session cookie for fast client hydration
      const sessionData = {
        userId: user.id,
        email: user.email || "",
        fullName: displayName,
        role: userRole,
        avatarUrl: avatarUrl || undefined,
      };

      const projectRef = (() => {
        try {
          return new URL(supabaseUrl).hostname.split(".")[0];
        } catch {
          return "puqhgzyzvheicbwngjfx";
        }
      })();

      const encodedSessionData = encodeURIComponent(JSON.stringify(sessionData));

      const safeInlineJson = (value: unknown) =>
        JSON.stringify(value)
          .replace(/</g, "\\u003c")
          .replace(/>/g, "\\u003e")
          .replace(/&/g, "\\u0026")
          .replace(/\u2028/g, "\\u2028")
          .replace(/\u2029/g, "\\u2029");

      // First-time OAuth users without a password are offered an optional password setup screen once
      const hasExistingPassword = await checkUserHasPassword(supabase, user);
      const needsPasswordSetup =
        !hasExistingPassword && !user.user_metadata?.password_setup_prompted;
      const finalRedirectUrl = needsPasswordSetup
        ? `${targetOrigin}/auth/setup-password?next=${encodeURIComponent(next)}`
        : redirectUrl;

      // Build HTML hydration bridge response with Set-Cookie headers
      const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Authenticating Scholar | LibraCore</title>
</head>
<body style="margin:0;background:#090d16;color:#e2e8f0;display:flex;align-items:center;justify-content:center;height:100vh;font-family:system-ui,-apple-system,sans-serif;">
  <div style="text-align:center;">
    <div style="display:inline-block;width:38px;height:38px;border:3px solid rgba(99,102,241,0.25);border-top-color:#6366f1;border-radius:50%;animation:spin 0.75s linear infinite;"></div>
    <p style="margin-top:16px;font-size:13px;letter-spacing:0.04em;color:#94a3b8;font-family:ui-monospace,monospace;">Synchronizing scholar credentials...</p>
  </div>
  <style>@keyframes spin{to{transform:rotate(360deg)}}</style>
  <script>
    (function() {
      try {
        var data = ${safeInlineJson(sessionData)};
        localStorage.setItem("libris_session", JSON.stringify(data));
        sessionStorage.setItem("libris_session", JSON.stringify(data));
        var sbKey = ${safeInlineJson(`sb-${projectRef}-auth-token`)};
        var rawSession = ${safeInlineJson(data.session)};
        if (rawSession) {
          localStorage.setItem(sbKey, JSON.stringify(rawSession));
        }
      } catch (e) {
        console.warn("[OAuth Bridge] Storage write notice:", e);
      }
      window.location.replace(${safeInlineJson(finalRedirectUrl)});
    })();
  </script>
</body>
</html>`;

      const bridgeResponse = new NextResponse(html, {
        status: 200,
        headers: {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store, no-cache, must-revalidate",
        },
      });

      // Transfer all Supabase session cookies
      response.cookies.getAll().forEach((cookie) => {
        bridgeResponse.cookies.set(cookie.name, cookie.value, {
          path: "/",
          maxAge: 604800,
          sameSite: "lax",
          secure: !isLocalEnv,
          httpOnly: false,
        });
      });

      // Set libris_session cookie
      bridgeResponse.cookies.set("libris_session", encodedSessionData, {
        path: "/",
        maxAge: 604800,
        sameSite: "lax",
        secure: !isLocalEnv,
        httpOnly: false,
      });

      return bridgeResponse;
    }

    if (exchangeError) {
      console.error("OAuth code exchange error:", exchangeError);
      return NextResponse.redirect(
        `${origin}/login?error=${encodeURIComponent(
          exchangeError.message || "Unable to exchange Google authorization code"
        )}`
      );
    }
  }

  // Fallback for missing code
  return NextResponse.redirect(
    `${origin}/login?error=${encodeURIComponent(
      "Missing authorization code from Google"
    )}`
  );
}
