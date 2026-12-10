import "server-only";
import type { Mail } from "@/ops/notifications";
import { serviceDb } from "./supabase";

export type SendResult = { sent: number } | { skipped: string } | { error: string };

/**
 * Sends a plain-text mail via Resend. Never throws: a notification must not break the action that
 * triggered it. Skips when RESEND_API_KEY or MAIL_FROM is not set.
 */
export async function sendMail(to: string[], mail: Mail, fetchImpl: typeof fetch = fetch): Promise<SendResult> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.MAIL_FROM;
  const recipients = [...new Set(to.filter(Boolean))];
  if (!key || !from) return { skipped: "RESEND_API_KEY or MAIL_FROM not set" };
  if (!recipients.length) return { skipped: "no recipients" };
  try {
    // One message per recipient, so customers never see each other's addresses.
    let sent = 0;
    for (const r of recipients) {
      const res = await fetchImpl("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [r], subject: mail.subject, text: mail.text }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) {
        const body = (await res.json().catch(() => ({}))) as { message?: string };
        return { error: `Resend HTTP ${res.status}: ${body.message ?? "unknown error"}${sent ? ` (after ${sent} sent)` : ""}` };
      }
      sent++;
    }
    return { sent };
  } catch (e) {
    return { error: e instanceof Error ? e.message : "send failed" };
  }
}

export type NotifyKind = "threats" | "approvals" | "takedowns";

/**
 * E-mail addresses of an organization's members who want this kind of notification (service role: reads auth
 * users). Approval requests only go to roles that can decide. This is the single dispatch point for customer
 * notifications, so a Slack or Teams channel can be added here later without touching callers.
 */
export async function recipientsFor(orgId: string, kind: NotifyKind): Promise<string[]> {
  const db = serviceDb();
  let q = db.from("org_members").select("user_id, role, notify").eq("org_id", orgId);
  if (kind === "approvals") q = q.in("role", ["admin", "approver"]);
  const { data } = await q;
  const emails: string[] = [];
  for (const m of data ?? []) {
    if ((m.notify as Record<string, boolean> | null)?.[kind] === false) continue;
    const { data: u } = await db.auth.admin.getUserById(m.user_id);
    if (u.user?.email) emails.push(u.user.email);
  }
  return emails;
}

/** Kept for older callers: members who can approve and want approval mails. */
export const approverEmails = (orgId: string) => recipientsFor(orgId, "approvals");

/** One line for the case timeline (internal note) describing what happened to a notification. */
export function describeSend(what: string, r: SendResult): string {
  if ("sent" in r) return `${what}: e-mail sent to ${r.sent} recipient(s)`;
  if ("skipped" in r) return `${what}: no e-mail sent (${r.skipped})`;
  return `${what}: e-mail failed (${r.error})`;
}
