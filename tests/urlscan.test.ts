import { describe, expect, it } from "vitest";
import { Budget } from "../src/discovery/budget";
import { UrlscanError, urlscanCapture } from "../src/discovery/sources/urlscan";

// Fake urlscan.io API; no network. Target domains are fictional.
const PNG = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 1, 2, 3]);
function fakeApi(opts: { refuse?: boolean; pendingPolls?: number; noShot?: boolean } = {}) {
  const calls: { url: string; init?: RequestInit }[] = [];
  let polls = 0;
  const f = (async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, init });
    if (url.endsWith("/api/v1/scan/")) {
      if (opts.refuse) return new Response(JSON.stringify({ message: "DNS Error - Could not resolve domain" }), { status: 400 });
      return Response.json({ uuid: "0f1e2d3c-fixture", result: "https://urlscan.io/result/0f1e2d3c-fixture/" });
    }
    if (url.includes("/api/v1/result/")) {
      if (polls++ < (opts.pendingPolls ?? 1)) return new Response("{}", { status: 404 });
      return Response.json({ page: { url: "https://fixture-glunder.example/sale/", status: "200", ip: "192.0.2.10", country: "NL", title: "Fixture sale" } });
    }
    if (url.includes("/screenshots/")) return opts.noShot ? new Response("", { status: 404 }) : new Response(PNG, { headers: { "content-type": "image/png" } });
    if (url.includes("/dom/")) return new Response("<html><body>rendered</body></html>", { headers: { "content-type": "text/html" } });
    return new Response("", { status: 500 });
  }) as typeof fetch;
  return { f, calls };
}
const sleep = async () => undefined;

describe("urlscan screenshot evidence", () => {
  it("submits an unlisted scan, waits for the result and returns screenshot, DOM and page facts", async () => {
    const { f, calls } = fakeApi({ pendingPolls: 2 });
    const budget = new Budget();
    const cap = await urlscanCapture("https://fixture-glunder.example/sale/", budget, { apiKey: "k", fetchImpl: f, sleep });
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ url: "https://fixture-glunder.example/sale/", visibility: "unlisted", tags: ["unfake"] });
    expect((calls[0]?.init?.headers as Record<string, string> | undefined)?.["API-Key"]).toBe("k");
    expect(cap).toMatchObject({ uuid: "0f1e2d3c-fixture", visibility: "unlisted", status: 200, ip: "192.0.2.10", country: "NL", dom: "<html><body>rendered</body></html>" });
    expect([...cap.screenshot]).toEqual([...PNG]);
    expect(budget.report()).toEqual([{ provider: "urlscan", kind: "free", requests: 6, estUsd: 0, errors: 0 }]);
  });

  it("reports why urlscan refused a scan", async () => {
    const { f } = fakeApi({ refuse: true });
    await expect(urlscanCapture("https://fixture-gone.example/", new Budget(), { apiKey: "k", fetchImpl: f, sleep })).rejects.toThrow(/HTTP 400.*DNS Error/);
  });

  it("fails clearly without a screenshot, and refuses non-http URLs and public visibility", async () => {
    const { f } = fakeApi({ noShot: true });
    await expect(urlscanCapture("https://fixture-glunder.example/", new Budget(), { apiKey: "k", fetchImpl: f, sleep })).rejects.toThrow(UrlscanError);
    await expect(urlscanCapture("file:///etc/passwd", new Budget(), { apiKey: "k", fetchImpl: f, sleep })).rejects.toThrow(/http/);
    await expect(urlscanCapture("https://fixture-glunder.example/", new Budget(), { apiKey: "k", visibility: "public", fetchImpl: f, sleep })).rejects.toThrow(/VISIBILITY/);
  });

  it("gives up after the time limit with a link to the pending result", async () => {
    const { f } = fakeApi({ pendingPolls: 1000 });
    await expect(urlscanCapture("https://fixture-glunder.example/", new Budget(), { apiKey: "k", fetchImpl: f, sleep, timeoutMs: 0 })).rejects.toThrow(/urlscan.io\/result\/0f1e2d3c-fixture/);
  });
});
