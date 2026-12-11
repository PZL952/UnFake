/**
 * Website availability recheck against a real local Supabase stack (`pnpm db:start`): which findings are due, and
 * that a check writes only the site_* columns. Skipped when the stack is not running. All data is fictional.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { SafeFetchResult } from "../../src/discovery/safeFetch";
import { checkFindings, type ObserveDeps, recheckDueFindings } from "../../src/ops/siteAvailability";
import { admin, supabaseUp } from "./helpers";

const up = await supabaseUp();
const run = Date.now().toString(36);
const filler = "Welkom bij onze winkel met mooie spullen. ".repeat(10);
const html = `<html><body>${filler} Fixture Avail € 12,95 <button>In winkelwagen</button> afrekenen</body></html>`;
const deps: ObserveDeps = {
  wait: async () => {},
  resolveHost: async () => ({ addresses: ["93.184.216.34"] }),
  fetchPage: async (u): Promise<SafeFetchResult> => ({ ok: true, status: 200, finalUrl: u, chain: [u], contentType: "text/html", body: html, bytes: html.length, truncated: false }),
};

describe.skipIf(!up)("website availability recheck", () => {
  const db = admin();
  let orgId = "";
  const ids: Record<string, string> = {};
  beforeAll(async () => {
    orgId = (await db.from("organizations").insert({ name: `fixture-org-avail-${run}` }).select().single().throwOnError()).data.id;
    const brandId = (await db.from("brands").insert({ org_id: orgId, name: "Fixture Avail", domain_tokens: ["fixtureavail"], official_domains: ["fixtureavail.invalid"] }).select().single().throwOnError()).data.id;
    const old = new Date(Date.now() - 30 * 3_600_000).toISOString();
    const fresh = new Date(Date.now() - 2 * 3_600_000).toISOString();
    const mk = (key: string, url: string, review_status: string, score: number, site_checked_at: string | null) => ({
      org_id: orgId, brand_id: brandId, candidate_key: `fixture-${run}-${key}`, url, normalized_url: url, registrable_domain: new URL(url).hostname.replace(/^www\./, ""),
      first_seen: old, last_seen: old, review_status, score, site_checked_at, facts: { fixture: key },
    });
    const rows = [
      mk("due_new", `https://fixture-${run}-a.example/`, "new", 60, null),
      mk("due_confirmed", `https://fixture-${run}-b.example/`, "confirmed_threat", 10, old),
      mk("fresh", `https://fixture-${run}-c.example/`, "watch", 60, fresh),
      mk("low", `https://fixture-${run}-d.example/`, "new", 5, null),
      mk("dismissed", `https://fixture-${run}-e.example/`, "dismissed", 90, null),
      mk("listing", `https://www.amazon.nl/dp/FIXTURE${run}`, "confirmed_threat", 80, null),
    ];
    const { data } = await db.from("findings").insert(rows).select("id, candidate_key").throwOnError();
    for (const r of data ?? []) ids[r.candidate_key.replace(`fixture-${run}-`, "")] = r.id;
  });
  afterAll(async () => {
    await db.from("organizations").delete().eq("id", orgId);
  });

  it("rechecks open website findings that are due, and nothing else", async () => {
    await recheckDueFindings(db, { limit: 500, deps, deadlineMs: 60_000 });
    const { data } = await db.from("findings").select("id, candidate_key, site_status, site_check, review_status, facts").eq("org_id", orgId);
    const by = Object.fromEntries((data ?? []).map((r) => [r.candidate_key.replace(`fixture-${run}-`, ""), r]));
    expect(by.due_new?.site_status).toBe("live_webshop");
    expect(by.due_confirmed?.site_status).toBe("live_webshop");
    expect(by.fresh?.site_status).toBeNull();
    expect(by.low?.site_status).toBeNull();
    expect(by.dismissed?.site_status).toBeNull();
    expect(by.listing?.site_status).toBeNull();
    // Availability is stored apart: review status and observed facts are untouched.
    expect(by.due_confirmed?.review_status).toBe("confirmed_threat");
    expect(by.due_new?.facts).toEqual({ fixture: "due_new" });
    expect((by.due_new?.site_check as { automatic?: boolean } | undefined)?.automatic).toBe(true);
  });

  it("manual recheck skips marketplace listings", async () => {
    const r = await checkFindings(db, [ids.fresh as string, ids.listing as string], { deps });
    expect(r.checked).toBe(1);
    expect(r.skipped).toBe(1);
  });
});
