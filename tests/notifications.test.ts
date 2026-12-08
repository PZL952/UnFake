import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("../src/lib/supabase", () => ({ serviceDb: () => ({}) }));
const { describeSend, sendMail } = await import("../src/lib/mail");
const { approvalNeededMail, removedMail, scanRequestMail } = await import("../src/ops/notifications");

// Fictional brand, people and addresses.
const p = { brand: "Fixture Brand", title: "fixture-glunder.example", url: "https://unfake.example/portal/cases/c1" };

describe("notification texts", () => {
  it("asks approvers for their go-ahead with a portal link only", () => {
    const m = approvalNeededMail(p);
    expect(m.subject).toBe("Akkoord nodig: fixture-glunder.example (Fixture Brand)");
    expect(m.text).toContain("We dienen niets in zonder jouw akkoord.");
    expect(m.text).toContain("https://unfake.example/portal/cases/c1");
  });
  it("announces a verified removal", () => {
    expect(removedMail(p).subject).toBe("Offline: fixture-glunder.example (Fixture Brand)");
  });
  it("summarises a scan request for the operator", () => {
    const m = scanRequestMail({ company: "Fixture BV", website: "https://fixture.example", email: "jan@fixture.example", contactName: "Jan", message: null, url: "https://unfake.example/ops/requests" });
    expect(m.subject).toBe("Nieuwe scanaanvraag: Fixture BV");
    expect(m.text).toContain("Contact: Jan <jan@fixture.example>");
    expect(m.text).not.toContain("Bericht:");
  });
  it("names the request type and language of an English demo request", () => {
    const m = scanRequestMail({ company: "Fixture Ltd", website: "https://fixture.example", email: "a@fixture.example", url: "https://unfake.example/ops/requests", kind: "demo", locale: "en" });
    expect(m.subject).toBe("Nieuwe demo-aanvraag (Engels): Fixture Ltd");
    expect(m.text).toContain("Taal: Engels, antwoord in het Engels");
  });
});

describe("sendMail", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("skips without configuration and never throws", async () => {
    vi.stubEnv("RESEND_API_KEY", "");
    const r = await sendMail(["a@fixture.example"], approvalNeededMail(p));
    expect(r).toEqual({ skipped: "RESEND_API_KEY or MAIL_FROM not set" });
    expect(describeSend("Approval request", r)).toBe("Approval request: no e-mail sent (RESEND_API_KEY or MAIL_FROM not set)");
  });

  it("sends one message per recipient (no shared To line), deduplicated", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_fixture");
    vi.stubEnv("MAIL_FROM", "Unfake <meldingen@unfake.example>");
    const bodies: { to: string[]; from: string }[] = [];
    const f = (async (_u: string | URL | Request, init?: RequestInit) => {
      bodies.push(JSON.parse(String(init?.body)));
      return Response.json({ id: "x" });
    }) as typeof fetch;
    const r = await sendMail(["a@fixture.example", "b@fixture.example", "a@fixture.example"], approvalNeededMail(p), f);
    expect(r).toEqual({ sent: 2 });
    expect(bodies.map((b) => b.to)).toEqual([["a@fixture.example"], ["b@fixture.example"]]);
    expect(bodies[0]?.from).toBe("Unfake <meldingen@unfake.example>");
  });

  it("reports a Resend error instead of throwing", async () => {
    vi.stubEnv("RESEND_API_KEY", "re_fixture");
    vi.stubEnv("MAIL_FROM", "Unfake <meldingen@unfake.example>");
    const f = (async () => Response.json({ message: "domain not verified" }, { status: 403 })) as unknown as typeof fetch;
    const r = await sendMail(["a@fixture.example"], approvalNeededMail(p), f);
    expect(describeSend("Approval request", r)).toBe("Approval request: e-mail failed (Resend HTTP 403: domain not verified)");
  });
});
