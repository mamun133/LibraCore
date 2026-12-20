import { NextResponse } from "next/server";

/**
 * Service Worker self-unregister and cache purger route handler.
 * Serves /sw.js directly via Next.js App Router with HTTP 200,
 * completely preventing any /sw.js 404 errors from legacy worker registrations.
 */
export async function GET() {
  const scriptContent = `/**
 * LibraCore - Service Worker Self-Unregister & Cache Purger
 */
self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      // 1. Clear all browser cache storage keys
      if ("caches" in self) {
        try {
          const cacheNames = await caches.keys();
          await Promise.all(cacheNames.map((name) => caches.delete(name)));
        } catch (err) {
          console.warn("[sw.js] Failed to clear caches:", err);
        }
      }

      // 2. Unregister this service worker registration completely
      try {
        await self.registration.unregister();
      } catch (err) {
        console.warn("[sw.js] Failed to unregister service worker:", err);
      }

      // 3. Claim all clients
      try {
        await self.clients.claim();
      } catch (err) {
        console.warn("[sw.js] Failed to claim clients:", err);
      }
    })()
  );
});
`;

  return new NextResponse(scriptContent, {
    status: 200,
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "no-cache, no-store, must-revalidate",
    },
  });
}

