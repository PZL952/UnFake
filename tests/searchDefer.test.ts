import { beforeEach, describe, expect, it, vi } from "vitest";

// Fake DataForSEO: task_post returns a task id; task_get answers with whatever `ready` says.
const calls: string[] = [];
let ready = false;
// sleep() advances a fake clock instead of waiting.
let clock = 0;
vi.spyOn(Date, "now").mockImplementation(() => clock);
vi.mock("../src/discovery/net", () => ({
  sleep: async (ms: number) => {
    clock += ms;
  },
  getJson: async (url: string) => {
    calls.push(url);
    if (url.endsWith("/task_post")) return { json: { status_code: 20000, tasks: [{ id: "fixture-task-1", status_code: 20100, status_message: "Task Created." }] } };
    return {
      json: ready
        ? { status_code: 20000, tasks: [{ id: "fixture-task-1", status_code: 20000, status_message: "Ok.", result: [{ items: [{ type: "organic", url: "https://fixture-shop.example/", title: "Fixture" }] }] }] }
        : { status_code: 20000, tasks: [{ id: "fixture-task-1", status_code: 40602, status_message: "Task In Queue." }] },
    };
  },
}));

const { runSearch, SearchDeferred } = await import("../src/discovery/sources/search");
const { Budget } = await import("../src/discovery/budget");

const q = { source: "dataforseo_google_organic" as const, q: '"Fixture Brand" outlet', country: "NL", language: "nl" };

describe("deferred DataForSEO tasks", () => {
  beforeEach(() => {
    calls.length = 0;
    ready = false;
    vi.stubEnv("DATAFORSEO_LOGIN", "fixture-login");
    vi.stubEnv("DATAFORSEO_PASSWORD", "fixture-password");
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
});
