/**
 * src/lib/email.server.ts
 * -----------------------
 * Edge-compatible transactional email sender using Resend HTTP API (fetch).
 * Works seamlessly on Cloudflare Workers (@opennextjs/cloudflare) & Node.js.
 */

export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
}

export interface SendEmailResult {
  sent: boolean;
  skipped?: boolean;
  id?: string;
  error?: string;
}

import { formatCurrency } from "@/lib/currency-config";

export { formatCurrency as formatServerCurrency };

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function isEmailConfigured(): boolean {
  return Boolean(process.env.RESEND_API_KEY?.trim());
}

export async function sendTransactionalEmail(params: SendEmailParams): Promise<SendEmailResult> {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) {
    return { sent: false, skipped: true, error: "RESEND_API_KEY not configured" };
  }

  const from = process.env.EMAIL_FROM?.trim() || "LibraCore Library <onboarding@resend.dev>";

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from,
        to: [params.to],
        subject: params.subject,
        html: params.html,
      }),
    });

    const data = (await res.json().catch(() => ({}))) as { id?: string; message?: string };
    if (!res.ok) {
      return { sent: false, error: data?.message || `Resend HTTP ${res.status}` };
    }

    return { sent: true, id: data?.id };
  } catch (err: any) {
    return { sent: false, error: err?.message || "Network error sending email" };
  }
}

export function buildDueReminderEmailHtml(params: {
  libraryName: string;
  memberName: string;
  bookTitle: string;
  dueDateIso: string;
  isOverdue: boolean;
  fineLabel?: string;
  loansUrl: string;
}): string {
  const dueStr = new Date(params.dueDateIso).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
  const badgeBg = params.isOverdue ? "#fee2e2" : "#fef3c7";
  const badgeColor = params.isOverdue ? "#b91c1c" : "#92400e";
  const badgeText = params.isOverdue ? "Overdue Notice" : "Due Soon Reminder";
  const headline = params.isOverdue
    ? `Your borrowed book is overdue`
    : `Reminder: Your borrowed book is due soon`;
  const bodyCopy = params.isOverdue
    ? `The loan period for <strong>${escapeHtml(params.bookTitle)}</strong> ended on <strong>${dueStr}</strong>.${
        params.fineLabel ? ` Current accrued late fee: <strong>${escapeHtml(params.fineLabel)}</strong>.` : ""
      } Please return or renew the book as soon as possible.`
    : `This is a friendly reminder that <strong>${escapeHtml(params.bookTitle)}</strong> is due on <strong>${dueStr}</strong>. You can renew it or mark it returned from your library dashboard.`;

  return `<!doctype html>
<html>
  <body style="margin:0;padding:24px;background:#f8fafc;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;color:#0f172a;">
    <div style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;padding:28px;">
      <div style="font-size:12px;font-weight:600;color:#4f46e5;margin-bottom:12px;">
        ${escapeHtml(params.libraryName)}
      </div>
      <span style="display:inline-block;padding:4px 10px;border-radius:999px;background:${badgeBg};color:${badgeColor};font-size:11px;font-weight:600;margin-bottom:14px;">
        ${badgeText}
      </span>
      <h1 style="margin:0 0 12px;font-size:18px;font-weight:600;line-height:1.35;">
        ${headline}
      </h1>
      <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;">
        Hi ${escapeHtml(params.memberName)},
      </p>
      <p style="margin:0 0 22px;font-size:14px;line-height:1.6;color:#334155;">
        ${bodyCopy}
      </p>
      <a href="${escapeHtml(params.loansUrl)}" style="display:inline-block;padding:11px 18px;background:#4f46e5;color:#ffffff;text-decoration:none;border-radius:10px;font-size:13px;font-weight:600;">
        Manage Borrowed Books
      </a>
      <p style="margin:24px 0 0;padding-top:16px;border-top:1px solid #e2e8f0;font-size:11px;color:#64748b;">
        Automated circulation notice from ${escapeHtml(params.libraryName)}.
      </p>
    </div>
  </body>
</html>`;
}
