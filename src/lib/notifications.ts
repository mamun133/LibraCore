import { supabase } from "@/integrations/supabase/client";
import { isUuid } from "@/lib/utils";

export interface NotificationItem {
  id: string;
  user_id?: string;
  title: string;
  description: string;
  timestamp: string;
  type: "academic" | "system" | "ai";
  href: string;
  read: boolean;
}

export const NOTIFICATIONS_STORAGE_KEY = "librisai_notifications_state";
export const NOTIFICATIONS_EVENT_NAME = "libracore-new-notification";

export function formatNotificationTime(isoOrText: string): string {
  const ms = new Date(isoOrText).getTime();
  if (Number.isNaN(ms)) return isoOrText;
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return "Just now";
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ms).toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });
}

export function formatNotificationFullDate(isoOrText: string): string {
  const ms = new Date(isoOrText).getTime();
  if (Number.isNaN(ms)) return isoOrText;
  return new Date(ms).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function getStoredNotifications(): NotificationItem[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(NOTIFICATIONS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed;
      }
    }
  } catch (err) {
    console.warn("Could not read notifications from storage:", err);
  }

  return [];
}

export function saveStoredNotifications(items: NotificationItem[]): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify(items.slice(0, 60)));
  } catch (err) {
    console.warn("Could not persist notifications to storage:", err);
  }
}

export function mapDbNotificationRow(row: any): NotificationItem {
  return {
    id: row.id,
    user_id: row.user_id,
    title: row.title || "Library Notice",
    description: row.description || "",
    timestamp: row.created_at || new Date().toISOString(),
    type: (row.type || "academic") as "academic" | "system" | "ai",
    href: row.href || "/dashboard",
    read: Boolean(row.read),
  };
}

export async function fetchUserNotifications(userId: string): Promise<NotificationItem[]> {
  try {
    const { data, error } = await (supabase.from("notifications") as any)
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (!error && Array.isArray(data)) {
      const mapped = data.map(mapDbNotificationRow);
      saveStoredNotifications(mapped);
      return mapped;
    }
  } catch {}

  return getStoredNotifications();
}

/**
 * Send a persistent notification to any user (own user OR member notified by Admin).
 */
export async function createUserNotification(input: {
  userId: string;
  title: string;
  description: string;
  type?: "academic" | "system" | "ai";
  href?: string;
}): Promise<NotificationItem | null> {
  try {
    const { data, error } = await (supabase.from("notifications") as any)
      .insert({
        user_id: input.userId,
        title: input.title,
        description: input.description,
        type: input.type || "academic",
        href: input.href || "/dashboard",
        read: false,
      })
      .select("*")
      .single();

    if (!error && data) {
      return mapDbNotificationRow(data);
    }
  } catch {}

  return null;
}

/**
 * Add a notification for the currently signed-in user (persists to Supabase + local cache).
 */
export function addNotification(input: {
  title: string;
  description: string;
  type?: "academic" | "system" | "ai";
  href?: string;
}): NotificationItem | null {
  if (typeof window === "undefined") return null;

  try {
    const current = getStoredNotifications();
    const newNotif: NotificationItem = {
      id: `dispatch-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title,
      description: input.description,
      timestamp: new Date().toISOString(),
      type: input.type || "academic",
      href: input.href || "/dashboard",
      read: false,
    };

    const updated = [newNotif, ...current.filter((n) => n.id !== newNotif.id)].slice(0, 60);
    saveStoredNotifications(updated);

    window.dispatchEvent(
      new CustomEvent(NOTIFICATIONS_EVENT_NAME, {
        detail: newNotif,
      })
    );

    // Best-effort async sync to Supabase for the active authenticated user,
    // replacing the temporary local ID with the real DB UUID to prevent duplicates
    supabase.auth
      .getUser()
      .then(async ({ data }) => {
        if (!data?.user?.id) return null;
        const persisted = await createUserNotification({
          userId: data.user.id,
          title: input.title,
          description: input.description,
          type: input.type,
          href: input.href,
        });
        if (persisted) {
          const latest = getStoredNotifications();
          const withoutTempAndDup = latest.filter(
            (n) => n.id !== newNotif.id && n.id !== persisted.id
          );
          const merged = [persisted, ...withoutTempAndDup].slice(0, 60);
          saveStoredNotifications(merged);
          window.dispatchEvent(new CustomEvent(NOTIFICATIONS_EVENT_NAME));
        }
        return persisted;
      })
      .catch(() => {});

    return newNotif;
  } catch (err) {
    console.warn("Could not add notification:", err);
    return null;
  }
}

export function markNotificationAsRead(id: string): void {
  const current = getStoredNotifications();
  const updated = current.map((item) => (item.id === id ? { ...item, read: true } : item));
  saveStoredNotifications(updated);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_EVENT_NAME));
  }
  if (isUuid(id)) {
    (supabase.from("notifications") as any)
      .update({ read: true })
      .eq("id", id)
      .then(() => {})
      .catch(() => {});
  }
}

export function markAllNotificationsAsRead(userId?: string): void {
  const current = getStoredNotifications();
  const updated = current.map((item) => ({ ...item, read: true }));
  saveStoredNotifications(updated);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_EVENT_NAME));
  }
  if (userId) {
    (supabase.from("notifications") as any)
      .update({ read: true })
      .eq("user_id", userId)
      .eq("read", false)
      .then(() => {})
      .catch(() => {});
  }
}

export function deleteNotificationById(id: string): void {
  const current = getStoredNotifications();
  const updated = current.filter((item) => item.id !== id);
  saveStoredNotifications(updated);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_EVENT_NAME));
  }
  if (isUuid(id)) {
    (supabase.from("notifications") as any)
      .delete()
      .eq("id", id)
      .then(() => {})
      .catch(() => {});
  }
}

export function clearAllNotifications(userId?: string): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(NOTIFICATIONS_STORAGE_KEY, JSON.stringify([]));
    window.dispatchEvent(new CustomEvent(NOTIFICATIONS_EVENT_NAME));
  } catch (err) {
    console.warn("Could not clear notifications:", err);
  }
  if (userId) {
    (supabase.from("notifications") as any)
      .delete()
      .eq("user_id", userId)
      .then(() => {})
      .catch(() => {});
  }
}
