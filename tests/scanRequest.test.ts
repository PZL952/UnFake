import { describe, expect, it } from "vitest";
import { clientIp, ipHash, parseScanRequest, RATE_LIMITS, rateLimited } from "../src/ops/scanRequest";

const form = (over: Record<string, string> = {}) => {
  const f: Record<string, string> = { company: "Fixture Toys", website: "https://www.Fixture-Toys.example/shop", email: "Info@Fixture-Toys.example", consent: "on", ...over };
  return (k: string) => f[k] ?? "";
};

describe("free scan request form", () => {
  it("normalizes a valid request", () => {
    const r = parseScanRequest(form({ contact_name: "F. Fixture", message: "Nep-shops" }));
    expect(r).toEqual({
      ok: true,
      value: { company: "Fixture Toys", website: "https://fixture-toys.example", email: "info@fixture-toys.example", contact_name: "F. Fixture", message: "Nep-shops" },
    });
  });

  it("rejects missing or invalid fields with a Dutch message", () => {
    const cases: Record<string, string>[] = [{ company: "" }, { website: "not a site" }, { email: "nope" }, { consent: "" }];
    for (const over of cases) {
      const r = parseScanRequest(form(over));
      expect(r.ok).toBe(false);
      if (!r.ok) expect(r.error).toMatch(/Vul|Geef/);
    }
  });

  it("flags the honeypot as spam", () => {
    expect(parseScanRequest(form({ hp: "http://spam.example" }))).toMatchObject({ ok: false, spam: true });
  });

  it("caps field lengths", () => {
    const r = parseScanRequest(form({ company: "x".repeat(500), message: "y".repeat(5000) }));
    expect(r.ok && r.value.company.length).toBe(200);
    expect(r.ok && r.value.message?.length).toBe(2000);
  });
});

describe("rate limiting", () => {
  it("allows up to the per-IP and global limits", () => {
    expect(rateLimited({ sameIpLastDay: RATE_LIMITS.perIpPerDay - 1, allLastHour: 0 })).toBe(false);
    expect(rateLimited({ sameIpLastDay: RATE_LIMITS.perIpPerDay, allLastHour: 0 })).toBe(true);
    expect(rateLimited({ sameIpLastDay: 0, allLastHour: RATE_LIMITS.allPerHour })).toBe(true);
  });

  it("hashes IPs with a key and never returns the IP", () => {
    const h = ipHash("192.0.2.1", "fixture-secret");
    expect(h).toMatch(/^[0-9a-f]{64}$/);
    expect(h).not.toContain("192");
    expect(ipHash("192.0.2.1", "other-secret")).not.toBe(h);
  });

  it("reads the client IP from proxy headers", () => {
    const h = (m: Record<string, string>) => ({ get: (k: string) => m[k] ?? null });
    expect(clientIp(h({ "x-real-ip": "192.0.2.5" }))).toBe("192.0.2.5");
    expect(clientIp(h({ "x-forwarded-for": "192.0.2.6, 10.0.0.1" }))).toBe("192.0.2.6");
    expect(clientIp(h({}))).toBe("unknown");
  });
});
