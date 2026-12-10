/**
 * Seeds clearly labelled DEMO data into a LOCAL Supabase stack for walkthroughs and screenshots:
 * `pnpm demo:seed`. Refuses any non-local URL. Every name, domain and email is fictional (fixture-* / .example).
 * Prints the demo logins at the end. Re-running adds a fresh demo organization.
 */
import { createClient } from "@supabase/supabase-js";
import type { Database } from "../src/lib/database.types";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const key = process.env.SUPABASE_SECRET_KEY ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost)(:\d+)?$/.test(url)) throw new Error(`demo seed runs only against a local stack, not ${url || "(unset)"}`);
if (!key) throw new Error("SUPABASE_SECRET_KEY is required");
const db = createClient<Database>(url, key, { auth: { persistSession: false } });
const PASSWORD = "fixture-demo-password";
const DAY = 86_400_000;
const now = Date.now();
const ago = (d: number, h = 10) => new Date(now - d * DAY + (h - 10) * 3_600_000).toISOString();

async function user(email: string) {
  const created = await db.auth.admin.createUser({ email, password: PASSWORD, email_confirm: true });
  let id = created.data.user?.id;
  if (!id) id = (await db.auth.admin.listUsers({ perPage: 1000 })).data.users.find((u) => u.email === email)?.id;
  if (!id) throw new Error(created.error?.message ?? `could not create ${email}`);
  return id;
}

/** Renders a labelled demo "screenshot" of a fictional shop (local Chromium: PDF_CHROMIUM_PATH). */
async function demoScreenshot(title: string, domain: string, accent: string): Promise<Buffer> {
  const puppeteer = (await import("puppeteer-core")).default;
  const executablePath = process.env.PDF_CHROMIUM_PATH ?? "/opt/pw-browsers/chromium";
  const browser = await puppeteer.launch({ executablePath, headless: true, args: ["--no-sandbox"] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 750 });
  await page.setContent(`<!doctype html><body style="margin:0;font-family:system-ui;background:#fafafa">
    <div style="background:#111;color:#fff;padding:14px 28px;display:flex;justify-content:space-between"><b>${title}</b><span style="opacity:.7">${domain}</span></div>
    <div style="background:${accent};color:#fff;text-align:center;padding:10px;font-weight:700">MEGA SALE -70% · ONLY TODAY</div>
    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:18px;padding:28px">
      ${Array.from({ length: 8 }, (_, i) => `<div style="background:#fff;border:1px solid #eee;border-radius:6px;padding:12px"><div style="height:150px;background:linear-gradient(135deg,#ddd,#bbb);border-radius:4px"></div><p style="margin:10px 0 4px">Fixture jacket ${i + 1}</p><s style="color:#999">€189</s> <b style="color:${accent}">€49</b></div>`).join("")}
    </div>
    <div style="position:fixed;bottom:16px;right:16px;background:#c8553d;color:#fff;padding:6px 12px;border-radius:4px;font:600 13px system-ui">DEMO DATA · fictional site</div>
  </body>`);
  const png = Buffer.from(await page.screenshot({ type: "png" }));
  await browser.close();
  return png;
}

const run = Date.now().toString(36).slice(-4);
const staffId = await user("demo-analyst@fixture.example");
await db.from("staff").upsert({ user_id: staffId, role: "admin", display_name: "Sanne de Vries (demo)", title: "Brand protection specialist", contact_email: "specialist@fixture.example", phone: "+31 20 000 0000" }).throwOnError();
const adminId = await user("demo-admin@fixture.example");
const approverId = await user("demo-approver@fixture.example");
const viewerId = await user("demo-viewer@fixture.example");

const org = (
  await db.from("organizations").insert({ name: `Nordlicht Wear (DEMO ${run})`, stage: "customer", plan: "growth", website: `https://nordlicht-wear-${run}.example`, account_manager: staffId, converted_at: ago(75) }).select().single().throwOnError()
).data;
const prospect = (await db.from("organizations").insert({ name: `Fixture Prospect BV (DEMO ${run})`, stage: "prospect", website: `https://fixture-prospect-${run}.example` }).select().single().throwOnError()).data;
const brand = (
  await db
    .from("brands")
    .insert({ org_id: org.id, name: "Nordlicht Wear", domain_tokens: ["nordlicht", "nordlichtwear"], official_domains: ["nordlicht-wear.example"], aliases: ["Nordlicht"], countries: ["NL", "BE"], products: ["rain jacket", "parka", "beanie"], monitoring_enabled: true, monitoring_interval_hours: 168 })
    .select()
    .single()
    .throwOnError()
).data;
await db.from("brands").insert({ org_id: prospect.id, name: "Fixture Prospect", domain_tokens: ["fixtureprospect"], official_domains: ["fixture-prospect.example"] }).throwOnError();
await db.from("authorizations").insert({ org_id: org.id, brand_id: brand.id, signatory_name: "Demo Signatory", signatory_role: "Director", scope: "All channels (demo)", valid_from: ago(70).slice(0, 10), recorded_by: staffId }).throwOnError();
await db.from("org_members").insert([
  { org_id: org.id, user_id: adminId, role: "admin" },
  { org_id: org.id, user_id: approverId, role: "approver" },
  { org_id: org.id, user_id: viewerId, role: "viewer" },
]).throwOnError();
for (const d of [1, 8, 15, 22, 29, 36, 43, 50, 57]) await db.from("scans").insert({ org_id: org.id, brand_id: brand.id, status: "done", kind: "monitoring", created_at: ago(d), started_at: ago(d), finished_at: ago(d, 11), usage: [{ provider: "dataforseo", kind: "serp", requests: 40, errors: d === 15 ? 1 : 0, estUsd: 0.06 }, { provider: "openai", kind: "ai", requests: 25, errors: 0, estUsd: 0.03 }] }).throwOnError();
await db.from("scans").insert({ org_id: prospect.id, brand_id: (await db.from("brands").select("id").eq("org_id", prospect.id).single()).data?.id ?? "", status: "failed", kind: "prospect", created_at: ago(2), error: "provider timeout (demo)" }).throwOnError();

type F = { url: string; domain: string; score: number; category: string; days: number; facts?: Record<string, unknown>; status?: "new" | "confirmed_threat" | "watch" };
const findings: F[] = [
  { url: "https://nordlicht-outlet.example/sale", domain: "nordlicht-outlet.example", score: 84, category: "suspected_fake_webshop", days: 40, status: "confirmed_threat", facts: { title: "Nordlicht Outlet -70%" } },
  { url: "https://nordlichtwear-shop.example/", domain: "nordlichtwear-shop.example", score: 78, category: "suspected_fake_webshop", days: 33, status: "confirmed_threat", facts: { title: "Nordlicht Wear Official Store" } },
  { url: "https://www.bol.com/nl/p/fixture-nordlicht-parka/9300000001", domain: "bol.com", score: 66, category: "suspected_counterfeit_listing", days: 26, status: "confirmed_threat", facts: { title: "Nordlicht parka dames (demo)", seller: "FixtureDeals", price: "39.95", currency: "EUR" } },
  { url: "https://www.instagram.com/nordlicht.sale.fixture", domain: "instagram.com", score: 62, category: "suspected_impersonation", days: 19, status: "confirmed_threat", facts: { title: "@nordlicht.sale.fixture" } },
  { url: "https://nordlicht-korting.example/", domain: "nordlicht-korting.example", score: 74, category: "suspected_fake_webshop", days: 12, status: "confirmed_threat", facts: { title: "Nordlicht Korting" } },
  { url: "https://nordlicht-store.example/", domain: "nordlicht-store.example", score: 71, category: "suspected_fake_webshop", days: 7, status: "confirmed_threat", facts: { title: "Nordlicht Store NL" } },
  { url: "https://nordlicht-be.example/", domain: "nordlicht-be.example", score: 69, category: "suspected_fake_webshop", days: 5, status: "confirmed_threat", facts: { title: "Nordlicht België" } },
  { url: "https://www.amazon.nl/dp/FIXTURE01", domain: "amazon.nl", score: 58, category: "suspected_counterfeit_listing", days: 4, status: "confirmed_threat", facts: { title: "Nordlicht beanie (demo)", seller: "Fixture Trading", price: "9.99", currency: "EUR" } },
  { url: "https://nordlicht-jassen.example/", domain: "nordlicht-jassen.example", score: 81, category: "suspected_fake_webshop", days: 2, facts: { title: "Nordlicht Jassen Uitverkoop" } },
  { url: "https://nordlicht-jassen.example/parka", domain: "nordlicht-jassen.example", score: 77, category: "suspected_fake_webshop", days: 2, facts: { title: "Parka - Nordlicht Jassen" } },
  { url: "https://www.bol.com/nl/p/fixture-nordlicht-jacket/9300000002", domain: "bol.com", score: 52, category: "suspected_counterfeit_listing", days: 1, facts: { title: "Nordlicht regenjas (demo)", seller: "Fixture Outlet", price: "29.00", currency: "EUR" } },
  { url: "https://www.bol.com/nl/p/fixture-nordlicht-beanie/9300000003", domain: "bol.com", score: 47, category: "suspected_counterfeit_listing", days: 1, facts: { title: "Nordlicht muts (demo)", seller: "Fixture Outlet", price: "7.50", currency: "EUR" } },
  { url: "https://nordlicht-reviews.example/", domain: "nordlicht-reviews.example", score: 38, category: "suspected_copied_content", days: 3, facts: { title: "Nordlicht reviews blog" } },
  { url: "https://www.facebook.com/ads/library/?id=fixture1", domain: "facebook.com", score: 64, category: "suspected_impersonation", days: 1, facts: { title: "Ad: Nordlicht -80% (demo)", ad: { advertiser: "Nordlicht Sale Fixture" } } },
];
const fid: string[] = [];
for (const [i, f] of findings.entries()) {
  const row = (
    await db
      .from("findings")
      .insert({ org_id: org.id, brand_id: brand.id, candidate_key: `demo-${run}-${i}`, url: f.url, normalized_url: f.url, registrable_domain: f.domain, first_seen: ago(f.days), last_seen: ago(0), score: f.score, category: f.category as never, review_status: f.status ?? "new", facts: { ...f.facts, demo: true } as never })
      .select("id")
      .single()
      .throwOnError()
  ).data;
  fid.push(row.id);
}

type C = { fi: number; title: string; category: string; risk: "low" | "medium" | "high"; status: string; published: number; channel: string; basis?: string; submitted?: number; removed?: number; outcome?: string; summary: string };
const cases: C[] = [
  { fi: 0, title: "Fake outlet shop", category: "fraudulent_webshop", risk: "high", status: "removed", basis: "independently_verified", published: 38, submitted: 35, removed: 30, channel: "registrar", outcome: "removed", summary: "A web shop that uses your name, logo and product photos with 70% discounts. Payments go to an unrelated account." },
  { fi: 1, title: "Copied 'official store'", category: "fraudulent_webshop", risk: "high", status: "removed", basis: "recipient_confirmed", published: 31, submitted: 29, removed: 25, channel: "host", outcome: "removed", summary: "Presents itself as the official Nordlicht Wear store; texts copied from your site." },
  { fi: 2, title: "Parka listing at €39.95", category: "suspected_counterfeit", risk: "medium", status: "removed", basis: "recipient_confirmed", published: 24, submitted: 22, removed: 20, channel: "marketplace", outcome: "removed", summary: "Marketplace listing using your product photos at a price far below retail." },
  { fi: 3, title: "Instagram account using your name", category: "social_impersonation", risk: "medium", status: "acknowledged", published: 17, submitted: 14, channel: "platform", outcome: "acknowledged", summary: "Account with your logo that links to an unknown shop." },
  { fi: 4, title: "Discount shop 'Nordlicht Korting'", category: "fraudulent_webshop", risk: "high", status: "submitted", published: 10, submitted: 6, channel: "registrar", outcome: "pending", summary: "New domain registered 3 weeks ago with a copied product catalogue." },
  { fi: 5, title: "Nordlicht Store NL", category: "fraudulent_webshop", risk: "high", status: "awaiting_approval", published: 3, channel: "registrar", summary: "Shop with your brand name in the domain and your product photos; checkout asks for card details." },
  { fi: 6, title: "Belgian look-alike shop", category: "brand_impersonation", risk: "medium", status: "awaiting_approval", published: 2, channel: "host", summary: "Look-alike shop aimed at Belgian customers using your logo." },
  { fi: 7, title: "Beanie listing on Amazon", category: "suspected_counterfeit", risk: "low", status: "info_requested", published: 3, channel: "marketplace", summary: "Listing with a matching product photo; the seller is not on your list of resellers." },
];
const pngs = [await demoScreenshot("NORDLICHT OUTLET", "nordlicht-outlet[.]example", "#b42318"), await demoScreenshot("Nordlicht Store NL", "nordlicht-store[.]example", "#1d4ed8")];
for (const [i, c] of cases.entries()) {
  const row = (
    await db
      .from("cases")
      .insert({
        org_id: org.id, brand_id: brand.id, finding_id: fid[c.fi], title: findings[c.fi]?.domain ?? c.title, customer_title: c.title, target_url: findings[c.fi]?.url ?? "", status: c.status, channel: c.channel,
        customer_category: c.category, risk_level: c.risk, customer_summary: c.summary, recommended_action: "Takedown request to the responsible party", proposed_action: `Report to the ${c.channel}`,
        published_at: ago(c.published), created_at: ago(c.published + 1), updated_at: ago(c.removed ?? c.submitted ?? c.published), priority: c.risk === "high" ? "high" : "normal", assigned_to: staffId, created_by: staffId,
        removal_basis: c.basis ?? null, removal_verified_at: c.basis === "independently_verified" ? ago(c.removed ?? 0) : null,
        approved_at: c.submitted ? ago(c.submitted + 1) : null, approved_by: c.submitted ? approverId : null,
      } as never)
      .select("id")
      .single()
      .throwOnError()
  ).data as { id: string };
  await db.from("findings").update({ case_id: row.id }).eq("id", fid[c.fi] ?? "").throwOnError();
  if (c.fi === 0 || c.fi === 5) {
    const png = pngs[c.fi === 0 ? 0 : 1] as Buffer;
    const path = `${org.id}/${row.id}/demo-screenshot.png`;
    await db.storage.from("evidence").upload(path, png, { contentType: "image/png", upsert: true });
    await db.from("evidence").insert({ org_id: org.id, case_id: row.id, finding_id: fid[c.fi], kind: "screenshot", storage_path: path, file_name: "screenshot.png", content_type: "image/png", bytes: png.length, sha256: (await import("node:crypto")).createHash("sha256").update(png).digest("hex"), captured_at: ago(c.published + 1), customer_visible: true, description: "Homepage (demo)" }).throwOnError();
  }
  const ev = (kind: string, d: number, to: string | null, data: Record<string, unknown> | null = null, note: string | null = null) => db.from("case_events").insert({ case_id: row.id, org_id: org.id, kind, to_status: to, created_at: ago(d), data: data as never, note, actor: staffId }).throwOnError();
  await ev("status_change", c.published, "awaiting_approval");
  await ev("note", c.published, null, null, "Internal (demo): registrar historically slow; escalate after 7 days.");
  if (c.submitted) {
    await ev("status_change", c.submitted + 1, "approved", { decision: "approved" });
    await db.from("case_decisions").insert({ org_id: org.id, case_id: row.id, user_id: approverId, user_email: "demo-approver@fixture.example", user_role: "approver", decision: "approved", action: `Report to the ${c.channel}`, target_url: findings[c.fi]?.url ?? "", channel: c.channel, evidence_version: "demo".padEnd(64, "0"), comment: "Go ahead (demo)", created_at: ago(c.submitted + 1) }).throwOnError();
    const cp = (
      await db.from("complaints").insert({ org_id: org.id, case_id: row.id, channel: c.channel, recipient: `abuse@fixture-${c.channel}.example`, subject: `Trademark infringement: ${findings[c.fi]?.domain}`, body: "Demo complaint text.", status: "submitted", submitted_at: ago(c.submitted), submitted_by: staffId, submission_method: "email", external_reference: `DEMO-${i}`, outcome: c.outcome ?? "pending", follow_up_at: new Date(now - (c.submitted - 7) * DAY).toISOString().slice(0, 10), last_response_at: c.outcome && c.outcome !== "pending" ? ago(c.removed ?? c.submitted - 2) : null, created_at: ago(c.submitted + 1) } as never).select("id").single().throwOnError()
    ).data as { id: string };
    await ev("submission_recorded", c.submitted, null, { complaint_id: cp.id, customer_note: `Request sent to the ${c.channel}.` });
    await ev("status_change", c.submitted, "submitted");
    if (c.status === "acknowledged") await ev("response_received", c.submitted - 2, "acknowledged", { complaint_id: cp.id, customer_note: "The platform confirmed receipt and is reviewing." });
    if (c.removed) {
      await ev("response_received", c.removed, null, { complaint_id: cp.id, customer_note: "The recipient confirmed removal." });
      if (c.basis === "independently_verified") await ev("verification", c.removed, null, { outcome: "looks_removed", customer_note: "Unfake checked: the site no longer loads." });
      await ev("status_change", c.removed, "removed", { removal_basis: c.basis });
    }
  }
  if (c.status === "info_requested") {
    await db.from("case_decisions").insert({ org_id: org.id, case_id: row.id, user_id: adminId, user_email: "demo-admin@fixture.example", user_role: "admin", decision: "info_requested", action: `Report to the ${c.channel}`, target_url: findings[c.fi]?.url ?? "", channel: c.channel, evidence_version: "demo".padEnd(64, "1"), comment: "Is this seller perhaps one of our Belgian resellers? (demo)", created_at: ago(1) }).throwOnError();
    await db.from("case_messages").insert({ org_id: org.id, case_id: row.id, author: adminId, author_kind: "customer", kind: "info_request", body: "Is this seller perhaps one of our Belgian resellers? (demo)", created_at: ago(1) }).throwOnError();
    await ev("status_change", 1, "info_requested", { decision: "info_requested" });
  }
}
// One case still under investigation (not visible to the customer).
await db.from("cases").insert({ org_id: org.id, brand_id: brand.id, finding_id: fid[8], title: "nordlicht-jassen.example", target_url: findings[8]?.url ?? "", status: "investigating", priority: "urgent", assigned_to: staffId, created_by: staffId, channel: "registrar" } as never).throwOnError();
await db.from("case_messages").insert({ org_id: org.id, author: adminId, author_kind: "customer", kind: "investigation_request", body: "We saw an ad on Facebook with our name and an -80% offer. Can you look into it? (demo)", created_at: ago(0, 8) }).throwOnError();
await db.from("case_messages").insert({ org_id: org.id, author: staffId, author_kind: "unfake", kind: "update", body: "Monthly update (demo): two new shops found, both in your approvals.", created_at: ago(5), handled_at: ago(5) }).throwOnError();

console.log(`Demo data for "${org.name}" seeded. Logins (password: ${PASSWORD}):
  ops:      demo-analyst@fixture.example
  customer: demo-admin@fixture.example (admin), demo-approver@fixture.example (approver), demo-viewer@fixture.example (viewer)`);
