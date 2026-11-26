import type { convexTest } from "convex-test";
import type { Id } from "@/convex/_generated/dataModel";

/**
 * A small shop's saved figures, as Search Console, Google Analytics and Page classification save them: the site
 * structure review's tests read them back through the whole run (`convex/structureReviewFacts.test.ts`,
 * `convex/structureReviewRun.test.ts`).
 */

type Harness = ReturnType<typeof convexTest>;

/** An Analytics landing row as `packList` takes it. */
type AnalyticsRow = {
  key: string; visits: number; engaged: number; seconds: number; views: number; purchases: number; revenue: number; people: number; newPeople: number;
  length: number; counts: Map<string, number>; values: Map<string, number>;
};

/**
 * How the caller's backend packs a landing list, handed in by the test: code under `src/` never imports a Convex
 * module (the lint rule that keeps the backend out of the browser).
 */
export type LandingPacker = { key: string; pack: (rows: AnalyticsRow[], events: string[]) => Array<Record<string, unknown>> };
export const SITE = "https://www.shop.test";
export const YEAR = { from: "2025-11-26", to: "2026-11-25" };
export const RECENT = { NOW: { from: "2026-08-27", to: "2026-11-25" }, BEFORE: { from: "2026-05-28", to: "2026-08-26" } };

type ConsoleRow = { key: string; clicks: number; shown: number; position: number; top?: string; page?: string; volume?: number };

async function consoleList(t: Harness, holdId: Id<"companyWebsites">, list: "page" | "query" | "competing", period: "last12Months" | "last3Months", which: "NOW" | "BEFORE", rows: ConsoleRow[], perPart = rows.length) {
  const span = period === "last12Months" ? YEAR : RECENT[which];
  await t.run(async (ctx) => {
    for (let start = 0, part = 0; start < rows.length; start += perPart, part += 1) {
      const some = rows.slice(start, start + perPart);
      await ctx.db.insert("searchConsolePeriods", {
        companyWebsiteId: holdId, searchType: "web", list, period, which, part, ...span, builtAt: 1,
        keys: some.map((row) => row.key), clicks: some.map((row) => row.clicks), impressions: some.map((row) => row.shown),
        positionSums: some.map((row) => row.shown * row.position),
        ...(list !== "competing" ? { counts: some.map(() => 1), tops: some.map((row) => row.top ?? "") } : { pages: some.map((row) => row.page ?? "") }),
        ...(list === "query" ? { volumes: some.map((row) => row.volume ?? -1) } : {}),
      });
    }
  });
}

const sale = (key: string, visits: number, purchases: number, revenue: number): AnalyticsRow => ({
  key, visits, engaged: visits, seconds: 0, views: visits, purchases, revenue, people: visits, newPeople: 0, length: 0,
  counts: new Map([["purchase", purchases]]), values: new Map([["purchase", revenue]]),
});

export async function seed(t: Harness) {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Shop", createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "shop.test", displayHost: "www.shop.test", firstSeenAt: 1 });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    await ctx.db.insert("searchConsoleConnections", { companyId, companyWebsiteId: holdId, websiteId, status: "CONNECTED", createdAt: 1, updatedAt: 1 });
    await ctx.db.insert("googleAnalyticsConnections", {
      companyId, companyWebsiteId: holdId, websiteId, status: "CONNECTED", property: "properties/1", addresses: ["www.shop.test"],
      currency: "GBP", newestDay: "2026-11-25", oldestDay: "2025-11-26", eventsReadAt: 1, listedWith: "EVENT_COUNT_ADDRESSES",
      events: [{ eventName: "purchase", counted: true, analyticsValue: 0, hakkenValue: null, lastThirtyDays: 9 }],
      createdAt: 1, updatedAt: 1,
    });
    const door = await ctx.db.insert("pageClassifications", { companyWebsiteId: holdId, name: "Door handles", type: "PRODUCT", createdAt: 1, updatedAt: 1 });
    await ctx.db.insert("pageClassificationLines", { companyWebsiteId: holdId, classificationId: door, kind: "STARTS_WITH", value: "/door-handles", createdAt: 1 });
    const blog = await ctx.db.insert("pageClassifications", { companyWebsiteId: holdId, name: "Blog", type: "INFORMATIONAL", createdAt: 1, updatedAt: 1 });
    await ctx.db.insert("pageClassificationLines", { companyWebsiteId: holdId, classificationId: blog, kind: "STARTS_WITH", value: "/blog", createdAt: 1 });
    await ctx.db.insert("holdPages", { companyWebsiteId: holdId, page: "/door-handles/on-a-rose", title: "Door handles on a rose | Shop", clicks: 120, crawled: true, shown: true, ranks: false });
    return { holdId };
  });
}

export async function seedLists(t: Harness, holdId: Id<"companyWebsites">, landing: LandingPacker) {
  // The year's pages in two parts, so the run reads more than one.
  await consoleList(t, holdId, "page", "last12Months", "NOW", [
    { key: `${SITE}/`, clicks: 900, shown: 40_000, position: 3, top: "shop handles" },
    { key: `${SITE}/door-handles/`, clicks: 300, shown: 60_000, position: 14, top: "door handles" },
    { key: `${SITE}/door-handles/on-a-rose`, clicks: 120, shown: 9_000, position: 9, top: "door handles on a rose" },
    { key: `${SITE}/door-handles/black-lever.html`, clicks: 30, shown: 3_000, position: 12, top: "black door handles" },
    { key: `${SITE}/blog/fit-a-latch`, clicks: 250, shown: 30_000, position: 6, top: "tubular latch" },
    { key: `${SITE}/blog/choose-a-latch`, clicks: 80, shown: 10_000, position: 7, top: "tubular latch" },
    { key: `${SITE}/door-handles?colour=black`, clicks: 5, shown: 900, position: 20 },
  ], 4);
  await consoleList(t, holdId, "query", "last12Months", "NOW", [
    { key: "door handles", clicks: 200, shown: 50_000, position: 14, top: `${SITE}/door-handles/`, volume: 49_500 },
    { key: "black door handles", clicks: 40, shown: 8_000, position: 18, top: `${SITE}/door-handles/black-lever.html`, volume: 13_000 },
    { key: "door handles on a rose", clicks: 60, shown: 4_000, position: 6, top: `${SITE}/door-handles/on-a-rose`, volume: 1_300 },
    { key: "tubular latch", clicks: 90, shown: 9_000, position: 6, top: `${SITE}/blog/fit-a-latch`, volume: 1_900 },
  ]);
  await consoleList(t, holdId, "competing", "last12Months", "NOW", [
    { key: "door handles", page: `${SITE}/door-handles/`, clicks: 150, shown: 40_000, position: 0 },
    { key: "door handles", page: `${SITE}/door-handles/on-a-rose`, clicks: 50, shown: 10_000, position: 0 },
    { key: "tubular latch", page: `${SITE}/blog/fit-a-latch`, clicks: 60, shown: 6_000, position: 0 },
    { key: "tubular latch", page: `${SITE}/blog/choose-a-latch`, clicks: 30, shown: 3_000, position: 0 },
  ]);
  await consoleList(t, holdId, "page", "last3Months", "NOW", [{ key: `${SITE}/door-handles/on-a-rose`, clicks: 50, shown: 3_000, position: 9 }]);
  await consoleList(t, holdId, "page", "last3Months", "BEFORE", [{ key: `${SITE}/door-handles/on-a-rose`, clicks: 20, shown: 2_000, position: 10 }]);
  await t.run(async (ctx) => {
    const key = landing.key;
    const parts = landing.pack([sale(`${SITE}/door-handles/on-a-rose`, 2_400, 24, 609_700), sale(`${SITE}/blog/fit-a-latch`, 3_000, 6, 40_000)], ["purchase"]);
    await ctx.db.insert("googleAnalyticsPeriodSlots", { companyWebsiteId: holdId, key, slot: 0, parts: parts.length, ...YEAR, hash: "x", builtAt: 1 });
    for (const [part, packed] of parts.entries()) await ctx.db.insert("googleAnalyticsPeriods", { companyWebsiteId: holdId, key, slot: 0, part, ...packed } as never);
  });
}

