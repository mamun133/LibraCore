"use client";

import Link from "next/link";
import { BookOpen } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";

interface InstitutionalFooterProps {
  className?: string;
  isContainer?: boolean;
}

export function InstitutionalFooter({
  className,
  isContainer = false,
}: InstitutionalFooterProps) {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const isAdmin = profile?.role === "admin";

  const handleOpenHelp = () => {
    window.dispatchEvent(new CustomEvent("open-libracore-help-dialog"));
  };

  return (
    <footer
      className={cn(
        "w-full border-t border-border/60 text-xs text-muted-foreground mt-auto",
        isContainer
          ? "bg-background pt-6 pb-20 sm:pb-16"
          : "bg-transparent pt-5 pb-20 sm:pb-16",
        className
      )}
    >
      <div
        className={cn(
          "flex flex-col md:flex-row items-center justify-between gap-3",
          isContainer
            ? "mx-auto w-full max-w-[1880px] 2xl:max-w-[2048px] px-4 sm:px-6 lg:px-8 xl:px-10"
            : "w-full px-1"
        )}
      >
        {/* Brand Lockup & Copyright */}
        <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-2.5 gap-y-1 text-center md:text-left min-w-0">
          <div className="inline-flex items-center gap-1.5 shrink-0 whitespace-nowrap">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary">
              <BookOpen className="h-3 w-3" />
            </span>
            <span className="font-semibold text-foreground/90 tracking-tight whitespace-nowrap">
              LibraCore AI
            </span>
          </div>

          <span className="text-border/80 hidden sm:inline" aria-hidden="true">
            ·
          </span>

          <span className="text-[11px] text-muted-foreground/90 whitespace-nowrap">
            © {new Date().getFullYear()} {t("footer.rights")}
          </span>
        </div>

        {/* Utility Navigation Links */}
        <nav
          aria-label="Footer Navigation"
          className="flex flex-wrap items-center justify-center md:justify-end gap-x-5 gap-y-2 text-xs text-muted-foreground shrink-0"
        >
          <Link
            href="/"
            className="hover:text-foreground transition-colors duration-150 whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("nav.catalog")}
          </Link>
          <Link
            href="/categories"
            className="hover:text-foreground transition-colors duration-150 whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("nav.categories")}
          </Link>
          <Link
            href="/dashboard"
            className="hover:text-foreground transition-colors duration-150 whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("nav.myLibrary")}
          </Link>
          <button
            type="button"
            onClick={handleOpenHelp}
            className="hover:text-foreground transition-colors duration-150 cursor-pointer text-left whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("nav.helpGuide")}
          </button>
          {isAdmin && (
            <Link
              href="/admin"
              className="font-medium text-foreground/80 hover:text-foreground transition-colors duration-150 whitespace-nowrap rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
            >
              {t("nav.adminPortal")}
            </Link>
          )}
        </nav>
      </div>
    </footer>
  );
}
