import { describe, expect, it } from "vitest";
import { removalProposedMail } from "../src/ops/notifications";
import { dueForRecheck, judgeTarget } from "../src/ops/recheck";

describe("automatic re-check judgement (proposal only)", () => {
  it("proposes removed when the domain is gone, the page 404s or shows a suspended page", () => {
    expect(judgeTarget({ error: "host does not resolve" })).toEqual({ outcome: "looks_removed", reasons: ["domain no longer resolves"] });
    expect(judgeTarget({ error: "dns: not found" }).outcome).toBe("looks_removed");
    expect(judgeTarget({ status: 404 }).outcome).toBe("looks_removed");
    expect(judgeTarget({ status: 410 }).outcome).toBe("looks_removed");
    expect(judgeTarget({ status: 200, brandMentions: 3, goneSignals: ["account suspended"] })).toEqual({ outcome: "looks_removed", reasons: ["page shows: account suspended"] });
    expect(judgeTarget({ status: 200, brandMentions: 0, shopSignals: 2 }).reasons).toEqual(["brand no longer mentioned on the page"]);
  });

  it("stays inconclusive on timeouts, refusals and server errors", () => {
    expect(judgeTarget({ error: "timeout" }).outcome).toBe("inconclusive");
    expect(judgeTarget({ error: "connection refused" }).outcome).toBe("inconclusive");
    expect(judgeTarget({ status: 503 }).outcome).toBe("inconclusive");
    expect(judgeTarget({ status: 403 }).outcome).toBe("inconclusive");
  });

  it("reports still online when the brand is on the page", () => {
    expect(judgeTarget({ status: 200, brandMentions: 4, shopSignals: 2 })).toEqual({ outcome: "online", reasons: ["brand mentioned 4 time(s), 2 shop marker(s)"] });
  });
});

describe("re-check schedule", () => {
  it("checks cases without a check or with a check older than 24 hours", () => {
    const now = new Date("2026-12-02T12:00:00Z");
    const last = new Map([
      ["recent", "2026-12-02T00:00:00Z"],
      ["old", "2026-12-01T11:00:00Z"],
    ]);
    expect(dueForRecheck([{ id: "recent" }, { id: "old" }, { id: "never" }], last, now)).toEqual(["old", "never"]);
  });
});

describe("operator mail", () => {
  it("asks the operator to confirm and links to the case", () => {
    const m = removalProposedMail([{ title: "fixture-glunder.example", reasons: ["HTTP 404"], url: "https://unfake.example/ops/cases/c1" }]);
    expect(m.subject).toBe("Lijkt offline: fixture-glunder.example");
    expect(m.text).toContain("nooit automatisch");
    expect(m.text).toContain("https://unfake.example/ops/cases/c1");
    expect(removalProposedMail([{ title: "a", reasons: [], url: "u" }, { title: "b", reasons: [], url: "u" }]).subject).toBe("2 zaken lijken offline");
  });
});

describe("high-score alert after a scan", () => {
  it("mails only new, non-official findings at or above the threshold, highest first", async () => {
    const { newHighScore } = await import("../src/ops/jobs");
    const rows = [
      { candidate_key: "a", score: 75, category: "suspected_fake_webshop", registrable_domain: "fixture-a.example" },
      { candidate_key: "b", score: 90, category: "suspected_fake_webshop", registrable_domain: "fixture-b.example" },
      { candidate_key: "old", score: 95, category: "suspected_fake_webshop", registrable_domain: "fixture-old.example" },
      { candidate_key: "low", score: 40, category: "unknown", registrable_domain: "fixture-low.example" },
      { candidate_key: "off", score: 80, category: "official", registrable_domain: "fixture-brand.example" },
    ];
    expect(newHighScore(rows, new Set(["old"]), 60).map((r) => r.candidate_key)).toEqual(["b", "a"]);
  });

  it("says score is priority, not proof, and links each finding", async () => {
    const { highScoreFindingsMail } = await import("../src/ops/notifications");
    const m = highScoreFindingsMail({ brand: "Fixture Brand", total: 12, minScore: 60, items: [{ domain: "fixture-b.example", score: 90, category: "suspected_fake_webshop", url: "https://unfake.example/ops/findings/f1" }], scanUrl: "https://unfake.example/ops/scans/s1" });
    expect(m.subject).toBe("12 nieuwe bevindingen met hoge score: Fixture Brand");
    expect(m.text).toContain("geen bewijs");
    expect(m.text).toContain("- fixture-b.example · score 90 · suspected fake webshop\n  https://unfake.example/ops/findings/f1");
    expect(m.text).toContain("…en 11 meer.");
  });
});
