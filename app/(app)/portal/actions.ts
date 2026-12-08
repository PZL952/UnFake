"use server";
import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { requireMember } from "@/lib/auth";
import { sendMail } from "@/lib/mail";
import { siteOrigin } from "@/lib/origin";
import { COMPANY } from "@/lib/site";
import { serviceDb, userDb } from "@/lib/supabase";
import { authorizationScope, authorizationText, signingError } from "@/ops/authorizationText";
import { authorizationValid } from "@/ops/caseFlow";
import { authorizationSignedMail } from "@/ops/notifications";

const s = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};

/** Customer approval. approve_case() checks the approver role and the case status in the database. */
export async function approveCase(form: FormData) {
  const db = await userDb();
  const id = s(form, "id");
  if (s(form, "confirm") !== "on") redirect(`/portal/cases/${id}?error=${encodeURIComponent("Vink aan dat je akkoord gaat.")}`);
  const { error } = await db.rpc("approve_case", { p_case: id, p_note: s(form, "note").slice(0, 1000) || undefined });
  if (error) redirect(`/portal/cases/${id}?error=${encodeURIComponent(error.message.includes("not allowed") ? "Je account mag geen zaken goedkeuren." : "Goedkeuren is niet gelukt. Ververs de pagina en probeer het opnieuw.")}`);
  redirect(`/portal/cases/${id}?approved=1`);
}

/**
 * The customer signs the authorization for one brand (simple electronic signature). Only an approver of the
 * brand's organization may sign. The signed text is stored as a file; the row is written with the service
 * role because customers can read but not write authorizations.
 */
export async function signAuthorization(form: FormData) {
  const { db, user, current } = await requireMember(s(form, "org") || undefined);
  const back: (msg: string) => never = (msg) => redirect(`/portal/machtiging?error=${encodeURIComponent(msg)}`);
  if (current.role !== "approver") back("Alleen iemand met de rol Beslisser kan de machtiging tekenen.");
  const brandId = s(form, "brand_id");
  // Read through RLS: only brands of the user's own organization are visible.
  const { data: brand } = await db.from("brands").select("id, name, org_id").eq("id", brandId).eq("org_id", current.orgId).maybeSingle();
  if (!brand) back("Merk niet gevonden.");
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
