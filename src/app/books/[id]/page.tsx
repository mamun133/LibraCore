"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Bookmark,
  Download,
  Share2,
  Calendar,
  ArrowLeft,
  Loader2,
  FolderPlus,
  MessageSquare,
  Sparkles,
  BookMarked,
  Clock,
  CheckCircle2,
  Star,
  Lock,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { BookPreviewReader } from "@/components/shared/book-preview-reader";
import { BookAiPanel } from "@/components/shared/book-ai-panel";
import { BookReviewsSection } from "@/components/shared/book-reviews-section";
import { AddToCollectionDialog } from "@/components/shared/add-to-collection-dialog";
import { PrecisionCenteredLoader } from "@/components/shared/precision-loader";
import { getAllCoverImages } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import { addNotification } from "@/lib/notifications";
import {
  fetchUserLoans,
  borrowBook,
  returnBookLoan,
  fetchUserReservationForBook,
  reserveBook,
  cancelReservation,
  fetchBookReviews,
  fetchReadingProgress,
  type BookLoan,
  type BookReservation,
  type BookReview,
} from "@/lib/lms";
import { useCurrency } from "@/lib/currency";
import { useLibrarySettings } from "@/lib/library-settings";
import type { Book, Category, FileType } from "@/integrations/supabase/types";

// Book with strongly typed FileType and joined Category
type BookWithCategory = Omit<Book, "file_type"> & {
  file_type: FileType;
  categories: Category;
  total_copies?: number;
  available_copies?: number;
};

function BookDetailContent() {
  const router = useRouter();
  const params = useParams();
  const searchParams = useSearchParams();
  const bookId = typeof params?.id === "string" ? params.id : "";
  const pageParam = searchParams.get("page");
  const parsedPage = pageParam ? parseInt(pageParam, 10) : NaN;
  const initialPage = Number.isFinite(parsedPage) && parsedPage > 0 ? parsedPage : undefined;
  const { user, profile, loading: authLoading } = useAuth();
  const { t, n } = useLanguage();
  const { format } = useCurrency();
  const { settings } = useLibrarySettings();
  const defaultLoanDays = settings.defaultLoanDays || 14;
  const dailyFineLabel = format(settings.dailyFineUsd);

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace(`/login?redirectTo=/books/${bookId}`);
    }
  }, [user, authLoading, router, bookId]);

  const [book, setBook] = useState<BookWithCategory | null>(null);
  const [loading, setLoading] = useState(true);
  const [isSaved, setIsSaved] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [collectionDialogOpen, setCollectionDialogOpen] = useState(false);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [activeLoan, setActiveLoan] = useState<BookLoan | null>(null);
  const [reservation, setReservation] = useState<BookReservation | null>(null);
  const [loanBusy, setLoanBusy] = useState(false);
  const [reviews, setReviews] = useState<BookReview[]>([]);
  const [savedProgressPage, setSavedProgressPage] = useState<number | undefined>(undefined);

  // Load LMS state: user's active loan, reservation, reviews, and reading progress
  useEffect(() => {
    if (!bookId) return;
    fetchBookReviews(bookId).then(setReviews).catch(() => {});
    if (!user) return;
    fetchUserLoans(user.id)
      .then((loans) => {
        const match = loans.find((l) => l.book_id === bookId && l.status !== "returned");
        setActiveLoan(match || null);
      })
      .catch(() => {});
    fetchUserReservationForBook(user.id, bookId).then(setReservation).catch(() => {});
    fetchReadingProgress(user.id, bookId)
      .then((prog) => {
        if (prog && prog.current_page > 1) setSavedProgressPage(prog.current_page);
      })
      .catch(() => {});
  }, [bookId, user]);

  const totalCopies = book?.total_copies ?? 3;
  const availableCopies = book?.available_copies ?? totalCopies;

  const handleBorrowOrReturn = async () => {
    if (!user || !book) return;
    if (!activeLoan && profile?.is_suspended) {
      toast.error("Your account is suspended and cannot borrow or reserve books. Please contact a librarian.");
      return;
    }
    setLoanBusy(true);
    try {
      if (activeLoan) {
        const res = await returnBookLoan(activeLoan, availableCopies);
        setActiveLoan(null);
        setBook((prev) =>
          prev
            ? {
                ...prev,
                available_copies:
                  typeof res.newAvailableCopies === "number"
                    ? res.newAvailableCopies
                    : Math.min(totalCopies, availableCopies + 1),
              }
            : prev
        );
        toast.success(`Returned "${book.title}".`);
      } else if (availableCopies > 0) {
        const loan = await borrowBook({
          userId: user.id,
          bookId: book.id,
          bookTitle: book.title,
          bookAuthor: book.author,
          bookCover: book.cover_url,
          borrowerName: profile?.full_name || profile?.name || user.email?.split("@")[0],
          borrowerEmail: user.email || "",
          availableCopies,
        });
        setActiveLoan(loan);
        setBook((prev) =>
          prev ? { ...prev, available_copies: Math.max(0, availableCopies - 1) } : prev
        );
        toast.success(`Borrowed "${book.title}". Due in ${defaultLoanDays} days.`);
        addNotification({
          title: "Book Borrowed",
          description: `"${book.title}" checked out. Due ${new Date(loan.due_date).toLocaleDateString()}.`,
          type: "academic",
          href: "/dashboard?tab=loans",
        });
      } else if (reservation) {
        await cancelReservation(reservation.id);
        setReservation(null);
        toast.info("Removed from waitlist.");
      } else {
        const res = await reserveBook(user.id, book.id);
        setReservation(res);
        toast.success("Added to waitlist. We will notify you when a copy is available.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not update circulation status.");
    } finally {
      setLoanBusy(false);
    }
  };

  // Fetch book from Supabase
  useEffect(() => {
    async function loadBook() {
      if (!bookId) {
        setLoading(false);
        return;
      }
      try {
        setLoading(true);
        const { data, error } = await supabase
          .from("books")
          .select("*, categories(*)")
          .eq("id", bookId)
          .maybeSingle();

        if (!error && data) {
          const d = data as any;

          // Resolve file_url if stored in library-files storage bucket
          let resolvedFileUrl = d.file_url || "";
          if (
            resolvedFileUrl &&
            !resolvedFileUrl.startsWith("http://") &&
            !resolvedFileUrl.startsWith("https://")
          ) {
            const cleanPath = resolvedFileUrl
              .replace(/^library-files\//, "")
              .replace(/^\//, "");
            const { data: signedData } = await supabase.storage
              .from("library-files")
              .createSignedUrl(cleanPath, 3600);

            if (signedData?.signedUrl) {
              resolvedFileUrl = signedData.signedUrl;
            } else {
              const { data: pubData } = supabase.storage
                .from("library-files")
                .getPublicUrl(cleanPath);
              if (pubData?.publicUrl) resolvedFileUrl = pubData.publicUrl;
            }
          }

          const formatted: BookWithCategory = {
            ...d,
            file_url: resolvedFileUrl,
            file_type: (d.file_type?.toUpperCase() || "PDF") as FileType,
            categories: d.categories || {
              id: "c-general",
              name: "General Catalog",
              slug: "general",
              description: null,
              icon: "BookOpen",
              display_order: 99,
              created_at: "",
            },
          };
          setBook(formatted);
        } else {
          setBook(null);
        }
      } catch (err) {
        console.warn("Could not query book from Supabase:", err);
        setBook(null);
      } finally {
        setLoading(false);
      }
    }

    loadBook();
  }, [bookId]);
  // Check if bookmarked
  useEffect(() => {
    async function checkSaved() {
      if (!user || !book?.id) return;
      try {
        const { data } = await supabase
          .from("saved_books")
          .select("id")
          .eq("user_id", user.id)
          .eq("book_id", book.id)
          .maybeSingle();

        setIsSaved(!!data);
      } catch {
        // Fallback
      }
    }
    checkSaved();
  }, [user, book?.id]);

  const handleToggleSave = async () => {
    const prevSaved = isSaved;
    const nextSaved = !isSaved;
    setIsSaved(nextSaved);

    if (user && book?.id) {
      try {
        if (nextSaved) {
          const { error } = await (supabase
            .from("saved_books") as any)
            .insert({ user_id: user.id, book_id: book.id });
          if (error) {
            setIsSaved(prevSaved);
            toast.error("Could not sync bookmark with database.");
            return;
          }
          toast.success("Added to your saved reading list!");
        } else {
          const { error } = await (supabase
            .from("saved_books") as any)
            .delete()
            .eq("user_id", user.id)
            .eq("book_id", book.id);
          if (error) {
            setIsSaved(prevSaved);
            toast.error("Could not remove bookmark from database.");
            return;
          }
          toast.info("Removed from your reading list");
        }
      } catch {
        setIsSaved(prevSaved);
        toast.error("Could not sync bookmark with database.");
      }
    } else {
      toast.info(nextSaved ? "Added to your saved books!" : "Removed from your saved books!");
    }
  };

  const handleDownload = async () => {
    if (!book) return;
    if (!activeLoan) {
      toast.info("Borrow this book first to unlock offline downloads.");
      return;
    }
    setDownloading(true);
    setBook((prev) => prev ? { ...prev, download_count: (prev.download_count || 0) + 1 } : null);

    if (user && book?.id) {
      try {
        // Records download in Supabase (trigger auto-increments download_count on books)
        await (supabase.from("downloads") as any).insert({
          user_id: user.id,
          book_id: book.id,
        });
      } catch (err) {
        console.warn("Could not record download:", err);
      }
    }

    toast.success(`Download ready for "${book.title}"`);

    addNotification({
      title: "Monograph Downloaded",
      description: `Downloaded "${book.title}" (${book.file_type}).`,
      type: "academic",
      href: `/books/${book.id}`,
    });

    // Initiate file open or download
    if (book.file_url) {
      if (typeof window !== "undefined") {
        window.open(book.file_url, "_blank", "noopener,noreferrer");
      }
    }
    setTimeout(() => setDownloading(false), 800);
  };

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href);
      toast.success("Resource link copied to clipboard!");
    }
  };

  if (authLoading || !user) {
    return <PrecisionCenteredLoader label="Verifying monograph access permissions..." />;
  }

  if (loading) {
    return (
      <div className="space-y-6 pb-12 animate-pulse">
        <div className="h-4 w-48 rounded bg-muted" />
        <div className="rounded-2xl border border-border/80 bg-card p-6 md:p-8 space-y-6">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            {/* Physical 2:3 Skeleton Cover Architecture matching true monograph geometry */}
            <div className="relative aspect-[2/3] w-36 sm:w-44 shrink-0 rounded-r-xl rounded-l-xs bg-muted/80 shadow-[2px_4px_16px_-2px_rgba(0,0,0,0.28)] border border-border/70 overflow-hidden">
              <div className="absolute left-0 inset-y-0 w-3.5 bg-gradient-to-r from-muted-foreground/20 via-muted-foreground/10 to-transparent z-10" />
              <div className="absolute left-3 inset-y-0 w-[1px] bg-muted-foreground/30 z-10" />
            </div>
            <div className="flex-1 space-y-3 w-full">
              <div className="h-8 w-3/4 rounded bg-muted" />
              <div className="h-4 w-1/3 rounded bg-muted" />
              <div className="h-24 w-full rounded bg-muted/60" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (!book) {
    return (
      <div className="min-h-[calc(100vh-14rem)] flex flex-col items-center justify-center space-y-4 text-center px-4">
        <div className="h-16 w-16 rounded-2xl bg-muted/40 border border-border/80 flex items-center justify-center text-muted-foreground">
          <BookOpen className="h-8 w-8" />
        </div>
        <h2 className="text-xl font-bold tracking-tight text-foreground">{t("book.notFound")}</h2>
        <p className="text-xs text-muted-foreground max-w-md">
          The requested monograph could not be located in the institutional repository catalog. It may have been archived or removed by administrators.
        </p>
        <Button asChild size="sm" className="mt-2">
          <Link href="/">
            <ArrowLeft className="h-4 w-4 mr-2" /> {t("book.returnToCatalog")}
          </Link>
        </Button>
      </div>
    );
  }

  return (
    <div className="space-y-6 pb-12">
      {/* 2-Column Desktop Grid matching Image 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column: Book Header & In-Browser Reader (approx 65% width) */}
        <div className="lg:col-span-7 xl:col-span-8 space-y-6">
          {/* Book Header Card matching Image 2 */}
          <div className="rounded-2xl border border-border/80 bg-card p-5 sm:p-7 shadow-2xs">
            <div className="flex flex-col sm:flex-row gap-6 items-start">
              {/* Cover Thumbnail with shadow & border, plus multi-image preview gallery */}
              {(() => {
                const hasCustomCover = Boolean(book.cover_url && book.cover_url.trim());
                const allImages = hasCustomCover ? getAllCoverImages(book.cover_url) : [];
                const activeSrc = allImages[activeImageIndex] || allImages[0] || null;
                return (
                  <div className="flex flex-col items-center sm:items-start shrink-0 self-center sm:self-start [perspective:1000px]">
                    {/* Physical 3D Book Cover Architecture (Tall 2:3 Vertical Proportion with Resting Angle) */}
                    <div className="relative aspect-[2/3] w-36 sm:w-44 shrink-0 rounded-r-xl rounded-l-xs overflow-hidden shadow-[2px_4px_16px_-2px_rgba(0,0,0,0.28)] hover:shadow-[4px_12px_28px_-2px_rgba(0,0,0,0.36)] border border-border/70 bg-muted/80 transform-gpu [transform-style:preserve-3d] [transform:rotateY(-5deg)_rotateX(2deg)] hover:[transform:rotateY(0deg)_rotateX(0deg)] hover:scale-[1.02] transition-all duration-300 ease-out">
                      {/* Physical Book Spine & Dual Contrast Depth Groove */}
                      <div className="absolute left-0 inset-y-0 w-3.5 bg-gradient-to-r from-black/45 via-black/15 to-transparent z-10 pointer-events-none rounded-l-xs" />
                      <div className="absolute left-3 inset-y-0 w-[1px] bg-black/40 z-10 pointer-events-none" />
                      <div className="absolute left-3.5 inset-y-0 w-[1px] bg-white/20 dark:bg-white/10 z-10 pointer-events-none" />

                      {/* Right Page Edge Rim Simulation */}
                      <div className="absolute right-0 inset-y-0 w-1 bg-gradient-to-l from-black/30 via-black/10 to-transparent z-10 pointer-events-none" />

                      {hasCustomCover && activeSrc ? (
                        <Image
                          src={activeSrc}
                          alt={book.title}
                          fill
                          className="object-cover transition-opacity duration-300"
                          sizes="(max-width: 640px) 144px, 176px"
                          priority
                        />
                      ) : (
                        <div className="flex h-full w-full flex-col justify-between p-4 text-center bg-gradient-to-b from-indigo-950/85 via-slate-900 to-indigo-950/90 text-white relative">
                          <div className="absolute inset-2.5 rounded-sm border border-amber-400/30 pointer-events-none" />
                          <div className="pt-2">
                            <span className="text-[9px] uppercase tracking-widest text-amber-300/80 font-mono block">
                              {book.categories?.name || "Monograph"}
                            </span>
                          </div>
                          <div className="py-2 space-y-1.5 px-1">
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

                      {/* Top contrast scrim gradient */}
                      <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-transparent pointer-events-none" />

                      {/* Cover Badges Overlay: Preview pill on left & Embossed Foil Seal Badge on right */}
                      <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none z-20">
                        {allImages.length > 1 ? (
                          <span className="rounded-md bg-black/75 px-1.5 py-0.5 text-[9px] font-bold text-white shadow-xs backdrop-blur-xs font-mono">
                            {activeImageIndex === 0
                              ? "Cover"
                              : `Preview ${activeImageIndex + 1}/${allImages.length}`}
                          </span>
                        ) : (
                          <span className="rounded-md bg-background/90 backdrop-blur-md px-1.5 py-0.5 text-[9px] font-bold text-foreground border border-border/70 shadow-xs font-mono uppercase">
                            {book.file_type}
                          </span>
                        )}

                        {/* Embossed Metallic Foil Seal Badge */}
                        {book.is_featured ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-amber-950 font-bold border border-amber-300/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_2px_4px_rgba(0,0,0,0.3)] px-2 py-0.5 text-[9.5px] tracking-tight">
                            <Sparkles className="h-2.5 w-2.5 text-amber-950 fill-amber-950" /> {t("catalog.featured")}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 rounded-full bg-gradient-to-r from-amber-400/90 via-amber-300/95 to-amber-500/90 text-amber-950 font-bold border border-amber-300/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_2px_4px_rgba(0,0,0,0.3)] px-1.5 py-0.5 text-[8.5px] tracking-tight font-serif uppercase">
                            {t("book.archival")}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Multi-image preview thumbnail switcher with 2:3 vertical aspect ratio */}
                    {allImages.length > 1 && (
                      <div className="flex items-center gap-1.5 pt-2.5 max-w-[176px] overflow-x-auto pb-0.5">
                        {allImages.map((imgUrl, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => setActiveImageIndex(idx)}
                            className={`relative aspect-[2/3] w-8 rounded-md overflow-hidden border transition-all shrink-0 cursor-pointer ${
                              activeImageIndex === idx
                                ? "border-primary ring-2 ring-primary/40 scale-105"
                                : "border-border/70 opacity-60 hover:opacity-100"
                            }`}
                            title={idx === 0 ? "Book Cover" : `Preview Page ${idx + 1}`}
                          >
                            <Image
                              src={imgUrl}
                              alt={`Thumbnail ${idx + 1}`}
                              fill
                              className="object-cover"
                              sizes="32px"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })()}


              {/* Book Details */}
              <div className="flex-1 space-y-3">
                {/* Badges matching Image 2 */}
                <div className="flex flex-wrap items-center gap-1.5">
                  {book.is_featured && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-amber-950 font-bold border border-amber-300/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_2px_4px_rgba(0,0,0,0.3)] px-2.5 py-0.5 text-[10px] tracking-tight">
                      <Sparkles className="h-2.5 w-2.5 text-amber-950 fill-amber-950" /> {t("catalog.featured")}
                    </span>
                  )}
                  <Badge variant="secondary" className="bg-sky-500/10 text-sky-600 dark:text-sky-400 border-sky-500/20 text-[10px] font-bold">
                    {book.file_type}
                  </Badge>
                  <Badge variant="outline" className="text-[10px] font-medium text-muted-foreground">
                    {book.categories?.name || "Uncategorized"}
                  </Badge>
                  <Badge className="bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 border-0 text-[10px] font-bold">
                    {t("filter.openAccess")}
                  </Badge>
                </div>

                {/* Title */}
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground/95 leading-snug">
                  {book.title}
                </h1>

                {/* Author & Publisher */}
                <p className="text-xs sm:text-sm text-muted-foreground font-medium">
                  {t("book.by")} <span className="font-semibold text-foreground">{book.author}</span>
                  {book.publisher ? ` • ${book.publisher}` : ""}
                </p>

                {/* Real Rating, Copies, Downloads, Year */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground pt-0.5 tabular-nums">
                  <a href="#reviews" className="flex items-center gap-1 font-semibold text-amber-500 hover:underline whitespace-nowrap">
                    <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                    {reviews.length > 0
                      ? n((reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1))
                      : t("book.unrated")}
                    <span className="font-normal text-muted-foreground">
                      ({n(reviews.length)} {reviews.length === 1 ? t("book.reviewSingular") : t("book.reviewPlural")})
                    </span>
                  </a>
                  <span
                    className={`inline-flex items-center gap-1 font-medium whitespace-nowrap ${
                      availableCopies > 0
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-amber-600 dark:text-amber-400"
                    }`}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    {availableCopies > 0
                      ? `${n(availableCopies)} / ${n(totalCopies)} ${t("book.copiesAvailable")}`
                      : t("book.allCheckedOut")}
                  </span>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap">
                    <Download className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                    {(book.download_count ?? 0) > 0
                      ? `${n(book.download_count ?? 0)} ${t("book.downloadsCount")}`
                      : (book.published_year ?? 0) >= new Date().getFullYear() - 1
                      ? t("catalog.newRelease")
                      : `${n(0)} ${t("book.downloadsCount")}`}
                  </span>
                  {book.published_year && (
                    <span className="inline-flex items-center gap-1 whitespace-nowrap">
                      <Calendar className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                      {t("book.publishedLabel")} {n(book.published_year)}
                    </span>
                  )}
                </div>

                {/* Description */}
                <p className="text-xs sm:text-sm text-foreground/80 leading-relaxed pt-1">
                  {book.description || t("book.noDescription")}
                </p>

                {/* Primary Circulation & Library Actions */}
                <div className="flex flex-wrap items-center gap-2.5 pt-2">
                  <Button
                    onClick={handleBorrowOrReturn}
                    disabled={loanBusy}
                    size="sm"
                    variant={activeLoan ? "secondary" : "default"}
                    className="gap-2 font-semibold px-4 text-xs shadow-2xs"
                  >
                    {loanBusy ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : activeLoan ? (
                      <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
                    ) : availableCopies > 0 ? (
                      <BookMarked className="h-3.5 w-3.5" />
                    ) : (
                      <Clock className="h-3.5 w-3.5" />
                    )}
                    {activeLoan
                      ? t("book.returnBook")
                      : availableCopies > 0
                      ? `${t("book.borrowBook")} (${defaultLoanDays}d)`
                      : reservation
                      ? t("book.cancelWaitlist")
                      : t("book.joinWaitlist")}
                  </Button>

                  <Button
                    onClick={handleDownload}
                    disabled={downloading}
                    variant="outline"
                    size="sm"
                    title={
                      activeLoan
                        ? "Download offline copy"
                        : "Borrow this book first to unlock downloads"
                    }
                    className={`gap-2 font-semibold px-4 text-xs shadow-2xs ${
                      !activeLoan ? "opacity-75 text-muted-foreground" : ""
                    }`}
                  >
                    {downloading ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : !activeLoan ? (
                      <Lock className="h-3.5 w-3.5" />
                    ) : (
                      <Download className="h-3.5 w-3.5" />
                    )}
                    Download
                  </Button>

                  <Button
                    variant={isSaved ? "secondary" : "outline"}
                    size="sm"
                    className="gap-1.5 text-xs font-semibold shadow-2xs"
                    onClick={handleToggleSave}
                  >
                    <Bookmark className={`h-3.5 w-3.5 ${isSaved ? "fill-primary text-primary" : ""}`} />
                    {isSaved ? "Saved" : "Save"}
                  </Button>

                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs font-semibold shadow-2xs hover:bg-muted"
                    onClick={() => setCollectionDialogOpen(true)}
                  >
                    <FolderPlus className="h-3.5 w-3.5 text-indigo-500" />
                    {t("book.addToCollection")}
                  </Button>

                  <Button
                    asChild
                    variant="outline"
                    size="sm"
                    className="gap-1.5 text-xs font-semibold shadow-2xs hover:bg-muted text-foreground/85"
                  >
                    <a href="#reviews" title={t("book.reviews")}>
                      <MessageSquare className="h-3.5 w-3.5 text-primary" />
                      {t("book.reviews")} ({reviews.length})
                    </a>
                  </Button>

                  <Button
                    variant="outline"
                    size="icon"
                    className="h-9 w-9 sm:h-8 sm:w-8 rounded-lg shadow-2xs"
                    onClick={handleShare}
                    title="Share link"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                  </Button>
                </div>

                {/* Clear Digital Borrowing & Overdue Fine Policy Notice */}
                <p className="text-[11px] text-muted-foreground flex items-start gap-1.5 pt-1 tabular-nums leading-relaxed">
                  <Clock className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                  {activeLoan ? (
                    <span>
                      {t("circ.borrowed")} · {t("circ.colDueDate")}{" "}
                      <strong className="text-foreground">
                        {n(new Date(activeLoan.due_date).toLocaleDateString())}
                      </strong>{" "}
                      · {t("book.lateFeeLabel")}{" "}
                      <strong className="text-foreground">{n(dailyFineLabel)}</strong>
                    </span>
                  ) : (
                    <span>
                      {t("book.freeBorrowPrefix")} <strong className="text-foreground">{n(defaultLoanDays)} {t("book.days")}</strong>{" "}
                      · {t("book.lateFeeLabel")}{" "}
                      <strong className="text-foreground">{n(dailyFineLabel)}</strong>
                    </span>
                  )}
                </p>
              </div>
            </div>
          </div>

          {/* In-Browser Document & Media Viewer (Borrow-Gated Circulation) */}
          <section className="space-y-3">
            {activeLoan ? (
              <BookPreviewReader
                id={book.id}
                bookId={book.id}
                title={book.title}
                author={book.author}
                fileUrl={book.file_url}
                fileType={book.file_type}
                durationSeconds={book.duration_seconds}
                pageCount={book.page_count}
                onDownload={handleDownload}
                description={book.description || undefined}
                publisher={book.publisher}
                publishedYear={book.published_year}
                isbn={book.isbn}
                initialPage={initialPage ?? savedProgressPage}
              />
            ) : (
              <div className="rounded-2xl border border-border/80 bg-card px-6 py-12 text-center shadow-2xs">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary border border-primary/20">
                  <Lock className="h-5 w-5" />
                </div>
                <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground">
                  {t("book.borrowToUnlock")}
                </h2>
                <p className="mx-auto mt-2 max-w-md text-xs sm:text-sm leading-relaxed text-muted-foreground">
                  {availableCopies > 0
                    ? `Check out a free ${defaultLoanDays}-day digital copy (${availableCopies} of ${totalCopies} available) to read the full ${book.file_type} in-browser and download an offline copy.`
                    : "All digital copies are currently checked out. Join the waitlist to be notified the moment a copy is returned."}
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <Button
                    onClick={handleBorrowOrReturn}
                    disabled={loanBusy}
                    className="h-10 gap-2 rounded-xl px-5 text-xs font-semibold shadow-2xs"
                  >
                    {loanBusy ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : availableCopies > 0 ? (
                      <BookMarked className="h-4 w-4" />
                    ) : (
                      <Clock className="h-4 w-4" />
                    )}
                    {availableCopies > 0
                      ? `Borrow Book (Free · ${defaultLoanDays} Days)`
                      : reservation
                      ? "Cancel Waitlist"
                      : "Join Waitlist"}
                  </Button>
                </div>
                <p className="mt-3 text-[11px] text-muted-foreground/80 tabular-nums">
                  Return anytime from My Borrowed Books · Late fee {dailyFineLabel}/day only if overdue
                </p>
              </div>
            )}
          </section>

          {/* Real Reader Ratings & Reviews */}
          <BookReviewsSection
            bookId={book.id}
            reviews={reviews}
            onReviewsChange={setReviews}
          />
        </div>

        {/* Right Column: Dedicated Ask LibraCore AI Panel (approx 35% width matching Image 2) */}
        <div className="lg:col-span-5 xl:col-span-4 lg:sticky lg:top-20 space-y-4">
          <BookAiPanel
            bookTitle={book.title}
            author={book.author}
            category={book.categories?.name || "General"}
            description={book.description || ""}
            fileUrl={book.file_url}
            variant="embedded"
          />
        </div>
      </div>

      {/* Add To Collection Modal */}
      {collectionDialogOpen && (
        <AddToCollectionDialog
          open={collectionDialogOpen}
          onOpenChange={setCollectionDialogOpen}
          bookId={book.id}
          bookTitle={book.title}
          userId={user?.id}
        />
      )}
    </div>
  );
}

export default function BookDetailPage() {
  return (
    <Suspense
      fallback={<PrecisionCenteredLoader label="Loading scholarly manuscript..." />}
    >
      <BookDetailContent />
    </Suspense>
  );
}
