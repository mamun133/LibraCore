import { NextRequest, NextResponse } from "next/server";
import { createClient as createServiceClient } from "@supabase/supabase-js";
import { createClient as createServerSupabase } from "@/integrations/supabase/server";
import {
  buildDueReminderEmailHtml,
  formatServerCurrency,
  isEmailConfigured,
  sendTransactionalEmail,
} from "@/lib/email.server";

export const dynamic = "force-dynamic";

const REMIND_WINDOW_HOURS = 48; // Notify loans due within 48 hours or already overdue
const DEDUPE_COOLDOWN_HOURS = 20; // Do not re-remind the same loan within 20 hours

async function authorizeRequest(req: NextRequest): Promise<{ ok: boolean; status?: number; error?: string }> {
  const cronSecret = process.env.CRON_SECRET?.trim();
  const authHeader = req.headers.get("authorization") || "";
  if (cronSecret && authHeader === `Bearer ${cronSecret}`) {
    return { ok: true };
  }

  try {
    const supabase = await createServerSupabase();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return { ok: false, status: 401, error: "Unauthorized" };
    }

    const { data: profile } = await (supabase.from("profiles") as any)
      .select("role")
      .eq("id", user.id)
      .maybeSingle();

    if (profile?.role !== "admin") {
      return { ok: false, status: 403, error: "Admin access required" };
    }

    return { ok: true };
  } catch {
    return { ok: false, status: 401, error: "Authentication check failed" };
  }
}

async function getPrivilegedDbClient(): Promise<any> {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (url && serviceKey) {
    return createServiceClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return await createServerSupabase();
}

async function runDueReminders(req: NextRequest) {
  const auth = await authorizeRequest(req);
  if (!auth.ok) {
    return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status || 401 });
  }

  const db: any = await getPrivilegedDbClient();
  const now = Date.now();
  const cutoffIso = new Date(now + REMIND_WINDOW_HOURS * 60 * 60 * 1000).toISOString();
  const cooldownMs = DEDUPE_COOLDOWN_HOURS * 60 * 60 * 1000;
  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL || req.nextUrl.origin || "http://localhost:3000").replace(/\/$/, "");
  const loansUrl = `${siteUrl}/dashboard?tab=loans`;

  // Load library settings (graceful defaults if not yet migrated)
  let libraryName = "LibraCore Digital Library";
  let dailyFineUsd = 0.5;
  let currencyCode = "USD";
  try {
    const { data: settings } = await (db.from("library_settings") as any)
      .select("repo_name, daily_fine_usd, default_currency")
      .eq("id", 1)
      .maybeSingle();
    if (settings) {
      libraryName = settings.repo_name || libraryName;
      if (settings.daily_fine_usd !== undefined && settings.daily_fine_usd !== null) {
        dailyFineUsd = Number(settings.daily_fine_usd);
      }
      currencyCode = settings.default_currency || currencyCode;
    }
  } catch {}

  // Fetch active loans due within 48h or already overdue
  const { data: loans, error: loansError } = await (db.from("loans") as any)
    .select("*, books(title), profiles:user_id(full_name, name, email)")
    .neq("status", "returned")
    .lte("due_date", cutoffIso);

  if (loansError) {
    return NextResponse.json(
      { ok: false, error: loansError.message || "Could not query active loans" },
      { status: 500 }
    );
  }

  const candidates = Array.isArray(loans) ? loans : [];
  let dueSoonCount = 0;
  let overdueCount = 0;
  let inAppSent = 0;
  let emailsSent = 0;
  let skippedRecentlyReminded = 0;

  for (const loan of candidates) {
    // Skip if reminded within cooldown window
    if (loan.last_reminded_at) {
      const lastMs = new Date(loan.last_reminded_at).getTime();
      if (!Number.isNaN(lastMs) && now - lastMs < cooldownMs) {
        skippedRecentlyReminded += 1;
        continue;
      }
    }

    const dueMs = new Date(loan.due_date).getTime();
    const isOverdue = !Number.isNaN(dueMs) && now > dueMs;
    if (isOverdue) {
      overdueCount += 1;
    } else {
      dueSoonCount += 1;
    }

    const bookTitle = loan.books?.title || "Borrowed Book";
    const memberName = loan.profiles?.full_name || loan.profiles?.name || "Library Member";
    const memberEmail: string = loan.profiles?.email || "";
    const dueDateStr = new Date(loan.due_date).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });

    const fineSettled = loan.fine_status === "paid" || loan.fine_status === "waived";
    const overdueDays = isOverdue ? Math.ceil((now - dueMs) / (1000 * 60 * 60 * 24)) : 0;
    const fineUsd = isOverdue && !fineSettled ? Number((overdueDays * dailyFineUsd).toFixed(2)) : 0;
    const fineLabel = fineUsd > 0 ? formatServerCurrency(fineUsd, currencyCode) : undefined;

    const notifTitle = isOverdue
      ? `Overdue: ${bookTitle}`
      : `Due Soon: ${bookTitle}`;
    const notifDescription = isOverdue
      ? `"${bookTitle}" was due on ${dueDateStr}.${fineLabel ? ` Accrued late fee: ${fineLabel}.` : ""} Please return or renew it.`
      : `"${bookTitle}" is due on ${dueDateStr}. Return or renew before the due date to avoid late fees.`;

    // 1. Insert real-time in-app notification
    try {
      const { error: notifErr } = await (db.from("notifications") as any).insert({
        user_id: loan.user_id,
        title: notifTitle,
        description: notifDescription,
        type: "academic",
        href: "/dashboard?tab=loans",
        read: false,
      });
      if (!notifErr) {
        inAppSent += 1;
      }
    } catch {}

    // 2. Send transactional email if RESEND_API_KEY is configured and member has an email
    if (isEmailConfigured() && memberEmail) {
      const html = buildDueReminderEmailHtml({
        libraryName,
        memberName,
        bookTitle,
        dueDateIso: loan.due_date,
        isOverdue,
        fineLabel,
        loansUrl,
      });

      const emailRes = await sendTransactionalEmail({
        to: memberEmail,
        subject: isOverdue
          ? `[Overdue] Please return "${bookTitle}" | ${libraryName}`
          : `[Reminder] "${bookTitle}" is due on ${dueDateStr} | ${libraryName}`,
        html,
      });

      if (emailRes.sent) {
        emailsSent += 1;
      }
    }

    // 3. Stamp last_reminded_at (best-effort if migration not yet applied)
    try {
      await (db.from("loans") as any)
        .update({ last_reminded_at: new Date().toISOString() })
        .eq("id", loan.id);
    } catch {}
  }

  return NextResponse.json({
    ok: true,
    checked: candidates.length,
    dueSoonCount,
    overdueCount,
    inAppSent,
    emailsSent,
    emailConfigured: isEmailConfigured(),
    skippedRecentlyReminded,
  });
}

export async function POST(req: NextRequest) {
  return runDueReminders(req);
}

export async function GET(req: NextRequest) {
  return runDueReminders(req);
}
