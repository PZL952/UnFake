import { describe, expect, it } from "vitest";
import { costs, findingsPerDay, lastDays, todoItems, usd } from "../src/ops/dashboard";

// 1 Dec 2026, 00:30 Amsterdam (23:30 UTC on 30 Nov): the Amsterdam day decides the bucket.
const now = new Date("2026-11-30T23:30:00Z");

describe("ops dashboard helpers", () => {
  it("builds Amsterdam calendar days, oldest first", () => {
    const d = lastDays(3, now);
    expect(d.map((x) => x.key)).toEqual(["2026-11-29", "2026-11-30", "2026-12-01"]);
    expect(d[2]?.label).toBe("1 dec");
  });

  it("buckets findings by first seen (Amsterdam) and score band", () => {
    const rows = [
      { first_seen: "2026-11-30T23:10:00Z", score: 72 }, // 1 Dec in Amsterdam
      { first_seen: "2026-11-30T12:00:00Z", score: 45 },
      { first_seen: "2026-11-30T13:00:00Z", score: 20 }, // below the queue: left out
      { first_seen: "2026-10-01T10:00:00Z", score: 90 }, // outside the window
    ];
    const out = findingsPerDay(rows, 3, now);
    expect(out.map((c) => c.values)).toEqual([[0, 0], [0, 1], [1, 0]]);
  });

  it("sums estimated spend per day and per provider, ignoring malformed usage", () => {
    const scans = [
      { created_at: "2026-11-30T10:00:00Z", usage: [{ provider: "dataforseo", kind: "serp", requests: 10, errors: 1, estUsd: 0.02 }, { provider: "ai", kind: "chat", requests: 2, errors: 0, estUsd: 0.5 }] },
      { created_at: "2026-11-29T10:00:00Z", usage: [{ provider: "dataforseo", kind: "serp", requests: 5, errors: 0, estUsd: 0.01 }] },
      { created_at: "2026-11-29T11:00:00Z", usage: null },
    ];
    const c = costs(scans, 3, now);
    expect(c.total).toBeCloseTo(0.53);
    expect(c.perDay.map((d) => d.values[0])).toEqual([0.01, 0.52, 0]);
    expect(c.perProvider[0]).toMatchObject({ provider: "ai", requests: 2 });
    expect(c.perProvider[1]).toMatchObject({ provider: "dataforseo", requests: 15, errors: 1 });
  });

  it("lists only to-dos with work, most urgent first", () => {
    const t = todoItems({ scanRequests: 2, toReview: 5, awaitingApproval: 0, looksRemoved: 1, draftComplaints: 0, failedScans: 0, customersWithoutAuthorization: 1 });
    expect(t.map((x) => x.key)).toEqual(["looksRemoved", "toReview", "scanRequests", "customersWithoutAuthorization"]);
    expect(todoItems({ scanRequests: 0, toReview: 0, awaitingApproval: 0, looksRemoved: 0, draftComplaints: 0, failedScans: 0, customersWithoutAuthorization: 0 })).toEqual([]);
  });

  it("formats small dollar amounts", () => {
    expect(usd(0)).toBe("$0");
    expect(usd(0.004)).toBe("$0.0040");
    expect(usd(1.5)).toBe("$1.50");
  });
});
