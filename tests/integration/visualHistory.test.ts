/**
 * Visual search history (monthly provider usage over all scans, photos searched recently per brand), against a real
 * local Supabase stack (`pnpm db:start`). Skipped when the stack is not running. All data is fictional (fixture-*).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { visualHistory } from "../../src/ops/jobs";
import { admin, supabaseUp } from "./helpers";

const up = await supabaseUp();
const run = Date.now().toString(36);

describe.skipIf(!up)("visual search history", () => {
  const db = admin();
  let orgId = "";
  let brandId = "";
  let otherBrand = "";
  let before: Record<string, number> = {};
  beforeAll(async () => {
    const org = await db.from("organizations").insert({ name: `fixture-org-visual-${run}` }).select().single().throwOnError();
    orgId = org.data.id;
    const mk = async (name: string) =>
      (await db.from("brands").insert({ org_id: orgId, name, domain_tokens: ["fixturevisual"], official_domains: ["fixturevisual.invalid"] }).select().single().throwOnError()).data.id;
    brandId = await mk("Fixture Visual");
    otherBrand = await mk("Fixture Other");
    before = (await visualHistory(db, brandId)).monthUsed;
    const now = new Date().toISOString();
    const old = new Date(Date.now() - 40 * 86_400_000).toISOString();
    await db
      .from("scans")
      .insert([
        { org_id: orgId, brand_id: brandId, status: "done", started_at: now, usage: [{ provider: "serpapi_lens", kind: "paid", requests: 5, estUsd: 0.125, errors: 0 }, { provider: "dataforseo", kind: "paid", requests: 9, estUsd: 0.01, errors: 0 }], metrics: { visualSearched: JSON.stringify(["serpapi_lens|https://fixturevisual.invalid/a.jpg"]) } },
        { org_id: orgId, brand_id: otherBrand, status: "done", started_at: now, usage: [{ provider: "google_vision", kind: "paid", requests: 7, estUsd: 0.02, errors: 0 }], metrics: { visualSearched: JSON.stringify(["google_vision|https://fixtureother.invalid/b.jpg"]) } },
        { org_id: orgId, brand_id: brandId, status: "done", started_at: old, usage: [{ provider: "serpapi_lens", kind: "paid", requests: 100, estUsd: 2.5, errors: 0 }], metrics: { visualSearched: JSON.stringify(["serpapi_lens|https://fixturevisual.invalid/old.jpg"]) } },
      ])
      .throwOnError();
  });
  afterAll(async () => {
    await db.from("organizations").delete().eq("id", orgId);
  });

  it("sums this month's visual requests over all brands and lists this brand's recent photos only", async () => {
    const h = await visualHistory(db, brandId);
    expect((h.monthUsed.serpapi_lens ?? 0) - (before.serpapi_lens ?? 0)).toBe(5);
    expect((h.monthUsed.google_vision ?? 0) - (before.google_vision ?? 0)).toBe(7);
    expect(h.monthUsed.dataforseo).toBeUndefined();
    expect(h.recent).toEqual(["serpapi_lens|https://fixturevisual.invalid/a.jpg"]);
  });
});
