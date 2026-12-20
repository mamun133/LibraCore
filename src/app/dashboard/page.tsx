"use client";

import { useState, useEffect, useCallback, Suspense } from "react";
import Link from "next/link";
import Image from "next/image";
import { useSearchParams, useRouter } from "next/navigation";
import {
  Bookmark,
  History,
  BookOpen,
  ArrowRight,
  Download,
  Loader2,
  Layers,
  ExternalLink,
  Trash2,
  Plus,
  RotateCcw,
  FolderPlus,
  FolderKanban,
  FolderOpen,
  PenTool,
  Search,
  Copy,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { EmptyState } from "@/components/shared/empty-state";
import { PrecisionCenteredLoader } from "@/components/shared/precision-loader";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { addNotification } from "@/lib/notifications";
import {
  fetchUserCollections,
  createUserCollection,
  COLLECTION_COLORS,
  type CollectionWithCount,
} from "@/lib/collections";
import type { CollectionColor } from "@/integrations/supabase/types";
import { AddToCollectionDialog } from "@/components/shared/add-to-collection-dialog";
import { ManageCollectionsDialog } from "@/components/shared/manage-collections-dialog";
import { ProfileSettings } from "@/components/shared/profile-settings";
import { MemberLoansView, MemberRequestsView } from "@/components/dashboard/member-lms-views";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import type { Book, Category, FileType } from "@/integrations/supabase/types";
import { getCoverUrl } from "@/lib/utils";
import { motion } from "framer-motion";

interface DownloadRecord {
  id: string;
  book_id: string;
  book_title: string;
  author: string;
  file_type: FileType;
  file_url: string;
  category_name: string;
  date: string;
}

function StudentDashboardContent() {
  const { user, loading: authLoading } = useAuth();
  const { t, n } = useLanguage();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") || "overview";

  const router = useRouter();

  const [activeTab, setActiveTab] = useState(tabParam);
  const [savedBooks, setSavedBooks] = useState<(Book & { categories?: Category | null })[]>([]);
  const [collectionBooksById, setCollectionBooksById] = useState<
    Record<string, Book & { categories?: Category | null }>
  >({});
  const [downloads, setDownloads] = useState<DownloadRecord[]>([]);
  const [downloadsPage, setDownloadsPage] = useState(1);
  const DOWNLOADS_PER_PAGE = 10;
  const [sortBy, setSortBy] = useState("recent");
  const [collectionModalOpen, setCollectionModalOpen] = useState(false);
  const [newCollectionName, setNewCollectionName] = useState("");
  const [newColDesc, setNewColDesc] = useState("");
  const [newColColor, setNewColColor] = useState<CollectionColor>("indigo");
  const [creatingCollection, setCreatingCollection] = useState(false);
  const [collections, setCollections] = useState<CollectionWithCount[]>([]);
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>("all");
  const [manageCollectionsOpen, setManageCollectionsOpen] = useState(false);
  const [targetBookForCollection, setTargetBookForCollection] = useState<{ id: string; title: string } | null>(null);

  const loadCollections = useCallback(async () => {
    const userId = user?.id;
    if (!userId) return;
    try {
      const data = await fetchUserCollections(userId);
      setCollections(data);
    } catch (e) {
      console.warn("Could not load user collections:", e);
    }
  }, [user]);

  useEffect(() => {
    loadCollections();
  }, [loadCollections]);

  // Hydrate metadata for any books inside collections that aren't already in savedBooks
  useEffect(() => {
    const allColBookIds = Array.from(new Set(collections.flatMap((c) => c.book_ids || [])));
    const savedIdSet = new Set(savedBooks.map((b) => b.id));
    const missingIds = allColBookIds.filter((id) => !savedIdSet.has(id) && !collectionBooksById[id]);
    if (missingIds.length === 0) return;

    (supabase.from("books") as any)
      .select("*, categories(*)")
      .in("id", missingIds)
      .then(({ data }: { data: (Book & { categories?: Category | null })[] | null }) => {
        if (!Array.isArray(data) || data.length === 0) return;
        setCollectionBooksById((prev) => {
          const next = { ...prev };
          data.forEach((b) => {
            next[b.id] = b;
          });
          return next;
        });
      })
      .catch(() => {});
  }, [collections, savedBooks, collectionBooksById]);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  useEffect(() => {
    const handlePopState = () => {
      const currentTab = new URLSearchParams(window.location.search).get("tab") || "overview";
      setActiveTab(currentTab);
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  const collectionParam = searchParams.get("collection");
  useEffect(() => {
    if (collectionParam) {
      setSelectedCollectionId(collectionParam);
    }
  }, [collectionParam]);

  // Aggregated Notebook Annotations State (Milestone 66)
  const [annotations, setAnnotations] = useState<Array<{
    id: string;
    storageKey: string;
    type: "note" | "bookmark";
    bookTitle: string;
    bookId?: string;
    page: number;
    text: string;
    timestamp: string;
  }>>([]);
  const [annotationSearch, setAnnotationSearch] = useState("");

  const loadNotebookAnnotations = useCallback(() => {
    if (typeof window === "undefined") return;
    const items: Array<{
      id: string;
      storageKey: string;
      type: "note" | "bookmark";
      bookTitle: string;
      bookId?: string;
      page: number;
      text: string;
      timestamp: string;
    }> = [];

    try {
      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;

        if (key.startsWith("libris_research_") && key.endsWith("_notes")) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsedNotes = JSON.parse(raw);
            const bookTitlePart = key.replace(/^libris_research_/, "").replace(/_notes$/, "").replace(/_/g, " ");
            const matchedBook = savedBooks.find((b) =>
              b.title.toLowerCase().includes(bookTitlePart.toLowerCase().slice(0, 10))
            );
            if (Array.isArray(parsedNotes)) {
              parsedNotes.forEach((n: any) => {
                items.push({
                  id: n.id || String(Math.random()),
                  storageKey: key,
                  type: "note",
                  bookTitle: n.bookTitle || matchedBook?.title || bookTitlePart,
                  bookId: n.bookId || matchedBook?.id,
                  page: n.page || 1,
                  text: n.text || "",
                  timestamp: n.timestamp || new Date().toISOString(),
                });
              });
            }
          }
        } else if (key.startsWith("libris_research_") && key.endsWith("_bookmarks")) {
          const raw = localStorage.getItem(key);
          if (raw) {
            const parsedBookmarks = JSON.parse(raw);
            const bookTitlePart = key.replace(/^libris_research_/, "").replace(/_bookmarks$/, "").replace(/_/g, " ");
            const matchedBook = savedBooks.find((b) =>
              b.title.toLowerCase().includes(bookTitlePart.toLowerCase().slice(0, 10))
            );
            if (Array.isArray(parsedBookmarks)) {
              parsedBookmarks.forEach((b: any) => {
                items.push({
                  id: b.id || String(Math.random()),
                  storageKey: key,
                  type: "bookmark",
                  bookTitle: b.bookTitle || matchedBook?.title || bookTitlePart,
                  bookId: b.bookId || matchedBook?.id,
                  page: b.page || 1,
                  text: b.label || `Page ${b.page} Bookmark`,
                  timestamp: b.timestamp || new Date().toISOString(),
                });
              });
            }
          }
        }
      }
    } catch {
      // ignore
    }

    setAnnotations(
      items.sort((a, b) => {
        const ta = Date.parse(a.timestamp);
        const tb = Date.parse(b.timestamp);
        return (Number.isNaN(tb) ? 0 : tb) - (Number.isNaN(ta) ? 0 : ta);
      })
    );
  }, [savedBooks]);

  useEffect(() => {
    if (activeTab === "notebooks") {
      loadNotebookAnnotations();
    }
  }, [activeTab, loadNotebookAnnotations]);

  const handleDeleteAnnotation = (annotation: { id: string; storageKey: string }) => {
    try {
      const raw = localStorage.getItem(annotation.storageKey);
      if (raw) {
        const parsed = JSON.parse(raw);
        const filtered = parsed.filter((item: any) => item.id !== annotation.id);
        localStorage.setItem(annotation.storageKey, JSON.stringify(filtered));
        loadNotebookAnnotations();
        toast.success("Entry removed from notebook.");
      }
    } catch {
      toast.error("Could not remove entry.");
    }
  };

  const handleExportNotebook = () => {
    if (annotations.length === 0) {
      toast.info("No research notes to export.");
      return;
    }
    const md =
      `# LibraCore Research Notebook Export\nGenerated: ${new Date().toLocaleString()}\n\n` +
      annotations
        .map(
          (a) =>
            `### ${a.bookTitle} (Page ${a.page})\n**Type:** ${a.type.toUpperCase()} • **Date:** ${new Date(
              a.timestamp
            ).toLocaleString()}\n\n> ${a.text}\n\n---`
        )
        .join("\n\n");
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `libracore-research-notes-${Date.now()}.md`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Research notebook exported to Markdown.");
  };

  // Load live bookmarks and history from Supabase if available
  useEffect(() => {
    async function loadUserData() {
      if (!user) return;
      try {
        const { data: bookmarkRows } = await (supabase
          .from("saved_books") as any)
          .select("book_id, created_at, books(*, categories(*))")
          .eq("user_id", user.id);

        if (bookmarkRows) {
          const mapped = bookmarkRows
            .map((b: any) => b.books)
            .filter(Boolean) as (Book & { categories?: Category | null })[];
          setSavedBooks(mapped);
        }

        const { data: historyRows } = await (supabase
          .from("downloads") as any)
          .select("id, book_id, downloaded_at, time, books(title, author, file_type, file_url, categories(name))")
          .eq("user_id", user.id)
          .order("downloaded_at", { ascending: false });

        if (historyRows && historyRows.length > 0) {
          const mappedHist: DownloadRecord[] = historyRows.map((h: any) => ({
            id: h.id,
            book_id: h.book_id,
            book_title: h.books?.title || "Monograph Asset",
            author: h.books?.author || "Academic Researcher",
            file_type: h.books?.file_type || "PDF",
            file_url: h.books?.file_url || "",
            category_name: h.books?.categories?.name || "General",
            date: new Date(h.downloaded_at || h.time || Date.now()).toLocaleDateString("en-US", {
              month: "short",
              day: "numeric",
              year: "numeric",
            }),
          }));
          setDownloads(mappedHist);
        }
      } catch (err) {
        console.warn("Could not load workspace data from Supabase:", err);
      }
    }
    loadUserData();
  }, [user]);

  const handleRemoveBookmark = async (bookId: string) => {
    const previous = savedBooks;
    setSavedBooks((prev) => prev.filter((b) => b.id !== bookId));
    if (!user) {
      toast.success("Bookmark removed from saved research resources.");
      return;
    }
    try {
      const { error } = await (supabase
        .from("saved_books") as any)
        .delete()
        .eq("user_id", user.id)
        .eq("book_id", bookId);
      if (error) {
        setSavedBooks(previous);
        toast.error("Could not remove bookmark. Please try again.");
        return;
      }
      toast.success("Bookmark removed from saved research resources.");
    } catch (e) {
      console.warn("Could not remove bookmark on server:", e);
      setSavedBooks(previous);
      toast.error("Could not remove bookmark. Please try again.");
    }
  };

  const handleExportCSV = () => {
    const csvContent =
      "data:text/csv;charset=utf-8," +
      ["Book Title,Author,Category,Format,Downloaded At"]
        .concat(
          downloads.map(
            (d) =>
              `"${d.book_title.replace(/"/g, '""')}","${d.author}","${d.category_name}","${d.file_type}","${d.date}"`
          )
        )
        .join("\n");
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `libracore_downloads_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    toast.success("Download history exported as CSV successfully!");

    addNotification({
      title: "Download Audit Exported",
      description: `Exported ${downloads.length} download logs to CSV file.`,
      type: "system",
      href: "/dashboard?tab=history",
    });
  };

  const handleCreateCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCollectionName.trim()) return;
    try {
      setCreatingCollection(true);
      const userId = user?.id;
    if (!userId) return;
      await createUserCollection(userId, {
        name: newCollectionName.trim(),
        description: newColDesc.trim(),
        color: newColColor,
      });
      await loadCollections();
      toast.success(`Research collection "${newCollectionName.trim()}" created!`);

      addNotification({
        title: "Research Collection Created",
        description: `Created collection "${newCollectionName.trim()}".`,
        type: "academic",
        href: "/dashboard?tab=collections",
      });

      setNewCollectionName("");
      setNewColDesc("");
      setNewColColor("indigo");
      setCollectionModalOpen(false);
    } catch (err: any) {
      console.warn("Could not create collection:", err);
      toast.error("Could not create collection. Please try again.");
    } finally {
      setCreatingCollection(false);
    }
  };

  const categoriesExploredCount = new Set(
    [
      ...savedBooks.map((b) => (b.categories?.name || "").trim().toLowerCase()),
      ...downloads.map((d) => (d.category_name || "").trim().toLowerCase()),
    ].filter(Boolean)
  ).size;

  const filteredAndSortedBooks = (() => {
    let list = savedBooks;
    if (selectedCollectionId !== "all") {
      const selectedCol = collections.find((c) => c.id === selectedCollectionId);
      if (selectedCol) {
        const savedMap = new Map(savedBooks.map((b) => [b.id, b]));
        list = selectedCol.book_ids
          .map((id) => savedMap.get(id) || collectionBooksById[id])
          .filter(Boolean) as (Book & { categories?: Category | null })[];
      }
    }

    const sorted = [...list];
    if (sortBy === "title") {
      sorted.sort((a, b) => a.title.localeCompare(b.title));
    } else if (sortBy === "downloads") {
      sorted.sort((a, b) => (b.download_count || 0) - (a.download_count || 0));
    }
    return sorted;
  })();

  const totalDownloadPages = Math.max(1, Math.ceil(downloads.length / DOWNLOADS_PER_PAGE));
  const safeDownloadsPage = Math.min(downloadsPage, totalDownloadPages);
  const paginatedDownloads = downloads.slice(
    (safeDownloadsPage - 1) * DOWNLOADS_PER_PAGE,
    safeDownloadsPage * DOWNLOADS_PER_PAGE
  );

  useEffect(() => {
    if (!authLoading && !user) {
      router.replace("/login?redirectTo=/dashboard");
    }
  }, [authLoading, user, router]);

  if (authLoading && !user) {
    return <PrecisionCenteredLoader label="Verifying scholar session..." />;
  }

  if (!user) {
    return <PrecisionCenteredLoader label="Redirecting to login portal..." />;
  }

  return (
    <RoleLayout
      allow="user"
      activeTab={activeTab}
      onTabChange={(tab) => {
        setActiveTab(tab);
        window.scrollTo({ top: 0, left: 0, behavior: "instant" });
        const newUrl = tab === "overview" ? "/dashboard" : `/dashboard?tab=${tab}`;
        router.replace(newUrl, { scroll: false });
      }}
    >
      <div className="space-y-6 min-h-[calc(100vh-14rem)]">
        {/* ========================================================================= */}
        {/* SCREEN: BORROWED BOOKS (LOANS & FINES) */}
        {/* ========================================================================= */}
        {activeTab === "loans" && <MemberLoansView />}

        {/* ========================================================================= */}
        {/* SCREEN: BOOK ACQUISITION REQUESTS */}
        {/* ========================================================================= */}
        {activeTab === "requests" && <MemberRequestsView />}

        {/* ========================================================================= */}
        {/* SCREEN 1: DASHBOARD OVERVIEW */}
        {/* ========================================================================= */}
        {activeTab === "overview" && (
          <motion.div
            key="overview"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="space-y-4"
          >
            {/* Screen Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 sm:pb-3.5 border-b border-border/60">
              <div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground/95">
                  {t("dashboard.overviewTitle")}
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("dashboard.subtitle")}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <Button
                  className="h-9 px-3.5 text-xs gap-2 font-semibold rounded-xl bg-primary text-primary-foreground shadow-xs hover:bg-primary/90 transition-all hover:shadow-primary/20 hover:shadow-sm"
                  onClick={() => setCollectionModalOpen(true)}
                >
                  <Plus className="h-4 w-4" /> {t("dashboard.newCollection")}
                </Button>
              </div>
            </div>

            {/* KPI Executive Summary Cards - Compact High-Density Polish */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 sm:gap-3.5">
              {/* Card 1: Saved Books */}
              <div className="rounded-xl border border-border/70 bg-card/90 hover:bg-card p-3 sm:p-3.5 shadow-2xs transition-all hover:border-border/90 hover:shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    {t("dashboard.savedBooks")}
                  </span>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <Bookmark className="h-3.5 w-3.5" />
                  </div>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground/95">
                    {n(savedBooks.length)}
                  </h3>
                  <span className="inline-flex items-center rounded-full bg-primary/10 text-primary border border-primary/20 px-2 py-0.2 text-[10px] font-semibold">
                    {t("dashboard.personalQueue")}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground truncate">
                  {t("dashboard.savedBooksSub")}
                </p>
              </div>

              {/* Card 2: Total Downloads */}
              <div className="rounded-xl border border-border/70 bg-card/90 hover:bg-card p-3 sm:p-3.5 shadow-2xs transition-all hover:border-border/90 hover:shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    {t("dashboard.downloads")}
                  </span>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                    <Download className="h-3.5 w-3.5" />
                  </div>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground/95">
                    {n(downloads.length)}
                  </h3>
                  <span className="inline-flex items-center rounded-full bg-secondary px-2 py-0.2 text-[10px] font-medium text-muted-foreground border border-border/60 font-mono">
                    {t("dashboard.auditedTransfers")}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground truncate">
                  {t("dashboard.downloadsSub")}
                </p>
              </div>

              {/* Card 3: Categories Explored */}
              <div className="rounded-xl border border-border/70 bg-card/90 hover:bg-card p-3 sm:p-3.5 shadow-2xs transition-all hover:border-border/90 hover:shadow-xs">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] sm:text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    {t("dashboard.categoriesExplored")}
                  </span>
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400">
                    <Layers className="h-3.5 w-3.5" />
                  </div>
                </div>
                <div className="mt-1.5 flex items-baseline gap-2">
                  <h3 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground/95">
                    {n(categoriesExploredCount)}
                  </h3>
                  <span className="inline-flex items-center rounded-full bg-secondary px-2 py-0.2 text-[10px] font-medium text-muted-foreground border border-border/60">
                    {t("dashboard.domains")}
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-muted-foreground truncate">
                  {t("dashboard.categoriesExploredSub")}
                </p>
              </div>
            </div>

            {/* Recent Saved Monographs Preview */}
            <div className="rounded-xl border border-border/70 bg-card p-3.5 sm:p-4 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <Bookmark className="h-4 w-4 text-primary shrink-0" />
                  <h2 className="text-sm sm:text-base font-semibold tracking-tight text-foreground">
                    {t("dashboard.recentSaved")}
                  </h2>
                  <span className="text-[11px] tabular-nums whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full bg-muted/70 text-muted-foreground">
                    {savedBooks.length} {t("dashboard.queued")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("saved");
                    router.replace("/dashboard?tab=saved", { scroll: false });
                  }}
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t("dashboard.viewAllSaved")}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>

              {savedBooks.length > 0 ? (
                <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                  {savedBooks.slice(0, 3).map((book) => {
                    return (
                      <div
                        key={book.id}
                        className="group relative flex flex-col justify-between rounded-2xl border border-border/75 bg-card p-3 transition-all duration-300 transform-gpu hover:shadow-lg hover:-translate-y-0.5 [perspective:1000px]"
                      >
                        <div>
                          {/* Physical 3D Book Cover Architecture (Tall 2:3 Vertical Proportion) */}
                          <div className="relative w-full aspect-[2/3] overflow-hidden rounded-r-xl rounded-l-xs bg-muted/80 shadow-[2px_4px_16px_-2px_rgba(0,0,0,0.28)] group-hover:shadow-[4px_8px_24px_-2px_rgba(0,0,0,0.38)] transition-all duration-500 transform-gpu group-hover:[transform:rotateY(-6deg)_rotateX(2deg)_translateZ(4px)] [transform-style:preserve-3d]">
                            {/* Physical Book Spine & Hinge Crease (Dual contrast deboss & highlight) */}
                            <div className="absolute left-0 inset-y-0 w-3.5 bg-gradient-to-r from-black/45 via-black/15 to-transparent z-10 pointer-events-none rounded-l-xs" />
                            <div className="absolute left-3 inset-y-0 w-[1px] bg-black/40 z-10 pointer-events-none" />
                            <div className="absolute left-3.5 inset-y-0 w-[1px] bg-white/20 dark:bg-white/10 z-10 pointer-events-none" />

                            {/* Right Page Edge Rim Simulation */}
                            <div className="absolute right-0 inset-y-0 w-1 bg-gradient-to-l from-black/30 via-black/10 to-transparent z-10 pointer-events-none" />

                            {book.cover_url ? (
                              <Image
                                src={getCoverUrl(book.cover_url)}
                                alt={book.title}
                                fill
                                className="object-cover transition-transform duration-500 group-hover:scale-105"
                                sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                              />
                            ) : (
                              <div className="flex h-full w-full flex-col justify-between p-4 text-center bg-gradient-to-b from-indigo-950/85 via-slate-900 to-indigo-950/90 text-white relative">
                                <div className="absolute inset-2.5 rounded-sm border border-amber-400/30 pointer-events-none" />
                                <div className="pt-2">
                                  <span className="text-[9px] uppercase tracking-widest text-amber-300/80 font-mono block">
                                    {book.categories?.name || "Academic"}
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

                            {/* Top contrast scrim gradient */}
                            <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-transparent pointer-events-none" />

                            {/* Top badges */}
                            <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none z-20">
                              <span className="rounded-full bg-background/90 backdrop-blur-md px-2 py-0.5 text-[10px] font-bold text-foreground border border-border/70 shadow-sm font-mono">
                                {book.file_type}
                              </span>
                              {book.is_featured && (
                                <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-amber-950 font-bold border border-amber-200/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_2px_4px_rgba(0,0,0,0.3)] px-2 py-0.5 text-[10px] tracking-tight">
                                  <Sparkles className="h-2.5 w-2.5 text-amber-950 fill-amber-950" /> {t("catalog.featured")}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-2.5 space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline" className="text-[10px] py-0 px-2 text-primary border-primary/30 font-medium bg-primary/5">
                                {book.categories?.name || "Uncategorized"}
                              </Badge>
                              {book.published_year && (
                                <span className="text-[10px] text-muted-foreground font-mono">
                                  • {book.published_year}
                                </span>
                              )}
                            </div>

                            <h3 className="min-h-[2.5rem] w-full flex items-center text-xs sm:text-[13px] font-semibold text-foreground tracking-tight group-hover:text-primary transition-colors">
                              <Link href={`/books/${book.id}`} className="line-clamp-2 leading-snug block w-full break-words [overflow-wrap:anywhere]">
                                {book.title}
                              </Link>
                            </h3>

                            <p className="text-xs text-muted-foreground line-clamp-1 font-medium">
                              {book.author}
                            </p>
                          </div>
                        </div>

                        <div className="mt-auto flex items-center gap-2 pt-2.5 border-t border-border/60">
                          <Button
                            asChild
                            className="flex-1 h-[34px] text-xs font-semibold rounded-xl bg-primary text-primary-foreground gap-1.5 shadow-xs hover:bg-primary/90 transition-all active:scale-[0.98]"
                          >
                            <Link href={`/books/${book.id}`}>
                              <BookOpen className="h-3.5 w-3.5" /> {t("catalog.read")}
                            </Link>
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-[34px] w-[34px] shrink-0 rounded-xl text-primary border-border/80 bg-background/80 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-all shadow-2xs"
                            title="Remove Bookmark"
                            onClick={() => handleRemoveBookmark(book.id)}
                          >
                            <Bookmark className="h-3.5 w-3.5 fill-primary text-primary" />
                          </Button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="py-6 text-center space-y-2">
                  <p className="text-xs text-muted-foreground italic">{t("dashboard.noSavedYet")}</p>
                  <Button asChild size="sm" variant="outline" className="h-8 text-xs">
                    <Link href="/">{t("dashboard.browseCatalog")}</Link>
                  </Button>
                </div>
              )}
            </div>

            {/* Recent Download Activity Preview */}
            <div className="rounded-xl border border-border/70 bg-card p-3.5 sm:p-4 shadow-2xs space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 min-w-0">
                  <History className="h-4 w-4 text-primary shrink-0" />
                  <h2 className="text-sm sm:text-base font-semibold tracking-tight text-foreground">
                    {t("dashboard.recentDownloads")}
                  </h2>
                  <span className="text-[11px] tabular-nums whitespace-nowrap shrink-0 px-2 py-0.5 rounded-full bg-muted/70 text-muted-foreground">
                    {downloads.length} {t("dashboard.itemsLogged")}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveTab("history");
                    router.replace("/dashboard?tab=history", { scroll: false });
                  }}
                  className="text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{t("dashboard.fullDownloadAudit")}</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>

              {downloads.length === 0 ? (
                <div className="rounded-xl border border-dashed border-border/70 bg-muted/15 px-4 py-8 text-center">
                  <p className="text-xs text-muted-foreground max-w-md mx-auto leading-relaxed">
                    {t("dashboard.noDownloadsYet")}
                  </p>
                </div>
              ) : (
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <Table className="min-w-[680px]">
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="w-[38%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {t("dashboard.bookTitle")}
                      </TableHead>
                      <TableHead className="w-[24%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {t("dashboard.author")}
                      </TableHead>
                      <TableHead className="w-[12%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {t("dashboard.format")}
                      </TableHead>
                      <TableHead className="w-[18%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                        {t("dashboard.timestamp")}
                      </TableHead>
                      <TableHead className="w-[8%] text-[10px] font-bold uppercase tracking-wider text-muted-foreground text-right">
                        {t("dashboard.action")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {downloads.slice(0, 4).map((item) => (
                        <TableRow key={item.id} className="hover:bg-muted/30">
                          <TableCell className="py-2.5">
                            <div className="flex items-center gap-2.5">
                              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                                <BookOpen className="h-3.5 w-3.5" />
                              </div>
                              <span className="font-semibold text-xs text-foreground line-clamp-1">
                                {item.book_title}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground font-medium py-2.5">
                            {item.author}
                          </TableCell>
                          <TableCell className="py-2.5">
                            <span className="text-[10px] font-mono font-semibold text-muted-foreground px-2 py-0.5 rounded-md bg-muted/60">
                              {item.file_type}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground font-mono py-2.5">
                            {item.date}
                          </TableCell>
                          <TableCell className="text-right py-2.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Open Book Page"
                              aria-label={`Open ${item.book_title}`}
                              onClick={() => router.push(`/books/${item.book_id}`)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))}
                  </TableBody>
                </Table>
              </div>
              )}
            </div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 2: SAVED RESOURCES & READING QUEUE */}
        {/* ========================================================================= */}
        {activeTab === "saved" && (
          <motion.div
            key="saved"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="space-y-4"
          >
            {/* Screen Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 sm:pb-2.5 border-b border-border/60">
              <div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground/95">
                  {t("dashboard.savedTitle")}
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("dashboard.savedSub")}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <Button
                  variant="outline"
                  className="h-9 px-3.5 text-xs gap-2 font-medium rounded-xl border-border/80 bg-background/80 hover:bg-secondary text-foreground shadow-2xs hover:border-border transition-all"
                  onClick={() => setManageCollectionsOpen(true)}
                >
                  <FolderOpen className="h-3.5 w-3.5 text-muted-foreground" /> {t("dashboard.manageCollections")}
                </Button>
                <Button
                  className="h-9 px-3.5 text-xs gap-2 font-semibold rounded-xl bg-primary text-primary-foreground shadow-xs hover:bg-primary/90 transition-all hover:shadow-primary/20 hover:shadow-sm"
                  onClick={() => setCollectionModalOpen(true)}
                >
                  <Plus className="h-4 w-4" /> {t("dashboard.newCollection")}
                </Button>
              </div>
            </div>

            {/* Thematic Collections Filter Rail */}
            <div className="rounded-xl border border-border/70 bg-card p-3 sm:p-3.5 shadow-2xs space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <FolderKanban className="h-4 w-4 text-primary" />
                  <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    {t("dashboard.filterByCollection")}
                  </span>
                  <Badge variant="outline" className="text-[10px] px-2 py-0.5 rounded-full font-mono border-border/80 text-muted-foreground">
                    {collections.length} {t("dashboard.folders")}
                  </Badge>
                </div>

                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <span className="shrink-0">{t("dashboard.sortBy")}</span>
                  <Select value={sortBy} onValueChange={setSortBy}>
                    <SelectTrigger className="h-9 w-[160px] rounded-lg text-xs font-medium bg-card">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="recent" className="text-xs">{t("dashboard.sortRecent")}</SelectItem>
                      <SelectItem value="title" className="text-xs">{t("dashboard.sortTitle")}</SelectItem>
                      <SelectItem value="downloads" className="text-xs">{t("dashboard.sortDownloads")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              {/* Filter Pills */}
              <div className="flex items-center gap-2 overflow-x-auto pb-1 pt-0.5 scrollbar-thin">
                <button
                  type="button"
                  onClick={() => setSelectedCollectionId("all")}
                  className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border cursor-pointer ${
                    selectedCollectionId === "all"
                      ? "bg-primary text-primary-foreground border-primary shadow-xs"
                      : "bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground border-border/70"
                  }`}
                >
                  <span>{t("dashboard.allSavedResources")}</span>
                  <span
                    className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
                      selectedCollectionId === "all"
                        ? "bg-primary-foreground/20 text-primary-foreground font-bold"
                        : "bg-background text-muted-foreground"
                    }`}
                  >
                    {savedBooks.length}
                  </span>
                </button>

                {collections.map((col) => {
                  const colorMeta = COLLECTION_COLORS[col.color as CollectionColor] || COLLECTION_COLORS.indigo;
                  const isSelected = selectedCollectionId === col.id;
                  return (
                    <button
                      key={col.id}
                      type="button"
                      onClick={() => setSelectedCollectionId(col.id)}
                      className={`inline-flex items-center gap-2 rounded-xl px-3 py-1.5 text-xs font-semibold transition-all whitespace-nowrap border cursor-pointer ${
                        isSelected
                          ? "bg-card text-foreground border-primary shadow-xs ring-1 ring-primary/40 font-bold"
                          : "bg-muted/40 text-muted-foreground hover:bg-muted hover:text-foreground border-border/70"
                      }`}
                    >
                      <span className={`h-2 w-2 rounded-full ${colorMeta.dotClass}`} />
                      <span className="max-w-[180px] truncate">{col.name}</span>
                      <span
                        className={`rounded-full px-1.5 py-0.2 text-[10px] font-mono ${
                          isSelected
                            ? "bg-primary/15 text-primary font-bold"
                            : "bg-background text-muted-foreground"
                        }`}
                      >
                        {col.book_count}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Monograph Cards Grid */}
            {filteredAndSortedBooks.length > 0 ? (
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 2xl:grid-cols-4">
                {filteredAndSortedBooks.map((book) => {
                  const bookCollections = collections.filter((c) => c.book_ids.includes(book.id));
                  return (
                    <div
                      key={book.id}
                      className="group relative flex flex-col justify-between rounded-2xl border border-border/80 bg-card p-3 transition-all duration-300 transform-gpu hover:shadow-lg hover:-translate-y-0.5 [perspective:1000px]"
                    >
                      <div>
                        {/* Physical 3D Book Cover Architecture (Tall 2:3 Vertical Proportion) */}
                        <div className="relative w-full aspect-[2/3] overflow-hidden rounded-r-xl rounded-l-xs bg-muted/80 shadow-[2px_4px_16px_-2px_rgba(0,0,0,0.28)] group-hover:shadow-[4px_8px_24px_-2px_rgba(0,0,0,0.38)] transition-all duration-500 transform-gpu group-hover:[transform:rotateY(-6deg)_rotateX(2deg)_translateZ(4px)] [transform-style:preserve-3d]">
                          {/* Physical Book Spine & Hinge Crease (Dual contrast deboss & highlight) */}
                          <div className="absolute left-0 inset-y-0 w-3.5 bg-gradient-to-r from-black/45 via-black/15 to-transparent z-10 pointer-events-none rounded-l-xs" />
                          <div className="absolute left-3 inset-y-0 w-[1px] bg-black/40 z-10 pointer-events-none" />
                          <div className="absolute left-3.5 inset-y-0 w-[1px] bg-white/20 dark:bg-white/10 z-10 pointer-events-none" />

                          {/* Right Page Edge Rim Simulation */}
                          <div className="absolute right-0 inset-y-0 w-1 bg-gradient-to-l from-black/30 via-black/10 to-transparent z-10 pointer-events-none" />

                          {book.cover_url ? (
                            <Image
                              src={getCoverUrl(book.cover_url)}
                              alt={book.title}
                              fill
                              className="object-cover transition-transform duration-500 group-hover:scale-105"
                              sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, (max-width: 1440px) 33vw, 25vw"
                            />
                          ) : (
                            <div className="flex h-full w-full flex-col justify-between p-4 text-center bg-gradient-to-b from-indigo-950/85 via-slate-900 to-indigo-950/90 text-white relative">
                              <div className="absolute inset-2.5 rounded-sm border border-amber-400/30 pointer-events-none" />
                              <div className="pt-2">
                                <span className="text-[9px] uppercase tracking-widest text-amber-300/80 font-mono block">
                                  {book.categories?.name || "Academic"}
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

                          {/* Top contrast scrim gradient */}
                          <div className="absolute inset-0 bg-gradient-to-b from-black/60 via-black/10 to-transparent pointer-events-none" />

                          {/* Top badges */}
                          <div className="absolute top-2 left-2 right-2 flex items-center justify-between pointer-events-none z-20">
                            <span className="rounded-full bg-background/90 backdrop-blur-md px-2 py-0.5 text-[10px] font-bold text-foreground border border-border/70 shadow-sm font-mono">
                              {book.file_type} • {book.file_size_bytes ? `${(book.file_size_bytes / 1000000).toFixed(1)} MB` : "14.2 MB"}
                            </span>
                            {book.is_featured && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-400 via-amber-300 to-amber-500 text-amber-950 font-bold border border-amber-200/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.7),0_2px_4px_rgba(0,0,0,0.3)] px-2 py-0.5 text-[10px] tracking-tight">
                                <Sparkles className="h-2.5 w-2.5 text-amber-950 fill-amber-950" /> Featured
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="mt-2.5 space-y-0.5">
                          <div className="flex items-center gap-1.5">
                            <Badge variant="outline" className="text-[10px] py-0 px-2 text-primary border-primary/30 font-medium bg-primary/5">
                              {book.categories?.name || "Uncategorized"}
                            </Badge>
                            {book.published_year && (
                              <span className="text-[10px] text-muted-foreground font-mono">
                                • {book.published_year} Edition
                              </span>
                            )}
                          </div>

                          <h3 className="min-h-[2.5rem] w-full flex items-center text-xs sm:text-[13px] font-semibold text-foreground tracking-tight group-hover:text-primary transition-colors">
                            <Link href={`/books/${book.id}`} className="line-clamp-2 leading-snug block w-full break-words [overflow-wrap:anywhere]">
                              {book.title}
                            </Link>
                          </h3>

                          <p className="text-xs text-muted-foreground line-clamp-1 font-medium">
                            {book.author}
                          </p>

                          {/* Assigned Collection Badges */}
                          {bookCollections.length > 0 && (
                            <div className="flex flex-wrap gap-1.5 pt-1">
                              {bookCollections.map((col) => {
                                const colorMeta = COLLECTION_COLORS[col.color as CollectionColor] || COLLECTION_COLORS.indigo;
                                return (
                                  <span
                                    key={col.id}
                                    className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[9px] font-semibold border ${colorMeta.badgeClass}`}
                                  >
                                    <span className={`h-1.5 w-1.5 rounded-full ${colorMeta.dotClass}`} />
                                    <span className="max-w-[120px] truncate">{col.name}</span>
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-auto flex items-center gap-2 pt-3 border-t border-border/50">
                        <Button
                          asChild
                          className="flex-1 h-[34px] text-xs font-semibold rounded-xl bg-primary text-primary-foreground gap-1.5 shadow-xs hover:bg-primary/90 transition-all active:scale-[0.98]"
                        >
                          <Link href={`/books/${book.id}`}>
                            <BookOpen className="h-3.5 w-3.5" /> Read
                          </Link>
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-[34px] w-[34px] shrink-0 rounded-xl text-muted-foreground hover:text-primary hover:border-primary/40 border-border/80 bg-background/80 transition-all shadow-2xs"
                          title="Add to Research Collection"
                          onClick={() => setTargetBookForCollection({ id: book.id, title: book.title })}
                        >
                          <FolderPlus className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                          variant="outline"
                          size="icon"
                          className="h-[34px] w-[34px] shrink-0 rounded-xl text-primary border-border/80 bg-background/80 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 transition-all shadow-2xs"
                          title="Remove Bookmark"
                          onClick={() => handleRemoveBookmark(book.id)}
                        >
                          <Bookmark className="h-3.5 w-3.5 fill-primary text-primary" />
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={Bookmark}
                title={selectedCollectionId === "all" ? "Your saved research workspace is empty" : "No monographs in this collection"}
                description={
                  selectedCollectionId === "all"
                    ? "Explore the academic repository and bookmark monographs to build your active literature index."
                    : "No books have been assigned to this research collection yet. Use the '+' button on any monograph card to organize your research."
                }
                action={
                  selectedCollectionId === "all" ? (
                    <Button asChild size="sm">
                      <Link href="/">{t("dashboard.browseCatalog")}</Link>
                    </Button>
                  ) : (
                    <Button size="sm" variant="outline" onClick={() => setSelectedCollectionId("all")}>
                      {t("dashboard.allSavedResources")}
                    </Button>
                  )
                }
              />
            )}
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 3: DOWNLOAD HISTORY & AUDIT */}
        {/* ========================================================================= */}
        {activeTab === "history" && (
          <motion.div
            key="history"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="space-y-4"
          >
            {/* Screen Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 sm:pb-2.5 border-b border-border/60">
              <div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground/95">
                  {t("dashboard.historyTitle")}
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("dashboard.historySub")}
                </p>
              </div>

              <Button
                variant="outline"
                size="sm"
                className="h-9 px-3.5 text-xs gap-1.5 font-semibold shadow-2xs self-start sm:self-auto rounded-xl"
                onClick={handleExportCSV}
              >
                <Download className="h-3.5 w-3.5 text-muted-foreground" /> {t("dashboard.exportCsv")}
              </Button>
            </div>

            <div className="rounded-xl border border-border/70 bg-card p-3.5 sm:p-4 shadow-2xs space-y-3">
              <div className="overflow-x-auto rounded-xl border border-border/70">
                <Table className="min-w-[700px]">
                  <TableHeader>
                    <TableRow className="bg-muted/40 hover:bg-muted/40">
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {t("dashboard.bookTitle")}
                      </TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {t("dashboard.author")}
                      </TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {t("dashboard.category")}
                      </TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {t("dashboard.format")}
                      </TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                        {t("dashboard.timestamp")}
                      </TableHead>
                      <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right">
                        {t("dashboard.action")}
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {downloads.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={6} className="py-12 text-center text-xs text-muted-foreground">
                          <History className="h-8 w-8 mx-auto mb-2 text-muted-foreground/60" />
                          <p className="font-semibold text-foreground">{t("dashboard.noDownloadsTitle")}</p>
                          <p className="text-[11px] mt-0.5">{t("dashboard.noDownloadsDesc")}</p>
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedDownloads.map((item) => (
                        <TableRow key={item.id} className="hover:bg-muted/30">
                          <TableCell className="py-3">
                            <div className="flex items-center gap-3">
                              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 shrink-0">
                                <BookOpen className="h-4 w-4" />
                              </div>
                              <span className="font-semibold text-xs text-foreground line-clamp-1">
                                {item.book_title}
                              </span>
                            </div>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground font-medium">
                            {item.author}
                          </TableCell>
                          <TableCell>
                            <span className="inline-block rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-2.5 py-0.5 text-[10px] font-bold border border-indigo-500/20">
                              {item.category_name}
                            </span>
                          </TableCell>
                          <TableCell>
                            <span className="text-xs font-mono font-semibold text-muted-foreground">
                              {item.file_type}
                            </span>
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground font-mono">
                            {item.date}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-muted"
                              title="Open Book Page"
                              aria-label={`Open ${item.book_title}`}
                              onClick={() => router.push(`/books/${item.book_id}`)}
                            >
                              <RotateCcw className="h-3.5 w-3.5" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>

              <div className="flex items-center justify-between text-xs text-muted-foreground pt-2">
                <span>
                  Showing {paginatedDownloads.length} of {downloads.length}{" "}
                  {downloads.length === 1 ? "download" : "downloads"} (Page {safeDownloadsPage} of{" "}
                  {totalDownloadPages})
                </span>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-3 text-xs"
                    disabled={safeDownloadsPage <= 1}
                    onClick={() => setDownloadsPage((p) => Math.max(1, p - 1))}
                  >
                    {t("common.previous")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-3 text-xs"
                    disabled={safeDownloadsPage >= totalDownloadPages}
                    onClick={() => setDownloadsPage((p) => Math.min(totalDownloadPages, p + 1))}
                  >
                    {t("common.next")}
                  </Button>
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 4: RESEARCH COLLECTIONS */}
        {/* ========================================================================= */}
        {activeTab === "collections" && (
          <motion.div
            key="collections"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="space-y-4"
          >
            {/* Screen Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 sm:pb-2.5 border-b border-border/60">
              <div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground/95">
                  {t("dashboard.collectionsTitle")}
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("dashboard.collectionsSub")}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <Button
                  variant="outline"
                  className="h-9 px-3.5 text-xs gap-2 font-medium rounded-xl border-border/80 bg-background/80 hover:bg-secondary text-foreground shadow-2xs hover:border-border transition-all"
                  onClick={() => setManageCollectionsOpen(true)}
                >
                  <FolderOpen className="h-3.5 w-3.5 text-muted-foreground" /> {t("dashboard.manageFolders")}
                </Button>
                <Button
                  className="h-9 px-3.5 text-xs gap-2 font-semibold rounded-xl bg-primary text-primary-foreground shadow-xs hover:bg-primary/90 transition-all hover:shadow-primary/20 hover:shadow-sm"
                  onClick={() => setCollectionModalOpen(true)}
                >
                  <Plus className="h-4 w-4" /> {t("dashboard.newCollection")}
                </Button>
              </div>
            </div>

            {/* Collections Grid */}
            {collections.length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5 sm:gap-4">
                {collections.map((col) => {
                  const colorMeta = COLLECTION_COLORS[col.color as CollectionColor] || COLLECTION_COLORS.indigo;
                  return (
                    <div
                      key={col.id}
                      className="rounded-xl border border-border/70 bg-card p-4 shadow-2xs hover:border-primary/40 hover:shadow-sm transition-all flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center justify-between">
                          <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold border ${colorMeta.badgeClass}`}>
                            <span className={`h-2 w-2 rounded-full ${colorMeta.dotClass}`} />
                            <span className="capitalize">{col.color} Cluster</span>
                          </span>
                          <span className="text-[11px] font-mono text-muted-foreground">
                            {col.book_count} {col.book_count === 1 ? "monograph" : "monographs"}
                          </span>
                        </div>

                        <h3 className="text-base font-bold text-foreground tracking-tight line-clamp-1">
                          {col.name}
                        </h3>

                        <p className="text-xs text-muted-foreground line-clamp-2 leading-relaxed">
                          {col.description || "No description"}
                        </p>
                      </div>

                      <div className="pt-3 border-t border-border/60 flex items-center justify-between">
                        <Button
                          size="sm"
                          variant="default"
                          className="text-xs font-semibold gap-1.5"
                          onClick={() => {
                            setSelectedCollectionId(col.id);
                            setActiveTab("saved");
                            router.replace(`/dashboard?tab=saved&collection=${col.id}`, { scroll: false });
                          }}
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>{t("dashboard.viewMonographs")}</span>
                        </Button>

                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-xs text-muted-foreground hover:text-foreground"
                          onClick={() => setManageCollectionsOpen(true)}
                        >
                          {t("sidebar.adminSettings")}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <EmptyState
                icon={FolderOpen}
                title={t("dashboard.noCollectionsTitle")}
                description={t("dashboard.noCollectionsDesc")}
                action={
                  <Button size="sm" onClick={() => setCollectionModalOpen(true)}>
                    <Plus className="h-4 w-4 mr-2" /> {t("dashboard.createFirstCollection")}
                  </Button>
                }
              />
            )}
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN: CENTRALIZED RESEARCH NOTEBOOKS (Milestone 66) */}
        {/* ========================================================================= */}
        {activeTab === "notebooks" && (
          <motion.div
            key="notebooks"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="space-y-4"
          >
            {/* Screen Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-2 sm:pb-2.5 border-b border-border/60">
              <div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-foreground/95 flex items-center gap-2">
                  <PenTool className="h-5 w-5 text-primary" />
                  {t("dashboard.notebooksTitle")}
                </h1>
                <p className="text-xs text-muted-foreground mt-0.5">
                  {t("dashboard.notebooksSub")}
                </p>
              </div>

              <div className="flex items-center gap-2.5">
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 px-3 text-xs gap-1.5 font-medium shadow-2xs"
                  onClick={handleExportNotebook}
                  disabled={annotations.length === 0}
                >
                  <Download className="h-3.5 w-3.5 text-muted-foreground" /> {t("dashboard.exportNotes")}
                </Button>
              </div>
            </div>

            {/* Search Filter Bar */}
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 pt-1">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder={t("dashboard.filterNotesPlaceholder")}
                  value={annotationSearch}
                  onChange={(e) => setAnnotationSearch(e.target.value)}
                  className="pl-9 h-9 text-xs rounded-xl bg-card border-border/70"
                />
              </div>
              <span className="text-xs font-mono text-muted-foreground self-center sm:self-auto">
                {annotations.length} {t("dashboard.entriesRecorded")}
              </span>
            </div>

            {/* Annotations Cards Grid */}
            {annotations.filter((a) => {
              if (!annotationSearch) return true;
              const q = annotationSearch.toLowerCase();
              return a.bookTitle.toLowerCase().includes(q) || a.text.toLowerCase().includes(q);
            }).length > 0 ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4 pt-1">
                {annotations
                  .filter((a) => {
                    if (!annotationSearch) return true;
                    const q = annotationSearch.toLowerCase();
                    return a.bookTitle.toLowerCase().includes(q) || a.text.toLowerCase().includes(q);
                  })
                  .map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-border/70 bg-card p-4 shadow-2xs hover:border-primary/40 hover:shadow-xs transition-all flex flex-col justify-between space-y-3"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2 border-b border-border/50 pb-2">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" />
                            <h3 className="text-xs font-bold text-foreground truncate" title={item.bookTitle}>
                              {item.bookTitle}
                            </h3>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <Badge variant="outline" className="text-[10px] font-mono py-0 px-1.5 border-border">
                              Page {item.page}
                            </Badge>
                            <span
                              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                                item.type === "note"
                                  ? "bg-primary/10 text-primary"
                                  : "bg-amber-500/10 text-amber-600 dark:text-amber-400"
                              }`}
                            >
                              {item.type === "note" ? "Marginalia" : "Bookmark"}
                            </span>
                          </div>
                        </div>

                        <blockquote className="text-xs text-foreground/90 bg-muted/30 p-2.5 rounded-lg border-l-2 border-primary font-serif leading-relaxed italic whitespace-pre-wrap">
                          &quot;{item.text}&quot;
                        </blockquote>

                        <p className="text-[10px] font-mono text-muted-foreground">
                          Recorded:{" "}
                          {!Number.isNaN(Date.parse(item.timestamp))
                            ? new Date(item.timestamp).toLocaleDateString("en-US", {
                                month: "short",
                                day: "numeric",
                                year: "numeric",
                              })
                            : item.timestamp}
                        </p>
                      </div>

                      <div className="pt-2 border-t border-border/50 flex items-center justify-between gap-2">
                        {item.bookId ? (
                          <Button asChild size="sm" variant="outline" className="h-9 px-3 rounded-lg text-xs font-medium border-primary/30 bg-primary/5 text-primary hover:bg-primary/15 gap-1.5">
                            <Link href={`/books/${item.bookId}?page=${item.page}`}>
                              <span>Open Page {item.page}</span>
                              <ExternalLink className="h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground italic">{t("dashboard.inReaderNote")}</span>
                        )}

                        <div className="flex items-center gap-1.5">
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-9 w-9 rounded-lg border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted"
                            onClick={() => {
                              navigator.clipboard.writeText(item.text);
                              toast.success("Note copied to clipboard!");
                            }}
                            title="Copy note text"
                          >
                            <Copy className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-9 w-9 rounded-lg border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                            onClick={() => handleDeleteAnnotation(item)}
                            title="Delete note"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            ) : (
              <EmptyState
                icon={PenTool}
                title={t("dashboard.noNotesTitle")}
                description={
                  annotationSearch
                    ? "No marginalia or bookmarks match your search query."
                    : "Capture marginalia and bookmark critical theorem pages inside any monograph reader to compile your personal research notebook."
                }
              />
            )}
          </motion.div>
        )}

        {/* ========================================================================= */}
        {/* SCREEN 5: SCHOLAR PROFILE */}
        {/* ========================================================================= */}
        {activeTab === "profile" && (
          <motion.div
            key="profile"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: "easeOut" }}
            className="space-y-6"
          >
            {/* Screen Header */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
              <div>
                <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground/95">
                  {t("nav.profile")}
                </h1>
                <p className="text-xs sm:text-sm text-muted-foreground mt-1">
                  {t("profile.subtitle")}
                </p>
              </div>
            </div>

            {/* Pure Profile Settings - Zero Clutter */}
            <ProfileSettings />
          </motion.div>
        )}

        {/* Modal: New Collection */}
        <Dialog open={collectionModalOpen} onOpenChange={setCollectionModalOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <FolderPlus className="h-4 w-4 text-primary" />
                {t("collections.createNew")}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {t("dashboard.collectionsSub")}
              </DialogDescription>
            </DialogHeader>
            <form onSubmit={handleCreateCollection} className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="col-name" className="text-xs font-semibold">
                  {t("collections.nameLabel")} <span className="text-destructive">*</span>
                </Label>
                <Input
                  id="col-name"
                  placeholder="e.g. Reading List"
                  value={newCollectionName}
                  onChange={(e) => setNewCollectionName(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="col-desc" className="text-xs font-semibold">
                  {t("collections.descOptional")}
                </Label>
                <Input
                  id="col-desc"
                  placeholder={t("collections.manageDescPlaceholder")}
                  value={newColDesc}
                  onChange={(e) => setNewColDesc(e.target.value)}
                  className="h-9 text-xs"
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs font-semibold">{t("dashboard.themeColor")}</Label>
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-1.5">
                  {(Object.keys(COLLECTION_COLORS) as CollectionColor[]).map((cKey) => {
                    const cMeta = COLLECTION_COLORS[cKey];
                    const isSelected = newColColor === cKey;
                    return (
                      <button
                        key={cKey}
                        type="button"
                        onClick={() => setNewColColor(cKey)}
                        className={`flex flex-col items-center gap-1 p-2 rounded-xl border text-[10px] font-medium transition-all ${
                          isSelected
                            ? "border-primary bg-primary/10 shadow-2xs ring-2 ring-primary/40 font-bold"
                            : "border-border/70 hover:bg-muted/60"
                        }`}
                      >
                        <span className={`h-3 w-3 rounded-full ${cMeta.dotClass}`} />
                        <span className="capitalize">{cMeta.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <DialogFooter className="gap-2 sm:gap-0 pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setCollectionModalOpen(false)}>
                  {t("common.cancel")}
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={creatingCollection}
                  className="bg-primary text-primary-foreground font-semibold gap-1.5"
                >
                  {creatingCollection ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
                  {t("collections.createBtn")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Modal: Manage Collections */}
        <ManageCollectionsDialog
          open={manageCollectionsOpen}
          onOpenChange={setManageCollectionsOpen}
          collections={collections}
          userId={user?.id}
          onCollectionsChange={loadCollections}
          onCreateClick={() => {
            setManageCollectionsOpen(false);
            setCollectionModalOpen(true);
          }}
        />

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
            onCollectionsUpdated={loadCollections}
          />
        )}
      </div>
    </RoleLayout>
  );
}

export default function StudentDashboardPage() {
  return (
    <Suspense fallback={<PrecisionCenteredLoader label="Loading scholar dashboard..." />}>
      <StudentDashboardContent />
    </Suspense>
  );
}
