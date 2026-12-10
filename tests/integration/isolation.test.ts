/**
 * Customer isolation and approval rights against a real local Supabase stack (`pnpm db:start`).
 * Customers read only the `portal_*` views; operational tables are staff-only. Skipped when the stack is not running.
 * All data is fictional (fixture-*).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, SB_ANON, SB_URL, supabaseUp, userClient } from "./helpers";

const up = await supabaseUp();
const run = Date.now().toString(36);

describe.skipIf(!up)("customer isolation (RLS)", () => {
  let staff: SupabaseClient;
  let alice: SupabaseClient; // admin at org A
  let carol: SupabaseClient; // viewer at org A
  let bob: SupabaseClient; // approver at org B
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const a = admin();
    const s = await userClient(`fixture-staff-${run}@example.test`);
    const al = await userClient(`fixture-alice-${run}@example.test`);
    const ca = await userClient(`fixture-carol-${run}@example.test`);
    const bo = await userClient(`fixture-bob-${run}@example.test`);
    staff = s.client;
    alice = al.client;
    carol = ca.client;
    bob = bo.client;
    ids.alice = al.id;
    ids.carol = ca.id;
    await a.from("staff").insert({ user_id: s.id, role: "operator" }).throwOnError();

    for (const k of ["A", "B"]) {
      const org = await staff.from("organizations").insert({ name: `fixture-org-${k}-${run}`, stage: "customer", notes: "internal: fixture margin note" }).select().single().throwOnError();
      ids[`org${k}`] = org.data.id;
      const brand = await staff.from("brands").insert({ org_id: org.data.id, name: `Fixture Brand ${k}`, domain_tokens: [`fixturebrand${k.toLowerCase()}`] }).select().single().throwOnError();
      ids[`brand${k}`] = brand.data.id;
      for (const [n, visible] of [["shared", true], ["internal", false]] as const) {
        const f = await staff.from("findings").insert({
          org_id: org.data.id, brand_id: brand.data.id, candidate_key: `fixture-${k}-${n}-${run}`, url: `https://fixture-${n}-${k}.example/`,
          normalized_url: `https://fixture-${n}-${k}.example`, registrable_domain: `fixture-${n}-${k}.example`,
          first_seen: new Date().toISOString(), last_seen: new Date().toISOString(), visible_to_customer: visible, score: 70,
        }).select().single().throwOnError();
        ids[`finding${k}${n}`] = f.data.id;
      }
      const c = await staff.from("cases").insert({
        org_id: org.data.id, brand_id: brand.data.id, title: `fixture case ${k}`, target_url: `https://fixture-case-${k}.example/`, status: "awaiting_approval",
        published_at: new Date().toISOString(), customer_category: "fraudulent_webshop", risk_level: "high", customer_summary: "Fixture: copies the official product photos and checkout.",
      }).select().single().throwOnError();
      ids[`case${k}`] = c.data.id;
      const hidden = await staff.from("cases").insert({ org_id: org.data.id, brand_id: brand.data.id, title: `fixture unpublished ${k}`, target_url: "https://fixture-hidden.example/", status: "investigating" }).select().single().throwOnError();
      ids[`hidden${k}`] = hidden.data.id;
    }
    await a.from("org_members").insert([
      { org_id: ids.orgA, user_id: al.id, role: "admin" },
      { org_id: ids.orgA, user_id: ca.id, role: "viewer" },
      { org_id: ids.orgB, user_id: bo.id, role: "approver" },
    ]).throwOnError();
  });

  it("anonymous clients read nothing, tables or portal views", async () => {
    const anon = createClient(SB_URL, SB_ANON, { auth: { persistSession: false } });
    for (const t of ["organizations", "brands", "findings", "cases", "jobs", "staff", "scan_requests", "case_decisions", "case_messages", "portal_cases", "portal_findings", "portal_organizations"]) {
      const { data } = await anon.from(t).select("*").limit(5);
      expect(data ?? [], t).toHaveLength(0);
    }
  });

  it("customers cannot read operational tables directly (internal columns stay internal)", async () => {
    for (const t of ["organizations", "brands", "findings", "cases", "case_events", "evidence", "complaints", "scans", "finding_decisions"]) {
      const { data } = await alice.from(t).select("*").limit(5);
      expect(data ?? [], t).toHaveLength(0);
    }
  });

  it("portal views show only the customer's own, published data", async () => {
    const orgs = await alice.from("portal_organizations").select("*");
    expect(orgs.data?.map((o) => o.id)).toEqual([ids.orgA]);
    expect(Object.keys(orgs.data?.[0] ?? {})).not.toContain("notes");
    const brands = await alice.from("portal_brands").select("id");
    expect(brands.data?.map((b) => b.id)).toEqual([ids.brandA]);
    const cases = await alice.from("portal_cases").select("*");
    expect(cases.data?.map((c) => c.id)).toEqual([ids.caseA]); // not the unpublished one, not org B's
    const keys = Object.keys(cases.data?.[0] ?? {});
    for (const internal of ["threat_type", "priority", "assigned_to", "follow_up_at", "finding_id", "created_by"]) expect(keys).not.toContain(internal);
    const findings = await alice.from("portal_findings").select("*");
    expect(findings.data?.map((x) => x.id)).toEqual([ids.findingAshared]);
    expect(Object.keys(findings.data?.[0] ?? {})).not.toContain("score");
    expect(Object.keys(findings.data?.[0] ?? {})).not.toContain("assessment");
    const other = await alice.from("portal_cases").select("id").eq("id", ids.caseB);
    expect(other.data).toHaveLength(0);
  });

  it("customers cannot write operational data or promote themselves", async () => {
    const ins = await alice.from("findings").insert({
      org_id: ids.orgA, brand_id: ids.brandA, candidate_key: `fixture-x-${run}`, url: "https://x.example/", normalized_url: "https://x.example",
      registrable_domain: "x.example", first_seen: new Date().toISOString(), last_seen: new Date().toISOString(),
    });
    expect(ins.error).not.toBeNull();
    const upd = await alice.from("cases").update({ status: "removed" }).eq("id", ids.caseA).select();
    expect(upd.data ?? []).toHaveLength(0);
    expect((await alice.from("jobs").insert({ kind: "scan", payload: {} })).error).not.toBeNull();
    expect((await alice.from("staff").insert({ user_id: ids.alice })).error).not.toBeNull();
    const role = await carol.from("org_members").update({ role: "admin" }).eq("user_id", ids.carol).select();
    expect(role.data ?? []).toHaveLength(0);
    const direct = await alice.from("case_decisions").insert({ org_id: ids.orgA, case_id: ids.caseA, user_id: ids.alice, user_role: "admin", decision: "approved", action: "x", target_url: "x", evidence_version: "x" });
    expect(direct.error).not.toBeNull();
  });

  it("only an admin or approver of the same organization can decide, on the evidence they saw", async () => {
    expect((await alice.rpc("decide_case", { p_case: ids.caseB, p_decision: "approved" })).error, "cross-tenant").not.toBeNull();
    expect((await carol.rpc("decide_case", { p_case: ids.caseA, p_decision: "approved" })).error, "viewer").not.toBeNull();
    expect((await alice.rpc("decide_case", { p_case: ids.hiddenA, p_decision: "approved" })).error, "unpublished").not.toBeNull();
    expect((await alice.rpc("decide_case", { p_case: ids.caseA, p_decision: "approved", p_evidence_version: "0".repeat(64) })).error, "stale version").not.toBeNull();
    const version = await alice.rpc("case_evidence_version", { p_case: ids.caseA });
    expect(version.data).toMatch(/^[0-9a-f]{64}$/);
    expect((await bob.rpc("case_evidence_version", { p_case: ids.caseA })).data, "no version for other tenants").toBeNull();
    const ok = await alice.rpc("decide_case", { p_case: ids.caseA, p_decision: "approved", p_comment: "fixture approval", p_evidence_version: version.data });
    expect(ok.error).toBeNull();
    const c = await staff.from("cases").select("status, approved_at, approved_by").eq("id", ids.caseA).single();
    expect(c.data?.status).toBe("approved");
    expect(c.data?.approved_by).toBe(ids.alice);
    expect((await alice.rpc("decide_case", { p_case: ids.caseA, p_decision: "approved" })).error, "twice").not.toBeNull();
    const audit = await staff.from("case_decisions").select("*").eq("case_id", ids.caseA);
    expect(audit.data).toHaveLength(1);
    expect(audit.data?.[0]).toMatchObject({ org_id: ids.orgA, user_id: ids.alice, user_role: "admin", decision: "approved", evidence_version: version.data, comment: "fixture approval", recorded_by_staff: false });
    expect(audit.data?.[0]?.user_email).toBe(`fixture-alice-${run}@example.test`);
  });

  it("the approval audit log is append-only, even for staff", async () => {
    const row = await staff.from("case_decisions").select("id").eq("case_id", ids.caseA).single();
    // No update/delete policy: RLS silently matches nothing for staff; the trigger refuses everyone else.
    expect((await staff.from("case_decisions").update({ comment: "changed" }).eq("id", row.data?.id).select()).data ?? []).toHaveLength(0);
    expect((await staff.from("case_decisions").delete().eq("id", row.data?.id).select()).data ?? []).toHaveLength(0);
    const svc = admin();
    expect((await svc.from("case_decisions").update({ comment: "changed" }).eq("id", row.data?.id)).error, "even service role").not.toBeNull();
    expect((await svc.from("case_decisions").delete().eq("id", row.data?.id)).error, "even service role").not.toBeNull();
    expect((await staff.from("case_decisions").select("comment").eq("id", row.data?.id).single()).data?.comment).toBe("fixture approval");
  });

  it("staff can record a decision only with a description of how the customer decided", async () => {
    expect((await staff.rpc("decide_case", { p_case: ids.caseB, p_decision: "approved", p_comment: "ok" })).error).not.toBeNull();
    const ok = await staff.rpc("decide_case", { p_case: ids.caseB, p_decision: "rejected", p_comment: "Customer declined by phone, 10 Dec (fixture)" });
    expect(ok.error).toBeNull();
    const row = await staff.from("case_decisions").select("user_role, recorded_by_staff").eq("case_id", ids.caseB).single();
    expect(row.data).toEqual({ user_role: "staff", recorded_by_staff: true });
  });

  it("evidence files are signed only when shared with the customer on a published case", async () => {
    const put = async (name: string, visible: boolean, caseId: string | undefined, org: string | undefined) => {
      const path = `${org}/${caseId}/${name}-${run}.txt`;
      await staff.storage.from("evidence").upload(path, new Blob([name]), { contentType: "text/plain" });
      await staff.from("evidence").insert({ org_id: org, case_id: caseId, kind: "document", storage_path: path, file_name: `${name}.txt`, sha256: name.padEnd(64, "0"), customer_visible: visible }).throwOnError();
      return path;
    };
    const shared = await put("shared", true, ids.caseA, ids.orgA);
    const internal = await put("internal", false, ids.caseA, ids.orgA);
    const unpublished = await put("unpublished", true, ids.hiddenA, ids.orgA);
    const otherOrg = await put("other", true, ids.caseB, ids.orgB);
    expect((await alice.storage.from("evidence").download(shared)).error).toBeNull();
    expect((await carol.storage.from("evidence").download(shared)).error, "viewer can read").toBeNull();
    for (const p of [internal, unpublished, otherOrg]) expect((await alice.storage.from("evidence").download(p)).error, p).not.toBeNull();
    expect((await alice.storage.from("evidence").upload(`${ids.orgA}/alice-${run}.txt`, new Blob(["x"]))).error).not.toBeNull();
    const ev = await alice.from("portal_evidence").select("storage_path");
    expect(ev.data?.map((e) => e.storage_path)).toEqual([shared]);
  });

  it("customers see progress and submitted requests, not internal notes, drafts of unpublished cases or other tenants", async () => {
    for (const [caseId, kind, note, data] of [
      [ids.caseA, "note", "internal: fixture operator note", null],
      [ids.caseA, "verification", "HTTP 404 internal detail", { customer_note: "The page no longer loads." }],
      [ids.hiddenA, "status_change", "x", null],
    ] as const)
      await staff.from("case_events").insert({ case_id: caseId, org_id: ids.orgA, kind, note, data }).throwOnError();
    for (const caseId of [ids.caseA, ids.hiddenA])
      await staff.from("complaints").insert({ org_id: ids.orgA, case_id: caseId, channel: "registrar", recipient: "abuse@fixture-registrar.example", subject: "s", body: "b" }).throwOnError();
    const events = await alice.from("portal_case_events").select("*");
    expect(events.data?.map((e) => e.kind)).toContain("verification");
    expect(events.data?.some((e) => e.kind === "note")).toBe(false);
    expect(events.data?.some((e) => e.case_id === ids.hiddenA)).toBe(false);
    expect(events.data?.find((e) => e.kind === "verification")?.customer_note).toBe("The page no longer loads.");
    expect(Object.keys(events.data?.[0] ?? {})).not.toContain("note");
    const complaints = await alice.from("portal_complaints").select("case_id");
    expect(complaints.data?.map((c) => c.case_id)).toEqual([ids.caseA]);
    expect((await bob.from("portal_complaints").select("case_id").eq("org_id", ids.orgA)).data ?? []).toHaveLength(0);
  });

  it("customers write messages only as themselves, on their own published cases", async () => {
    const ok = await carol.from("case_messages").insert({ org_id: ids.orgA, case_id: ids.caseA, author: ids.carol, author_kind: "customer", kind: "message", body: "fixture question" });
    expect(ok.error).toBeNull();
    const asUnfake = await carol.from("case_messages").insert({ org_id: ids.orgA, case_id: ids.caseA, author: ids.carol, author_kind: "unfake", kind: "update", body: "spoof" });
    expect(asUnfake.error).not.toBeNull();
    const hidden = await carol.from("case_messages").insert({ org_id: ids.orgA, case_id: ids.hiddenA, author: ids.carol, author_kind: "customer", body: "x" });
    expect(hidden.error).not.toBeNull();
    const cross = await carol.from("case_messages").insert({ org_id: ids.orgB, case_id: ids.caseB, author: ids.carol, author_kind: "customer", body: "x" });
    expect(cross.error).not.toBeNull();
    expect((await bob.from("case_messages").select("id").eq("org_id", ids.orgA)).data ?? []).toHaveLength(0);
  });

  it("only customer admins manage roles, and the last admin stays", async () => {
    expect((await carol.rpc("set_member_role", { p_org: ids.orgA, p_user: ids.carol, p_role: "admin" })).error, "viewer self-promote").not.toBeNull();
    expect((await alice.rpc("set_member_role", { p_org: ids.orgA, p_user: ids.alice, p_role: "viewer" })).error, "last admin").not.toBeNull();
    expect((await bob.rpc("set_member_role", { p_org: ids.orgA, p_user: ids.carol, p_role: "admin" })).error, "cross-tenant").not.toBeNull();
    expect((await alice.rpc("set_member_role", { p_org: ids.orgA, p_user: ids.carol, p_role: "approver" })).error).toBeNull();
    const members = await alice.from("portal_members").select("user_id, role").eq("org_id", ids.orgA);
    expect(members.data?.find((m) => m.user_id === ids.carol)?.role).toBe("approver");
    expect((await carol.rpc("set_my_notify", { p_org: ids.orgA, p_notify: { threats: false } })).error).toBeNull();
    expect((await carol.rpc("set_my_notify", { p_org: ids.orgB, p_notify: { threats: false } })).error, "not a member").not.toBeNull();
  });

  it("free scan requests are visible to staff only", async () => {
    await admin().from("scan_requests").insert({ company: `fixture-lead-${run}`, website: "https://fixture-lead.example", email: "lead@fixture-lead.example", ip_hash: "fixture" }).throwOnError();
    expect((await alice.from("scan_requests").select("id").eq("company", `fixture-lead-${run}`)).data ?? []).toHaveLength(0);
    expect((await alice.from("scan_requests").insert({ company: "x", website: "https://x.example", email: "x@x.example", ip_hash: "x" })).error).not.toBeNull();
    expect((await staff.from("scan_requests").select("id").eq("company", `fixture-lead-${run}`)).data).toHaveLength(1);
  });

  it("staff see all organizations and can edit only their own profile fields", async () => {
    expect((await staff.from("organizations").select("id").in("id", [ids.orgA, ids.orgB])).data).toHaveLength(2);
    const me = (await staff.auth.getUser()).data.user?.id;
    expect((await staff.from("staff").update({ display_name: "Fixture Analyst" }).eq("user_id", me).select("display_name")).data?.[0]?.display_name).toBe("Fixture Analyst");
    expect((await staff.from("staff").update({ role: "admin" }).eq("user_id", me)).error, "role change").not.toBeNull();
  });
});
