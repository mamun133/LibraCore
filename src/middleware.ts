import { updateSession } from "@/integrations/supabase/middleware";
import type { NextRequest } from "next/server";

export async function middleware(request: NextRequest) {
  return await updateSession(request);
}

export const config = {
  matcher: [
    /*
     * Match all request paths except for the ones starting with:
     * - _next/static (static files)
     * - _next/image (image optimization files)
     * - _not-found (internal Next.js 404 page)
     * - favicon.svg (favicon file)
     * - sw.js / service worker scripts
     * - public assets (svg, png, jpg, jpeg, gif, webp, ico, pdf)
     */
    "/((?!_next/static|_next/image|_not-found|favicon.svg|sw\\.js|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|pdf)$).*)",
  ],
};
