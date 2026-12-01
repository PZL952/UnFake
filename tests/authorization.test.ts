import { describe, expect, it } from "vitest";
import { authorizationScope, authorizationText, signingError } from "../src/ops/authorizationText";

// Fictional organization, brand and signatory.
const input = {
  orgName: "Fixture Speelgoed BV",
  brandName: "Fixture Speelgoed",
  signatoryName: "Fixture Tekenaar",
  signatoryRole: "directeur",
  ipRights: "Benelux-merk 0000000 (fixture)",
  agentName: "Unfake",
  signerEmail: "fixture-approver@example.test",
  signedAt: "2026-12-01T17:42:02.123Z",
};

describe("authorization signed in the portal", () => {
  it("states who authorizes whom, for what, and that nothing is submitted without approval per case", () => {
    const t = authorizationText(input);
    expect(t).toContain("Fixture Speelgoed BV machtigt Unfake");
    expect(t).toContain("Rechten: Benelux-merk 0000000 (fixture)");
    expect(t).toContain("geen melding in zonder voorafgaand akkoord");
    expect(t).toContain("start geen rechtszaken");
    expect(t).toContain("Datum en tijd (UTC): 2026-12-01 17:42:02");
    expect(t).toContain("Account: fixture-approver@example.test");
    expect(authorizationScope("Fixture Speelgoed")).toContain("Per zaak alleen na akkoord");
  });

  it("is the same text for the same input (the stored hash identifies the wording)", () => {
    expect(authorizationText(input)).toBe(authorizationText({ ...input }));
  });

  it("requires name, role, rights and both confirmations", () => {
    const ok = { signatoryName: "Fixture Tekenaar", signatoryRole: "directeur", ipRights: "Benelux-merk 0000000", authorized: true, agree: true };
    expect(signingError(ok)).toBeNull();
    expect(signingError({ ...ok, signatoryName: "F" })).toMatch(/naam/);
    expect(signingError({ ...ok, ipRights: "" })).toMatch(/merk/);
    expect(signingError({ ...ok, authorized: false })).toMatch(/bevoegd/);
    expect(signingError({ ...ok, agree: false })).toMatch(/akkoord/);
  });
});
