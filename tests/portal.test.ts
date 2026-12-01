import { describe, expect, it } from "vitest";
import { safeNext } from "../src/lib/safeNext";
import { buildMonthlyReport, monthRange } from "../src/ops/monthlyReport";

describe("monthly report", () => {
  it("uses Amsterdam month boundaries (CET and CEST)", () => {
    expect(monthRange("2026-12")).toEqual({ from: "2026-11-30T23:00:00.000Z", to: "2026-12-31T23:00:00.000Z" });
    expect(monthRange("2026-07").from).toBe("2026-06-30T22:00:00.000Z");
    expect(() => monthRange("2026-13")).toThrow();
  });

  it("counts only what happened in the month, and only verified removals", () => {
    const r = buildMonthlyReport({
      month: "2026-12",
      cases: [
        { id: "a", title: "fixture-fake-a.example", status: "removed", created_at: "2026-11-20T10:00:00Z" },
        { id: "b", title: "fixture-fake-b.example", status: "submitted", created_at: "2026-12-02T10:00:00Z" },
        { id: "c", title: "fixture-fake-c.example", status: "closed", created_at: "2026-12-03T10:00:00Z" },
      ],
      events: [
        { case_id: "a", kind: "status_change", to_status: "removed", created_at: "2026-12-05T10:00:00Z" },
        { case_id: "b", kind: "status_change", to_status: "approved", created_at: "2026-12-03T10:00:00Z" },
        { case_id: "b", kind: "submission_recorded", to_status: null, created_at: "2026-12-04T10:00:00Z" },
        { case_id: "b", kind: "status_change", to_status: "submitted", created_at: "2026-12-04T10:00:01Z" },
        { case_id: "a", kind: "status_change", to_status: "approved", created_at: "2026-11-25T10:00:00Z" },
      ],
      findings: [
        { first_seen: "2026-11-30T23:00:00+00:00", category: "suspected_fake_webshop" }, // 00:00 on 1 Dec in Amsterdam
        { first_seen: "2026-11-30T22:59:59+00:00", category: "suspected_fake_webshop" }, // still November
        { first_seen: "2026-12-10T00:00:00Z", category: null },
      ],
      scans: [
        { finished_at: "2026-12-01T03:00:00Z", status: "done" },
        { finished_at: "2026-12-02T03:00:00Z", status: "failed" },
        { finished_at: null, status: "queued" },
      ],
    });
    expect(r).toMatchObject({ scansCompleted: 1, casesOpened: 2, approvals: 1, submissions: 1, notRemoved: 0, openNow: 1 });
    expect(r.removedVerified).toEqual([{ caseId: "a", title: "fixture-fake-a.example", at: "2026-12-05T10:00:00Z" }]);
    expect(r.findingsShared).toBe(2);
    expect(r.findingsByCategory.suspected_fake_webshop).toBe(1);
    expect(r.findingsByCategory.unassessed).toBe(1);
  });
});

describe("post-login redirect", () => {
  it("allows same-site paths only", () => {
    expect(safeNext("/account/password")).toBe("/account/password");
    expect(safeNext("/portal/cases?status=removed")).toBe("/portal/cases?status=removed");
    for (const bad of ["//evil.example", "https://evil.example", "/\\evil.example", "javascript:alert(1)", "", null])
      expect(safeNext(bad as string | null)).toBe("/portal");
  });
});
