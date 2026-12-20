"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  Menu,
  LogOut,
  User as UserIcon,
  LayoutDashboard,
  Bookmark,
  Search,
  HelpCircle,
  ChevronRight,
  Building2,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { UserAvatar } from "@/components/shared/user-avatar";
import { ThemeToggle } from "@/components/layout/theme-toggle";
import { LanguageToggle } from "@/components/layout/language-toggle";
import { NotificationsPopover } from "@/components/layout/notifications-popover";
import { HelpDialog } from "@/components/layout/help-dialog";
import { toast } from "sonner";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage, type TranslationKey } from "@/lib/i18n";
import { PUBLIC_NAV_LINKS, USER_NAV_LINKS, ADMIN_NAV_LINKS } from "@/lib/constants";
import { cn } from "@/lib/utils";

const NAV_LABEL_KEYS: Record<string, TranslationKey> = {
  "/": "nav.catalog",
  "/categories": "nav.categories",
  "/dashboard": "nav.myLibrary",
  "/admin": "nav.adminConsole",
};

export function Navbar() {
  const { user, profile, role, isAdmin, signOut } = useAuth();
  const { t } = useLanguage();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [navSearch, setNavSearch] = useState("");
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  const handleSignOut = async () => {
    setMobileOpen(false);
    try {
      await signOut();
    } catch (err) {
      console.error("Sign out error:", err);
    } finally {
      if (typeof window !== "undefined") {
        window.location.replace("/login");
      } else {
        router.replace("/login");
      }
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (navSearch.trim()) {
      router.push(`/?q=${encodeURIComponent(navSearch.trim())}`);
    }
  };

  const isHydratedUser = mounted ? user : null;
  const isHydratedAdmin = mounted ? isAdmin : false;

  const navLinks = isHydratedAdmin
    ? ADMIN_NAV_LINKS
    : isHydratedUser
    ? USER_NAV_LINKS
    : PUBLIC_NAV_LINKS;

  const rawDisplayName = profile?.full_name || profile?.name || (user?.email ? user.email.split("@")[0] : "Member");
  const displayName = rawDisplayName.replace(/\s*\((?:Admin|Reader)\)/gi, "").trim();
  const rawInstitution = profile?.institution || "";
  const rawDept = profile?.department || "";
  const affiliationText =
    rawInstitution && rawDept && rawDept !== rawInstitution
      ? `${rawInstitution} · ${rawDept}`
      : rawInstitution || rawDept;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/90 backdrop-blur-md supports-[backdrop-filter]:bg-background/70">
      <div className="mx-auto flex h-16 w-full max-w-[1880px] 2xl:max-w-[2048px] items-center justify-between gap-2 sm:gap-4 px-3 sm:px-6 lg:px-8 xl:px-10">
        {/* Brand Logo & Desktop Nav Links */}
        <div className="flex items-center gap-4 lg:gap-6 xl:gap-8 min-w-0 shrink-0">
          <Link href="/" className="flex items-center gap-2 sm:gap-2.5 font-semibold tracking-tight text-foreground group shrink-0">
            <div className="flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-xl bg-gradient-to-tr from-indigo-600 to-indigo-500 text-white shadow-sm shadow-indigo-500/25 transition-transform group-hover:scale-105 shrink-0">
              <BookOpen className="h-4 w-4 sm:h-5 sm:w-5" />
            </div>
            <div className="flex flex-col">
              <span className="text-sm sm:text-base font-semibold tracking-tight leading-tight flex items-center gap-1 whitespace-nowrap">
                LibraCore<span className="text-primary font-bold">AI</span>
              </span>
              <span className="text-[9px] sm:text-[10px] text-muted-foreground font-medium uppercase tracking-wider whitespace-nowrap">
                Digital Library
              </span>
            </div>
          </Link>

          {/* Desktop Navigation Links */}
          <nav className="hidden lg:flex items-center gap-1">
            {navLinks.map((item) => {
              const active = pathname === item.href;
              const translatedLabel = NAV_LABEL_KEYS[item.href]
                ? t(NAV_LABEL_KEYS[item.href])
                : item.label;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-xs font-medium transition-colors",
                    active
                      ? "bg-secondary text-foreground font-medium shadow-2xs border border-border/60"
                      : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  {translatedLabel}
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Global Academic Search Bar matching Google AI Studio pill */}
        <button
          type="button"
          onClick={() => {
            window.dispatchEvent(new CustomEvent("open-libris-command-palette"));
          }}
          className="hidden md:flex items-center relative flex-1 min-w-0 max-w-md xl:max-w-lg mx-2 text-left cursor-pointer group"
          title={t("nav.searchPlaceholder")}
        >
          <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors shrink-0" />
          <div className="h-9 w-full rounded-full bg-secondary/60 border border-border/70 pl-9 pr-4 text-xs text-muted-foreground flex items-center shadow-2xs group-hover:bg-secondary group-hover:border-border transition-all select-none overflow-hidden">
            <span className="truncate">{t("catalog.searchPlaceholder")}</span>
          </div>
        </button>

        {/* Right Action Icons & Profile */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Language Switcher (English / Bangla) */}
          <LanguageToggle compact />

          {/* Theme Toggle (Light / Dark) */}
          <ThemeToggle />

          {/* Institutional Notifications Center */}
          <NotificationsPopover />

          {mounted && user ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  className="group relative flex items-center justify-center rounded-full h-10 w-10 sm:h-9 sm:w-9 p-0.5 border border-border/80 bg-secondary/40 hover:bg-secondary/80 hover:border-primary/50 transition-all duration-200 outline-none focus-visible:ring-2 focus-visible:ring-primary select-none cursor-pointer"
                  title={displayName}
                  aria-label="User Account Menu"
                >
                  <UserAvatar
                    name={displayName}
                    path={profile?.avatar_url}
                    className="h-full w-full rounded-full ring-1 ring-border/80 group-hover:ring-primary/40 transition-all"
                  />
                  <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-background shadow-xs" />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                sideOffset={8}
                className="w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl border border-border/80 bg-popover/95 backdrop-blur-xl shadow-xl shadow-black/10 dark:shadow-black/50 p-2 space-y-1.5 text-popover-foreground"
              >
                {/* Scholar Identity Header Card */}
                <div className="stagger-option rounded-xl p-3 bg-secondary/35 border border-border/60 hover:bg-secondary/50 transition-colors">
                  <div className="flex items-center gap-3">
                    <div className="relative shrink-0">
                      <UserAvatar
                        name={displayName}
                        path={profile?.avatar_url}
                        className="h-10 w-10 ring-1 ring-border/80 shadow-2xs"
                      />
                      {/* Active Status Pip (Crisp, static, non-distracting) */}
                      <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-500 ring-2 ring-popover shadow-2xs" />
                    </div>

                    <div className="flex-1 min-w-0">
                      {/* Name & Academic Role Badge */}
                      <div className="flex items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <h4 className="text-xs font-semibold text-foreground truncate tracking-tight">
                            {displayName}
                          </h4>
                          {isAdmin && (
                            <span title="Institutional Administrator">
                              <ShieldCheck className="h-3.5 w-3.5 text-primary shrink-0" />
                            </span>
                          )}
                        </div>
                        <span
                          className={cn(
                            "shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full border tracking-wide select-none capitalize",
                            isAdmin
                              ? "bg-primary/10 text-primary border-primary/25 font-semibold"
                              : "bg-background/80 text-muted-foreground border-border/70"
                          )}
                        >
                          {isAdmin ? "Admin" : "Scholar"}
                        </span>
                      </div>

                      {/* Scholar Email Address (Clean Dedicated Row) */}
                      <p className="text-[11px] text-muted-foreground truncate font-normal mt-0.5" title={user.email}>
                        {user.email}
                      </p>
                    </div>
                  </div>

                  {/* Academic Affiliation Tier */}
                  {affiliationText && (
                    <div
                      className="mt-2.5 pt-2 border-t border-border/50 flex items-center gap-1.5 text-[11px] text-muted-foreground min-w-0"
                      title={affiliationText}
                    >
                      <Building2 className="h-3.5 w-3.5 text-muted-foreground/70 shrink-0" />
                      <span className="truncate font-medium text-[10.5px]">{affiliationText}</span>
                    </div>
                  )}
                </div>

                {/* Academic Workspace Section */}
                <div className="space-y-0.5 px-0.5">
                  <p className="px-2 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                    {t("menu.workspaceSection")}
                  </p>

                  <DropdownMenuItem asChild>
                    <Link
                      href="/dashboard"
                      className="group flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer hover:bg-secondary/70 focus:bg-secondary/70 transition-all outline-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground border border-border/70 group-hover:bg-primary/15 group-hover:text-primary group-hover:border-primary/25 transition-all">
                          <LayoutDashboard className="h-3.5 w-3.5" />
                        </div>
                        <div className="flex flex-col text-left min-w-0">
                          <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                            {t("menu.myWorkspace")}
                          </span>
                          <span className="text-[10px] text-muted-foreground">{t("menu.myWorkspaceSub")}</span>
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-muted-foreground group-hover:translate-x-0.5 transition-all" />
                    </Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem asChild>
                    <Link
                      href="/dashboard?tab=saved"
                      className="group flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer hover:bg-secondary/70 focus:bg-secondary/70 transition-all outline-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground border border-border/70 group-hover:bg-primary/15 group-hover:text-primary group-hover:border-primary/25 transition-all">
                          <Bookmark className="h-3.5 w-3.5" />
                        </div>
                        <div className="flex flex-col text-left min-w-0">
                          <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                            {t("menu.savedBooks")}
                          </span>
                          <span className="text-[10px] text-muted-foreground">{t("menu.savedBooksSub")}</span>
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-muted-foreground group-hover:translate-x-0.5 transition-all" />
                    </Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem asChild>
                    <Link
                      href="/dashboard?tab=profile"
                      className="group flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer hover:bg-secondary/70 focus:bg-secondary/70 transition-all outline-none"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground border border-border/70 group-hover:bg-primary/15 group-hover:text-primary group-hover:border-primary/25 transition-all">
                          <UserIcon className="h-3.5 w-3.5" />
                        </div>
                        <div className="flex flex-col text-left min-w-0">
                          <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                            {t("nav.profile")}
                          </span>
                          <span className="text-[10px] text-muted-foreground">{t("menu.profileSub")}</span>
                        </div>
                      </div>
                      <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-muted-foreground group-hover:translate-x-0.5 transition-all" />
                    </Link>
                  </DropdownMenuItem>

                  <DropdownMenuItem
                    onClick={() => {
                      window.dispatchEvent(new CustomEvent("open-libracore-help-dialog"));
                    }}
                    className="group flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer hover:bg-secondary/70 focus:bg-secondary/70 transition-all outline-none"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-secondary text-muted-foreground border border-border/70 group-hover:bg-primary/15 group-hover:text-primary group-hover:border-primary/25 transition-all">
                        <HelpCircle className="h-3.5 w-3.5" />
                      </div>
                      <div className="flex flex-col text-left min-w-0">
                        <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                          {t("nav.helpGuide")}
                        </span>
                        <span className="text-[10px] text-muted-foreground">{t("menu.helpSub")}</span>
                      </div>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-muted-foreground group-hover:translate-x-0.5 transition-all" />
                  </DropdownMenuItem>
                </div>

                {/* System & Tools Section */}
                {isAdmin && (
                  <div className="pt-1.5 border-t border-border/60 space-y-0.5 px-0.5">
                    <p className="px-2 pt-1 pb-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
                      {t("menu.systemSection")}
                    </p>
                    <DropdownMenuItem asChild>
                      <Link
                        href="/admin"
                        className="group flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer hover:bg-secondary/70 focus:bg-secondary/70 transition-all outline-none"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary border border-primary/20 group-hover:bg-primary/20 group-hover:border-primary/30 transition-all">
                            <ShieldCheck className="h-3.5 w-3.5" />
                          </div>
                          <div className="flex flex-col text-left min-w-0">
                            <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors">
                              {t("nav.adminConsole")}
                            </span>
                            <span className="text-[10px] text-muted-foreground">{t("menu.adminSub")}</span>
                          </div>
                        </div>
                        <ChevronRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-muted-foreground group-hover:translate-x-0.5 transition-all" />
                      </Link>
                    </DropdownMenuItem>
                  </div>
                )}

                {/* Sign Out Footer */}
                <div className="pt-1.5 border-t border-border/60 px-0.5">
                  <DropdownMenuItem
                    onClick={handleSignOut}
                    className="group flex items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium cursor-pointer text-destructive hover:bg-destructive/10 focus:bg-destructive/10 transition-all outline-none"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-destructive/10 text-destructive border border-destructive/20 group-hover:bg-destructive group-hover:text-destructive-foreground transition-all">
                        <LogOut className="h-3.5 w-3.5" />
                      </div>
                      <span className="text-xs font-semibold text-destructive">
                        {t("nav.signOut")}
                      </span>
                    </div>
                    <ChevronRight className="h-3.5 w-3.5 text-destructive/40 group-hover:text-destructive group-hover:translate-x-0.5 transition-transform" />
                  </DropdownMenuItem>
                </div>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <div className="hidden sm:flex items-center gap-2 shrink-0">
              <Button asChild variant="ghost" size="sm" className="text-xs px-3 font-semibold text-muted-foreground hover:text-foreground whitespace-nowrap">
                <Link href="/login">{t("nav.signIn")}</Link>
              </Button>
              <Button asChild size="sm" className="text-xs px-3.5 shadow-2xs bg-primary text-primary-foreground font-semibold hover:bg-primary/90 whitespace-nowrap">
                <Link href="/register">{t("landing.register")}</Link>
              </Button>
            </div>
          )}

          {/* Mobile Spotlight Search Button */}
          <Button
            variant="ghost"
            size="icon"
            className="md:hidden h-10 w-10 text-muted-foreground hover:text-foreground"
            title="Open Search Palette (⌘K)"
            onClick={() => window.dispatchEvent(new CustomEvent("open-libris-command-palette"))}
          >
            <Search className="h-4 w-4" />
          </Button>

          {/* Mobile Hamburger Menu */}
          <div className="lg:hidden">
            <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
              <SheetTrigger asChild>
                <Button variant="ghost" size="icon" className="h-10 w-10">
                  <Menu className="h-5 w-5" />
                  <span className="sr-only">Toggle navigation menu</span>
                </Button>
              </SheetTrigger>
              <SheetContent side="right" className="w-[min(300px,85vw)] p-6">
                <SheetTitle className="flex items-center gap-2 text-left mb-6">
                  <BookOpen className="h-5 w-5 text-primary" /> LibraCore AI
                </SheetTitle>
                <div className="flex flex-col gap-2">
                  {/* Mobile Search */}
                  <form onSubmit={(e) => { setMobileOpen(false); handleSearchSubmit(e); }} className="relative mb-3">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                    <Input
                      type="search"
                      placeholder={t("nav.searchPlaceholder")}
                      value={navSearch}
                      onChange={(e) => setNavSearch(e.target.value)}
                      className="h-9 pl-9 text-xs"
                    />
                  </form>

                  {navLinks.map((item) => (
                    <Link
                      key={item.href}
                      href={item.href}
                      onClick={() => setMobileOpen(false)}
                      className={cn(
                        "rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                        pathname === item.href
                          ? "bg-primary/10 text-primary font-bold"
                          : "text-muted-foreground hover:bg-muted"
                      )}
                    >
                      {NAV_LABEL_KEYS[item.href] ? t(NAV_LABEL_KEYS[item.href]) : item.label}
                    </Link>
                  ))}
                  {mounted && user ? (
                    <div className="mt-6 flex flex-col gap-2.5 pt-4 border-t border-border">
                      <Link
                        href="/dashboard?tab=profile"
                        onClick={() => setMobileOpen(false)}
                        className="flex items-center gap-2.5 px-2 py-2 rounded-xl hover:bg-secondary/60 transition-colors"
                      >
                        <UserAvatar
                          name={displayName}
                          path={profile?.avatar_url}
                          className="h-9 w-9 shrink-0"
                        />
                        <div className="flex flex-col min-w-0 flex-1">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span className="text-xs font-semibold truncate text-foreground">
                              {displayName}
                            </span>
                            {isAdmin && (
                              <ShieldCheck className="h-3.5 w-3.5 text-emerald-500 shrink-0" />
                            )}
                            <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 capitalize shrink-0">
                              {role}
                            </span>
                          </div>
                          <span className="text-[11px] text-muted-foreground truncate font-mono mt-0.5">
                            {user.email}
                          </span>
                        </div>
                      </Link>

                      <div className="flex flex-col gap-2 pt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full justify-start h-10 rounded-xl text-xs font-medium gap-2 border-border/80 text-foreground hover:bg-muted"
                          onClick={() => {
                            setMobileOpen(false);
                            window.dispatchEvent(new CustomEvent("open-libracore-help-dialog"));
                          }}
                        >
                          <HelpCircle className="h-3.5 w-3.5" /> {t("nav.helpGuide")}
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="w-full justify-start h-10 rounded-xl text-xs font-semibold gap-2 border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                          onClick={async () => {
                            setMobileOpen(false);
                            await handleSignOut();
                          }}
                        >
                          <LogOut className="h-3.5 w-3.5" /> {t("nav.signOut")}
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="mt-6 flex flex-col gap-2 pt-4 border-t border-border">
                      <Button asChild variant="outline" className="w-full justify-center">
                        <Link href="/login" onClick={() => setMobileOpen(false)}>{t("nav.signIn")}</Link>
                      </Button>
                      <Button asChild className="w-full justify-center">
                        <Link href="/register" onClick={() => setMobileOpen(false)}>{t("landing.register")}</Link>
                      </Button>
                    </div>
                  )}
                </div>
              </SheetContent>
            </Sheet>
          </div>
        </div>
      </div>

      {/* Global Academic Repository Help Dialog */}
      <HelpDialog hideTrigger />
    </header>
  );
}
