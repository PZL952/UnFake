import { describe, expect, it } from "vitest";
import { latestScanPerOrg, reportFileName } from "../src/ops/scanReportFile";

describe("latestScanPerOrg", () => {
  it("picks the most recently finished scan per organization", () => {
    const m = latestScanPerOrg([
      { id: "a1", org_id: "fixture-org-a", finished_at: "2026-12-01T10:00:00Z", created_at: "2026-12-01T09:00:00Z" },
      { id: "a2", org_id: "fixture-org-a", finished_at: "2026-12-10T10:00:00Z", created_at: "2026-12-10T09:00:00Z" },
      { id: "b1", org_id: "fixture-org-b", finished_at: null, created_at: "2026-12-05T09:00:00Z" },
    ]);
    expect(m.get("fixture-org-a")?.id).toBe("a2");
    expect(m.get("fixture-org-b")?.id).toBe("b1");
    expect(m.size).toBe(2);
  });
});

describe("reportFileName", () => {
  it("builds a safe file name with the scan date", () => {
    expect(reportFileName("Fixture Hearing Protection", "2026-12-11T11:47:00Z")).toBe("unfake-scan-fixture-hearing-protection-2026-12-11.html");
    expect(reportFileName("Café \"Ünïcode\" & Co", null)).toBe("unfake-scan-cafe-unicode-co.html");
    expect(reportFileName("***", "bad")).toBe("unfake-scan-brand.html");
  });
});
