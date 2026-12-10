"use server";
import { createHash, randomUUID } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { canDecide, ORG_COOKIE, requireMember } from "@/lib/auth";
import { findOrInviteUser } from "@/lib/invite";
import { sendMail } from "@/lib/mail";
import { siteOrigin } from "@/lib/origin";
import { COMPANY } from "@/lib/site";
import { serviceDb, } from "@/lib/supabase";
import { authorizationScope, authorizationText, signingError } from "@/ops/authorizationText";
import { authorizationValid } from "@/ops/caseFlow";
import { authorizationSignedMail } from "@/ops/notifications";
import { LANG_COOKIE } from "@/site/i18n";

const s = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};

const DECISIONS = ["approved", "rejected", "info_requested", "legitimate_seller"] as const;
type Decision = (typeof DECISIONS)[number];

const safeBack = (v: string, fallback: string) => (/^\/portal(\/[\w-]*)*(\?[\w=&%-]*)?$/.test(v) ? v : fallback);

function decisionError(message: string): string {
  if (message.includes("not allowed")) return "role";
  if (message.includes("evidence changed")) return "changed";
  if (message.includes("not awaiting") || message.includes("not published") || message.includes("already requested")) return "state";
  return "generic";
}

/**
 * A customer decision on one proposed takedown, or a bulk approval of several. decide_case() in the database
 * checks role, organization, publication, status and that the evidence is the version the customer saw, and
 * writes the append-only audit record.
 */
export async function decideCase(form: FormData) {
  const { db } = await requireMember();
  const decision = s(form, "decision") as Decision;
  const back = safeBack(s(form, "back"), "/portal/approvals");
  const sep = back.includes("?") ? "&" : "?";
  if (!(DECISIONS as readonly string[]).includes(decision)) redirect(`${back}${sep}error=generic`);
  const comment = s(form, "comment").slice(0, 2000);
  // Bulk approval sends "pick" = "<case id>:<evidence version>" for every ticked case; single decisions send id + version.
  const picks = form.getAll("pick").map(String).filter(Boolean).slice(0, 50);
  const items = picks.length ? picks.map((p) => p.split(":") as [string, string]) : [[s(form, "id"), s(form, "version")] as [string, string]];
  if (decision === "approved" && s(form, "confirm") !== "on") redirect(`${back}${sep}error=confirm`);
  if (decision !== "approved" && comment.length < 3) redirect(`${back}${sep}error=comment`);
  if (picks.length && decision !== "approved") redirect(`${back}${sep}error=generic`);
  for (const [id, version] of items) {
    if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f]{64}$/.test(version ?? "")) redirect(`${back}${sep}error=generic`);
    const { error } = await db.rpc("decide_case", { p_case: id, p_decision: decision, p_comment: comment || undefined, p_evidence_version: version });
    if (error) redirect(`${back}${sep}error=${decisionError(error.message)}`);
  }
  const ops = process.env.OPS_NOTIFY_EMAIL;
  const origin = await siteOrigin();
  if (ops) await sendMail([ops], { subject: `Customer decision: ${decision} (${items.length} case${items.length > 1 ? "s" : ""})`, text: `${items.map(([id]) => `${origin}/ops/cases/${id}`).join("\n")}${comment ? `\n\nComment: ${comment}` : ""}` });
  redirect(`${back}${sep}done=${decision}`);
}

/** A message from a customer user to the Unfake team, optionally about one published case. RLS checks both. */
export async function sendMessage(form: FormData) {
  const { db, user, current } = await requireMember();
  const back = safeBack(s(form, "back"), "/portal/team");
  const sep = back.includes("?") ? "&" : "?";
  const body = s(form, "body").slice(0, 4000);
  const kind = ["message", "investigation_request", "asset_change", "info_request"].includes(s(form, "kind")) ? s(form, "kind") : "message";
  const caseId = s(form, "case_id") || null;
  if (!body) redirect(back);
  const { error } = await db.from("case_messages").insert({ org_id: current.orgId, case_id: caseId, author: user.id, author_kind: "customer", kind, body });
  if (error) redirect(`${back}${sep}error=generic`);
  const ops = process.env.OPS_NOTIFY_EMAIL;
  if (ops) await sendMail([ops], { subject: `Portal message from ${current.orgName} (${kind})`, text: `${body.slice(0, 500)}\n\n${await siteOrigin()}/ops/messages` });
  redirect(`${back}${sep}sent=1`);
}

/** The signed-in user's own e-mail preferences for the current organization. */
export async function saveNotify(form: FormData) {
  const { db, current } = await requireMember();
  const prefs = { threats: form.get("threats") === "on", approvals: form.get("approvals") === "on", takedowns: form.get("takedowns") === "on" };
  const { error } = await db.rpc("set_my_notify", { p_org: current.orgId, p_notify: prefs });
  redirect(`/portal/settings?${error ? "error=generic" : "saved=1"}`);
}

/** Customer admins change a colleague's role or remove them; set_member_role() enforces admin + last-admin rules. */
export async function changeMemberRole(form: FormData) {
  const { db, current } = await requireMember();
  if (current.role !== "admin") redirect("/portal/settings?error=role");
  const { error } = await db.rpc("set_member_role", { p_org: current.orgId, p_user: s(form, "user_id"), p_role: s(form, "role") });
  redirect(`/portal/settings?${error ? `error=${error.message.includes("at least one admin") ? "lastAdmin" : "generic"}` : "saved=1"}#team`);
}

/** Customer admins invite a colleague. The admin check runs on the server before the service role is used. */
export async function inviteColleague(form: FormData) {
  const { current } = await requireMember();
  if (current.role !== "admin") redirect("/portal/settings?error=role#team");
  const email = s(form, "email").toLowerCase();
  const role = ["admin", "approver", "viewer"].includes(s(form, "role")) ? s(form, "role") : "viewer";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 320) redirect("/portal/settings?error=email#team");
  const found = await findOrInviteUser(email);
  if ("error" in found) redirect("/portal/settings?error=generic#team");
  const admin = serviceDb();
  const { error } = await admin.from("org_members").upsert({ org_id: current.orgId, user_id: found.userId, role }, { onConflict: "org_id,user_id", ignoreDuplicates: true });
  redirect(`/portal/settings?${error ? "error=generic" : "invited=1"}#team`);
}

export async function switchOrg(form: FormData) {
  const { memberships } = await requireMember();
  const org = s(form, "org");
  if (memberships.some((m) => m.orgId === org)) (await cookies()).set(ORG_COOKIE, org, { httpOnly: true, sameSite: "lax", secure: true, path: "/", maxAge: 60 * 60 * 24 * 365 });
  redirect("/portal");
}

export async function setLanguage(form: FormData) {
  const lang = s(form, "lang") === "en" ? "en" : "nl";
  (await cookies()).set(LANG_COOKIE, lang, { sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365 });
  const back = (await headers()).get("referer");
  let path = "/portal";
  try {
    if (back) path = safeBack(new URL(back).pathname, "/portal");
  } catch {}
  redirect(path);
}

/**
 * The customer signs the authorization for one brand (simple electronic signature). Only an approver of the
 * brand's organization may sign. The signed text is stored as a file; the row is written with the service
 * role because customers can read but not write authorizations.
 */
export async function signAuthorization(form: FormData) {
  const { db, user, current } = await requireMember(s(form, "org") || undefined);
  const back: (msg: string) => never = (msg) => redirect(`/portal/machtiging?error=${encodeURIComponent(msg)}`);
  if (!canDecide(current.role)) back("Alleen iemand met de rol Beslisser kan de machtiging tekenen.");
  const brandId = s(form, "brand_id");
  // Read through RLS: only brands of the user's own organization are visible.
  const { data: brand } = await db.from("portal_brands").select("id, name, org_id").eq("id", brandId).eq("org_id", current.orgId).maybeSingle();
  if (!brand?.id || !brand.org_id || !brand.name) back("Merk niet gevonden.");
  const f = {
    signatoryName: s(form, "signatory_name").slice(0, 200),
    signatoryRole: s(form, "signatory_role").slice(0, 200),
    ipRights: s(form, "ip_rights").slice(0, 500),
    authorized: s(form, "authorized") === "on",
    agree: s(form, "agree") === "on",
  };
  const err = signingError(f);
  if (err) back(err);
  const admin = serviceDb();
  const { data: existing } = await admin.from("authorizations").select("valid_from, valid_until, revoked_at").eq("brand_id", brand.id);
  if ((existing ?? []).some((a) => authorizationValid(a))) redirect("/portal/machtiging?signed=1");
  const signedAt = new Date().toISOString();
  const text = authorizationText({
    orgName: current.orgName,
    brandName: brand.name,
    signatoryName: f.signatoryName,
    signatoryRole: f.signatoryRole,
    ipRights: f.ipRights,
    agentName: COMPANY.legalName ?? COMPANY.name,
    signerEmail: user.email ?? user.id,
    signedAt,
  });
  const bytes = Buffer.from(text, "utf8");
  const sha = createHash("sha256").update(bytes).digest("hex");
  const path = `${brand.org_id}/authorizations/${brand.id}/${randomUUID()}-machtiging-${sha.slice(0, 12)}.txt`;
  const { error: upErr } = await admin.storage.from("evidence").upload(path, bytes, { contentType: "text/plain; charset=utf-8", upsert: false });
  if (upErr) back("Opslaan is niet gelukt. Probeer het opnieuw.");
  const { error } = await admin.from("authorizations").insert({
    org_id: brand.org_id,
    brand_id: brand.id,
    signatory_name: f.signatoryName,
    signatory_role: f.signatoryRole,
    scope: authorizationScope(brand.name),
    ip_rights: f.ipRights,
    valid_from: signedAt.slice(0, 10),
    document_path: path,
    recorded_by: user.id,
  });
  if (error) back("Opslaan is niet gelukt. Probeer het opnieuw.");
  const ops = process.env.OPS_NOTIFY_EMAIL;
  if (ops) await sendMail([ops], authorizationSignedMail({ org: current.orgName, brand: brand.name, signatory: f.signatoryName, url: `${await siteOrigin()}/ops/brands/${brand.id}` }));
  redirect("/portal/machtiging?signed=1");
}

/** Opens the signed authorization text of the user's own organization (short-lived link). */
export async function openAuthorization(form: FormData) {
  const { db, current } = await requireMember(s(form, "org") || undefined);
  // RLS: the row is only visible to members of its organization.
  const { data: a } = await db.from("authorizations").select("document_path").eq("id", s(form, "id")).eq("org_id", current.orgId).maybeSingle();
  if (!a?.document_path) redirect(`/portal/machtiging?error=${encodeURIComponent("Document niet gevonden.")}`);
  const { data } = await serviceDb().storage.from("evidence").createSignedUrl(a.document_path, 60);
  if (!data) redirect(`/portal/machtiging?error=${encodeURIComponent("Document niet gevonden.")}`);
  redirect(data.signedUrl);
}
