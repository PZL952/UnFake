/**
 * Customer isolation (acceptance 22) against a real local Supabase stack (`pnpm db:start`).
 * Skipped when the stack is not running. All data is fictional (fixture-*).
 */
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { beforeAll, describe, expect, it } from "vitest";
import { admin, SB_ANON, SB_URL, supabaseUp, userClient } from "./helpers";

const up = await supabaseUp();
const run = Date.now().toString(36);

describe.skipIf(!up)("customer isolation (RLS)", () => {
  let staff: SupabaseClient;
  let alice: SupabaseClient; // approver at org A
  let bob: SupabaseClient; // viewer at org B
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    const a = admin();
    const s = await userClient(`fixture-staff-${run}@example.test`);
    const al = await userClient(`fixture-alice-${run}@example.test`);
    const bo = await userClient(`fixture-bob-${run}@example.test`);
    staff = s.client;
    alice = al.client;
    bob = bo.client;
    await a.from("staff").insert({ user_id: s.id, role: "operator" }).throwOnError();

    for (const k of ["A", "B"]) {
      const org = await staff.from("organizations").insert({ name: `fixture-org-${k}-${run}`, stage: "customer" }).select().single().throwOnError();
      ids[`org${k}`] = org.data.id;
      const brand = await staff.from("brands").insert({ org_id: org.data.id, name: `Fixture Brand ${k}`, domain_tokens: [`fixturebrand${k.toLowerCase()}`] }).select().single().throwOnError();
      ids[`brand${k}`] = brand.data.id;
      for (const [n, visible] of [["shared", true], ["internal", false]] as const) {
        const f = await staff.from("findings").insert({
          org_id: org.data.id, brand_id: brand.data.id, candidate_key: `fixture-${k}-${n}-${run}`, url: `https://fixture-${n}-${k}.example/`,
          normalized_url: `https://fixture-${n}-${k}.example`, registrable_domain: `fixture-${n}-${k}.example`,
          first_seen: new Date().toISOString(), last_seen: new Date().toISOString(), visible_to_customer: visible,
        }).select().single().throwOnError();
        ids[`finding${k}${n}`] = f.data.id;
      }
      const c = await staff.from("cases").insert({ org_id: org.data.id, brand_id: brand.data.id, title: `fixture case ${k}`, target_url: "https://fixture.example/", status: "awaiting_approval" }).select().single().throwOnError();
      ids[`case${k}`] = c.data.id;
    }
    await a.from("org_members").insert([
      { org_id: ids.orgA, user_id: al.id, role: "approver" },
      { org_id: ids.orgB, user_id: bo.id, role: "viewer" },
    ]).throwOnError();
  });

  it("anonymous clients read nothing", async () => {
    const anon = createClient(SB_URL, SB_ANON, { auth: { persistSession: false } });
    for (const t of ["organizations", "brands", "findings", "cases", "jobs", "staff", "scan_requests"]) {
      const { data } = await anon.from(t).select("id").limit(5);
      expect(data ?? [], t).toHaveLength(0);
    }
  });

  it("a customer sees only its own organization, brands and cases", async () => {
    const orgs = await alice.from("organizations").select("id");
    expect(orgs.data?.map((o) => o.id)).toEqual([ids.orgA]);
    const brands = await alice.from("brands").select("id");
    expect(brands.data?.map((b) => b.id)).toEqual([ids.brandA]);
    const cases = await alice.from("cases").select("id");
    expect(cases.data?.map((c) => c.id)).toEqual([ids.caseA]);
    const other = await alice.from("cases").select("id").eq("id", ids.caseB);
    expect(other.data).toHaveLength(0);
  });

  it("customers only see findings an operator shared", async () => {
    const f = await alice.from("findings").select("id");
    expect(f.data?.map((x) => x.id)).toEqual([ids.findingAshared]);
  });

  it("customers cannot write operational data", async () => {
    const ins = await alice.from("findings").insert({
      org_id: ids.orgA, brand_id: ids.brandA, candidate_key: `fixture-x-${run}`, url: "https://x.example/", normalized_url: "https://x.example",
      registrable_domain: "x.example", first_seen: new Date().toISOString(), last_seen: new Date().toISOString(),
    });
    expect(ins.error).not.toBeNull();
    const upd = await alice.from("cases").update({ status: "removed" }).eq("id", ids.caseA).select();
    expect(upd.data ?? []).toHaveLength(0);
    const jobs = await alice.from("jobs").insert({ kind: "scan", payload: {} });
    expect(jobs.error).not.toBeNull();
    const selfPromote = await alice.from("staff").insert({ user_id: (await alice.auth.getUser()).data.user?.id });
    expect(selfPromote.error).not.toBeNull();
  });

  it("only an approver of the same organization can approve a case", async () => {
    const cross = await alice.rpc("approve_case", { p_case: ids.caseB });
    expect(cross.error).not.toBeNull();
    const viewer = await bob.rpc("approve_case", { p_case: ids.caseB });
    expect(viewer.error).not.toBeNull();
    const ok = await alice.rpc("approve_case", { p_case: ids.caseA, p_note: "fixture approval" });
    expect(ok.error).toBeNull();
    const c = await staff.from("cases").select("status, approved_at").eq("id", ids.caseA).single();
    expect(c.data?.status).toBe("approved");
    const again = await alice.rpc("approve_case", { p_case: ids.caseA });
    expect(again.error).not.toBeNull();
  });

  it("evidence files are isolated per organization", async () => {
    const path = `${ids.orgB}/fixture-${run}.txt`;
    const upl = await staff.storage.from("evidence").upload(path, new Blob(["fixture evidence"]), { contentType: "text/plain" });
    expect(upl.error).toBeNull();
    const fromAlice = await alice.storage.from("evidence").download(path);
    expect(fromAlice.error).not.toBeNull();
    const fromBob = await bob.storage.from("evidence").download(path);
    expect(fromBob.error).toBeNull();
    const bobUpload = await bob.storage.from("evidence").upload(`${ids.orgB}/bob-${run}.txt`, new Blob(["x"]));
    expect(bobUpload.error).not.toBeNull();
  });

  it("site identifiers (cross-brand) are visible to staff only", async () => {
    await staff.from("site_identifiers").insert({ org_id: ids.orgA, brand_id: ids.brandA, registrable_domain: "fixture-shared-A.example", kind: "gtm", value: `GTM-FIX${run}` }).throwOnError();
    for (const c of [alice, bob, createClient(SB_URL, SB_ANON, { auth: { persistSession: false } })]) {
      const { data } = await c.from("site_identifiers").select("id").eq("value", `GTM-FIX${run}`);
      expect(data ?? []).toHaveLength(0);
    }
    const write = await alice.from("site_identifiers").insert({ org_id: ids.orgA, brand_id: ids.brandA, registrable_domain: "x.example", kind: "gtm", value: "GTM-X" });
    expect(write.error).not.toBeNull();
    const asStaff = await staff.from("site_identifiers").select("id").eq("value", `GTM-FIX${run}`);
    expect(asStaff.data).toHaveLength(1);
  });

  it("free scan requests are visible to staff only", async () => {
    await admin().from("scan_requests").insert({ company: `fixture-lead-${run}`, website: "https://fixture-lead.example", email: "lead@fixture-lead.example", ip_hash: "fixture" }).throwOnError();
    const asCustomer = await alice.from("scan_requests").select("id").eq("company", `fixture-lead-${run}`);
    expect(asCustomer.data ?? []).toHaveLength(0);
    const insert = await alice.from("scan_requests").insert({ company: "x", website: "https://x.example", email: "x@x.example", ip_hash: "x" });
    expect(insert.error).not.toBeNull();
    const asStaff = await staff.from("scan_requests").select("id").eq("company", `fixture-lead-${run}`);
    expect(asStaff.data).toHaveLength(1);
  });

  it("customers see case progress and the complaint text, but not internal notes or early drafts", async () => {
    const draft = await staff.from("cases").insert({ org_id: ids.orgA, brand_id: ids.brandA, title: `fixture draft case ${run}`, target_url: "https://fixture-draft.example/", status: "investigating" }).select().single().throwOnError();
    for (const [caseId, kind, note] of [[ids.caseA, "note", "internal: fixture operator note"], [ids.caseA, "verification", "HTTP 404"], [draft.data.id, "note", "x"]] as const)
      await staff.from("case_events").insert({ case_id: caseId, org_id: ids.orgA, kind, note }).throwOnError();
    for (const caseId of [ids.caseA, draft.data.id])
      await staff.from("complaints").insert({ org_id: ids.orgA, case_id: caseId, channel: "registrar", recipient: "abuse@fixture-registrar.example", subject: "s", body: "b" }).throwOnError();
    const events = await alice.from("case_events").select("kind, note").eq("org_id", ids.orgA);
    expect(events.data?.map((e) => e.kind)).toContain("verification");
    expect(events.data?.some((e) => e.kind === "note")).toBe(false);
    const complaints = await alice.from("complaints").select("case_id");
    expect(complaints.data?.map((c) => c.case_id)).toEqual([ids.caseA]);
    const otherOrg = await bob.from("complaints").select("case_id");
    expect(otherOrg.data ?? []).toHaveLength(0);
  });

  it("staff see all organizations", async () => {
    const orgs = await staff.from("organizations").select("id").in("id", [ids.orgA, ids.orgB]);
    expect(orgs.data).toHaveLength(2);
  });
});
