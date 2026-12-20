"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  BookOpen,
  Sparkles,
  Filter,
  ArrowRight,
  X,
  RotateCcw,
  LayoutGrid,
  List,
} from "lucide-react";
import { toast } from "sonner";
import Image from "next/image";
import { cn, getCoverUrl } from "@/lib/utils";
import { FileTypeBadge } from "@/components/shared/status-badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BookCard } from "@/components/shared/book-card";
import { EmptyState } from "@/components/shared/empty-state";
import { LoadingSkeleton } from "@/components/shared/loading-skeleton";
import { PrecisionCenteredLoader } from "@/components/shared/precision-loader";
import { AddToCollectionDialog } from "@/components/shared/add-to-collection-dialog";
import {
  CatalogFilterPopover,
  FilterCriteria,
  DEFAULT_FILTER_CRITERIA,
} from "@/components/shared/catalog-filter-popover";
import { InstitutionalFooter } from "@/components/layout/institutional-footer";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { LandingPage } from "@/components/auth/landing-page";
import { supabase } from "@/integrations/supabase/client";
import type { Book, Category } from "@/integrations/supabase/types";

function CatalogHome() {
  const searchParams = useSearchParams();
  const queryParam = searchParams.get("q") || "";
  const categoryParam = searchParams.get("category") || "all";
  const { user, profile } = useAuth();
  const { t, n } = useLanguage();

  const [books, setBooks] = useState<(Book & { categories?: Category | null })[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState(queryParam);
  const [selectedCategory, setSelectedCategory] = useState<string>(categoryParam);
  const [selectedFormat, setSelectedFormat] = useState<string>("ALL");
  const [savedBookIds, setSavedBookIds] = useState<Set<string>>(new Set());
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");
  const [targetBookForCollection, setTargetBookForCollection] = useState<{ id: string; title: string } | null>(null);

  // Milestone 12: Advanced Filter Criteria State
  const [filterCriteria, setFilterCriteria] = useState<FilterCriteria>(DEFAULT_FILTER_CRITERIA);

  useEffect(() => {
    setSearchQuery(queryParam);
  }, [queryParam]);

  useEffect(() => {
    setSelectedCategory(categoryParam);
  }, [categoryParam]);

  useEffect(() => {
    async function loadCatalog() {
      try {
        setLoading(true);
        const { data: dbCategories } = await (supabase
          .from("categories") as any)
          .select("*")
          .order("display_order", { ascending: true });

        if (dbCategories) {
          setCategories(dbCategories);
        }

        const { data: dbBooks } = await (supabase
          .from("books") as any)
          .select("*, categories(*)")
          .eq("is_archived", false)
          .order("created_at", { ascending: false });

        if (dbBooks) {
          setBooks(
            dbBooks.map((b: any) => ({
              ...b,
              file_type: (b.file_type || "PDF").toUpperCase(),
            }))
          );
        }

        if (user) {
          const { data: savedRows } = await (supabase
            .from("saved_books") as any)
            .select("book_id")
            .eq("user_id", user.id);

          if (savedRows) {
            setSavedBookIds(new Set(savedRows.map((b: any) => b.book_id)));
          }
        }
      } catch (err) {
        console.warn("Could not query catalog from Supabase:", err);
      } finally {
        setLoading(false);
      }
    }

    loadCatalog();
  }, [user]);

  const toggleSave = async (bookId: string) => {
    if (!user) {
      toast.info("Sign in to save books to your personal library queue.");
      return;
    }

    const nextSaved = new Set(savedBookIds);
    const isSaved = nextSaved.has(bookId);

    if (isSaved) {
      nextSaved.delete(bookId);
      setSavedBookIds(nextSaved);
      const { error } = await (supabase.from("saved_books") as any)
        .delete()
        .eq("user_id", user.id)
        .eq("book_id", bookId);
      if (error) {
        setSavedBookIds(savedBookIds);
        toast.error("Could not remove bookmark. Please try again.");
      } else {
        toast.info("Removed from saved reading queue.");
      }
    } else {
      nextSaved.add(bookId);
      setSavedBookIds(nextSaved);
      const { error } = await (supabase.from("saved_books") as any).insert({
        user_id: user.id,
        book_id: bookId,
      });
      if (error) {
        setSavedBookIds(savedBookIds);
        toast.error("Could not save book. Please try again.");
      } else {
        toast.success("Saved to reading queue!");
      }
    }
  };

  const activeFiltersCount = [
    filterCriteria.minYear > 2010 || filterCriteria.maxYear < 2026,
    filterCriteria.accessTier !== "all",
    filterCriteria.format !== "ALL",
    filterCriteria.sortBy !== "popular",
  ].filter(Boolean).length;

  const filteredBooks = books
    .filter((book) => {
      const q = searchQuery.toLowerCase().trim();
      const matchesSearch =
        !q ||
        book.title.toLowerCase().includes(q) ||
        book.author.toLowerCase().includes(q) ||
        (book.description && book.description.toLowerCase().includes(q)) ||
        (book.isbn && book.isbn.toLowerCase().includes(q));

      const matchesCategory =
        selectedCategory === "all" ||
        book.category_id === selectedCategory ||
        book.categories?.slug === selectedCategory;

      const activeFmt = (filterCriteria.format !== "ALL" ? filterCriteria.format : selectedFormat).toUpperCase();
      const bookFmt = (book.file_type || "PDF").toUpperCase();
      const matchesFormat = activeFmt === "ALL" || bookFmt === activeFmt;

      const isYearFiltered = filterCriteria.minYear > 2010 || filterCriteria.maxYear < 2026;
      const matchesYear =
        !isYearFiltered ||
        (typeof book.published_year === "number" &&
          book.published_year >= filterCriteria.minYear &&
          book.published_year <= filterCriteria.maxYear);

      const matchesAccessTier =
        filterCriteria.accessTier === "all" ||
        (filterCriteria.accessTier === "open-access" && (bookFmt === "PDF" || book.is_featured)) ||
        (filterCriteria.accessTier === "peer-reviewed" && (book.publisher?.toLowerCase().includes("press") || book.download_count > 5000));

      return matchesSearch && matchesCategory && matchesFormat && matchesYear && matchesAccessTier;
    })
    .sort((a, b) => {
      if (filterCriteria.sortBy === "recent") {
        return new Date(b.created_at || 0).getTime() - new Date(a.created_at || 0).getTime();
      }
      if (filterCriteria.sortBy === "citations") {
        return (b.view_count || 0) - (a.view_count || 0);
      }
      if (filterCriteria.sortBy === "year") {
        return (b.published_year || 0) - (a.published_year || 0);
      }
      return (b.download_count || 0) - (a.download_count || 0);
    });


  return (
    <>
      <div className="min-h-full lg:h-full flex-1 min-h-0 flex flex-col lg:flex-row gap-5 xl:gap-6 items-stretch overflow-y-auto lg:overflow-hidden">
        {/* Left Side Rail - FIXED in place, independent scroll if screen is low */}
        <aside className="w-full lg:w-[310px] xl:w-[340px] 2xl:w-[360px] shrink-0 lg:h-full lg:overflow-y-auto lg:scrollbar-none space-y-3.5 pr-1 pb-4">
          {/* Repository Search Card matching Image 5 */}
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-4">
            <h3 className="font-bold text-sm text-foreground tracking-tight">{t("catalog.repositorySearch")}</h3>
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
              <Input
                type="search"
                placeholder={t("catalog.filterPlaceholder")}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 pr-3 h-10 text-xs rounded-xl bg-muted/40 border-border/70"
              />
            </div>

            {/* Quick Tag Pills */}
            <div className="flex flex-wrap gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => setSearchQuery("Machine Learning")}
                className="rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 border border-indigo-500/20 px-2.5 py-1 text-[11px] font-medium hover:bg-indigo-500/20 transition-colors"
              >
                Machine Learning
              </button>
              <button
                type="button"
                onClick={() => {
                  setFilterCriteria((prev) => ({ ...prev, accessTier: "open-access" }));
                }}
                className="rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-2.5 py-1 text-[11px] font-medium hover:bg-emerald-500/20 transition-colors"
              >
                {t("filter.openAccess")}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSelectedFormat("AUDIO");
                  setFilterCriteria((prev) => ({ ...prev, format: "AUDIO" }));
                }}
                className="rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 border border-amber-500/20 px-2.5 py-1 text-[11px] font-medium hover:bg-amber-500/20 transition-colors"
              >
                {t("catalog.audioLectures")}
              </button>
            </div>
          </div>

          {/* Active Disciplines Card */}
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs space-y-3.5">
            <div className="flex items-center justify-between border-b border-border/60 pb-2.5">
              <h3 className="font-semibold text-sm text-foreground tracking-tight">{t("catalog.categoriesLabel")}</h3>
            </div>

            <div className="space-y-1.5 text-xs">
              <button
                type="button"
                onClick={() => setSelectedCategory("all")}
                className={cn(
                  "w-full flex items-center justify-between p-2 rounded-lg transition-colors text-left font-medium cursor-pointer",
                  selectedCategory === "all" ? "bg-accent text-accent-foreground font-semibold" : "hover:bg-accent/60 text-foreground"
                )}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className={cn(
                      "h-2 w-2 rounded-full shrink-0 transition-colors",
                      selectedCategory === "all" ? "bg-primary" : "bg-muted-foreground/40"
                    )}
                  />
                  <span className="truncate">{t("catalog.allCategories")}</span>
                </div>
                <span className="text-muted-foreground tabular-nums text-[11px] shrink-0 ml-2">{n(books.length)}</span>
              </button>

              {categories.slice(0, 5).map((cat) => {
                const count = books.filter((b) => b.category_id === cat.id).length;
                const isSelected = selectedCategory === cat.id || selectedCategory === cat.slug;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setSelectedCategory(isSelected ? "all" : cat.id)}
                    className={cn(
                      "w-full flex items-center justify-between p-2 rounded-lg transition-colors text-left font-medium cursor-pointer",
                      isSelected ? "bg-accent text-accent-foreground font-semibold" : "hover:bg-accent/60 text-foreground"
                    )}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span
                        className={cn(
                          "h-2 w-2 rounded-full shrink-0 transition-colors",
                          isSelected ? "bg-primary" : "bg-muted-foreground/40"
                        )}
                      />
                      <span className="truncate">{cat.name}</span>
                    </div>
                    <span className="text-muted-foreground tabular-nums text-[11px] shrink-0 ml-2">{n(count)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Featured Monograph Highlights (Dynamic from Database) */}
          {books.length > 0 && (
            <div className="space-y-2">
              <div className="flex items-center justify-between px-1">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                  <Sparkles className="h-3 w-3 text-amber-500 fill-amber-500/20" />
                  {t("catalog.featuredWorks")}
                </span>
                <span className="text-[11px] text-muted-foreground">
                  {t("catalog.editorsPick")}
                </span>
              </div>

              {(books.filter((b) => b.is_featured).length > 0
                ? books.filter((b) => b.is_featured).slice(0, 2)
                : books.slice(0, 2)
              ).map((feat) => {
                const cover = getCoverUrl(feat.cover_url);
                return (
                  <Link
                    key={feat.id}
                    href={`/books/${feat.id}`}
                    className="group block rounded-xl border border-border/70 bg-card hover:bg-card/90 hover:border-primary/40 p-3 shadow-2xs hover:shadow-xs transition-all duration-200"
                  >
                    <div className="flex items-start gap-3">
                      {/* Compact 2:3 Aspect-Ratio Cover Thumbnail */}
                      <div className="relative w-11 aspect-[2/3] shrink-0 overflow-hidden rounded-md bg-secondary/60 border border-border/50">
                        {cover ? (
                          <Image
                            src={cover}
                            alt={feat.title}
                            fill
                            className="object-cover transition-transform duration-300 group-hover:scale-105"
                            sizes="48px"
                          />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center bg-secondary">
                            <BookOpen className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                          </div>
                        )}
                      </div>

                      {/* Content details */}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-primary/10 text-primary text-[10px] font-medium px-2 py-0.2 shrink-0 whitespace-nowrap">
                            {feat.is_featured ? t("catalog.featured") : t("catalog.curated")}
                          </span>
                          <FileTypeBadge type={feat.file_type} className="text-[9.5px] py-0 px-1.5 h-4 shrink-0" />
                        </div>

                        <h3 className="font-semibold text-xs text-foreground/95 tracking-tight line-clamp-2 leading-snug group-hover:text-primary transition-colors">
                          {feat.title}
                        </h3>

                        <div className="flex items-center justify-between gap-2 pt-0.5">
                          <p className="text-[11px] text-muted-foreground truncate font-normal min-w-0">
                            {feat.author || t("catalog.facultyAuthor")}
                          </p>
                          <span className="text-[11px] text-primary/90 group-hover:text-primary font-medium shrink-0 flex items-center gap-0.5">
                            {t("catalog.read")} <ArrowRight className="h-3 w-3 transition-transform group-hover:translate-x-0.5" />
                          </span>
                        </div>
                      </div>
                    </div>
                  </Link>
                );
              })}
            </div>
          )}
        </aside>

        {/* Right Main Content Column - Header is FIXED, only Book Cards scroll */}
        <div className="flex-1 min-w-0 w-full lg:h-full flex flex-col overflow-hidden pt-1.5 sm:pt-2">
          {/* FIXED Header Section: Title, Controls, Format Tabs, View Mode, Category Pills */}
          <div className="shrink-0 space-y-2.5 pb-2.5 border-b border-border/50">
            {/* Catalog Format & Filter Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
              <div>
                <h2 className="text-lg font-bold tracking-tight text-foreground leading-tight">
                  {t("catalog.title")}
                </h2>
                <p className="text-xs text-muted-foreground pt-0.5">
                  {t("catalog.showingPrefix")} {n(filteredBooks.length)} {t("catalog.showingSuffix")}
                </p>
              </div>

              {/* Filter Trigger Popover & View Mode Switcher */}
              <div className="flex items-center gap-2">
                <CatalogFilterPopover
                  criteria={filterCriteria}
                  onCriteriaChange={(updated) => {
                    setFilterCriteria(updated);
                    setSelectedFormat(updated.format);
                  }}
                  onReset={() => {
                    setFilterCriteria(DEFAULT_FILTER_CRITERIA);
                    setSelectedFormat("ALL");
                    toast.info("Catalog filters reset to default.");
                  }}
                  totalResultsCount={filteredBooks.length}
                />

                {/* View Mode Switcher (Compact Grid vs Dense List) */}
                <div className="flex items-center rounded-lg border border-border/80 bg-secondary/50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode("grid")}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-150 cursor-pointer",
                      viewMode === "grid"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    title={t("catalog.gridView")}
                    aria-label={t("catalog.gridView")}
                  >
                    <LayoutGrid className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode("list")}
                    className={cn(
                      "flex h-8 w-8 items-center justify-center rounded-md transition-colors duration-150 cursor-pointer",
                      viewMode === "list"
                        ? "bg-card text-foreground shadow-2xs"
                        : "text-muted-foreground hover:text-foreground"
                    )}
                    title={t("catalog.listView")}
                    aria-label={t("catalog.listView")}
                  >
                    <List className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Active Filter Chips Bar (Milestone 12 & 65) */}
            {(selectedCategory !== "all" || activeFiltersCount > 0) && (
              <div className="flex flex-wrap items-center gap-1.5 p-2 rounded-xl border border-primary/20 bg-primary/5 text-xs">
                <span className="text-[11px] font-bold text-primary flex items-center gap-1 mr-1">
                  <Filter className="h-3 w-3" /> {t("catalog.activeFilters")}
                </span>
                {selectedCategory !== "all" && (
                  <Badge variant="outline" className="text-[11px] bg-card gap-1.5 py-0.5 border-border shadow-2xs">
                    <span className="font-semibold text-primary">{t("catalog.discipline")}:</span>
                    <span>{categories.find((c) => c.id === selectedCategory || c.slug === selectedCategory)?.name || selectedCategory}</span>
                    <button
                      type="button"
                      onClick={() => setSelectedCategory("all")}
                      title={t("catalog.clearAll")}
                      aria-label={t("catalog.clearAll")}
                      className="inline-flex items-center text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {(filterCriteria.minYear > 2010 || filterCriteria.maxYear < 2026) && (
                  <Badge variant="outline" className="text-[11px] bg-card gap-1.5 py-0.5 border-border shadow-2xs">
                    <span>{t("catalog.yearLabel")}: {filterCriteria.minYear}–{filterCriteria.maxYear}</span>
                    <button
                      type="button"
                      onClick={() => setFilterCriteria({ ...filterCriteria, minYear: 2010, maxYear: 2026 })}
                      title={t("catalog.clearAll")}
                      aria-label={t("catalog.clearAll")}
                      className="inline-flex items-center text-muted-foreground hover:text-foreground transition-colors"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {filterCriteria.accessTier !== "all" && (
                  <Badge variant="outline" className="text-[11px] bg-card gap-1 py-0.5 border-border">
                    <span>{t("catalog.tierLabel")}: {filterCriteria.accessTier === "open-access" ? t("filter.openAccess") : t("filter.peerReviewed")}</span>
                    <X
                      className="h-3 w-3 cursor-pointer text-muted-foreground hover:text-foreground"
                      onClick={() => setFilterCriteria({ ...filterCriteria, accessTier: "all" })}
                    />
                  </Badge>
                )}
                {filterCriteria.format !== "ALL" && (
                  <Badge variant="outline" className="text-[11px] bg-card gap-1 py-0.5 border-border">
                    <span>{t("catalog.formatLabel")}: {filterCriteria.format}</span>
                    <X
                      className="h-3 w-3 cursor-pointer text-muted-foreground hover:text-foreground"
                      onClick={() => {
                        setFilterCriteria({ ...filterCriteria, format: "ALL" });
                        setSelectedFormat("ALL");
                      }}
                    />
                  </Badge>
                )}
                {filterCriteria.sortBy !== "popular" && (
                  <Badge variant="outline" className="text-[11px] bg-card gap-1 py-0.5 border-border">
                    <span>{t("catalog.sortLabel")}: {filterCriteria.sortBy}</span>
                    <X
                      className="h-3 w-3 cursor-pointer text-muted-foreground hover:text-foreground"
                      onClick={() => setFilterCriteria({ ...filterCriteria, sortBy: "popular" })}
                    />
                  </Badge>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setFilterCriteria(DEFAULT_FILTER_CRITERIA);
                    setSelectedFormat("ALL");
                    setSelectedCategory("all");
                    setSearchQuery("");
                  }}
                  className="text-[11px] text-muted-foreground hover:text-primary underline ml-auto font-medium"
                >
                  {t("catalog.clearAll")}
                </button>
              </div>
            )}
          </div>

          {/* SCROLLABLE Monographs Catalog - ONLY this section scrolls! */}
          <section id="featured-books" className="flex-1 min-h-0 min-h-full flex flex-col overflow-y-auto pr-1 pt-3 pb-8 scrollbar-thin">
            {loading ? (
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-2 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-5"
                    : "flex flex-col gap-2.5"
                }
              >
                {Array.from({ length: 4 }).map((_, i) => (
                  <LoadingSkeleton key={i} variant={viewMode === "grid" ? "card" : "row"} />
                ))}
              </div>
            ) : filteredBooks.length > 0 ? (
              <div
                className={
                  viewMode === "grid"
                    ? "grid grid-cols-2 gap-3 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-4 2xl:grid-cols-5"
                    : "flex flex-col gap-2.5"
                }
              >
                {filteredBooks.map((book) => (
                  <BookCard
                    key={book.id}
                    book={book}
                    isSaved={savedBookIds.has(book.id)}
                    onToggleSave={toggleSave}
                    onAddToCollection={(target) => setTargetBookForCollection(target)}
                    variant={viewMode}
                  />
                ))}
              </div>
            ) : books.length === 0 ? (
              <EmptyState
                icon={BookOpen}
                title={t("catalog.noBooksTitle")}
                description={t("catalog.noBooksDesc")}
                action={
                  profile?.role === "admin" ? (
                    <Button size="sm" asChild>
                      <Link href="/admin?tab=books">
                        <BookOpen className="h-4 w-4 mr-2" />
                        {t("catalog.uploadNew")}
                      </Link>
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => window.location.reload()}
                    >
                      <RotateCcw className="h-4 w-4 mr-2" />
                      {t("catalog.refreshRepo")}
                    </Button>
                  )
                }
              />
            ) : (
              <EmptyState
                icon={BookOpen}
                title={t("catalog.noMatchTitle")}
                description={t("catalog.noMatchDesc")}
                action={
                  <Button
                    size="sm"
                    onClick={() => {
                      setSearchQuery("");
                      setSelectedCategory("all");
                      setSelectedFormat("ALL");
                      setFilterCriteria(DEFAULT_FILTER_CRITERIA);
                    }}
                  >
                    {t("catalog.resetFilters")}
                  </Button>
                }
              />
            )}

            {/* Institutional Academic Footer with Live Telemetry Tier */}
            <InstitutionalFooter className="mt-auto" />
          </section>
        </div>
      </div>



      {/* Modal: Add to Collection */}
      {targetBookForCollection && (
        <AddToCollectionDialog
          open={!!targetBookForCollection}
          onOpenChange={(open) => {
            if (!open) setTargetBookForCollection(null);
          }}
          bookId={targetBookForCollection.id}
          bookTitle={targetBookForCollection.title}
          userId={user?.id}
        />
      )}
    </>
  );
}

export default function HomePage() {
  const { user, loading, signingOut } = useAuth();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // During SSR, mount, loading, or active sign-out: render a neutral full-screen loader.
  // Prevents logged-in users or signing-out users from ever seeing a landing page flash.
  if (!mounted || loading || signingOut) {
    return (
      <PrecisionCenteredLoader
        label={signingOut ? "Signing out..." : "Initializing LibraCore..."}
        fullScreen
      />
    );
  }

  // If user is authenticated, render the Monograph Catalog Explorer
  if (user) {
    return (
      <Suspense fallback={<PrecisionCenteredLoader label="Loading digital catalog..." />}>
        <CatalogHome />
      </Suspense>
    );
  }

  // Otherwise, guest users always see the institutional landing page!
  return <LandingPage />;
}
