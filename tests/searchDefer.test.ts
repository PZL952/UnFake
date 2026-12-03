import { beforeEach, describe, expect, it, vi } from "vitest";

// Fake DataForSEO: task_post returns a task id; task_get answers with whatever `ready` says.
const calls: string[] = [];
let ready = false;
// Task ids whose task_get answers with a DataForSEO-side error.
const broken = new Set<string>();
let posts = 0;
// Answer task_get with 40102 "No Search Results".
let noResults = false;
// How many task_get answers are "Task Not Found" before the task shows up.
let notFound = 0;
// How many task_get answers are 40101 "Internal SE Server Error".
let se40101 = 0;
// sleep() advances a fake clock instead of waiting.
let clock = 0;
vi.spyOn(Date, "now").mockImplementation(() => clock);
vi.mock("../src/discovery/net", () => ({
  sleep: async (ms: number) => {
    clock += ms;
  },
  getJson: async (url: string) => {
    calls.push(url);
    if (url.endsWith("/task_post")) {
      posts++;
      return { json: { status_code: 20000, tasks: [{ id: `fixture-task-${posts}`, status_code: 20100, status_message: "Task Created." }] } };
    }
    const id = url.split("/").pop() as string;
    if (noResults) return { json: { status_code: 20000, tasks: [{ id, status_code: 40102, status_message: "No Search Results." }] } };
    if (notFound > 0) {
      notFound--;
      return { json: { status_code: 20000, tasks: [{ id, status_code: 40400, status_message: "Task Not Found." }] } };
    }
    if (se40101 > 0) {
      se40101--;
      return { json: { status_code: 20000, tasks: [{ id, status_code: 40101, status_message: "Internal SE Server Error." }] } };
    }
    if (broken.has(id)) return { json: { status_code: 20000, tasks: [{ id, status_code: 50000, status_message: "Internal SE Server Error." }] } };
    return {
      json: ready
        ? { status_code: 20000, tasks: [{ id: "fixture-task-1", status_code: 20000, status_message: "Ok.", result: [{ items: [{ type: "organic", url: "https://fixture-shop.example/", title: "Fixture" }] }] }] }
        : { status_code: 20000, tasks: [{ id: "fixture-task-1", status_code: 40602, status_message: "Task In Queue." }] },
    };
  },
}));

const { organicPrice, runSearch, SearchDeferred } = await import("../src/discovery/sources/search");
const { Budget } = await import("../src/discovery/budget");

const q = { source: "dataforseo_google_organic" as const, q: '"Fixture Brand" outlet', country: "NL", language: "nl" };

describe("deferred DataForSEO tasks", () => {
  beforeEach(() => {
    calls.length = 0;
    ready = false;
    posts = 0;
    broken.clear();
    notFound = 0;
    se40101 = 0;
    noResults = false;
    vi.stubEnv("DATAFORSEO_LOGIN", "fixture-login");
    vi.stubEnv("DATAFORSEO_PASSWORD", "fixture-password");
  });

  it("with no time left (shared search deadline passed) posts the task and defers it without polling", async () => {
    const err = await runSearch(q, new Budget(), { maxWaitMs: 0 }).catch((e) => e);
    expect(err).toBeInstanceOf(SearchDeferred);
    expect(calls.filter((u) => u.includes("/task_get/"))).toHaveLength(0);
  });

  it("defers a task that is not ready in time and keeps its id", async () => {
    const budget = new Budget();
    const err = await runSearch(q, budget, { maxWaitMs: 60_000 }).catch((e) => e);
    expect(err).toBeInstanceOf(SearchDeferred);
    expect(err.taskId).toBe("fixture-task-1");
    expect(calls.filter((u) => u.includes("/task_get/"))).toHaveLength(3); // polls at 20 s, 40 s, 60 s
    expect(budget.report()[0]).toMatchObject({ provider: "dataforseo", requests: 1 });
  });

  it("collects a deferred task later without posting or paying again", async () => {
    ready = true;
    const budget = new Budget();
    const hits = await runSearch(q, budget, { taskId: "fixture-task-1", maxWaitMs: 0 });
    expect(hits.map((h) => h.url)).toEqual(["https://fixture-shop.example/"]);
    expect(calls.some((u) => u.endsWith("/task_post"))).toBe(false);
    expect(budget.report()).toEqual([]);
  });

  it("checks an earlier task exactly once when asked not to wait", async () => {
    const err = await runSearch(q, new Budget(), { taskId: "fixture-task-1", maxWaitMs: 0 }).catch((e) => e);
    expect(err).toBeInstanceOf(SearchDeferred);
    expect(calls).toHaveLength(1);
  });

  it("posts a task once more after a DataForSEO server error, and pays for it", async () => {
    broken.add("fixture-task-1");
    ready = true;
    const budget = new Budget();
    const hits = await runSearch(q, budget, { maxWaitMs: 120_000 });
    expect(hits).toHaveLength(1);
    expect(calls.filter((u) => u.endsWith("/task_post"))).toHaveLength(2);
    expect(budget.report()[0]).toMatchObject({ provider: "dataforseo", requests: 2 });
  });

  it("gives up after the second server error", async () => {
    broken.add("fixture-task-1");
    broken.add("fixture-task-2");
    const err = await runSearch(q, new Budget(), { maxWaitMs: 120_000 }).catch((e) => e);
    expect(err.message).toMatch(/Internal SE Server Error/);
    expect(calls.filter((u) => u.endsWith("/task_post"))).toHaveLength(2);
  });

  it("keeps polling when a new task is briefly not found", async () => {
    notFound = 2;
    ready = true;
    const hits = await runSearch(q, new Budget(), { maxWaitMs: 120_000 });
    expect(hits).toHaveLength(1);
    expect(calls.filter((u) => u.endsWith("/task_post"))).toHaveLength(1);
  });

  it("defers a task that stays not found until the deadline, so a later scan collects it without paying again", async () => {
    notFound = 100;
    const err = await runSearch(q, new Budget(), { maxWaitMs: 300_000 }).catch((e) => e);
    expect(err).toBeInstanceOf(SearchDeferred);
    expect(err.taskId).toBe("fixture-task-1");
    expect(calls.filter((u) => u.endsWith("/task_post"))).toHaveLength(1);
  });

  it("finds a task that was not found for minutes (seen on a busy day)", async () => {
    notFound = 8;
    ready = true;
    const hits = await runSearch(q, new Budget(), { maxWaitMs: 300_000 });
    expect(hits).toHaveLength(1);
  });

  it("posts once more after 40101 Internal SE Server Error (not charged by DataForSEO)", async () => {
    se40101 = 1;
    ready = true;
    const hits = await runSearch(q, new Budget(), { maxWaitMs: 300_000 });
    expect(hits).toHaveLength(1);
    expect(calls.filter((u) => u.endsWith("/task_post"))).toHaveLength(2);
  });

  it("budgets a site: query at 5x the normal price", () => {
    expect(organicPrice('site:aliexpress.com "Fixture Brand"')).toBeCloseTo(0.003);
    expect(organicPrice('"Fixture Brand" sale -site:fixture.example')).toBeCloseTo(0.0006);
  });

  it("treats 40102 No Search Results as an empty result, not an error", async () => {
    noResults = true;
    expect(await runSearch(q, new Budget())).toEqual([]);
  });
});
