import { describe, expect, it } from "vitest";
import { ENTERPRISE, PLANS } from "../src/lib/site";
import { parseScanRequest } from "../src/ops/scanRequest";
import { COMMON } from "../src/site/content/common";
import { FAQ } from "../src/site/content/faq";
import { HOME } from "../src/site/content/home";
import { SOLUTIONS } from "../src/site/content/solutions";
import { alternatesFor, LOCALES, PAGE_KEYS, pageForPath, pathFor, requestTags, SOLUTION_KEYS } from "../src/site/i18n";

describe("public-site routes", () => {
  it("keeps the existing Dutch URLs and puts English under /en", () => {
    expect(pathFor("home", "nl")).toBe("/");
    expect(pathFor("scan", "nl")).toBe("/gratis-scan");
    expect(pathFor("privacy", "nl")).toBe("/privacy");
    for (const key of PAGE_KEYS) expect(pathFor(key, "en") === "/en" || pathFor(key, "en").startsWith("/en/")).toBe(true);
  });

  it("gives every page a unique path per language that maps back to the same page", () => {
    const all = PAGE_KEYS.flatMap((k) => LOCALES.map((l) => pathFor(k, l)));
    expect(new Set(all).size).toBe(all.length);
    for (const key of PAGE_KEYS) for (const locale of LOCALES) expect(pageForPath(pathFor(key, locale))).toEqual({ key, locale });
    expect(pageForPath("/en/free-scan?ok=1")).toEqual({ key: "scan", locale: "en" });
    expect(pageForPath("/ops")).toBeUndefined();
  });

  it("annotates hreflang for both languages with Dutch as x-default", () => {
    const a = alternatesFor("solution:counterfeits", "en");
    expect(a.canonical).toBe("/en/solutions/counterfeit-protection");
    expect(a.languages).toEqual({ "nl-NL": "/oplossingen/namaakproducten", en: "/en/solutions/counterfeit-protection", "x-default": "/oplossingen/namaakproducten" });
  });
});

describe("public-site content", () => {
  it("has the same structure in Dutch and English", () => {
    for (const k of SOLUTION_KEYS) {
      const [nl, en] = [SOLUTIONS.nl[k], SOLUTIONS.en[k]];
      expect(en.faqs.length).toBe(nl.faqs.length);
      expect(en.discover.length).toBe(nl.discover.length);
      expect(en.related).toEqual(nl.related);
      expect(nl.metaDescription.length).toBeLessThanOrEqual(200);
      expect(en.metaDescription.length).toBeLessThanOrEqual(220);
    }
    expect(FAQ.en.length).toBe(FAQ.nl.length);
    expect(HOME.en.flow.steps.map((s) => s.key)).toEqual(HOME.nl.flow.steps.map((s) => s.key));
    expect(HOME.en.stories.network.nodes.length).toBe(HOME.nl.stories.network.nodes.length);
    expect(HOME.en.stories.counterfeit.listings.map((l) => l[2])).toEqual(HOME.nl.stories.counterfeit.listings.map((l) => l[2]));
  });

  it("uses unique page titles", () => {
    const titles = LOCALES.flatMap((l) => SOLUTION_KEYS.map((k) => SOLUTIONS[l][k].metaTitle));
    expect(new Set(titles).size).toBe(titles.length);
  });

  it("keeps prices and limits identical in both languages", () => {
    expect(PLANS.map((p) => p.priceEur)).toEqual([399, 799]);
    for (const p of PLANS) expect(p.en.features.length).toBe(p.nl.features.length);
    expect(ENTERPRISE.en.features.length).toBe(ENTERPRISE.nl.features.length);
  });

  it("never claims guaranteed removal or invented figures", () => {
    const text = JSON.stringify([HOME, FAQ, SOLUTIONS]).toLowerCase();
    for (const banned of ["garanderen", "gegarandeerd", "guaranteed", "unlimited", "onbeperkt", "24/7", "tot 15%", "up to 15%"]) expect(text).not.toContain(banned);
  });
});

describe("lead forms", () => {
  it("validates in the visitor's language", () => {
    const get = (v: Record<string, string>) => (k: string) => v[k] ?? "";
    const r = parseScanRequest(get({ company: "Fixture", website: "nope", email: "a@b.example", consent: "on" }), COMMON.en.errors);
    expect(r).toEqual({ ok: false, error: COMMON.en.errors.website });
    const nl = parseScanRequest(get({ company: "", website: "fixture.example" }));
    expect(nl).toEqual({ ok: false, error: COMMON.nl.errors.company });
  });

  it("tags the request type and language for the team", () => {
    expect(requestTags("scan", "nl")).toBe("");
    expect(requestTags("scan", "en")).toBe("[EN]");
    expect(requestTags("demo", "en")).toBe("[EN] [Demo]");
    expect(requestTags("contact", "nl")).toBe("[Contact]");
  });
});
