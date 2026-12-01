import { describe, expect, it, vi } from "vitest";

// Fake OpenAI endpoint: answers like an account without access to the model.
vi.mock("../src/discovery/net", () => ({
  getJson: async () => ({ status: 404, json: { error: { code: "model_not_found", message: "The model `fixture-model` does not exist or you do not have access to it." } } }),
}));

const { AiCallFailed, classifyCandidate } = await import("../src/discovery/classify");
const { Budget } = await import("../src/discovery/budget");
const { BrandProfileSchema } = await import("../src/discovery/types");

const brand = BrandProfileSchema.parse({ id: "fixture-brand", name: "Fixture Toys", domainTokens: ["fixturetoys"], officialDomains: ["fixturetoys.com"] });
const cand = { id: "x", brandId: "fixture-brand", url: "https://fixture-shop.example/", normalizedUrl: "https://fixture-shop.example/", host: "fixture-shop.example", registrableDomain: "fixture-shop.example", firstSeen: "", lastSeen: "", provenance: [], retrieval: "retrieved" } as never;

describe("AI call errors", () => {
  it("reports the provider's error code and message, and counts the failed call", async () => {
    vi.stubEnv("AI_PROVIDER", "openai");
    vi.stubEnv("AI_MODEL", "fixture-model");
    vi.stubEnv("AI_API_KEY", "fixture-key");
    const budget = new Budget();
    const err = await classifyCandidate(cand, brand, "page", budget, "/nonexistent/ro-cache").catch((e) => e);
    expect(err).toBeInstanceOf(AiCallFailed);
    expect(err.message).toMatch(/HTTP 404: model_not_found The model `fixture-model` does not exist/);
    expect(err.message).not.toContain("fixture-key");
    expect(budget.report()[0]).toMatchObject({ provider: "ai:openai", requests: 1, errors: 1 });
  });
});
