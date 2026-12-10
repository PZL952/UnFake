import { describe, expect, it } from "vitest";
import { caseRef, caseStage, customerMetrics, type MetricCase, platformOf, queueGroupKey, STAGES, suggestCustomerCategory } from "../src/lib/threats";
import { applyDecision, GROUP_DECISIONS } from "../src/ops/queue";

const base: MetricCase = { id: "fixture-1", status: "awaiting_approval", category: "fraudulent_webshop", target_url: "https://fixture-shop.example/", removal_basis: null, published_at: "2026-12-01T10:00:00Z", submitted_at: null, removed_at: null };
const c = (o: Partial<MetricCase>): MetricCase => ({ ...base, ...o });

describe("caseStage", () => {
  it("maps statuses to the customer workflow", () => {
    expect(caseStage("investigating").stage).toBe("investigated");
    expect(caseStage("acknowledged").stage).toBe("in_progress");
    expect(caseStage("info_requested")).toMatchObject({ stage: "awaiting_approval", side: "info_requested" });
    expect(caseStage("not_removed")).toMatchObject({ stage: "in_progress", side: "not_removed" });
  });
  it("only an independent check reaches 'removal verified'", () => {
    expect(caseStage("removed", "independently_verified").stage).toBe("verified");
    expect(caseStage("removed", "recipient_confirmed").stage).toBe("removed");
    expect(caseStage("removed", "recipient_confirmed").step).toBe(STAGES.indexOf("removed"));
  });
});

describe("customerMetrics", () => {
  const since = new Date("2026-11-10T00:00:00Z");
  it("counts each case once and separates removal bases", () => {
    const m = customerMetrics(
      [
        c({}),
        c({ id: "2", status: "submitted", submitted_at: "2026-12-02T00:00:00Z" }),
        c({ id: "3", status: "removed", removal_basis: "independently_verified", submitted_at: "2026-12-01T00:00:00Z", removed_at: "2026-12-03T00:00:00Z" }),
        c({ id: "4", status: "removed", removal_basis: "already_inactive", removed_at: "2026-12-03T00:00:00Z" }),
        c({ id: "5", status: "removed", removal_basis: "recipient_confirmed", submitted_at: "2026-12-01T00:00:00Z", removed_at: "2026-12-05T00:00:00Z" }),
      ],
      since,
    );
    expect(m.activeThreats).toBe(2);
    expect(m.pendingApprovals).toBe(1);
    expect(m.takedownsInProgress).toBe(1);
    expect(m.removed).toBe(2); // already_inactive is not a removal success
    expect(m.removedVerified).toBe(1);
    expect(m.historical).toBe(3);
  });
  it("shows no median removal time below three samples", () => {
    const two = [1, 2].map((i) => c({ id: `r${i}`, status: "removed", removal_basis: "recipient_confirmed", submitted_at: "2026-12-01T00:00:00Z", removed_at: `2026-12-0${1 + i}T00:00:00Z` }));
    expect(customerMetrics(two, since).medianRemovalDays).toBeUndefined();
    const three = [...two, c({ id: "r3", status: "removed", removal_basis: "independently_verified", submitted_at: "2026-12-01T00:00:00Z", removed_at: "2026-12-07T00:00:00Z" })];
    expect(customerMetrics(three, since).medianRemovalDays).toBe(2);
  });
  it("counts only cases published in the period as new", () => {
    expect(customerMetrics([c({ published_at: "2026-10-01T00:00:00Z" })], since).newThreats).toBe(0);
  });
});

describe("platforms and grouping", () => {
  it("names platforms and Meta ads", () => {
    expect(platformOf("https://www.bol.com/nl/p/fixture/1").kind).toBe("marketplace");
    expect(platformOf("https://www.instagram.com/fixture").kind).toBe("social");
    expect(platformOf("https://www.facebook.com/ads/library/?id=1").name).toBe("Meta Ads");
    expect(platformOf("https://fixture-shop.example/x")).toEqual({ kind: "website", name: "fixture-shop.example" });
  });
  it("suggests a customer category", () => {
    expect(suggestCustomerCategory("suspected_fake_webshop", "https://fixture-shop.example")).toBe("fraudulent_webshop");
    expect(suggestCustomerCategory(null, "https://www.instagram.com/fixture")).toBe("social_impersonation");
  });
  it("groups sites by domain and marketplace items by seller or listing", () => {
    const site = queueGroupKey({ brand_id: "b", registrable_domain: "fixture-shop.example", url: "https://fixture-shop.example/a" });
    expect(queueGroupKey({ brand_id: "b", registrable_domain: "fixture-shop.example", url: "https://fixture-shop.example/b" })).toBe(site);
    const l1 = queueGroupKey({ brand_id: "b", registrable_domain: "bol.com", url: "https://www.bol.com/p/1" });
    const l2 = queueGroupKey({ brand_id: "b", registrable_domain: "bol.com", url: "https://www.bol.com/p/2" });
    expect(l1).not.toBe(l2); // two unrelated listings on one marketplace never share a group
    const s1 = queueGroupKey({ brand_id: "b", registrable_domain: "bol.com", url: "https://www.bol.com/p/1", facts: { seller: "Fixture Seller" } });
    const s2 = queueGroupKey({ brand_id: "b", registrable_domain: "bol.com", url: "https://www.bol.com/p/2", facts: { seller: "fixture seller" } });
    expect(s1).toBe(s2);
  });
  it("makes a short stable case reference", () => {
    expect(caseRef("0a1b2c3d-0000-0000-0000-000000000000")).toBe("UF-0A1B2C");
  });
});

describe("analyst decisions", () => {
  const d = { score: 45, reviewStatus: "new", category: "suspected_fake_webshop", reason: "" };
  it("requires reasons for overrides", () => {
    expect(applyDecision({ ...d, decision: "confirm", score: 10 })).toHaveProperty("error");
    expect(applyDecision({ ...d, decision: "confirm", score: 10, reason: "checkout copies official site" })).toHaveProperty("update.review_status", "confirmed_threat");
    expect(applyDecision({ ...d, decision: "dismiss", score: 80 })).toHaveProperty("error");
    expect(applyDecision({ ...d, decision: "dismiss" })).toHaveProperty("update.review_status", "dismissed");
    expect(applyDecision({ ...d, decision: "legitimate" })).toHaveProperty("error");
    expect(applyDecision({ ...d, decision: "reclassify", newCategory: "suspected_fake_webshop", reason: "same category" })).toHaveProperty("error");
  });
  it("merges duplicates without deleting them", () => {
    const r = applyDecision({ ...d, decision: "merge", mergeTarget: "fixture-other" });
    expect(r).toHaveProperty("update.merged_into", "fixture-other");
    expect(r).toHaveProperty("update.review_status", "dismissed");
  });
  it("never confirms a whole group at once", () => {
    expect(GROUP_DECISIONS).not.toContain("confirm");
  });
});
