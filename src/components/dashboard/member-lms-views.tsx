"use client";

import { useState, useEffect, useCallback } from "react";
import Link from "next/link";
import {
  BookOpen,
  Calendar,
  Clock,
  CheckCircle2,
  RotateCcw,
  AlertTriangle,
  Plus,
  Loader2,
  Send,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/shared/empty-state";
import { useAuth } from "@/hooks/use-auth";
import {
  fetchUserLoans,
  returnBookLoan,
  renewBookLoan,
  fetchBookRequests,
  createBookRequest,
  getUnpaidFineAmount,
  MAX_ACTIVE_LOANS_PER_USER,
  type BookLoan,
  type BookRequest,
} from "@/lib/lms";
import { useCurrency } from "@/lib/currency";
import { useLibrarySettings } from "@/lib/library-settings";
import { useLanguage } from "@/lib/i18n";

export function MemberLoansView() {
  const { user } = useAuth();
  const { t, n } = useLanguage();
  const { format } = useCurrency();
  const { settings } = useLibrarySettings();
  const maxActiveLoans = settings.maxActiveLoans || MAX_ACTIVE_LOANS_PER_USER;
  const maxRenewals = settings.maxRenewals ?? 3;
  const defaultLoanDays = settings.defaultLoanDays || 14;
  const dailyFineLabel = format(settings.dailyFineUsd);
  const [loans, setLoans] = useState<BookLoan[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const loadLoans = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await fetchUserLoans(user.id);
      setLoans(data);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadLoans();
  }, [loadLoans]);

  const activeLoans = loans.filter((l) => l.status !== "returned");
  const returnedLoans = loans.filter((l) => l.status === "returned");
  const totalFines = loans.reduce((sum, l) => sum + getUnpaidFineAmount(l), 0);

  const handleRenew = async (loan: BookLoan) => {
    if (loan.renew_count >= maxRenewals) {
      toast.info(`Maximum of ${maxRenewals} renewals reached for this loan.`);
      return;
    }
    setBusyId(loan.id);
    try {
      const updated = await renewBookLoan(loan);
      setLoans((prev) => prev.map((l) => (l.id === loan.id ? updated : l)));
      toast.success(`Renewed "${loan.book_title}" for 7 more days.`);
    } catch (err: any) {
      toast.error(err?.message || "Could not renew loan.");
    } finally {
      setBusyId(null);
    }
  };

  const handleReturn = async (loan: BookLoan) => {
    setBusyId(loan.id);
    try {
      await returnBookLoan(loan);
      await loadLoans();
      toast.success(`Returned "${loan.book_title}".`);
    } catch (err: any) {
      toast.error(err?.message || "Could not mark book as returned.");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3.5 border-b border-border/60">
        <div>
          <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
            {t("dashboard.borrowedTitle")}
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5 tabular-nums">
            {defaultLoanDays}d · <strong className="text-foreground">{dailyFineLabel}/day</strong>
          </p>
        </div>
        <Button asChild size="sm" className="rounded-xl">
          <Link href="/">
            <BookOpen className="h-3.5 w-3.5 mr-1.5" /> {t("dashboard.browseCatalog")}
          </Link>
        </Button>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-border/70 bg-card p-3.5">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            {t("dashboard.activeLoans")}
          </p>
          <p className="text-2xl font-semibold tabular-nums mt-1">
            {n(activeLoans.length)}
            <span className="text-xs font-medium text-muted-foreground ml-1">
              / {n(maxActiveLoans)}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card p-3.5">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            {t("dashboard.overdueItems")}
          </p>
          <p className="text-2xl font-semibold tabular-nums mt-1 text-amber-600 dark:text-amber-400">
            {n(activeLoans.filter((l) => l.status === "overdue").length)}
          </p>
        </div>
        <div className="rounded-xl border border-border/70 bg-card p-3.5">
          <p className="text-[11px] font-medium text-muted-foreground uppercase tracking-wider">
            {t("dashboard.unpaidFines")}
          </p>
          <p className="text-2xl font-semibold tabular-nums mt-1">
            {n(format(totalFines))}
          </p>
        </div>
      </div>

      {loading ? (
        <div className="flex items-center justify-center py-12 text-xs text-muted-foreground gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
        </div>
      ) : activeLoans.length === 0 ? (
        <EmptyState
          icon={BookOpen}
          title={t("dashboard.noActiveLoans")}
          description={t("dashboard.subtitle")}
          action={
            <Button asChild size="sm">
              <Link href="/">{t("dashboard.exploreCatalog")}</Link>
            </Button>
          }
        />
      ) : (
        <div className="space-y-3">
          {activeLoans.map((loan) => {
            const isOverdue = loan.status === "overdue";
            const busy = busyId === loan.id;
            return (
              <div
                key={loan.id}
                className="rounded-xl border border-border/80 bg-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/books/${loan.book_id}`}
                      className="text-sm font-semibold text-foreground hover:text-primary transition-colors truncate"
                    >
                      {loan.book_title || "Borrowed Book"}
                    </Link>
                    <Badge
                      variant={isOverdue ? "destructive" : "secondary"}
                      className="text-[10px] font-semibold"
                    >
                      {isOverdue ? (
                        <span className="inline-flex items-center gap-1">
                          <AlertTriangle className="h-2.5 w-2.5" /> Overdue
                          {getUnpaidFineAmount(loan) > 0 ? ` · ${format(getUnpaidFineAmount(loan))}` : ""}
                        </span>
                      ) : (
                        "Active Loan"
                      )}
                    </Badge>
                  </div>
                  {loan.book_author && (
                    <p className="text-xs text-muted-foreground">{loan.book_author}</p>
                  )}
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-muted-foreground tabular-nums pt-0.5">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="h-3 w-3" />
                      Borrowed {new Date(loan.borrowed_at).toLocaleDateString()}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-foreground">
                      <Clock className="h-3 w-3 text-primary" />
                      Due {new Date(loan.due_date).toLocaleDateString()}
                    </span>
                    <span>Renewals: {loan.renew_count}/{maxRenewals}</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={busy || isOverdue || loan.renew_count >= maxRenewals}
                    onClick={() => handleRenew(loan)}
                    title={isOverdue ? "Overdue loans cannot be renewed" : undefined}
                    className="gap-1.5 text-xs"
                  >
                    {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RotateCcw className="h-3.5 w-3.5" />}
                    Renew (+7d)
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={busy}
                    onClick={() => handleReturn(loan)}
                    className="gap-1.5 text-xs"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    {t("lms.returnBtn")}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {returnedLoans.length > 0 && (
        <div className="space-y-2 pt-4 border-t border-border/60">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t("lms.returnedHistory")} ({n(returnedLoans.length)})
          </h2>
          <div className="space-y-2">
            {returnedLoans.slice(0, 8).map((loan) => (
              <div
                key={loan.id}
                className="rounded-xl border border-border/60 bg-card/60 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <Link href={`/books/${loan.book_id}`} className="font-medium text-foreground hover:text-primary">
                    {loan.book_title}
                  </Link>
                  <span className="text-muted-foreground ml-2 tabular-nums">
                    {t("lms.returned")} {loan.returned_at ? n(new Date(loan.returned_at).toLocaleDateString()) : "-"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {loan.fine_status === "unpaid" && loan.fine_amount > 0 && (
                    <Badge variant="destructive" className="text-[10px] tabular-nums">
                      {t("circ.unpaidFines")} · {n(format(loan.fine_amount))}
                    </Badge>
                  )}
                  {loan.fine_status === "paid" && (
                    <Badge variant="outline" className="text-[10px] text-emerald-600 dark:text-emerald-400">
                      {t("circ.finePaid")}
                    </Badge>
                  )}
                  {loan.fine_status === "waived" && (
                    <Badge variant="secondary" className="text-[10px]">
                      {t("circ.fineWaived")}
                    </Badge>
                  )}
                  <Badge variant="outline" className="text-[10px]">
                    {t("lms.returned")}
                  </Badge>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function MemberRequestsView() {
  const { user, profile } = useAuth();
  const { t, n } = useLanguage();
  const [requests, setRequests] = useState<BookRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [title, setTitle] = useState("");
  const [author, setAuthor] = useState("");
  const [isbn, setIsbn] = useState("");
  const [notes, setNotes] = useState("");

  const loadRequests = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    try {
      const data = await fetchBookRequests(user.id);
      setRequests(data);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadRequests();
  }, [loadRequests]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !author.trim()) {
      toast.error("Please enter both book title and author.");
      return;
    }
    setSubmitting(true);
    try {
      const created = await createBookRequest({
        userId: user.id,
        requesterName: profile?.full_name || profile?.name || user.email?.split("@")[0] || "Library Member",
        title,
        author,
        isbn,
        notes,
      });
      setRequests((prev) => [created, ...prev]);
      setTitle("");
      setAuthor("");
      setIsbn("");
      setNotes("");
      toast.success("Book request submitted to library administrators.");
    } catch (err: any) {
      toast.error(err?.message || "Could not submit book request.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="pb-3.5 border-b border-border/60">
        <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-foreground">
          {t("dashboard.requestsTitle")}
        </h1>
        <p className="text-xs text-muted-foreground mt-0.5">
          {t("dashboard.requestsSub")}
        </p>
      </div>

      {/* Request Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 space-y-4 shadow-2xs"
      >
        <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
          <Plus className="h-4 w-4 text-primary" /> {t("dashboard.requestNewBook")}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="req-title" className="text-xs">{t("dashboard.bookTitle")} *</Label>
            <Input
              id="req-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={t("dashboard.bookTitle")}
              required
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="req-author" className="text-xs">{t("dashboard.author")} *</Label>
            <Input
              id="req-author"
              value={author}
              onChange={(e) => setAuthor(e.target.value)}
              placeholder={t("dashboard.author")}
              required
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="space-y-1.5">
            <Label htmlFor="req-isbn" className="text-xs">{t("dashboard.isbnOptional")}</Label>
            <Input
              id="req-isbn"
              value={isbn}
              onChange={(e) => setIsbn(e.target.value)}
              placeholder="978-..."
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="req-notes" className="text-xs">{t("dashboard.reasonOptional")}</Label>
            <Textarea
              id="req-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t("dashboard.reasonOptional")}
              rows={2}
              className="resize-none text-xs sm:text-sm"
            />
          </div>
        </div>

        <div className="flex justify-end">
          <Button type="submit" disabled={submitting} className="gap-2 rounded-xl">
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            {t("dashboard.submitRequest")}
          </Button>
        </div>
      </form>

      {/* Submitted Requests */}
      <div className="space-y-2.5">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t("dashboard.yourRequests")} ({n(requests.length)})
        </h2>
        {loading ? (
          <div className="flex items-center justify-center py-8 text-xs text-muted-foreground gap-2">
            <Loader2 className="h-4 w-4 animate-spin text-primary" /> {t("lms.loadingRequests")}
          </div>
        ) : requests.length === 0 ? (
          <div className="rounded-xl border border-dashed border-border/80 p-8 text-center text-xs text-muted-foreground">
            {t("lms.noRequestsYet")}
          </div>
        ) : (
          <div className="space-y-2.5">
            {requests.map((req) => (
              <div
                key={req.id}
                className="rounded-xl border border-border/70 bg-card p-3.5 flex flex-wrap items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground">{req.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {req.author} {req.isbn ? `· ISBN ${req.isbn}` : ""}
                  </p>
                </div>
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
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
