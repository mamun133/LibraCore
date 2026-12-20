"use client";

import { useState, useEffect, Suspense } from "react";
import Link from "next/link";
import NextImage from "next/image";
import { useRouter, useSearchParams } from "next/navigation";
import {
  BookOpen,
  Users,
  Download,
  Plus,
  Trash2,
  Edit,
  Sparkles,
  Search,
  FolderTree,
  UploadCloud,
  Image as ImageIcon,
  Loader2,
  Link2,
  Upload,
  ShieldCheck,
  Headphones,
} from "lucide-react";
import { toast } from "sonner";
import { RoleLayout } from "@/components/layout/role-layout";
import { AdminOverviewView } from "@/components/admin/admin-overview-view";
import { AdminSettingsView } from "@/components/admin/admin-settings-view";
import { ConfirmModal } from "@/components/shared/confirm-modal";
import { StatusBadge } from "@/components/shared/status-badge";
import { PrecisionCenteredLoader } from "@/components/shared/precision-loader";
import { useAuth } from "@/hooks/use-auth";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { addNotification } from "@/lib/notifications";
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
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { UserAvatar } from "@/components/shared/user-avatar";
import { AdminCirculationView } from "@/components/admin/admin-circulation-view";
import {
  cn,
  DEFAULT_BOOK_COVER,
  getCoverUrl,
  getAllCoverImages,
  formatDuration,
  formatBytes,
} from "@/lib/utils";
import { supabase } from "@/integrations/supabase/client";
import { useLanguage } from "@/lib/i18n";
import type { Book, Category, Profile, FileType, AppRole } from "@/integrations/supabase/types";

export interface BookImageEntry {
  id: string;
  url: string;
  file?: File;
  isPrimary: boolean;
  name?: string;
}

function AdminDashboardContent() {
  const { user } = useAuth();
  const { t, n } = useLanguage();
  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get("tab") || "overview";
  const [activeTab, setActiveTab] = useState(tabParam);

  useEffect(() => {
    if (tabParam) {
      setActiveTab(tabParam);
    }
  }, [tabParam]);

  const [books, setBooks] = useState<(Book & { categories?: Category | null })[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [users, setUsers] = useState<Profile[]>([]);

  // Search & Filters for books tab
  const [bookSearch, setBookSearch] = useState("");
  const [bookCategoryFilter, setBookCategoryFilter] = useState("all");

  // Deletion modal state
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; type: "book" | "category" } | null>(null);

  // Add Book Dialog State
  const [newBookOpen, setNewBookOpen] = useState(false);
  const [newTitle, setNewTitle] = useState("");
  const [newAuthor, setNewAuthor] = useState("");
  const [newCategoryId, setNewCategoryId] = useState("");
  const [newFormat, setNewFormat] = useState<FileType>("PDF");
  const [newDescription, setNewDescription] = useState("");
  const [newIsbn, setNewIsbn] = useState("");
  const [newPublisher, setNewPublisher] = useState("");
  const [newPublishedYear, setNewPublishedYear] = useState(String(new Date().getFullYear()));
  const [newPageCount, setNewPageCount] = useState("");
  const [newTotalCopies, setNewTotalCopies] = useState("3");
  const [newIsFeatured, setNewIsFeatured] = useState(false);
  const [aiGenerating, setAiGenerating] = useState(false);
  const [uploadingFiles, setUploadingFiles] = useState(false);
  const [resourceFile, setResourceFile] = useState<File | null>(null);
  const [resourceFiles, setResourceFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState<{
    current: number;
    total: number;
    percent: number;
    currentFileName: string;
  } | null>(null);
  const [resourceFileMode, setResourceFileMode] = useState<"upload" | "url">("upload");
  const [customFileUrl, setCustomFileUrl] = useState<string>("");
  const [detectedDuration, setDetectedDuration] = useState<number | null>(null);

  // New Book Image Management (Multi-Image: Primary Cover + Preview Slides)
  const [bookImages, setBookImages] = useState<BookImageEntry[]>([]);
  const [coverMode, setCoverMode] = useState<"upload" | "url">("upload");
  const [customCoverUrl, setCustomCoverUrl] = useState<string>("");

  // MarkItDown Suite State
  const [markitdownProcessing, setMarkitdownProcessing] = useState(false);
  const [markitdownMetrics, setMarkitdownMetrics] = useState<{
    sectionsCount: number;
    percentSaved: number;
    tokensUsed: number;
    estimatedOriginalTokens: number;
    markdown: string;
  } | null>(null);

  // Add Category State
  const [newCategoryName, setNewCategoryName] = useState("");
  const [newCategoryDesc, setNewCategoryDesc] = useState("");

  // Edit Category State (Milestone 66)
  const [editCategoryOpen, setEditCategoryOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [editCatName, setEditCatName] = useState("");
  const [editCatDesc, setEditCatDesc] = useState("");

  // Edit Monograph Modal State
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedBook, setSelectedBook] = useState<(Book & { categories?: Category | null; total_copies?: number; available_copies?: number }) | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAuthor, setEditAuthor] = useState("");
  const [editCategoryId, setEditCategory] = useState("");
  const [editDescription, setEditDescription] = useState("");
  const [editIsbn, setEditIsbn] = useState("");
  const [editPublisher, setEditPublisher] = useState("");
  const [editPublishedYear, setEditPublishedYear] = useState("");
  const [editPageCount, setEditPageCount] = useState("");
  const [editTotalCopies, setEditTotalCopies] = useState("3");
  const [editIsFeatured, setEditIsFeatured] = useState(false);
  const [editDuration, setEditDuration] = useState<number | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editBookImages, setEditBookImages] = useState<BookImageEntry[]>([]);
  const [editCoverMode, setEditCoverMode] = useState<"upload" | "url">("upload");
  const [editCoverUrl, setEditCoverUrl] = useState<string>("");

  // Helper to revoke blob object URLs and prevent memory leaks
  const revokeImageBlobUrls = (images: BookImageEntry[]) => {
    images.forEach((img) => {
      if (img.url && img.url.startsWith("blob:")) {
        try {
          URL.revokeObjectURL(img.url);
        } catch {
          // ignore
        }
      }
    });
  };

  const handleCloseNewBookModal = () => {
    revokeImageBlobUrls(bookImages);
    setNewBookOpen(false);
    setNewTitle("");
    setNewAuthor("");
    setNewDescription("");
    setNewIsbn("");
    setNewPublisher("");
    setNewPublishedYear(String(new Date().getFullYear()));
    setNewPageCount("");
    setNewTotalCopies("3");
    setNewIsFeatured(false);
    setResourceFile(null);
    setResourceFiles([]);
    setUploadProgress(null);
    setDetectedDuration(null);
    setCustomFileUrl("");
    setResourceFileMode("upload");
    setBookImages([]);
    setCoverMode("upload");
    setCustomCoverUrl("");
  };

  const handleCloseEditBookModal = () => {
    revokeImageBlobUrls(editBookImages);
    setEditModalOpen(false);
    setSelectedBook(null);
    setEditBookImages([]);
    setEditDuration(null);
    setEditCoverUrl("");
  };

  // HTML5 audio duration probe with 5-second timeout and cleanup for remote URLs
  const probeAudioUrlDuration = (url: string) => {
    try {
      const audioObj = new Audio(url);
      let resolved = false;

      const cleanup = () => {
        resolved = true;
        audioObj.onloadedmetadata = null;
        audioObj.onerror = null;
        audioObj.src = "";
      };

      const timer = setTimeout(() => {
        if (!resolved) {
          cleanup();
          toast.info("Audio duration probe timed out. You may enter duration manually.");
        }
      }, 5000);

      audioObj.onloadedmetadata = () => {
        clearTimeout(timer);
        if (!resolved && audioObj.duration && !isNaN(audioObj.duration) && isFinite(audioObj.duration)) {
          setDetectedDuration(Math.round(audioObj.duration));
          toast.success(`Audio duration detected: ${formatDuration(Math.round(audioObj.duration))}`);
        }
        cleanup();
      };

      audioObj.onerror = () => {
        clearTimeout(timer);
        cleanup();
        toast.info("Could not probe remote audio duration. You may enter duration manually.");
      };
    } catch {
      // fallback
    }
  };

  // Multi-image management helper functions
  const handleAddImageFiles = (files: FileList | null, isEdit = false) => {
    if (!files || files.length === 0) return;
    const newItems: BookImageEntry[] = Array.from(files).map((file, idx) => ({
      id: `file-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      url: URL.createObjectURL(file),
      file,
      name: file.name,
      isPrimary: false,
    }));

    if (isEdit) {
      setEditBookImages((prev) => {
        const combined = [...prev, ...newItems];
        if (!combined.some((item) => item.isPrimary) && combined.length > 0) {
          combined[0].isPrimary = true;
        }
        return combined;
      });
    } else {
      setBookImages((prev) => {
        const combined = [...prev, ...newItems];
        if (!combined.some((item) => item.isPrimary) && combined.length > 0) {
          combined[0].isPrimary = true;
        }
        return combined;
      });
    }
    toast.success(`Added ${newItems.length} image${newItems.length > 1 ? "s" : ""} to asset gallery.`);
  };

  const handleAddImageUrl = (urlToAdd: string, isEdit = false) => {
    const trimmed = urlToAdd.trim();
    if (!trimmed) {
      toast.error("Please enter a valid image URL.");
      return;
    }
    const newItem: BookImageEntry = {
      id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      url: trimmed,
      name: "Image URL Link",
      isPrimary: false,
    };

    if (isEdit) {
      setEditBookImages((prev) => {
        const combined = [...prev, newItem];
        if (!combined.some((item) => item.isPrimary) && combined.length > 0) {
          combined[0].isPrimary = true;
        }
        return combined;
      });
      setEditCoverUrl("");
    } else {
      setBookImages((prev) => {
        const combined = [...prev, newItem];
        if (!combined.some((item) => item.isPrimary) && combined.length > 0) {
          combined[0].isPrimary = true;
        }
        return combined;
      });
      setCustomCoverUrl("");
    }
    toast.success("Image URL added to gallery!");
  };

  const handleSetPrimaryImage = (id: string, isEdit = false) => {
    if (isEdit) {
      setEditBookImages((prev) =>
        prev.map((item) => ({ ...item, isPrimary: item.id === id }))
      );
    } else {
      setBookImages((prev) =>
        prev.map((item) => ({ ...item, isPrimary: item.id === id }))
      );
    }
    toast.info("Primary book cover updated.");
  };

  const handleRemoveImageEntry = (id: string, isEdit = false) => {
    if (isEdit) {
      setEditBookImages((prev) => {
        const itemToRemove = prev.find((item) => item.id === id);
        if (itemToRemove?.url && itemToRemove.url.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(itemToRemove.url);
          } catch {
            // ignore
          }
        }
        const filtered = prev.filter((item) => item.id !== id);
        if (filtered.length > 0 && !filtered.some((item) => item.isPrimary)) {
          filtered[0].isPrimary = true;
        }
        return filtered;
      });
    } else {
      setBookImages((prev) => {
        const itemToRemove = prev.find((item) => item.id === id);
        if (itemToRemove?.url && itemToRemove.url.startsWith("blob:")) {
          try {
            URL.revokeObjectURL(itemToRemove.url);
          } catch {
            // ignore
          }
        }
        const filtered = prev.filter((item) => item.id !== id);
        if (filtered.length > 0 && !filtered.some((item) => item.isPrimary)) {
          filtered[0].isPrimary = true;
        }
        return filtered;
      });
    }
    toast.info("Image removed from gallery.");
  };


  // Load live data from Supabase
  useEffect(() => {
    async function loadAdminData() {
      try {
        const [booksRes, catsRes, usersRes] = await Promise.all([
          supabase
            .from("books")
            .select("*, categories(*)")
            .order("created_at", { ascending: false }),
          supabase
            .from("categories")
            .select("*")
            .order("display_order", { ascending: true }),
          supabase
            .from("profiles")
            .select("*")
            .order("created_at", { ascending: false }),
        ]);

        if (catsRes.data && catsRes.data.length > 0) {
          const loadedCats = catsRes.data as unknown as Category[];
          setCategories(loadedCats);
          if (loadedCats[0]) {
            setNewCategoryId((prev) => prev || loadedCats[0].id);
          }
        }

        if (booksRes.data && booksRes.data.length > 0) {
          const mapped = (booksRes.data as any[]).map((b: any) => ({
            ...b,
            file_type: (b.file_type?.toUpperCase() || "PDF") as FileType,
          }));
          setBooks(mapped);
        }

        if (usersRes.data && usersRes.data.length > 0) {
          setUsers(usersRes.data as unknown as Profile[]);
        }
      } catch (err) {
        console.warn("Could not query Supabase in Admin, using fallback data:", err);
      }
    }

    loadAdminData();
  }, []);

  // Confirm delete handler
  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;

    if (deleteTarget.type === "book") {
      const bookToDelete = books.find((b) => b.id === deleteTarget.id);
      try {
        // Block deletion if active loans exist for this book
        const { data: activeBookLoans } = await (supabase.from("loans") as any)
          .select("id")
          .eq("book_id", deleteTarget.id)
          .neq("status", "returned");

        if (Array.isArray(activeBookLoans) && activeBookLoans.length > 0) {
          toast.error(
            `Cannot delete this book while ${activeBookLoans.length} active ${
              activeBookLoans.length === 1 ? "loan exists" : "loans exist"
            }. Return all borrowed copies first.`
          );
          setDeleteModalOpen(false);
          setDeleteTarget(null);
          return;
        }

        const { error } = await supabase.from("books").delete().eq("id", deleteTarget.id);
        if (error) {
          toast.error(`Failed to remove book: ${error.message}`);
          return;
        }

        setBooks((prev) => prev.filter((b) => b.id !== deleteTarget.id));

        // Remove storage files if hosted in Supabase storage buckets
        if (bookToDelete?.file_url && bookToDelete.file_url.includes("library-files")) {
          const fileName = bookToDelete.file_url.split("?")[0].split("/").pop();
          if (fileName) {
            await supabase.storage.from("library-files").remove([fileName]);
          }
        }
        if (bookToDelete?.cover_url) {
          const coverUrls = getAllCoverImages(bookToDelete.cover_url);
          const coverFiles = coverUrls
            .filter((u) => u.includes("book-covers"))
            .map((u) => u.split("?")[0].split("/").pop())
            .filter(Boolean) as string[];
          if (coverFiles.length > 0) {
            await supabase.storage.from("book-covers").remove(coverFiles);
          }
        }

        toast.success("Book and media assets removed from catalog.");
      } catch (err: any) {
        toast.error(`Failed to delete book: ${err?.message || "Unknown error"}`);
      }
    } else if (deleteTarget.type === "category") {
      try {
        const assignedBooksCount = books.filter((b) => b.category_id === deleteTarget.id).length;
        if (assignedBooksCount > 0) {
          toast.error(
            `Cannot delete this category while ${assignedBooksCount} ${
              assignedBooksCount === 1 ? "book is" : "books are"
            } assigned to it. Reassign or remove those books first.`
          );
          setDeleteModalOpen(false);
          setDeleteTarget(null);
          return;
        }

        const { error } = await supabase.from("categories").delete().eq("id", deleteTarget.id);
        if (error) {
          toast.error(`Failed to remove category: ${error.message}`);
          return;
        }

        setCategories((prev) => prev.filter((c) => c.id !== deleteTarget.id));
        toast.success("Category deleted.");
      } catch (err: any) {
        toast.error(`Failed to delete category: ${err?.message || "Unknown error"}`);
      }
    }

    setDeleteModalOpen(false);
    setDeleteTarget(null);
  };

  // AI Description Generator
  const handleGenerateAiSummary = async () => {
    if (!newTitle.trim()) {
      toast.error("Please enter a title first to generate AI summary.");
      return;
    }
    setAiGenerating(true);
    const catName = categories.find((c) => c.id === newCategoryId)?.name || "General";

    try {
      const res = await fetch("/api/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate-summary",
          title: newTitle,
          author: newAuthor || "Unknown Author",
          category: catName,
        }),
      });
      const data = await res.json();
      if (data?.result?.description) {
        setNewDescription(data.result.description);
        toast.success("✨ LibraCore AI formulated an academic summary!");
      }
    } catch {
      toast.error("Could not reach LibraCore AI. Please enter description manually.");
    } finally {
      setAiGenerating(false);
    }
  };

  // LibraCore AI Document Intelligence & Token Optimization
  const handleProcessWithMarkitdown = async () => {
    if (!newTitle.trim()) {
      toast.error("Please enter a monograph title before running LibraCore AI processing.");
      return;
    }
    setMarkitdownProcessing(true);
    try {
      const catName = categories.find((c) => c.id === newCategoryId)?.name || "General";
      const res = await fetch("/api/document/convert", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: newTitle,
          author: newAuthor || "Unknown Author",
          category: catName,
          description: newDescription,
        }),
      });
      const data = await res.json();
      if (data?.success) {
        setMarkitdownMetrics({
          sectionsCount: data.sections?.length || 0,
          percentSaved: data.percentSaved || 92,
          tokensUsed: data.tokensUsed || 1100,
          estimatedOriginalTokens: data.estimatedOriginalTokens || 18500,
          markdown: data.markdown || "",
        });
        if (!newDescription.trim() && data.markdown) {
          setNewDescription(`Processed with LibraCore AI Document Intelligence. Extracted ${data.sections?.length || 0} scholarly sections with high fidelity mathematical proofs, tables, and citations.`);
        }
        toast.success(`✨ LibraCore AI processed document: Saved ${data.percentSaved || 92}% token footprint!`);
      } else {
        toast.error("Could not complete document processing.");
      }
    } catch {
      toast.error("LibraCore AI document processing error.");
    } finally {
      setMarkitdownProcessing(false);
    }
  };

  // Update Existing Monograph
  const handleUpdateBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBook) return;
    if (!editTitle.trim() || !editAuthor.trim()) {
      toast.error("Title and author are required.");
      return;
    }
    setSavingEdit(true);

    try {
      // Auto-commit any pending cover image URL before updating
      let activeEditImages = [...editBookImages];
      if (editCoverUrl.trim()) {
        const autoPendingUrl = editCoverUrl.trim();
        const autoEntry: BookImageEntry = {
          id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: autoPendingUrl,
          name: "Image URL Link",
          isPrimary: activeEditImages.length === 0,
        };
        activeEditImages.push(autoEntry);
        setEditBookImages(activeEditImages);
        setEditCoverUrl("");
      }

      // 1. Process all images in activeEditImages (upload any local files, place primary first)
      const sortedImages = [...activeEditImages].sort(
        (a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0)
      );
      const finalUrls: string[] = [];

      for (const img of sortedImages) {
        if (img.file) {
          try {
            const fileExt = img.file.name.split(".").pop() || "jpg";
            const coverPath = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${fileExt}`;
            const { data: coverUpload, error: coverErr } = await supabase.storage
              .from("book-covers")
              .upload(coverPath, img.file, { upsert: true });

            if (!coverErr && coverUpload) {
              const { data: pubData } = supabase.storage
                .from("book-covers")
                .getPublicUrl(coverPath);
              if (pubData?.publicUrl) finalUrls.push(pubData.publicUrl);
            } else {
              // Convert to base64 Data URL so cover image persists even if storage bucket is not initialized
              const reader = new FileReader();
              const base64 = await new Promise<string>((resolve) => {
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = () => resolve("");
                reader.readAsDataURL(img.file!);
              });
              if (base64) finalUrls.push(base64);
            }
          } catch {
            // Do not persist ephemeral blob: URLs to database
          }
        } else if (img.url && img.url.trim() && !img.url.startsWith("blob:")) {
          finalUrls.push(img.url.trim());
        }
      }

      let finalCoverUrl: string | null = null;
      if (finalUrls.length === 1) {
        finalCoverUrl = finalUrls[0];
      } else if (finalUrls.length > 1) {
        finalCoverUrl = JSON.stringify(finalUrls);
      }

      const selectedCategory = categories.find((c) => c.id === editCategoryId);
      const isAudio = selectedBook.file_type?.toUpperCase() === "AUDIO";
      const finalDuration = isAudio ? editDuration : selectedBook.duration_seconds;
      const parsedYear = editPublishedYear.trim() ? parseInt(editPublishedYear, 10) : null;
      const parsedPages = editPageCount.trim() ? parseInt(editPageCount, 10) : null;
      const parsedCopies = Math.max(1, parseInt(editTotalCopies, 10) || 3);
      const prevTotal = selectedBook.total_copies ?? 3;
      const prevAvail = selectedBook.available_copies ?? prevTotal;
      const nextAvail = Math.max(0, Math.min(parsedCopies, prevAvail + (parsedCopies - prevTotal)));

      const updatePayload: Record<string, any> = {
        title: editTitle.trim(),
        author: editAuthor.trim(),
        category_id: editCategoryId || null,
        description: editDescription.trim(),
        isbn: editIsbn.trim() || null,
        publisher: editPublisher.trim() || null,
        published_year: Number.isNaN(parsedYear) ? null : parsedYear,
        page_count: isAudio ? null : Number.isNaN(parsedPages) ? null : parsedPages,
        total_copies: parsedCopies,
        available_copies: nextAvail,
        is_featured: editIsFeatured,
        cover_url: finalCoverUrl,
        duration_seconds: finalDuration,
        updated_at: new Date().toISOString(),
      };

      const { error: updateErr } = await (supabase.from("books") as any)
        .update(updatePayload)
        .eq("id", selectedBook.id);

      // Fallback ONLY if total_copies/available_copies columns don't exist yet; surface real DB errors
      if (updateErr) {
        const isMissingCopyCol = /total_copies|available_copies/i.test(updateErr.message || "");
        if (!isMissingCopyCol) {
          throw updateErr;
        }
        const { total_copies: _tc, available_copies: _ac, ...basePayload } = updatePayload;
        void _tc;
        void _ac;
        const { error: fallbackErr } = await (supabase.from("books") as any)
          .update(basePayload)
          .eq("id", selectedBook.id);
        if (fallbackErr) {
          throw fallbackErr;
        }
      }

      setBooks((prev) =>
        prev.map((b) =>
          b.id === selectedBook.id
            ? {
                ...b,
                title: editTitle.trim(),
                author: editAuthor.trim(),
                category_id: editCategoryId,
                categories: selectedCategory || b.categories,
                description: editDescription.trim(),
                isbn: editIsbn.trim() || null,
                publisher: editPublisher.trim() || null,
                published_year: Number.isNaN(parsedYear) ? null : parsedYear,
                page_count: isAudio ? null : Number.isNaN(parsedPages) ? null : parsedPages,
                total_copies: parsedCopies,
                available_copies: nextAvail,
                is_featured: editIsFeatured,
                cover_url: finalCoverUrl,
                duration_seconds: finalDuration,
              }
            : b
        )
      );
      toast.success("Monograph metadata and asset photos updated successfully!");
      revokeImageBlobUrls(editBookImages);
      setEditModalOpen(false);
      setSelectedBook(null);
      setEditBookImages([]);
      setEditDuration(null);
      setEditCoverUrl("");
    } catch (err: any) {
      toast.error(err?.message || "Failed to update monograph metadata.");
    } finally {
      setSavingEdit(false);
    }
  };

  // Save Book (with Supabase Storage multi-image upload & batch file ingestion)
  const handleSaveBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newAuthor.trim()) {
      toast.error("Title and author are required.");
      return;
    }

    setUploadingFiles(true);

    try {
      // Ensure the browser Supabase client has an active authenticated JWT before writing
      let { data: { session: activeSession } } = await supabase.auth.getSession();
      if (!activeSession) {
        const { data: refreshed } = await supabase.auth.refreshSession();
        activeSession = refreshed?.session ?? null;
      }
      if (!activeSession) {
        toast.error("Your login session expired. Please sign out and sign in again to upload books.");
        setUploadingFiles(false);
        return;
      }

      // Auto-commit any pending cover image URL before publishing
      let activeBookImages = [...bookImages];
      if (customCoverUrl.trim()) {
        const autoPendingUrl = customCoverUrl.trim();
        const autoEntry: BookImageEntry = {
          id: `url-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          url: autoPendingUrl,
          name: "Image URL Link",
          isPrimary: activeBookImages.length === 0,
        };
        activeBookImages.push(autoEntry);
        setBookImages(activeBookImages);
        setCustomCoverUrl("");
      }

      // 1. Process all selected book images (upload files, collect URLs, primary first)
      const sortedImages = [...activeBookImages].sort(
        (a, b) => (b.isPrimary ? 1 : 0) - (a.isPrimary ? 1 : 0)
      );
      const finalUrls: string[] = [];

      for (const img of sortedImages) {
        if (img.file) {
          try {
            const fileExt = img.file.name.split(".").pop() || "jpg";
            const coverPath = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}.${fileExt}`;
            const { data: coverUpload, error: coverErr } = await supabase.storage
              .from("book-covers")
              .upload(coverPath, img.file, { upsert: true });

            if (!coverErr && coverUpload) {
              const { data: pubData } = supabase.storage
                .from("book-covers")
                .getPublicUrl(coverPath);
              if (pubData?.publicUrl) finalUrls.push(pubData.publicUrl);
            } else {
              // Convert to base64 Data URL so cover image persists even if storage bucket is not initialized
              const reader = new FileReader();
              const base64 = await new Promise<string>((resolve) => {
                reader.onload = () => resolve(reader.result as string);
                reader.onerror = () => resolve("");
                reader.readAsDataURL(img.file!);
              });
              if (base64) finalUrls.push(base64);
            }
          } catch {
            // Do not persist ephemeral blob: URLs to database
          }
        } else if (img.url && img.url.trim() && !img.url.startsWith("blob:")) {
          finalUrls.push(img.url.trim());
        }
      }

      let coverUrl: string | null = null;
      if (finalUrls.length === 1) {
        coverUrl = finalUrls[0];
      } else if (finalUrls.length > 1) {
        coverUrl = JSON.stringify(finalUrls);
      }

      const categoryObj = categories.find((c) => c.id === newCategoryId) || categories[0];

      // 2. Resolve Document / Audio Files
      if (resourceFileMode === "url") {
        // Mode A: Standard Single Save via Remote URL
        if (!customFileUrl.trim()) {
          toast.error("Please enter a valid document or audio URL.");
          setUploadingFiles(false);
          return;
        }

        const fileUrl = customFileUrl.trim();
        const calculatedFileSize = 0;
        const parsedNewYear = parseInt(newPublishedYear, 10) || new Date().getFullYear();
        const parsedNewPages = newPageCount.trim() ? parseInt(newPageCount, 10) : null;
        const parsedNewCopies = Math.max(1, parseInt(newTotalCopies, 10) || 3);

        const newBookRecord = {
          title: newTitle.trim(),
          author: newAuthor.trim(),
          isbn: newIsbn.trim() || null,
          description: newDescription.trim() || null,
          ai_summary: newDescription.trim().slice(0, 240) || null,
          category_id: categoryObj ? categoryObj.id : null,
          file_type: newFormat.toLowerCase(),
          file_url: fileUrl,
          cover_url: coverUrl,
          file_size_bytes: calculatedFileSize,
          page_count: newFormat === "AUDIO" ? null : parsedNewPages,
          duration_seconds: newFormat === "AUDIO" ? (detectedDuration ?? null) : null,
          language: "English",
          publisher: newPublisher.trim() || null,
          total_copies: parsedNewCopies,
          available_copies: parsedNewCopies,
          is_featured: newIsFeatured,
          download_count: 0,
          view_count: 0,
          published_year: parsedNewYear,
        };

        const { data: inserted, error: insertErr } = await (supabase
          .from("books") as any)
          .insert(newBookRecord)
          .select("*, categories(*)")
          .single();

        if (!insertErr && inserted) {
          const formattedNew: Book & { categories?: Category | null } = {
            ...inserted,
            file_type: (inserted.file_type?.toUpperCase() || "PDF") as FileType,
          };
          setBooks((prev) => [formattedNew, ...prev]);
          toast.success(`"${newTitle}" successfully published to catalog!`);

          addNotification({
            title: "Monograph Published",
            description: `Published "${newTitle}" (${newFormat}) to the digital repository.`,
            type: "system",
            href: "/admin?tab=books",
          });
        } else {
          toast.error(insertErr?.message || `Failed to publish "${newTitle}" to database.`);
          return;
        }
      } else {
        // Mode B: File Upload (Single file or Batch Multi-File Ingestion)
        const filesToUpload = resourceFiles.length > 0 ? resourceFiles : (resourceFile ? [resourceFile] : []);
        if (filesToUpload.length === 0) {
          toast.error("Please upload a manuscript file or enter a document URL.");
          setUploadingFiles(false);
          return;
        }

        const totalCount = filesToUpload.length;
        let successfulCount = 0;

        if (totalCount === 1) {
          // Standard Single Save for 1 file
          const currentFile = filesToUpload[0];
          if (currentFile.size <= 0) {
            toast.error(`File "${currentFile.name}" is empty (0 bytes).`);
            setUploadingFiles(false);
            return;
          }
          if (currentFile.size > 100 * 1024 * 1024) {
            toast.error(`File "${currentFile.name}" exceeds the maximum permitted limit of 100MB.`);
            setUploadingFiles(false);
            return;
          }

          setUploadProgress({
            current: 1,
            total: 1,
            percent: 50,
            currentFileName: currentFile.name,
          });

          const filePath = `${Date.now()}-${currentFile.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;
          let singleFileUrl = "";

          try {
            const { data: fileUpload, error: fileErr } = await supabase.storage
              .from("library-files")
              .upload(filePath, currentFile, { upsert: true });

            if (!fileErr && fileUpload) {
              const { data: pubData } = supabase.storage
                .from("library-files")
                .getPublicUrl(filePath);
              if (pubData?.publicUrl) singleFileUrl = pubData.publicUrl;
            } else {
              console.warn(`Storage upload warning for ${currentFile.name}:`, fileErr);
              if (currentFile.size <= 3 * 1024 * 1024) {
                const reader = new FileReader();
                const base64 = await new Promise<string>((resolve) => {
                  reader.onload = () => resolve(reader.result as string);
                  reader.onerror = () => resolve("");
                  reader.readAsDataURL(currentFile);
                });
                if (base64) singleFileUrl = base64;
              } else {
                toast.error(
                  `Storage upload failed for "${currentFile.name}" (${formatBytes(currentFile.size)}). Please retry or use a hosted URL.`
                );
                setUploadingFiles(false);
                setUploadProgress(null);
                return;
              }
            }
          } catch (fileErr) {
            console.error(`Error uploading ${currentFile.name}:`, fileErr);
            toast.error(`Failed to upload "${currentFile.name}" to cloud storage.`);
            setUploadingFiles(false);
            setUploadProgress(null);
            return;
          }

          setUploadProgress({
            current: 1,
            total: 1,
            percent: 100,
            currentFileName: currentFile.name,
          });

          const parsedSingleYear = parseInt(newPublishedYear, 10) || new Date().getFullYear();
          const parsedSinglePages = newPageCount.trim() ? parseInt(newPageCount, 10) : null;
          const parsedSingleCopies = Math.max(1, parseInt(newTotalCopies, 10) || 3);

          const newBookRecord = {
            title: newTitle.trim(),
            author: newAuthor.trim(),
            isbn: newIsbn.trim() || null,
            description: newDescription.trim() || `${newTitle} by ${newAuthor}.`,
            ai_summary: newDescription.trim().slice(0, 240) || null,
            category_id: categoryObj ? categoryObj.id : null,
            file_type: newFormat.toLowerCase(),
            file_url: singleFileUrl,
            cover_url: coverUrl,
            file_size_bytes: currentFile.size,
            page_count: newFormat === "AUDIO" ? null : parsedSinglePages,
            duration_seconds: newFormat === "AUDIO" ? (detectedDuration ?? null) : null,
            language: "English",
            publisher: newPublisher.trim() || null,
            total_copies: parsedSingleCopies,
            available_copies: parsedSingleCopies,
            is_featured: newIsFeatured,
            download_count: 0,
            view_count: 0,
            published_year: parsedSingleYear,
          };

          const { data: inserted, error: insertErr } = await (supabase
            .from("books") as any)
            .insert(newBookRecord)
            .select("*, categories(*)")
            .single();

          if (!insertErr && inserted) {
            const formattedNew: Book & { categories?: Category | null } = {
              ...inserted,
              file_type: (inserted.file_type?.toUpperCase() || "PDF") as FileType,
            };
            setBooks((prev) => [formattedNew, ...prev]);
            toast.success(`"${newTitle}" successfully published to catalog!`);

            addNotification({
              title: "Monograph Published",
              description: `Published "${newTitle}" (${newFormat}) to the digital repository.`,
              type: "system",
              href: "/admin?tab=books",
            });
          } else {
            toast.error(insertErr?.message || `Failed to publish "${newTitle}" to database.`);
            return;
          }
        } else {
          // Batch Upload for Multiple Files (F6)
          for (let i = 0; i < totalCount; i++) {
            const currentFile = filesToUpload[i];
            const pct = Math.min(100, Math.round(((i + 1) / totalCount) * 100));
            setUploadProgress({
              current: i + 1,
              total: totalCount,
              percent: pct,
              currentFileName: currentFile.name,
            });

            if (currentFile.size <= 0) {
              toast.error(`File "${currentFile.name}" is empty (0 bytes).`);
              continue;
            }
            if (currentFile.size > 100 * 1024 * 1024) {
              toast.error(`File "${currentFile.name}" exceeds the maximum permitted limit of 100MB.`);
              continue;
            }

            let singleFileUrl = "";
            const filePath = `${Date.now()}-${i}-${currentFile.name.replace(/[^a-zA-Z0-9.-]/g, "_")}`;

            try {
              const { data: fileUpload, error: fileErr } = await supabase.storage
                .from("library-files")
                .upload(filePath, currentFile, { upsert: true });

              if (!fileErr && fileUpload) {
                const { data: pubData } = supabase.storage
                  .from("library-files")
                  .getPublicUrl(filePath);
                if (pubData?.publicUrl) singleFileUrl = pubData.publicUrl;
              } else {
                console.warn(`Storage upload warning for ${currentFile.name}:`, fileErr);
                if (currentFile.size <= 3 * 1024 * 1024) {
                  const reader = new FileReader();
                  const base64 = await new Promise<string>((resolve) => {
                    reader.onload = () => resolve(reader.result as string);
                    reader.onerror = () => resolve("");
                    reader.readAsDataURL(currentFile);
                  });
                  if (base64) singleFileUrl = base64;
                } else {
                  toast.error(
                    `Storage upload failed for "${currentFile.name}" (file exceeds inline fallback limit). Skipped.`
                  );
                  continue;
                }
              }
            } catch (fileErr) {
              console.error(`Error uploading ${currentFile.name}:`, fileErr);
              toast.error(`Failed to upload "${currentFile.name}" to cloud storage. Skipped.`);
              continue;
            }

            if (!singleFileUrl) {
              toast.error(`Failed to stage file "${currentFile.name}".`);
              continue;
            }

            const fileExt = currentFile.name.split(".").pop()?.toUpperCase() || "PDF";
            const fileFormat: FileType = ["MP3", "WAV", "OGG", "M4A"].includes(fileExt)
              ? "AUDIO"
              : fileExt === "EPUB"
              ? "EPUB"
              : "PDF";

            const bookTitle = `${newTitle.trim()} (Vol. ${i + 1}: ${currentFile.name.replace(/\.[^/.]+$/, "")})`;

            const parsedBatchYear = parseInt(newPublishedYear, 10) || new Date().getFullYear();
            const parsedBatchPages = newPageCount.trim() ? parseInt(newPageCount, 10) : null;
            const parsedBatchCopies = Math.max(1, parseInt(newTotalCopies, 10) || 3);

            const newBookRecord = {
              title: bookTitle,
              author: newAuthor.trim(),
              isbn: newIsbn.trim() || null,
              description: newDescription.trim() || `${bookTitle} by ${newAuthor}.`,
              ai_summary: newDescription.trim().slice(0, 240) || null,
              category_id: categoryObj ? categoryObj.id : null,
              file_type: fileFormat.toLowerCase(),
              file_url: singleFileUrl,
              cover_url: coverUrl,
              file_size_bytes: currentFile.size,
              page_count: fileFormat === "AUDIO" ? null : parsedBatchPages,
              duration_seconds: fileFormat === "AUDIO" ? (detectedDuration ?? null) : null,
              language: "English",
              publisher: newPublisher.trim() || null,
              total_copies: parsedBatchCopies,
              available_copies: parsedBatchCopies,
              is_featured: newIsFeatured,
              download_count: 0,
              view_count: 0,
              published_year: parsedBatchYear,
            };

            try {
              const { data: inserted, error: insertErr } = await (supabase
                .from("books") as any)
                .insert(newBookRecord)
                .select("*, categories(*)")
                .single();

              if (!insertErr && inserted) {
                const formattedNew: Book & { categories?: Category | null } = {
                  ...inserted,
                  file_type: (inserted.file_type?.toUpperCase() || "PDF") as FileType,
                };
                setBooks((prev) => [formattedNew, ...prev]);
                successfulCount++;
              } else {
                toast.error(insertErr?.message || `Failed to save "${bookTitle}" to database.`);
              }
            } catch (err) {
              console.error(`Error saving book ${bookTitle}:`, err);
            }
          }

          if (successfulCount > 0) {
            toast.success(`Successfully published ${successfulCount} of ${totalCount} monograph volumes.`);
            addNotification({
              title: "Multi-Volume Monograph Published",
              description: `Batch ingested ${successfulCount} files under "${newTitle}".`,
              type: "system",
              href: "/admin?tab=books",
            });
          }
        }
      }

      handleCloseNewBookModal();
    } catch {
      toast.error("Failed to publish book. Please check connection.");
    } finally {
      setUploadingFiles(false);
    }
  };


  // Add Category Handler
  const handleAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = newCategoryName.trim();
    if (!trimmedName) return;

    const slug = trimmedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    if (!slug) {
      toast.error("Please enter a valid category name with letters or numbers.");
      return;
    }

    if (
      categories.some(
        (c) =>
          c.slug.toLowerCase() === slug ||
          c.name.trim().toLowerCase() === trimmedName.toLowerCase()
      )
    ) {
      toast.error(`A category named "${trimmedName}" already exists.`);
      return;
    }

    const newCat = {
      name: trimmedName,
      slug,
      description: newCategoryDesc.trim() || null,
      icon: "BookOpen",
      display_order: categories.length + 1,
    };

    try {
      const { data, error } = await (supabase
        .from("categories") as any)
        .insert(newCat)
        .select()
        .single();

      if (error || !data) {
        toast.error(error?.message || "Could not create category in database.");
        return;
      }

      setCategories((prev) => [...prev, data as unknown as Category]);
      toast.success(`Category "${trimmedName}" created!`);
      setNewCategoryName("");
      setNewCategoryDesc("");
    } catch (err: any) {
      toast.error(err?.message || "Could not create category.");
    }
  };

  // Open Edit Category Dialog (Milestone 66)
  const handleOpenEditCategory = (c: Category) => {
    setEditingCategory(c);
    setEditCatName(c.name);
    setEditCatDesc(c.description || "");
    setEditCategoryOpen(true);
  };

  // Save Category Edits to Supabase (Milestone 66)
  const handleUpdateCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCategory) return;
    const updatedName = editCatName.trim();
    if (!updatedName) {
      toast.error("Category name is required.");
      return;
    }

    const updatedSlug = updatedName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "");

    if (!updatedSlug) {
      toast.error("Please enter a valid category name with letters or numbers.");
      return;
    }

    if (
      categories.some(
        (c) =>
          c.id !== editingCategory.id &&
          (c.slug.toLowerCase() === updatedSlug ||
            c.name.trim().toLowerCase() === updatedName.toLowerCase())
      )
    ) {
      toast.error(`Another category named "${updatedName}" already exists.`);
      return;
    }

    try {
      const { error } = await (supabase
        .from("categories") as any)
        .update({
          name: updatedName,
          slug: updatedSlug,
          description: editCatDesc.trim() || null,
        })
        .eq("id", editingCategory.id);

      if (error) {
        toast.error(error.message || "Could not update category in database.");
        return;
      }

      setCategories((prev) =>
        prev.map((c) =>
          c.id === editingCategory.id
            ? { ...c, name: updatedName, slug: updatedSlug, description: editCatDesc.trim() || null }
            : c
        )
      );
      setBooks((prev) =>
        prev.map((b) =>
          b.category_id === editingCategory.id && b.categories
            ? { ...b, categories: { ...b.categories, name: updatedName, slug: updatedSlug } }
            : b
        )
      );
      toast.success("Category updated successfully.");
      setEditCategoryOpen(false);
      setEditingCategory(null);
    } catch (err: any) {
      toast.error(err?.message || "Could not update category in database.");
    }
  };

  // Toggle user role between 'user' and 'admin' (Milestone 66)
  const toggleUserRole = async (userId: string, currentRole: AppRole) => {
    if (user && userId === user.id) {
      toast.error("You cannot modify your own administrative role.");
      return;
    }
    const nextRole: AppRole = currentRole === "admin" ? "user" : "admin";
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role: nextRole } : u))
    );

    try {
      // Prefer atomic admin_set_user_role RPC (replaces user_roles cleanly so demotion actually revokes admin)
      const { error: rpcErr } = await (supabase as any).rpc("admin_set_user_role", {
        p_target_user_id: userId,
        p_role: nextRole,
      });

      if (rpcErr) {
        // Fallback when migration hasn't been applied yet
        const { error: err1 } = await (supabase
          .from("profiles") as any)
          .update({ role: nextRole })
          .eq("id", userId);
        if (err1) throw err1;

        await (supabase.from("user_roles") as any)
          .delete()
          .eq("user_id", userId);

        await (supabase
          .from("user_roles") as any)
          .upsert({ user_id: userId, role: nextRole });
      }

      toast.success(`User role updated to ${nextRole.toUpperCase()}`);

      addNotification({
        title: "Scholar Role Updated",
        description: `Updated account role to ${nextRole.toUpperCase()}.`,
        type: "system",
        href: "/admin?tab=users",
      });
    } catch (err: any) {
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, role: currentRole } : u))
      );
      toast.error(`Failed to update user role: ${err?.message || "Database error"}`);
    }
  };

  // Toggle user suspension
  const toggleUserSuspension = async (userId: string, currentSuspended: boolean) => {
    if (user && userId === user.id) {
      toast.error("You cannot suspend your own administrative account.");
      return;
    }
    const nextSuspended = !currentSuspended;
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, is_suspended: nextSuspended } : u))
    );

    try {
      const { error } = await (supabase
        .from("profiles") as any)
        .update({ is_suspended: nextSuspended })
        .eq("id", userId);
      if (error) throw error;
      toast.info(nextSuspended ? "User account suspended." : "User account reactivated.");
    } catch (err: any) {
      setUsers((prev) =>
        prev.map((u) => (u.id === userId ? { ...u, is_suspended: currentSuspended } : u))
      );
      toast.error(`Failed to update user status: ${err?.message || "Database error"}`);
    }
  };

  // Filtered books for Books tab
  const filteredBooks = books.filter((b) => {
    const query = bookSearch.toLowerCase().trim();
    const matchesSearch =
      !query ||
      b.title.toLowerCase().includes(query) ||
      b.author.toLowerCase().includes(query);

    const matchesCategory =
      bookCategoryFilter === "all" ||
      b.category_id === bookCategoryFilter ||
      b.categories?.slug === bookCategoryFilter;

    return matchesSearch && matchesCategory;
  });

  // Calculate stats
  const totalDownloads = books.reduce((acc, curr) => acc + (curr.download_count || 0), 0);

  const handleExportIndex = () => {
    const dataStr = "data:text/json;charset=utf-8," + encodeURIComponent(JSON.stringify(books, null, 2));
    const dl = document.createElement("a");
    dl.setAttribute("href", dataStr);
    dl.setAttribute("download", `libracore_catalog_index_${Date.now()}.json`);
    dl.click();
    toast.success("Repository index exported successfully!");

    addNotification({
      title: "Repository Index Exported",
      description: `Exported ${books.length} catalog monographs as JSON file.`,
      type: "system",
      href: "/admin?tab=books",
    });
  };

  return (
    <RoleLayout allow="admin">
      <div className="space-y-6">
        {/* Header matching Image 4 */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-border/60">
          <div>
            <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-foreground/95">
              {t("admin.title")}
            </h1>
            <p className="text-xs sm:text-sm text-muted-foreground mt-1">
              {t("admin.subtitle")}
            </p>
          </div>

          <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              className="gap-2 text-xs font-semibold shadow-2xs"
              onClick={handleExportIndex}
            >
              <Download className="h-3.5 w-3.5 text-muted-foreground" /> {t("admin.exportIndex")}
            </Button>
            <Button
              size="sm"
              className="gap-2 text-xs font-semibold bg-primary text-primary-foreground shadow-xs"
              onClick={() => setNewBookOpen(true)}
            >
              <Plus className="h-4 w-4" /> {t("admin.uploadBook")}
            </Button>
          </div>
        </div>

        {/* Admin KPI Summary Cards matching Image 4 */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
          {/* Card 1: Users */}
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs hover:border-primary/30 transition-colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider leading-tight min-w-0">
                {t("admin.totalUsers")}
              </span>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Users className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground/95 tabular-nums">
                {n(users.length)}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("admin.activeAccounts")}
              </p>
            </div>
          </div>

          {/* Card 2: Books */}
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs hover:border-primary/30 transition-colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider leading-tight min-w-0">
                {t("admin.totalBooks")}
              </span>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400">
                <BookOpen className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground/95 tabular-nums">
                {n(books.length)}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("admin.booksIndexed")}
              </p>
            </div>
          </div>

          {/* Card 3: Downloads */}
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs hover:border-primary/30 transition-colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider leading-tight min-w-0">
                {t("admin.totalDownloads")}
              </span>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400">
                <Download className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground/95 tabular-nums">
                {n(totalDownloads)}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("admin.allTimeDownloads")}
              </p>
            </div>
          </div>

          {/* Card 4: Categories */}
          <div className="rounded-2xl border border-border/80 bg-card p-5 shadow-2xs hover:border-primary/30 transition-colors">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider leading-tight min-w-0">
                {t("admin.totalCategories")}
              </span>
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <FolderTree className="h-5 w-5" />
              </div>
            </div>
            <div className="mt-3">
              <h3 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground/95 tabular-nums">
                {n(categories.length)}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">
                {t("admin.activeDomains")}
              </p>
            </div>
          </div>
        </div>

        {/* Administration Views: Controlled via persistent Admin Sidebar */}
        <Tabs
          value={activeTab}
          onValueChange={(val) => {
            setActiveTab(val);
            router.push(val === "overview" ? "/admin" : `/admin?tab=${val}`, { scroll: false });
          }}
          className="space-y-6"
        >
          {/* TAB 0: DASHBOARD OVERVIEW */}
          <TabsContent value="overview" className="space-y-6">
            <AdminOverviewView
              books={books}
              categories={categories}
              users={users}
              onNavigateTab={(targetTab) => {
                setActiveTab(targetTab);
                router.push(targetTab === "overview" ? "/admin" : `/admin?tab=${targetTab}`, { scroll: false });
              }}
            />
          </TabsContent>

          {/* TAB 1: MANAGE BOOKS */}
          <TabsContent value="books" className="space-y-4">
            {/* Filter Bar */}
            <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
              <div className="relative w-full sm:w-80">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground" />
                <Input
                  placeholder={t("admin.searchBooks")}
                  value={bookSearch}
                  onChange={(e) => setBookSearch(e.target.value)}
                  className="pl-9 h-9 text-xs"
                />
              </div>

              <div className="flex items-center gap-2 w-full sm:w-auto">
                <Select value={bookCategoryFilter} onValueChange={setBookCategoryFilter}>
                  <SelectTrigger className="h-9 text-xs flex-1 sm:w-[180px]">
                    <SelectValue placeholder={t("catalog.allCategories")} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">{t("admin.allDisciplines")}</SelectItem>
                    {categories.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {/* Books Data Table matching Image 4 */}
            <div className="rounded-2xl border border-border/80 bg-card overflow-hidden shadow-2xs">
              <Table className="min-w-[750px]">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="w-16 text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{t("admin.colCover")}</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{t("admin.colTitle")}</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{t("admin.colAuthor")}</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{t("admin.colCategory")}</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{t("admin.colFormat")}</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">{t("admin.colDownloads")}</TableHead>
                    <TableHead className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground text-right">{t("circ.colActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {filteredBooks.map((b) => (
                    <TableRow key={b.id} className="hover:bg-muted/30">
                      <TableCell className="py-3">
                        <div className="relative h-12 w-8 aspect-[2/3] rounded-md overflow-hidden bg-muted border border-border/80 shadow-2xs">
                          <NextImage
                            src={getCoverUrl(b.cover_url)}
                            alt={b.title}
                            fill
                            className="object-cover"
                            sizes="32px"
                          />
                        </div>
                      </TableCell>
                      <TableCell className="max-w-xs font-semibold text-xs text-foreground">
                        <Link
                          href={`/books/${b.id}`}
                          className="hover:text-primary transition-colors line-clamp-1"
                        >
                          {b.title}
                        </Link>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground font-medium">
                        {b.author}
                      </TableCell>
                      <TableCell>
                        <span className="inline-flex items-center whitespace-nowrap rounded-full bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-2.5 py-0.5 text-[10px] font-semibold border border-indigo-500/20">
                          {b.categories?.name || "General"}
                        </span>
                      </TableCell>
                      <TableCell>
                        <span className="rounded-md border border-border bg-muted/60 px-2 py-0.5 text-[10px] font-mono font-semibold text-foreground inline-flex items-center gap-1">
                          {b.file_type}
                          {b.file_type?.toUpperCase() === "AUDIO" && (
                            <span className="text-muted-foreground font-normal">
                              • {formatDuration(b.duration_seconds)}
                            </span>
                          )}
                        </span>
                      </TableCell>
                      <TableCell className="text-xs font-mono font-semibold text-foreground">
                        {n(b.download_count ?? 0)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-1.5">
                          <Button
                            size="icon"
                            variant="outline"
                            className="h-9 w-9 rounded-lg border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted"
                            onClick={() => {
                              setSelectedBook(b as any);
                              setEditTitle(b.title);
                              setEditAuthor(b.author);
                              setEditDescription(b.description || "");
                              setEditCategory(b.category_id || "");
                              setEditIsbn(b.isbn || "");
                              setEditPublisher(b.publisher || "");
                              setEditPublishedYear(b.published_year ? String(b.published_year) : "");
                              setEditPageCount(b.page_count ? String(b.page_count) : "");
                              setEditTotalCopies(String((b as any).total_copies ?? 3));
                              setEditIsFeatured(Boolean(b.is_featured));
                              setEditDuration(b.duration_seconds || null);
                              const rawImages = getAllCoverImages(b.cover_url);
                              setEditBookImages(
                                rawImages.map((url, i) => ({
                                  id: `existing-${i}-${Math.random().toString(36).slice(2, 6)}`,
                                  url,
                                  isPrimary: i === 0,
                                  name: i === 0 ? "Primary Cover" : `Preview Slide ${i + 1}`,
                                }))
                              );
                              setEditCoverMode("upload");
                              setEditCoverUrl("");
                              setEditModalOpen(true);
                            }}
                            title="Edit monograph metadata"
                          >
                            <Edit className="h-3.5 w-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="icon"
                            className="h-9 w-9 rounded-lg border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                            onClick={() => {
                              setDeleteTarget({ id: b.id, type: "book" });
                              setDeleteModalOpen(true);
                            }}
                            title="Delete monograph"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* TAB 2: MANAGE CATEGORIES */}
          <TabsContent value="categories" className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
              {/* Category Creation Form */}
              <div className="md:col-span-5 rounded-2xl border border-border bg-card p-5 shadow-2xs space-y-4">
                <div>
                  <h3 className="font-bold text-foreground text-sm">{t("admin.addNewCategory")}</h3>
                  <p className="text-xs text-muted-foreground">
                    {t("admin.addNewCategorySub")}
                  </p>
                </div>

                <form onSubmit={handleAddCategory} className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="catName" className="text-xs">{t("admin.categoryName")}</Label>
                    <Input
                      id="catName"
                      placeholder="e.g. Distributed Systems"
                      value={newCategoryName}
                      onChange={(e) => setNewCategoryName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="catDesc" className="text-xs">{t("collections.descOptional")}</Label>
                    <Input
                      id="catDesc"
                      placeholder="e.g. Distributed systems & protocols"
                      value={newCategoryDesc}
                      onChange={(e) => setNewCategoryDesc(e.target.value)}
                    />
                  </div>
                  <Button type="submit" size="sm" className="w-full bg-primary text-primary-foreground font-semibold">
                    <Plus className="h-3.5 w-3.5 mr-1" /> {t("admin.createCategory")}
                  </Button>
                </form>
              </div>

              {/* Categories Table */}
              <div className="md:col-span-7 rounded-2xl border border-border bg-card overflow-hidden shadow-2xs">
                <Table className="min-w-[420px]">
                  <TableHeader>
                    <TableRow>
                      <TableHead>{t("admin.colCategory")}</TableHead>
                      <TableHead>{t("admin.colSlug")}</TableHead>
                      <TableHead>{t("admin.colBookCount")}</TableHead>
                      <TableHead className="text-right">{t("admin.action")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {categories.map((c) => {
                      const count = books.filter((b) => b.category_id === c.id).length;
                      return (
                        <TableRow key={c.id}>
                          <TableCell>
                            <div className="font-semibold text-foreground text-xs">{c.name}</div>
                            {c.description && (
                              <div className="text-[11px] text-muted-foreground line-clamp-1">{c.description}</div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs font-mono text-muted-foreground">
                            {c.slug}
                          </TableCell>
                          <TableCell className="text-xs">
                            <Badge variant="secondary" className="text-[11px] tabular-nums whitespace-nowrap">
                              {n(count)} {count === 1 ? t("collections.bookSingular") : t("collections.bookPlural")}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="flex items-center justify-end gap-1.5">
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-9 w-9 rounded-lg border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted"
                                onClick={() => handleOpenEditCategory(c)}
                                title="Edit category"
                              >
                                <Edit className="h-3.5 w-3.5" />
                              </Button>
                              <Button
                                variant="outline"
                                size="icon"
                                className="h-9 w-9 rounded-lg border-destructive/35 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                                onClick={() => {
                                  setDeleteTarget({ id: c.id, type: "category" });
                                  setDeleteModalOpen(true);
                                }}
                                title="Delete category"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>

          {/* TAB 3: MANAGE USERS */}
          <TabsContent value="users">
            <div className="rounded-2xl border border-border bg-card overflow-hidden shadow-2xs">
              <Table className="min-w-[480px]">
                <TableHeader>
                  <TableRow>
                    <TableHead>{t("admin.userCol")}</TableHead>
                    <TableHead>{t("admin.roleCol")}</TableHead>
                    <TableHead>{t("admin.statusCol")}</TableHead>
                    <TableHead className="text-right">{t("admin.actionCol")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map((u) => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="flex flex-wrap sm:flex-nowrap items-center gap-2.5">
                          <UserAvatar
                            name={u.full_name || u.name}
                            path={u.avatar_url}
                            className="h-8 w-8"
                          />
                          <div>
                            <div className="font-semibold text-foreground text-xs">{u.full_name || u.name}</div>
                            <div className="text-[11px] text-muted-foreground">{u.email}</div>
                          </div>
                        </div>
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={u.role || "user"} />
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={u.is_suspended ? "suspended" : "active"} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex items-center justify-end gap-2">
                          {user && u.id !== user.id && (
                            <Button
                              size="sm"
                              variant="outline"
                              className={cn(
                                "h-9 px-3 rounded-lg text-xs font-medium gap-1.5 transition-colors whitespace-nowrap",
                                u.role === "admin"
                                  ? "border-amber-500/40 bg-amber-500/10 text-amber-700 dark:text-amber-400 hover:bg-amber-500/20"
                                  : "border-primary/35 bg-primary/5 text-primary hover:bg-primary/15"
                              )}
                              onClick={() => toggleUserRole(u.id, u.role || "user")}
                              title={u.role === "admin" ? "Demote to Member" : "Promote to Admin"}
                            >
                              <ShieldCheck className="h-3.5 w-3.5 shrink-0" />
                              <span>{u.role === "admin" ? t("admin.demote") : t("admin.makeAdmin")}</span>
                            </Button>
                          )}
                          {u.role !== "admin" && (
                            <Button
                              size="sm"
                              variant="outline"
                              className={cn(
                                "h-9 px-3 rounded-lg text-xs font-medium transition-colors whitespace-nowrap",
                                u.is_suspended
                                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20"
                                  : "border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                              )}
                              onClick={() => toggleUserSuspension(u.id, !!u.is_suspended)}
                            >
                              {u.is_suspended ? t("admin.reactivate") : t("admin.suspend")}
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </TabsContent>

          {/* TAB: CIRCULATION, FINES & BOOK REQUESTS */}
          <TabsContent value="loans" className="space-y-6">
            <AdminCirculationView />
          </TabsContent>

          {/* TAB 4: REPOSITORY SETTINGS */}
          <TabsContent value="settings" className="space-y-6">
            <AdminSettingsView />
          </TabsContent>
        </Tabs>

        {/* Delete Confirmation Modal */}
        <ConfirmModal
          open={deleteModalOpen}
          onOpenChange={setDeleteModalOpen}
          title={deleteTarget?.type === "book" ? t("admin.deleteResource") : t("admin.deleteResource")}
          description={t("admin.deleteConfirmDesc")}
          confirmLabel={t("admin.deleteResource")}
          destructive
          onConfirm={handleConfirmDelete}
        />

        {/* Add New Resource Modal with AI Description Generator and Storage Upload */}
        <Dialog open={newBookOpen} onOpenChange={(open) => { if (!open) handleCloseNewBookModal(); else setNewBookOpen(true); }}>
          <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle>{t("admin.uploadModalTitle")}</DialogTitle>
              <DialogDescription>
                {t("admin.uploadModalDesc")}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleSaveBook} className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <Label htmlFor="title" className="text-xs font-semibold">{t("admin.bookTitleLabel")}</Label>
                <Input
                  id="title"
                  placeholder="e.g. Distributed Systems: Principles and Paradigms"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="author" className="text-xs font-semibold">{t("admin.authorCreator")}</Label>
                  <Input
                    id="author"
                    placeholder="e.g. Andrew S. Tanenbaum"
                    value={newAuthor}
                    onChange={(e) => setNewAuthor(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">{t("admin.formatType")}</Label>
                  <Select value={newFormat} onValueChange={(val) => setNewFormat(val as FileType)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="PDF">{t("admin.pdfDocument")}</SelectItem>
                      <SelectItem value="EPUB">{t("admin.epubEbook")}</SelectItem>
                      <SelectItem value="AUDIO">{t("admin.audiobook")}</SelectItem>
                      <SelectItem value="DOC">{t("admin.notesDoc")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">{t("admin.academicCategory")}</Label>
                <Select value={newCategoryId} onValueChange={setNewCategoryId}>
                  <SelectTrigger>
                    <SelectValue placeholder={t("admin.selectDiscipline")} />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id}>
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Extended Book Metadata: ISBN, Publisher, Year, Pages, Total Copies, Featured */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="new-isbn" className="text-xs font-semibold">{t("admin.isbnOptional")}</Label>
                  <Input
                    id="new-isbn"
                    value={newIsbn}
                    onChange={(e) => setNewIsbn(e.target.value)}
                    placeholder="e.g. 978-0132126953"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-publisher" className="text-xs font-semibold">{t("admin.publisher")}</Label>
                  <Input
                    id="new-publisher"
                    value={newPublisher}
                    onChange={(e) => setNewPublisher(e.target.value)}
                    placeholder="e.g. MIT Press / O'Reilly"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="new-year" className="text-xs font-semibold">{t("admin.publishedYear")}</Label>
                  <Input
                    id="new-year"
                    type="number"
                    min={1800}
                    max={2100}
                    value={newPublishedYear}
                    onChange={(e) => setNewPublishedYear(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-pages" className="text-xs font-semibold">{t("admin.pageCount")}</Label>
                  <Input
                    id="new-pages"
                    type="number"
                    min={1}
                    value={newPageCount}
                    onChange={(e) => setNewPageCount(e.target.value)}
                    placeholder="e.g. 240"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="new-copies" className="text-xs font-semibold">{t("admin.totalCopies")}</Label>
                  <Input
                    id="new-copies"
                    type="number"
                    min={1}
                    max={999}
                    value={newTotalCopies}
                    onChange={(e) => setNewTotalCopies(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-muted/30 px-3 py-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={newIsFeatured}
                  onCheckedChange={(checked) => setNewIsFeatured(checked)}
                />
                <span className="text-xs font-medium text-foreground">
                  {t("admin.markFeatured")}
                </span>
              </label>

              {/* Primary Resource File Upload (.pdf, .epub, .mp3, .doc) or Direct URL */}
              <div className="space-y-2 p-3 rounded-xl border border-dashed border-border/80 bg-muted/30">
                <div className="flex items-center justify-between">
                  <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <UploadCloud className="h-4 w-4 text-primary" /> {t("admin.docSource")}
                  </Label>
                  <div className="flex items-center bg-secondary rounded-lg p-0.5 border border-border/60 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setResourceFileMode("upload")}
                      className={cn(
                        "px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer",
                        resourceFileMode === "upload"
                          ? "bg-card text-foreground shadow-2xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Upload File
                    </button>
                    <button
                      type="button"
                      onClick={() => setResourceFileMode("url")}
                      className={cn(
                        "px-2 py-0.5 rounded-md font-medium transition-colors cursor-pointer",
                        resourceFileMode === "url"
                          ? "bg-card text-foreground shadow-2xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      Document URL
                    </button>
                  </div>
                </div>

                {resourceFileMode === "upload" ? (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Input
                        type="file"
                        multiple
                        accept=".pdf,.epub,.mp3,.wav,.doc,.docx"
                        className="text-xs h-9 cursor-pointer bg-background flex-1"
                        onChange={(e) => {
                          const incomingFiles = Array.from(e.target.files || []);
                          if (incomingFiles.length === 0) return;

                          setResourceFiles((prev) => {
                            const combined = [...prev, ...incomingFiles];
                            if (!resourceFile && combined.length > 0) {
                              setResourceFile(combined[0]);
                            }
                            return combined;
                          });

                          const primary = resourceFile || incomingFiles[0] || null;
                          if (!resourceFile) {
                            setResourceFile(primary);
                          }

                          if (primary) {
                            const ext = primary.name.split(".").pop()?.toUpperCase();
                            if (ext === "PDF") {
                              setNewFormat("PDF");
                              setDetectedDuration(null);
                            } else if (ext === "EPUB") {
                              setNewFormat("EPUB");
                              setDetectedDuration(null);
                            } else if (["MP3", "WAV", "OGG", "M4A"].includes(ext || "")) {
                              setNewFormat("AUDIO");
                              try {
                                const audioUrl = URL.createObjectURL(primary);
                                const audioObj = new Audio(audioUrl);
                                audioObj.onloadedmetadata = () => {
                                  if (audioObj.duration && !isNaN(audioObj.duration)) {
                                    setDetectedDuration(Math.round(audioObj.duration));
                                  }
                                  URL.revokeObjectURL(audioUrl);
                                };
                                audioObj.onerror = () => {
                                  URL.revokeObjectURL(audioUrl);
                                  toast.error("Could not decode audio file metadata. Please enter duration manually.");
                                };
                              } catch {
                                // fallback
                              }
                            }
                          } else {
                            setDetectedDuration(null);
                          }

                          e.target.value = "";
                        }}
                      />
                      {resourceFiles.length > 1 && (
                        <Badge variant="outline" className="text-[10px] font-mono bg-primary/10 text-primary border-primary/20 shrink-0">
                          {resourceFiles.length} files staged ({formatBytes(resourceFiles.reduce((acc, f) => acc + f.size, 0))})
                        </Badge>
                      )}
                      {resourceFiles.length <= 1 && resourceFile && (
                        <Badge variant="outline" className="text-[10px] font-mono bg-primary/10 text-primary border-primary/20 shrink-0">
                          {formatBytes(resourceFile.size)}
                        </Badge>
                      )}
                      {detectedDuration && (
                        <Badge variant="outline" className="text-[10px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20 shrink-0">
                          {formatDuration(detectedDuration)}
                        </Badge>
                      )}
                    </div>

                    {/* Multi-File Staging Queue List */}
                    {resourceFiles.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex items-center justify-between text-[11px] font-semibold text-foreground">
                          <span>Staged Manuscript Queue ({resourceFiles.length})</span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            Total: {formatBytes(resourceFiles.reduce((acc, f) => acc + f.size, 0))}
                          </span>
                        </div>
                        <div className="max-h-28 overflow-y-auto space-y-1 p-1.5 rounded-lg border border-border/60 bg-background/50">
                          {resourceFiles.map((file, idx) => (
                            <div
                              key={`${file.name}-${idx}`}
                              className="flex items-center justify-between text-xs px-2 py-1 rounded bg-muted/40 border border-border/40 font-mono"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <Badge variant="outline" className="text-[9px] font-mono uppercase px-1.5 py-0 bg-primary/10 text-primary border-primary/20 shrink-0">
                                  {file.name.split(".").pop() || "FILE"}
                                </Badge>
                                <span className="truncate max-w-[180px] text-[11px] text-foreground">{file.name}</span>
                              </div>
                              <div className="flex items-center gap-2 shrink-0">
                                <span className="text-[10px] text-muted-foreground">{formatBytes(file.size)}</span>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setResourceFiles((prev) => {
                                      const updated = prev.filter((_, i) => i !== idx);
                                      setResourceFile(updated[0] || null);
                                      return updated;
                                    });
                                  }}
                                  className="text-muted-foreground hover:text-destructive p-0.5 rounded cursor-pointer transition-colors"
                                  title="Remove staged file"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                    {newFormat === "AUDIO" && (
                      <div className="flex items-center gap-2 pt-1">
                        <Label className="text-[11px] text-muted-foreground whitespace-nowrap">
                          Duration (seconds):
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          placeholder="e.g. 3600 (1 hour)"
                          value={detectedDuration ?? ""}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            setDetectedDuration(isNaN(val) ? null : Math.max(0, val));
                          }}
                          className="h-7 text-xs w-32 bg-background font-mono"
                        />
                        {detectedDuration !== null && (
                          <Badge variant="outline" className="text-[10px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                            {formatDuration(detectedDuration)}
                          </Badge>
                        )}
                      </div>
                    )}
                    {uploadingFiles && uploadProgress && (
                      <div className="space-y-1.5 p-2 rounded-lg bg-primary/5 border border-primary/20 text-xs">
                        <div className="flex items-center justify-between text-[11px] font-mono text-primary">
                          <span className="flex items-center gap-1.5 font-medium">
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            Uploading file {uploadProgress.current} of {uploadProgress.total} ({uploadProgress.percent}%)
                          </span>
                          {uploadProgress.currentFileName && (
                            <span className="truncate max-w-[150px] text-muted-foreground text-[10px]">
                              {uploadProgress.currentFileName}
                            </span>
                          )}
                        </div>
                        <Progress value={uploadProgress.percent} />
                      </div>
                    )}
                    <p className="text-[10px] text-muted-foreground">
                      Uploads to &apos;library-files&apos; bucket. PDF documents automatically stream via continuous high-DPI canvas.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-1.5">
                    <Input
                      type="url"
                      placeholder="https://arxiv.org/pdf/... or public manuscript link"
                      value={customFileUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setCustomFileUrl(val);
                        const ext = val.split(".").pop()?.split("?")[0]?.toUpperCase();
                        if (["MP3", "WAV", "OGG", "M4A"].includes(ext || "")) {
                          setNewFormat("AUDIO");
                          probeAudioUrlDuration(val);
                        }
                      }}
                      className="text-xs h-9 bg-background"
                    />
                    {newFormat === "AUDIO" && (
                      <div className="flex items-center gap-2 pt-1">
                        <Label className="text-[11px] text-muted-foreground whitespace-nowrap">
                          Duration (seconds):
                        </Label>
                        <Input
                          type="number"
                          min="0"
                          placeholder="e.g. 3600 (1 hour)"
                          value={detectedDuration ?? ""}
                          onChange={(e) => {
                            const val = parseInt(e.target.value, 10);
                            setDetectedDuration(isNaN(val) ? null : Math.max(0, val));
                          }}
                          className="h-7 text-xs w-32 bg-background font-mono"
                        />
                        {detectedDuration !== null && (
                          <Badge variant="outline" className="text-[10px] font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                            {formatDuration(detectedDuration)}
                          </Badge>
                        )}
                      </div>
                    )}
                    <p className="text-[10px] text-muted-foreground">
                      Paste a direct HTTPS URL to an academic PDF, preprint, or hosted monograph asset.
                    </p>
                  </div>
                )}
              </div>

              {/* Book Cover & Preview Assets Multi-Image Selector (Upload Files / Image URL) */}
              <div className="space-y-2.5 p-3 rounded-xl border border-border/80 bg-secondary/30">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                      <ImageIcon className="h-4 w-4 text-primary" /> Book Cover &amp; Preview Slides
                    </Label>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Upload or link multiple images (Cover art, table of contents, diagrams)
                    </p>
                  </div>
                  <div className="flex items-center bg-secondary rounded-lg p-0.5 border border-border/60 text-[11px] self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setCoverMode("upload")}
                      className={cn(
                        "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer flex items-center gap-1.5",
                        coverMode === "upload"
                          ? "bg-primary text-primary-foreground shadow-2xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Upload className="h-3 w-3" /> Upload File
                    </button>
                    <button
                      type="button"
                      onClick={() => setCoverMode("url")}
                      className={cn(
                        "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer flex items-center gap-1.5",
                        coverMode === "url"
                          ? "bg-primary text-primary-foreground shadow-2xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Link2 className="h-3 w-3" /> Image URL
                    </button>
                  </div>
                </div>

                {/* 1. Upload Custom Image Files (Multi-file enabled) */}
                {coverMode === "upload" && (
                  <div className="space-y-1.5">
                    <Input
                      type="file"
                      multiple
                      accept="image/*"
                      className="text-xs h-9 cursor-pointer bg-background"
                      onChange={(e) => {
                        handleAddImageFiles(e.target.files, false);
                        e.target.value = "";
                      }}
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Select one or multiple files. Stored securely in Supabase Storage (<span className="font-mono text-primary">book-covers</span> bucket).
                    </p>
                  </div>
                )}

                {/* 2. Direct Image URL Linker */}
                {coverMode === "url" && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="https://... (direct cover image link)"
                        value={customCoverUrl}
                        onChange={(e) => setCustomCoverUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddImageUrl(customCoverUrl, false);
                          }
                        }}
                        className="text-xs h-9 bg-background font-mono flex-1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleAddImageUrl(customCoverUrl, false)}
                        className="h-9 text-xs px-3 font-semibold shrink-0 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" /> Add Image
                      </Button>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Paste any public image link (publisher CDN or hosted cover URL).
                    </p>
                  </div>
                )}

                {/* Gallery of Added Images */}
                {bookImages.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-foreground">
                      <span className="flex items-center gap-1.5">
                        <ImageIcon className="h-3.5 w-3.5 text-primary" />
                        Configured Assets ({bookImages.length})
                      </span>
                      <span className="text-[10px] text-muted-foreground font-normal">
                        Click &quot;Set Cover&quot; to choose the main catalog cover
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-48 overflow-y-auto p-1.5 rounded-lg border border-border/60 bg-background/50">
                      {bookImages.map((img, idx) => (
                        <div
                          key={img.id}
                          className={cn(
                            "group relative aspect-[2/3] rounded-lg overflow-hidden border-2 transition-all bg-muted/40",
                            img.isPrimary
                              ? "border-primary ring-2 ring-primary/30"
                              : "border-border/70 hover:border-primary/50"
                          )}
                        >
                          <NextImage
                            src={img.url}
                            alt="Book Asset"
                            fill
                            unoptimized
                            className="object-cover"
                          />
                          <div className="absolute top-1 left-1 pointer-events-none">
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[8px] font-bold uppercase",
                                img.isPrimary
                                  ? "bg-primary text-primary-foreground shadow-xs"
                                  : "bg-black/75 text-white backdrop-blur-xs"
                              )}
                            >
                              {img.isPrimary ? "Cover" : `Slide ${idx + 1}`}
                            </span>
                          </div>
                          <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 p-1">
                            {!img.isPrimary && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => handleSetPrimaryImage(img.id, false)}
                                className="h-6 px-1.5 text-[9px] font-semibold rounded bg-white text-black hover:bg-white/90 cursor-pointer"
                              >
                                {t("admin.setCover")}
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              onClick={() => handleRemoveImageEntry(img.id, false)}
                              className="h-6 w-6 p-0 rounded cursor-pointer"
                              title="Remove image"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Active Cover Summary Banner */}
                <div className="flex items-center gap-3 p-2 rounded-lg bg-background/80 border border-border/70">
                  <div className="relative h-12 w-8 aspect-[2/3] rounded-md overflow-hidden bg-muted border border-border/80 shrink-0">
                    <NextImage
                      src={
                        bookImages.find((img) => img.isPrimary)?.url ||
                        bookImages[0]?.url ||
                        DEFAULT_BOOK_COVER
                      }
                      alt="Cover Preview"
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="text-[11px] font-semibold text-foreground truncate">
                      {newTitle.trim() || "Untitled Monograph Preview"}
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {bookImages.length > 0
                        ? `${bookImages.length} image${bookImages.length > 1 ? "s" : ""} selected (${bookImages.filter((img) => img.isPrimary).length} Primary Cover • ${bookImages.filter((img) => !img.isPrimary).length} Previews)`
                        : "Default academic cover will be assigned upon publication"}
                    </div>
                  </div>
                </div>
              </div>


              {/* LibraCore AI Document Intelligence & Token Optimizer */}
              <div className="p-3.5 rounded-xl border border-primary/20 bg-primary/5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-primary/15 text-primary text-xs font-bold">
                      ⚡
                    </span>
                    <div>
                      <h4 className="text-xs font-semibold text-foreground">{t("admin.aiDocIntel")}</h4>
                      <p className="text-[10px] text-muted-foreground">{t("admin.aiDocIntelSub")}</p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 text-xs font-medium gap-1 text-primary border-primary/30 hover:bg-primary/10"
                    onClick={handleProcessWithMarkitdown}
                    disabled={markitdownProcessing || !newTitle.trim()}
                  >
                    {markitdownProcessing ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" /> {t("admin.processing")}
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" /> {t("admin.autoProcessAi")}
                      </>
                    )}
                  </Button>
                </div>

                {markitdownMetrics && (
                  <div className="flex items-center justify-between flex-wrap gap-1 text-[11px] font-mono bg-background/80 border border-primary/20 rounded-lg p-2 text-foreground">
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-primary">✓ Indexed:</span>
                      <span>{n(markitdownMetrics.sectionsCount)} Sections Extracted</span>
                    </div>
                    <div className="font-semibold text-primary">
                      Saved {n(markitdownMetrics.percentSaved)}% Tokens ({n(markitdownMetrics.tokensUsed)} vs ~{n(markitdownMetrics.estimatedOriginalTokens)})
                    </div>
                  </div>
                )}
              </div>

              {/* LibraCore AI Description Generator */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <Label htmlFor="desc" className="text-xs font-semibold">{t("admin.catalogDesc")}</Label>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    className="h-6 text-[11px] gap-1 text-primary hover:bg-primary/10 font-medium"
                    onClick={handleGenerateAiSummary}
                    disabled={aiGenerating}
                  >
                    <Sparkles className="h-3 w-3" />
                    {aiGenerating ? t("admin.synthesizingAi") : t("admin.autoGenAi")}
                  </Button>
                </div>
                <Textarea
                  id="desc"
                  rows={3}
                  placeholder={t("admin.descPlaceholder")}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                />
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" onClick={handleCloseNewBookModal}>
                  {t("common.cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={uploadingFiles}
                  className="bg-primary text-primary-foreground font-semibold gap-1.5"
                >
                  {uploadingFiles ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" /> {t("admin.uploadingToSupabase")}
                    </>
                  ) : (
                    t("admin.publishResource")
                  )}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Edit Monograph Dialog */}
        <Dialog open={editModalOpen} onOpenChange={(open) => { if (!open) handleCloseEditBookModal(); else setEditModalOpen(true); }}>
          <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
            <DialogHeader>
              <DialogTitle className="text-lg font-bold">{t("admin.editModalTitle")}</DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {t("admin.editModalDesc")}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleUpdateBook} className="space-y-4 py-2">
              <div className="space-y-1.5">
                <Label htmlFor="edit-title" className="text-xs font-semibold">{t("admin.colTitle")}</Label>
                <Input
                  id="edit-title"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="edit-author" className="text-xs font-semibold">{t("admin.colAuthor")}</Label>
                <Input
                  id="edit-author"
                  value={editAuthor}
                  onChange={(e) => setEditAuthor(e.target.value)}
                  className="h-9 text-xs"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">{t("admin.academicCategory")}</Label>
                <Select value={editCategoryId} onValueChange={setEditCategory}>
                  <SelectTrigger className="h-9 text-xs">
                    <SelectValue placeholder={t("admin.selectDiscipline")} />
                  </SelectTrigger>
                  <SelectContent>
                    {categories.map((cat) => (
                      <SelectItem key={cat.id} value={cat.id} className="text-xs">
                        {cat.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              {/* Extended Book Metadata in Edit Modal */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-isbn" className="text-xs font-semibold">ISBN</Label>
                  <Input
                    id="edit-isbn"
                    value={editIsbn}
                    onChange={(e) => setEditIsbn(e.target.value)}
                    placeholder="e.g. 978-0132126953"
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-publisher" className="text-xs font-semibold">{t("admin.publisher")}</Label>
                  <Input
                    id="edit-publisher"
                    value={editPublisher}
                    onChange={(e) => setEditPublisher(e.target.value)}
                    placeholder="e.g. MIT Press"
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="edit-year" className="text-xs font-semibold">{t("admin.publishedYear")}</Label>
                  <Input
                    id="edit-year"
                    type="number"
                    min={1800}
                    max={2100}
                    value={editPublishedYear}
                    onChange={(e) => setEditPublishedYear(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-pages" className="text-xs font-semibold">{t("admin.pageCount")}</Label>
                  <Input
                    id="edit-pages"
                    type="number"
                    min={1}
                    value={editPageCount}
                    onChange={(e) => setEditPageCount(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="edit-copies" className="text-xs font-semibold">{t("admin.totalCopies")}</Label>
                  <Input
                    id="edit-copies"
                    type="number"
                    min={1}
                    max={999}
                    value={editTotalCopies}
                    onChange={(e) => setEditTotalCopies(e.target.value)}
                    className="h-9 text-xs"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2.5 rounded-xl border border-border/70 bg-muted/30 px-3 py-2.5 cursor-pointer select-none">
                <Checkbox
                  checked={editIsFeatured}
                  onCheckedChange={(checked) => setEditIsFeatured(checked)}
                />
                <span className="text-xs font-medium text-foreground">
                  {t("admin.markFeatured")}
                </span>
              </label>

              {selectedBook?.file_type?.toUpperCase() === "AUDIO" && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                    <Headphones className="h-3.5 w-3.5 text-primary" /> Audio Duration (seconds)
                  </Label>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      min="0"
                      placeholder="e.g. 3600 (1 hour)"
                      value={editDuration ?? ""}
                      onChange={(e) => {
                        const val = parseInt(e.target.value, 10);
                        setEditDuration(isNaN(val) ? null : Math.max(0, val));
                      }}
                      className="h-9 text-xs w-36 bg-background font-mono"
                    />
                    {editDuration !== null && (
                      <Badge variant="outline" className="text-xs font-mono bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20">
                        {formatDuration(editDuration)}
                      </Badge>
                    )}
                  </div>
                </div>
              )}

              {/* Monograph Cover & Preview Assets Multi-Image Selector (Upload Files / Image URL) */}
              <div className="space-y-2.5 p-3 rounded-xl border border-border/80 bg-secondary/30">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div>
                    <Label className="text-xs font-semibold flex items-center gap-1.5 text-foreground">
                      <ImageIcon className="h-4 w-4 text-primary" /> Monograph Cover &amp; Preview Slides
                    </Label>
                    <p className="text-[10px] text-muted-foreground mt-0.5">
                      Upload or link multiple images (Cover art, table of contents, diagrams)
                    </p>
                  </div>
                  <div className="flex items-center bg-secondary rounded-lg p-0.5 border border-border/60 text-[11px] self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setEditCoverMode("upload")}
                      className={cn(
                        "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer flex items-center gap-1.5",
                        editCoverMode === "upload"
                          ? "bg-primary text-primary-foreground shadow-2xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Upload className="h-3 w-3" /> Upload File
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditCoverMode("url")}
                      className={cn(
                        "px-2.5 py-1 rounded-md font-medium transition-all cursor-pointer flex items-center gap-1.5",
                        editCoverMode === "url"
                          ? "bg-primary text-primary-foreground shadow-2xs font-semibold"
                          : "text-muted-foreground hover:text-foreground"
                      )}
                    >
                      <Link2 className="h-3 w-3" /> Image URL
                    </button>
                  </div>
                </div>

                {/* 1. Upload Custom Image Files (Multi-file enabled) */}
                {editCoverMode === "upload" && (
                  <div className="space-y-1.5">
                    <Input
                      type="file"
                      multiple
                      accept="image/*"
                      className="text-xs h-9 cursor-pointer bg-background"
                      onChange={(e) => {
                        handleAddImageFiles(e.target.files, true);
                        e.target.value = "";
                      }}
                    />
                    <p className="text-[10px] text-muted-foreground">
                      Select one or multiple files. Stored securely in Supabase Storage (<span className="font-mono text-primary">book-covers</span> bucket).
                    </p>
                  </div>
                )}

                {/* 2. Direct Image URL Linker */}
                {editCoverMode === "url" && (
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2">
                      <Input
                        placeholder="https://... (direct cover image link)"
                        value={editCoverUrl}
                        onChange={(e) => setEditCoverUrl(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddImageUrl(editCoverUrl, true);
                          }
                        }}
                        className="text-xs h-9 bg-background font-mono flex-1"
                      />
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => handleAddImageUrl(editCoverUrl, true)}
                        className="h-9 text-xs px-3 font-semibold shrink-0 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5 mr-1" /> Add Image
                      </Button>
                    </div>
                    <p className="text-[10px] text-muted-foreground">
                      Paste any public image link (publisher CDN or hosted cover URL).
                    </p>
                  </div>
                )}

                {/* Gallery of Added Images for Edit Monograph */}
                {editBookImages.length > 0 && (
                  <div className="space-y-1.5 pt-1">
                    <div className="flex items-center justify-between text-[11px] font-semibold text-foreground">
                      <span className="flex items-center gap-1.5">
                        <ImageIcon className="h-3.5 w-3.5 text-primary" />
                        Configured Assets ({editBookImages.length})
                      </span>
                      <span className="text-[10px] text-muted-foreground font-normal">
                        Click &quot;Set Cover&quot; to choose the main catalog cover
                      </span>
                    </div>

                    <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2 max-h-48 overflow-y-auto p-1.5 rounded-lg border border-border/60 bg-background/50">
                      {editBookImages.map((img, idx) => (
                        <div
                          key={img.id}
                          className={cn(
                            "group relative aspect-[2/3] rounded-lg overflow-hidden border-2 transition-all bg-muted/40",
                            img.isPrimary
                              ? "border-primary ring-2 ring-primary/30"
                              : "border-border/70 hover:border-primary/50"
                          )}
                        >
                          <NextImage
                            src={img.url}
                            alt="Book Asset"
                            fill
                            unoptimized
                            className="object-cover"
                          />
                          <div className="absolute top-1 left-1 pointer-events-none">
                            <span
                              className={cn(
                                "rounded px-1.5 py-0.5 text-[8px] font-bold uppercase",
                                img.isPrimary
                                  ? "bg-primary text-primary-foreground shadow-xs"
                                  : "bg-black/75 text-white backdrop-blur-xs"
                              )}
                            >
                              {img.isPrimary ? "Cover" : `Slide ${idx + 1}`}
                            </span>
                          </div>
                          <div className="absolute inset-0 bg-black/65 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1.5 p-1">
                            {!img.isPrimary && (
                              <Button
                                type="button"
                                size="sm"
                                variant="secondary"
                                onClick={() => handleSetPrimaryImage(img.id, true)}
                                className="h-6 px-1.5 text-[9px] font-semibold rounded bg-white text-black hover:bg-white/90 cursor-pointer"
                              >
                                {t("admin.setCover")}
                              </Button>
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="destructive"
                              onClick={() => handleRemoveImageEntry(img.id, true)}
                              className="h-6 w-6 p-0 rounded cursor-pointer"
                              title="Remove image"
                            >
                              <Trash2 className="h-3 w-3" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Active Cover Summary Banner */}
                <div className="flex items-center gap-3 p-2 rounded-lg bg-background/80 border border-border/70">
                  <div className="relative h-12 w-8 aspect-[2/3] rounded-md overflow-hidden bg-muted border border-border/80 shrink-0">
                    <NextImage
                      src={
                        editBookImages.find((img) => img.isPrimary)?.url ||
                        editBookImages[0]?.url ||
                        DEFAULT_BOOK_COVER
                      }
                      alt="Cover Preview"
                      fill
                      unoptimized
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="text-[11px] font-semibold text-foreground truncate">
                      {editTitle.trim() || "Monograph Cover Preview"}
                    </div>
                    <div className="text-[10px] text-muted-foreground truncate">
                      {editBookImages.length > 0
                        ? `${editBookImages.length} image${editBookImages.length > 1 ? "s" : ""} selected (${editBookImages.filter((img) => img.isPrimary).length} Primary Cover • ${editBookImages.filter((img) => !img.isPrimary).length} Previews)`
                        : "Current Cover"}
                    </div>
                  </div>
                </div>
              </div>


              <div className="space-y-1.5">
                <Label htmlFor="edit-desc" className="text-xs font-semibold">{t("admin.catalogDesc")}</Label>
                <Textarea
                  id="edit-desc"
                  rows={4}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="text-xs"
                />
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" size="sm" onClick={handleCloseEditBookModal}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" size="sm" disabled={savingEdit} className="bg-primary text-primary-foreground font-semibold">
                  {savingEdit ? <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" /> : null}
                  {t("profile.saveChanges")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>

        {/* Edit Category Dialog (Milestone 66) */}
        <Dialog open={editCategoryOpen} onOpenChange={setEditCategoryOpen}>
          <DialogContent className="sm:max-w-md">
            <DialogHeader>
              <DialogTitle className="text-base font-bold flex items-center gap-2">
                <FolderTree className="h-4 w-4 text-primary" />
                {t("admin.editCategoryTitle")}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {t("admin.editCategorySub")}
              </DialogDescription>
            </DialogHeader>

            <form onSubmit={handleUpdateCategory} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="editCatName" className="text-xs font-semibold">{t("admin.categoryName")}</Label>
                <Input
                  id="editCatName"
                  value={editCatName}
                  onChange={(e) => setEditCatName(e.target.value)}
                  placeholder="e.g. Distributed Systems"
                  required
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="editCatDesc" className="text-xs font-semibold">{t("collections.descOptional")}</Label>
                <Input
                  id="editCatDesc"
                  value={editCatDesc}
                  onChange={(e) => setEditCatDesc(e.target.value)}
                  placeholder="e.g. Protocols, consensus, and fault tolerance"
                />
              </div>

              <DialogFooter className="pt-2">
                <Button type="button" variant="outline" size="sm" onClick={() => setEditCategoryOpen(false)}>
                  {t("common.cancel")}
                </Button>
                <Button type="submit" size="sm" className="bg-primary text-primary-foreground font-semibold">
                  {t("admin.updateCategory")}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>
    </RoleLayout>
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<PrecisionCenteredLoader label="Loading administration console..." />}>
      <AdminDashboardContent />
    </Suspense>
  );
}
