import { describe, expect, it } from "vitest";
import { batchCounts, bulkSource, bulkSourceTime, isBulkSource, parseBulkLines, scanState, splitExisting, staggeredRunAfter } from "../src/ops/bulkImport";

describe("parseBulkLines", () => {
  it("reads name + website with comma, semicolon, tab, space or a dash", () => {
    const { rows, errors } = parseBulkLines(
      ["Fixture Shoes, https://www.fixture-shoes.example.com/nl", "Fixture Bags;fixture-bags.example", "Fixture Toys\tfixture-toys.example", "Fixture Caps fixture-caps.example", "Fixture Socks - https://fixture-socks.example/"].join("\n"),
    );
    expect(errors).toEqual([]);
    expect(rows.map((r) => [r.name, r.website, r.host])).toEqual([
      ["Fixture Shoes", "https://fixture-shoes.example.com", "fixture-shoes.example.com"],
      ["Fixture Bags", "https://fixture-bags.example", "fixture-bags.example"],
      ["Fixture Toys", "https://fixture-toys.example", "fixture-toys.example"],
      ["Fixture Caps", "https://fixture-caps.example", "fixture-caps.example"],
      ["Fixture Socks", "https://fixture-socks.example", "fixture-socks.example"],
    ]);
  });

  it("derives the name from a line with only a website", () => {
    expect(parseBulkLines("https://www.fixturewear.example").rows[0]?.name).toBe("Fixturewear");
  });

  it("skips blank and # lines, reports lines without website and duplicate websites", () => {
    const { rows, errors } = parseBulkLines("\n# comment\nFixture One\nFixture Two, fixture-two.example\nFixture 2 again, https://www.fixture-two.example/shop\n");
    expect(rows.map((r) => r.name)).toEqual(["Fixture Two"]);
    expect(errors.map((e) => [e.line, e.reason.split(" (")[0]])).toEqual([
      [3, "no website found"],
      [5, "duplicate of an earlier line"],
    ]);
  });

  it("caps the number of companies per import", () => {
    const text = Array.from({ length: 5 }, (_, i) => `Fixture ${i} fixture-${i}.example`).join("\n");
    const { rows, errors } = parseBulkLines(text, 3);
    expect(rows).toHaveLength(3);
    expect(errors[0]?.reason).toMatch(/first 3/);
  });
});

describe("splitExisting", () => {
  it("skips existing websites, official domains and names (case-insensitive)", () => {
    const { rows } = parseBulkLines("Fixture A, fixture-a.example\nFixture B, fixture-b.example\nfixture c, fixture-c.example\nFixture D, fixture-d.example");
    const { fresh, skipped } = splitExisting(rows, {
      websites: new Set(["https://fixture-a.example"]),
      domains: new Set(["fixture-b.example"]),
      names: new Set(["fixture c"]),
    });
    expect(fresh.map((r) => r.name)).toEqual(["Fixture D"]);
    expect(skipped.map((s) => s.reason)).toEqual(["website already exists", "domain is already an official domain of a brand", "an organization with this name already exists"]);
  });
});

describe("staggeredRunAfter", () => {
  const now = new Date("2026-12-10T19:00:00Z");
  it("spaces scans out from now", () => {
    expect(staggeredRunAfter(3, now, null, 10)).toEqual(["2026-12-10T19:00:00.000Z", "2026-12-10T19:10:00.000Z", "2026-12-10T19:20:00.000Z"]);
  });
  it("queues behind scans that are already waiting", () => {
    expect(staggeredRunAfter(2, now, new Date("2026-12-10T20:00:00Z"), 10)).toEqual(["2026-12-10T20:10:00.000Z", "2026-12-10T20:20:00.000Z"]);
  });
  it("ignores a waiting job that is already due", () => {
    expect(staggeredRunAfter(1, now, new Date("2026-12-10T18:00:00Z"), 10)).toEqual(["2026-12-10T19:00:00.000Z"]);
  });
});

describe("batch helpers", () => {
  it("round-trips the batch source", () => {
    const src = bulkSource(new Date("2026-12-10T19:04:31.123Z"));
    expect(src).toBe("bulk import 2026-12-10T19:04:31Z");
    expect(isBulkSource(src)).toBe(true);
    expect(isBulkSource("csv-import 2026-12-10 x.csv")).toBe(false);
    expect(bulkSourceTime(src)).toBe("2026-12-10T19:04:31Z");
  });
  it("counts scan states", () => {
    const states = [scanState(undefined), scanState({ status: "done" }), scanState({ status: "failed" }), scanState({ status: "queued" }), scanState({ status: "done" })];
    expect(batchCounts(states)).toMatchObject({ "not scanned": 1, done: 2, failed: 1, queued: 1, running: 0 });
  });
});
