import { supabase } from "@/integrations/supabase/client";
import { fetchLibrarySettings, getCachedLibrarySettings } from "@/lib/library-settings";
import { createUserNotification } from "@/lib/notifications";

export type LoanStatus = "borrowed" | "returned" | "overdue";
export type FineStatus = "none" | "unpaid" | "paid" | "waived";
export type ReservationStatus = "waiting" | "fulfilled" | "cancelled";
export type BookRequestStatus = "pending" | "approved" | "rejected" | "fulfilled";

export const MAX_ACTIVE_LOANS_PER_USER = 5;
export const DEFAULT_LOAN_DAYS = 14;
export const DAILY_FINE_RATE = 0.5;

export interface BookLoan {
  id: string;
  user_id: string;
  book_id: string;
  book_title?: string;
  book_author?: string;
  book_cover?: string | null;
  borrower_name?: string;
  borrower_email?: string;
  status: LoanStatus;
  borrowed_at: string;
  due_date: string;
  returned_at?: string | null;
  renew_count: number;
  fine_amount: number;
  fine_status: FineStatus;
  fine_settled_at?: string | null;
  fine_note?: string | null;
  issued_by?: string | null;
}

export interface BookReservation {
  id: string;
  user_id: string;
  book_id: string;
  book_title?: string;
  book_author?: string;
  book_cover?: string | null;
  book_available_copies?: number;
  member_name?: string;
  member_email?: string;
  status: ReservationStatus;
  created_at: string;
}

export interface BookReview {
  id: string;
  user_id: string;
  book_id: string;
  reviewer_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface BookRequest {
  id: string;
  user_id: string;
  requester_name: string;
  title: string;
  author: string;
  isbn?: string | null;
  notes?: string | null;
  status: BookRequestStatus;
  admin_note?: string | null;
  created_at: string;
}

export interface ReadingProgress {
  book_id: string;
  current_page: number;
  total_pages: number;
  updated_at: string;
}

export interface IssueBookOption {
  id: string;
  title: string;
  author: string;
  cover_url: string | null;
  total_copies: number;
  available_copies: number;
}

export interface IssueMemberOption {
  id: string;
  name: string;
  email: string;
  is_suspended: boolean;
}

export interface ReturnLoanResult {
  finalFine: number;
  newAvailableCopies: number | null;
  nextWaitlisted: BookReservation | null;
}

const LS_LOANS = "libracore_lms_loans_v1";
const LS_RESERVATIONS = "libracore_lms_reservations_v1";
const LS_REVIEWS = "libracore_lms_reviews_v1";
const LS_REQUESTS = "libracore_lms_requests_v1";
const LS_PROGRESS = "libracore_lms_progress_v1";

function readLocal<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T[]) : [];
  } catch {
    return [];
  }
}

function writeLocal<T>(key: string, items: T[]) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(items));
  } catch {}
}

/** Calculate live overdue fine using configured daily fine rate */
export function computeLoanFine(
  dueDateIso: string,
  status: LoanStatus,
  storedFine = 0,
  fineStatus?: FineStatus,
  dailyRateUsd?: number
): number {
  if (fineStatus === "paid" || fineStatus === "waived") {
    return Number(storedFine) || 0;
  }
  if (status === "returned") return Number(storedFine) || 0;
  const dueMs = new Date(dueDateIso).getTime();
  const nowMs = Date.now();
  if (Number.isNaN(dueMs) || nowMs <= dueMs) return Number(storedFine) || 0;
  const overdueDays = Math.ceil((nowMs - dueMs) / (1000 * 60 * 60 * 24));
  const rate =
    typeof dailyRateUsd === "number"
      ? dailyRateUsd
      : getCachedLibrarySettings().dailyFineUsd ?? DAILY_FINE_RATE;
  return Number((overdueDays * rate).toFixed(2));
}

export function isLoanOverdue(dueDateIso: string, status: LoanStatus): boolean {
  if (status === "returned") return false;
  const dueMs = new Date(dueDateIso).getTime();
  return !Number.isNaN(dueMs) && Date.now() > dueMs;
}

export function resolveFineStatus(
  fineAmount: number,
  storedFineStatus?: string | null
): FineStatus {
  if (storedFineStatus === "paid" || storedFineStatus === "waived") {
    return storedFineStatus;
  }
  if (fineAmount > 0) return "unpaid";
  return "none";
}

export function getUnpaidFineAmount(loan: Pick<BookLoan, "fine_amount" | "fine_status">): number {
  if (loan.fine_status === "paid" || loan.fine_status === "waived") return 0;
  return Number(loan.fine_amount) || 0;
}

/** Safely adjust books.available_copies via atomic RPC with fallback */
async function adjustBookCopies(
  bookId: string,
  delta: number,
  knownAvailableCopies?: number
): Promise<number | null> {
  try {
    const { data, error } = await (supabase.rpc as any)("adjust_book_copies", {
      p_book_id: bookId,
      p_delta: delta,
    });
    if (!error && typeof data === "number") {
      return data;
    }
  } catch {}

  try {
    const { data: bookRow } = await (supabase.from("books") as any)
      .select("available_copies, total_copies")
      .eq("id", bookId)
      .maybeSingle();

    const total = typeof bookRow?.total_copies === "number" ? bookRow.total_copies : 3;
    const current =
      typeof bookRow?.available_copies === "number"
        ? bookRow.available_copies
        : typeof knownAvailableCopies === "number"
        ? knownAvailableCopies
        : total;

    const nextAvailable = Math.min(Math.max(total, 0), Math.max(0, current + delta));
    const { error } = await (supabase.from("books") as any)
      .update({ available_copies: nextAvailable })
      .eq("id", bookId);

    if (!error) return nextAvailable;
  } catch {}

  return null;
}

function hydrateLoanRow(row: any): BookLoan {
  const status: LoanStatus =
    row.status === "returned"
      ? "returned"
      : isLoanOverdue(row.due_date, row.status)
      ? "overdue"
      : "borrowed";
  const storedFineStatus = row.fine_status as FineStatus | undefined;
  const fineAmount = computeLoanFine(row.due_date, status, row.fine_amount, storedFineStatus);
  const fineStatus = resolveFineStatus(fineAmount, storedFineStatus);

  return {
    id: row.id,
    user_id: row.user_id,
    book_id: row.book_id,
    book_title: row.books?.title || row.book_title || "Book",
    book_author: row.books?.author || row.book_author || "",
    book_cover: row.books?.cover_url ?? row.book_cover ?? null,
    borrower_name:
      row.profiles?.full_name || row.profiles?.name || row.borrower_name || "Library Member",
    borrower_email: row.profiles?.email || row.borrower_email || "",
    status,
    borrowed_at: row.borrowed_at,
    due_date: row.due_date,
    returned_at: row.returned_at ?? null,
    renew_count: row.renew_count || 0,
    fine_amount: fineAmount,
    fine_status: fineStatus,
    fine_settled_at: row.fine_settled_at ?? null,
    fine_note: row.fine_note ?? null,
    issued_by: row.issued_by ?? null,
  };
}

// ============================================================================
// 1. LOANS (Borrow / Return / Renew / Overdue / Fine / Manual Issue)
// ============================================================================

export async function fetchUserLoans(userId: string): Promise<BookLoan[]> {
  try {
    const { data, error } = await (supabase.from("loans") as any)
      .select("*, books(title, author, cover_url)")
      .eq("user_id", userId)
      .order("borrowed_at", { ascending: false });

    if (!error && Array.isArray(data)) {
      return data.map(hydrateLoanRow);
    }
  } catch {}

  return readLocal<BookLoan>(LS_LOANS)
    .filter((l) => l.user_id === userId)
    .map(hydrateLoanRow);
}

// loans/reservations.user_id references auth.users (not profiles), so PostgREST
// cannot embed `profiles:user_id(...)`. Fetch profiles separately and attach them.
async function attachProfiles<T extends { user_id?: string | null }>(
  rows: T[]
): Promise<(T & { profiles?: { full_name: string | null; name: string | null; email: string | null } })[]> {
  const ids = Array.from(new Set(rows.map((r) => r.user_id).filter(Boolean))) as string[];
  if (ids.length === 0) return rows;
  try {
    const { data } = await (supabase.from("profiles") as any)
      .select("id, full_name, name, email")
      .in("id", ids);
    const map = new Map<string, any>((data || []).map((p: any) => [p.id, p]));
    return rows.map((r) => ({ ...r, profiles: r.user_id ? map.get(r.user_id) : undefined }));
  } catch {
    return rows;
  }
}

export async function fetchAllLoans(): Promise<BookLoan[]> {
  try {
    const { data, error } = await (supabase.from("loans") as any)
      .select("*, books(title, author, cover_url)")
      .order("borrowed_at", { ascending: false });

    if (error) console.warn("fetchAllLoans failed:", error.message);
    if (!error && Array.isArray(data)) {
      return (await attachProfiles(data)).map(hydrateLoanRow);
    }
  } catch {}

  return readLocal<BookLoan>(LS_LOANS).map(hydrateLoanRow);
}

export async function borrowBook(params: {
  userId: string;
  bookId: string;
  bookTitle: string;
  bookAuthor: string;
  bookCover?: string | null;
  borrowerName?: string;
  borrowerEmail?: string;
  availableCopies?: number;
  loanDays?: number;
  issuedBy?: string;
  skipLimitCheck?: boolean;
}): Promise<BookLoan> {
  // Load live library circulation policies
  const { settings } = await fetchLibrarySettings();
  const maxActiveLoans = settings.maxActiveLoans || MAX_ACTIVE_LOANS_PER_USER;

  // Block suspended accounts from borrowing
  try {
    const { data: profileRow } = await (supabase.from("profiles") as any)
      .select("is_suspended")
      .eq("id", params.userId)
      .maybeSingle();
    if (profileRow?.is_suspended) {
      throw new Error("This account is suspended and cannot borrow books. Please contact a librarian.");
    }
  } catch (err: any) {
    if (err?.message?.includes("suspended")) throw err;
  }

  // Enforce duplicate-loan, overdue/unpaid-fine, and max-active-loans guards
  const existingLoans = await fetchUserLoans(params.userId);
  const activeLoans = existingLoans.filter((l) => l.status !== "returned");

  if (activeLoans.some((l) => l.book_id === params.bookId)) {
    throw new Error("This member already has an active loan for this book.");
  }

  if (!params.skipLimitCheck) {
    if (activeLoans.some((l) => l.status === "overdue")) {
      throw new Error("You have an overdue book. Please return it before borrowing another.");
    }
    const unpaidFines = existingLoans.reduce((sum, l) => sum + getUnpaidFineAmount(l), 0);
    if (unpaidFines > 0) {
      throw new Error("You have unpaid library fines. Please settle them with a librarian before borrowing.");
    }
    if (activeLoans.length >= maxActiveLoans) {
      throw new Error(
        `Borrow limit reached (${maxActiveLoans} active books max). Return a book before borrowing another.`
      );
    }
  }

  // Verify live copy availability from DB to prevent stale-UI over-issuing
  let effectiveAvailableCopies = params.availableCopies;
  try {
    const { data: liveBook } = await (supabase.from("books") as any)
      .select("available_copies")
      .eq("id", params.bookId)
      .maybeSingle();
    if (liveBook && typeof liveBook.available_copies === "number") {
      effectiveAvailableCopies = liveBook.available_copies;
    }
  } catch {}

  if (typeof effectiveAvailableCopies === "number" && effectiveAvailableCopies <= 0) {
    throw new Error("No copies are currently available. Please join the waitlist instead.");
  }

  const loanDays = Math.max(
    1,
    Math.min(90, params.loanDays ?? settings.defaultLoanDays ?? DEFAULT_LOAN_DAYS)
  );
  const borrowedAt = new Date().toISOString();
  const dueDate = new Date(Date.now() + loanDays * 24 * 60 * 60 * 1000).toISOString();

  const basePayload: Record<string, any> = {
    user_id: params.userId,
    book_id: params.bookId,
    status: "borrowed",
    borrowed_at: borrowedAt,
    due_date: dueDate,
    renew_count: 0,
    fine_amount: 0,
  };

  const isDbUuid = (id?: string) =>
    Boolean(id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id));

  if (isDbUuid(params.userId) && isDbUuid(params.bookId)) {
    let insertResult = await (supabase.from("loans") as any)
      .insert({
        ...basePayload,
        fine_status: "none",
        ...(params.issuedBy ? { issued_by: params.issuedBy } : {}),
      })
      .select("*")
      .single();

    // Graceful fallback if new columns haven't been migrated on the remote DB yet
    if (insertResult.error && insertResult.error.code === "42703") {
      insertResult = await (supabase.from("loans") as any)
        .insert(basePayload)
        .select("*")
        .single();
    }

    const { data, error } = insertResult;
    if (error || !data) {
      throw new Error(error?.message || "Could not complete checkout in database.");
    }

    await adjustBookCopies(params.bookId, -1, params.availableCopies);
    return {
      id: data.id,
      user_id: data.user_id,
      book_id: data.book_id,
      book_title: params.bookTitle,
      book_author: params.bookAuthor,
      book_cover: params.bookCover,
      borrower_name: params.borrowerName,
      borrower_email: params.borrowerEmail,
      status: "borrowed",
      borrowed_at: data.borrowed_at,
      due_date: data.due_date,
      renew_count: 0,
      fine_amount: 0,
      fine_status: "none",
      issued_by: params.issuedBy ?? null,
    };
  }

  const localLoan: BookLoan = {
    id: `loan-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    user_id: params.userId,
    book_id: params.bookId,
    book_title: params.bookTitle,
    book_author: params.bookAuthor,
    book_cover: params.bookCover,
    borrower_name: params.borrowerName || "Library Member",
    borrower_email: params.borrowerEmail || "",
    status: "borrowed",
    borrowed_at: borrowedAt,
    due_date: dueDate,
    renew_count: 0,
    fine_amount: 0,
    fine_status: "none",
    issued_by: params.issuedBy ?? null,
  };
  const existing = readLocal<BookLoan>(LS_LOANS);
  writeLocal(LS_LOANS, [localLoan, ...existing]);
  return localLoan;
}

export async function returnBookLoan(
  loan: BookLoan,
  currentAvailableCopies?: number
): Promise<ReturnLoanResult> {
  if (loan.status === "returned") {
    return {
      finalFine: Number(loan.fine_amount) || 0,
      newAvailableCopies: typeof currentAvailableCopies === "number" ? currentAvailableCopies : null,
      nextWaitlisted: null,
    };
  }

  const returnedAt = new Date().toISOString();
  const finalFine = computeLoanFine(
    loan.due_date,
    loan.status,
    loan.fine_amount,
    loan.fine_status
  );
  const nextFineStatus: FineStatus =
    loan.fine_status === "paid" || loan.fine_status === "waived"
      ? loan.fine_status
      : finalFine > 0
      ? "unpaid"
      : "none";

  let updatedInDb = false;
  let actuallyReturned = false;

  try {
    let updateRes = await (supabase.from("loans") as any)
      .update({
        status: "returned",
        returned_at: returnedAt,
        fine_amount: finalFine,
        fine_status: nextFineStatus,
      })
      .eq("id", loan.id)
      .neq("status", "returned")
      .select("id");

    if (updateRes.error) {
      updateRes = await (supabase.from("loans") as any)
        .update({
          status: "returned",
          returned_at: returnedAt,
          fine_amount: finalFine,
        })
        .eq("id", loan.id)
        .neq("status", "returned")
        .select("id");
    }

    if (!updateRes.error) {
      updatedInDb = true;
      actuallyReturned = Array.isArray(updateRes.data) && updateRes.data.length > 0;
    }
  } catch {}

  if (!updatedInDb) {
    const existing = readLocal<BookLoan>(LS_LOANS);
    const localTarget = existing.find((l) => l.id === loan.id);
    if (!localTarget || localTarget.status !== "returned") {
      actuallyReturned = true;
      writeLocal(
        LS_LOANS,
        existing.map((l) =>
          l.id === loan.id
            ? {
                ...l,
                status: "returned",
                returned_at: returnedAt,
                fine_amount: finalFine,
                fine_status: nextFineStatus,
              }
            : l
        )
      );
    }
  }

  const newAvailableCopies = actuallyReturned
    ? await adjustBookCopies(loan.book_id, 1, currentAvailableCopies)
    : typeof currentAvailableCopies === "number"
    ? currentAvailableCopies
    : null;

  // Check FIFO waitlist for this book and notify the next waiting member
  // Always invoke the SECURITY DEFINER RPC on actual return so regular members
  // (whose RLS hides other members' reservations) still trigger the waitlist alert.
  let nextWaitlisted: BookReservation | null = null;
  if (actuallyReturned) {
    let notifiedViaRpc = false;
    try {
      const { error: rpcErr } = await (supabase.rpc as any)("notify_next_waitlisted_member", {
        p_book_id: loan.book_id,
        p_book_title: loan.book_title || "Your reserved book",
      });
      if (!rpcErr) notifiedViaRpc = true;
    } catch {}

    try {
      const allRes = await fetchAllReservations();
      nextWaitlisted =
        allRes.find(
          (r) =>
            r.book_id === loan.book_id &&
            r.status === "waiting" &&
            r.user_id !== loan.user_id
        ) || null;

      if (!notifiedViaRpc && nextWaitlisted && nextWaitlisted.user_id) {
        await createUserNotification({
          userId: nextWaitlisted.user_id,
          title: "Reserved Book Now Available",
          description: `"${loan.book_title || "Your reserved book"}" has been returned and is ready to borrow.`,
          type: "academic",
          href: `/books/${loan.book_id}`,
        });
      }
    } catch {}
  }

  return {
    finalFine,
    newAvailableCopies,
    nextWaitlisted,
  };
}

export async function renewBookLoan(loan: BookLoan): Promise<BookLoan> {
  if (loan.status === "returned") {
    throw new Error("Returned loans cannot be renewed.");
  }
  if (loan.status === "overdue" || isLoanOverdue(loan.due_date, loan.status)) {
    throw new Error(
      "Overdue loans cannot be renewed. Please return the book and settle any late fees."
    );
  }
  if (getUnpaidFineAmount(loan) > 0) {
    throw new Error("Loans with unpaid fines cannot be renewed.");
  }

  const { settings } = await fetchLibrarySettings();
  const maxRenewals = settings.maxRenewals ?? 3;
  if ((loan.renew_count || 0) >= maxRenewals) {
    throw new Error(`Maximum of ${maxRenewals} renewals reached for this loan.`);
  }

  // Block renewal if another member is waiting in the reservation queue
  // Prefer SECURITY DEFINER RPC so RLS doesn't hide other members' waitlist entries
  let checkedViaRpc = false;
  try {
    const { data: hasWaitlistRpc, error: rpcErr } = await (supabase.rpc as any)(
      "has_other_waitlist_member",
      { p_book_id: loan.book_id }
    );
    if (!rpcErr && typeof hasWaitlistRpc === "boolean") {
      checkedViaRpc = true;
      if (hasWaitlistRpc) {
        throw new Error(
          "Cannot renew: another member is waiting in the reservation queue for this book."
        );
      }
    }
  } catch (err: any) {
    if (err?.message?.includes("reservation queue")) throw err;
  }

  if (!checkedViaRpc) {
    try {
      const allRes = await fetchAllReservations();
      const hasWaitlist = allRes.some(
        (r) =>
          r.book_id === loan.book_id &&
          r.status === "waiting" &&
          r.user_id !== loan.user_id
      );
      if (hasWaitlist) {
        throw new Error(
          "Cannot renew: another member is waiting in the reservation queue for this book."
        );
      }
    } catch (err: any) {
      if (err?.message?.includes("reservation queue")) throw err;
    }
  }

  const nextDue = new Date(
    Math.max(Date.now(), new Date(loan.due_date).getTime()) + 7 * 24 * 60 * 60 * 1000
  ).toISOString();
  const nextCount = (loan.renew_count || 0) + 1;

  const isDbUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(loan.id);
  if (isDbUuid) {
    const { error } = await (supabase.from("loans") as any)
      .update({
        due_date: nextDue,
        renew_count: nextCount,
        status: "borrowed",
      })
      .eq("id", loan.id);

    if (error) {
      throw new Error(error.message || "Could not renew loan in database.");
    }
    return { ...loan, due_date: nextDue, renew_count: nextCount, status: "borrowed" };
  }

  const existing = readLocal<BookLoan>(LS_LOANS);
  writeLocal(
    LS_LOANS,
    existing.map((l) =>
      l.id === loan.id
        ? { ...l, due_date: nextDue, renew_count: nextCount, status: "borrowed" }
        : l
    )
  );
  return { ...loan, due_date: nextDue, renew_count: nextCount, status: "borrowed" };
}

export async function settleLoanFine(
  loan: BookLoan,
  action: "paid" | "waived",
  note?: string
): Promise<BookLoan> {
  if (loan.fine_status === "paid" || loan.fine_status === "waived") {
    throw new Error(`This fine has already been marked as ${loan.fine_status}.`);
  }
  const settledAt = new Date().toISOString();
  const trimmedNote = note?.trim() || (action === "paid" ? "Collected by librarian" : "Waived by admin");
  const fineAmount = computeLoanFine(loan.due_date, loan.status, loan.fine_amount);
  if (fineAmount <= 0) {
    throw new Error("There is no unpaid fine on this loan.");
  }

  const isDbUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(loan.id);
  if (isDbUuid) {
    let updateRes = await (supabase.from("loans") as any)
      .update({
        fine_amount: fineAmount,
        fine_status: action,
        fine_settled_at: settledAt,
        fine_note: trimmedNote,
      })
      .eq("id", loan.id);

    // Fallback only if fine_status column is not yet deployed (PostgreSQL 42703)
    if (updateRes.error && updateRes.error.code === "42703") {
      updateRes = await (supabase.from("loans") as any)
        .update({ fine_amount: 0 })
        .eq("id", loan.id);
    }

    if (updateRes.error) {
      throw new Error(updateRes.error.message || "Could not settle fine in database.");
    }

    return {
      ...loan,
      fine_amount: fineAmount,
      fine_status: action,
      fine_settled_at: settledAt,
      fine_note: trimmedNote,
    };
  }

  const existing = readLocal<BookLoan>(LS_LOANS);
  writeLocal(
    LS_LOANS,
    existing.map((l) =>
      l.id === loan.id
        ? {
            ...l,
            fine_amount: fineAmount,
            fine_status: action,
            fine_settled_at: settledAt,
            fine_note: trimmedNote,
          }
        : l
    )
  );
  return {
    ...loan,
    fine_amount: fineAmount,
    fine_status: action,
    fine_settled_at: settledAt,
    fine_note: trimmedNote,
  };
}

export async function fetchIssueCatalogData(): Promise<{
  books: IssueBookOption[];
  members: IssueMemberOption[];
}> {
  try {
    const [booksRes, profilesRes] = await Promise.all([
      (supabase.from("books") as any)
        .select("id, title, author, cover_url, total_copies, available_copies")
        .eq("is_archived", false)
        .order("title", { ascending: true }),
      (supabase.from("profiles") as any)
        .select("id, full_name, name, email, is_suspended")
        .order("full_name", { ascending: true }),
    ]);

    const books: IssueBookOption[] = Array.isArray(booksRes.data)
      ? booksRes.data.map((b: any) => ({
          id: b.id,
          title: b.title || "Untitled Book",
          author: b.author || "",
          cover_url: b.cover_url ?? null,
          total_copies: typeof b.total_copies === "number" ? b.total_copies : 3,
          available_copies:
            typeof b.available_copies === "number"
              ? b.available_copies
              : typeof b.total_copies === "number"
              ? b.total_copies
              : 3,
        }))
      : [];

    const members: IssueMemberOption[] = Array.isArray(profilesRes.data)
      ? profilesRes.data.map((p: any) => ({
          id: p.id,
          name: p.full_name || p.name || p.email?.split("@")[0] || "Library Member",
          email: p.email || "",
          is_suspended: Boolean(p.is_suspended),
        }))
      : [];

    return { books, members };
  } catch {
    return { books: [], members: [] };
  }
}

// ============================================================================
// 2. RESERVATIONS / WAITLIST
// ============================================================================

export async function fetchAllReservations(): Promise<BookReservation[]> {
  try {
    const { data, error } = await (supabase.from("reservations") as any)
      .select(
        "*, books(title, author, cover_url, available_copies)"
      )
      .order("created_at", { ascending: true });

    if (error) console.warn("fetchAllReservations failed:", error.message);
    if (!error && Array.isArray(data)) {
      return (await attachProfiles(data)).map((row: any) => ({
        id: row.id,
        user_id: row.user_id,
        book_id: row.book_id,
        book_title: row.books?.title || "Book",
        book_author: row.books?.author || "",
        book_cover: row.books?.cover_url ?? null,
        book_available_copies:
          typeof row.books?.available_copies === "number" ? row.books.available_copies : undefined,
        member_name: row.profiles?.full_name || row.profiles?.name || "Library Member",
        member_email: row.profiles?.email || "",
        status: row.status as ReservationStatus,
        created_at: row.created_at,
      }));
    }
  } catch {}

  return readLocal<BookReservation>(LS_RESERVATIONS);
}

export async function fetchUserReservationForBook(
  userId: string,
  bookId: string
): Promise<BookReservation | null> {
  try {
    const { data, error } = await (supabase.from("reservations") as any)
      .select("*")
      .eq("user_id", userId)
      .eq("book_id", bookId)
      .eq("status", "waiting")
      .maybeSingle();

    if (!error && data) return data as BookReservation;
  } catch {}

  return (
    readLocal<BookReservation>(LS_RESERVATIONS).find(
      (r) => r.user_id === userId && r.book_id === bookId && r.status === "waiting"
    ) || null
  );
}

export async function reserveBook(userId: string, bookId: string): Promise<BookReservation> {
  // Block suspended accounts from reserving
  try {
    const { data: profileRow } = await (supabase.from("profiles") as any)
      .select("is_suspended")
      .eq("id", userId)
      .maybeSingle();
    if (profileRow?.is_suspended) {
      throw new Error("This account is suspended and cannot join waitlists. Please contact a librarian.");
    }
  } catch (err: any) {
    if (err?.message?.includes("suspended")) throw err;
  }

  // Prevent reserving a book the user already has borrowed
  const userLoans = await fetchUserLoans(userId);
  if (userLoans.some((l) => l.book_id === bookId && l.status !== "returned")) {
    throw new Error("You already have an active loan for this book.");
  }

  // Prevent duplicate active waitlist entries
  const existingRes = await fetchUserReservationForBook(userId, bookId);
  if (existingRes) {
    return existingRes;
  }

  try {
    const { data, error } = await (supabase.from("reservations") as any)
      .insert({ user_id: userId, book_id: bookId, status: "waiting" })
      .select("*")
      .single();

    if (!error && data) return data as BookReservation;
  } catch {}

  const localRes: BookReservation = {
    id: `res-${Date.now()}`,
    user_id: userId,
    book_id: bookId,
    status: "waiting",
    created_at: new Date().toISOString(),
  };
  writeLocal(LS_RESERVATIONS, [localRes, ...readLocal<BookReservation>(LS_RESERVATIONS)]);
  return localRes;
}

export async function cancelReservation(reservationId: string): Promise<void> {
  try {
    const { error } = await (supabase.from("reservations") as any)
      .update({ status: "cancelled" })
      .eq("id", reservationId);
    if (!error) return;
  } catch {}

  writeLocal(
    LS_RESERVATIONS,
    readLocal<BookReservation>(LS_RESERVATIONS).map((r) =>
      r.id === reservationId ? { ...r, status: "cancelled" } : r
    )
  );
}

export async function fulfillReservation(
  reservation: BookReservation,
  issuedBy?: string
): Promise<BookLoan> {
  const loan = await borrowBook({
    userId: reservation.user_id,
    bookId: reservation.book_id,
    bookTitle: reservation.book_title || "Book",
    bookAuthor: reservation.book_author || "",
    bookCover: reservation.book_cover,
    borrowerName: reservation.member_name,
    borrowerEmail: reservation.member_email,
    availableCopies: reservation.book_available_copies,
    issuedBy,
  });

  try {
    const { error } = await (supabase.from("reservations") as any)
      .update({ status: "fulfilled" })
      .eq("id", reservation.id);
    if (!error) return loan;
  } catch {}

  writeLocal(
    LS_RESERVATIONS,
    readLocal<BookReservation>(LS_RESERVATIONS).map((r) =>
      r.id === reservation.id ? { ...r, status: "fulfilled" } : r
    )
  );
  return loan;
}

// ============================================================================
// 3. REAL BOOK REVIEWS & RATINGS
// ============================================================================

export async function fetchBookReviews(bookId: string): Promise<BookReview[]> {
  try {
    const { data, error } = await (supabase.from("book_reviews") as any)
      .select("*")
      .eq("book_id", bookId)
      .order("created_at", { ascending: false });

    if (!error && Array.isArray(data)) {
      return data as BookReview[];
    }
  } catch {}

  return readLocal<BookReview>(LS_REVIEWS).filter((r) => r.book_id === bookId);
}

export async function upsertBookReview(params: {
  userId: string;
  bookId: string;
  reviewerName: string;
  rating: number;
  comment: string;
}): Promise<BookReview> {
  const safeRating = Math.min(5, Math.max(1, Math.round(Number(params.rating) || 1)));
  try {
    const { data, error } = await (supabase.from("book_reviews") as any)
      .upsert(
        {
          user_id: params.userId,
          book_id: params.bookId,
          reviewer_name: params.reviewerName,
          rating: safeRating,
          comment: params.comment.trim(),
        },
        { onConflict: "user_id,book_id" }
      )
      .select("*")
      .single();

    if (!error && data) return data as BookReview;
  } catch {}

  const existing = readLocal<BookReview>(LS_REVIEWS).filter(
    (r) => !(r.user_id === params.userId && r.book_id === params.bookId)
  );
  const localReview: BookReview = {
    id: `rev-${Date.now()}`,
    user_id: params.userId,
    book_id: params.bookId,
    reviewer_name: params.reviewerName,
    rating: safeRating,
    comment: params.comment.trim(),
    created_at: new Date().toISOString(),
  };
  writeLocal(LS_REVIEWS, [localReview, ...existing]);
  return localReview;
}

// ============================================================================
// 4. CLOUD READING PROGRESS
// ============================================================================

export async function fetchReadingProgress(
  userId: string,
  bookId: string
): Promise<ReadingProgress | null> {
  try {
    const { data, error } = await (supabase.from("reading_progress") as any)
      .select("*")
      .eq("user_id", userId)
      .eq("book_id", bookId)
      .maybeSingle();

    if (!error && data) return data as ReadingProgress;
  } catch {}

  return (
    readLocal<ReadingProgress & { user_id: string }>(LS_PROGRESS).find(
      (p) => p.user_id === userId && p.book_id === bookId
    ) || null
  );
}

export async function saveReadingProgress(params: {
  userId: string;
  bookId: string;
  currentPage: number;
  totalPages: number;
}): Promise<void> {
  const updatedAt = new Date().toISOString();
  try {
    const { error } = await (supabase.from("reading_progress") as any).upsert(
      {
        user_id: params.userId,
        book_id: params.bookId,
        current_page: Math.max(1, params.currentPage),
        total_pages: Math.max(1, params.totalPages),
        updated_at: updatedAt,
      },
      { onConflict: "user_id,book_id" }
    );
    if (!error) return;
  } catch {}

  const existing = readLocal<ReadingProgress & { user_id: string }>(LS_PROGRESS).filter(
    (p) => !(p.user_id === params.userId && p.book_id === params.bookId)
  );
  writeLocal(LS_PROGRESS, [
    {
      user_id: params.userId,
      book_id: params.bookId,
      current_page: Math.max(1, params.currentPage),
      total_pages: Math.max(1, params.totalPages),
      updated_at: updatedAt,
    },
    ...existing,
  ]);
}

// ============================================================================
// 5. BOOK REQUESTS (Member Acquisition Requests)
// ============================================================================

export async function fetchBookRequests(userId?: string): Promise<BookRequest[]> {
  try {
    let query = (supabase.from("book_requests") as any)
      .select("*")
      .order("created_at", { ascending: false });
    if (userId) query = query.eq("user_id", userId);

    const { data, error } = await query;
    if (!error && Array.isArray(data)) return data as BookRequest[];
  } catch {}

  const all = readLocal<BookRequest>(LS_REQUESTS);
  return userId ? all.filter((r) => r.user_id === userId) : all;
}

export async function createBookRequest(params: {
  userId: string;
  requesterName: string;
  title: string;
  author: string;
  isbn?: string;
  notes?: string;
}): Promise<BookRequest> {
  const normalizedTitle = params.title.trim().toLowerCase();
  const existingRequests = await fetchBookRequests(params.userId);
  if (
    existingRequests.some(
      (r) =>
        r.status === "pending" &&
        r.title.trim().toLowerCase() === normalizedTitle
    )
  ) {
    throw new Error("You already have a pending acquisition request for this book.");
  }

  try {
    const { data, error } = await (supabase.from("book_requests") as any)
      .insert({
        user_id: params.userId,
        requester_name: params.requesterName,
        title: params.title.trim(),
        author: params.author.trim(),
        isbn: params.isbn?.trim() || null,
        notes: params.notes?.trim() || null,
        status: "pending",
      })
      .select("*")
      .single();

    if (!error && data) return data as BookRequest;
  } catch {}

  const localReq: BookRequest = {
    id: `req-${Date.now()}`,
    user_id: params.userId,
    requester_name: params.requesterName,
    title: params.title.trim(),
    author: params.author.trim(),
    isbn: params.isbn?.trim() || null,
    notes: params.notes?.trim() || null,
    status: "pending",
    created_at: new Date().toISOString(),
  };
  writeLocal(LS_REQUESTS, [localReq, ...readLocal<BookRequest>(LS_REQUESTS)]);
  return localReq;
}

export async function updateBookRequestStatus(
  requestId: string,
  status: BookRequestStatus
): Promise<void> {
  try {
    const { error } = await (supabase.from("book_requests") as any)
      .update({ status })
      .eq("id", requestId);
    if (!error) return;
  } catch {}

  writeLocal(
    LS_REQUESTS,
    readLocal<BookRequest>(LS_REQUESTS).map((r) => (r.id === requestId ? { ...r, status } : r))
  );
}
