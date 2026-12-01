import { describe, expect, it } from "vitest";
import { COMPLAINT_TEMPLATES, defaultTemplate, draftComplaint, isTemplateKey, templateRecipient } from "../src/ops/complaint";

const base = {
  brandName: "Fixture Brand",
  rightsHolder: "Fixture BV",
  ipRights: "EUTM 000000000",
  targetUrl: "https://fixture-fake.example/sale",
  observations: ["The brand name appears 3 times on the page"],
  evidence: [],
  authorization: { signatoryName: "F. Fixture", validFrom: "2026-11-01" },
  senderName: "ops@unfake.example",
};

describe("complaint templates", () => {
  it("picks a template from the target host", () => {
    expect(defaultTemplate("https://www.amazon.nl/dp/B000FIXTURE")).toBe("amazon");
    expect(defaultTemplate("https://www.bol.com/nl/nl/p/fixture/123/")).toBe("bolcom");
    expect(defaultTemplate("https://www.marktplaats.nl/v/fixture")).toBe("marktplaats");
    expect(defaultTemplate("https://nl.aliexpress.com/item/1.html")).toBe("alibaba");
    expect(defaultTemplate("https://www.facebook.com/ads/library/?id=1")).toBe("meta");
    expect(defaultTemplate("https://fixture-fake.example/")).toBe("registrar");
    expect(defaultTemplate("not a url")).toBe("registrar");
    // look-alike hosts are not the platform
    expect(defaultTemplate("https://amazon-fixture.example/")).toBe("registrar");
  });

  it("prefills a fixed form, else the RDAP contact for the template's channel", () => {
    const d = { registrarAbuseEmail: "abuse@registrar.example", hostAbuseEmail: "abuse@host.example" };
    expect(templateRecipient("cloudflare", d)).toBe("https://abuse.cloudflare.com/");
    expect(templateRecipient("registrar", d)).toBe("abuse@registrar.example");
    expect(templateRecipient("host", d)).toBe("abuse@host.example");
    expect(templateRecipient("bolcom", d)).toBeUndefined();
    expect(templateRecipient("payment", undefined)).toBeUndefined();
  });

  it("validates keys, including old channel values", () => {
    for (const k of ["registrar", "host", "other", "amazon"]) expect(isTemplateKey(k)).toBe(true);
    for (const k of ["marketplace", "toString", "__proto__", ""]) expect(isTemplateKey(k)).toBe(false);
  });

  it("every template says where to report; recipients are URLs", () => {
    for (const t of Object.values(COMPLAINT_TEMPLATES)) {
      expect(t.where.length).toBeGreaterThan(5);
      if ("recipient" in t && t.recipient) expect(t.recipient).toMatch(/^https:\/\//);
    }
  });

  it("uses the template's request line, the seller and a fraud subject where it fits", () => {
    const cf = draftComplaint({ ...base, channel: "host", template: "cloudflare" });
    expect(cf.body).toContain("forward this report to the hosting provider");
    const mp = draftComplaint({ ...base, channel: "marketplace", template: "bolcom", seller: "Fixture Seller" });
    expect(mp.body).toContain("Seller / account as shown: Fixture Seller");
    expect(mp.body).toContain("removal of this listing");
    const pay = draftComplaint({ ...base, channel: "payment", template: "payment" });
    expect(pay.subject).toBe("Suspected fraudulent web shop using the Fixture Brand brand: fixture-fake.example");
    expect(pay.body).toContain("merchant account");
    const reg = draftComplaint({ ...base, channel: "registrar" });
    expect(reg.body).not.toContain("Seller / account");
  });
});
