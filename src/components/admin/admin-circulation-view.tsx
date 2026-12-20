"use client";

import { useState, useEffect, useCallback, useMemo } from "react";
import {
  CheckCircle2,
  AlertTriangle,
  Loader2,
  BookMarked,
  Clock,
  Check,
  X,
  Plus,
  Users,
  Receipt,
  BookPlus,
  Ban,
  BellRing,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { LocalizedNumberInput } from "@/components/ui/localized-number-input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import {
  Select,
  SelectTrigger,
  SelectValue,
  SelectContent,
  SelectItem,
} from "@/components/ui/select";
import {
  Table,
  TableHeader,
  TableBody,
  TableRow,
  TableHead,
  TableCell,
} from "@/components/ui/table";
import {
  fetchAllLoans,
  returnBookLoan,
  settleLoanFine,
  borrowBook,
  fetchAllReservations,
  fulfillReservation,
  cancelReservation,
  fetchBookRequests,
  updateBookRequestStatus,
  fetchIssueCatalogData,
  getUnpaidFineAmount,
  DEFAULT_LOAN_DAYS,
  MAX_ACTIVE_LOANS_PER_USER,
  type BookLoan,
  type BookReservation,
  type BookRequest,
  type BookRequestStatus,
  type IssueBookOption,
  type IssueMemberOption,
} from "@/lib/lms";
import { useAuth } from "@/hooks/use-auth";
import { useLanguage } from "@/lib/i18n";
import { useCurrency } from "@/lib/currency";
import { useLibrarySettings } from "@/lib/library-settings";
import { createUserNotification } from "@/lib/notifications";
import { cn } from "@/lib/utils";

type CirculationTab = "loans" | "waitlist" | "fines" | "requests";

export function AdminCirculationView() {
  const { user } = useAuth();
  const { t, n } = useLanguage();
  const { format } = useCurrency();
  const { settings } = useLibrarySettings();

  const [activeTab, setActiveTab] = useState<CirculationTab>("loans");
  const [loans, setLoans] = useState<BookLoan[]>([]);
  const [reservations, setReservations] = useState<BookReservation[]>([]);
  const [requests, setRequests] = useState<BookRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [sendingReminders, setSendingReminders] = useState(false);

  // Manual Issue Book Dialog state
  const [issueOpen, setIssueOpen] = useState(false);
  const [issueLoading, setIssueLoading] = useState(false);
  const [issueSubmitting, setIssueSubmitting] = useState(false);
  const [issueBooks, setIssueBooks] = useState<IssueBookOption[]>([]);
  const [issueMembers, setIssueMembers] = useState<IssueMemberOption[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState("");
  const [selectedBookId, setSelectedBookId] = useState("");
  const [loanDays, setLoanDays] = useState<number>(DEFAULT_LOAN_DAYS);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [allLoans, allRes, allReqs] = await Promise.all([
        fetchAllLoans(),
        fetchAllReservations(),
        fetchBookRequests(),
      ]);
      setLoans(allLoans);
      setReservations(allRes);
      setRequests(allReqs);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openIssueModal = async () => {
    setSelectedMemberId("");
    setSelectedBookId("");
    setLoanDays(settings.defaultLoanDays || DEFAULT_LOAN_DAYS);
    setIssueOpen(true);
    setIssueLoading(true);
    try {
      const { books, members } = await fetchIssueCatalogData();
      setIssueBooks(books);
      setIssueMembers(members);
    } finally {
      setIssueLoading(false);
    }
  };

  const activeLoans = useMemo(() => loans.filter((l) => l.status !== "returned"), [loans]);
  const overdueLoans = useMemo(
    () => activeLoans.filter((l) => l.status === "overdue"),
    [activeLoans]
  );
  const waitingReservations = useMemo(
    () => reservations.filter((r) => r.status === "waiting"),
    [reservations]
  );
  const fineLoans = useMemo(
    () => loans.filter((l) => l.fine_amount > 0 || l.fine_status === "paid" || l.fine_status === "waived"),
    [loans]
  );
  const totalUnpaidFines = useMemo(
    () => loans.reduce((sum, l) => sum + getUnpaidFineAmount(l), 0),
    [loans]
  );
  const pendingRequests = useMemo(
    () => requests.filter((r) => r.status === "pending"),
    [requests]
  );

  // Per-book FIFO queue positions for waiting reservations
  const waitlistPositionMap = useMemo(() => {
    const counts = new Map<string, number>();
    const map = new Map<string, number>();
    for (const r of waitingReservations) {
      const nextPos = (counts.get(r.book_id) || 0) + 1;
      counts.set(r.book_id, nextPos);
      map.set(r.id, nextPos);
    }
    return map;
  }, [waitingReservations]);

  const handleMarkReturned = async (loan: BookLoan) => {
    setBusyId(loan.id);
    try {
      const result = await returnBookLoan(loan);
      await loadData();

      if (result.nextWaitlisted) {
        toast.success(
          `Returned "${loan.book_title}". ${result.nextWaitlisted.member_name || "A member"} is next on the waitlist!`,
          {
            action: {
              label: "View Waitlist",
              onClick: () => setActiveTab("waitlist"),
            },
          }
        );
      } else {
        toast.success(`Marked "${loan.book_title}" as returned and restored copy inventory.`);
      }
    } catch {
      toast.error("Could not update loan status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSettleFine = async (loan: BookLoan, action: "paid" | "waived") => {
    if (loan.fine_status === "paid" || loan.fine_status === "waived" || getUnpaidFineAmount(loan) <= 0) {
      toast.info("This fine has already been settled.");
      return;
    }
    setBusyId(`${loan.id}-${action}`);
    try {
      await settleLoanFine(loan, action);
      await loadData();
      createUserNotification({
        userId: loan.user_id,
        title: action === "paid" ? "Library Fine Paid" : "Library Fine Waived",
        description:
          action === "paid"
            ? `Your late fee (${format(loan.fine_amount)}) for "${loan.book_title}" has been marked paid.`
            : `Your late fee (${format(loan.fine_amount)}) for "${loan.book_title}" was waived by administration.`,
        type: "system",
        href: "/dashboard?tab=loans",
      }).catch(() => {});
      toast.success(
        action === "paid"
          ? `Recorded fine payment (${format(loan.fine_amount)}) for ${loan.borrower_name || "member"}.`
          : `Waived fine (${format(loan.fine_amount)}) for ${loan.borrower_name || "member"}.`
      );
    } catch {
      toast.error("Could not update fine status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleIssueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const member = issueMembers.find((m) => m.id === selectedMemberId);
    const book = issueBooks.find((b) => b.id === selectedBookId);

    if (!member || !book) {
      toast.error("Please select both a member and an available book.");
      return;
    }
    if (member.is_suspended) {
      toast.error("Cannot issue books to a suspended member account.");
      return;
    }
    if (book.available_copies <= 0) {
      toast.error("Selected book has no available copies.");
      return;
    }

    setIssueSubmitting(true);
    try {
      const loan = await borrowBook({
        userId: member.id,
        bookId: book.id,
        bookTitle: book.title,
        bookAuthor: book.author,
        bookCover: book.cover_url,
        borrowerName: member.name,
        borrowerEmail: member.email,
        availableCopies: book.available_copies,
        loanDays,
        issuedBy: user?.id,
      });

      toast.success(
        `Issued "${book.title}" to ${member.name} (due ${new Date(loan.due_date).toLocaleDateString()}).`
      );
      createUserNotification({
        userId: member.id,
        title: "Book Issued to Your Account",
        description: `"${book.title}" has been checked out to you for ${loanDays} days (due ${new Date(loan.due_date).toLocaleDateString()}).`,
        type: "academic",
        href: "/dashboard?tab=loans",
      }).catch(() => {});
      setIssueOpen(false);
      await loadData();
    } catch (err: any) {
      toast.error(err?.message || "Could not issue book.");
    } finally {
      setIssueSubmitting(false);
    }
  };

  const handleFulfillReservation = async (res: BookReservation) => {
    setBusyId(res.id);
    try {
      await fulfillReservation(res, user?.id);
      await loadData();
      createUserNotification({
        userId: res.user_id,
        title: "Waitlist Copy Issued",
        description: `Your reserved copy of "${res.book_title}" is now ready and has been checked out to your account.`,
        type: "academic",
        href: "/dashboard?tab=loans",
      }).catch(() => {});
      toast.success(`Issued "${res.book_title}" to ${res.member_name || "member"} from waitlist.`);
    } catch (err: any) {
      toast.error(err?.message || "Could not fulfill reservation.");
    } finally {
      setBusyId(null);
    }
  };

  const handleCancelReservation = async (res: BookReservation) => {
    setBusyId(`cancel-${res.id}`);
    try {
      await cancelReservation(res.id);
      await loadData();
      toast.info(`Cancelled waitlist entry for ${res.member_name || "member"}.`);
    } catch {
      toast.error("Could not cancel reservation.");
    } finally {
      setBusyId(null);
    }
  };

  const handleRequestStatus = async (req: BookRequest, status: BookRequestStatus) => {
    setBusyId(req.id);
    try {
      await updateBookRequestStatus(req.id, status);
      setRequests((prev) => prev.map((r) => (r.id === req.id ? { ...r, status } : r)));
      createUserNotification({
        userId: req.user_id,
        title: `Book Request ${status.charAt(0).toUpperCase() + status.slice(1)}`,
        description: `Your acquisition request for "${req.title}" by ${req.author} has been marked as ${status}.`,
        type: "academic",
        href: "/dashboard?tab=requests",
      }).catch(() => {});
      toast.success(`Request "${req.title}" marked as ${status}.`);
    } catch {
      toast.error("Could not update request status.");
    } finally {
      setBusyId(null);
    }
  };

  const handleSendDueReminders = async () => {
    setSendingReminders(true);
    try {
      const res = await fetch("/api/cron/due-reminders", { method: "POST" });
      const data = await res.json();
      if (!res.ok || !data?.ok) {
        toast.error(data?.error || "Failed to dispatch due-date reminders.");
        return;
      }

      const totalTargeted = (data.dueSoonCount || 0) + (data.overdueCount || 0);
      if (totalTargeted === 0) {
        toast.info(
          data.skippedRecentlyReminded > 0
            ? `All ${data.skippedRecentlyReminded} due/overdue member(s) were already reminded recently.`
            : "No loans are due within 48 hours or overdue right now."
        );
      } else {
        const emailNote = data.emailConfigured
          ? ` and ${data.emailsSent} email(s)`
          : " (add RESEND_API_KEY in .env to also send emails)";
        toast.success(
          `Sent ${data.inAppSent} in-app reminder(s)${emailNote} for ${totalTargeted} due/overdue loan(s).`
        );
      }
    } catch {
      toast.error("Could not reach reminder service.");
    } finally {
      setSendingReminders(false);
    }
  };

  const tabs: { id: CirculationTab; label: string; count: number; icon: typeof BookMarked }[] = [
    { id: "loans", label: t("circ.activeLoans"), count: activeLoans.length, icon: BookMarked },
    { id: "waitlist", label: t("circ.waitlistQueue"), count: waitingReservations.length, icon: Users },
    {
      id: "fines",
      label: t("circ.fines"),
      count: fineLoans.filter((l) => l.fine_status === "unpaid").length,
      icon: Receipt,
    },
    { id: "requests", label: t("circ.bookRequests"), count: pendingRequests.length, icon: BookPlus },
  ];

  return (
    <div className="space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-border/60">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
            {t("circ.title")}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            {t("circ.subtitle")}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Button
            type="button"
            variant="outline"
            onClick={handleSendDueReminders}
            disabled={sendingReminders}
            className="h-10 rounded-xl px-3.5 text-xs font-medium gap-1.5 shrink-0 whitespace-nowrap"
          >
            {sendingReminders ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <BellRing className="h-3.5 w-3.5 text-primary" />
            )}
            {t("circ.sendReminders")}
          </Button>
          <Button
            type="button"
            onClick={openIssueModal}
            className="h-10 rounded-xl px-4 text-xs font-semibold gap-1.5 shrink-0 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            {t("circ.issueBook")}
          </Button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-border/70 bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>{t("circ.activeLoans")}</span>
            <BookMarked className="h-3.5 w-3.5 text-primary" />
          </div>
          <div className="flex items-baseline gap-2 mt-1">
            <p className="text-2xl font-semibold tabular-nums">{n(activeLoans.length)}</p>
            {overdueLoans.length > 0 && (
              <span className="text-[11px] font-medium text-amber-600 dark:text-amber-400 tabular-nums">
                ({n(overdueLoans.length)} {t("circ.overdue")})
              </span>
            )}
          </div>
        </div>
        <div className="rounded-xl border border-border/70 bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>{t("circ.waitlistQueue")}</span>
            <Users className="h-3.5 w-3.5 text-primary" />
          </div>
          <p className="text-2xl font-semibold tabular-nums mt-1">{n(waitingReservations.length)}</p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>{t("circ.unpaidFines")}</span>
            <Clock className="h-3.5 w-3.5 text-destructive" />
          </div>
          <p className="text-2xl font-semibold tabular-nums mt-1">{n(format(totalUnpaidFines))}</p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card p-3.5">
          <div className="flex items-center justify-between text-[11px] font-medium text-muted-foreground">
            <span>{t("circ.pendingRequests")}</span>
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500" />
          </div>
          <p className="text-2xl font-semibold tabular-nums mt-1">{n(pendingRequests.length)}</p>
        </div>
      </div>

      {/* Segmented Navigation Bar */}
      <div className="flex flex-wrap items-center gap-1.5 rounded-xl border border-border/70 bg-muted/40 p-1">
        {tabs.map((tabItem) => {
          const Icon = tabItem.icon;
          const isActive = activeTab === tabItem.id;
          return (
            <button
              key={tabItem.id}
              type="button"
              onClick={() => setActiveTab(tabItem.id)}
              className={cn(
                "flex items-center gap-2 rounded-lg px-3.5 h-9 text-xs font-medium transition-colors duration-150 cursor-pointer shrink-0",
                isActive
                  ? "bg-card text-foreground shadow-2xs border border-border/70"
                  : "text-muted-foreground hover:text-foreground border border-transparent"
              )}
            >
              <Icon className={cn("h-3.5 w-3.5", isActive ? "text-primary" : "text-muted-foreground")} />
              <span>{tabItem.label}</span>
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                  isActive
                    ? "bg-primary/10 text-primary"
                    : "bg-secondary text-muted-foreground"
                )}
              >
                {n(tabItem.count)}
              </span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-16 text-xs text-muted-foreground gap-2">
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          <span>{t("circ.loading")}</span>
        </div>
      ) : (
        <>
          {/* TAB 1: ACTIVE & OVERDUE LOANS */}
          {activeTab === "loans" && (
            <div className="rounded-2xl border border-border/80 bg-card overflow-x-auto shadow-2xs">
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colBook")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colMember")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colDueDate")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colStatusFine")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase text-right">{t("circ.colActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {activeLoans.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
                        {t("circ.noLoans")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    activeLoans.map((loan) => {
                      const unpaid = getUnpaidFineAmount(loan);
                      return (
                        <TableRow key={loan.id}>
                          <TableCell>
                            <div className="text-xs font-semibold text-foreground">{loan.book_title}</div>
                            {loan.book_author && (
                              <div className="text-[11px] text-muted-foreground">{loan.book_author}</div>
                            )}
                          </TableCell>
                          <TableCell>
                            <div className="text-xs font-medium text-foreground">
                              {loan.borrower_name || t("profile.roleMember")}
                            </div>
                            {loan.borrower_email && (
                              <div className="text-[11px] text-muted-foreground">{loan.borrower_email}</div>
                            )}
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">
                            <div>{n(new Date(loan.due_date).toLocaleDateString())}</div>
                            <div className="text-[10px] text-muted-foreground">
                              {t("circ.renewals")} {n(loan.renew_count)}/{n(settings.maxRenewals ?? 3)}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <Badge
                                variant={loan.status === "overdue" ? "destructive" : "secondary"}
                                className="text-[10px] tabular-nums"
                              >
                                {loan.status === "overdue"
                                  ? `${t("circ.overdue")}${unpaid > 0 ? ` · ${n(format(unpaid))}` : ""}`
                                  : t("circ.borrowed")}
                              </Badge>
                              {loan.fine_status === "paid" && (
                                <Badge variant="outline" className="text-[10px] text-emerald-600 dark:text-emerald-400">
                                  {t("circ.finePaid")}
                                </Badge>
                              )}
                              {loan.fine_status === "waived" && (
                                <Badge variant="outline" className="text-[10px] text-muted-foreground">
                                  {t("circ.fineWaived")}
                                </Badge>
                              )}
                            </div>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-1.5">
                              {unpaid > 0 && (
                                <Button
                                  size="sm"
                                  variant="ghost"
                                  disabled={busyId === `${loan.id}-paid`}
                                  onClick={() => handleSettleFine(loan, "paid")}
                                  className="h-8 text-xs text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/10"
                                >
                                  {t("circ.markPaid")}
                                </Button>
                              )}
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId === loan.id}
                                onClick={() => handleMarkReturned(loan)}
                                className="h-8 text-xs"
                              >
                                {busyId === loan.id && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
                                {t("circ.markReturned")}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* TAB 2: WAITLIST / RESERVATION QUEUE */}
          {activeTab === "waitlist" && (
            <div className="rounded-2xl border border-border/80 bg-card overflow-x-auto shadow-2xs">
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colQueue")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colBook")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colMember")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colAvailability")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase text-right">{t("circ.colActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {waitingReservations.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
                        {t("circ.noWaitlist")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    waitingReservations.map((res) => {
                      const pos = waitlistPositionMap.get(res.id) || 1;
                      const copies = res.book_available_copies ?? 0;
                      return (
                        <TableRow key={res.id}>
                          <TableCell className="text-xs font-mono font-semibold text-primary tabular-nums">
                            #{n(pos)}
                          </TableCell>
                          <TableCell>
                            <div className="text-xs font-semibold text-foreground">{res.book_title}</div>
                            <div className="text-[11px] text-muted-foreground tabular-nums">
                              {new Date(res.created_at).toLocaleDateString()}
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="text-xs font-medium text-foreground">
                              {res.member_name || t("profile.roleMember")}
                            </div>
                            {res.member_email && (
                              <div className="text-[11px] text-muted-foreground">{res.member_email}</div>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={copies > 0 ? "default" : "secondary"}
                              className="text-[10px] tabular-nums"
                            >
                              {copies > 0 ? `${copies} ${t("circ.copyReady")}` : t("circ.noCopies")}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-right">
                            <div className="inline-flex items-center gap-2">
                              <Button
                                size="sm"
                                disabled={busyId === res.id || copies <= 0}
                                onClick={() => handleFulfillReservation(res)}
                                className="h-9 px-3 rounded-lg text-xs font-medium gap-1.5"
                              >
                                {busyId === res.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                ) : (
                                  <Check className="h-3.5 w-3.5" />
                                )}
                                {t("circ.issueCopy")}
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                disabled={busyId === `cancel-${res.id}`}
                                onClick={() => handleCancelReservation(res)}
                                className="h-9 px-3 rounded-lg text-xs font-medium border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground gap-1.5"
                              >
                                <Ban className="h-3.5 w-3.5" /> {t("common.cancel")}
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* TAB 3: FINES & SETTLEMENTS */}
          {activeTab === "fines" && (
            <div className="rounded-2xl border border-border/80 bg-card overflow-x-auto shadow-2xs">
              <Table className="min-w-[720px]">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colBookMember")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colDueDate")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colFineAmount")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colSettlement")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase text-right">{t("circ.colActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fineLoans.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="py-12 text-center text-xs text-muted-foreground">
                        {t("circ.noFines")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    fineLoans.map((loan) => {
                      const isSettled = loan.fine_status === "paid" || loan.fine_status === "waived";
                      return (
                        <TableRow key={loan.id}>
                          <TableCell>
                            <div className="text-xs font-semibold text-foreground">{loan.book_title}</div>
                            <div className="text-[11px] text-muted-foreground">
                              {loan.borrower_name || t("profile.roleMember")}
                            </div>
                          </TableCell>
                          <TableCell className="text-xs tabular-nums">
                            {new Date(loan.due_date).toLocaleDateString()}
                          </TableCell>
                          <TableCell className="text-xs font-semibold tabular-nums">
                            {n(format(loan.fine_amount))}
                          </TableCell>
                          <TableCell>
                            {loan.fine_status === "paid" ? (
                              <Badge variant="outline" className="text-[10px] text-emerald-600 dark:text-emerald-400">
                                {t("circ.paid")} {loan.fine_settled_at ? `· ${new Date(loan.fine_settled_at).toLocaleDateString()}` : ""}
                              </Badge>
                            ) : loan.fine_status === "waived" ? (
                              <Badge variant="secondary" className="text-[10px]">
                                {t("circ.waived")} {loan.fine_settled_at ? `· ${new Date(loan.fine_settled_at).toLocaleDateString()}` : ""}
                              </Badge>
                            ) : (
                              <Badge variant="destructive" className="text-[10px] inline-flex items-center gap-1">
                                <AlertTriangle className="h-2.5 w-2.5" /> {t("circ.unpaid")}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell className="text-right">
                            {isSettled ? (
                              <span className="text-[11px] text-muted-foreground">
                                {loan.fine_note || t("circ.settled")}
                              </span>
                            ) : (
                              <div className="inline-flex items-center gap-2">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === `${loan.id}-paid`}
                                  onClick={() => handleSettleFine(loan, "paid")}
                                  className="h-9 px-3 rounded-lg text-xs font-medium gap-1.5 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20"
                                >
                                  {busyId === `${loan.id}-paid` ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <Check className="h-3.5 w-3.5" />
                                  )}
                                  {t("circ.markPaid")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === `${loan.id}-waived`}
                                  onClick={() => handleSettleFine(loan, "waived")}
                                  className="h-9 px-3 rounded-lg text-xs font-medium border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted"
                                >
                                  {busyId === `${loan.id}-waived` && (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin mr-1" />
                                  )}
                                  {t("circ.waive")}
                                </Button>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* TAB 4: MEMBER BOOK REQUESTS */}
          {activeTab === "requests" && (
            <div className="rounded-2xl border border-border/80 bg-card overflow-x-auto shadow-2xs">
              <Table className="min-w-[680px]">
                <TableHeader>
                  <TableRow className="bg-muted/40 hover:bg-muted/40">
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colTitleAuthor")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("circ.colRequestedBy")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase">{t("admin.status")}</TableHead>
                    <TableHead className="text-[11px] font-semibold uppercase text-right">{t("circ.colActions")}</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {requests.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="py-12 text-center text-xs text-muted-foreground">
                        {t("circ.noRequests")}
                      </TableCell>
                    </TableRow>
                  ) : (
                    requests.map((req) => (
                      <TableRow key={req.id}>
                        <TableCell>
                          <div className="text-xs font-semibold text-foreground">{req.title}</div>
                          <div className="text-[11px] text-muted-foreground">
                            {req.author} {req.isbn ? `· ISBN ${req.isbn}` : ""}
                          </div>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {req.requester_name}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={
                              req.status === "fulfilled" || req.status === "approved"
                                ? "default"
                                : req.status === "rejected"
                                ? "destructive"
                                : "secondary"
                            }
                            className="capitalize text-[10px]"
                          >
                            {req.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1.5">
                            {req.status === "pending" && (
                              <>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === req.id}
                                  onClick={() => handleRequestStatus(req, "approved")}
                                  className="h-9 px-3 rounded-lg text-xs font-medium gap-1.5 border-emerald-500/35 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-500/20"
                                >
                                  <Check className="h-3.5 w-3.5" /> {t("circ.approve")}
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={busyId === req.id}
                                  onClick={() => handleRequestStatus(req, "rejected")}
                                  className="h-9 px-3 rounded-lg text-xs font-medium gap-1.5 border-destructive/40 bg-destructive/10 text-destructive hover:bg-destructive hover:text-destructive-foreground"
                                >
                                  <X className="h-3.5 w-3.5" /> {t("circ.reject")}
                                </Button>
                              </>
                            )}
                            {req.status === "approved" && (
                              <Button
                                size="sm"
                                disabled={busyId === req.id}
                                onClick={() => handleRequestStatus(req, "fulfilled")}
                                className="h-8 text-xs"
                              >
                                {t("circ.markFulfilled")}
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}

      {/* Manual Book Issue Dialog */}
      <Dialog open={issueOpen} onOpenChange={setIssueOpen}>
        <DialogContent className="sm:max-w-[460px] rounded-2xl">
          <DialogHeader>
            <DialogTitle className="text-lg font-semibold tracking-tight">
              {t("circ.issueModalTitle")}
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              {t("circ.issueModalDesc")}
            </DialogDescription>
          </DialogHeader>

          {issueLoading ? (
            <div className="flex flex-col items-center justify-center py-10 text-xs text-muted-foreground gap-2">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
              <span>{t("circ.loadingCatalog")}</span>
            </div>
          ) : (
            <form onSubmit={handleIssueSubmit} className="space-y-4 pt-1">
              <div className="space-y-1.5">
                <Label htmlFor="issue-member" className="text-xs font-medium">
                  {t("circ.libraryMember")}
                </Label>
                <Select value={selectedMemberId} onValueChange={setSelectedMemberId}>
                  <SelectTrigger id="issue-member" className="h-11 rounded-xl text-xs">
                    <SelectValue placeholder={t("circ.selectMember")} />
                  </SelectTrigger>
                  <SelectContent>
                    {issueMembers.map((m) => (
                      <SelectItem
                        key={m.id}
                        value={m.id}
                        disabled={m.is_suspended}
                        className="text-xs"
                      >
                        {m.name} {m.email ? `(${m.email})` : ""}
                        {m.is_suspended ? ` (${t("admin.suspend")})` : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="issue-book" className="text-xs font-medium">
                  {t("circ.availableBook")}
                </Label>
                <Select value={selectedBookId} onValueChange={setSelectedBookId}>
                  <SelectTrigger id="issue-book" className="h-11 rounded-xl text-xs">
                    <SelectValue placeholder={t("circ.selectBook")} />
                  </SelectTrigger>
                  <SelectContent>
                    {issueBooks.map((b) => (
                      <SelectItem
                        key={b.id}
                        value={b.id}
                        disabled={b.available_copies <= 0}
                        className="text-xs"
                      >
                        {b.title} ({b.available_copies}/{b.total_copies})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="issue-days" className="text-xs font-medium">
                  {t("circ.loanDuration")}
                </Label>
                <div className="flex items-center gap-2">
                  <LocalizedNumberInput
                    id="issue-days"
                    min={1}
                    max={90}
                    fallback={14}
                    value={loanDays}
                    onValueChange={setLoanDays}
                    className="h-11 rounded-xl text-xs tabular-nums"
                  />
                  {[7, 14, 30].map((preset) => (
                    <Button
                      key={preset}
                      type="button"
                      variant={loanDays === preset ? "default" : "outline"}
                      onClick={() => setLoanDays(preset)}
                      className="h-11 rounded-xl px-3 text-xs tabular-nums shrink-0"
                    >
                      {n(preset)} {t("book.days")}
                    </Button>
                  ))}
                </div>
              </div>

              <DialogFooter className="pt-2 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIssueOpen(false)}
                  className="h-11 rounded-xl text-xs"
                >
                  {t("common.cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={issueSubmitting || !selectedMemberId || !selectedBookId}
                  className="h-11 rounded-xl text-xs font-semibold gap-1.5 min-w-[120px]"
                >
                  {issueSubmitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  {t("circ.confirmIssue")}
                </Button>
              </DialogFooter>
            </form>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
