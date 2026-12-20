"use client";

import Link from "next/link";
import Image from "next/image";
import { BookOpen, Bookmark, Download, Clock, Sparkles, FolderPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FileTypeBadge } from "@/components/shared/status-badge";
import { formatDuration, getCoverUrl } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import type { Book, Category } from "@/integrations/supabase/types";

export interface BookCardProps {
  book: Book & { categories?: Category | null };
  isSaved?: boolean;
  onToggleSave?: (bookId: string) => void;
  onAddToCollection?: (book: { id: string; title: string }) => void;
  variant?: "grid" | "list";
}

export function BookCard({
  book,
  isSaved = false,
  onToggleSave,
  onAddToCollection,
  variant = "grid",
}: BookCardProps) {
  const { t, n } = useLanguage();
  const categoryName = book.categories?.name || "General";
  const displayCover = getCoverUrl(book.cover_url);
  const hasCustomCover = Boolean(book.cover_url && book.cover_url.trim());

  // Dense Scholarly List / Row View (Zero-Scroll Compact Layout)
  if (variant === "list") {
    return (
      <article className="group flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 rounded-xl border border-border/70 bg-card p-3 card-hover-effect shadow-2xs">
        <div className="flex items-center gap-3.5 min-w-0 flex-1">
          {/* Compact Cover Thumbnail (Strict 2:3 Vertical Aspect Ratio & Miniature Spine Groove) */}
          <div className="relative w-14 sm:w-16 aspect-[2/3] shrink-0 overflow-hidden rounded-r-md rounded-l-xs bg-muted/80 border border-border/60 shadow-[1px_2px_8px_-1px_rgba(0,0,0,0.22)] transition-all duration-300 transform-gpu group-hover:scale-[1.02]">
            {/* Miniature Spine Gradient & Crease */}
            <div className="absolute left-0 inset-y-0 w-2.5 bg-gradient-to-r from-black/45 via-black/15 to-transparent z-10 pointer-events-none rounded-l-xs" />
            <div className="absolute left-1.5 inset-y-0 w-[1px] bg-black/40 z-10 pointer-events-none" />
            <div className="absolute left-2 inset-y-0 w-[1px] bg-white/20 dark:bg-white/10 z-10 pointer-events-none" />

            {/* Miniature Right Page Edge Rim */}
            <div className="absolute right-0 inset-y-0 w-0.5 bg-gradient-to-l from-black/30 via-black/10 to-transparent z-10 pointer-events-none" />

            {hasCustomCover ? (
              <Image
                src={displayCover}
                alt={book.title}
                fill
                className="object-cover transition-transform duration-300 group-hover:scale-105"
                sizes="80px"
              />
            ) : (
              <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-b from-indigo-950/85 via-slate-900 to-indigo-950/90 text-white p-1 text-center relative">
                <div className="absolute inset-1 rounded-2xs border border-amber-400/30 pointer-events-none" />
                <BookOpen className="h-4 w-4 text-amber-400/80 mb-0.5" />
                <span className="text-[7px] font-serif text-amber-100 line-clamp-1 leading-tight font-medium">
                  {book.title}
                </span>
              </div>
            )}
          </div>

          {/* Metadata & Summary */}
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-secondary px-2 py-0.2 text-[10px] font-medium text-muted-foreground border border-border/60">
                {categoryName}
              </span>
              <FileTypeBadge type={book.file_type} className="text-[10px] py-0 px-2" />
              {book.published_year && (
                <span className="text-[10px] text-muted-foreground font-mono">
                  {book.published_year} {t("catalog.edition")}
                </span>
              )}
              {book.is_featured && (
                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 to-amber-500 text-amber-950 font-bold border border-amber-300/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_2px_4px_rgba(0,0,0,0.3)] px-2 py-0.5 text-[10px] tracking-tight">
                  <Sparkles className="h-2.5 w-2.5 text-amber-950 fill-amber-950" /> {t("catalog.featured")}
                </span>
              )}
            </div>

            <h3 className="text-xs sm:text-sm font-semibold text-foreground/95 tracking-tight truncate group-hover:text-primary transition-colors">
              <Link href={`/books/${book.id}`}>{book.title}</Link>
            </h3>

            <p className="text-xs text-muted-foreground truncate font-medium">
              {book.author}{book.publisher ? ` • ${book.publisher}` : ""}
            </p>

            {book.ai_summary && (
              <p className="text-[11px] text-muted-foreground/80 line-clamp-1 hidden md:block">
                <span className="font-semibold text-primary/90">{t("catalog.aiInsight")}</span> {book.ai_summary}
              </p>
            )}
          </div>
        </div>

        {/* Quick Actions & Stats */}
        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end sm:justify-start border-t sm:border-t-0 border-border/50 pt-2 sm:pt-0">
          <div className="hidden lg:flex items-center gap-2 font-mono text-[10px] text-muted-foreground mr-1">
            {book.page_count ? (
              <span>{book.page_count}p</span>
            ) : book.duration_seconds ? (
              <span>{formatDuration(book.duration_seconds)}</span>
            ) : null}
            <span>•</span>
            <span>
              {book.download_count && book.download_count > 0
                ? `${n(book.download_count)} dl`
                : t("catalog.newRelease")}
            </span>
          </div>

          {onToggleSave && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-10 w-10 sm:h-9 sm:w-9 rounded-xl text-muted-foreground hover:text-primary hover:bg-secondary/60 transition-colors"
              onClick={() => onToggleSave(book.id)}
              aria-label={isSaved ? "Remove bookmark" : "Bookmark this monograph"}
            >
              <Bookmark className={`h-4 w-4 sm:h-3.5 sm:w-3.5 ${isSaved ? "fill-primary text-primary" : ""}`} />
            </Button>
          )}

          {onAddToCollection && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-10 w-10 sm:h-9 sm:w-9 rounded-xl text-muted-foreground hover:text-primary hover:bg-secondary/60 transition-colors"
              onClick={() => onAddToCollection({ id: book.id, title: book.title })}
              title={t("catalog.addToCollection")}
            >
              <FolderPlus className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </Button>
          )}

          <Button asChild className="h-10 sm:h-9 px-4 text-xs font-semibold rounded-xl bg-primary text-primary-foreground shadow-xs hover:bg-primary/90 transition-all active:scale-[0.98]">
            <Link href={`/books/${book.id}`}>{t("catalog.read")}</Link>
          </Button>
        </div>
      </article>
    );
  }

  // Compact Grid View (Authentic Tall Vertical Scholarly Book Cover)
  return (
    <article className="group flex flex-col rounded-2xl border border-border/60 bg-card shadow-sm hover:shadow-md hover:border-border/90 transition-all duration-200 overflow-hidden">
      {/* Book Cover */}
      <div className="relative w-full aspect-[2/3] overflow-hidden bg-muted/80 shrink-0">
        {/* Physical Book Spine & Dual Contrast Hinge Crease */}
        <div className="absolute left-0 inset-y-0 w-3 bg-gradient-to-r from-black/50 via-black/15 to-transparent z-10 pointer-events-none" />
        <div className="absolute left-2.5 inset-y-0 w-[1px] bg-black/35 z-10 pointer-events-none" />
        <div className="absolute left-3 inset-y-0 w-[1px] bg-white/15 dark:bg-white/8 z-10 pointer-events-none" />

        {/* Right Page Edge Rim */}
        <div className="absolute right-0 inset-y-0 w-0.5 bg-gradient-to-l from-black/25 to-transparent z-10 pointer-events-none" />

        {hasCustomCover ? (
          <Image
            src={displayCover}
            alt={book.title}
            fill
            className="object-cover transition-transform duration-500"
            sizes="(max-width: 640px) 50vw, (max-width: 1024px) 33vw, (max-width: 1440px) 25vw, 20vw"
          />
        ) : (
          <div className="flex h-full w-full flex-col justify-between p-4 text-center bg-gradient-to-b from-indigo-950/85 via-slate-900 to-indigo-950/90 text-white relative">
            {/* Embossed inner border */}
            <div className="absolute inset-2.5 rounded-sm border border-amber-400/30 pointer-events-none" />
            <div className="pt-2">
              <span className="text-[9px] uppercase tracking-widest text-amber-300/80 font-mono block">
                {categoryName}
              </span>
            </div>
            <div className="py-2 space-y-1.5 px-2">
              <BookOpen className="h-5 w-5 text-amber-400/70 mx-auto" />
              <p className="text-xs font-serif font-bold text-amber-100 line-clamp-3 leading-snug drop-shadow-sm">
                {book.title}
              </p>
              <div className="w-8 h-[1px] bg-amber-400/40 mx-auto" />
              <p className="text-[10px] text-amber-200/80 uppercase tracking-wider font-medium line-clamp-1">
                {book.author}
              </p>
            </div>
            <div className="pb-1 text-[8px] text-amber-300/60 uppercase tracking-widest font-mono">
              LibraCore Archival Series
            </div>
          </div>
        )}

        {/* Top contrast scrim gradient for crisp badge legibility */}
        <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/5 to-transparent pointer-events-none" />

        {/* Top badges overlay */}
        <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none z-20">
          <FileTypeBadge type={book.file_type} className="shadow-sm backdrop-blur-md bg-background/85 text-[10px] py-0 px-1.5" />
          {book.is_featured && (
            <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-amber-950 font-bold border border-amber-300/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_2px_4px_rgba(0,0,0,0.3)] px-2 py-0.5 text-[10px] tracking-tight">
              <Sparkles className="h-2.5 w-2.5 text-amber-950 fill-amber-950" /> {t("catalog.featured")}
            </span>
          )}
        </div>

        {/* Hover overlay */}
        <div className="absolute inset-0 bg-black/0 group-hover:bg-black/10 transition-colors duration-200 pointer-events-none z-10" />
      </div>

      {/* Content details — flex-1 so footer pins cleanly to card bottom */}
      <div className="flex-1 px-2.5 pt-2 pb-0 flex flex-col gap-1">
        {/* Category + Year row */}
        <div className="flex items-center justify-between gap-1.5 min-w-0">
          <span className="inline-flex items-center rounded-full bg-secondary/80 px-2 py-0.5 text-[10px] font-medium text-muted-foreground border border-border/50 leading-none truncate max-w-[75%]">
            {categoryName}
          </span>
          {book.published_year && (
            <span className="text-[10px] text-muted-foreground/75 tabular-nums shrink-0">
              {n(book.published_year)}
            </span>
          )}
        </div>

        {/* Title — 2-line clamp */}
        <h3 className="w-full text-[12px] sm:text-[12.5px] font-semibold text-foreground/95 tracking-tight leading-snug group-hover:text-primary transition-colors duration-150 mt-0.5">
          <Link href={`/books/${book.id}`} className="line-clamp-2 block w-full break-words [overflow-wrap:anywhere]">
            {book.title}
          </Link>
        </h3>

        {/* Author */}
        <p className="text-[11px] text-muted-foreground/80 line-clamp-1 font-medium leading-tight">{book.author}</p>
      </div>

      {/* Footer Stats & Actions — pinned flush to bottom of card */}
      <div className="px-2 sm:px-2.5 pt-2 pb-2 mt-auto border-t border-border/50 flex items-center justify-between gap-1.5">
        <div className="flex items-center gap-1.5 text-[10px] text-muted-foreground/80 min-w-0 overflow-hidden tabular-nums">
          {book.page_count ? (
            <span className="flex items-center gap-0.5 truncate">
              <BookOpen className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{book.page_count}p</span>
            </span>
          ) : book.duration_seconds ? (
            <span className="flex items-center gap-0.5 truncate">
              <Clock className="h-2.5 w-2.5 shrink-0" />
              <span className="truncate">{formatDuration(book.duration_seconds)}</span>
            </span>
          ) : null}

          {book.download_count > 0 && (
            <span className="hidden sm:flex items-center gap-0.5 shrink-0">
              <Download className="h-2.5 w-2.5 shrink-0" />
              <span>{n(book.download_count)}</span>
            </span>
          )}
        </div>

        <div className="flex items-center gap-0.5 sm:gap-1 shrink-0">
          {onToggleSave && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-secondary/60 transition-colors duration-150"
              onClick={() => onToggleSave(book.id)}
              aria-label={isSaved ? "Remove bookmark" : "Bookmark this book"}
            >
              <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-primary text-primary" : ""}`} />
            </Button>
          )}

          {onAddToCollection && (
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg text-muted-foreground hover:text-primary hover:bg-secondary/60 transition-colors duration-150"
              onClick={() => onAddToCollection({ id: book.id, title: book.title })}
              aria-label={t("catalog.addToCollection")}
              title={t("catalog.addToCollection")}
            >
              <FolderPlus className="h-3.5 w-3.5" />
            </Button>
          )}

          <Button asChild className="h-9 sm:h-8 px-3 text-[11px] font-semibold rounded-lg bg-primary text-primary-foreground hover:bg-primary/90 transition-colors duration-150 active:scale-[0.97]">
            <Link href={`/books/${book.id}`}>{t("catalog.read")}</Link>
          </Button>
        </div>
      </div>
    </article>
  );
}
