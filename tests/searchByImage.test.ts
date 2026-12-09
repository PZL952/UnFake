import { describe, expect, it, vi } from "vitest";

// Fake DataForSEO search_by_image answer: organic results plus the "images" block with image matches.
vi.mock("../src/discovery/net", () => ({
  sleep: async () => {},
  getJson: async (url: string) => {
    if (url.endsWith("/task_post")) return { json: { status_code: 20000, tasks: [{ id: "fixture-task", status_code: 20100, status_message: "Task Created." }] } };
    return {
      json: {
        status_code: 20000,
        tasks: [
          {
            id: "fixture-task",
            status_code: 20000,
            status_message: "Ok.",
            result: [
              {
                items: [
                  {
                    type: "images",
                    items: [
                      { type: "images_element", url: "https://fixture-lookalike.example/p/1", alt: "Fixture bottle", image_url: "https://api.dataforseo.com/cdn/i/fixture:0" },
                      { type: "images_element", url: "https://www.google.com/search?q=x", image_url: "https://api.dataforseo.com/cdn/i/fixture:1" },
                      { type: "images_element", url: "https://fixture-shop.example/", image_url: "https://api.dataforseo.com/cdn/i/fixture:2" },
                    ],
                  },
                  { type: "organic", url: "https://fixture-shop.example/", title: "Fixture shop" },
                  { type: "related_searches", url: "https://fixture-related.example/" },
                ],
              },
            ],
          },
        ],
      },
    };
  },
}));

const { runSearch } = await import("../src/discovery/sources/search");
const { Budget } = await import("../src/discovery/budget");

describe("DataForSEO search by image", () => {
  it("keeps the image block's matches with their thumbnail, without Google links or duplicates", async () => {
    const hits = await runSearch({ source: "dataforseo_search_by_image", q: "https://fixture-brand.example/a.jpg", country: "NL", language: "nl" }, new Budget());
    expect(hits.map((h) => h.url)).toEqual(["https://fixture-shop.example/", "https://fixture-lookalike.example/p/1"]);
    expect(hits[1]).toMatchObject({ title: "Fixture bottle", imageUrl: "https://api.dataforseo.com/cdn/i/fixture:0" });
  });
});
