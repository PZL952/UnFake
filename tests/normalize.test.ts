import { describe, expect, it } from "vitest";
import { candidateId, isWithinDomains, normalizeUrl, registrableDomain } from "../src/discovery/normalize.js";

describe("normalizeUrl", () => {
  it("canonicalises scheme, www, trailing slash, tracking params and param order", () => {
    expect(normalizeUrl("http://WWW.Example.com/a/?utm_source=x&b=2&a=1#frag")).toBe("https://example.com/a?a=1&b=2");
    expect(normalizeUrl("example.com")).toBe("https://example.com/");
  });
  it("dedupes equivalent URLs to the same id", () => {
    const a = normalizeUrl("https://shop.example.nl/p/1?gclid=abc");
    const b = normalizeUrl("http://shop.example.nl/p/1/");
    expect(a).not.toBeNull();
    expect(candidateId(a as string)).toBe(candidateId(b as string));
  });
  it("rejects non-http schemes", () => {
    expect(normalizeUrl("javascript:alert(1)")).toBeNull();
    expect(normalizeUrl("file:///etc/passwd")).toBeNull();
  });
});

describe("domains", () => {
  it("extracts registrable domain with multi-part suffixes", () => {
    expect(registrableDomain("a.b.little-dutch.co.uk")).toBe("little-dutch.co.uk");
  });
  it("matches subdomains but not lookalikes", () => {
    expect(isWithinDomains("dealers.little-dutch.com", ["little-dutch.com"])).toBe(true);
    expect(isWithinDomains("little-dutch.com.evil.shop", ["little-dutch.com"])).toBe(false);
    expect(isWithinDomains("notlittle-dutch.com", ["little-dutch.com"])).toBe(false);
  });
});
