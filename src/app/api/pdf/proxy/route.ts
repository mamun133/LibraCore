import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/integrations/supabase/server";
import { isRestrictedHost } from "@/lib/ssrf";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      return NextResponse.json({ error: "Authentication required." }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const targetUrl = searchParams.get("url");

    if (!targetUrl) {
      return NextResponse.json(
        { error: "Missing required 'url' search parameter." },
        { status: 400 }
      );
    }

    // Support local public assets directly (preventing self-proxy recursion loops)
    if (targetUrl.startsWith("/") && !targetUrl.startsWith("//") && !targetUrl.startsWith("/api/")) {
      const origin = req.nextUrl.origin;
      const res = await fetch(`${origin}${targetUrl}`);
      if (!res.ok) {
        return NextResponse.json(
          { error: `Failed to fetch local PDF: ${res.statusText}` },
          { status: res.status }
        );
      }
      const buffer = await res.arrayBuffer();
      return new NextResponse(buffer, {
        headers: {
          "Content-Type": "application/pdf",
          "Cache-Control": "private, max-age=3600",
        },
      });
    }

    // SSRF Sentinel: Validated redirect following loop
    let currentUrl = targetUrl;
    const maxRedirects = 3;
    let response: Response | null = null;

    for (let hop = 0; hop <= maxRedirects; hop++) {
      let parsed: URL;
      try {
        parsed = new URL(currentUrl);
      } catch {
        return NextResponse.json(
          { error: "Malformed URL provided. Only valid HTTP and HTTPS URLs are permitted." },
          { status: 400 }
        );
      }

      if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
        return NextResponse.json(
          { error: "Invalid URL protocol. Only HTTP and HTTPS are permitted." },
          { status: 400 }
        );
      }

      // SSRF Sentinel: Reject private, loopback, or cloud instance metadata targets
      if (isRestrictedHost(parsed.hostname)) {
        return NextResponse.json(
          { error: "Access to internal, loopback, or cloud metadata network addresses is prohibited." },
          { status: 403 }
        );
      }

      const res = await fetch(currentUrl, {
        redirect: "manual",
        headers: {
          "User-Agent": "LibrisAI-Academic-Proxy/1.0",
          Accept: "application/pdf,application/octet-stream,*/*",
        },
      });

      // Handle HTTP redirects securely by validating every redirection target
      if (res.status >= 300 && res.status < 400) {
        if (hop === maxRedirects) {
          return NextResponse.json(
            { error: "Too many redirects encountered while fetching PDF." },
            { status: 508 }
          );
        }
        const location = res.headers.get("location");
        if (!location) {
          return NextResponse.json(
            { error: `Redirect response from ${parsed.hostname} missing Location header.` },
            { status: 502 }
          );
        }
        try {
          currentUrl = new URL(location, currentUrl).toString();
        } catch {
          return NextResponse.json(
            { error: "Invalid redirect Location URL encountered." },
            { status: 400 }
          );
        }
        continue;
      }

      response = res;
      break;
    }

    if (!response) {
      return NextResponse.json(
        { error: "Failed to obtain response from upstream resource." },
        { status: 502 }
      );
    }

    if (!response.ok) {
      return NextResponse.json(
        { error: `Upstream resource returned HTTP ${response.status}: ${response.statusText}` },
        { status: response.status }
      );
    }

    const arrayBuffer = await response.arrayBuffer();

    return new NextResponse(arrayBuffer, {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="monograph.pdf"',
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch (err: unknown) {
    console.error("[PDF Proxy Error]:", err);
    const errorMessage = err instanceof Error ? err.message : String(err);
    return NextResponse.json(
      { error: errorMessage || "Internal server error fetching PDF" },
      { status: 500 }
    );
  }
}
