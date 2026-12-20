"use client";

import { useEffect, type ReactNode } from "react";
import { useRouter, usePathname, useSearchParams } from "next/navigation";
import Link from "next/link";
import {
  ShieldAlert,
  LayoutDashboard,
  Bookmark,
  BookOpen,
  FolderTree,
  Users,
  Settings,
  Compass,
  Download,
  ArrowUpRight,
  FolderKanban,
  PenTool,
  Plus,
} from "lucide-react";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import type { AppRole } from "@/integrations/supabase/types";
import { cn } from "@/lib/utils";
import { PrecisionCenteredLoader } from "@/components/shared/precision-loader";

interface RoleLayoutProps {
  allow: AppRole;
  children: ReactNode;
  activeTab?: string;
  onTabChange?: (tab: string) => void;
}

export function RoleLayout({
  allow,
  children,
  activeTab: controlledActiveTab,
  onTabChange,
}: RoleLayoutProps) {
  const { user, role, loading, isSuspended } = useAuth();
  const { t } = useLanguage();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const currentTab = controlledActiveTab || searchParams.get("tab") || "overview";

  useEffect(() => {
    if (loading) return;

    if (!user) {
      router.replace("/login");
      return;
    }

    if (allow === "admin" && role !== "admin") {
      router.replace("/dashboard");
    }
  }, [user, role, loading, allow, router]);

  if (loading || !user || (allow === "admin" && role !== "admin")) {
    return <PrecisionCenteredLoader label="Verifying scholar permissions..." />;
  }

  // Suspended Account Screen
  if (isSuspended && role !== "admin") {
    return (
      <div className="flex-1 flex w-full flex-col items-center justify-center my-auto min-h-[calc(100vh-14rem)] text-center px-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-destructive/10 text-destructive mb-4">
          <ShieldAlert className="h-8 w-8" />
        </div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground">
          {t("role.suspendedTitle")}
        </h2>
        <p className="mt-2 max-w-md text-sm text-muted-foreground">
          {t("role.suspendedDesc")}
        </p>
      </div>
    );
  }

  const isUserDashboard = allow === "user";

  const userWorkspaceTabs = [
    { id: "overview", label: t("sidebar.overview"), icon: LayoutDashboard },
    { id: "loans", label: t("sidebar.loans"), icon: BookOpen },
    { id: "saved", label: t("sidebar.saved"), icon: Bookmark },
    { id: "collections", label: t("sidebar.collections"), icon: FolderKanban },
    { id: "notebooks", label: t("sidebar.notebooks"), icon: PenTool },
    { id: "requests", label: t("sidebar.requests"), icon: Plus },
    { id: "history", label: t("sidebar.history"), icon: Download },
  ];

  return (
    <div className="flex min-h-[calc(100vh-5rem)] w-full flex-col lg:flex-row items-start gap-6 xl:gap-8 pt-0 pb-8">
      {/* Role Sidebar Column */}
      <div className="w-full lg:w-72 xl:w-80 2xl:w-[340px] shrink-0">
        <aside className="w-full lg:w-72 xl:w-80 2xl:w-[340px] flex flex-col rounded-2xl border border-border/70 bg-card p-4 shadow-2xs space-y-4 lg:sticky lg:top-20 z-20 max-h-[calc(100vh-6rem)] overflow-y-auto scrollbar-none">
          <div className="space-y-3.5">
          {/* Header Title */}
          <div className="border-b border-border/60 pb-2.5 px-1">
            <h2 className="text-sm font-semibold text-foreground/95 tracking-tight">
              {isUserDashboard ? t("sidebar.memberWorkspace") : t("sidebar.adminHeader")}
            </h2>
          </div>

          {/* Navigation Links */}
          <nav className="flex flex-wrap lg:flex-col gap-1 lg:gap-0.5 text-xs sm:text-sm pb-1 lg:pb-0">
            {isUserDashboard ? (
              userWorkspaceTabs.map((tab) => {
                const Icon = tab.icon;
                const isActive = currentTab === tab.id;

                if (onTabChange) {
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => onTabChange(tab.id)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl px-3 h-9 font-medium transition-colors duration-150 shrink-0 whitespace-nowrap text-xs text-left cursor-pointer w-auto lg:w-full border",
                        isActive
                          ? "bg-secondary text-foreground border-border/80 shadow-2xs"
                          : "text-muted-foreground border-transparent hover:bg-secondary/60 hover:text-foreground"
                      )}
                    >
                      <Icon className={cn("h-4 w-4 shrink-0 transition-colors", isActive ? "text-primary" : "text-muted-foreground")} />
                      <span>{tab.label}</span>
                    </button>
                  );
                }

                return (
                  <Link
                    key={tab.id}
                    href={tab.id === "overview" ? "/dashboard" : `/dashboard?tab=${tab.id}`}
                    className={cn(
                      "flex items-center gap-2.5 rounded-xl px-3 h-9 font-medium transition-colors duration-150 shrink-0 whitespace-nowrap text-xs border",
                      isActive
                        ? "bg-secondary text-foreground border-border/80 shadow-2xs"
                        : "text-muted-foreground border-transparent hover:bg-secondary/60 hover:text-foreground"
                    )}
                  >
                    <Icon className={cn("h-4 w-4 shrink-0 transition-colors", isActive ? "text-primary" : "text-muted-foreground")} />
                    <span>{tab.label}</span>
                  </Link>
                );
              })
            ) : (
              <>
                <Link
                  href="/admin"
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 h-9 font-medium transition-colors duration-150 shrink-0 whitespace-nowrap text-xs border",
                    pathname === "/admin" && (!searchParams.get("tab") || currentTab === "overview")
                      ? "bg-secondary text-foreground border-border/70 shadow-2xs"
                      : "text-muted-foreground border-transparent hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  <LayoutDashboard className="h-4 w-4 shrink-0" />
                  <span>{t("sidebar.adminDashboard")}</span>
                </Link>

                <Link
                  href="/admin?tab=books"
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 h-9 font-medium transition-colors duration-150 shrink-0 whitespace-nowrap text-xs border",
                    currentTab === "books"
                      ? "bg-secondary text-foreground border-border/70 shadow-2xs"
                      : "text-muted-foreground border-transparent hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  <BookOpen className="h-4 w-4 shrink-0" />
                  <span>{t("sidebar.adminBooks")}</span>
                </Link>

                <Link
                  href="/admin?tab=loans"
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 h-9 font-medium transition-colors duration-150 shrink-0 whitespace-nowrap text-xs border",
                    currentTab === "loans"
                      ? "bg-secondary text-foreground border-border/70 shadow-2xs"
                      : "text-muted-foreground border-transparent hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  <FolderKanban className="h-4 w-4 shrink-0" />
                  <span>{t("sidebar.adminCirculation")}</span>
                </Link>

                <Link
                  href="/admin?tab=categories"
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 h-9 font-medium transition-colors duration-150 shrink-0 whitespace-nowrap text-xs border",
                    currentTab === "categories"
                      ? "bg-secondary text-foreground border-border/70 shadow-2xs"
                      : "text-muted-foreground border-transparent hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  <FolderTree className="h-4 w-4 shrink-0" />
                  <span>{t("sidebar.adminCategories")}</span>
                </Link>

                <Link
                  href="/admin?tab=users"
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 h-9 font-medium transition-colors duration-150 shrink-0 whitespace-nowrap text-xs border",
                    currentTab === "users"
                      ? "bg-secondary text-foreground border-border/70 shadow-2xs"
                      : "text-muted-foreground border-transparent hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  <Users className="h-4 w-4 shrink-0" />
                  <span>{t("sidebar.adminUsers")}</span>
                </Link>

                <Link
                  href="/admin?tab=settings"
                  className={cn(
                    "flex items-center gap-2.5 rounded-xl px-3 h-9 font-medium transition-colors duration-150 shrink-0 whitespace-nowrap text-xs border",
                    currentTab === "settings"
                      ? "bg-secondary text-foreground border-border/70 shadow-2xs"
                      : "text-muted-foreground border-transparent hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  <Settings className="h-4 w-4 shrink-0" />
                  <span>{t("sidebar.adminSettings")}</span>
                </Link>
              </>
            )}
          </nav>

          {/* External Repository Discovery */}
          {isUserDashboard && (
            <div className="hidden lg:block space-y-1.5 pt-2.5 border-t border-border/70">
              <p className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground px-1">
                {t("sidebar.exploreLibrary")}
              </p>
              <div className="space-y-0.5 text-xs">
                <Link
                  href="/"
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors group"
                >
                  <span className="flex items-center gap-2">
                    <Compass className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
                    <span>{t("dashboard.browseCatalog")}</span>
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-primary transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
                <Link
                  href="/categories"
                  className="flex items-center justify-between px-2.5 py-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-secondary/60 transition-colors group"
                >
                  <span className="flex items-center gap-2">
                    <FolderTree className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
                    <span>{t("nav.categories")}</span>
                  </span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-primary transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </Link>
              </div>
            </div>
          )}
        </div>
      </aside>
      </div>

      {/* Main Workspace Area (Expands fluidly across desktop) */}
      <section className="flex-1 min-w-0 w-full">
        {children}
      </section>
    </div>
  );
}
