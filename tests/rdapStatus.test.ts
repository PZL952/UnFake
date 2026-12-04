import { describe, expect, it, vi } from "vitest";

// Fake RDAP: IANA bootstrap, then a registry that answers 429 once, then a held domain (fictional).
let calls = 0;
vi.mock("../src/discovery/net", () => ({
  sleep: async () => {},
  getJson: async (url: string) => {
    if (url.includes("iana.org")) return { status: 200, json: { services: [[["example"], ["https://rdap.fixture.example/"]]] } };
    calls++;
    if (calls === 1) return { status: 429, json: null };
    return {
      status: 200,
      json: { status: ["client hold", "client transfer prohibited"], events: [{ eventAction: "registration", eventDate: "2026-07-30T00:00:00Z" }] },
    };
  },
}));

const { rdapDomain } = await import("../src/discovery/sources/rdap");
const { Budget } = await import("../src/discovery/budget");

describe("RDAP", () => {
  it("retries once after a 429 and keeps the registry status codes (holds stay visible)", async () => {
    const r = await rdapDomain("fixture-held.example", new Budget());
    expect(calls).toBe(2);
    expect(r.status).toBe("ok");
    expect(r.registeredAt).toBe("2026-07-30T00:00:00Z");
    expect(r.eppStatus).toEqual(["client hold", "client transfer prohibited"]);
  });
});
