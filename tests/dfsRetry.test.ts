import { describe, expect, it, vi } from "vitest";

// task_post answers 502 (HTML, no JSON) once, then works.
let gateway = 1;
let posts = 0;
vi.mock("../src/discovery/net", () => ({
  sleep: async () => {},
  getJson: async (url: string) => {
    if (url.endsWith("/task_post")) {
      posts++;
      if (gateway-- > 0) return { status: 502, json: null };
      return { status: 200, json: { status_code: 20000, tasks: [{ id: "fixture-task", status_code: 20100, status_message: "Task Created." }] } };
    }
    return { status: 200, json: { status_code: 20000, tasks: [{ id: "fixture-task", status_code: 20000, status_message: "Ok.", result: [{ items: [{ type: "organic", url: "https://fixture-shop.example/" }] }] }] } };
  },
}));

const { runSearch } = await import("../src/discovery/sources/search");
const { Budget } = await import("../src/discovery/budget");

describe("DataForSEO gateway errors", () => {
  it("retries a 502 instead of failing the search", async () => {
    const hits = await runSearch({ source: "dataforseo_google_organic", q: '"Fixture Brand" outlet', country: "NL", language: "nl" }, new Budget());
    expect(hits.map((h) => h.url)).toEqual(["https://fixture-shop.example/"]);
    expect(posts).toBe(2);
  });
});
