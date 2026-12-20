"use client";

import { useState, useEffect, type ReactNode } from "react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useAuth } from "@/hooks/use-auth";
import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { Navbar } from "@/components/layout/navbar";

const ChatWidget = dynamic(
  () => import("@/components/layout/chat-widget").then((mod) => mod.ChatWidget),
  { ssr: false }
);

const CommandMenu = dynamic(
  () => import("@/components/shared/command-menu").then((mod) => mod.CommandMenu),
  { ssr: false }
);

/** Routes that bypass the standard AppShell chrome (navbar, footer, chat widget) */
const AUTH_ROUTES = ["/login", "/register", "/reset-password"];

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const isAuthRoute = AUTH_ROUTES.some(
    (route) => pathname === route || pathname?.startsWith(`${route}/`)
  );

  // Auth pages and unauthenticated guests on the index route (/) render bare —
  // LandingPage provides its own dedicated floating capsule header and footer
  const isGuestOnIndex = pathname === "/" && (!mounted || !user);
  if (isAuthRoute || isGuestOnIndex) {
    return <>{children}</>;
  }

  // Catalog Screen (/) uses an application-style fixed viewport layout:
  // Zero window scroll, navbar fixed, left panel fixed, top controls fixed,
  // ONLY the monograph book cards scroll internally.
  if (pathname === "/") {
    return (
      <div className="min-h-screen lg:h-screen w-full max-w-full bg-background bg-atmospheric-glow flex flex-col overflow-x-hidden lg:overflow-hidden text-foreground">
        <Navbar />
        <main className="flex-1 min-h-0 mx-auto w-full max-w-[1880px] 2xl:max-w-[2048px] min-w-0 px-4 pt-3.5 pb-2 sm:px-6 lg:px-8 xl:px-10 overflow-x-hidden lg:overflow-hidden flex flex-col">
          {children}
        </main>
        <ChatWidget />
        <CommandMenu />
      </div>
    );
  }

  const hasInlineAiPanel = Boolean(
    pathname?.startsWith("/books/") && pathname !== "/books"
  );

  return (
    <div className="min-h-screen w-full max-w-full bg-background bg-atmospheric-glow flex flex-col justify-between overflow-x-clip text-foreground">
      <div className="w-full flex-1 flex flex-col min-h-0">
        <Navbar />
        <main className="mx-auto w-full max-w-[1880px] 2xl:max-w-[2048px] min-w-0 px-4 pt-4 pb-20 sm:px-6 sm:pb-24 lg:px-8 xl:px-10 overflow-x-clip flex-1 flex flex-col">
          {children}
        </main>
      </div>

      <InstitutionalFooter isContainer />
      {!hasInlineAiPanel && <ChatWidget />}
      <CommandMenu />
    </div>
  );
}
