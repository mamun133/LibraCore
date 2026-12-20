import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

/**
 * Standard Shadcn UI utility function combining clsx with tailwind-merge
 */
export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

/**
 * Format bytes into human-readable file size (KB, MB, GB)
 */
export function formatBytes(bytes: number, decimals: number = 2): string {
  if (!+bytes) return "0 Bytes";
  const k = 1024;
  const dm = decimals < 0 ? 0 : decimals;
  const sizes = ["Bytes", "KB", "MB", "GB", "TB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${parseFloat((bytes / Math.pow(k, i)).toFixed(dm))} ${sizes[i]}`;
}

/**
 * Format seconds into mm:ss or hh:mm:ss for audio playback
 */
export function formatDuration(seconds?: number | null): string {
  if (!seconds || seconds < 0 || !Number.isFinite(seconds)) return "0:00";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = Math.floor(seconds % 60);
  if (h > 0) {
    return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
  }
  return `${m}:${s.toString().padStart(2, "0")}`;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Validate whether a string is a standard RFC 4122 UUID
 */
export function isUuid(id?: string | null): boolean {
  return Boolean(id && UUID_REGEX.test(id));
}

export const DEFAULT_BOOK_COVER =
  "data:image/svg+xml;utf8,%3Csvg xmlns='http://www.w3.org/2000/svg' width='400' height='600' viewBox='0 0 400 600'%3E%3Cdefs%3E%3ClinearGradient id='g' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%231e293b'/%3E%3Cstop offset='100%25' stop-color='%230f172a'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='400' height='600' fill='url(%23g)'/%3E%3Crect x='24' y='24' width='352' height='552' rx='10' fill='none' stroke='%23475569' stroke-width='2' stroke-opacity='0.5'/%3E%3Cpath d='M160 250h80v100h-80z' fill='none' stroke='%2394a3b8' stroke-width='4' stroke-linejoin='round'/%3E%3Cpath d='M200 250v100' stroke='%2394a3b8' stroke-width='3'/%3E%3C/svg%3E";

/**
 * Safely extract primary book cover URL, whether stored as single URL or JSON array of images
 */
export function getCoverUrl(
  coverUrl?: string | null,
  fallback: string = DEFAULT_BOOK_COVER
): string {
  if (!coverUrl || !coverUrl.trim()) return fallback;
  const trimmed = coverUrl.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const firstValid = parsed.find(
          (item): item is string => typeof item === "string" && item.trim().length > 0
        );
        return firstValid ? firstValid.trim() : fallback;
      }
    } catch {
      // not JSON array, return string
    }
  }
  return trimmed || fallback;
}

/**
 * Safely return all images (primary cover + all preview pages) from cover_url field
 */
export function getAllCoverImages(
  coverUrl?: string | null,
  fallback: string = DEFAULT_BOOK_COVER
): string[] {
  if (!coverUrl || !coverUrl.trim()) return [fallback];
  const trimmed = coverUrl.trim();
  if (trimmed.startsWith("[")) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter(
          (item): item is string => typeof item === "string" && item.trim().length > 0
        );
        if (valid.length > 0) return valid;
        return [fallback];
      }
    } catch {
      // not JSON array
    }
  }
  return [trimmed || fallback];
}

