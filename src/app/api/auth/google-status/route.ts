import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!supabaseUrl) {
      return NextResponse.json({
        enabled: false,
        configured: false,
        message: "NEXT_PUBLIC_SUPABASE_URL is not configured",
      });
    }

    // Ping Supabase GoTrue authorize endpoint with redirect: manual
    const res = await fetch(`${supabaseUrl}/auth/v1/authorize?provider=google`, {
      method: "GET",
      redirect: "manual",
      headers: {
        Accept: "application/json, text/html",
      },
    });

    // If Supabase returns 400 Bad Request, provider is disabled
    if (res.status === 400) {
      const data = await res.json().catch(() => null);
      const isProviderDisabled =
        data?.msg?.toLowerCase().includes("provider is not enabled") ||
        data?.error_code === "validation_failed";

      if (isProviderDisabled) {
        return NextResponse.json({
          enabled: false,
          configured: false,
          code: 400,
          errorCode: data?.error_code || "validation_failed",
          message:
            data?.msg ||
            "Unsupported provider: provider is not enabled in Supabase project dashboard.",
          projectId: "puqhgzyzvheicbwngjfx",
          redirectUri: `${supabaseUrl}/auth/v1/callback`,
        });
      }
    }

    // Any 3xx redirect or 2xx response indicates the provider is enabled and active
    return NextResponse.json({
      enabled: true,
      configured: true,
      status: res.status,
    });
  } catch (err: any) {
    // If network or timeout occurs, return safe fallback state
    return NextResponse.json({
      enabled: false,
      configured: false,
      fallback: true,
      message: err?.message || "Unable to reach Supabase authentication service",
    });
  }
}

