"use server";
import { createHash, randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { Budget } from "@/discovery/budget";
import { parseProductLine } from "@/discovery/priceCheck";
import { fetchErrorReason, safeFetch } from "@/discovery/safeFetch";
import { resolve } from "@/discovery/sources/dns";
import { rdapDomain, rdapIp } from "@/discovery/sources/rdap";
import { UrlscanError, urlscanCapture, urlscanConfigured } from "@/discovery/sources/urlscan";
import { requireStaff } from "@/lib/auth";
import type { Database } from "@/lib/database.types";
import { approverEmails, describeSend, sendMail } from "@/lib/mail";
import { siteOrigin } from "@/lib/origin";
import { serviceDb } from "@/lib/supabase";
import { authorizationValid, type CaseStatus, transitionBlocker } from "@/ops/caseFlow";
import { fillCategoryTerms, termsBudget } from "@/ops/categoryTerms";
import { type AbuseContacts, COMPLAINT_TEMPLATES, draftComplaint, isTemplateKey, observationsFromFacts, templateRecipient } from "@/ops/complaint";
import { normalizeWebsite, prospectsFromCsv } from "@/ops/csv";
import { enqueueScan } from "@/ops/jobs";
import { brandProfile, defaultDomainTokens, nameFromWebAddress } from "@/ops/mapping";
import { approvalNeededMail, removedMail } from "@/ops/notifications";
import { describeObservation, judgeTarget, observeTarget } from "@/ops/recheck";
import { renderedCheck } from "@/ops/urlscanFinding";

const s = (f: FormData, k: string) => {
  const v = f.get(k);
  return typeof v === "string" ? v.trim() : "";
};
const opt = (f: FormData, k: string) => s(f, k) || null;
const list = (f: FormData, k: string) =>
  s(f, k)
    .split(/[\n,]+/)
    .map((x) => x.trim())
    .filter(Boolean);
const domains = (f: FormData, k: string) =>
  list(f, k)
    .map((d) => d.toLowerCase().replace(/^https?:\/\//, "").replace(/^www\./, "").replace(/\/.*$/, ""))
    .filter((d) => d.includes("."));

/** Navigate back to the clean page (drops any stale ?error= from an earlier failed action). */
function done(path: string): never {
  redirect(path);
}

function fail(path: string, msg: string): never {
  redirect(`${path}${path.includes("?") ? "&" : "?"}error=${encodeURIComponent(msg)}`);
}

/** Customer page path, keeping the tab the form was posted from (hidden "tab" field). */
function orgPath(form: FormData, orgId: string) {
  const tab = s(form, "tab");
  return /^[a-z]+$/.test(tab) ? `/ops/orgs/${orgId}?tab=${tab}` : `/ops/orgs/${orgId}`;
}

// ------------------------------------------------------------------ organizations / prospects
export async function createOrg(form: FormData) {
  const { db, user } = await requireStaff();
  const name = s(form, "name");
  if (!name) fail("/ops/orgs?stage=prospect", "name is required");
  const rawSite = s(form, "website");
  const website = rawSite ? normalizeWebsite(rawSite) : null;
  if (rawSite && !website) fail("/ops/orgs?stage=prospect", "invalid website");
  const { data, error } = await db
    .from("organizations")
    .insert({ name, website, contact_name: opt(form, "contact_name"), contact_email: opt(form, "contact_email"), country: opt(form, "country"), notes: opt(form, "notes"), source: "manual", created_by: user.id })
    .select("id")
    .single();
  if (error) fail("/ops/orgs?stage=prospect", error.code === "23505" ? "an organization with this website already exists" : error.message);
  redirect(`/ops/orgs/${data.id}`);
}

export async function importProspects(form: FormData) {
  const { db, user } = await requireStaff();
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) fail("/ops/orgs?stage=prospect", "choose a CSV file");
  if (file.size > 2_000_000) fail("/ops/orgs?stage=prospect", "CSV larger than 2 MB");
  const { rows, errors } = prospectsFromCsv(await file.text());
  const source = `csv-import ${new Date().toISOString().slice(0, 10)} ${file.name.slice(0, 80)}`;
  // Skip websites that already exist (dedupe across imports).
  const sites = rows.map((r) => r.website).filter((w): w is string => !!w);
  const existing = new Set<string>();
  for (let i = 0; i < sites.length; i += 200) {
    const { data } = await db.from("organizations").select("website").in("website", sites.slice(i, i + 200));
    for (const d of data ?? []) if (d.website) existing.add(d.website.toLowerCase());
  }
  const fresh = rows.filter((r) => !r.website || !existing.has(r.website));
  let inserted = 0;
  for (let i = 0; i < fresh.length; i += 200) {
    const { error, count } = await db
      .from("organizations")
      .insert(fresh.slice(i, i + 200).map((r) => ({ ...r, source, created_by: user.id })), { count: "exact" });
    if (error) fail("/ops/orgs?stage=prospect", `import stopped after ${inserted} rows: ${error.message}`);
    inserted += count ?? 0;
  }
  const msg = `Imported ${inserted} prospects; ${rows.length - fresh.length} already existed; ${errors.length} rows with problems${errors.length ? ` (first: line ${errors[0]?.line} ${errors[0]?.reason})` : ""}.`;
  redirect(`/ops/orgs?stage=prospect&notice=${encodeURIComponent(msg)}`);
}

export async function updateOrg(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const rawSite = s(form, "website");
  const website = rawSite ? normalizeWebsite(rawSite) : null;
  const { error } = await db
    .from("organizations")
    .update({ name: s(form, "name"), website, contact_name: opt(form, "contact_name"), contact_email: opt(form, "contact_email"), country: opt(form, "country"), notes: opt(form, "notes"), updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) fail(orgPath(form, id), error.message);
  done(orgPath(form, id));
}

export async function setStage(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const stage = s(form, "stage") as "prospect" | "customer" | "churned" | "disqualified";
  const patch: Database["public"]["Tables"]["organizations"]["Update"] = { stage, updated_at: new Date().toISOString() };
  if (stage === "customer") {
    const plan = s(form, "plan") as "protect" | "growth" | "custom";
    const fee = Number(s(form, "monthly_fee_eur"));
    if (!["protect", "growth", "custom"].includes(plan) || !(fee > 0)) fail(orgPath(form, id), "choose a plan and a monthly fee");
    Object.assign(patch, { plan, monthly_fee_eur: fee, converted_at: new Date().toISOString() });
  }
  const { error } = await db.from("organizations").update(patch).eq("id", id);
  if (error) fail(orgPath(form, id), error.message);
  done(orgPath(form, id));
}

// ------------------------------------------------------------------ brands
function brandFields(form: FormData) {
  // One product per line (names and prices may contain commas).
  const products = s(form, "products")
    .split("\n")
    .map((line) => parseProductLine(line))
    .filter((p) => p !== undefined);
  const typed = s(form, "name");
  // A website typed as the name ("https://merrachi.com") would make every search and lookalike check useless.
  const name = nameFromWebAddress(typed) ?? typed;
  const tokens = list(form, "domain_tokens").map((t) => t.toLowerCase()).filter((t) => !/^https?/.test(t));
  return {
    name,
    domain_tokens: tokens.length ? tokens : defaultDomainTokens(name),
    aliases: list(form, "aliases"),
    official_domains: domains(form, "official_domains"),
    authorized_domains: domains(form, "authorized_domains"),
    keywords: list(form, "keywords"),
    category_terms: list(form, "category_terms").map((t) => t.toLowerCase()),
    countries: list(form, "countries").map((c) => c.toUpperCase().slice(0, 2)),
    products,
  };
}

export async function createBrand(form: FormData) {
  const { db } = await requireStaff();
  const orgId = s(form, "org_id");
  const fields = brandFields(form);
  if (!fields.name || !fields.official_domains.length) fail(orgPath(form, orgId), "brand name and at least one official domain are required");
  try {
    brandProfile({ id: "check", ...fields });
  } catch (e) {
    fail(orgPath(form, orgId), `invalid brand: ${(e as Error).message.slice(0, 200)}`);
  }
  const { data, error } = await db.from("brands").insert({ org_id: orgId, ...fields }).select("*").single();
  if (error) fail(orgPath(form, orgId), error.message);
  // No product words entered: the AI suggests them from the official site (a few seconds; the brand is saved either way).
  if (!fields.category_terms.length) {
    const t = await fillCategoryTerms(db, data, termsBudget(), { onlyIfEmpty: true });
    if ("reason" in t) redirect(`/ops/brands/${data.id}?error=${encodeURIComponent(`Product words could not be suggested: ${t.reason}`)}`);
    redirect(`/ops/brands/${data.id}?terms=ai`);
  }
  redirect(`/ops/brands/${data.id}`);
}

/** Replaces the brand's product words with a fresh AI suggestion (operator button on the brand page). */
export async function suggestBrandTerms(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const { data: brand } = await db.from("brands").select("*").eq("id", id).single();
  if (!brand) fail("/ops", "brand not found");
  const t = await fillCategoryTerms(db, brand, termsBudget());
  if ("reason" in t) fail(`/ops/brands/${id}`, `Product words could not be suggested: ${t.reason}`);
  redirect(`/ops/brands/${id}?terms=ai`);
}

export async function updateBrand(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const fields = brandFields(form);
  const n = (k: string, d: number) => (s(form, k) === "" ? d : Number(s(form, k)));
  const { error } = await db
    .from("brands")
    .update({
      ...fields,
      monitoring_enabled: form.get("monitoring_enabled") === "on",
      monitoring_interval_hours: n("monitoring_interval_hours", 24),
      max_paid_requests_per_run: n("max_paid_requests_per_run", 30),
      max_ai_calls_per_run: n("max_ai_calls_per_run", 20),
      max_usd_per_run: n("max_usd_per_run", 1.1),
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);
  if (error) fail(`/ops/brands/${id}`, error.message);
  done(`/ops/brands/${id}`);
}

export async function startScan(form: FormData) {
  const { db, user } = await requireStaff();
  const brandId = s(form, "brand_id");
  const { data: brand } = await db.from("brands").select("id, org_id, organizations(stage)").eq("id", brandId).single();
  if (!brand) fail("/ops", "brand not found");
  // Jobs are service-role only; staff identity was verified above.
  const r = await enqueueScan(serviceDb(), {
    orgId: brand.org_id,
    brandId,
    kind: brand.organizations?.stage === "customer" ? "manual" : "prospect",
    options: { search: form.get("search") === "on", typos: form.get("typos") === "on", nrdDays: Math.min(7, Math.max(0, Number(s(form, "nrd_days") || 2))) },
    requestedBy: user.id,
  });
  if ("error" in r) fail(`/ops/brands/${brandId}`, r.error ?? "could not queue scan");
  redirect(`/ops/scans/${r.scanId}`);
}

// ------------------------------------------------------------------ authorization
export async function addAuthorization(form: FormData) {
  const { db, user } = await requireStaff();
  const brandId = s(form, "brand_id");
  const { data: brand } = await db.from("brands").select("org_id").eq("id", brandId).single();
  if (!brand) fail("/ops", "brand not found");
  let documentPath: string | null = null;
  const file = form.get("document");
  if (file instanceof File && file.size > 0) {
    const up = await uploadFile(db, brand.org_id, `authorizations/${brandId}`, file);
    if ("error" in up) fail(`/ops/brands/${brandId}`, up.error ?? "upload failed");
    documentPath = up.path;
  }
  const { error } = await db.from("authorizations").insert({
    org_id: brand.org_id,
    brand_id: brandId,
    signatory_name: s(form, "signatory_name"),
    signatory_role: opt(form, "signatory_role"),
    scope: s(form, "scope"),
    ip_rights: opt(form, "ip_rights"),
    valid_from: s(form, "valid_from"),
    valid_until: opt(form, "valid_until"),
    document_path: documentPath,
    recorded_by: user.id,
  });
  if (error) fail(`/ops/brands/${brandId}`, error.message);
  done(`/ops/brands/${brandId}`);
}

export async function revokeAuthorization(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const { data } = await db.from("authorizations").update({ revoked_at: new Date().toISOString() }).eq("id", id).select("brand_id").single();
  done(`/ops/brands/${data?.brand_id}`);
}

// ------------------------------------------------------------------ findings review
export async function reviewFinding(form: FormData) {
  const { db, user } = await requireStaff();
  // The queue groups URLs per domain, so a quick review can carry several ids (also comma-joined, from bulk checkboxes).
  const ids = form
    .getAll("id")
    .flatMap((v) => String(v).split(","))
    .map((v) => v.trim())
    .filter(Boolean)
    .slice(0, 1000);
  const back = s(form, "back");
  if (!ids.length) {
    if (back.startsWith("/ops/")) fail(back, "select at least one finding");
    fail("/ops/findings", "select at least one finding");
  }
  const id = ids[0] ?? "";
  const status = s(form, "review_status") as "new" | "confirmed_threat" | "watch" | "dismissed";
  const { error } = await db
    .from("findings")
    .update({ review_status: status, review_note: opt(form, "review_note"), reviewed_by: user.id, reviewed_at: new Date().toISOString(), visible_to_customer: form.get("visible_to_customer") === "on" })
    .in("id", ids);
  if (error) fail(`/ops/findings/${id}`, error.message);
  if (back.startsWith("/ops/")) redirect(back);
  done(`/ops/findings/${id}`);
}

// ------------------------------------------------------------------ cases
export async function createCase(form: FormData) {
  const { db, user } = await requireStaff();
  const findingId = s(form, "finding_id");
  const { data: f } = await db.from("findings").select("id, org_id, brand_id, url, category, registrable_domain").eq("id", findingId).single();
  if (!f) fail("/ops/findings", "finding not found");
  const { data: c, error } = await db
    .from("cases")
    .insert({ org_id: f.org_id, brand_id: f.brand_id, finding_id: f.id, title: s(form, "title") || `${f.registrable_domain}: ${f.category ?? "review"}`, target_url: f.url, threat_type: f.category, created_by: user.id })
    .select("id")
    .single();
  if (error) fail(`/ops/findings/${findingId}`, error.message);
  await db.from("findings").update({ review_status: "confirmed_threat", reviewed_by: user.id, reviewed_at: new Date().toISOString() }).eq("id", f.id).eq("review_status", "new");
  // Screenshots taken on the finding (urlscan) become the case's first evidence.
  await db.from("evidence").update({ case_id: c.id }).eq("finding_id", f.id).is("case_id", null);
  await db.from("case_events").insert({ case_id: c.id, org_id: f.org_id, kind: "note", note: "Case opened from finding", actor: user.id });
  redirect(`/ops/cases/${c.id}`);
}

/** Screenshot + rendered page via urlscan.io for a finding whose site refuses our own fetch; re-scores it. */
export async function checkFindingViaUrlscan(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "finding_id");
  if (!urlscanConfigured()) fail(`/ops/findings/${id}`, "needs URLSCAN_API_KEY (free urlscan.io account) in the environment");
  const r = await renderedCheck(db, id, { actor: user.id });
  if (!r.ok) fail(`/ops/findings/${id}`, r.note);
  redirect(`/ops/findings/${id}?note=${encodeURIComponent(r.note)}`);
}

export async function changeCaseStatus(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "id");
  const to = s(form, "to") as CaseStatus;
  const { data: c } = await db.from("cases").select("*").eq("id", id).single();
  if (!c) fail("/ops/cases", "case not found");
  const [{ data: auths }, { count: evidenceCount }, { count: submitted }, { data: lastVerification }] = await Promise.all([
    db.from("authorizations").select("valid_from, valid_until, revoked_at").eq("brand_id", c.brand_id),
    db.from("evidence").select("id", { count: "exact", head: true }).eq("case_id", id),
    db.from("complaints").select("id", { count: "exact", head: true }).eq("case_id", id).eq("status", "submitted"),
    db.from("case_events").select("created_at, note").eq("case_id", id).eq("kind", "verification").order("created_at", { ascending: false }).limit(1).maybeSingle(),
  ]);
  const verifiedSinceSubmit = lastVerification && Date.parse(lastVerification.created_at) > Date.parse(c.updated_at) ? { checkedAt: lastVerification.created_at, observation: lastVerification.note ?? "" } : undefined;
  const blocker = transitionBlocker(c.status as CaseStatus, to, {
    hasValidAuthorization: (auths ?? []).some((a) => authorizationValid(a)),
    hasEvidence: (evidenceCount ?? 0) > 0,
    hasSubmittedComplaint: (submitted ?? 0) > 0,
    verification: verifiedSinceSubmit,
  });
  if (blocker) fail(`/ops/cases/${id}`, blocker);
  const { error } = await db.from("cases").update({ status: to, updated_at: new Date().toISOString() }).eq("id", id).eq("status", c.status);
  if (error) fail(`/ops/cases/${id}`, error.message);
  await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "status_change", from_status: c.status, to_status: to, note: opt(form, "note"), actor: user.id });
  if (to === "awaiting_approval" || to === "removed") {
    const { data: b } = await db.from("brands").select("name").eq("id", c.brand_id).single();
    const p = { brand: b?.name ?? "", title: c.title, url: `${await siteOrigin()}/portal/cases/${id}` };
    const result = await sendMail(await approverEmails(c.org_id), to === "awaiting_approval" ? approvalNeededMail(p) : removedMail(p));
    await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "note", note: describeSend(to === "awaiting_approval" ? "Approval request" : "Removal notice", result), actor: user.id });
  }
  done(`/ops/cases/${id}`);
}

/** Records approval the customer gave outside the portal (e.g. by email). The note must say where. */
export async function recordApproval(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const note = s(form, "note");
  if (note.length < 10) fail(`/ops/cases/${id}`, "describe how and when the customer approved (e.g. 'email from J. Jansen 2026-12-01')");
  const { error } = await db.rpc("approve_case", { p_case: id, p_note: `Recorded by operator: ${note}` });
  if (error) fail(`/ops/cases/${id}`, error.message);
  done(`/ops/cases/${id}`);
}

export async function addCaseNote(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "id");
  const kind = s(form, "kind") === "response_received" ? "response_received" : "note";
  const { data: c } = await db.from("cases").select("org_id").eq("id", id).single();
  if (!c || !s(form, "note")) fail(`/ops/cases/${id}`, "note is empty");
  await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind, note: s(form, "note"), actor: user.id });
  done(`/ops/cases/${id}`);
}

const ALLOWED_UPLOAD = /^(image\/(png|jpeg|webp)|application\/pdf|text\/(plain|html)|message\/rfc822)$/;

async function uploadFile(db: Awaited<ReturnType<typeof requireStaff>>["db"], orgId: string, folder: string, file: File | Blob, name?: string) {
  const fileName = (name ?? (file instanceof File ? file.name : "file")).replace(/[^\w.-]+/g, "_").slice(0, 100);
  if (file.size > 10_000_000) return { error: "file larger than 10 MB" };
  if (!ALLOWED_UPLOAD.test(file.type)) return { error: `file type ${file.type || "unknown"} not allowed (png, jpeg, webp, pdf, txt, html, eml)` };
  const bytes = Buffer.from(await file.arrayBuffer());
  const sha256 = createHash("sha256").update(bytes).digest("hex");
  const path = `${orgId}/${folder}/${randomUUID()}-${fileName}`;
  const { error } = await db.storage.from("evidence").upload(path, bytes, { contentType: file.type, upsert: false });
  if (error) return { error: error.message };
  return { path, sha256, fileName, bytes: bytes.length, contentType: file.type };
}

export async function uploadEvidence(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "case_id");
  const { data: c } = await db.from("cases").select("org_id, finding_id, target_url").eq("id", id).single();
  if (!c) fail("/ops/cases", "case not found");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) fail(`/ops/cases/${id}`, "choose a file");
  const up = await uploadFile(db, c.org_id, id, file);
  if ("error" in up) fail(`/ops/cases/${id}`, up.error ?? "upload failed");
  const kind = (["screenshot", "html", "document", "test_purchase", "other"].includes(s(form, "kind")) ? s(form, "kind") : "other") as "screenshot";
  await db.from("evidence").insert({
    org_id: c.org_id, case_id: id, finding_id: c.finding_id, kind, storage_path: up.path, file_name: up.fileName, content_type: up.contentType, bytes: up.bytes, sha256: up.sha256,
    source_url: opt(form, "source_url") ?? c.target_url, captured_at: opt(form, "captured_at") ? new Date(s(form, "captured_at")).toISOString() : null, description: opt(form, "description"), uploaded_by: user.id,
  });
  await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "evidence_added", note: `${kind}: ${up.fileName} (sha256 ${up.sha256.slice(0, 12)}…)`, actor: user.id });
  done(`/ops/cases/${id}`);
}

/** Fetches the target (SSRF-guarded, no JS) and stores the raw HTML as hashed evidence. */
export async function captureHtml(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "case_id");
  const { data: c } = await db.from("cases").select("org_id, finding_id, target_url").eq("id", id).single();
  if (!c) fail("/ops/cases", "case not found");
  const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 10 });
  const res = await safeFetch(c.target_url, budget, { maxBytes: 3_000_000 }).catch((e) => e as Error);
  const capturedAt = new Date().toISOString();
  if (res instanceof Error) {
    await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "note", note: `HTML capture failed: ${fetchErrorReason(res)}`, actor: user.id });
    fail(`/ops/cases/${id}`, `capture failed: ${fetchErrorReason(res)}`);
  }
  const header = `<!-- Captured by Unfake ${capturedAt} from ${c.target_url}; final URL ${res.finalUrl}; HTTP ${res.status}; redirects: ${res.chain.join(" -> ")} -->\n`;
  const up = await uploadFile(db, c.org_id, id, new Blob([header + res.body], { type: "text/html" }), `capture-${capturedAt.slice(0, 19).replace(/:/g, "")}.html`);
  if ("error" in up) fail(`/ops/cases/${id}`, up.error ?? "upload failed");
  await db.from("evidence").insert({
    org_id: c.org_id, case_id: id, finding_id: c.finding_id, kind: "html", storage_path: up.path, file_name: up.fileName, content_type: "text/html", bytes: up.bytes, sha256: up.sha256,
    source_url: res.finalUrl, captured_at: capturedAt, description: `Automatic HTML capture (HTTP ${res.status}, no JavaScript executed)`, uploaded_by: user.id,
  });
  await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "evidence_added", note: `HTML capture HTTP ${res.status} (sha256 ${up.sha256.slice(0, 12)}…)`, actor: user.id });
  done(`/ops/cases/${id}`);
}

/**
 * Screenshot (and rendered DOM) via urlscan.io: their browser runs the page's JavaScript, not ours.
 * Stored as hashed evidence like any upload; the urlscan result URL is kept as an independent reference.
 */
export async function captureScreenshot(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "case_id");
  const { data: c } = await db.from("cases").select("org_id, finding_id, target_url").eq("id", id).single();
  if (!c) fail("/ops/cases", "case not found");
  if (!urlscanConfigured()) fail(`/ops/cases/${id}`, "screenshots need URLSCAN_API_KEY (free urlscan.io account) in the environment");
  const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 40 });
  const cap = await urlscanCapture(c.target_url, budget).catch((e) => e as Error);
  if (cap instanceof Error) {
    const reason = cap instanceof UrlscanError ? cap.message : "urlscan request failed";
    await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "note", note: `Screenshot failed: ${reason}`, actor: user.id });
    fail(`/ops/cases/${id}`, `screenshot failed: ${reason}`);
  }
  const capturedAt = new Date().toISOString();
  const stamp = capturedAt.slice(0, 19).replace(/:/g, "");
  const where = `${cap.finalUrl ?? c.target_url}${cap.status ? ` (HTTP ${cap.status})` : ""}${cap.ip ? `, IP ${cap.ip}${cap.country ? ` ${cap.country}` : ""}` : ""}`;
  const shot = await uploadFile(db, c.org_id, id, new Blob([Buffer.from(cap.screenshot)], { type: "image/png" }), `screenshot-${stamp}.png`);
  if ("error" in shot) fail(`/ops/cases/${id}`, shot.error ?? "upload failed");
  await db.from("evidence").insert({
    org_id: c.org_id, case_id: id, finding_id: c.finding_id, kind: "screenshot", storage_path: shot.path, file_name: shot.fileName, content_type: "image/png", bytes: shot.bytes, sha256: shot.sha256,
    source_url: cap.finalUrl ?? c.target_url, captured_at: capturedAt, description: `Screenshot by urlscan.io (${cap.visibility} scan ${cap.resultUrl}) of ${where}`, uploaded_by: user.id,
  });
  let note = `Screenshot via urlscan.io (sha256 ${shot.sha256.slice(0, 12)}…), ${cap.resultUrl}`;
  if (cap.dom) {
    const header = `<!-- Rendered DOM captured by urlscan.io scan ${cap.uuid} for Unfake ${capturedAt}; page ${where} -->\n`;
    const dom = await uploadFile(db, c.org_id, id, new Blob([header + cap.dom], { type: "text/html" }), `rendered-dom-${stamp}.html`);
    if (!("error" in dom)) {
      await db.from("evidence").insert({
        org_id: c.org_id, case_id: id, finding_id: c.finding_id, kind: "html", storage_path: dom.path, file_name: dom.fileName, content_type: "text/html", bytes: dom.bytes, sha256: dom.sha256,
        source_url: cap.finalUrl ?? c.target_url, captured_at: capturedAt, description: `Rendered page (after JavaScript) from urlscan.io scan ${cap.resultUrl}`, uploaded_by: user.id,
      });
      note += `; rendered DOM (sha256 ${dom.sha256.slice(0, 12)}…)`;
    }
  }
  await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "evidence_added", note, actor: user.id });
  done(`/ops/cases/${id}`);
}

/** Re-checks the target URL and records what was observed. The operator decides "removed" afterwards. */
export async function verifyTarget(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "case_id");
  const { data: c } = await db.from("cases").select("org_id, target_url, brand_id, brands(*)").eq("id", id).single();
  if (!c?.brands) fail("/ops/cases", "case not found");
  const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 10 });
  const o = await observeTarget(c.target_url, brandProfile(c.brands), budget);
  const { outcome, reasons } = judgeTarget(o);
  await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "verification", note: describeObservation(o), data: { checkedAt: new Date().toISOString(), outcome, reasons }, actor: user.id });
  done(`/ops/cases/${id}`);
}

/**
 * Looks up the registrar's and the hosting network's abuse contacts via RDAP (free) and stores them on
 * the finding. Only role mailboxes are kept (abuse@, noc@, ...); personal contacts are never stored.
 */
export async function lookupAbuseContacts(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "case_id");
  const { data: c } = await db.from("cases").select("org_id, target_url, finding_id, findings(id, registrable_domain, facts)").eq("id", id).single();
  if (!c) fail("/ops/cases", "case not found");
  let host: string;
  try {
    host = new URL(c.target_url).hostname;
  } catch {
    fail(`/ops/cases/${id}`, "target URL is not a valid URL");
  }
  const domain = c.findings?.registrable_domain ?? host;
  const budget = new Budget({ maxPaidRequests: 0, maxAiCalls: 0, maxEstimatedUsd: 0, maxFreeRequests: 10 });
  const rd = await rdapDomain(domain, budget);
  const ip = ((await resolve(host, "A", budget)) ?? [])[0];
  const net = ip ? await rdapIp(ip, budget) : {};
  const found: AbuseContacts = {
    registrar: rd.registrar,
    registrarAbuseEmail: rd.registrarAbuseEmail,
    ipNetwork: net.network,
    hostAbuseEmail: net.abuseEmail,
    hostAbuseForm: net.abuseForm,
  };
  if (c.findings) {
    const facts = (c.findings.facts ?? {}) as { domain?: Record<string, unknown> };
    const merged = { ...facts, domain: { resolves: Boolean(ip), a: ip ? [ip] : [], mx: false, ...facts.domain, ...Object.fromEntries(Object.entries(found).filter(([, v]) => v)) } };
    await db.from("findings").update({ facts: merged as Database["public"]["Tables"]["findings"]["Update"]["facts"] }).eq("id", c.findings.id);
  }
  const parts = [
    `registrar ${found.registrar ?? "unknown"}: ${found.registrarAbuseEmail ?? (rd.status === "ok" ? "no abuse mailbox in RDAP" : `RDAP ${rd.status}`)}`,
    `host ${found.ipNetwork ?? (ip ? "unknown" : "no IP")}: ${[found.hostAbuseForm, found.hostAbuseEmail].filter(Boolean).join(" / ") || "no abuse mailbox in RDAP"}`,
  ];
  await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "note", note: `Abuse contacts looked up (RDAP): ${parts.join("; ")}`, actor: user.id });
  done(`/ops/cases/${id}`);
}

export async function createComplaintDraft(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "case_id");
  // "template" picks a platform template; older forms sent "channel" (registrar/host/other map to a template of the same name).
  const key = s(form, "template") || s(form, "channel") || "registrar";
  if (!isTemplateKey(key)) fail(`/ops/cases/${id}`, `unknown complaint template: ${key}`);
  const tpl = COMPLAINT_TEMPLATES[key];
  const channel = tpl.channel;
  const { data: c } = await db.from("cases").select("*, brands(name), organizations(name), findings(facts, inspected_at)").eq("id", id).single();
  if (!c) fail("/ops/cases", "case not found");
  // An empty recipient means: the template's fixed form, else the abuse contact found for its channel (registrar or host).
  const known = ((c.findings?.facts ?? {}) as { domain?: AbuseContacts }).domain;
  const recipient = s(form, "recipient") || templateRecipient(key, known);
  if (!recipient) fail(`/ops/cases/${id}`, `no recipient known for ${tpl.label}: enter one (abuse email or form URL). ${tpl.where}`);
  const [{ data: auths }, { data: ev }] = await Promise.all([
    db.from("authorizations").select("*").eq("brand_id", c.brand_id).is("revoked_at", null).order("valid_from", { ascending: false }),
    db.from("evidence").select("file_name, sha256, captured_at").eq("case_id", id),
  ]);
  const auth = (auths ?? []).find((a) => authorizationValid(a));
  if (!auth) fail(`/ops/cases/${id}`, "no valid authorization for this brand");
  const facts = (c.findings?.facts ?? {}) as { domain?: { registeredAt?: string; registrar?: string; ipNetwork?: string }; page?: Parameters<typeof observationsFromFacts>[0]["page"] };
  const { subject, body } = draftComplaint({
    channel,
    template: key,
    seller: s(form, "seller") || undefined,
    brandName: c.brands?.name ?? "",
    rightsHolder: c.organizations?.name ?? "",
    ipRights: auth.ip_rights,
    targetUrl: c.target_url,
    domain: facts.domain,
    observations: observationsFromFacts({ page: facts.page, inspectedAt: c.findings?.inspected_at ?? undefined }),
    evidence: (ev ?? []).map((e) => ({ fileName: e.file_name, sha256: e.sha256, capturedAt: e.captured_at })),
    authorization: { signatoryName: auth.signatory_name, validFrom: auth.valid_from },
    senderName: user.email ?? "Unfake",
  });
  const label = `${channel}: ${tpl.label}`;
  await db.from("complaints").insert({ org_id: c.org_id, case_id: id, channel: label, recipient, subject, body, created_by: user.id });
  await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "complaint_drafted", note: `Draft for ${label}: ${recipient}`, actor: user.id });
  done(`/ops/cases/${id}`);
}

export async function saveComplaint(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const { data } = await db.from("complaints").update({ subject: s(form, "subject"), body: s(form, "body"), recipient: s(form, "recipient") }).eq("id", id).eq("status", "draft").select("case_id").single();
  done(`/ops/cases/${data?.case_id}`);
}

/** The operator sent the complaint by hand; this only records that fact. */
export async function recordSubmission(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "id");
  const { data: cp } = await db.from("complaints").select("case_id, org_id, recipient, status, cases(status)").eq("id", id).single();
  if (!cp) fail("/ops/cases", "complaint not found");
  if (cp.cases?.status !== "approved" && cp.cases?.status !== "not_removed" && cp.cases?.status !== "removed")
    fail(`/ops/cases/${cp.case_id}`, "the customer has not approved enforcement for this case");
  await db.from("complaints").update({ status: "submitted", submitted_at: new Date().toISOString(), submitted_by: user.id, external_reference: opt(form, "external_reference") }).eq("id", id).eq("status", "draft");
  await db.from("case_events").insert({ case_id: cp.case_id, org_id: cp.org_id, kind: "submission_recorded", note: `Submitted manually to ${cp.recipient}${s(form, "external_reference") ? `, reference ${s(form, "external_reference")}` : ""}`, actor: user.id });
  done(`/ops/cases/${cp.case_id}`);
}

export async function evidenceLink(form: FormData) {
  const { db } = await requireStaff();
  const { data } = await db.storage.from("evidence").createSignedUrl(s(form, "path"), 60);
  if (!data) fail("/ops/cases", "file not found");
  redirect(data.signedUrl);
}

// ------------------------------------------------------------------ free scan requests (public form)
export async function convertScanRequest(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "id");
  const { data: r } = await db.from("scan_requests").select("*").eq("id", id).maybeSingle();
  if (!r) fail("/ops/requests", "request not found");
  if (r.org_id) done(`/ops/orgs/${r.org_id}`);
  // Reuse an existing prospect/customer with the same website instead of creating a duplicate.
  const { data: existing } = await db.from("organizations").select("id").eq("website", r.website).maybeSingle();
  let orgId = existing?.id;
  if (!orgId) {
    const notes = [`Free scan request ${r.created_at.slice(0, 10)}`, r.message].filter(Boolean).join("\n");
    const { data, error } = await db
      .from("organizations")
      .insert({ name: r.company, website: r.website, contact_name: r.contact_name, contact_email: r.email, source: "free-scan form", notes, created_by: user.id })
      .select("id")
      .single();
    if (error) fail("/ops/requests", error.message);
    orgId = data.id;
  }
  const { error } = await db.from("scan_requests").update({ status: "converted", org_id: orgId, handled_by: user.id, handled_at: new Date().toISOString() }).eq("id", id);
  if (error) fail("/ops/requests", error.message);
  redirect(`/ops/orgs/${orgId}`);
}

export async function setScanRequestStatus(form: FormData) {
  const { db, user } = await requireStaff();
  const status = s(form, "status");
  if (!["new", "contacted", "rejected", "spam"].includes(status)) fail("/ops/requests", "invalid status");
  const { error } = await db
    .from("scan_requests")
    .update({ status: status as "new" | "contacted" | "rejected" | "spam", handled_by: user.id, handled_at: new Date().toISOString() })
    .eq("id", s(form, "id"));
  if (error) fail("/ops/requests", error.message);
  done("/ops/requests");
}

// ------------------------------------------------------------------ portal users
export async function inviteMember(form: FormData) {
  const { db } = await requireStaff();
  const orgId = s(form, "org_id");
  const path = orgPath(form, orgId);
  const email = s(form, "email").toLowerCase();
  const role = s(form, "role") === "viewer" ? "viewer" : "approver";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(path, "invalid email");
  const admin = serviceDb();
  // Reuse an existing account (e.g. a user of another organization) instead of inviting twice.
  let userId: string | undefined;
  for (let page = 1; !userId; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 1000 });
    if (error) fail(path, error.message);
    userId = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
    if (data.users.length < 1000) break;
  }
  let invited = false;
  if (!userId) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { redirectTo: `${await siteOrigin()}/auth/callback?next=/account/password` });
    if (error || !data.user) fail(path, `invite failed: ${error?.message ?? "no user returned"}`);
    userId = data.user.id;
    invited = true;
  }
  const { error } = await db.from("org_members").upsert({ org_id: orgId, user_id: userId, role }, { onConflict: "org_id,user_id" });
  if (error) fail(path, error.message);
  redirect(`${path}${path.includes("?") ? "&" : "?"}notice=${encodeURIComponent(invited ? `Invite sent to ${email}` : `${email} added (existing account)`)}`);
}

export async function removeMember(form: FormData) {
  const { db } = await requireStaff();
  const orgId = s(form, "org_id");
  const { error } = await db.from("org_members").delete().eq("org_id", orgId).eq("user_id", s(form, "user_id"));
  if (error) fail(orgPath(form, orgId), error.message);
  done(orgPath(form, orgId));
}

// ------------------------------------------------------------------ deleting
/** Evidence files are not removed by the database cascade: delete them from storage first. */
async function removeEvidenceFiles(db: Awaited<ReturnType<typeof requireStaff>>["db"], paths: string[]) {
  for (let i = 0; i < paths.length; i += 100) await db.storage.from("evidence").remove(paths.slice(i, i + 100));
}

/**
 * Deletes a brand with its findings, scans and evidence. Refused when the brand has cases: those are the record of
 * what was submitted to platforms and hosts.
 */
export async function deleteBrand(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const back = `/ops/brands/${id}`;
  const { data: b } = await db.from("brands").select("id, name, org_id").eq("id", id).maybeSingle();
  if (!b) fail("/ops", "brand not found");
  if (s(form, "confirm") !== b.name) fail(back, `type the brand name "${b.name}" exactly to delete it`);
  const { count } = await db.from("cases").select("id", { count: "exact", head: true }).eq("brand_id", id);
  if (count) fail(back, `this brand has ${count} case(s); cases are kept as the enforcement record, so the brand cannot be deleted`);
  const { data: ev } = await db.from("evidence").select("storage_path, findings!inner(brand_id)").eq("findings.brand_id", id).limit(5000);
  await removeEvidenceFiles(db, (ev ?? []).map((e) => e.storage_path));
  await db.from("jobs").delete().eq("dedupe_key", `scan:${id}`).in("status", ["queued"]);
  const { error } = await db.from("brands").delete().eq("id", id);
  if (error) fail(back, error.message);
  done(`/ops/orgs/${b.org_id}`);
}

/** Deletes a prospect or customer with its brands, findings, scans, members and evidence. Refused when it has cases. */
export async function deleteOrganization(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const back = `/ops/orgs/${id}?tab=details`;
  const { data: o } = await db.from("organizations").select("id, name").eq("id", id).maybeSingle();
  if (!o) fail("/ops/orgs", "organization not found");
  if (s(form, "confirm") !== o.name) fail(back, `type the name "${o.name}" exactly to delete it`);
  const { count } = await db.from("cases").select("id", { count: "exact", head: true }).eq("org_id", id);
  if (count) fail(back, `this organization has ${count} case(s); cases are kept as the enforcement record, so it cannot be deleted`);
  const { data: ev } = await db.from("evidence").select("storage_path").eq("org_id", id).limit(5000);
  await removeEvidenceFiles(db, (ev ?? []).map((e) => e.storage_path));
  const { error } = await db.from("organizations").delete().eq("id", id);
  if (error) fail(back, error.message);
  done("/ops/orgs?stage=prospect");
}

/** Deletes a free-scan request (spam or test). A request already converted keeps its prospect. */
export async function deleteScanRequest(form: FormData) {
  const { db } = await requireStaff();
  const { error } = await db.from("scan_requests").delete().eq("id", s(form, "id"));
  if (error) fail("/ops/requests", error.message);
  done("/ops/requests");
}
