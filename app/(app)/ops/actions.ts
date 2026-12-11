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
import type { Database, Json } from "@/lib/database.types";
import { findOrInviteUser } from "@/lib/invite";
import { describeSend, recipientsFor, sendMail } from "@/lib/mail";
import { siteOrigin } from "@/lib/origin";
import { serviceDb } from "@/lib/supabase";
import { CUSTOMER_CATEGORIES, type CustomerCategory, PRIORITIES, type Priority, platformOf, RISK_LEVELS, type RiskLevel, suggestCustomerCategory } from "@/lib/threats";
import { BULK_SOURCE_PREFIX, bulkScanSpacingMinutes, bulkSource, type Existing, isBulkSource, loadBatchRows, parseBulkLines, splitExisting, staggeredRunAfter } from "@/ops/bulkImport";
import { authorizationValid, type CaseStatus, transitionBlocker } from "@/ops/caseFlow";
import { fillCategoryTerms, termsBudget } from "@/ops/categoryTerms";
import { type AbuseContacts, COMPLAINT_TEMPLATES, draftComplaint, isTemplateKey, observationsFromFacts, templateRecipient } from "@/ops/complaint";
import { normalizeWebsite, prospectsFromCsv } from "@/ops/csv";
import { enqueueMarketSweep, enqueueScan, type ScanOptions } from "@/ops/jobs";
import { brandProfile, defaultDomainTokens, nameFromWebAddress } from "@/ops/mapping";
import { approvalNeededMail, newThreatMail, removedMail, takedownUpdateMail } from "@/ops/notifications";
import { applyDecision, FINDING_DECISIONS, type FindingDecision, GROUP_DECISIONS } from "@/ops/queue";
import { describeObservation, judgeTarget, observeTarget } from "@/ops/recheck";
import { parseExternalSources, REPORT_CONCLUSIONS } from "@/ops/salesReport";
import { checkFindings, isWebsiteFinding, SITE_STATUS_LABEL } from "@/ops/siteAvailability";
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

// ------------------------------------------------------------------ bulk prospect import (paste: name + website per line)
const BULK_PAGE = "/ops/orgs/import?stage=prospect";
const bulkPage = (batch: string) => `${BULK_PAGE}&batch=${encodeURIComponent(batch)}`;

/** The scan a prospect gets from the import: same defaults as the brand page's "Run a scan". */
const prospectScanOptions = (): ScanOptions => ({ search: !!(process.env.DATAFORSEO_LOGIN && process.env.DATAFORSEO_PASSWORD), typos: true, nrdDays: 2 });

async function existingForImport(db: Awaited<ReturnType<typeof requireStaff>>["db"]): Promise<Existing> {
  const ex: Existing = { websites: new Set(), names: new Set(), domains: new Set() };
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("organizations").select("name, website").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const o of data ?? []) {
      if (o.website) ex.websites.add(o.website.toLowerCase());
      ex.names.add(o.name.trim().toLowerCase());
    }
    if (!data || data.length < 1000) break;
  }
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from("brands").select("official_domains").order("id").range(from, from + 999);
    if (error) throw new Error(error.message);
    for (const b of data ?? []) for (const d of b.official_domains) ex.domains.add(d.toLowerCase().replace(/^www\./, ""));
    if (!data || data.length < 1000) break;
  }
  return ex;
}

/** Queues one prospect scan per brand, spaced out (see staggeredRunAfter). Returns how many were queued. */
async function queueSpacedScans(targets: { orgId: string; brandId: string }[], requestedBy: string) {
  const jobsDb = serviceDb();
  const { data: last } = await jobsDb.from("jobs").select("run_after").eq("kind", "scan").eq("status", "queued").order("run_after", { ascending: false }).limit(1).maybeSingle();
  const times = staggeredRunAfter(targets.length, new Date(), last ? new Date(last.run_after) : null);
  let queued = 0;
  const problems: string[] = [];
  for (const [i, t] of targets.entries()) {
    const r = await enqueueScan(jobsDb, { orgId: t.orgId, brandId: t.brandId, kind: "prospect", options: prospectScanOptions(), requestedBy, runAfter: times[i] });
    if ("scanId" in r) queued++;
    else problems.push(r.error ?? "could not queue");
  }
  return { queued, problems };
}

/**
 * Creates a prospect + brand (name, official domain) per pasted line, the same records "Add prospect" and
 * "Add brand" create. Existing organizations/brands are skipped. Product words are filled by AI at the first scan.
 */
export async function bulkImportProspects(form: FormData) {
  const { db, user } = await requireStaff();
  const { rows, errors } = parseBulkLines(s(form, "lines"));
  if (!rows.length) fail(BULK_PAGE, errors[0] ? `Nothing to import (line ${errors[0].line}: ${errors[0].reason})` : "Paste at least one company: brand name and website per line");
  const { fresh, skipped } = splitExisting(rows, await existingForImport(db));
  const source = bulkSource(new Date());
  const created: { orgId: string; brandId: string }[] = [];
  const problems = errors.map((e) => `line ${e.line}: ${e.reason}`);
  for (const r of fresh) {
    const fields = { name: r.name, domain_tokens: defaultDomainTokens(r.name), official_domains: [r.host] };
    try {
      brandProfile({ id: "check", aliases: [], authorized_domains: [], keywords: [], category_terms: [], countries: ["NL", "BE"], products: [], ...fields });
    } catch {
      problems.push(`line ${r.line}: "${r.name}" is not a usable brand name`);
      continue;
    }
    const { data: org, error } = await db.from("organizations").insert({ name: r.name, website: r.website, source, created_by: user.id }).select("id").single();
    if (error) {
      if (error.code === "23505") skipped.push({ row: r, reason: "website already exists" });
      else problems.push(`line ${r.line}: ${error.message}`);
      continue;
    }
    const { data: brand, error: brandError } = await db.from("brands").insert({ org_id: org.id, ...fields }).select("id").single();
    if (brandError) {
      problems.push(`line ${r.line}: brand not saved (${brandError.message}); prospect created without brand`);
      continue;
    }
    created.push({ orgId: org.id, brandId: brand.id });
  }
  const scans = form.get("auto_scan") === "on" && created.length ? await queueSpacedScans(created, user.id) : null;
  problems.push(...(scans?.problems ?? []));
  const parts = [
    `Imported ${created.length} prospect${created.length === 1 ? "" : "s"}`,
    skipped.length ? `skipped ${skipped.length} that already exist (${skipped.slice(0, 5).map((x) => x.row.name).join(", ")}${skipped.length > 5 ? ", …" : ""})` : "",
    scans ? `${scans.queued} scan${scans.queued === 1 ? "" : "s"} queued, one every ${bulkScanSpacingMinutes()} minutes` : "",
    problems.length ? `${problems.length} problem${problems.length === 1 ? "" : "s"} (${problems.slice(0, 3).join("; ")}${problems.length > 3 ? "; …" : ""})` : "",
  ].filter(Boolean);
  const notice = `${parts.join("; ")}.`.slice(0, 900);
  // Nothing was created: stay on the form with the reason instead of an empty batch.
  if (!created.length) redirect(`${BULK_PAGE}&${problems.length ? "error" : "notice"}=${encodeURIComponent(notice)}`);
  redirect(`${bulkPage(source)}&notice=${encodeURIComponent(notice)}`);
}

/** Queues scans for an import batch: its failed scans again ("failed"), or brands that were never scanned ("unscanned"). */
export async function queueImportScans(form: FormData) {
  const { db, user } = await requireStaff();
  const batch = s(form, "batch");
  if (!isBulkSource(batch) || batch.length > BULK_SOURCE_PREFIX.length + 30) fail(BULK_PAGE, "unknown import batch");
  const mode = s(form, "mode") === "unscanned" ? "not scanned" : "failed";
  const rows = await loadBatchRows(db, [batch]);
  const targets = rows.filter((r) => r.brandId && r.stage === "prospect" && (r.state === mode || (mode === "failed" && r.state === "cancelled"))).map((r) => ({ orgId: r.orgId, brandId: r.brandId as string }));
  if (!targets.length) fail(bulkPage(batch), mode === "failed" ? "No failed scans in this import" : "Every prospect in this import has been scanned");
  const r = await queueSpacedScans(targets, user.id);
  const msg = `${r.queued} scan${r.queued === 1 ? "" : "s"} queued, one every ${bulkScanSpacingMinutes()} minutes${r.problems.length ? `; ${r.problems.length} not queued (${r.problems[0]})` : ""}.`;
  redirect(`${bulkPage(batch)}&notice=${encodeURIComponent(msg)}`);
}

/** Runs a failed (or cancelled) scan again with the same options. Used by the import progress table and the scan page. */
export async function retryScan(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "scan_id");
  const rawBack = s(form, "back");
  const back = /^\/ops\/[\w\-/?=&%.:]*$/.test(rawBack) && !rawBack.startsWith("//") ? rawBack : `/ops/scans/${id}`;
  const { data: scan } = await db.from("scans").select("org_id, brand_id, kind, options, status").eq("id", id).maybeSingle();
  if (!scan) fail(back, "scan not found");
  if (scan.status !== "failed" && scan.status !== "cancelled") fail(back, "only failed or cancelled scans can be retried");
  const r = await enqueueScan(serviceDb(), {
    orgId: scan.org_id,
    brandId: scan.brand_id,
    kind: scan.kind as "manual" | "prospect" | "monitoring",
    options: (scan.options ?? {}) as unknown as ScanOptions,
    requestedBy: user.id,
  });
  if ("error" in r) fail(back, r.error ?? "could not queue scan");
  redirect(back.startsWith("/ops/scans/") ? `/ops/scans/${r.scanId}` : `${back}${back.includes("?") ? "&" : "?"}notice=${encodeURIComponent("Scan queued again.")}`);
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

/** Marketplace sweep settings (own form: these columns exist only after migration 20261210150000_market_sweep.sql). */
export async function updateMarketSweep(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "brand_id");
  const { error } = await db
    .from("brands")
    .update({ market_sweep: form.get("market_sweep") === "on", market_query: s(form, "market_query").split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 8).join("\n").slice(0, 600) || null, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) fail(`/ops/brands/${id}`, error.message);
  done(`/ops/brands/${id}`);
}

/** Run one marketplace sweep now (customers and prospects; ~$0.05–0.20 per run). */
export async function runMarketSweepNow(form: FormData) {
  const { db, user } = await requireStaff();
  const brandId = s(form, "brand_id");
  const { data: brand } = await db.from("brands").select("id, org_id, organizations(stage)").eq("id", brandId).single();
  if (!brand) fail("/ops", "brand not found");
  const r = await enqueueMarketSweep(serviceDb(), {
    orgId: brand.org_id,
    brandId,
    kind: brand.organizations?.stage === "customer" ? "manual" : "prospect",
    requestedBy: user.id,
  });
  if ("error" in r) fail(`/ops/brands/${brandId}`, r.error ?? "could not queue the sweep");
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
type Db = Awaited<ReturnType<typeof requireStaff>>["db"];
type FindingUpdate = Database["public"]["Tables"]["findings"]["Update"];

/** Applies one analyst decision to findings and writes the append-only decision log. */
async function applyFindingDecision(db: Db, actor: string, ids: string[], d: FindingDecision, reason: string, extra: { category?: string; mergeTarget?: string } = {}): Promise<string | null> {
  const { data: rows } = await db.from("findings").select("id, org_id, score, review_status, category, human_category").in("id", ids);
  if (!rows?.length) return "finding not found";
  if (d === "confirm" && rows.length > 1) return "confirm findings one by one";
  const now = new Date().toISOString();
  const log: Database["public"]["Tables"]["finding_decisions"]["Insert"][] = [];
  for (const r of rows) {
    const res = applyDecision({ decision: d, score: r.score, reviewStatus: r.review_status, category: r.human_category ?? r.category, reason, newCategory: extra.category, mergeTarget: extra.mergeTarget });
    if ("error" in res) return rows.length > 1 ? `${res.error} (at least one selected finding has priority ${r.score})` : res.error;
    const update: FindingUpdate = { ...res.update, ...(res.update.review_status ? { reviewed_by: actor, reviewed_at: now } : {}) };
    const { error } = await db.from("findings").update(update).eq("id", r.id);
    if (error) return error.message;
    log.push({ finding_id: r.id, org_id: r.org_id, decision: d, from_status: r.review_status, to_status: res.update.review_status ?? r.review_status, from_category: r.human_category ?? r.category, to_category: res.update.human_category ?? null, reason: reason || null, actor });
  }
  await db.from("finding_decisions").insert(log);
  return null;
}

/** Bulk and quick review from the queue: watch, dismiss, back to new (applied per domain or seller group). */
export async function reviewFinding(form: FormData) {
  const { db, user } = await requireStaff();
  // The queue groups URLs per domain or seller, so a quick review can carry several ids (also comma-joined, from bulk checkboxes).
  const ids = form
    .getAll("id")
    .flatMap((v) => String(v).split(","))
    .map((v) => v.trim())
    .filter((v) => /^[0-9a-f-]{36}$/.test(v))
    .slice(0, 1000);
  const back = s(form, "back").startsWith("/ops/") ? s(form, "back") : "/ops/findings";
  if (!ids.length) fail(back, "select at least one finding");
  const status = s(form, "review_status");
  const d: FindingDecision = status === "dismissed" ? "dismiss" : status === "watch" ? "watch" : status === "confirmed_threat" ? "confirm" : "reopen";
  const err = await applyFindingDecision(db, user.id, ids, d, s(form, "reason"));
  if (err) fail(back, err);
  redirect(back);
}

/**
 * "Recheck website" (one finding) and "Recheck selected" (queue selection): website availability only. Writes the
 * site_* columns; review status, evidence and cases are not touched. At most 30 websites per click.
 */
export async function recheckWebsites(form: FormData) {
  const { db } = await requireStaff();
  const ids = form
    .getAll("id")
    .flatMap((v) => String(v).split(","))
    .map((v) => v.trim())
    .filter((v) => /^[0-9a-f-]{36}$/.test(v));
  const back = s(form, "back").startsWith("/ops/") ? s(form, "back") : "/ops/findings";
  if (!ids.length) fail(back, "select at least one finding");
  const { data: rows } = await db.from("findings").select("id, url").in("id", ids.slice(0, 1000));
  const sites = (rows ?? []).filter((r) => isWebsiteFinding(r.url)).map((r) => r.id);
  if (!sites.length) fail(back, "no website findings selected (marketplace listings, social posts and ads are not checked)");
  const r = await checkFindings(db, sites.slice(0, 30), { concurrency: 6, deadlineMs: 90_000, log: (m) => console.error(m) });
  if (r.missingColumns) fail(back, "website availability needs migration 20261211160000_site_availability.sql (run it in the Supabase SQL Editor)");
  if (!r.checked) fail(back, "the website check failed; try again");
  const { data: after } = sites.length === 1 ? await db.from("findings").select("site_status").eq("id", sites[0] as string).maybeSingle() : { data: null };
  const parts = [
    sites.length === 1 && after?.site_status ? `Website checked: ${SITE_STATUS_LABEL[after.site_status as keyof typeof SITE_STATUS_LABEL] ?? after.site_status}` : `${r.checked} website${r.checked === 1 ? "" : "s"} checked`,
    r.changed.length && sites.length > 1 ? `${r.changed.length} changed status` : "",
    sites.length > 30 ? `${sites.length - 30} not checked (max 30 per click)` : "",
    r.failed.length ? `${r.failed.length} could not be checked in time` : "",
    (rows?.length ?? 0) > sites.length ? `${(rows?.length ?? 0) - sites.length} non-website finding(s) skipped` : "",
  ].filter(Boolean);
  redirect(`${back}${back.includes("?") ? "&" : "?"}note=${encodeURIComponent(parts.join(" · "))}`);
}

/** One decision from the investigation workspace. Group decisions only for watch/dismiss, never confirm. */
export async function decideFinding(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "id");
  const back = s(form, "back").startsWith("/ops/") ? s(form, "back") : `/ops/findings/${id}`;
  const d = s(form, "decision") as FindingDecision;
  if (!(FINDING_DECISIONS as readonly string[]).includes(d)) fail(back, "unknown decision");
  let mergeTarget: string | undefined;
  if (d === "merge") {
    const t = s(form, "target");
    const { data: target } = /^[0-9a-f-]{36}$/.test(t)
      ? await db.from("findings").select("id, brand_id").eq("id", t).maybeSingle()
      : await db.from("findings").select("id, brand_id").eq("url", t).limit(1).maybeSingle();
    const { data: self } = await db.from("findings").select("brand_id").eq("id", id).maybeSingle();
    if (!target || target.id === id || target.brand_id !== self?.brand_id) fail(back, "duplicate target not found for this brand");
    mergeTarget = target.id;
  }
  const group = (GROUP_DECISIONS.includes(d) ? s(form, "group").split(",") : []).filter((x) => /^[0-9a-f-]{36}$/.test(x));
  const err = await applyFindingDecision(db, user.id, [id, ...group], d, s(form, "reason"), { category: s(form, "category") || undefined, mergeTarget });
  if (err) fail(back, err);
  redirect(`${back}${back.includes("?") ? "&" : "?"}note=${encodeURIComponent(`Saved: ${d.replaceAll("_", " ")}`)}`);
}

/** Report fields for the sales/PDF report: the analyst's conclusion, a note for the brand and external sources. */
export async function saveReportFields(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const back = s(form, "back").startsWith("/ops/") ? s(form, "back") : `/ops/findings/${id}`;
  const conclusion = s(form, "report_conclusion");
  if (conclusion && !(REPORT_CONCLUSIONS as readonly string[]).includes(conclusion)) fail(back, "unknown report conclusion");
  const note = s(form, "report_note");
  if (note.length > 1500) fail(back, "the report note is longer than 1500 characters");
  const parsed = parseExternalSources(s(form, "report_sources"));
  if ("error" in parsed) fail(back, parsed.error);
  const { error } = await db
    .from("findings")
    .update({ report_conclusion: conclusion || null, report_note: note || null, report_sources: parsed.sources as unknown as Json })
    .eq("id", id);
  if (error) fail(back, `report fields not saved: ${error.message}`);
  redirect(`${back}${back.includes("?") ? "&" : "?"}note=${encodeURIComponent("Saved: report fields")}`);
}

// ------------------------------------------------------------------ cases
/** Opens a case from a finding, unless the finding already belongs to one (one case per underlying threat). */
export async function createCase(form: FormData) {
  const { db, user } = await requireStaff();
  const findingId = s(form, "finding_id");
  const { data: f } = await db.from("findings").select("id, org_id, brand_id, url, category, human_category, registrable_domain, case_id, review_status").eq("id", findingId).single();
  if (!f) fail("/ops/findings", "finding not found");
  if (f.case_id) redirect(`/ops/cases/${f.case_id}`);
  const category = f.human_category ?? f.category;
  const { data: c, error } = await db
    .from("cases")
    .insert({
      org_id: f.org_id, brand_id: f.brand_id, finding_id: f.id, title: s(form, "title") || `${f.registrable_domain}: ${category ?? "review"}`, target_url: f.url, threat_type: category,
      customer_category: suggestCustomerCategory(category, f.url), created_by: user.id, assigned_to: user.id,
      channel: platformOf(f.url).kind === "website" ? "registrar" : platformOf(f.url).kind === "marketplace" ? "marketplace" : "platform",
    })
    .select("id")
    .single();
  if (error) fail(`/ops/findings/${findingId}`, error.message);
  await db.from("findings").update({ case_id: c.id }).eq("id", f.id);
  if (f.review_status === "new") await applyFindingDecision(db, user.id, [f.id], "confirm", "case opened");
  // Screenshots taken on the finding (urlscan) become the case's first evidence.
  await db.from("evidence").update({ case_id: c.id }).eq("finding_id", f.id).is("case_id", null);
  await db.from("case_events").insert({ case_id: c.id, org_id: f.org_id, kind: "note", note: "Case opened from finding", actor: user.id });
  redirect(`/ops/cases/${c.id}`);
}

/** Adds a finding to an existing case of the same brand (a case can hold several URLs or listings). */
export async function linkFindingToCase(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "id") || s(form, "finding_id");
  const caseId = s(form, "case_id");
  const back = s(form, "back").startsWith("/ops/") ? s(form, "back") : `/ops/findings/${id}`;
  const [{ data: f }, { data: c }] = await Promise.all([
    db.from("findings").select("id, brand_id, case_id, url").eq("id", id).maybeSingle(),
    db.from("cases").select("id, brand_id, org_id").eq("id", caseId).maybeSingle(),
  ]);
  if (!f || !c || f.brand_id !== c.brand_id) fail(back, "finding and case must belong to the same brand");
  if (f.case_id && f.case_id !== c.id) fail(back, "this finding already belongs to another case");
  await db.from("findings").update({ case_id: c.id }).eq("id", f.id);
  await db.from("evidence").update({ case_id: c.id }).eq("finding_id", f.id).is("case_id", null);
  await db.from("case_events").insert({ case_id: c.id, org_id: c.org_id, kind: "note", note: `Finding added: ${f.url}`, actor: user.id });
  if (s(form, "from_case")) done(`/ops/cases/${c.id}`);
  redirect(`${back}${back.includes("?") ? "&" : "?"}note=${encodeURIComponent("Added to case")}`);
}

/** Removes a finding from a case (the finding goes back to the reviewed list). */
export async function unlinkFinding(form: FormData) {
  const { db, user } = await requireStaff();
  const caseId = s(form, "case_id");
  const { data: c } = await db.from("cases").select("org_id, finding_id").eq("id", caseId).maybeSingle();
  if (!c) fail("/ops/cases", "case not found");
  if (c.finding_id === s(form, "finding_id")) fail(`/ops/cases/${caseId}`, "the case's primary finding stays linked");
  await db.from("findings").update({ case_id: null }).eq("id", s(form, "finding_id")).eq("case_id", caseId);
  await db.from("case_events").insert({ case_id: caseId, org_id: c.org_id, kind: "note", note: "Finding removed from case", actor: user.id });
  done(`/ops/cases/${caseId}`);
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
  const basis = s(form, "removal_basis");
  const { data: c } = await db.from("cases").select("*").eq("id", id).single();
  if (!c) fail("/ops/cases", "case not found");
  const [{ data: auths }, { count: evidenceCount }, { count: submitted }, { data: lastVerification }, { data: lastStatus }, { count: responses }] = await Promise.all([
    db.from("authorizations").select("valid_from, valid_until, revoked_at").eq("brand_id", c.brand_id),
    db.from("evidence").select("id", { count: "exact", head: true }).eq("case_id", id).eq("customer_visible", true),
    db.from("complaints").select("id", { count: "exact", head: true }).eq("case_id", id).eq("status", "submitted"),
    db.from("case_events").select("created_at, note, data").eq("case_id", id).eq("kind", "verification").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("case_events").select("created_at").eq("case_id", id).eq("kind", "submission_recorded").order("created_at", { ascending: false }).limit(1).maybeSingle(),
    db.from("case_events").select("id", { count: "exact", head: true }).eq("case_id", id).eq("kind", "response_received"),
  ]);
  // A verification only counts when it happened after the last submission and saw the target gone.
  const since = lastStatus?.created_at ?? c.created_at;
  const outcome = (lastVerification?.data as { outcome?: string } | null)?.outcome;
  const verified = lastVerification && Date.parse(lastVerification.created_at) > Date.parse(since) && outcome !== "online" ? { checkedAt: lastVerification.created_at, observation: lastVerification.note ?? "", outcome } : undefined;
  const blocker = transitionBlocker(c.status as CaseStatus, to, {
    hasValidAuthorization: (auths ?? []).some((a) => authorizationValid(a)),
    hasEvidence: (evidenceCount ?? 0) > 0,
    hasSubmittedComplaint: (submitted ?? 0) > 0,
    published: Boolean(c.published_at),
    removalBasis: basis || undefined,
    verification: verified,
    hasRecipientResponse: (responses ?? 0) > 0,
  });
  if (blocker) fail(`/ops/cases/${id}`, blocker);
  const closingBasis = ["inaccessible", "already_inactive", "not_attributable"].includes(basis) && to === "closed" ? basis : null;
  const { error } = await db
    .from("cases")
    .update({
      status: to,
      updated_at: new Date().toISOString(),
      ...(to === "removed" ? { removal_basis: basis, removal_verified_at: basis === "independently_verified" ? verified?.checkedAt ?? null : null } : {}),
      ...(closingBasis ? { removal_basis: closingBasis } : {}),
      ...(to === "investigating" || to === "submitted" ? { removal_basis: null, removal_verified_at: null } : {}),
    })
    .eq("id", id)
    .eq("status", c.status);
  if (error) fail(`/ops/cases/${id}`, error.message);
  const customerNote = opt(form, "customer_note");
  await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "status_change", from_status: c.status, to_status: to, note: opt(form, "note"), actor: user.id, data: customerNote ? { customer_note: customerNote } : null });
  if (customerNote && c.published_at) await db.from("case_messages").insert({ org_id: c.org_id, case_id: id, author: user.id, author_kind: "unfake", kind: "update", body: customerNote });
  const mailKind = to === "awaiting_approval" ? "approvals" : ["removed", "submitted", "not_removed"].includes(to) ? "takedowns" : undefined;
  if (mailKind && c.published_at) {
    const { data: b } = await db.from("brands").select("name").eq("id", c.brand_id).single();
    const p = { brand: b?.name ?? "", title: c.customer_title || c.title, url: `${await siteOrigin()}/portal/threats/${id}` };
    const mail = to === "awaiting_approval" ? approvalNeededMail(p) : to === "removed" ? removedMail(p) : takedownUpdateMail({ ...p, status: to });
    const result = await sendMail(await recipientsFor(c.org_id, mailKind), mail);
    await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "note", note: describeSend(`Customer mail (${to})`, result), actor: user.id });
  }
  done(`/ops/cases/${id}`);
}

/** Records a decision the customer gave outside the portal (e.g. by email). The note must say where. */
export async function recordApproval(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const note = s(form, "note");
  if (note.length < 10) fail(`/ops/cases/${id}`, "describe how and when the customer approved (e.g. 'email from J. Jansen 2026-12-01')");
  const decision = ["approved", "rejected", "info_requested"].includes(s(form, "decision")) ? s(form, "decision") : "approved";
  const { error } = await db.rpc("decide_case", { p_case: id, p_decision: decision, p_comment: note });
  if (error) fail(`/ops/cases/${id}`, error.message);
  done(`/ops/cases/${id}`);
}

/** Internal case fields: priority, assignee, follow-up. */
export async function updateCaseMeta(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const priority = (PRIORITIES as readonly string[]).includes(s(form, "priority")) ? (s(form, "priority") as Priority) : "normal";
  const assignee = s(form, "assigned_to");
  const { error } = await db
    .from("cases")
    .update({ priority, assigned_to: /^[0-9a-f-]{36}$/.test(assignee) ? assignee : null, follow_up_at: opt(form, "follow_up_at"), title: s(form, "title") || undefined, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) fail(`/ops/cases/${id}`, error.message);
  done(`/ops/cases/${id}`);
}

/**
 * The customer-facing layer of a case. Publishing makes the case (title, category, risk, summary, recommended
 * and proposed action, customer-visible evidence, timeline) visible in the customer portal; nothing else is.
 */
export async function publishCase(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "id");
  const { data: c } = await db.from("cases").select("org_id, brand_id, published_at, title, risk_level").eq("id", id).single();
  if (!c) fail("/ops/cases", "case not found");
  const category = s(form, "customer_category");
  const risk = s(form, "risk_level");
  const fields = {
    customer_title: s(form, "customer_title").slice(0, 200) || null,
    customer_category: (CUSTOMER_CATEGORIES as readonly string[]).includes(category) ? (category as CustomerCategory) : null,
    risk_level: (RISK_LEVELS as readonly string[]).includes(risk) ? (risk as RiskLevel) : null,
    customer_summary: s(form, "customer_summary").slice(0, 4000) || null,
    recommended_action: s(form, "recommended_action").slice(0, 1000) || null,
    proposed_action: s(form, "proposed_action").slice(0, 1000) || null,
  };
  const publish = s(form, "publish") === "1";
  const unpublish = s(form, "publish") === "0";
  if (publish && (!fields.customer_category || !fields.risk_level || (fields.customer_summary ?? "").length < 20))
    fail(`/ops/cases/${id}`, "to publish, set a customer category, a risk level and a summary of at least 20 characters");
  const { error } = await db
    .from("cases")
    .update({ ...fields, ...(publish && !c.published_at ? { published_at: new Date().toISOString() } : {}), ...(unpublish ? { published_at: null } : {}), updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) fail(`/ops/cases/${id}`, error.message);
  if (publish && !c.published_at) {
    await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "note", note: "Published to the customer portal", actor: user.id });
    if (fields.risk_level === "high") {
      const { data: b } = await db.from("brands").select("name").eq("id", c.brand_id).single();
      const result = await sendMail(await recipientsFor(c.org_id, "threats"), newThreatMail({ brand: b?.name ?? "", title: fields.customer_title || c.title, url: `${await siteOrigin()}/portal/threats/${id}` }));
      await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "note", note: describeSend("High-risk threat mail", result), actor: user.id });
    }
  }
  if (unpublish) await db.from("case_events").insert({ case_id: id, org_id: c.org_id, kind: "note", note: "Unpublished: hidden from the customer portal", actor: user.id });
  done(`/ops/cases/${id}`);
}

/** Evidence is internal until marked customer-visible. */
export async function setEvidenceVisibility(form: FormData) {
  const { db } = await requireStaff();
  const id = s(form, "id");
  const { data } = await db.from("evidence").update({ customer_visible: s(form, "visible") === "1" }).eq("id", id).select("case_id").single();
  done(data?.case_id ? `/ops/cases/${data.case_id}` : "/ops/cases");
}

/** A message from Unfake to the customer, on a case or in the general conversation. */
export async function replyToCustomer(form: FormData) {
  const { db, user } = await requireStaff();
  const orgId = s(form, "org_id");
  const caseId = s(form, "case_id") || null;
  const back = s(form, "back").startsWith("/ops/") ? s(form, "back") : caseId ? `/ops/cases/${caseId}` : "/ops/messages";
  const body = s(form, "body").slice(0, 4000);
  if (!body) fail(back, "message is empty");
  if (caseId) {
    const { data: c } = await db.from("cases").select("published_at, org_id").eq("id", caseId).single();
    if (!c?.published_at) fail(back, "publish the case before messaging the customer about it");
    if (c.org_id !== orgId) fail(back, "case belongs to another customer");
  }
  const { error } = await db.from("case_messages").insert({ org_id: orgId, case_id: caseId, author: user.id, author_kind: "unfake", kind: "message", body });
  if (error) fail(back, error.message);
  // Answering closes the customer's open messages in the same thread.
  let q = db.from("case_messages").update({ handled_at: new Date().toISOString() }).eq("org_id", orgId).eq("author_kind", "customer").is("handled_at", null);
  q = caseId ? q.eq("case_id", caseId) : q.is("case_id", null);
  await q;
  done(back);
}

export async function markMessageHandled(form: FormData) {
  const { db } = await requireStaff();
  await db.from("case_messages").update({ handled_at: new Date().toISOString() }).eq("id", Number(s(form, "id")));
  done(s(form, "back").startsWith("/ops/") ? s(form, "back") : "/ops/messages");
}

/** Tracking fields of a submitted takedown request: follow-up date, outcome, method, complaint type. */
export async function updateTakedown(form: FormData) {
  const { db, user } = await requireStaff();
  const id = s(form, "id");
  const back = s(form, "back").startsWith("/ops/") ? s(form, "back") : "/ops/takedowns";
  const outcome = ["pending", "acknowledged", "more_info", "removed", "rejected", "no_response"].includes(s(form, "outcome")) ? s(form, "outcome") : undefined;
  const { data: cp } = await db.from("complaints").select("case_id, org_id, outcome, recipient").eq("id", id).single();
  if (!cp) fail(back, "request not found");
  const { error } = await db
    .from("complaints")
    .update({
      follow_up_at: opt(form, "follow_up_at"),
      ...(outcome ? { outcome: outcome as "pending" } : {}),
      ...(["email", "web_form", "platform_portal", "letter", "other"].includes(s(form, "submission_method")) ? { submission_method: s(form, "submission_method") as "email" } : {}),
      ...(["trademark", "copyright", "design", "fraud", "impersonation", "other"].includes(s(form, "complaint_type")) ? { complaint_type: s(form, "complaint_type") as "trademark" } : {}),
      ...(s(form, "external_reference") ? { external_reference: s(form, "external_reference") } : {}),
    })
    .eq("id", id);
  if (error) fail(back, error.message);
  const response = s(form, "response");
  if (response || (outcome && outcome !== cp.outcome)) {
    await db.from("complaints").update({ last_response_at: new Date().toISOString() }).eq("id", id);
    await db.from("case_events").insert({
      case_id: cp.case_id, org_id: cp.org_id, kind: "response_received", actor: user.id,
      note: `${cp.recipient}: ${outcome ? `outcome ${outcome}` : "response"}${response ? `. ${response}` : ""}`,
      data: { complaint_id: id, outcome: outcome ?? null, ...(opt(form, "customer_note") ? { customer_note: opt(form, "customer_note") } : {}) },
    });
  }
  done(back);
}

/** Staff profile shown to customers as their contact (only what the staff member enters). */
export async function updateStaffProfile(form: FormData) {
  const { db, user } = await requireStaff();
  const { error } = await db
    .from("staff")
    .update({ display_name: opt(form, "display_name"), title: opt(form, "title"), contact_email: opt(form, "contact_email"), phone: opt(form, "phone") })
    .eq("user_id", user.id);
  if (error) fail("/ops/settings", error.message);
  redirect("/ops/settings?saved=1");
}

/** Assigns the customer's account contact (a staff member). */
export async function setAccountManager(form: FormData) {
  const { db } = await requireStaff();
  const orgId = s(form, "org_id");
  const who = s(form, "account_manager");
  const { error } = await db.from("organizations").update({ account_manager: /^[0-9a-f-]{36}$/.test(who) ? who : null }).eq("id", orgId);
  if (error) fail(orgPath(form, orgId), error.message);
  done(orgPath(form, orgId));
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
    // HTML files from suspect sites stay internal; other evidence follows the checkbox.
    customer_visible: (kind as string) !== "html" && form.get("customer_visible") === "on",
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
    customer_visible: true,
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
  const role = (["admin", "approver", "viewer"].includes(s(form, "role")) ? s(form, "role") : "approver") as "admin" | "approver" | "viewer";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(path, "invalid email");
  const found = await findOrInviteUser(email);
  if ("error" in found) fail(path, found.error);
  const { userId, invited } = found;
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
