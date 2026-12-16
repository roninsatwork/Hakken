import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { bookRecords } from "./searchConsolePeriodBooks";
import { inBook, termsOf, type PartToWrite } from "./searchConsolePeriods";
import { bookedColumns, packedColumns } from "./utils/searchConsolePacks";
import { useFixedDay } from "@/src/test/realTime";

/**
 * Insights → Cannibalisation's reads (docs/plans/active/insights-cannibalisation-plan-2026-12-16.md): two pages of a
 * company's own website Google showed for the same keywords, read from the lists Search Console's own Keyword
 * cannibalisation screen reads (`competing` and `query`, one build). The home page and searches for the website's own
 * name are left out, a keyword's URL changes are added once, and only the company that owns the website, with Insights
 * on, may read them.
 * On the fixed 1 October 2026, so Last month is September.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
type HoldId = Id<"companyWebsites">;

const HOST = "ronins.test";
const at = (path: string) => `https://${HOST}${path}`;
const SEPTEMBER = { from: "2026-09-01", to: "2026-09-30" } as const;
const BUILT = 1_790_000_000_000;

beforeEach(() => useFixedDay());
afterEach(() => vi.useRealTimers());

/** A keyword's row on Search Console's keyword list: clicks, impressions, average position, URL changes. */
type KeywordRow = { key: string; clicks: number; impressions: number; position: number; swaps: number };
/** A page Google showed for a keyword, with its share of the keyword's clicks and impressions. */
type PageRow = { key: string; page: string; clicks: number; impressions: number };

/**
 * Search Console's Last month of keywords and of the pages competing for them, as one build files them: every keyword
 * and page a place in the build's book, brand searches judged by the website's name.
 */
async function lastMonth(t: Harness, holdId: HoldId, keywords: KeywordRow[], pages: PageRow[]) {
  await t.run(async (ctx) => {
    const lists: Array<{ list: "query" | "competing"; part: PartToWrite }> = [
      {
        list: "query",
        part: {
          keys: keywords.map((row) => row.key),
          clicks: keywords.map((row) => row.clicks),
          impressions: keywords.map((row) => row.impressions),
          positionSums: keywords.map((row) => row.impressions * row.position),
          tops: keywords.map(() => ""),
          kinds: keywords.map(() => "UNJUDGED"),
          counts: keywords.map(() => 2),
          volumes: keywords.map(() => -1),
        },
      },
      {
        list: "competing",
        part: {
          keys: pages.map((row) => row.key),
          pages: pages.map((row) => row.page),
          clicks: pages.map((row) => row.clicks),
          impressions: pages.map((row) => row.impressions),
          positionSums: [],
          // Each keyword's URL changes beside each of its pages, as the build counts them day by day.
          counts: pages.map((row) => keywords.find((keyword) => keyword.key === row.key)?.swaps ?? 0),
          shown: new Set(pages.map((row) => row.page)).size,
        },
      },
    ];
    const places = { query: new Map<string, number>(), page: new Map<string, number>() };
    for (const kind of ["query", "page"] as const) {
      const book = bookRecords(lists.flatMap(({ list, part }) => termsOf(list, part, kind)));
      places[kind] = book.places;
      for (const { record, terms } of book.records) {
        await ctx.db.insert("searchConsolePeriodBooks", { companyWebsiteId: holdId, searchType: "web", builtAt: BUILT, kind, record, terms });
      }
    }
    for (const { list, part } of lists) {
      const stored = inBook(list, part, places, ["ronins"]);
      await ctx.db.insert("searchConsolePeriods", {
        companyWebsiteId: holdId, searchType: "web", list, period: "lastMonth", which: "NOW", part: 0, ...SEPTEMBER,
        ...stored, ...packedColumns(stored), ...bookedColumns({ ...stored, list }), builtAt: BUILT,
      });
    }
  });
}

type Seeded = { holdId: HoldId; companyId: Id<"companies">; userId: Id<"users">; strangerId: Id<"users">; trackedId: HoldId };

/** ronins.test, owned by Ronins, with Search Console to 30 September, a tracked rival and a stranger's company. */
async function seed(t: Harness): Promise<Seeded> {
  const ids = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: 1 });
    const userId = await ctx.db.insert("users", { name: "Admin", email: "admin@ronins.test", role: "ADMIN", companyId, createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: HOST, displayHost: HOST, firstSeenAt: 1 });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: 1 });
    const rivalId = await ctx.db.insert("websites", { host: "rival.test", displayHost: "rival.test", firstSeenAt: 1 });
    const trackedId = await ctx.db.insert("companyWebsites", { companyId, websiteId: rivalId, relationship: "TRACKED", createdAt: 1 });
    const strangerCompany = await ctx.db.insert("companies", { name: "Stranger", createdAt: 1 });
    const strangerId = await ctx.db.insert("users", { name: "Stranger", email: "x@stranger.test", role: "ADMIN", companyId: strangerCompany, createdAt: 1 });
    await ctx.db.insert("searchConsoleConnections", {
      companyId, companyWebsiteId: holdId, websiteId, status: "CONNECTED", property: `sc-domain:${HOST}`,
      newestDay: SEPTEMBER.to, oldestDay: "2025-06-01", createdAt: 1, updatedAt: 1,
    });
    return { holdId, companyId, userId, strangerId, trackedId };
  });
  // Two service pages Google showed for the same two keywords, and the home page for one of them, which is left out.
  // A third keyword only one page was shown for, and a search for the website's own name, also left out.
  await lastMonth(t, ids.holdId, [
    { key: "web design agency", clicks: 4, impressions: 150, position: 8, swaps: 4 },
    { key: "website design", clicks: 1, impressions: 40, position: 14, swaps: 2 },
    { key: "seo services", clicks: 2, impressions: 100, position: 6, swaps: 0 },
    { key: "ronins web design", clicks: 9, impressions: 40, position: 1, swaps: 3 },
  ], [
    { key: "web design agency", page: at("/web-design/"), clicks: 3, impressions: 60 },
    { key: "web design agency", page: at("/web-design-london/"), clicks: 1, impressions: 40 },
    { key: "web design agency", page: at("/"), clicks: 0, impressions: 50 },
    { key: "website design", page: at("/web-design/"), clicks: 0, impressions: 10 },
    { key: "website design", page: at("/web-design-london/"), clicks: 1, impressions: 30 },
    { key: "seo services", page: at("/seo/"), clicks: 2, impressions: 100 },
    { key: "ronins web design", page: at("/web-design/"), clicks: 5, impressions: 20 },
    { key: "ronins web design", page: at("/web-design-london/"), clicks: 4, impressions: 20 },
  ]);
  return ids;
}

const PAIR = { a: "/web-design/", b: "/web-design-london/" };

describe("who may read a website's pairs", () => {
  test("a stranger's company, a tracked website and a company without Insights are refused", async () => {
    const t = harness();
    const { holdId, userId, strangerId, trackedId, companyId } = await seed(t);
    const stranger = t.withIdentity({ subject: strangerId });
    const user = t.withIdentity({ subject: userId });
    await expect(stranger.query(api.insightsCannibalisation.pairsList, { siteId: holdId, period: "lastMonth" })).rejects.toThrow("not one your company holds");
    await expect(stranger.query(api.insightsCannibalisation.pairDetail, { siteId: holdId, period: "lastMonth", ...PAIR })).rejects.toThrow("not one your company holds");
    await expect(stranger.query(api.insightsCannibalisation.keywordDetail, { siteId: holdId, period: "lastMonth", ...PAIR, keyword: "website design" })).rejects.toThrow("not one your company holds");
    await expect(stranger.action(api.insightsCannibalisation.pairDays, { siteId: holdId, period: "lastMonth", ...PAIR, keywords: [] })).rejects.toThrow("not one your company holds");
    await expect(stranger.action(api.insightsCannibalisationReads.pairSays, { siteId: holdId, ...PAIR })).rejects.toThrow("not one your company holds");
    await expect(user.query(api.insightsCannibalisation.pairsList, { siteId: trackedId, period: "lastMonth" })).rejects.toThrow("isn't one your company owns");
    await expect(user.query(api.insightsCannibalisation.pairDetail, { siteId: trackedId, period: "lastMonth", ...PAIR })).rejects.toThrow("isn't one your company owns");

    // Insights switched off for Ronins: its admin is refused, and so is a super admin.
    const superId = await t.run(async (ctx) => {
      await ctx.db.insert("featureSwitches", { companyId, featuresOff: ["insights"], updatedAt: 1 });
      return await ctx.db.insert("users", { name: "Super", email: "super@hakken.test", role: "SUPER_ADMIN", companyId, createdAt: 1 });
    });
    await expect(user.query(api.insightsCannibalisation.pairsList, { siteId: holdId, period: "lastMonth" })).rejects.toThrow("switched off");
    await expect(user.query(api.insightsCannibalisation.keywordDetail, { siteId: holdId, period: "lastMonth", ...PAIR, keyword: "website design" })).rejects.toThrow("switched off");
    const superAdmin = t.withIdentity({ subject: superId });
    await expect(superAdmin.query(api.insightsCannibalisation.pairDetail, { siteId: holdId, period: "lastMonth", ...PAIR })).rejects.toThrow("Insights is switched off");
  });
});

describe("the pairs", () => {
  test("one pair from Search Console's lists: the home page and brand searches left out, each keyword's URL changes added once", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    const list = await user.query(api.insightsCannibalisation.pairsList, { siteId: holdId, period: "lastMonth" });
    expect(list).toMatchObject({ state: "READY", span: SEPTEMBER, newest: SEPTEMBER.to, swapsCounted: true, cut: null });
    expect(list.rows).toHaveLength(1);
    const [row] = list.rows;
    expect([row.a.path, row.b.path].sort()).toEqual([PAIR.a, PAIR.b].sort());
    expect(row).toMatchObject({ keywords: 2, impressions: 140, clicks: 5, swaps: 6, pageOne: 1 });
    expect(list.totals).toEqual({ keywords: 2, clicks: 5, impressions: 140, swaps: 6 });
  });

  test("dates Search Console hasn't built, and This week before Google has sent a day of it", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    // Last 3 months has no lists kept for it here: the screen says they aren't ready.
    expect(await user.query(api.insightsCannibalisation.pairsList, { siteId: holdId, period: "last3Months" })).toMatchObject({ state: "PREPARING", rows: [] });
    // Google's newest day is Saturday 26 September, the day before this week began.
    await t.run(async (ctx) => {
      const connection = (await ctx.db.query("searchConsoleConnections").collect()).find((one) => one.companyWebsiteId === holdId);
      await ctx.db.patch(connection!._id, { newestDay: "2026-09-26" });
    });
    expect(await user.query(api.insightsCannibalisation.pairsList, { siteId: holdId, period: "thisWeek" })).toMatchObject({ state: "WAITING", rows: [] });
    expect(await user.query(api.insightsCannibalisation.pairDetail, { siteId: holdId, period: "thisWeek", ...PAIR })).toMatchObject({ state: "WAITING", pair: null });
  });
});

describe("a pair and a keyword", () => {
  test("the pair's keywords, the page asked first kept first, and two pages that aren't a pair", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    const detail = await user.query(api.insightsCannibalisation.pairDetail, { siteId: holdId, period: "lastMonth", ...PAIR });
    expect(detail.state).toBe("READY");
    expect(detail.pair?.row.a.path).toBe(PAIR.a);
    expect(detail.pair?.keywords.map((row) => [row.keyword, row.a.impressions, row.b.impressions, row.swaps, row.shownMost])).toEqual([
      ["web design agency", 60, 40, 4, "a"],
      ["website design", 10, 30, 2, "b"],
    ]);
    // Asked the other way round, the other page is first.
    const flipped = await user.query(api.insightsCannibalisation.pairDetail, { siteId: holdId, period: "lastMonth", a: PAIR.b, b: PAIR.a });
    expect(flipped.pair?.keywords[0]).toMatchObject({ keyword: "web design agency", a: { impressions: 40 }, b: { impressions: 60 }, shownMost: "b" });
    // The home page shares a keyword with /web-design/, but it's left out, so they aren't a pair.
    const notPair = await user.query(api.insightsCannibalisation.pairDetail, { siteId: holdId, period: "lastMonth", a: "/", b: PAIR.a });
    expect(notPair).toMatchObject({ state: "READY", pair: null, span: SEPTEMBER });
  });

  test("one keyword the two pages share, and one they don't", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    const shared = await user.query(api.insightsCannibalisation.keywordDetail, { siteId: holdId, period: "lastMonth", ...PAIR, keyword: "website design" });
    expect(shared.state).toBe("READY");
    expect(shared.row).toMatchObject({ keyword: "website design", impressions: 40, a: { impressions: 10 }, b: { impressions: 30 }, swaps: 2 });
    const notShared = await user.query(api.insightsCannibalisation.keywordDetail, { siteId: holdId, period: "lastMonth", ...PAIR, keyword: "seo services" });
    expect(notShared).toMatchObject({ state: "READY", row: null });
  });
});
