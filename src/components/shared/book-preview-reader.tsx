"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import {
  FileText,
  Headphones,
  Play,
  Pause,
  RotateCcw,
  Volume2,
  Maximize2,
  ZoomIn,
  ZoomOut,
  ChevronLeft,
  ChevronRight,
  Code,
  BookOpen,
  Copy,
  Check,
  Bookmark,
  BookmarkCheck,
  PenTool,
  Sparkles,
  Trash2,
  FileDown,
  X,
  Plus,
  RotateCw,
  Square,
  Gauge,
  Mic,
  Radio,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { formatDuration, cn } from "@/lib/utils";
import { useLanguage } from "@/lib/i18n";
import type { FileType } from "@/integrations/supabase/types";
import { motion, AnimatePresence } from "framer-motion";
import { PdfCanvasViewer } from "@/components/shared/pdf-canvas-viewer";
import { addNotification } from "@/lib/notifications";
import { useAuth } from "@/hooks/use-auth";
import { saveReadingProgress } from "@/lib/lms";

export interface ResearchNote {
  id: string;
  page: number;
  text: string;
  timestamp: string;
  tag?: string;
  bookId?: string;
  bookTitle?: string;
}

export interface PageBookmark {
  id: string;
  page: number;
  label: string;
  timestamp: string;
  bookId?: string;
  bookTitle?: string;
}

interface BookPreviewReaderProps {
  id?: string;
  bookId?: string;
  title: string;
  author: string;
  fileUrl: string;
  fileType: FileType;
  durationSeconds?: number | null;
  pageCount?: number | null;
  onDownload?: () => void;
  description?: string;
  publisher?: string | null;
  publishedYear?: number | null;
  isbn?: string | null;
  initialPage?: number;
}

export interface AudioSection {
  id: string;
  title: string;
  subtitle: string;
  text: string;
}

function cleanTextForSpeech(raw: string): string {
  if (!raw) return "";
  return raw
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, "")
    .replace(/\[([^\]]+)\]\([^)]*\)/g, "$1")
    .replace(/```[\s\S]*?```/g, "Code implementation block omitted for audio lecture.")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\|.*\|/g, "")
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/(\*\*|__)(.*?)\1/g, "$2")
    .replace(/(\*|_)(.*?)\1/g, "$2")
    .replace(/^>\s+/gm, "")
    .replace(/^[-*+]\s+/gm, "")
    .replace(/^---$/gm, "")
    .replace(/\n{2,}/g, "\n\n")
    .replace(/[ \t]+/g, " ")
    .trim();
}

export function BookPreviewReader({
  id,
  bookId,
  title,
  author,
  fileUrl,
  fileType,
  durationSeconds,
  pageCount,
  description,
  publisher,
  publishedYear,
  isbn,
  initialPage,
}: BookPreviewReaderProps) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState<"reader" | "audio" | "bibtex">("reader");
  const [currentPage, setCurrentPage] = useState(
    initialPage && initialPage > 0 ? initialPage : 1
  );
  const [zoomLevel, setZoomLevel] = useState(100);
  const [paperTheme, setPaperTheme] = useState<"paper" | "parchment" | "midnight">("paper");
  const [fontFamily, setFontFamily] = useState<"serif" | "sans" | "mono">("serif");
  const [lineSpacing, setLineSpacing] = useState<"normal" | "relaxed" | "loose">("relaxed");
  const [pageInput, setPageInput] = useState(String(currentPage));
  const [copiedBibtex, setCopiedBibtex] = useState(false);
  const [pageDirection, setPageDirection] = useState(1);

  // Real PDF Canvas vs Typeset Manuscript View Mode (Milestone 66)
  const isPdf = fileType?.toLowerCase() === "pdf";
  const [readerDisplayMode, setReaderDisplayMode] = useState<"pdf" | "manuscript">(
    isPdf && fileUrl ? "pdf" : "manuscript"
  );
  const [totalPages, setTotalPages] = useState<number>(pageCount || 1);

  const goToPrevPage = useCallback(() => {
    setPageDirection(-1);
    setCurrentPage((p) => Math.max(1, p - 1));
  }, []);

  const goToNextPage = useCallback(() => {
    setPageDirection(1);
    setCurrentPage((p) => Math.min(totalPages, p + 1));
  }, [totalPages]);

  const goToPage = useCallback((targetPage: number) => {
    const clamped = Math.max(1, Math.min(totalPages, targetPage));
    setPageDirection(clamped >= currentPage ? 1 : -1);
    setCurrentPage(clamped);
  }, [currentPage, totalPages]);

  useEffect(() => {
    if (pageCount && pageCount > 0) {
      setTotalPages(pageCount);
    }
  }, [pageCount]);

  const prevInitialPageRef = useRef(initialPage);

  // Synchronize initialPage prop updates only when initialPage itself actually changes (e.g. from query params or external links)
  useEffect(() => {
    if (
      initialPage !== undefined &&
      initialPage !== prevInitialPageRef.current &&
      initialPage > 0 &&
      initialPage <= totalPages
    ) {
      prevInitialPageRef.current = initialPage;
      goToPage(initialPage);
    }
  }, [initialPage, totalPages, goToPage]);

  // Keyboard arrow navigation for seamless page flipping
  useEffect(() => {
    if (activeTab !== "reader") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (e.key === "ArrowLeft") {
        e.preventDefault();
        goToPrevPage();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        goToNextPage();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeTab, goToPrevPage, goToNextPage]);

  // In-Reader Annotation & Bookmarks State (Milestone 10)
  const [notebookOpen, setNotebookOpen] = useState(false);
  const [notebookTab, setNotebookTab] = useState<"bookmarks" | "notes" | "appearance">("bookmarks");
  const [bookmarks, setBookmarks] = useState<PageBookmark[]>([]);
  const [notes, setNotes] = useState<ResearchNote[]>([]);
  const [newNoteText, setNewNoteText] = useState("");
  const [newBookmarkLabel, setNewBookmarkLabel] = useState("");
  const [showAddBookmarkInput, setShowAddBookmarkInput] = useState(false);

  const { user } = useAuth();
  const storageKeyPrefix = `libris_research_${title.slice(0, 24).replace(/\s+/g, "_")}`;

  // Sync reading progress to Supabase (debounced)
  useEffect(() => {
    if (!user || !bookId || currentPage <= 1) return;
    const timer = setTimeout(() => {
      saveReadingProgress({
        userId: user.id,
        bookId,
        currentPage,
        totalPages,
      }).catch(() => {});
    }, 800);
    return () => clearTimeout(timer);
  }, [user, bookId, currentPage, totalPages]);

  // Load saved annotations from localStorage
  useEffect(() => {
    try {
      const savedBm = localStorage.getItem(`${storageKeyPrefix}_bookmarks`);
      if (savedBm) {
        setBookmarks(JSON.parse(savedBm));
      } else {
        setBookmarks([]);
      }

      const savedNotes = localStorage.getItem(`${storageKeyPrefix}_notes`);
      if (savedNotes) {
        setNotes(JSON.parse(savedNotes));
      } else {
        setNotes([]);
      }
    } catch {
      // local storage unavailable fallback
    }
  }, [storageKeyPrefix]);

  // Sync state to localStorage
  const saveBookmarksToStorage = (updated: PageBookmark[]) => {
    setBookmarks(updated);
    try {
      localStorage.setItem(`${storageKeyPrefix}_bookmarks`, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  const saveNotesToStorage = (updated: ResearchNote[]) => {
    setNotes(updated);
    try {
      localStorage.setItem(`${storageKeyPrefix}_notes`, JSON.stringify(updated));
    } catch {
      // ignore
    }
  };

  // Add / remove bookmarks
  const isCurrentPageBookmarked = bookmarks.some((b) => b.page === currentPage);

  const savePageBookmark = () => {
    const effectiveBookId = bookId || id;
    const label = newBookmarkLabel.trim() || `Bookmark at Page ${currentPage}`;
    const existing = bookmarks.find((b) => b.page === currentPage);

    if (existing) {
      const updated = bookmarks.map((b) =>
        b.page === currentPage
          ? { ...b, label, timestamp: new Date().toISOString(), bookId: effectiveBookId, bookTitle: title }
          : b
      );
      saveBookmarksToStorage(updated);
      setNewBookmarkLabel("");
      setShowAddBookmarkInput(false);
      toast.success(`Updated bookmark for Page ${currentPage}!`);
      return;
    }

    const newBm: PageBookmark = {
      id: `bm-${Date.now()}`,
      page: currentPage,
      label,
      timestamp: new Date().toISOString(),
      bookId: effectiveBookId,
      bookTitle: title,
    };
    const updated = [...bookmarks, newBm].sort((a, b) => a.page - b.page);
    saveBookmarksToStorage(updated);
    setNewBookmarkLabel("");
    setShowAddBookmarkInput(false);
    toast.success(`Bookmarked Page ${currentPage}!`);

    addNotification({
      title: "Manuscript Page Bookmarked",
      description: `Bookmarked Page ${currentPage} of "${title}".`,
      type: "academic",
      href: effectiveBookId ? `/books/${effectiveBookId}?page=${currentPage}` : "/dashboard?tab=notebooks",
    });
  };

  const togglePageBookmark = () => {
    if (isCurrentPageBookmarked) {
      const updated = bookmarks.filter((b) => b.page !== currentPage);
      saveBookmarksToStorage(updated);
      toast.info(`Removed bookmark for Page ${currentPage}`);
    } else {
      savePageBookmark();
    }
  };

  const deleteBookmark = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    const updated = bookmarks.filter((b) => b.id !== id);
    saveBookmarksToStorage(updated);
    toast.info("Bookmark removed");
  };

  // Add research note
  const handleAddNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newNoteText.trim()) return;

    const effectiveBookId = bookId || id;
    const newNote: ResearchNote = {
      id: `note-${Date.now()}`,
      page: currentPage,
      text: newNoteText.trim(),
      timestamp: new Date().toISOString(),
      tag: "Marginalia",
      bookId: effectiveBookId,
      bookTitle: title,
    };

    const updated = [newNote, ...notes];
    saveNotesToStorage(updated);
    setNewNoteText("");
    toast.success(`Research note saved for Page ${currentPage}!`);

    addNotification({
      title: "Research Note Recorded",
      description: `Saved marginalia for Page ${currentPage} of "${title}".`,
      type: "academic",
      href: effectiveBookId ? `/books/${effectiveBookId}?page=${currentPage}` : "/dashboard?tab=notebooks",
    });
  };

  const deleteNote = (id: string) => {
    const updated = notes.filter((n) => n.id !== id);
    saveNotesToStorage(updated);
    toast.info("Note removed");
  };

  // Export research notes to Markdown
  const handleExportNotesMarkdown = () => {
    if (notes.length === 0) {
      toast.info("No research notes to export yet.");
      return;
    }

    const mdLines = [
      `# Research Notes: ${title}`,
      `**Author:** ${author}`,
      `**Export Date:** ${new Date().toISOString()}`,
      `**Total Notes:** ${notes.length}`,
      "",
      "---",
      "",
    ];

    notes.forEach((n, idx) => {
      mdLines.push(`### Note ${idx + 1} (Page ${n.page})`);
      mdLines.push(`*Recorded on ${n.timestamp}*`);
      mdLines.push("");
      mdLines.push(`> ${n.text}`);
      mdLines.push("");
    });

    const blob = new Blob([mdLines.join("\n")], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title.slice(0, 20).replace(/\s+/g, "_")}_Notes.md`;
    link.click();
    URL.revokeObjectURL(url);
    toast.success("Research notes downloaded as Markdown!");
  };

  useEffect(() => {
    setPageInput(String(currentPage));
  }, [currentPage]);

  const handlePageJump = (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseInt(pageInput, 10);
    if (!isNaN(p) && p >= 1 && p <= totalPages) {
      goToPage(p);
    } else {
      setPageInput(String(currentPage));
    }
  };

  // Web Speech API Synthesizer State (Milestone 35)
  const [, setSpeechSupported] = useState(true);
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedVoiceIndex, setSelectedVoiceIndex] = useState(0);
  const [speechRate, setSpeechRate] = useState<number>(1.0);
  const [speechPlaying, setSpeechPlaying] = useState(false);
  const [speechPaused, setSpeechPaused] = useState(false);
  const [currentSectionId, setCurrentSectionId] = useState<string>("briefing");
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [speechProgress, setSpeechProgress] = useState<number>(0);
  const [copiedTranscript, setCopiedTranscript] = useState(false);
  const utteranceRef = useRef<SpeechSynthesisUtterance | null>(null);

  // Compute available audio sections strictly from real book metadata
  const audioSections: AudioSection[] = (() => {
    if (description && description.trim().length > 0) {
      return [
        {
          id: "briefing",
          title: "Book Synopsis",
          subtitle: `Overview of ${title}`,
          text: cleanTextForSpeech(description),
        },
      ];
    }
    return [
      {
        id: "briefing",
        title: title,
        subtitle: author,
        text: cleanTextForSpeech(
          `${title}, by ${author}. No additional description or transcript is available yet.`
        ),
      },
    ];
  })();

  const currentSection =
    audioSections.find((s) => s.id === currentSectionId) || audioSections[0];
  const currentSectionText = currentSection ? currentSection.text : "";
  const currentSectionTitle = currentSection ? currentSection.title : "Monograph Briefing";

  // Calculate estimated total duration (140 words per minute at 1.0x rate)
  const wordCount = currentSectionText ? currentSectionText.split(/\s+/).length : 50;
  const estimatedTotalTime = Math.max(10, Math.ceil((wordCount / (140 * speechRate)) * 60));

  // Initialize Speech Synthesis Voices
  useEffect(() => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      setSpeechSupported(false);
      return;
    }

    const loadVoices = () => {
      const v = window.speechSynthesis.getVoices();
      if (v && v.length > 0) {
        setVoices(v);
        const preferredIdx = v.findIndex(
          (voice) =>
            (voice.name.includes("Google") ||
              voice.name.includes("Natural") ||
              voice.name.includes("Samantha") ||
              voice.name.includes("Daniel") ||
              voice.name.includes("Alex") ||
              voice.name.includes("Karen")) &&
            voice.lang.startsWith("en")
        );
        if (preferredIdx !== -1) {
          setSelectedVoiceIndex(preferredIdx);
        } else {
          const enIdx = v.findIndex((voice) => voice.lang.startsWith("en"));
          if (enIdx !== -1) setSelectedVoiceIndex(enIdx);
        }
      }
    };

    loadVoices();
    window.speechSynthesis.onvoiceschanged = loadVoices;

    return () => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        window.speechSynthesis.cancel();
        window.speechSynthesis.onvoiceschanged = null;
      }
    };
  }, []);

  // Cleanup speech when switching away from audio tab
  useEffect(() => {
    if (activeTab !== "audio" && typeof window !== "undefined" && "speechSynthesis" in window) {
      if (window.speechSynthesis.speaking) {
        window.speechSynthesis.cancel();
        setSpeechPlaying(false);
        setSpeechPaused(false);
      }
    }
  }, [activeTab]);

  // Elapsed Time & Progress ticker
  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (speechPlaying && !speechPaused) {
      interval = setInterval(() => {
        setElapsedTime((prev) => {
          const next = prev + 1;
          if (estimatedTotalTime > 0) {
            setSpeechProgress(Math.min(100, Math.round((next / estimatedTotalTime) * 100)));
          }
          return next;
        });
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [speechPlaying, speechPaused, estimatedTotalTime]);

  // Start synthesis helper
  const startSpeaking = (textToSpeak: string, fromCharOffset = 0) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      toast.error("Web Speech API is not supported in this browser environment.");
      return;
    }

    window.speechSynthesis.cancel();

    const clean = cleanTextForSpeech(textToSpeak);
    if (!clean) {
      toast.error("No legible text found in this section.");
      return;
    }

    const sliced = fromCharOffset > 0 ? clean.slice(fromCharOffset) : clean;
    const utterance = new SpeechSynthesisUtterance(sliced);
    utteranceRef.current = utterance;

    if (voices.length > 0 && selectedVoiceIndex >= 0 && selectedVoiceIndex < voices.length) {
      utterance.voice = voices[selectedVoiceIndex];
    }
    utterance.rate = speechRate;
    utterance.pitch = 1.0;
    utterance.lang = "en-US";

    utterance.onstart = () => {
      setSpeechPlaying(true);
      setSpeechPaused(false);
    };

    utterance.onend = () => {
      if (utteranceRef.current !== utterance) return;
      setSpeechPlaying(false);
      setSpeechPaused(false);
      setSpeechProgress(100);
      setElapsedTime(estimatedTotalTime);
      toast.info("Audio lecture section completed.");
    };

    utterance.onerror = (e) => {
      if (utteranceRef.current !== utterance) return;
      if (e.error !== "interrupted" && e.error !== "canceled") {
        console.warn("Speech synthesis notice:", e);
      }
      setSpeechPlaying(false);
      setSpeechPaused(false);
    };

    window.speechSynthesis.speak(utterance);
    setSpeechPlaying(true);
    setSpeechPaused(false);
  };

  const handleToggleSpeech = () => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      toast.error("Web Speech API not supported.");
      return;
    }

    if (speechPaused) {
      window.speechSynthesis.resume();
      setSpeechPaused(false);
      setSpeechPlaying(true);
      return;
    }

    if (speechPlaying) {
      window.speechSynthesis.pause();
      setSpeechPaused(true);
      return;
    }

    startSpeaking(currentSectionText);
  };

  const handleStopSpeech = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setSpeechPlaying(false);
    setSpeechPaused(false);
    setElapsedTime(0);
    setSpeechProgress(0);
  };

  const handleSeek = (newSeconds: number) => {
    setElapsedTime(newSeconds);
    if (estimatedTotalTime > 0) {
      setSpeechProgress(Math.min(100, Math.round((newSeconds / estimatedTotalTime) * 100)));
    }
    if (speechPlaying || speechPaused) {
      const ratio = Math.max(0, Math.min(1, newSeconds / Math.max(1, estimatedTotalTime)));
      const targetOffset = Math.floor(currentSectionText.length * ratio);
      const safeOffset = currentSectionText.indexOf(" ", targetOffset);
      const finalOffset = safeOffset !== -1 ? safeOffset + 1 : targetOffset;
      startSpeaking(currentSectionText, finalOffset);
    }
  };

  const handleSkipBack = () => {
    const target = Math.max(0, elapsedTime - 10);
    handleSeek(target);
  };

  const handleSkipForward = () => {
    const target = Math.min(estimatedTotalTime - 2, elapsedTime + 10);
    handleSeek(target);
  };

  const handleSetPlaybackRate = (rate: number) => {
    setSpeechRate(rate);
    if (speechPlaying && !speechPaused) {
      const ratio = Math.max(0, Math.min(1, elapsedTime / Math.max(1, estimatedTotalTime)));
      const targetOffset = Math.floor(currentSectionText.length * ratio);
      const safeOffset = currentSectionText.indexOf(" ", targetOffset);
      const finalOffset = safeOffset !== -1 ? safeOffset + 1 : targetOffset;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(currentSectionText.slice(finalOffset));
      utteranceRef.current = utterance;
      if (voices.length > 0 && selectedVoiceIndex >= 0) {
        utterance.voice = voices[selectedVoiceIndex];
      }
      utterance.rate = rate;
      utterance.pitch = 1.0;
      utterance.lang = "en-US";
      utterance.onstart = () => {
        if (utteranceRef.current !== utterance) return;
        setSpeechPlaying(true);
        setSpeechPaused(false);
      };
      utterance.onend = () => {
        if (utteranceRef.current !== utterance) return;
        setSpeechPlaying(false);
        setSpeechPaused(false);
        setSpeechProgress(100);
      };
      utterance.onerror = () => {
        if (utteranceRef.current !== utterance) return;
        setSpeechPlaying(false);
        setSpeechPaused(false);
      };
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleSelectSection = (sectionId: string) => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    setCurrentSectionId(sectionId);
    setElapsedTime(0);
    setSpeechProgress(0);
    setSpeechPlaying(false);
    setSpeechPaused(false);

    const target = audioSections.find((s) => s.id === sectionId);
    if (target) {
      toast.info(`Switched to: ${target.title}`);
      startSpeaking(target.text);
    }
  };

  const handleVoiceChange = (idx: number) => {
    setSelectedVoiceIndex(idx);
    if (speechPlaying && !speechPaused) {
      const ratio = Math.max(0, Math.min(1, elapsedTime / Math.max(1, estimatedTotalTime)));
      const targetOffset = Math.floor(currentSectionText.length * ratio);
      const safeOffset = currentSectionText.indexOf(" ", targetOffset);
      const finalOffset = safeOffset !== -1 ? safeOffset + 1 : targetOffset;

      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(currentSectionText.slice(finalOffset));
      utteranceRef.current = utterance;
      if (voices[idx]) {
        utterance.voice = voices[idx];
      }
      utterance.rate = speechRate;
      utterance.pitch = 1.0;
      utterance.lang = "en-US";
      utterance.onstart = () => {
        if (utteranceRef.current !== utterance) return;
        setSpeechPlaying(true);
        setSpeechPaused(false);
      };
      utterance.onend = () => {
        if (utteranceRef.current !== utterance) return;
        setSpeechPlaying(false);
        setSpeechPaused(false);
        setSpeechProgress(100);
      };
      utterance.onerror = () => {
        if (utteranceRef.current !== utterance) return;
        setSpeechPlaying(false);
        setSpeechPaused(false);
      };
      window.speechSynthesis.speak(utterance);
    }
  };

  const handleCopyTranscript = () => {
    if (!currentSectionText) return;
    navigator.clipboard.writeText(currentSectionText);
    setCopiedTranscript(true);
    toast.success("Narration transcript copied to clipboard!");
    setTimeout(() => setCopiedTranscript(false), 2000);
  };

  const citeYear = publishedYear || "";
  const authorClean = (author.split(",")[0] || author).trim();
  const authorLastName = (authorClean.split(" ").pop() || "book").toLowerCase().replace(/[^a-z0-9]/g, "");
  const titleSlug = (title.split(" ")[0] || "work").toLowerCase().replace(/[^a-z0-9]/g, "");
  const citeKey = `${authorLastName}${citeYear}${titleSlug}`;

  const bibtexFields = [
    `  title={${title}}`,
    `  author={${author}}`,
    ...(publishedYear ? [`  year={${publishedYear}}`] : []),
    ...(publisher ? [`  publisher={${publisher}}`] : []),
    ...(isbn ? [`  isbn={${isbn}}`] : []),
    ...(pageCount && pageCount > 0 ? [`  pages={1--${pageCount}}`] : []),
  ];
  const bibtexContent = `@misc{${citeKey},\n${bibtexFields.join(",\n")}\n}`;

  const handleCopyBibtex = () => {
    navigator.clipboard.writeText(bibtexContent);
    setCopiedBibtex(true);
    toast.success("BibTeX citation copied to clipboard!");
    setTimeout(() => setCopiedBibtex(false), 2000);
  };

  return (
    <div className="flex flex-col w-full rounded-2xl border border-border/80 bg-card overflow-hidden shadow-2xs">
      {/* Header Tabs matching Image 2 */}
      <div className="flex items-center justify-between border-b border-border/70 bg-muted/30 px-3 sm:px-4 py-2 gap-2 overflow-x-auto scrollbar-none">
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setActiveTab("reader")}
            className={`flex items-center gap-1.5 sm:gap-2 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "reader"
                ? "bg-card text-foreground shadow-2xs border border-border/70"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <BookOpen className="h-3.5 w-3.5 text-primary shrink-0" /> {t("reader.docReader")} ({fileType})
          </button>

          {fileType === "AUDIO" && (
            <button
              type="button"
              onClick={() => setActiveTab("audio")}
              className={`flex items-center gap-1.5 sm:gap-2 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                activeTab === "audio"
                  ? "bg-card text-foreground shadow-2xs border border-border/70"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Headphones className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" /> {t("reader.audioPlayer")}
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab("bibtex")}
            className={`flex items-center gap-1.5 sm:gap-2 rounded-lg px-2.5 sm:px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === "bibtex"
                ? "bg-card text-foreground shadow-2xs border border-border/70"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Code className="h-3.5 w-3.5 text-indigo-500 shrink-0" /> {t("book.bibtexTab")}
          </button>
        </div>

        {/* Notebook Toggle Button with Badges */}
        {activeTab === "reader" && (
          <Button
            type="button"
            variant={notebookOpen ? "default" : "outline"}
            size="sm"
            onClick={() => setNotebookOpen(!notebookOpen)}
            className="h-7 px-2.5 text-xs font-semibold gap-1.5 shadow-2xs shrink-0"
          >
            <PenTool className="h-3 w-3" />
            <span className="hidden sm:inline">{t("reader.notebook")}</span>
            {(bookmarks.length > 0 || notes.length > 0) && (
              <span className="ml-0.5 rounded-full bg-primary-foreground/20 px-1.5 py-0.2 text-[10px] font-mono">
                {bookmarks.length + notes.length}
              </span>
            )}
          </Button>
        )}
      </div>

      {/* Reader Toolbar (Pagination, Jump, Tone & Zoom Controls) */}
      {activeTab === "reader" && (
        <div className="flex flex-wrap items-center justify-between border-b border-border/70 bg-card/60 px-4 py-2.5 text-xs text-muted-foreground gap-3">
          {/* Page Navigator & Direct Input */}
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 sm:h-8 sm:w-8 rounded-md"
              disabled={currentPage <= 1}
              onClick={goToPrevPage}
            >
              <ChevronLeft className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </Button>
            <form onSubmit={handlePageJump} className="flex items-center gap-1">
              <span className="font-mono text-xs">{t("reader.page")}</span>
              <input
                type="text"
                value={pageInput}
                onChange={(e) => setPageInput(e.target.value)}
                onBlur={handlePageJump}
                className="h-8 sm:h-7 w-10 rounded border border-border/80 bg-background text-center font-bold font-mono text-xs text-primary focus:outline-none focus:ring-1 focus:ring-primary"
                title="Enter page number and hit Enter"
              />
              <span className="font-mono text-xs text-muted-foreground">{t("reader.of")} {totalPages}</span>
            </form>
            <Button
              variant="outline"
              size="icon"
              className="h-9 w-9 sm:h-8 sm:w-8 rounded-md"
              disabled={currentPage >= totalPages}
              onClick={goToNextPage}
            >
              <ChevronRight className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
            </Button>

            {/* Quick Bookmark Button for Current Page */}
            <Button
              variant={isCurrentPageBookmarked ? "secondary" : "ghost"}
              size="sm"
              onClick={togglePageBookmark}
              className={`h-9 sm:h-8 px-2.5 text-xs gap-1 font-medium transition-colors ${
                isCurrentPageBookmarked ? "text-primary font-bold bg-primary/10" : ""
              }`}
              title={isCurrentPageBookmarked ? "Page is bookmarked" : "Bookmark this page"}
            >
              <Bookmark className={`h-4 w-4 sm:h-3.5 sm:w-3.5 ${isCurrentPageBookmarked ? "fill-primary text-primary" : ""}`} />
              <span className="hidden md:inline">{isCurrentPageBookmarked ? "Bookmarked" : "Bookmark Page"}</span>
            </Button>
          </div>

          {/* Paper Tone Selector & Zoom */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Real PDF Canvas vs Typeset Manuscript Switcher (Milestone 66) */}
            {isPdf && fileUrl && (
              <div className="flex items-center rounded-lg border border-border/70 bg-muted/40 p-0.5 text-[11px] font-medium">
                <button
                  type="button"
                  onClick={() => setReaderDisplayMode("pdf")}
                  className={`px-2 py-0.5 rounded-md transition-all flex items-center gap-1 ${
                    readerDisplayMode === "pdf" ? "bg-card text-foreground font-bold shadow-2xs" : "text-muted-foreground hover:text-foreground"
                  }`}
                  title="Switch to PDF Canvas Viewer"
                >
                  <FileText className="h-3 w-3" />
                  <span className="hidden sm:inline">{t("reader.pdfDoc")}</span>
                  <span className="sm:hidden">PDF</span>
                </button>
                <button
                  type="button"
                  onClick={() => setReaderDisplayMode("manuscript")}
                  className={`px-2 py-0.5 rounded-md transition-all flex items-center gap-1 ${
                    readerDisplayMode === "manuscript" ? "bg-card text-foreground font-bold shadow-2xs" : "text-muted-foreground hover:text-foreground"
                  }`}
                  title={t("reader.switchToManuscript")}
                >
                  <BookOpen className="h-3 w-3" />
                  <span className="hidden sm:inline">{t("reader.manuscript")}</span>
                  <span className="sm:hidden">{t("reader.text")}</span>
                </button>
              </div>
            )}

            {/* Tone Selector */}
            <div className="hidden sm:flex items-center rounded-lg border border-border/70 bg-muted/40 p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => setPaperTheme("paper")}
                className={`px-2 py-0.5 rounded-md transition-all ${
                  paperTheme === "paper" ? "bg-card text-foreground font-bold shadow-2xs" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("reader.white")}
              </button>
              <button
                type="button"
                onClick={() => setPaperTheme("parchment")}
                className={`px-2 py-0.5 rounded-md transition-all ${
                  paperTheme === "parchment" ? "bg-[#FAF7F2] text-[#27272A] font-bold shadow-2xs border border-amber-200/50" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("reader.parchment")}
              </button>
              <button
                type="button"
                onClick={() => setPaperTheme("midnight")}
                className={`px-2 py-0.5 rounded-md transition-all ${
                  paperTheme === "midnight" ? "bg-[#090D16] text-[#F8FAFC] font-bold shadow-2xs border border-slate-700" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                {t("reader.midnight")}
              </button>
            </div>

            {/* Zoom Controls */}
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-md"
                onClick={() => setZoomLevel((z) => Math.max(75, z - 10))}
                title="Zoom Out"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </Button>
              <span className="font-mono text-xs w-10 text-center font-medium">
                {zoomLevel}%
              </span>
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-md"
                onClick={() => setZoomLevel((z) => Math.min(150, z + 10))}
                title="Zoom In"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </Button>
              <div className="h-4 w-px bg-border mx-0.5" />
              <Button
                variant="outline"
                size="icon"
                className="h-7 w-7 rounded-md"
                onClick={() => {
                  const elem = document.getElementById("document-canvas");
                  if (elem?.requestFullscreen) elem.requestFullscreen();
                }}
                title="Fullscreen Mode"
              >
                <Maximize2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Main Container: Reading Canvas + Slide-out Research Notebook */}
      <div className="relative flex flex-col lg:flex-row w-full min-h-[580px] overflow-hidden">
        {/* Main Canvas Area */}
        <div
          id="document-canvas"
          className={cn(
            "flex-1 bg-muted/30 flex items-center justify-center min-h-[540px] transition-all",
            readerDisplayMode === "pdf" ? "p-0 overflow-hidden" : "p-4 sm:p-8 overflow-auto"
          )}
        >
          {activeTab === "reader" && readerDisplayMode === "pdf" && fileUrl ? (
            /* Real Binary PDF Canvas Renderer via PDF.js */
            <div className="w-full h-full min-h-[560px] flex flex-col">
              <PdfCanvasViewer
                fileUrl={fileUrl}
                currentPage={currentPage}
                zoomLevel={zoomLevel}
                paperTheme={paperTheme}
                pageDirection={pageDirection}
                onPageChange={(p) => {
                  goToPage(p);
                  setPageInput(String(p));
                }}
                onTotalPagesLoaded={(total) => {
                  setTotalPages(total);
                  if (currentPage > total) {
                    goToPage(total);
                  }
                }}
                onSwitchToManuscript={() => setReaderDisplayMode("manuscript")}
              />
            </div>
          ) : activeTab === "reader" ? (
            /* Scholarly Manuscript Canvas with 3D Book Page-Flip */
            <div
              style={{
                transform: `scale(${zoomLevel / 100})`,
                transformOrigin: "top center",
                perspective: 1200,
                transformStyle: "preserve-3d",
              }}
              className="w-full max-w-2xl flex justify-center py-2"
            >
              <AnimatePresence mode="wait" custom={pageDirection}>
                <motion.div
                  key={currentPage}
                  custom={pageDirection}
                  style={{ transformStyle: "preserve-3d" }}
                  initial={{
                    opacity: 0,
                    rotateY: pageDirection > 0 ? 20 : -20,
                    transformOrigin: pageDirection > 0 ? "left center" : "right center",
                  }}
                  animate={{
                    opacity: 1,
                    rotateY: 0,
                    transition: {
                      type: "spring",
                      stiffness: 280,
                      damping: 26,
                    },
                  }}
                  exit={{
                    opacity: 0,
                    rotateY: pageDirection > 0 ? -20 : 20,
                    transformOrigin: pageDirection > 0 ? "left center" : "right center",
                    transition: { duration: 0.16 },
                  }}
                  className={`w-full border rounded-2xl p-8 sm:p-12 shadow-xl space-y-6 transition-colors duration-200 transform-gpu relative overflow-hidden ${
                    fontFamily === "serif" ? "font-serif" : fontFamily === "mono" ? "font-mono" : "font-sans"
                  } ${
                    lineSpacing === "loose"
                      ? "leading-loose"
                      : lineSpacing === "relaxed"
                      ? "leading-relaxed"
                      : "leading-normal"
                  } ${
                    paperTheme === "parchment"
                      ? "bg-[#FAF7F2] text-[#27272A] border-[#E8E2D8] shadow-amber-900/5 dark:bg-[#1f1d18] dark:text-[#E2D8C6] dark:border-[#38332A]"
                      : paperTheme === "midnight"
                      ? "bg-[#090D16] text-[#E2E8F0] border-slate-800 shadow-2xl"
                      : "bg-card text-foreground border-border/80"
                  }`}
                >
                  {/* Authentic 3D Book Spine crease & inner fold shadows on active reading page */}
                  <div className="absolute left-0 inset-y-0 w-4 bg-gradient-to-r from-black/25 via-black/5 to-transparent dark:from-black/40 dark:via-black/10 pointer-events-none" />
                  <div className="absolute left-0 inset-y-0 w-px bg-black/15 dark:bg-white/10 pointer-events-none" />
                  <div className="absolute right-0 inset-y-0 w-2.5 bg-gradient-to-l from-black/15 to-transparent dark:from-black/30 pointer-events-none" />
              {/* Manuscript Page Header */}
              <div className="text-center space-y-2 border-b border-border/60 pb-6 relative">
                {isCurrentPageBookmarked && (
                  <div className="absolute top-0 right-0 flex items-center gap-1 text-[11px] font-sans font-bold text-primary">
                    <BookmarkCheck className="h-3.5 w-3.5" />
                    <span>Page {currentPage} Bookmarked</span>
                  </div>
                )}
                <span className="text-[10px] uppercase font-sans font-bold tracking-widest text-muted-foreground">
                  Academic Monograph • Page {currentPage} of {totalPages}
                </span>
                <h1 className="text-xl sm:text-2xl font-bold dark:font-semibold font-sans tracking-tight">
                  {title}
                </h1>
                <p className="text-xs uppercase font-sans font-bold tracking-wider text-muted-foreground">
                  {author.toUpperCase()}
                </p>
              </div>

              {/* Real catalog metadata & document preview (no synthetic text) */}
              {currentPage === 1 ? (
                <div className="space-y-4">
                  <div className="space-y-2">
                    <h3 className="text-xs font-sans font-bold uppercase tracking-wider text-primary">
                      Synopsis &amp; Overview
                    </h3>
                    <p className="text-xs sm:text-sm text-justify opacity-90 leading-relaxed">
                      {description && description.trim().length > 0
                        ? description
                        : "No synopsis has been provided for this book yet."}
                    </p>
                  </div>
                  {fileUrl && (
                    <div className="rounded-lg border border-border/60 bg-muted/30 p-3 text-xs font-sans text-muted-foreground">
                      Switch to <strong className="text-foreground">Canvas Streamer</strong> or{" "}
                      <strong className="text-foreground">MarkItDown Manuscript</strong> to read the full uploaded document.
                    </div>
                  )}
                </div>
              ) : (
                <div className="space-y-3 pt-2">
                  <p className="text-xs sm:text-sm text-muted-foreground leading-relaxed">
                    Page {currentPage} of {totalPages} is part of the full uploaded document.
                    {fileUrl
                      ? " Switch to Canvas Streamer or download the file to view this page."
                      : " No digital manuscript file has been attached to this record yet."}
                  </p>
                </div>
              )}

              {/* Manuscript Page Footer */}
              <div className="flex items-center justify-between border-t border-border/60 pt-4 text-[10px] font-sans text-muted-foreground font-mono">
                <span>LibraCore Repository Protocol</span>
                <span>Page {currentPage} of {totalPages}</span>
              </div>
            </motion.div>
          </AnimatePresence>
        </div>
      ) : null}

          {activeTab === "audio" && (
            <div className="w-full flex flex-col items-center max-w-4xl mx-auto space-y-6 py-2">
              {/* Primary Archival Audio Stream Player (Milestone 66) */}
              {fileType?.toLowerCase() === "audio" && fileUrl && (
                <div className="w-full rounded-2xl border border-primary/30 bg-primary/5 p-5 shadow-xs space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-primary/20 pb-3">
                    <div className="flex items-center gap-2.5">
                      <div className="h-9 w-9 rounded-xl bg-primary/20 text-primary flex items-center justify-center">
                        <Volume2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h4 className="text-sm font-bold text-foreground">Archival Audio Recording Stream</h4>
                        <p className="text-xs text-muted-foreground">Original master audio file recorded for this academic monograph</p>
                      </div>
                    </div>
                    {durationSeconds && (
                      <Badge variant="outline" className="font-mono text-xs border-primary/30 bg-background/60">
                        Duration: {formatDuration(durationSeconds)}
                      </Badge>
                    )}
                  </div>
                  <div className="pt-1">
                    <audio
                      src={fileUrl}
                      controls
                      preload="metadata"
                      className="w-full h-11 rounded-xl focus:outline-none"
                    >
                      Your browser does not support the audio element.
                    </audio>
                  </div>
                </div>
              )}

              {/* Audio Synthesizer Master Card */}
              <div className="w-full rounded-2xl border border-border/80 bg-card p-6 sm:p-8 shadow-md space-y-6 transition-all duration-300">
                {/* Header Information Bar */}
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 border-b border-border/60 pb-4">
                  <div className="flex items-center gap-2.5">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 shadow-xs">
                      <Headphones className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-bold text-foreground text-sm sm:text-base">
                          Universal Academic Audio Synthesizer
                        </h3>
                        <Badge
                          variant="outline"
                          className="text-[10px] font-mono py-0 px-1.5 border-emerald-500/40 text-emerald-600 dark:text-emerald-400 bg-emerald-500/5"
                        >
                          Web Speech Engine
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">
                        Neural in-browser text-to-speech narration with dynamic chapters & provable bounds
                      </p>
                    </div>
                  </div>

                  {/* Voice Selector */}
                  {voices.length > 0 && (
                    <div className="flex items-center gap-1.5 text-xs text-muted-foreground bg-muted/40 px-2.5 py-1.5 rounded-xl border border-border/60">
                      <Mic className="h-3.5 w-3.5 text-emerald-500" />
                      <span className="text-[11px] font-semibold text-foreground/80 hidden sm:inline">Voice:</span>
                      <select
                        aria-label="Select audio speech voice"
                        value={selectedVoiceIndex}
                        onChange={(e) => handleVoiceChange(Number(e.target.value))}
                        className="h-6 max-w-[160px] sm:max-w-[190px] text-[11px] font-medium bg-transparent text-foreground focus:outline-none cursor-pointer truncate"
                      >
                        {voices.map((v, idx) => (
                          <option key={`${v.name}-${idx}`} value={idx} className="bg-popover text-popover-foreground">
                            {v.name} ({v.lang})
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Hero Centerpiece: Monograph Title & 28-Bar Harmonic Waveform Visualizer */}
                <div className="flex flex-col items-center text-center space-y-4 py-2">
                  <div className="space-y-1 max-w-xl">
                    <span className="text-[11px] uppercase tracking-wider font-bold text-primary font-mono">
                      Active Lecture Stream
                    </span>
                    <h2 className="text-lg sm:text-xl font-extrabold text-foreground tracking-tight line-clamp-2">
                      {title}
                    </h2>
                    <p className="text-xs text-muted-foreground">
                      By <span className="font-semibold text-foreground/90">{author}</span> • Synthesizing:{" "}
                      <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                        {currentSectionTitle}
                      </span>
                    </p>
                  </div>

                  {/* 28-Bar Harmonic Waveform Visualizer */}
                  <div className="flex items-center justify-center gap-1 sm:gap-1.5 h-16 w-full max-w-md px-4 py-2 rounded-2xl bg-muted/20 border border-border/50">
                    {Array.from({ length: 28 }).map((_, i) => {
                      const baseHeight = (Math.sin(i * 0.4) + 1.2) * 16 + 8;
                      return (
                        <motion.div
                          key={i}
                          animate={{
                            height:
                              speechPlaying && !speechPaused
                                ? [
                                    `${Math.max(8, baseHeight * 0.4)}px`,
                                    `${Math.max(14, baseHeight * 1.5)}px`,
                                    `${Math.max(6, baseHeight * 0.7)}px`,
                                  ]
                                : speechPaused
                                ? `${Math.max(8, baseHeight * 0.5)}px`
                                : "6px",
                            opacity: speechPlaying && !speechPaused ? 1 : speechPaused ? 0.6 : 0.3,
                          }}
                          transition={{
                            duration: 0.55 + (i % 7) * 0.08,
                            repeat: speechPlaying && !speechPaused ? Infinity : 0,
                            repeatType: "reverse",
                            ease: "easeInOut",
                          }}
                          className={cn(
                            "w-1 sm:w-1.5 rounded-full transition-colors",
                            speechPlaying && !speechPaused
                              ? "bg-gradient-to-t from-emerald-500 via-teal-400 to-indigo-500 shadow-[0_0_8px_rgba(16,185,129,0.4)]"
                              : "bg-muted-foreground/30"
                          )}
                        />
                      );
                    })}
                  </div>
                </div>

                {/* Section Selector Pills */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span className="font-semibold text-foreground flex items-center gap-1.5">
                      <Radio className="h-3.5 w-3.5 text-primary" /> Select Manuscript Chapter to Narrate:
                    </span>
                    <span className="text-[11px] font-mono">
                      {audioSections.length} Sections Available
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
                    {audioSections.map((sec) => {
                      const isSelected = currentSectionId === sec.id;
                      return (
                        <button
                          key={sec.id}
                          type="button"
                          onClick={() => handleSelectSection(sec.id)}
                          className={cn(
                            "flex flex-col items-start text-left p-2.5 rounded-xl border text-xs transition-all cursor-pointer",
                            isSelected
                              ? "border-primary bg-primary/10 shadow-2xs font-medium"
                              : "border-border/70 bg-card hover:bg-muted/40 hover:border-primary/40 text-muted-foreground hover:text-foreground"
                          )}
                        >
                          <div className="flex items-center justify-between w-full">
                            <span
                              className={cn(
                                "font-bold truncate max-w-[170px]",
                                isSelected ? "text-primary" : "text-foreground"
                              )}
                            >
                              {sec.title}
                            </span>
                            {isSelected && speechPlaying && !speechPaused && (
                              <span className="flex h-2 w-2 relative">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500"></span>
                              </span>
                            )}
                          </div>
                          <span className="text-[10px] text-muted-foreground mt-0.5 line-clamp-1">
                            {sec.subtitle}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Scrubber Progress Slider */}
                <div className="space-y-1.5 pt-2">
                  <div className="relative">
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, estimatedTotalTime)}
                      value={elapsedTime}
                      onChange={(e) => handleSeek(Number(e.target.value))}
                      aria-label="Lecture progress scrubber"
                      className="w-full h-2 bg-muted/60 rounded-lg appearance-none cursor-pointer accent-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
                    <span>{formatDuration(elapsedTime)}</span>
                    <div className="flex items-center gap-1.5">
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        {speechProgress}% Synthesized
                      </span>
                      <span>•</span>
                      <span>Est. Total {formatDuration(estimatedTotalTime)}</span>
                    </div>
                  </div>
                </div>

                {/* Primary Master Playback Controls */}
                <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-border/60">
                  {/* Speed Controls (0.75x to 2.0x) */}
                  <div className="flex items-center gap-1 bg-muted/40 p-1 rounded-xl border border-border/60">
                    <Gauge className="h-3 w-3 text-muted-foreground ml-1.5 mr-0.5" />
                    {[0.75, 1.0, 1.25, 1.5, 2.0].map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        onClick={() => handleSetPlaybackRate(rate)}
                        className={cn(
                          "px-2 py-0.5 text-[11px] font-mono rounded-lg transition-all cursor-pointer",
                          speechRate === rate
                            ? "bg-primary text-primary-foreground shadow-2xs font-bold"
                            : "text-muted-foreground hover:text-foreground hover:bg-muted"
                        )}
                      >
                        {rate}x
                      </button>
                    ))}
                  </div>

                  {/* Main Center Playback Control Cluster */}
                  <div className="flex items-center gap-3">
                    {/* Skip Back 10s */}
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={handleSkipBack}
                      className="h-9 w-9 rounded-full border-border/80 hover:bg-muted cursor-pointer"
                      title="Skip backward 10s"
                    >
                      <RotateCcw className="h-4 w-4" />
                    </Button>

                    {/* Master Play / Pause Button */}
                    <Button
                      size="icon"
                      onClick={handleToggleSpeech}
                      className="rounded-full h-12 w-12 sm:h-14 sm:w-14 bg-gradient-to-r from-emerald-600 to-indigo-600 hover:from-emerald-500 hover:to-indigo-500 text-white shadow-lg shadow-emerald-500/25 transition-all duration-200 cursor-pointer active:scale-95"
                      title={speechPlaying && !speechPaused ? "Pause narration" : "Play narration"}
                    >
                      {speechPlaying && !speechPaused ? (
                        <Pause className="h-6 w-6" />
                      ) : (
                        <Play className="h-6 w-6 ml-0.5" />
                      )}
                    </Button>

                    {/* Skip Forward 10s */}
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={handleSkipForward}
                      className="h-9 w-9 rounded-full border-border/80 hover:bg-muted cursor-pointer"
                      title="Skip forward 10s"
                    >
                      <RotateCw className="h-4 w-4" />
                    </Button>

                    {/* Stop Button */}
                    <Button
                      variant="outline"
                      size="icon"
                      onClick={handleStopSpeech}
                      disabled={!speechPlaying && !speechPaused}
                      className="h-9 w-9 rounded-full border-border/80 hover:bg-destructive/10 hover:text-destructive hover:border-destructive/30 cursor-pointer"
                      title="Stop lecture"
                    >
                      <Square className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Quick Action Buttons */}
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleCopyTranscript}
                      className="h-8 text-xs font-medium gap-1.5 cursor-pointer"
                    >
                      {copiedTranscript ? (
                        <Check className="h-3 w-3 text-emerald-500" />
                      ) : (
                        <Copy className="h-3 w-3" />
                      )}
                      <span className="hidden sm:inline">
                        {copiedTranscript ? "Copied" : "Copy Script"}
                      </span>
                    </Button>
                  </div>
                </div>

                {/* Teleprompter Transcript Preview Drawer */}
                <div className="rounded-xl border border-border/70 bg-muted/20 dark:bg-[#090d18] p-4 text-xs space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-bold text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2">
                    <div className="flex items-center gap-1.5 text-primary">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Live Academic Narration Teleprompter</span>
                    </div>
                    <span className="font-mono text-muted-foreground lowercase">
                      {currentSectionText.split(/\s+/).length} words
                    </span>
                  </div>
                  <p className="font-serif text-[12px] text-foreground/90 leading-relaxed max-h-40 overflow-y-auto whitespace-pre-line pr-1">
                    {currentSectionText}
                  </p>
                </div>
              </div>
            </div>
          )}

          {activeTab === "bibtex" && (
            <div className="w-full max-w-2xl bg-card border border-border rounded-xl p-6 shadow-sm space-y-4">
              <div className="flex items-center justify-between border-b border-border pb-3">
                <div>
                  <h3 className="font-bold text-xs uppercase tracking-wider text-foreground">
                    {t("reader.bibtexTitle")}
                  </h3>
                  <p className="text-[11px] text-muted-foreground">{t("reader.bibtexSub")}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  className="gap-1.5 text-xs"
                  onClick={handleCopyBibtex}
                >
                  {copiedBibtex ? <Check className="h-3.5 w-3.5 text-emerald-500" /> : <Copy className="h-3.5 w-3.5" />}
                  {copiedBibtex ? t("book.copied") : t("book.copyBibtex")}
                </Button>
              </div>
              <pre className="rounded-lg bg-muted/60 p-4 font-mono text-xs text-foreground overflow-x-auto leading-relaxed border border-border/60">
                {bibtexContent}
              </pre>
            </div>
          )}
        </div>

        {/* Docked Research Notebook & Annotations Drawer (Milestone 10) */}
        {activeTab === "reader" && notebookOpen && (
          <aside className="w-full lg:w-80 xl:w-96 border-t lg:border-t-0 lg:border-l border-border/80 bg-card/95 backdrop-blur-md p-4 flex flex-col justify-between shadow-lg shrink-0">
            <div className="space-y-4">
              {/* Notebook Header */}
              <div className="flex items-center justify-between border-b border-border/60 pb-3">
                <div className="flex items-center gap-2">
                  <PenTool className="h-4 w-4 text-primary" />
                  <h3 className="font-bold text-sm text-foreground tracking-tight">{t("reader.notebook")}</h3>
                </div>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 rounded-lg border-border/80 text-muted-foreground hover:text-foreground"
                  onClick={() => setNotebookOpen(false)}
                >
                  <X className="h-4 w-4" />
                </Button>
              </div>

              {/* Notebook Sub-Tabs */}
              <div className="flex items-center rounded-lg border border-border/60 bg-muted/40 p-1 text-xs">
                <button
                  type="button"
                  onClick={() => setNotebookTab("bookmarks")}
                  className={`flex-1 py-1 px-2 rounded-md font-semibold text-center transition-all ${
                    notebookTab === "bookmarks"
                      ? "bg-card text-foreground shadow-2xs font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t("reader.bookmarks")} ({bookmarks.length})
                </button>
                <button
                  type="button"
                  onClick={() => setNotebookTab("notes")}
                  className={`flex-1 py-1 px-2 rounded-md font-semibold text-center transition-all ${
                    notebookTab === "notes"
                      ? "bg-card text-foreground shadow-2xs font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t("reader.notes")} ({notes.length})
                </button>
                <button
                  type="button"
                  onClick={() => setNotebookTab("appearance")}
                  className={`flex-1 py-1 px-2 rounded-md font-semibold text-center transition-all ${
                    notebookTab === "appearance"
                      ? "bg-card text-foreground shadow-2xs font-bold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {t("reader.typography")}
                </button>
              </div>

              {/* Tab 1: Bookmarks List */}
              {notebookTab === "bookmarks" && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                      {t("reader.savedAnchors")}
                    </span>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => setShowAddBookmarkInput(!showAddBookmarkInput)}
                      className="h-8 px-2.5 rounded-lg text-xs border-primary/30 bg-primary/5 text-primary hover:bg-primary/15 gap-1"
                    >
                      <Plus className="h-3 w-3" /> Add for Page {currentPage}
                    </Button>
                  </div>

                  {showAddBookmarkInput && (
                    <div className="p-2.5 rounded-xl border border-primary/20 bg-primary/5 space-y-2">
                      <input
                        type="text"
                        placeholder={`Bookmark label (e.g. Proof on Page ${currentPage})`}
                        value={newBookmarkLabel}
                        onChange={(e) => setNewBookmarkLabel(e.target.value)}
                        className="w-full h-8 text-xs px-2.5 rounded-lg border border-border bg-card text-foreground focus:outline-none focus:ring-1 focus:ring-primary"
                      />
                      <div className="flex justify-end gap-1.5">
                        <Button
                          size="sm"
                          variant="ghost"
                          onClick={() => setShowAddBookmarkInput(false)}
                          className="h-8 px-2.5 rounded-lg text-xs"
                        >
                          Cancel
                        </Button>
                        <Button
                          size="sm"
                          onClick={savePageBookmark}
                          className="h-6 px-2.5 text-[11px] bg-primary text-primary-foreground font-semibold"
                        >
                          Save Anchor
                        </Button>
                      </div>
                    </div>
                  )}

                  {bookmarks.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-6">
                      No bookmarks saved yet. Click &quot;Bookmark Page&quot; on any page to anchor research.
                    </p>
                  ) : (
                    <div className="space-y-2 max-h-[340px] overflow-y-auto pr-1">
                      {bookmarks.map((bm) => (
                        <div
                          key={bm.id}
                          onClick={() => goToPage(bm.page)}
                          className={`p-2.5 rounded-xl border text-xs cursor-pointer transition-all flex items-center justify-between group ${
                            bm.page === currentPage
                              ? "border-primary bg-primary/5 shadow-2xs"
                              : "border-border/70 hover:border-primary/40 bg-card"
                          }`}
                        >
                          <div className="space-y-0.5">
                            <div className="flex items-center gap-1.5">
                              <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono font-bold text-primary border-primary/30">
                                P. {bm.page}
                              </Badge>
                              <span className="font-semibold text-foreground truncate max-w-[170px]">
                                {bm.label}
                              </span>
                            </div>
                            <p className="text-[10px] text-muted-foreground">{bm.timestamp}</p>
                          </div>
                          <div className="flex items-center gap-1">
                            <span className="text-[10px] text-primary font-bold opacity-0 group-hover:opacity-100 transition-opacity">
                              {t("reader.jump")}
                            </span>
                            <button
                              type="button"
                              onClick={(e) => deleteBookmark(bm.id, e)}
                              className="p-1 text-muted-foreground hover:text-destructive transition-colors opacity-0 group-hover:opacity-100"
                              title="Delete bookmark"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* Tab 2: Research Marginalia & Notes */}
              {notebookTab === "notes" && (
                <div className="space-y-3">
                  <form onSubmit={handleAddNote} className="space-y-2">
                    <div className="flex items-center justify-between text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                      <span>Annotate Page {currentPage}</span>
                      <span className="text-primary font-mono">P. {currentPage}</span>
                    </div>
                    <textarea
                      rows={3}
                      value={newNoteText}
                      onChange={(e) => setNewNoteText(e.target.value)}
                      placeholder="Add scholarly note, citation cross-reference, or methodology thesis..."
                      className="w-full text-xs p-2.5 rounded-xl border border-border bg-muted/30 text-foreground resize-none focus:outline-none focus:ring-1 focus:ring-primary"
                    />
                    <div className="flex justify-end">
                      <Button
                        type="submit"
                        size="sm"
                        disabled={!newNoteText.trim()}
                        className="h-7 text-xs font-semibold bg-primary text-primary-foreground gap-1"
                      >
                        <Plus className="h-3 w-3" /> {t("reader.saveNote")}
                      </Button>
                    </div>
                  </form>

                  <div className="border-t border-border/60 pt-2 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                        {t("reader.savedNotes")} ({notes.length})
                      </span>
                      {notes.length > 0 && (
                        <button
                          type="button"
                          onClick={handleExportNotesMarkdown}
                          className="flex items-center gap-1 text-[11px] text-primary hover:underline font-medium"
                        >
                          <FileDown className="h-3 w-3" /> Export .md
                        </button>
                      )}
                    </div>

                    {notes.length === 0 ? (
                      <p className="text-xs text-muted-foreground text-center py-4">
                        {t("reader.noNotes")}
                      </p>
                    ) : (
                      <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
                        {notes.map((note) => (
                          <div
                            key={note.id}
                            className="p-2.5 rounded-xl border border-border/70 bg-card space-y-1.5 text-xs relative group"
                          >
                            <div className="flex items-center justify-between">
                              <Badge
                                variant="outline"
                                onClick={() => goToPage(note.page)}
                                className="cursor-pointer text-[10px] py-0 px-1.5 font-mono text-primary border-primary/30 hover:bg-primary/10"
                                title="Click to jump to this page"
                              >
                                Page {note.page}
                              </Badge>
                              <div className="flex items-center gap-2 text-[10px] text-muted-foreground">
                                <span>{note.timestamp}</span>
                                <button
                                  type="button"
                                  onClick={() => deleteNote(note.id)}
                                  className="text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity"
                                  title="Delete note"
                                >
                                  <Trash2 className="h-3 w-3" />
                                </button>
                              </div>
                            </div>
                            <p className="text-foreground/90 leading-relaxed font-serif text-[11.5px] bg-muted/20 p-2 rounded-lg">
                              {note.text}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Tab 3: Typography & Reading Comfort */}
              {notebookTab === "appearance" && (
                <div className="space-y-4 text-xs">
                  {/* Font Family Selector */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-foreground">{t("reader.typeface")}</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={fontFamily === "serif" ? "default" : "outline"}
                        className="h-8 text-xs font-serif"
                        onClick={() => setFontFamily("serif")}
                      >
                        {t("reader.academic")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={fontFamily === "sans" ? "default" : "outline"}
                        className="h-8 text-xs font-sans"
                        onClick={() => setFontFamily("sans")}
                      >
                        {t("reader.modern")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={fontFamily === "mono" ? "default" : "outline"}
                        className="h-8 text-xs font-mono"
                        onClick={() => setFontFamily("mono")}
                      >
                        {t("reader.technical")}
                      </Button>
                    </div>
                  </div>

                  {/* Line Spacing */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-foreground">{t("reader.lineHeight")}</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={lineSpacing === "normal" ? "default" : "outline"}
                        className="h-8 text-xs"
                        onClick={() => setLineSpacing("normal")}
                      >
                        {t("reader.compact")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={lineSpacing === "relaxed" ? "default" : "outline"}
                        className="h-8 text-xs"
                        onClick={() => setLineSpacing("relaxed")}
                      >
                        {t("reader.balanced")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={lineSpacing === "loose" ? "default" : "outline"}
                        className="h-8 text-xs"
                        onClick={() => setLineSpacing("loose")}
                      >
                        {t("reader.editorial")}
                      </Button>
                    </div>
                  </div>

                  {/* Paper Tone in Appearance */}
                  <div className="space-y-1.5">
                    <label className="font-bold text-foreground">{t("reader.bgTone")}</label>
                    <div className="grid grid-cols-3 gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant={paperTheme === "paper" ? "default" : "outline"}
                        className="h-8 text-xs"
                        onClick={() => setPaperTheme("paper")}
                      >
                        {t("reader.pureWhite")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={paperTheme === "parchment" ? "default" : "outline"}
                        className="h-8 text-xs bg-[#FAF7F2] text-[#27272A] border-amber-200"
                        onClick={() => setPaperTheme("parchment")}
                      >
                        {t("reader.parchment")}
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant={paperTheme === "midnight" ? "default" : "outline"}
                        className="h-8 text-xs bg-[#090D16] text-[#F8FAFC] border-slate-700"
                        onClick={() => setPaperTheme("midnight")}
                      >
                        {t("reader.midnight")}
                      </Button>
                    </div>
                  </div>
                </div>
              )}
            </div>

            {/* Bottom Export Actions */}
            <div className="pt-3 border-t border-border/60">
              <Button
                variant="outline"
                size="sm"
                onClick={handleExportNotesMarkdown}
                className="w-full text-xs font-semibold gap-1.5"
              >
                <FileDown className="h-3.5 w-3.5" /> {t("reader.exportAllNotes")}
              </Button>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
