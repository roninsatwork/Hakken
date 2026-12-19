import { describe, expect, test } from "vitest";
import { BULK_PAGES, ageReader, bulkDaysOf, changedDay, isLongTail, longTailClicks } from "./freshness";

/** The one rule for how old a page is (sitemap-and-freshness-plan-2026-12-18.md, step 5). */
const TODAY = "2026-12-19";

describe("a page's age", () => {
  test("the day its sitemap gives, however it's written, and none where the date can't be one", () => {
    expect(changedDay("2025-11-01T10:15:00+00:00", TODAY)).toBe("2025-11-01");
    expect(changedDay("2026-12-20", TODAY)).toBe("2026-12-20");
    for (const wrong of [undefined, null, "", "2025", "2025-11", "yesterday", "1970-01-01T00:00:00Z", "0001-01-01", "2027-01-04", "2026-13-45"]) expect(changedDay(wrong, TODAY)).toBeNull();
  });

  test("each age starts on the same day of the month, so many months back", () => {
    const ageOf = ageReader(TODAY, new Set(["2026-02-27"]));
    expect([["2026-12-19", "under3"], ["2026-09-19", "under3"], ["2026-09-18", "to6"], ["2026-06-19", "to6"], ["2026-06-18", "to12"], ["2025-12-19", "to12"],
      ["2025-12-18", "to24"], ["2025-11-01", "to24"], ["2024-12-19", "to24"], ["2024-12-18", "over24"], ["2026-02-27", "bulk"], [null, "none"]].filter(([day, age]) => ageOf(day as string | null) !== age)).toEqual([]);
  });

  test("a day is All at once with 50 pages or more on it, and a tenth of the pages with a date", () => {
    const on = (day: string, pages: number) => Array<string>(pages).fill(day);
    expect([...bulkDaysOf([...on("2026-02-27", BULK_PAGES), ...on("2026-03-01", BULK_PAGES - 1), null, null])]).toEqual(["2026-02-27"]);
    // 60 of 700 pages is under a tenth.
    expect([...bulkDaysOf([...on("2026-02-27", 60), ...Array.from({ length: 640 }, (_unused, at) => `2025-${String((at % 12) + 1).padStart(2, "0")}-${String((at % 28) + 1).padStart(2, "0")}`)])]).toEqual([]);
    expect(bulkDaysOf([null, null]).size).toBe(0);
  });
});

describe("a long-tail search", () => {
  test("has five words or more, and a page's clicks from them add up", () => {
    expect(isLongTail("how much does an app cost")).toBe(true);
    expect(isLongTail("  app   development cost  london ")).toBe(false);
    expect(isLongTail("app development cost")).toBe(false);
    expect([...longTailClicks([
      { key: "how much does an app cost", page: "/apps/", clicks: 2 },
      { key: "what is the cost of an app", page: "/apps/", clicks: 1 },
      { key: "app development cost", page: "/apps/", clicks: 9 },
      { key: "how to choose a web design agency", page: "/web/", clicks: 0 },
    ])]).toEqual([["/apps/", 3]]);
  });
});
