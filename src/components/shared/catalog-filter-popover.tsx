"use client";

import React, { useState } from "react";
import {
  SlidersHorizontal,
  RotateCcw,
  Check,
  Calendar,
  Shield,
  FileText,
  BookOpen,
  Headphones,
  Layers,
  ChevronDown,
  Sparkles,
  TrendingUp,
  Eye,
  CheckCircle2,
  Unlock,
} from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";

export interface FilterCriteria {
  minYear: number;
  maxYear: number;
  accessTier: "all" | "open-access" | "peer-reviewed";
  format: "ALL" | "PDF" | "EPUB" | "AUDIO";
  sortBy: "popular" | "recent" | "citations" | "year";
}

export const DEFAULT_FILTER_CRITERIA: FilterCriteria = {
  minYear: 2010,
  maxYear: 2026,
  accessTier: "all",
  format: "ALL",
  sortBy: "popular",
};

interface CatalogFilterPopoverProps {
  criteria: FilterCriteria;
  onCriteriaChange: (criteria: FilterCriteria) => void;
  onReset: () => void;
  totalResultsCount?: number;
}

export function CatalogFilterPopover({
  criteria,
  onCriteriaChange,
  onReset,
  totalResultsCount,
}: CatalogFilterPopoverProps) {
  const { t, n } = useLanguage();
  const [open, setOpen] = useState(false);

  const activeFiltersCount = [
    criteria.minYear > 2010 || criteria.maxYear < 2026,
    criteria.accessTier !== "all",
    criteria.format !== "ALL",
    criteria.sortBy !== "popular",
  ].filter(Boolean).length;

  const updateCriteria = (updates: Partial<FilterCriteria>) => {
    onCriteriaChange({
      ...criteria,
      ...updates,
    });
  };

  const handleReset = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    onReset();
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant={activeFiltersCount > 0 ? "default" : "outline"}
          size="sm"
          className={cn(
            "h-9 px-3 text-xs font-semibold gap-1.5 shadow-2xs rounded-lg transition-colors duration-150 select-none group",
            activeFiltersCount > 0
              ? "bg-primary text-primary-foreground hover:bg-primary/90"
              : "border-border/80 bg-card hover:bg-secondary/60 text-foreground"
          )}
          aria-label={t("filter.title")}
          title={t("filter.subtitle")}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          <span>{t("catalog.filter")}</span>

          {criteria.format !== "ALL" && (
            <span
              className={cn(
                "rounded-full px-1.5 py-0.2 text-[10px] font-mono font-bold tracking-tight uppercase",
                activeFiltersCount > 0
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-primary/10 text-primary"
              )}
            >
              {criteria.format}
            </span>
          )}

          {activeFiltersCount > (criteria.format !== "ALL" ? 1 : 0) && (
            <span
              className={cn(
                "rounded-full px-1.5 py-0.2 text-[10px] font-mono font-bold",
                activeFiltersCount > 0
                  ? "bg-primary-foreground/20 text-primary-foreground"
                  : "bg-primary/10 text-primary"
              )}
            >
              {activeFiltersCount}
            </span>
          )}

          <ChevronDown
            className={cn(
              "h-3 w-3 opacity-60 transition-transform duration-200",
              open && "rotate-180"
            )}
          />
        </Button>
      </PopoverTrigger>

      <PopoverContent
        align="end"
        sideOffset={8}
        className="w-[calc(100vw-2rem)] sm:w-[410px] max-w-[410px] max-h-[85vh] overflow-y-auto scrollbar-none rounded-2xl border border-border/80 bg-popover/95 backdrop-blur-xl shadow-xl shadow-black/10 dark:shadow-black/50 p-2.5 sm:p-3 space-y-3 text-popover-foreground"
      >
        {/* Header Card (Matching Scholar Profile Identity Card Style) */}
        <div className="rounded-xl p-3 bg-secondary/35 border border-border/60 transition-colors">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary border border-primary/20 shrink-0 shadow-2xs">
              <SlidersHorizontal className="h-4 w-4" />
            </div>

            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between gap-1.5">
                <h4 className="text-xs font-semibold text-foreground truncate tracking-tight">
                  {t("filter.title")}
                </h4>
                <span
                  className={cn(
                    "shrink-0 text-[10px] font-medium px-2 py-0.5 rounded-full border tracking-wide select-none capitalize",
                    activeFiltersCount > 0
                      ? "bg-primary/10 text-primary border-primary/25 font-semibold"
                      : "bg-background/80 text-muted-foreground border-border/70"
                  )}
                >
                  {activeFiltersCount > 0 ? `${n(activeFiltersCount)} ${t("filter.active")}` : t("filter.default")}
                </span>
              </div>

              <p className="text-[11px] text-muted-foreground truncate font-normal mt-0.5">
                {totalResultsCount !== undefined
                  ? `${t("filter.showingPrefix")} ${n(totalResultsCount)} ${t("filter.showingSuffix")}`
                  : t("filter.subtitle")}
              </p>
            </div>
          </div>

          {/* Quick Active Reset Tier if filters active */}
          {activeFiltersCount > 0 && (
            <div className="mt-2.5 pt-2 border-t border-border/50 flex items-center justify-between text-[11px] text-muted-foreground">
              <span className="text-[10.5px]">{t("filter.overridesActive")}</span>
              <button
                type="button"
                onClick={handleReset}
                className="inline-flex items-center gap-1 font-semibold text-primary hover:text-primary/80 transition-colors cursor-pointer select-none"
              >
                <RotateCcw className="h-3 w-3" />
                <span>{t("filter.resetAll")}</span>
              </button>
            </div>
          )}
        </div>

        {/* 1. RESOURCE FORMAT (Integrated from previous toolbar tabs) */}
        <div className="space-y-1.5 px-0.5">
          <div className="flex items-center justify-between px-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              {t("filter.format")}
            </p>
            {criteria.format !== "ALL" && (
              <span className="text-[10px] font-mono font-medium text-primary">
                {t("filter.selected")}: {criteria.format}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {[
              {
                id: "ALL" as const,
                label: t("filter.allFormats"),
                icon: Layers,
                desc: t("filter.allFormatsDesc"),
              },
              {
                id: "PDF" as const,
                label: "PDF",
                icon: FileText,
                desc: t("filter.pdfDesc"),
              },
              {
                id: "EPUB" as const,
                label: "ePub",
                icon: BookOpen,
                desc: t("filter.epubDesc"),
              },
              {
                id: "AUDIO" as const,
                label: "Audio",
                icon: Headphones,
                desc: t("filter.audioDesc"),
              },
            ].map((fmt) => {
              const Icon = fmt.icon;
              const isSelected = criteria.format === fmt.id;
              return (
                <button
                  key={fmt.id}
                  type="button"
                  onClick={() => updateCriteria({ format: fmt.id })}
                  className={cn(
                    "flex items-center gap-2.5 p-2 rounded-xl text-left border transition-all cursor-pointer outline-none select-none",
                    isSelected
                      ? "bg-primary/10 border-primary/40 text-foreground shadow-2xs ring-1 ring-primary/25"
                      : "bg-secondary/25 border-border/60 text-muted-foreground hover:bg-secondary/60 hover:text-foreground hover:border-border"
                  )}
                >
                  <div
                    className={cn(
                      "flex h-7 w-7 items-center justify-center rounded-lg border shrink-0 transition-colors",
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary"
                        : "bg-secondary text-muted-foreground border-border/70"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between">
                      <span
                        className={cn(
                          "text-xs truncate tracking-tight",
                          isSelected ? "font-bold text-foreground" : "font-medium"
                        )}
                      >
                        {fmt.label}
                      </span>
                      {isSelected && <Check className="h-3 w-3 text-primary shrink-0 ml-1" />}
                    </div>
                    <p className="text-[10px] text-muted-foreground truncate">{fmt.desc}</p>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2. ACCESS & REVIEW TIER */}
        <div className="space-y-1.5 px-0.5">
          <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
            {t("filter.accessTier")}
          </p>

          <div className="grid grid-cols-3 gap-1.5">
            {[
              {
                id: "all" as const,
                label: t("filter.allTiers"),
                icon: Shield,
              },
              {
                id: "open-access" as const,
                label: t("filter.openAccess"),
                icon: Unlock,
              },
              {
                id: "peer-reviewed" as const,
                label: t("filter.peerReviewed"),
                icon: CheckCircle2,
              },
            ].map((tier) => {
              const Icon = tier.icon;
              const isSelected = criteria.accessTier === tier.id;
              return (
                <button
                  key={tier.id}
                  type="button"
                  onClick={() => updateCriteria({ accessTier: tier.id })}
                  className={cn(
                    "flex flex-col items-center justify-center py-2 px-1 rounded-xl text-center border transition-all cursor-pointer outline-none select-none",
                    isSelected
                      ? "bg-primary/10 border-primary/40 text-primary shadow-2xs font-semibold ring-1 ring-primary/25"
                      : "bg-secondary/25 border-border/60 text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  <Icon className={cn("h-3.5 w-3.5 mb-1", isSelected ? "text-primary" : "opacity-70")} />
                  <span className="text-[11px] tracking-tight">{tier.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 3. PUBLICATION ERA */}
        <div className="space-y-1.5 px-0.5">
          <div className="flex items-center justify-between px-1">
            <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
              {t("filter.yearRange")}
            </p>
            <span className="font-mono text-[10.5px] font-semibold text-primary">
              {n(criteria.minYear)} – {n(criteria.maxYear)}
            </span>
          </div>

          <div className="flex flex-wrap gap-1">
            {[
              { label: t("filter.allYears"), min: 2010, max: 2026 },
              { label: t("filter.recentYears"), min: 2024, max: 2026 },
              { label: "2020–2023", min: 2020, max: 2023 },
              { label: t("filter.historicalYears"), min: 1990, max: 2019 },
            ].map((preset) => {
              const isSelected =
                criteria.minYear === preset.min && criteria.maxYear === preset.max;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() =>
                    updateCriteria({ minYear: preset.min, maxYear: preset.max })
                  }
                  className={cn(
                    "px-2.5 py-1 rounded-lg text-[10.5px] font-medium border transition-all cursor-pointer select-none",
                    isSelected
                      ? "bg-primary text-primary-foreground border-primary font-semibold shadow-2xs"
                      : "bg-secondary/30 border-border/60 text-muted-foreground hover:bg-secondary/70 hover:text-foreground"
                  )}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* 4. SORT MONOGRAPH INDEX */}
        <div className="space-y-1.5 px-0.5">
          <p className="px-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/70">
            {t("filter.sortOrder")}
          </p>

          <div className="grid grid-cols-2 gap-1.5">
            {[
              { id: "popular" as const, label: t("filter.mostDownloaded"), icon: TrendingUp },
              { id: "recent" as const, label: t("filter.recentlyAdded"), icon: Sparkles },
              { id: "citations" as const, label: t("filter.mostCitations"), icon: Eye },
              { id: "year" as const, label: t("filter.publicationYear"), icon: Calendar },
            ].map((sort) => {
              const Icon = sort.icon;
              const isSelected = criteria.sortBy === sort.id;
              return (
                <button
                  key={sort.id}
                  type="button"
                  onClick={() => updateCriteria({ sortBy: sort.id })}
                  className={cn(
                    "flex items-center gap-2 p-1.5 px-2 rounded-xl text-left border transition-all cursor-pointer outline-none select-none",
                    isSelected
                      ? "bg-primary/10 border-primary/40 text-foreground font-semibold shadow-2xs ring-1 ring-primary/25"
                      : "bg-secondary/25 border-border/60 text-muted-foreground hover:bg-secondary/60 hover:text-foreground"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-3.5 w-3.5 shrink-0",
                      isSelected ? "text-primary" : "opacity-60"
                    )}
                  />
                  <span className="text-[11px] truncate">{sort.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Footer Action Bar */}
        <div className="pt-2 border-t border-border/60 flex items-center justify-between gap-2 px-0.5">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={handleReset}
            disabled={activeFiltersCount === 0}
            className="h-7.5 px-2.5 text-xs text-muted-foreground hover:text-foreground gap-1.5 disabled:opacity-40"
          >
            <RotateCcw className="h-3 w-3" />
            <span>{t("filter.resetAll")}</span>
          </Button>

          <Button
            type="button"
            size="sm"
            onClick={() => setOpen(false)}
            className="h-7.5 px-3.5 text-xs font-semibold bg-primary text-primary-foreground hover:bg-primary/90 gap-1.5 rounded-lg shadow-2xs"
          >
            <Check className="h-3.5 w-3.5" />
            <span>{t("filter.apply")}</span>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
