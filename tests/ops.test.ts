import { describe, expect, it } from "vitest";
import { authorizationValid, transitionBlocker } from "../src/ops/caseFlow";
import { draftComplaint, observationsFromFacts } from "../src/ops/complaint";
import { normalizeWebsite, parseCsv, prospectsFromCsv } from "../src/ops/csv";
import { candidateFromFinding, findingFromCandidate } from "../src/ops/mapping";

describe("CSV prospect import", () => {
  it("parses quotes, escaped quotes, semicolons and CRLF", () => {
    expect(parseCsv('a;b\r\n"x;1";"say ""hi"""\r\n')).toEqual([
      ["a", "b"],
      ["x;1", 'say "hi"'],
    ]);
  });

  it("maps header aliases, normalizes websites and reports problems", () => {
    const csv = [
      "Bedrijf,Website,E-mail,Land",
      "Fixture Toys,https://www.Fixture-Toys.example/shop,INFO@fixture-toys.example,nl",
      "Fixture Toys dup,fixture-toys.example,,NL",
      ",nameless.example,,",
      "Fixture Bags,not a url,bad-email,BE",
    ].join("\n");
    const { rows, errors } = prospectsFromCsv(csv);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ name: "Fixture Toys", website: "https://fixture-toys.example", contact_email: "info@fixture-toys.example", country: "NL" });
    expect(rows[1]).toMatchObject({ name: "Fixture Bags", website: null, contact_email: null });
    expect(errors.map((e) => e.line)).toEqual([3, 4, 5, 5]);
  });

  it("requires a name column", () => {
    expect(prospectsFromCsv("website\nx.example").errors[0]?.reason).toMatch(/name/);
  });

  it("normalizes websites", () => {
    expect(normalizeWebsite("WWW.Example.NL/path?x=1")).toBe("https://example.nl");
    expect(normalizeWebsite("localhost")).toBeNull();
  });
});

describe("case flow", () => {
  const ok = { hasValidAuthorization: true, hasEvidence: true, hasSubmittedComplaint: true };
  it("needs authorization and evidence before asking the customer", () => {
    expect(transitionBlocker("investigating", "awaiting_approval", { ...ok, hasValidAuthorization: false })).toMatch(/authorization/);
    expect(transitionBlocker("investigating", "awaiting_approval", { ...ok, hasEvidence: false })).toMatch(/evidence/);
    expect(transitionBlocker("investigating", "awaiting_approval", ok)).toBeNull();
    expect(transitionBlocker("investigating", "awaiting_approval", { ...ok, published: false })).toMatch(/publish/);
  });
  it("never jumps to approved or submitted without the required steps", () => {
    expect(transitionBlocker("investigating", "approved", ok)).toMatch(/cannot/);
    expect(transitionBlocker("awaiting_approval", "approved", ok)).toMatch(/cannot/); // only via approve_case()
    expect(transitionBlocker("investigating", "submitted", ok)).toMatch(/cannot/);
    expect(transitionBlocker("approved", "submitted", { ...ok, hasSubmittedComplaint: false })).toMatch(/submission/);
  });
  it("does not treat submitted as removed without verification", () => {
    expect(transitionBlocker("submitted", "removed", ok)).toMatch(/how the removal is known/);
    expect(transitionBlocker("submitted", "removed", { ...ok, removalBasis: "independently_verified" })).toMatch(/verification/);
    expect(transitionBlocker("submitted", "removed", { ...ok, removalBasis: "independently_verified", verification: { checkedAt: "2026-12-01", observation: "HTTP 404" } })).toBeNull();
    expect(transitionBlocker("submitted", "removed", { ...ok, removalBasis: "recipient_confirmed" })).toMatch(/response/);
    expect(transitionBlocker("acknowledged", "removed", { ...ok, removalBasis: "recipient_confirmed", hasRecipientResponse: true })).toBeNull();
    // A site going offline by itself is never a removal.
    expect(transitionBlocker("submitted", "removed", { ...ok, removalBasis: "inaccessible", verification: { checkedAt: "2026-12-01", observation: "DNS gone" } })).toMatch(/how the removal is known/);
  });
  it("checks authorization validity windows", () => {
    const on = new Date("2026-12-01T12:00:00Z");
    expect(authorizationValid({ valid_from: "2026-11-01", valid_until: null, revoked_at: null }, on)).toBe(true);
    expect(authorizationValid({ valid_from: "2026-11-01", valid_until: "2026-11-30", revoked_at: null }, on)).toBe(false);
    expect(authorizationValid({ valid_from: "2026-12-02", valid_until: null, revoked_at: null }, on)).toBe(false);
    expect(authorizationValid({ valid_from: "2026-11-01", valid_until: null, revoked_at: "2026-11-15" }, on)).toBe(false);
  });
});

describe("complaint drafts", () => {
  it("states observed facts and evidence hashes, not conclusions", () => {
    const obs = observationsFromFacts({ page: { title: "Sale Fixture Brand", brandMentions: 7, shopSignals: ["cart"], discountSignals: ["sale"] }, inspectedAt: "2026-12-01T10:00:00Z" });
    const { subject, body } = draftComplaint({
      channel: "registrar",
      brandName: "Fixture Brand",
      rightsHolder: "Fixture BV",
      ipRights: "EUTM 000000000",
      targetUrl: "https://fixture-fake.example/sale",
      domain: { registeredAt: "2026-07-05T12:00:00Z", registrar: "Fixture Registrar" },
      observations: obs,
      evidence: [{ fileName: "capture.html", sha256: "a".repeat(64), capturedAt: "2026-12-01T10:05:00Z" }],
      authorization: { signatoryName: "F. Fixture", validFrom: "2026-11-01" },
      senderName: "ops@unfake.example",
    });
    expect(subject).toContain("fixture-fake.example");
    expect(body).toContain("brand name appears 7 times");
    expect(body).toContain("registered on 2026-07-05 via Fixture Registrar");
    expect(body).toContain("sha256 aaaaaaaaaaaaaaaa");
    expect(body).not.toMatch(/counterfeit|fraud|scam/i);
  });
});

describe("finding <-> candidate mapping", () => {
  it("keeps facts, deterministic assessment and AI output in separate columns and round-trips", () => {
    const cand = {
      id: "k1", brandId: "b", url: "https://fixture.example/", normalizedUrl: "https://fixture.example", host: "fixture.example", registrableDomain: "fixture.example",
      firstSeen: "2026-12-01T00:00:00Z", lastSeen: "2026-12-01T00:00:00Z", provenance: [{ source: "permutation_dns" as const, query: "fixture.example", at: "2026-12-01T00:00:00Z" }],
      retrieval: "retrieved" as const, title: "Fixture",
      assessment: { category: "insufficient_evidence" as const, score: 20, signals: [], missingEvidence: [], nextStep: "x" },
      ai: { verdict: "advisory" },
    };
    const row = findingFromCandidate(cand, { orgId: "o", brandId: "b", scanId: "s" });
    expect(row.facts).not.toHaveProperty("assessment");
    expect(row.facts).not.toHaveProperty("ai");
    expect(row).toMatchObject({ score: 20, category: "insufficient_evidence", sources: ["permutation_dns"] });
    const back = candidateFromFinding({ ...row, inspected_at: null }, "b");
    expect(back).toMatchObject({ id: "k1", title: "Fixture", assessment: cand.assessment, ai: cand.ai });
  });
});
