/**
 * Acceptance walk-through of the full workflow against the local Supabase stack, with fictional data (fixture-*):
 * scan candidate → review queue → analyst decision → case → publish → approval request → authorized approval →
 * manual submission → recipient response → removal with basis → portal status and metrics.
 * The steps mirror what the ops/portal server actions do; transitions are checked with the same caseFlow rules.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { customerMetrics, type MetricCase } from "../../src/lib/threats";
import { type CaseStatus, transitionBlocker } from "../../src/ops/caseFlow";
import { applyDecision } from "../../src/ops/queue";
import { admin, supabaseUp, userClient } from "./helpers";

const up = await supabaseUp();
const run = Date.now().toString(36);

describe.skipIf(!up)("full workflow (fixture data)", () => {
  let staff: SupabaseClient;
  let approver: SupabaseClient;
  let viewer: SupabaseClient;
  let outsider: SupabaseClient;
  const ids: Record<string, string> = {};
  let status: CaseStatus = "investigating";

  const move = async (to: CaseStatus, ctx: Partial<Parameters<typeof transitionBlocker>[2]> = {}, data?: Record<string, unknown>) => {
    const blocker = transitionBlocker(status, to, { hasValidAuthorization: true, hasEvidence: true, hasSubmittedComplaint: false, published: true, ...ctx });
    expect(blocker, `${status} → ${to}`).toBeNull();
    await staff.from("cases").update({ status: to, ...(data ?? {}) }).eq("id", ids.case).throwOnError();
    await staff.from("case_events").insert({ case_id: ids.case, org_id: ids.org, kind: "status_change", from_status: status, to_status: to, data: data?.removal_basis ? { removal_basis: data.removal_basis } : null }).throwOnError();
    status = to;
  };

  beforeAll(async () => {
    const s = await userClient(`fixture-wf-staff-${run}@example.test`);
    const ap = await userClient(`fixture-wf-approver-${run}@example.test`);
    const vi = await userClient(`fixture-wf-viewer-${run}@example.test`);
    const ou = await userClient(`fixture-wf-outsider-${run}@example.test`);
    staff = s.client;
    approver = ap.client;
    viewer = vi.client;
    outsider = ou.client;
    ids.staff = s.id;
    ids.approver = ap.id;
    await admin().from("staff").insert({ user_id: s.id, role: "operator", display_name: "Fixture Analyst", title: "Brand protection specialist (fixture)" }).throwOnError();
    const org = await staff.from("organizations").insert({ name: `fixture-wf-org-${run}`, stage: "customer", account_manager: s.id }).select().single().throwOnError();
    ids.org = org.data.id;
    const other = await staff.from("organizations").insert({ name: `fixture-wf-other-${run}`, stage: "customer" }).select().single().throwOnError();
    const brand = await staff.from("brands").insert({ org_id: ids.org, name: "Fixture Wear", domain_tokens: ["fixturewear"], official_domains: ["fixturewear.example"] }).select().single().throwOnError();
    ids.brand = brand.data.id;
    await staff.from("authorizations").insert({ org_id: ids.org, brand_id: ids.brand, signatory_name: "Fixture Signer", scope: "fixture: all channels", valid_from: "2026-01-01" }).throwOnError();
    await admin().from("org_members").insert([
      { org_id: ids.org, user_id: ap.id, role: "approver" },
      { org_id: ids.org, user_id: vi.id, role: "viewer" },
      { org_id: other.data.id, user_id: ou.id, role: "admin" },
    ]).throwOnError();
  });

  it("1. a scan candidate lands in the review queue, invisible to the customer", async () => {
    const now = new Date().toISOString();
    const f = await staff.from("findings").insert({
      org_id: ids.org, brand_id: ids.brand, candidate_key: `fixture-wf-${run}`, url: "https://fixturewear-outlet.example/sale",
      normalized_url: "https://fixturewear-outlet.example/sale", registrable_domain: "fixturewear-outlet.example", first_seen: now, last_seen: now,
      score: 72, category: "suspected_fake_webshop", facts: { title: "Fixture Wear outlet -70%", domain: { registrar: "Fixture Registrar" } },
    }).select().single().throwOnError();
    ids.finding = f.data.id;
    const queue = await staff.from("findings").select("id").eq("review_status", "new").eq("org_id", ids.org);
    expect(queue.data?.map((x) => x.id)).toEqual([ids.finding]);
    expect((await approver.from("portal_findings").select("id")).data).toHaveLength(0);
  });

  it("2. the analyst confirms it (recorded with reason) and opens a case with evidence", async () => {
    const r = applyDecision({ decision: "confirm", score: 72, reviewStatus: "new", category: "suspected_fake_webshop", reason: "Copies official photos; checkout collects card data" });
    if ("error" in r) throw new Error(r.error);
    await staff.from("findings").update(r.update).eq("id", ids.finding).throwOnError();
    await staff.from("finding_decisions").insert({ org_id: ids.org, finding_id: ids.finding, actor: ids.staff, decision: "confirm", from_status: "new", to_status: "confirmed_threat", reason: "Copies official photos; checkout collects card data" }).throwOnError();
    const c = await staff.from("cases").insert({
      org_id: ids.org, brand_id: ids.brand, finding_id: ids.finding, title: "fixturewear-outlet.example", target_url: "https://fixturewear-outlet.example/sale",
      channel: "registrar", priority: "high", assigned_to: ids.staff, customer_category: "fraudulent_webshop", created_by: ids.staff,
    }).select().single().throwOnError();
    ids.case = c.data.id;
    await staff.from("findings").update({ case_id: ids.case }).eq("id", ids.finding).throwOnError();
    const path = `${ids.org}/${ids.case}/fixture-screenshot-${run}.png`;
    await staff.storage.from("evidence").upload(path, new Blob(["fixture png"]), { contentType: "image/png" });
    await staff.from("evidence").insert({ org_id: ids.org, case_id: ids.case, finding_id: ids.finding, kind: "screenshot", storage_path: path, file_name: "screenshot.png", sha256: "a".repeat(64), customer_visible: true }).throwOnError();
    ids.path = path;
    await staff.from("case_events").insert({ case_id: ids.case, org_id: ids.org, kind: "note", note: "internal: fixture registrar is slow" }).throwOnError();
    expect((await approver.from("portal_cases").select("id")).data, "not yet published").toHaveLength(0);
  });

  it("3. publishing makes it a threat for the customer; requesting approval needs publication", async () => {
    expect(transitionBlocker("investigating", "awaiting_approval", { hasValidAuthorization: true, hasEvidence: true, hasSubmittedComplaint: false, published: false })).not.toBeNull();
    await staff.from("cases").update({ published_at: new Date().toISOString(), risk_level: "high", customer_summary: "A shop using your name and photos at discount prices.", proposed_action: "Report to the registrar", customer_title: "Fake outlet shop" }).eq("id", ids.case).throwOnError();
    await move("awaiting_approval");
    const threats = await viewer.from("portal_cases").select("id, title, status, specialist, evidence_count").eq("id", ids.case).single();
    expect(threats.data).toMatchObject({ title: "Fake outlet shop", status: "awaiting_approval", specialist: "Fixture Analyst", evidence_count: 1 });
    expect((await viewer.storage.from("evidence").download(ids.path ?? "")).error).toBeNull();
    const events = await viewer.from("portal_case_events").select("kind").eq("case_id", ids.case);
    expect(events.data?.some((e) => e.kind === "note")).toBe(false);
  });

  it("4. a viewer and another tenant cannot approve; the approver can, on the version they saw", async () => {
    expect((await viewer.rpc("decide_case", { p_case: ids.case, p_decision: "approved" })).error).not.toBeNull();
    expect((await outsider.rpc("decide_case", { p_case: ids.case, p_decision: "approved" })).error).not.toBeNull();
    const seen = (await approver.rpc("case_evidence_version", { p_case: ids.case })).data as string;
    // Evidence changes after the approver opened the case: their decision is refused.
    await staff.from("evidence").insert({ org_id: ids.org, case_id: ids.case, kind: "document", storage_path: `${ids.org}/${ids.case}/note-${run}.txt`, file_name: "note.txt", sha256: "b".repeat(64), customer_visible: true }).throwOnError();
    expect((await approver.rpc("decide_case", { p_case: ids.case, p_decision: "approved", p_evidence_version: seen })).error?.message).toMatch(/evidence changed/);
    const fresh = (await approver.rpc("case_evidence_version", { p_case: ids.case })).data as string;
    expect((await approver.rpc("decide_case", { p_case: ids.case, p_decision: "approved", p_comment: "Go ahead (fixture)", p_evidence_version: fresh })).error).toBeNull();
    status = "approved";
    const audit = await staff.from("case_decisions").select("user_role, decision, evidence_version, user_email").eq("case_id", ids.case).single();
    expect(audit.data).toMatchObject({ user_role: "approver", decision: "approved", evidence_version: fresh, user_email: `fixture-wf-approver-${run}@example.test` });
  });

  it("5. the analyst submits by hand, logs the response, and records removal only with a basis", async () => {
    const draft = await staff.from("complaints").insert({ org_id: ids.org, case_id: ids.case, channel: "registrar", recipient: "abuse@fixture-registrar.example", subject: "Abuse report", body: "fixture body" }).select().single().throwOnError();
    await staff.from("complaints").update({ status: "submitted", submitted_at: new Date().toISOString(), submitted_by: ids.staff, submission_method: "email", follow_up_at: "2026-12-17", external_reference: "FIX-1" }).eq("id", draft.data.id).throwOnError();
    await move("submitted", { hasSubmittedComplaint: true });
    // Without a recorded response or a verification, "removed" is refused.
    expect(transitionBlocker("submitted", "removed", { hasValidAuthorization: true, hasEvidence: true, hasSubmittedComplaint: true, removalBasis: "recipient_confirmed" })).not.toBeNull();
    await staff.from("complaints").update({ outcome: "removed", last_response_at: new Date().toISOString() }).eq("id", draft.data.id).throwOnError();
    await staff.from("case_events").insert({ case_id: ids.case, org_id: ids.org, kind: "response_received", note: "Registrar suspended the domain", data: { complaint_id: draft.data.id, customer_note: "The registrar confirmed the domain is suspended." } }).throwOnError();
    await move("removed", { hasSubmittedComplaint: true, removalBasis: "recipient_confirmed", hasRecipientResponse: true }, { removal_basis: "recipient_confirmed" });
  });

  it("6. the portal shows the outcome and metrics count the case once", async () => {
    const c = await approver.from("portal_cases").select("*").eq("id", ids.case).single();
    expect(c.data).toMatchObject({ status: "removed", removal_basis: "recipient_confirmed" });
    expect(c.data?.removed_at).not.toBeNull();
    expect(c.data?.submitted_at).not.toBeNull();
    const notes = await approver.from("portal_case_events").select("kind, customer_note").eq("case_id", ids.case);
    expect(notes.data?.find((e) => e.kind === "response_received")?.customer_note).toBe("The registrar confirmed the domain is suspended.");
    const complaint = await approver.from("portal_complaints").select("recipient, status, outcome").eq("case_id", ids.case).single();
    expect(complaint.data).toEqual({ recipient: "abuse@fixture-registrar.example", status: "submitted", outcome: "removed" });
    const m = customerMetrics([c.data as MetricCase], new Date(Date.now() - 30 * 86_400_000));
    expect(m).toMatchObject({ activeThreats: 0, newThreats: 1, removed: 1, removedVerified: 0, pendingApprovals: 0 });
    expect(m.medianRemovalDays).toBeUndefined(); // one sample: no average shown
    const org = await approver.from("portal_organizations").select("contact_name, contact_title").single();
    expect(org.data).toEqual({ contact_name: "Fixture Analyst", contact_title: "Brand protection specialist (fixture)" });
    expect((await outsider.from("portal_cases").select("id").eq("id", ids.case)).data).toHaveLength(0);
  });
});
