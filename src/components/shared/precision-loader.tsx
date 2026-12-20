"use client";

import { Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

export interface PrecisionCenteredLoaderProps {
  label?: string;
  className?: string;
  size?: "sm" | "md" | "lg";
  /** Use fullScreen for page-level loaders (fixed inset-0 overlay) */
  fullScreen?: boolean;
}

export function PrecisionCenteredLoader({
  label,
  className,
  size = "md",
  fullScreen = false,
}: PrecisionCenteredLoaderProps) {
  const iconSizeClass = {
    sm: "h-6 w-6",
    md: "h-8 w-8",
    lg: "h-10 w-10",
  }[size];

  if (fullScreen) {
    return (
      <div
        role="status"
        aria-live="polite"
        aria-busy="true"
        className={cn(
          "fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-background text-center px-4 animate-in fade-in duration-200",
          className
        )}
      >
        <Loader2 className={cn("animate-spin text-primary", iconSizeClass)} />
        {label && (
          <p className="text-xs text-muted-foreground font-mono tracking-tight select-none">
            {label}
          </p>
        )}
        <span className="sr-only">{label || "Loading content, please wait..."}</span>
      </div>
    );
  }

  return (
    <div
      role="status"
      aria-live="polite"
      aria-busy="true"
      className={cn(
        "flex-1 flex w-full flex-col items-center justify-center gap-4 text-center px-4 py-16 animate-in fade-in duration-300",
        className
      )}
    >
      <Loader2 className={cn("animate-spin text-primary", iconSizeClass)} />
      {label && (
        <p className="text-xs text-muted-foreground font-mono tracking-tight select-none">
          {label}
        </p>
      )}
      <span className="sr-only">{label || "Loading content, please wait..."}</span>
    </div>
  );
}

