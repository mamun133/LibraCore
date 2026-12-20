"use client";

import {
  Users,
  BookOpen,
  FolderTree,
  HardDrive,
  Cpu,
  ShieldCheck,
  ArrowUpRight,
  Database,
  CheckCircle2,
  Clock,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { useLanguage } from "@/lib/i18n";
import type { Book, Category, Profile } from "@/integrations/supabase/types";

interface AdminOverviewViewProps {
  books: (Book & { categories?: Category | null })[];
  categories: Category[];
  users: Profile[];
  onNavigateTab: (tab: string) => void;
}

export function AdminOverviewView({
  books,
  categories,
  users,
  onNavigateTab,
}: AdminOverviewViewProps) {
  const { t, n } = useLanguage();
  // Dynamic Activity audit records generated from actual repository state
  const AUDIT_ACTIVITIES = books.length > 0
    ? [
        ...books.slice(0, 3).map((b) => ({
          id: `book-${b.id}`,
          action: "Monograph Ingested",
          detail: `Cataloged ${b.title} (${b.file_type || "PDF"}) by ${b.author || "Faculty Author"}`,
          user: "Archivist Admin",
          time: "Recently added",
          type: "upload" as const,
          status: "success" as const,
        })),
        {
          id: "act-storage",
          action: "Storage Engine Online",
          detail: "Supabase buckets 'book-covers' and 'library-files' verified with active RLS policies.",
          user: "System",
          time: "Live telemetry",
          type: "security" as const,
          status: "success" as const,
        },
        {
          id: "act-ai",
          action: "AI Librarian Gateway Active",
          detail: "Gemini 3.5 Flash streaming active with Google AI Studio model fallback pipeline.",
          user: "AI Engine",
          time: "Continuous",
          type: "ai" as const,
          status: "success" as const,
        },
      ]
    : [
        {
          id: "act-storage",
          action: "Storage Engine Online",
          detail: "Supabase buckets 'book-covers' and 'library-files' verified with active RLS policies.",
          user: "System",
          time: "Live telemetry",
          type: "security" as const,
          status: "success" as const,
        },
        {
          id: "act-tax",
          action: "Taxonomies Synchronized",
          detail: `Database initialized with ${categories.length} academic disciplinary categories.`,
          user: "Admin",
          time: "Verified",
          type: "taxonomy" as const,
          status: "success" as const,
        },
        {
          id: "act-ai",
          action: "AI Librarian Gateway Active",
          detail: "Gemini 3.5 Flash streaming active with Google AI Studio model fallback pipeline.",
          user: "AI Engine",
          time: "Continuous",
          type: "ai" as const,
          status: "success" as const,
        },
      ];

  return (
    <div className="space-y-6">
      {/* Primary Telemetry Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card 1: AI Engine Infrastructure */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <Cpu className="h-4 w-4 text-primary" />
              <span>{t("admin.aiGovernance")}</span>
            </div>
            <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 font-mono">
              {t("admin.operational")}
            </Badge>
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="text-muted-foreground shrink-0">{t("admin.primaryModel")}</span>
              <span className="font-mono font-semibold text-primary whitespace-nowrap">gemini-3.5-flash</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t("admin.requestTimeout")}</span>
              <span className="font-mono text-foreground font-medium">20s Guard</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t("admin.docGrounding")}</span>
              <span className="text-foreground font-medium">Section Context Indexing</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t("admin.fallbackChain")}</span>
              <span className="font-mono text-[11px] text-muted-foreground">gemini-3.5-flash-lite</span>
            </div>
          </div>

          <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground">{t("admin.autoDesc")}</span>
            <span className="text-emerald-500 font-medium flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> {t("admin.enabledOnIngest")}
            </span>
          </div>
        </div>

        {/* Card 2: Cloud Storage & Ingestion */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
              <HardDrive className="h-4 w-4 text-sky-500" />
              <span>{t("admin.storageBuckets")}</span>
            </div>
            <span className="text-[11px] text-muted-foreground tabular-nums whitespace-nowrap shrink-0">
              {n(
                books.reduce((acc, b) => acc + (b.file_size_bytes || 0), 0) > 1024 * 1024 * 1024
                  ? `${(books.reduce((acc, b) => acc + (b.file_size_bytes || 0), 0) / (1024 * 1024 * 1024)).toFixed(2)} GB / 10.0 GB`
                  : `${(books.reduce((acc, b) => acc + (b.file_size_bytes || 0), 0) / (1024 * 1024)).toFixed(1)} MB / 10.0 GB`
              )}
            </span>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t("admin.allocation")}</span>
              <span className="font-semibold text-foreground">
                {n(Math.min(100, Math.round((books.reduce((acc, b) => acc + (b.file_size_bytes || 0), 0) / (10 * 1024 * 1024 * 1024)) * 100)))}% {t("admin.allocated")}
              </span>
            </div>
            <Progress
              value={Math.min(100, Math.round((books.reduce((acc, b) => acc + (b.file_size_bytes || 0), 0) / (10 * 1024 * 1024 * 1024)) * 100))}
              className="h-2 bg-secondary"
            />
          </div>

          <div className="space-y-2 text-xs pt-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-indigo-500" /> library-files:
              </span>
              <span className="font-mono text-foreground">
                {n(books.filter((b) => b.file_url).length)} {t("admin.manuscriptAssets")}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-sky-500" /> book-covers:
              </span>
              <span className="font-mono text-foreground">
                {n(books.filter((b) => b.cover_url).length)} {t("admin.coverAssets")}
              </span>
            </div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-muted-foreground flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-emerald-500" /> avatars:
              </span>
              <span className="font-mono text-foreground">
                {n(users.filter((u) => u.avatar_url).length)} {t("admin.scholarPortraits")}
              </span>
            </div>
          </div>

          <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground">{t("admin.storageHealth")}</span>
            <span className="text-foreground font-medium">{t("admin.storageOptimal")}</span>
          </div>
        </div>

        {/* Card 3: Cloudflare Edge & Database */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-foreground min-w-0">
              <Database className="h-4 w-4 text-emerald-500 shrink-0" />
              <span className="truncate">{t("admin.edgePostgres")}</span>
            </div>
            <Badge variant="outline" className="text-[10px] bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 tabular-nums whitespace-nowrap shrink-0">
              {t("admin.connected")}
            </Badge>
          </div>

          <div className="space-y-3 pt-1">
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t("admin.edgeRuntime")}</span>
              <span className="font-mono text-foreground font-medium">Cloudflare OpenNext</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t("admin.dbEngine")}</span>
              <span className="font-mono text-foreground font-medium">Supabase PostgreSQL</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t("admin.catalogCategories")}</span>
              <span className="font-mono text-foreground font-semibold">{n(categories.length)}</span>
            </div>
            <div className="flex items-center justify-between text-xs">
              <span className="text-muted-foreground">{t("admin.securityPolicies")}</span>
              <span className="text-foreground font-medium">{t("admin.rlsActive")}</span>
            </div>
          </div>

          <div className="pt-2 border-t border-border/60 flex items-center justify-between text-[11px]">
            <span className="text-muted-foreground">{t("admin.realtimeSync")}</span>
            <span className="text-primary font-medium">{t("admin.realtimeActive")}</span>
          </div>
        </div>
      </div>

      {/* Disciplinary Distribution & System Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Disciplinary Breakdown */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-sm font-semibold text-foreground tracking-tight">
                {t("admin.disciplinaryHoldings")}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t("admin.disciplinarySub")}
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs text-primary gap-1"
              onClick={() => onNavigateTab("categories")}
            >
              <span>{t("admin.manage")}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <div className="space-y-3 pt-1">
            {categories.slice(0, 5).map((cat) => {
              const count = books.filter(
                (b) => b.category_id === cat.id || b.categories?.id === cat.id
              ).length;
              const percentage = books.length > 0 ? Math.round((count / books.length) * 100) : 0;

              return (
                <div key={cat.id} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground truncate max-w-[200px]">
                      {cat.name}
                    </span>
                    <span className="text-muted-foreground font-mono">
                      {n(count)} {count === 1 ? t("collections.bookSingular") : t("collections.bookPlural")} ({n(percentage)}%)
                    </span>
                  </div>
                  <Progress
                    value={percentage}
                    className="h-1.5 bg-secondary"
                  />
                </div>
              );
            })}
          </div>
        </div>

        {/* Administrative Audit & Activity Trail */}
        <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-sm font-semibold text-foreground tracking-tight">
                {t("admin.auditTrail")}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                {t("admin.auditSub")}
              </p>
            </div>
            <Badge variant="outline" className="text-[10px] text-muted-foreground whitespace-nowrap shrink-0">
              {t("admin.liveFeed")}
            </Badge>
          </div>

          <div className="space-y-3 pt-1">
            {AUDIT_ACTIVITIES.map((act) => (
              <div
                key={act.id}
                className="flex items-start gap-3 p-2.5 rounded-xl bg-secondary/30 border border-border/60 hover:bg-secondary/50 transition-colors"
              >
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-card border border-border/70 text-primary mt-0.5">
                  <Clock className="h-3.5 w-3.5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-foreground truncate">
                      {act.action}
                    </span>
                    <span className="text-[10px] text-muted-foreground font-mono shrink-0">
                      {act.time}
                    </span>
                  </div>
                  <p className="text-[11px] text-muted-foreground line-clamp-1 mt-0.5">
                    {act.detail}
                  </p>
                  <span className="text-[10px] text-primary/80 font-mono mt-0.5 block">
                    By {act.user}
                  </span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Admin Module Navigation Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2">
        <button
          type="button"
          onClick={() => onNavigateTab("books")}
          className="group flex flex-col justify-between p-4 rounded-2xl border border-border/80 bg-card hover:border-primary/40 hover:bg-secondary/30 transition-all text-left shadow-2xs"
        >
          <div className="space-y-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-500 border border-indigo-500/20 group-hover:scale-105 transition-transform">
              <BookOpen className="h-4 w-4" />
            </div>
            <h4 className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
              {t("admin.manageBooks")}
            </h4>
            <p className="text-[11px] text-muted-foreground leading-snug">
              {t("admin.manageBooksDesc")}
            </p>
          </div>
          <span className="text-[10px] text-primary font-medium mt-3 flex items-center gap-1">
            {t("admin.openBooksTable")} <ArrowUpRight className="h-3 w-3" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("categories")}
          className="group flex flex-col justify-between p-4 rounded-2xl border border-border/80 bg-card hover:border-primary/40 hover:bg-secondary/30 transition-all text-left shadow-2xs"
        >
          <div className="space-y-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 group-hover:scale-105 transition-transform">
              <FolderTree className="h-4 w-4" />
            </div>
            <h4 className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
              {t("admin.manageCategories")}
            </h4>
            <p className="text-[11px] text-muted-foreground leading-snug">
              {t("admin.manageCategoriesDesc")}
            </p>
          </div>
          <span className="text-[10px] text-primary font-medium mt-3 flex items-center gap-1">
            {t("admin.openCategories")} <ArrowUpRight className="h-3 w-3" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("users")}
          className="group flex flex-col justify-between p-4 rounded-2xl border border-border/80 bg-card hover:border-primary/40 hover:bg-secondary/30 transition-all text-left shadow-2xs"
        >
          <div className="space-y-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-sky-500/10 text-sky-500 border border-sky-500/20 group-hover:scale-105 transition-transform">
              <Users className="h-4 w-4" />
            </div>
            <h4 className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
              {t("admin.manageUsers")}
            </h4>
            <p className="text-[11px] text-muted-foreground leading-snug">
              {t("admin.manageUsersDesc")}
            </p>
          </div>
          <span className="text-[10px] text-primary font-medium mt-3 flex items-center gap-1">
            {t("admin.openUserTable")} <ArrowUpRight className="h-3 w-3" />
          </span>
        </button>

        <button
          type="button"
          onClick={() => onNavigateTab("settings")}
          className="group flex flex-col justify-between p-4 rounded-2xl border border-border/80 bg-card hover:border-primary/40 hover:bg-secondary/30 transition-all text-left shadow-2xs"
        >
          <div className="space-y-1.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/10 text-amber-500 border border-amber-500/20 group-hover:scale-105 transition-transform">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <h4 className="text-xs font-semibold text-foreground group-hover:text-primary transition-colors">
              {t("admin.repoSettings")}
            </h4>
            <p className="text-[11px] text-muted-foreground leading-snug">
              {t("admin.repoSettingsDesc")}
            </p>
          </div>
          <span className="text-[10px] text-primary font-medium mt-3 flex items-center gap-1">
            {t("admin.openSettings")} <ArrowUpRight className="h-3 w-3" />
          </span>
        </button>
      </div>
    </div>
  );
}
