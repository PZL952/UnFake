import { describe, expect, it } from "vitest";
import { abuseEmail, abuseFormFor } from "../src/discovery/sources/rdap";
import { abuseContactOptions, suggestedRecipient } from "../src/ops/complaint";

// Fictional registrar, network and people. Shapes follow real RDAP responses (registry and RIR).
const vcard = (fields: [string, string][]) => ["vcard", [["version", {}, "text", "4.0"], ...fields.map(([k, v]) => [k, {}, "text", v])]] as never;

describe("abuse contacts from RDAP", () => {
  it("takes the registrar's nested abuse mailbox", () => {
    const registrar = { roles: ["registrar"], vcardArray: vcard([["fn", "Fixture Registrar BV"]]), entities: [{ roles: ["abuse"], vcardArray: vcard([["fn", ""], ["email", "Abuse-Contact@fixture-registrar.example"]]) }] };
    expect(abuseEmail(registrar.entities)).toBe("abuse-contact@fixture-registrar.example");
  });

  it("finds a network's abuse role and never stores a person", () => {
    const ents = [
      { roles: ["administrative"], vcardArray: vcard([["fn", "Fixture Person"], ["kind", "individual"], ["email", "fixture.person@fixture-host.example"]]) },
      { roles: ["abuse"], vcardArray: vcard([["fn", "Fixture Person"], ["kind", "individual"], ["email", "abuse@fixture-host.example"]]) },
      { roles: ["registrant"], vcardArray: vcard([["fn", "Fixture Host GmbH"], ["kind", "org"]]), entities: [{ roles: ["abuse"], vcardArray: vcard([["kind", "group"], ["email", "abuse@fixture-host.example"]]) }] },
    ];
    expect(abuseEmail(ents)).toBe("abuse@fixture-host.example");
    // An abuse entry with a personal mailbox is skipped.
    expect(abuseEmail([{ roles: ["abuse"], vcardArray: vcard([["kind", "group"], ["email", "jan.jansen@fixture-host.example"]]) }])).toBeUndefined();
    expect(abuseEmail(undefined)).toBeUndefined();
  });

  it("knows the abuse forms of large networks", () => {
    expect(abuseFormFor("CLOUDFLARENET")).toBe("https://abuse.cloudflare.com/");
    expect(abuseFormFor("FIXTURE-NET")).toBeUndefined();
  });

  it("suggests the recipient per channel and lists all contacts", () => {
    const d = { registrar: "Fixture Registrar BV", registrarAbuseEmail: "abuse@fixture-registrar.example", ipNetwork: "CLOUDFLARENET", hostAbuseEmail: "abuse@fixture-cdn.example", hostAbuseForm: "https://abuse.cloudflare.com/" };
    expect(suggestedRecipient("registrar", d)).toBe("abuse@fixture-registrar.example");
    expect(suggestedRecipient("host", d)).toBe("https://abuse.cloudflare.com/");
    expect(suggestedRecipient("marketplace", d)).toBeUndefined();
    expect(abuseContactOptions(d).map((o) => o.label)).toEqual(["registrar (Fixture Registrar BV)", "host form (CLOUDFLARENET)", "host (CLOUDFLARENET)"]);
    expect(abuseContactOptions(undefined)).toEqual([]);
  });
});
