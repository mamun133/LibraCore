"use client";

import { Globe } from "lucide-react";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

interface LanguageToggleProps {
  className?: string;
  compact?: boolean;
}

export function LanguageToggle({ className, compact = false }: LanguageToggleProps) {
  const { locale, toggleLocale, t } = useLanguage();
  const isBangla = locale === "bn";
  const label = isBangla ? t("nav.switchToEnglish") : t("nav.switchToBangla");

  return (
    <button
      type="button"
      onClick={toggleLocale}
      aria-label={label}
      title={label}
      data-testid="language-toggle"
      className={cn(
        "inline-flex items-center justify-center gap-1.5 rounded-lg text-xs font-semibold text-muted-foreground hover:text-foreground hover:bg-muted/80 transition-colors cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary active:scale-95",
        compact ? "h-8 px-2" : "h-9 px-2.5",
        className
      )}
    >
      <Globe className="h-4 w-4 shrink-0" />
      <span className="leading-none tracking-tight">
        {isBangla ? "EN" : "বাং"}
      </span>
    </button>
  );
}
