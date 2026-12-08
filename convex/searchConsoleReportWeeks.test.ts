import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";
import { pageWeekSpans, weekFromLines } from "./searchConsoleReportWeeks";
import { packNumbers } from "./utils/searchConsolePacks";

/**
 * What the SEO Report reads of Search Console week by week (7 December 2026): each page's clicks a week, kept 183 days,
 * and each week's searches in the top 3 and 4th to 15th. Read only for the website asked for.
 */

const NEWEST = "2026-09-26";
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

beforeEach(() => {
  useFixedDay();
});

afterEach(() => {
  vi.useRealTimers();
});

async function setup() {
  const t = harness();
  const ids = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const make = async (host: string) => {
      const websiteId = await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: 1 });
      return await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    };
    return { siteId: await make("acme-shop.test"), otherId: await make("other-shop.test") };
  });
  return { t, ...ids };
}

const part = (pages: string[], clicks: number[]) => ({
  pages,
  clicks: packNumbers(clicks),
  impressions: packNumbers(clicks.map((one) => one * 10)),
  positionSums: packNumbers(clicks.map((one) => one * 10 * 5)),
});

describe("the SEO Report's weeks, kept by Search Console", () => {
  test("the weeks the lines can cover, each cut at the newest day, and which of them the lines hold whole", () => {
    const spans = pageWeekSpans(NEWEST);
    expect(spans[0]).toEqual({ from: "2026-06-29", to: "2026-07-05" });
    expect(spans.at(-1)).toEqual({ from: "2026-09-21", to: NEWEST });
    // Inside the 60 days of lines: whole. Before them, only where every day was read, as a first collection's are.
    expect(weekFromLines({ from: "2026-08-03", to: "2026-08-09" }, "2026-07-29", new Set())).toBe(true);
    expect(weekFromLines({ from: "2026-07-27", to: "2026-08-02" }, "2026-07-29", new Set())).toBe(false);
    expect(weekFromLines({ from: "2026-07-27", to: "2026-08-02" }, "2026-07-29", new Set(["2026-07-27", "2026-07-28"]))).toBe(true);
  });

  test("a week's pages are written whole, read for the pages asked, and go after 183 days", async () => {
    const { t, siteId, otherId } = await setup();
    const write = (companyWebsiteId: Id<"companyWebsites">, week: string, parts: ReturnType<typeof part>[], first = true) =>
      t.mutation(internal.searchConsoleReportWeeks.writePageWeek, { companyWebsiteId, week, days: 7, first, fromPart: 0, parts, builtAt: 1 });
    await write(siteId, "2026-09-14", [part(["https://acme-shop.test/a", "https://acme-shop.test/b"], [4, 2])]);
    // Written again: the old parts go, never added twice.
    await write(siteId, "2026-09-14", [part(["https://acme-shop.test/a", "https://acme-shop.test/c"], [5, 1])]);
    await write(otherId, "2026-09-14", [part(["https://acme-shop.test/a"], [99])]);
    await write(siteId, "2026-03-23", [part(["https://acme-shop.test/a"], [1])]);
    const read = (week: string) => t.query(internal.searchConsoleReportWeeks.pageWeek, { companyWebsiteId: siteId, week, pages: ["https://acme-shop.test/a", "https://acme-shop.test/b"] });
    expect(await read("2026-09-14")).toEqual({ days: 7, rows: [{ page: "https://acme-shop.test/a", clicks: 5, impressions: 50, position: 5 }] });
    expect(await read("2026-09-07")).toBeNull();
    // The keep rule: 183 days back from the newest day.
    expect(await t.mutation(internal.searchConsoleReportWeeks.keepPageWeeks, { companyWebsiteId: siteId, before: "2026-03-28" })).toBe(false);
    expect(await read("2026-03-23")).toBeNull();
    expect(await read("2026-09-14")).not.toBeNull();
  });

  test("each week's searches in the top 3 and 4th to 15th; a week built before 7 December 2026 is the one to fill", async () => {
    const { t, siteId } = await setup();
    const row = (grain: "DAY" | "WEEK", week: string, near?: number) => ({
      companyWebsiteId: siteId, searchType: "web" as const, grain, week, days: 7, top3: 3, top10: 4, top20: 0, rest: 0, brandClicks: 0, otherClicks: 0,
      ...(near === undefined ? {} : { near }), builtAt: 1,
    });
    await t.run(async (ctx) => {
      await ctx.db.insert("searchConsoleWeeks", row("WEEK", "2026-06-15"));
      await ctx.db.insert("searchConsoleWeeks", row("WEEK", "2026-07-06"));
      await ctx.db.insert("searchConsoleWeeks", row("WEEK", "2026-09-14", 6));
      await ctx.db.insert("searchConsoleWeeks", row("DAY", "2026-09-15", 2));
    });
    expect(await t.query(internal.searchConsoleReportWeeks.searchWeeks, { companyWebsiteId: siteId, from: "2026-07-06", to: NEWEST })).toEqual([
      { week: "2026-07-06", days: 7, top3: 3, near: null },
      { week: "2026-09-14", days: 7, top3: 3, near: 6 },
    ]);
    // Only the report's 13 whole weeks to the newest day, a Saturday: 22 June to 14 September. 15 June is past them.
    expect(await t.query(internal.searchConsoleReportWeeks.weeksToFill, { companyWebsiteId: siteId, newest: NEWEST })).toEqual(["2026-07-06"]);
    await t.mutation(internal.searchConsoleReportWeeks.patchWeekSearches, { companyWebsiteId: siteId, week: "2026-07-06", figures: { top3: 2, top10: 1, top20: 0, rest: 0, near: 5 } });
    expect(await t.query(internal.searchConsoleReportWeeks.weeksToFill, { companyWebsiteId: siteId, newest: NEWEST })).toEqual([]);
  });
});
