"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Sparkles,
  BookOpen,
  HardDrive,
  CheckCheck,
  Trash2,
  ChevronRight,
  X,
  Check,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchUserNotifications,
  getStoredNotifications,
  mapDbNotificationRow,
  formatNotificationTime,
  formatNotificationFullDate,
  markNotificationAsRead as markReadInStore,
  markAllNotificationsAsRead as markAllReadInStore,
  deleteNotificationById,
  clearAllNotifications as clearInStore,
  NOTIFICATIONS_EVENT_NAME,
  type NotificationItem,
} from "@/lib/notifications";

export { type NotificationItem };

const FILTER_TABS = [
  { id: "all", key: "notifications.all" },
  { id: "academic", key: "notifications.academic" },
  { id: "ai", key: "notifications.ai" },
  { id: "system", key: "notifications.system" },
] as const;

export function NotificationsPopover() {
  const router = useRouter();
  const { user } = useAuth();
  const { t, n } = useLanguage();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<"all" | "academic" | "system" | "ai">("all");
  const [open, setOpen] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);

  const loadNotifications = useCallback(async () => {
    if (user?.id) {
      const items = await fetchUserNotifications(user.id);
      setNotifications(items);
    } else {
      setNotifications(getStoredNotifications());
    }
  }, [user?.id]);

  // Load notifications from Supabase + subscribe to Realtime inserts/updates
  useEffect(() => {
    loadNotifications();

    const syncLocal = () => {
      if (user?.id) {
        loadNotifications();
      } else {
        setNotifications(getStoredNotifications());
      }
    };

    window.addEventListener(NOTIFICATIONS_EVENT_NAME, syncLocal);
    window.addEventListener("storage", syncLocal);

    let channel: ReturnType<typeof supabase.channel> | null = null;
    if (user?.id) {
      channel = supabase
        .channel(`notifications-${user.id}`)
        .on(
          "postgres_changes",
          {
            event: "INSERT",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            const incoming = mapDbNotificationRow(payload.new);
            setNotifications((prev) =>
              [incoming, ...prev.filter((n) => n.id !== incoming.id)].slice(0, 50)
            );
          }
        )
        .on(
          "postgres_changes",
          {
            event: "UPDATE",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${user.id}`,
          },
          (payload) => {
            const updated = mapDbNotificationRow(payload.new);
            setNotifications((prev) =>
              prev.map((n) => (n.id === updated.id ? updated : n))
            );
          }
        )
        .subscribe();
    }

    return () => {
      window.removeEventListener(NOTIFICATIONS_EVENT_NAME, syncLocal);
      window.removeEventListener("storage", syncLocal);
      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [user?.id, loadNotifications]);

  // Reset inline clear confirmation when popover closes or after 3.5s
  useEffect(() => {
    if (!open) {
      setConfirmClear(false);
    }
  }, [open]);

  useEffect(() => {
    if (!confirmClear) return;
    const timer = window.setTimeout(() => setConfirmClear(false), 3500);
    return () => window.clearTimeout(timer);
  }, [confirmClear]);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredNotifications = notifications.filter((n) => {
    if (filter === "all") return true;
    return n.type === filter;
  });

  const markAllAsRead = () => {
    setConfirmClear(false);
    markAllReadInStore(user?.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const markAsRead = (id: string) => {
    markReadInStore(id);
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, read: true } : n))
    );
  };

  const dismissNotification = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    deleteNotificationById(id);
    setNotifications((prev) => prev.filter((n) => n.id !== id));
  };

  const handleClearAllClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      return;
    }
    clearInStore(user?.id);
    setNotifications([]);
    setConfirmClear(false);
  };

  const handleNotificationClick = (item: NotificationItem) => {
    markAsRead(item.id);
    setOpen(false);
    router.push(item.href);
  };

  const getTypeIcon = (type: NotificationItem["type"]) => {
    switch (type) {
      case "ai":
        return <Sparkles className="h-4 w-4 text-primary" />;
      case "academic":
        return <BookOpen className="h-4 w-4 text-primary" />;
      case "system":
        return <HardDrive className="h-4 w-4 text-amber-500 dark:text-amber-400" />;
    }
  };

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className="relative flex h-10 w-10 sm:h-9 sm:w-9 items-center justify-center rounded-xl text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer active:scale-95"
          title="Notifications"
          aria-label={
            unreadCount > 0
              ? `Notifications (${unreadCount} unread)`
              : "Notifications"
          }
        >
          <div className="relative flex items-center justify-center">
            <Bell className="h-[18px] w-[18px]" />
            {unreadCount > 0 && (
              <span className="absolute -top-1.5 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-semibold leading-none text-primary-foreground ring-2 ring-background pointer-events-none select-none tabular-nums">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </div>
        </button>
      </DropdownMenuTrigger>

      <DropdownMenuContent
        align="end"
        sideOffset={8}
        className="w-[min(22.5rem,calc(100vw-1.5rem))] sm:w-[400px] rounded-2xl border border-border bg-popover shadow-2xl ring-1 ring-black/5 dark:ring-white/10 p-0 overflow-hidden text-popover-foreground z-50"
      >
        {/* Header Bar */}
        <div className="flex items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <h3 className="text-sm font-semibold text-foreground tracking-tight">
              {t("notifications.title")}
            </h3>
            {unreadCount > 0 && (
              <span className="inline-flex h-5 items-center rounded-full bg-primary/12 px-2 text-[11px] font-medium text-primary tabular-nums">
                {n(unreadCount)} {t("notifications.unread")}
              </span>
            )}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {unreadCount > 0 && !confirmClear && (
              <button
                type="button"
                onClick={markAllAsRead}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                title={t("notifications.markAllRead")}
              >
                <CheckCheck className="h-3.5 w-3.5" />
                <span>{t("notifications.markAllRead")}</span>
              </button>
            )}

            {unreadCount > 0 && notifications.length > 0 && !confirmClear && (
              <span className="h-4 w-px bg-border/70" aria-hidden="true" />
            )}

            {notifications.length > 0 && (
              <button
                type="button"
                onClick={handleClearAllClick}
                className={cn(
                  "inline-flex h-8 items-center justify-center rounded-lg text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer",
                  confirmClear
                    ? "bg-destructive/15 px-2.5 text-destructive hover:bg-destructive/20"
                    : "w-8 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                )}
                title={confirmClear ? t("notifications.clearAllConfirm") : t("notifications.clearAll")}
                aria-label={confirmClear ? t("notifications.clearAllConfirm") : t("notifications.clearAll")}
              >
                {confirmClear ? (
                  <span>{t("notifications.clearAllConfirm")}</span>
                ) : (
                  <Trash2 className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        </div>

        {/* Scannable Filter Tabs */}
        <div
          role="tablist"
          aria-label="Filter notifications"
          className="flex items-center gap-1.5 border-b border-border/60 bg-muted/25 px-4 py-2"
        >
          {FILTER_TABS.map((tab) => {
            const isActive = filter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => setFilter(tab.id)}
                className={cn(
                  "inline-flex h-8 items-center rounded-full px-3 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer",
                  isActive
                    ? "bg-primary text-primary-foreground font-semibold"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {t(tab.key)}
              </button>
            );
          })}
        </div>

        {/* Scrollable Notification List */}
        <div className="max-h-[360px] overflow-y-auto divide-y divide-border/50 scrollbar-thin">
          {filteredNotifications.length === 0 ? (
            <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
              <div className="mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
                <Check className="h-5 w-5 text-emerald-500" />
              </div>
              <p className="text-sm font-medium text-foreground">
                {t("notifications.empty")}
              </p>
              <p className="mt-1 max-w-[240px] text-xs leading-relaxed text-muted-foreground">
                {t("notifications.emptyDesc")}
              </p>
            </div>
          ) : (
            filteredNotifications.map((item) => (
              <div
                key={item.id}
                role="button"
                tabIndex={0}
                onClick={() => handleNotificationClick(item)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    handleNotificationClick(item);
                  }
                }}
                className={cn(
                  "group relative flex items-start gap-3 px-4 py-3.5 transition-colors duration-150 cursor-pointer select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary",
                  item.read
                    ? "hover:bg-muted/50"
                    : "bg-primary/[0.04] hover:bg-primary/[0.08]"
                )}
              >
                {/* Category Icon */}
                <div
                  className={cn(
                    "mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border transition-colors duration-150",
                    item.read
                      ? "bg-muted/60 border-border/70 text-muted-foreground"
                      : "bg-primary/10 border-primary/20 text-primary"
                  )}
                >
                  {getTypeIcon(item.type)}
                </div>

                {/* Message Body */}
                <div className="flex-1 min-w-0 pr-5">
                  <h4
                    className={cn(
                      "text-[13px] leading-snug tracking-tight truncate",
                      item.read
                        ? "font-medium text-foreground/90"
                        : "font-semibold text-foreground"
                    )}
                  >
                    {item.title}
                  </h4>
                  <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground line-clamp-3">
                    {item.description}
                  </p>
                  <time
                    dateTime={item.timestamp}
                    title={formatNotificationFullDate(item.timestamp)}
                    className="mt-1.5 inline-block text-[11px] text-muted-foreground/80 tabular-nums"
                  >
                    {formatNotificationTime(item.timestamp)}
                  </time>
                </div>

                {/* Right-Aligned Unread Indicator + Hover Dismiss */}
                <div className="flex shrink-0 flex-col items-center justify-center self-stretch">
                  {!item.read && (
                    <span
                      className="h-2 w-2 rounded-full bg-primary transition-opacity duration-150 group-hover:opacity-0 group-focus-within:opacity-0"
                      aria-label="Unread"
                    />
                  )}
                </div>

                <button
                  type="button"
                  onClick={(e) => dismissNotification(item.id, e)}
                  className="absolute right-2.5 top-3 flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground/70 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 hover:bg-muted hover:text-foreground transition-opacity duration-150 focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary cursor-pointer"
                  title="Dismiss notification"
                  aria-label="Dismiss notification"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            ))
          )}
        </div>

        {/* Clean Action Footer */}
        <div className="flex items-center justify-between border-t border-border/70 bg-muted/20 px-3 py-2">
          <Link
            href="/dashboard?tab=loans"
            onClick={() => setOpen(false)}
            className="inline-flex h-8 items-center gap-1 rounded-lg px-2 text-xs font-medium text-primary hover:bg-primary/10 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            <span>{t("sidebar.loans")}</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Link>
          <Link
            href="/dashboard"
            onClick={() => setOpen(false)}
            className="inline-flex h-8 items-center rounded-lg px-2 text-xs font-medium text-muted-foreground hover:bg-muted hover:text-foreground transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
          >
            {t("notifications.workspace")}
          </Link>
        </div>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
