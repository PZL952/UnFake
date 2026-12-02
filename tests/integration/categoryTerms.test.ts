/**
 * Saving AI product words on a brand, against a real local Supabase stack (`pnpm db:start`). The AI is faked.
 * Skipped when the stack is not running. All data is fictional (fixture-*).
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { admin, supabaseUp } from "./helpers";

vi.mock("../../src/discovery/net", () => ({
  getJson: async () => ({
    status: 200,
    json: { choices: [{ message: { content: JSON.stringify({ product_types: [{ english: "bottle", dutch: "fles", german: "Flasche", french: "gourde" }] }) } }] },
  }),
}));
const { fillCategoryTerms } = await import("../../src/ops/categoryTerms");

const up = await supabaseUp();
const run = Date.now().toString(36);

describe.skipIf(!up)("product words on a brand", () => {
  const db = admin();
  let orgId = "";
  beforeAll(async () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("AI_MODEL", "fixture-model");
    vi.stubEnv("AI_API_KEY", "fixture-key");
    const org = await db.from("organizations").insert({ name: `fixture-org-terms-${run}` }).select().single().throwOnError();
    orgId = org.data.id;
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await db.from("organizations").delete().eq("id", orgId);
  });

  const brand = async (terms: string[]) =>
    (
      await db
        .from("brands")
        // .invalid never resolves, so the official site fetch fails fast and the AI answers from the brand name.
        .insert({ org_id: orgId, name: "Fixture Flask", domain_tokens: ["fixtureflask"], official_domains: ["fixtureflask.invalid"], category_terms: terms })
        .select()
        .single()
        .throwOnError()
    ).data;

  it("fills an empty brand and saves the words", async () => {
    const b = await brand([]);
    expect(await fillCategoryTerms(db, b, undefined, { onlyIfEmpty: true })).toEqual({ terms: ["bottle", "fles", "flasche", "gourde"] });
    const { data } = await db.from("brands").select("category_terms").eq("id", b.id).single();
    expect(data?.category_terms).toEqual(["bottle", "fles", "flasche", "gourde"]);
  });

  it("leaves words an operator entered alone, also when they were saved while the AI was answering", async () => {
    const b = await brand(["zitzak"]);
    expect(await fillCategoryTerms(db, b, undefined, { onlyIfEmpty: true })).toEqual({ reason: "brand already has product words" });
    // Stale row (read before the operator saved): the conditional update must not overwrite.
    expect(await fillCategoryTerms(db, { ...b, category_terms: [] }, undefined, { onlyIfEmpty: true })).toEqual({ reason: "brand already has product words" });
    const { data } = await db.from("brands").select("category_terms").eq("id", b.id).single();
    expect(data?.category_terms).toEqual(["zitzak"]);
  });

  it("the operator button replaces existing words", async () => {
    const b = await brand(["zitzak"]);
    expect(await fillCategoryTerms(db, b)).toEqual({ terms: ["bottle", "fles", "flasche", "gourde"] });
  });
});
