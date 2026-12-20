"use client";

import React, { useEffect, useRef, useState, useCallback } from "react";
import * as pdfjsLib from "pdfjs-dist";
import type { PDFDocumentProxy, PDFPageProxy, RenderTask } from "pdfjs-dist";
import { motion, AnimatePresence } from "framer-motion";
import {
  Loader2,
  RotateCw,
  Columns,
  Scroll,
  AlertCircle,
  BookOpen,
  LayoutGrid,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { PrecisionCenteredLoader } from "@/components/shared/precision-loader";
import { useLanguage } from "@/lib/i18n";
import { cn } from "@/lib/utils";

// Configure PDF.js worker
if (typeof window !== "undefined" && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = `https://cdnjs.cloudflare.com/ajax/libs/pdf.js/${pdfjsLib.version}/pdf.worker.min.js`;
}

interface PdfCanvasViewerProps {
  fileUrl: string;
  currentPage: number;
  zoomLevel: number;
  paperTheme?: "paper" | "parchment" | "midnight";
  pageDirection?: number;
  onPageChange?: (page: number) => void;
  onTotalPagesLoaded?: (totalPages: number) => void;
  onSwitchToManuscript?: () => void;
}

interface SingleCanvasPageProps {
  doc: PDFDocumentProxy;
  pageNumber: number;
  zoomLevel: number;
  rotation: number;
  paperTheme: "paper" | "parchment" | "midnight";
  onRenderStateChange?: (rendering: boolean) => void;
}

function SingleCanvasPage({
  doc,
  pageNumber,
  zoomLevel,
  rotation,
  paperTheme,
  onRenderStateChange,
}: SingleCanvasPageProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    let isCancelled = false;
    let renderTask: RenderTask | null = null;

    async function render() {
      if (!canvasRef.current) return;
      onRenderStateChange?.(true);

      try {
        const page: PDFPageProxy = await doc.getPage(pageNumber);
        if (isCancelled || !canvasRef.current) return;

        const canvas = canvasRef.current;
        const context = canvas.getContext("2d", { alpha: false });
        if (!context) return;

        const baseScale = (zoomLevel / 100) * 1.35;
        const viewport = page.getViewport({ scale: baseScale, rotation });
        const pixelRatio = window.devicePixelRatio || 1;

        canvas.width = Math.floor(viewport.width * pixelRatio);
        canvas.height = Math.floor(viewport.height * pixelRatio);
        canvas.style.width = `${Math.floor(viewport.width)}px`;
        canvas.style.height = `${Math.floor(viewport.height)}px`;

        context.save();
        context.scale(pixelRatio, pixelRatio);

        context.fillStyle = paperTheme === "midnight" ? "#090D16" : "#ffffff";
        context.fillRect(0, 0, viewport.width, viewport.height);

        renderTask = page.render({
          canvasContext: context,
          viewport: viewport,
        });

        await renderTask.promise;
        context.restore();
      } catch (err: any) {
        if (err?.name !== "RenderingCancelledException") {
          console.error("[PDF Render Page Error]:", err);
        }
      } finally {
        if (!isCancelled) {
          onRenderStateChange?.(false);
        }
      }
    }

    render();

    return () => {
      isCancelled = true;
      if (renderTask) {
        try {
          renderTask.cancel();
        } catch {
          // ignore cancel exception
        }
      }
    };
  }, [doc, pageNumber, zoomLevel, rotation, paperTheme, onRenderStateChange]);

  return <canvas ref={canvasRef} className="block max-w-full" />;
}

interface ContinuousPageItemProps {
  doc: PDFDocumentProxy;
  pageNumber: number;
  totalPages: number;
  zoomLevel: number;
  rotation: number;
  paperTheme: "paper" | "parchment" | "midnight";
}

const ContinuousPageItem = React.memo(function ContinuousPageItem({
  doc,
  pageNumber,
  totalPages,
  zoomLevel,
  rotation,
  paperTheme,
}: ContinuousPageItemProps) {
  const itemCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isRendered, setIsRendered] = useState(false);

  useEffect(() => {
    let isSubCancelled = false;
    let subRenderTask: RenderTask | null = null;

    async function renderPage() {
      try {
        const p = await doc.getPage(pageNumber);
        if (isSubCancelled || !itemCanvasRef.current) return;

        const canvas = itemCanvasRef.current;
        const ctx = canvas.getContext("2d", { alpha: false });
        if (!ctx) return;

        const baseScale = (zoomLevel / 100) * 1.35;
        const vp = p.getViewport({ scale: baseScale, rotation });
        const pixelRatio = window.devicePixelRatio || 1;

        canvas.width = Math.floor(vp.width * pixelRatio);
        canvas.height = Math.floor(vp.height * pixelRatio);
        canvas.style.width = `${Math.floor(vp.width)}px`;
        canvas.style.height = `${Math.floor(vp.height)}px`;

        ctx.save();
        ctx.scale(pixelRatio, pixelRatio);
        ctx.fillStyle = paperTheme === "midnight" ? "#121620" : "#ffffff";
        ctx.fillRect(0, 0, vp.width, vp.height);

        subRenderTask = p.render({ canvasContext: ctx, viewport: vp });
        await subRenderTask.promise;
        if (!isSubCancelled) {
          ctx.restore();
          setIsRendered(true);
        }
      } catch (e: any) {
        if (e?.name !== "RenderingCancelledException") {
          console.warn(`[PDF Continuous Page ${pageNumber} render error]:`, e);
        }
      }
    }

    renderPage();

    return () => {
      isSubCancelled = true;
      if (subRenderTask) {
        try {
          subRenderTask.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [doc, pageNumber, zoomLevel, rotation, paperTheme]);

  return (
    <div className="flex flex-col items-center my-3 relative group w-full">
      <div className="mb-2 text-[10px] font-mono uppercase text-muted-foreground tracking-wider flex items-center gap-2">
        <span>Page {pageNumber} of {totalPages}</span>
      </div>
      <div
        className={cn(
          "rounded-xl overflow-hidden shadow-md border transition-all relative",
          paperTheme === "parchment"
            ? "border-amber-200/50 shadow-amber-900/5 bg-[#faf6ee]"
            : paperTheme === "midnight"
            ? "border-[#222A3A] shadow-2xl bg-[#090D16]"
            : "border-border/80 shadow-black/5 bg-white"
        )}
        style={
          paperTheme === "midnight"
            ? { filter: "invert(0.9) hue-rotate(180deg) brightness(0.95)" }
            : undefined
        }
      >
        {!isRendered && (
          <div className="w-[600px] max-w-[90vw] aspect-[1/1.35] flex items-center justify-center bg-muted/30 animate-pulse">
            <span className="text-xs font-mono text-muted-foreground">Streaming Page {pageNumber}...</span>
          </div>
        )}
        <canvas
          ref={itemCanvasRef}
          className={cn("block max-w-full", !isRendered && "hidden")}
        />
      </div>
    </div>
  );
});

export function PdfCanvasViewer({
  fileUrl,
  currentPage,
  zoomLevel,
  paperTheme = "paper",
  pageDirection,
  onPageChange,
  onTotalPagesLoaded,
  onSwitchToManuscript,
}: PdfCanvasViewerProps) {
  const { t } = useLanguage();
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null);
  const [numPages, setNumPages] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [rendering, setRendering] = useState<boolean>(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"single" | "continuous">("single");
  const [showThumbnails, setShowThumbnails] = useState<boolean>(false);
  const [rotation, setRotation] = useState<number>(0);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const pageRefs = useRef<Map<number, HTMLDivElement>>(new Map());
  const thumbnailRefs = useRef<Map<number, HTMLButtonElement>>(new Map());
  const isProgrammaticScrollRef = useRef<boolean>(false);
  const scrollTimeoutRef = useRef<NodeJS.Timeout | null>(null);

  // Direction tracking for 3D page flip
  const prevPageRef = useRef(currentPage);
  const internalDirection = currentPage >= prevPageRef.current ? 1 : -1;
  const effectiveDirection = pageDirection !== undefined ? pageDirection : internalDirection;

  useEffect(() => {
    prevPageRef.current = currentPage;
  }, [currentPage]);

  // Derive usable URL (proxy remote URLs to bypass CORS)
  const resolvedPdfUrl = useCallback(() => {
    if (!fileUrl) return null;
    if (fileUrl.startsWith("http://") || fileUrl.startsWith("https://")) {
      return `/api/pdf/proxy?url=${encodeURIComponent(fileUrl)}`;
    }
    return fileUrl;
  }, [fileUrl]);

  // Load PDF Document
  useEffect(() => {
    let isCancelled = false;
    setLoading(true);
    setLoadError(null);

    const targetUrl = resolvedPdfUrl();
    if (!targetUrl) {
      setLoadError("No binary PDF file attached for this monograph. The Typeset Manuscript and Structured Markdown views remain accessible.");
      setLoading(false);
      return;
    }

    const loadingTask = pdfjsLib.getDocument({
      url: targetUrl,
      withCredentials: false,
    });

    loadingTask.promise
      .then((loadedDoc) => {
        if (isCancelled) return;
        setDoc(loadedDoc);
        setNumPages(loadedDoc.numPages);
        if (onTotalPagesLoaded) {
          onTotalPagesLoaded(loadedDoc.numPages);
        }
        setLoading(false);
      })
      .catch((err) => {
        if (isCancelled) return;
        console.warn("[PDF.js Primary Load Warning]:", err);
        setLoadError(
          "Unable to stream binary PDF file directly. You can inspect the manuscript via Typeset Manuscript or Structured Markdown."
        );
        setLoading(false);
      });

    return () => {
      isCancelled = true;
      loadingTask.destroy();
    };
  }, [resolvedPdfUrl, onTotalPagesLoaded]);

  // Handle Page Selection (from thumbnail click or external navigation)
  const handlePageSelect = useCallback((targetPage: number) => {
    if (targetPage < 1 || (numPages > 0 && targetPage > numPages)) return;

    onPageChange?.(targetPage);

    if (viewMode === "single") {
      if (containerRef.current) {
        containerRef.current.scrollTop = 0;
        containerRef.current.scrollLeft = 0;
      }
    } else {
      const pageEl = pageRefs.current.get(targetPage);
      if (pageEl && containerRef.current) {
        isProgrammaticScrollRef.current = true;
        const targetOffsetTop = pageEl.offsetTop;
        containerRef.current.scrollTo({
          top: Math.max(0, targetOffsetTop - 16),
          behavior: "smooth",
        });

        if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
        scrollTimeoutRef.current = setTimeout(() => {
          isProgrammaticScrollRef.current = false;
        }, 800);
      }
    }
  }, [viewMode, numPages, onPageChange]);

  // Switch View Mode (Single vs Scroll)
  const handleSwitchViewMode = useCallback((mode: "single" | "continuous") => {
    if (mode === viewMode) return;
    setViewMode(mode);

    if (mode === "continuous") {
      // In continuous mode, ensure we start at page 1 or scroll smoothly to currentPage
      requestAnimationFrame(() => {
        const target = currentPage || 1;
        if (target <= 1) {
          if (containerRef.current) {
            containerRef.current.scrollTop = 0;
          }
        } else {
          const el = pageRefs.current.get(target);
          if (el && containerRef.current) {
            isProgrammaticScrollRef.current = true;
            containerRef.current.scrollTo({
              top: Math.max(0, el.offsetTop - 16),
              behavior: "auto",
            });
            setTimeout(() => {
              isProgrammaticScrollRef.current = false;
            }, 300);
          }
        }
      });
    } else {
      // Single page mode: reset viewport scroll so page is cleanly framed
      if (containerRef.current) {
        containerRef.current.scrollTop = 0;
        containerRef.current.scrollLeft = 0;
      }
    }
  }, [viewMode, currentPage]);

  // Continuous Scroll Sync: detect which page is currently in view and update currentPage
  const handleScroll = useCallback(() => {
    if (isProgrammaticScrollRef.current || viewMode !== "continuous" || !containerRef.current) {
      return;
    }

    const container = containerRef.current;
    const currentScrollTop = container.scrollTop;
    const triggerPoint = currentScrollTop + 140; // Reading focus point below header

    let activePage = currentPage;
    let minDistance = Infinity;

    for (const [pageNum, el] of pageRefs.current.entries()) {
      if (!el) continue;
      const top = el.offsetTop;
      const bottom = top + el.offsetHeight;

      if (triggerPoint >= top && triggerPoint <= bottom) {
        activePage = pageNum;
        break;
      }

      const dist = Math.abs(top - triggerPoint);
      if (dist < minDistance) {
        minDistance = dist;
        activePage = pageNum;
      }
    }

    if (activePage !== currentPage && activePage >= 1 && activePage <= numPages) {
      onPageChange?.(activePage);
    }
  }, [viewMode, currentPage, numPages, onPageChange]);

  // Attach continuous scroll listener via requestAnimationFrame
  useEffect(() => {
    const container = containerRef.current;
    if (!container || viewMode !== "continuous") return;

    let frameId: number | null = null;
    const onScroll = () => {
      if (frameId !== null) return;
      frameId = requestAnimationFrame(() => {
        handleScroll();
        frameId = null;
      });
    };

    container.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      container.removeEventListener("scroll", onScroll);
      if (frameId !== null) cancelAnimationFrame(frameId);
      if (scrollTimeoutRef.current) clearTimeout(scrollTimeoutRef.current);
    };
  }, [viewMode, handleScroll]);

  // Ensure active thumbnail is scrolled into view in drawer
  useEffect(() => {
    if (!showThumbnails) return;
    const thumbEl = thumbnailRefs.current.get(currentPage);
    if (thumbEl) {
      thumbEl.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [currentPage, showThumbnails]);

  // Ensure continuous scroll view initializes at page 1 on first load
  useEffect(() => {
    if (doc && viewMode === "continuous" && containerRef.current && currentPage <= 1) {
      containerRef.current.scrollTop = 0;
    }
  }, [doc, viewMode, currentPage]);

  // Thumbnail Navigation Generator
  const thumbnails = Array.from({ length: numPages || 0 }, (_, i) => i + 1);

  if (loading) {
    return (
      <PrecisionCenteredLoader
        label={t("reader.streamingPdf")}
        className="min-h-[460px] py-12"
        size="lg"
      />
    );
  }

  if (loadError) {
    return (
      <div className="flex flex-col items-center justify-center p-8 space-y-4 min-h-[440px] text-center max-w-md mx-auto">
        <div className="p-3 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400">
          <AlertCircle className="h-8 w-8" />
        </div>
        <div className="space-y-1">
          <h3 className="font-bold text-foreground text-base">{t("reader.pdfUnavailable")}</h3>
          <p className="text-xs text-muted-foreground leading-relaxed">{loadError}</p>
        </div>
        {onSwitchToManuscript && (
          <Button
            type="button"
            variant="default"
            size="sm"
            onClick={onSwitchToManuscript}
            className="gap-2 text-xs font-semibold"
          >
            <BookOpen className="h-4 w-4" />
            {t("reader.switchToManuscript")}
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="relative flex flex-col w-full h-full min-h-[600px]">
      {/* Canvas Streamer Sub-Toolbar */}
      <div className="flex flex-wrap items-center justify-between border-b border-border/70 bg-card/70 px-3 sm:px-4 py-2 gap-2 text-xs">
        {/* Left: View Mode Toggle & Thumbnail Sidebar Toggle */}
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant={showThumbnails ? "secondary" : "outline"}
            size="sm"
            onClick={() => setShowThumbnails(!showThumbnails)}
            className="h-7 px-2.5 text-xs gap-1.5 font-medium"
            title="Toggle Page Navigation Drawer"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{t("reader.thumbnails")}</span>
            <Badge variant="outline" className="text-[10px] h-4 px-1 py-0 font-mono">
              {numPages}
            </Badge>
          </Button>

          <div className="flex items-center rounded-lg border border-border/70 bg-muted/40 p-0.5 text-[11px]">
            <button
              type="button"
              onClick={() => handleSwitchViewMode("single")}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded-md transition-all cursor-pointer",
                viewMode === "single"
                  ? "bg-card text-foreground font-semibold shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title={t("reader.single")}
            >
              <Columns className="h-3 w-3" />
              <span>{t("reader.single")}</span>
            </button>
            <button
              type="button"
              onClick={() => handleSwitchViewMode("continuous")}
              className={cn(
                "flex items-center gap-1 px-2 py-0.5 rounded-md transition-all cursor-pointer",
                viewMode === "continuous"
                  ? "bg-card text-foreground font-semibold shadow-2xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
              title={t("reader.scroll")}
            >
              <Scroll className="h-3 w-3" />
              <span>{t("reader.scroll")}</span>
            </button>
          </div>
        </div>

        {/* Right: Rotation & Rendering Status */}
        <div className="flex items-center gap-1.5">
          {rendering && (
            <div className="flex items-center gap-1 text-[11px] font-mono text-muted-foreground mr-1">
              <Loader2 className="h-3 w-3 animate-spin text-primary" />
              <span className="hidden sm:inline">{t("reader.rendering")}</span>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            size="icon"
            className="h-7 w-7 rounded-md cursor-pointer"
            onClick={() => setRotation((r) => (r + 90) % 360)}
            title="Rotate 90 degrees clockwise"
          >
            <RotateCw className="h-3.5 w-3.5" />
          </Button>

          <Badge className="bg-primary/10 text-primary border-primary/20 text-[10px] font-mono py-0.5 px-2">
            {t("reader.streamerActive")}
          </Badge>
        </div>
      </div>

      {/* Main Content Area: Left Thumbnail Drawer + Canvas Center */}
      <div className="flex flex-1 w-full overflow-hidden relative min-h-[580px] h-[760px] max-h-[85vh]">
        {/* Collapsible Left Thumbnail Jump Drawer */}
        {showThumbnails && (
          <aside className="w-36 sm:w-44 border-r border-border/70 bg-card/50 overflow-y-auto p-2 space-y-2 shrink-0 animate-in slide-in-from-left-2 duration-200 h-full">
            <div className="text-[10px] font-mono font-bold uppercase text-muted-foreground px-1 pb-1 border-b border-border/50 sticky top-0 bg-card/90 backdrop-blur-xs z-10">
              {t("reader.pages")} ({numPages})
            </div>
            <div className="grid grid-cols-1 gap-1.5">
              {thumbnails.map((p) => (
                <button
                  key={p}
                  type="button"
                  ref={(el) => {
                    if (el) thumbnailRefs.current.set(p, el);
                    else thumbnailRefs.current.delete(p);
                  }}
                  onClick={() => handlePageSelect(p)}
                  className={cn(
                    "flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs font-mono transition-all text-left cursor-pointer",
                    currentPage === p
                      ? "bg-primary text-primary-foreground font-bold shadow-2xs"
                      : "hover:bg-muted/60 text-muted-foreground hover:text-foreground border border-border/40"
                  )}
                >
                  <span>{t("reader.page")} {p}</span>
                  {currentPage === p && <span className="text-[10px]">●</span>}
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Canvas Display Viewport */}
        <div
          ref={containerRef}
          className={cn(
            "flex-1 overflow-x-auto p-3 sm:p-6 bg-muted/20 flex flex-col items-center",
            viewMode === "continuous"
              ? "overflow-y-auto justify-start scroll-smooth"
              : "overflow-y-auto justify-start"
          )}
        >
          {viewMode === "single" ? (
            /* Single Page View with 3D Book Page-Flip */
            <div
              style={{ perspective: 1200 }}
              className="min-h-full flex flex-col items-center justify-center transition-all py-2 w-full my-auto"
            >
              <AnimatePresence mode="wait" custom={effectiveDirection}>
                <motion.div
                  key={currentPage}
                  custom={effectiveDirection}
                  initial={{
                    opacity: 0,
                    rotateY: effectiveDirection > 0 ? 20 : -20,
                    transformOrigin: effectiveDirection > 0 ? "left center" : "right center",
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
                    rotateY: effectiveDirection > 0 ? -20 : 20,
                    transformOrigin: effectiveDirection > 0 ? "left center" : "right center",
                    transition: { duration: 0.16 },
                  }}
                  className={cn(
                    "rounded-2xl overflow-hidden shadow-xl border transition-colors duration-200 transform-gpu relative",
                    paperTheme === "parchment"
                      ? "border-amber-200/50 shadow-amber-900/10 bg-[#faf6ee]"
                      : paperTheme === "midnight"
                      ? "border-[#222A3A] shadow-2xl bg-[#090D16]"
                      : "border-border/80 shadow-black/10 bg-white"
                  )}
                  style={{
                    transformStyle: "preserve-3d",
                    ...(paperTheme === "midnight"
                      ? { filter: "invert(0.9) hue-rotate(180deg) brightness(0.95)" }
                      : {}),
                  }}
                >
                  {/* Subtle Book Spine crease on active reading canvas */}
                  <div className="absolute left-0 inset-y-0 w-3 bg-gradient-to-r from-black/15 via-black/5 to-transparent pointer-events-none z-10" />
                  <div className="absolute right-0 inset-y-0 w-2 bg-gradient-to-l from-black/10 to-transparent pointer-events-none z-10" />

                  {doc && (
                    <SingleCanvasPage
                      doc={doc}
                      pageNumber={currentPage}
                      zoomLevel={zoomLevel}
                      rotation={rotation}
                      paperTheme={paperTheme}
                      onRenderStateChange={setRendering}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          ) : (
            /* Continuous Vertical Stream */
            <div className="flex flex-col items-center w-full py-2 space-y-6 justify-start">
              {doc &&
                thumbnails.map((p) => (
                  <div
                    key={p}
                    ref={(el) => {
                      if (el) pageRefs.current.set(p, el);
                      else pageRefs.current.delete(p);
                    }}
                    id={`pdf-page-${p}`}
                    data-page-number={p}
                    className="w-full flex justify-center"
                  >
                    <ContinuousPageItem
                      doc={doc}
                      pageNumber={p}
                      totalPages={numPages}
                      zoomLevel={zoomLevel}
                      rotation={rotation}
                      paperTheme={paperTheme}
                    />
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
