import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useFixedDay } from "@/src/test/realTime";
import { api } from "./_generated/api";
import schema from "./schema";
import { writeListCopy } from "./siteListCopies";
import { YOUR_PAGES_COPY, YOUR_PAGES_FIELDS } from "./holdPages";
import { writeFeaturesOff } from "./utils/featureSwitchReads";
import { MENU_FEATURES } from "./utils/coreModules";

/**
 * Insights → Freshness's figures (sitemap-and-freshness-plan-2026-12-18.md, step 7), on a small website: each page's date
 * from its sitemap, its clicks from the list Insights → Pages reads, and the same clicks on both.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const HOST = "acme-shop.test";
const at = (path: string) => `https://www.${HOST}${path}`;

beforeEach(() => { useFixedDay("2026-12-19"); });
afterEach(() => vi.useRealTimers());

type Part = { which: "NOW" | "BEFORE"; rows: Array<[path: string, clicks: number, impressions: number, longTail?: number]> };

async function website(t: Harness, options: { pages: Array<[path: string, changed: string | null]>; listed?: string[]; parts?: Part[]; sitemap?: boolean; console?: boolean }) {
  const ids = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const userId = await ctx.db.insert("users", { name: "Reader", email: "reader@acme-shop.test", role: "USER", companyId, createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: HOST, displayHost: HOST, firstSeenAt: 1 });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    const rivalId = await ctx.db.insert("companyWebsites", { companyId, websiteId: await ctx.db.insert("websites", { host: "rival.test", displayHost: "rival.test", firstSeenAt: 1 }), relationship: "TRACKED", againstWebsiteId: websiteId, createdAt: 1 });
    if (options.sitemap !== false) {
      await ctx.db.insert("siteSitemaps", { websiteId, source: "ROBOTS", files: [{ url: at("/sitemap.xml"), pages: options.pages.length }], pages: options.pages.length, cut: false, day: "2026-12-02", readAt: 7 });
      await ctx.db.insert("siteSitemapParts", { websiteId, readAt: 7, pages: options.pages.map(([page]) => page), files: ["sitemap.xml"], fileOf: options.pages.map(() => 0), lastmods: options.pages.map(([, changed]) => changed) });
    }
    if (options.console !== false) await ctx.db.insert("searchConsoleConnections", { companyId, companyWebsiteId: siteId, websiteId, status: "CONNECTED", newestDay: "2026-12-17", createdAt: 1, updatedAt: 1 });
    for (const part of options.parts ?? []) {
      const { rows } = part;
      await ctx.db.insert("searchConsolePeriods", {
        companyWebsiteId: siteId, searchType: "web", list: "countryPage", period: "thisMonth", which: part.which, part: 0,
        from: part.which === "NOW" ? "2026-12-01" : "2026-11-01", to: part.which === "NOW" ? "2026-12-17" : "2026-11-17",
        keys: rows.map(([path]) => at(path)), clicks: rows.map((row) => row[1]), impressions: rows.map((row) => row[2]), positionSums: rows.map(() => 1),
        ...(rows.some((row) => row[3] !== undefined) ? { longTail: rows.map((row) => row[3] ?? 0) } : {}), builtAt: 5,
      });
    }
    return { companyId, websiteId, siteId, rivalId, userId };
  });
  const listed = [...options.pages.map(([page]) => [page, "sitemap.xml"] as const), ...(options.listed ?? []).map((page) => [page, null] as const)];
  await t.action(async (ctx) => {
    await writeListCopy(ctx, { kind: YOUR_PAGES_COPY, key: `${ids.siteId}`, fields: YOUR_PAGES_FIELDS, rows: listed.map(([page, file]) => [page, file, 0, 1, 0, 0, "UNJUDGED"]), meta: {} });
  });
  return { ...ids, reader: t.withIdentity({ subject: ids.userId }) };
}

const PAGES: Array<[string, string | null]> = [["/", "2026-12-01T09:00:00+00:00"], ["/old/", "2025-11-01"], ["/older/", "2023-09-20"], ["/spring/", "2026-05-02"], ["/undated/", null]];
const PARTS: Part[] = [
  // Google's two forms of /old/ are one page. A page the list doesn't have is added for its clicks; another website's never is.
  { which: "NOW", rows: [["/", 20, 500, 1], ["/old/", 3, 900, 2], ["/old", 1, 100, 0], ["/older/", 0, 40, 0], ["/gone/", 2, 30, 0], ["/never-clicked/", 0, 12, 0]] },
  { which: "BEFORE", rows: [["/", 10, 400, 0], ["/old/", 9, 800, 5], ["/older/", 1, 20, 0]] },
];
const month = { period: "thisMonth" as const, page: 1, rows: 25 };

describe("Insights → Freshness", () => {
  test("gives each page its sitemap's date, its age and its clicks, the oldest first, with each age added up", async () => {
    const t = harness();
    const { siteId, reader } = await website(t, { pages: PAGES, parts: PARTS });
    const read = { ...await reader.query(api.insightsFreshness.freshnessList, { siteId, ...month }), ...(await reader.query(api.insightsFreshness.freshnessFigures, { siteId, period: "thisMonth" }))! };
    expect(read).toMatchObject({ dates: "DATED", readDay: "2026-12-02", span: { from: "2026-12-01", to: "2026-12-17" }, before: { from: "2026-11-01", to: "2026-11-17" }, newest: "2026-12-17", searchConsole: true, longTailKept: { now: true, before: true }, bulkDays: 0, total: 6 });
    expect(read.rows.map((row) => [row.page, row.changed, row.age, row.clicks, row.move, row.impressions, row.longTail])).toEqual([
      ["/older/", "2023-09-20", "over24", 0, -1, 40, 0],
      ["/old/", "2025-11-01", "to24", 4, -5, 1_000, 2],
      ["/spring/", "2026-05-02", "to12", 0, 0, 0, 0],
      ["/", "2026-12-01", "under3", 20, 10, 500, 1],
      // No date comes last, those shown most first.
      ["/gone/", null, "none", 2, 2, 30, 0],
      ["/undated/", null, "none", 0, 0, 0, 0],
    ]);
    const sums = Object.fromEntries(read.ages.map((one) => [one.age, [one.pages, one.clicks, one.was, one.longTail, one.longTailWas]]));
    expect(sums).toEqual({ under3: [1, 20, 10, 1, 0], to6: [0, 0, 0, 0, 0], to12: [1, 0, 0, 0, 0], to24: [1, 4, 9, 2, 5], over24: [1, 0, 1, 0, 0], bulk: [0, 0, 0, 0, 0], none: [2, 2, 0, 0, 0] });
    expect(read.oldMost.map((row) => row.page)).toEqual(["/old/", "/older/"]);
    expect(read.oldFell.map((row) => row.page)).toEqual(["/old/", "/older/"]);
    // The same clicks as Insights → Pages says for the same dates.
    const pages = await reader.query(api.insightsPages.pagesList, { siteId, ...month });
    for (const row of pages.rows) expect(read.rows.find((one) => one.key === row.key)?.clicks, row.key).toBe(row.clicks);
  });

  test("is searched, narrowed to ages and sorted whole, and its file comes in the order on screen", async () => {
    const t = harness();
    const { siteId, reader } = await website(t, { pages: PAGES, parts: PARTS });
    const list = async (over: object) => (await reader.query(api.insightsFreshness.freshnessList, { siteId, ...month, ...over })).rows.map((row) => row.page);
    expect(await list({ ages: ["to24", "over24"], sort: "clicks" })).toEqual(["/old/", "/older/"]);
    expect(await list({ search: "old" })).toEqual(["/older/", "/old/"]);
    expect(await list({ ages: [] })).toEqual([]);
    expect((await list({ sort: "changed", direction: "desc" })).slice(0, 2)).toEqual(["/", "/spring/"]);
    expect((await list({ sort: "changed", direction: "desc" })).slice(-2)).toEqual(["/gone/", "/undated/"]);
    const headers = { page: "Page", changed: "Last changed", clicks: "Clicks", move: "Up or down", impressions: "Impressions", longTail: "Long-tail" };
    const file = await reader.query(api.insightsFreshness.freshnessFile, { siteId, period: "thisMonth", ages: ["to24", "over24"], sort: "clicks", headers });
    expect(file.split("\n")).toEqual(["Page,Last changed,Clicks,Up or down,Impressions,Long-tail", "/old/,2025-11-01,4,-5,1000,2", "/older/,2023-09-20,0,-1,40,0"]);
  });

  test("a day shared by 50 pages and a tenth of the dates goes under All at once, whatever its age", async () => {
    const t = harness();
    const { siteId, reader } = await website(t, { pages: [...Array.from({ length: 60 }, (_unused, at) => [`/p${at}/`, "2024-02-27"] as [string, string]), ["/old/", "2025-11-01"]] });
    const read = (await reader.query(api.insightsFreshness.freshnessFigures, { siteId, period: "thisMonth" }))!;
    expect(read.bulkDays).toBe(1);
    expect(read.ages.filter((one) => one.pages > 0).map((one) => [one.age, one.pages])).toEqual([["to24", 1], ["bulk", 60]]);
  });

  test("says why there are no dates, opens on clicks then, and shows none of Google's figures it doesn't hold", async () => {
    const t = harness();
    const none = await website(t, { pages: [["/a/", null], ["/b/", null]], sitemap: false, parts: [{ which: "NOW", rows: [["/a/", 1, 10], ["/b/", 5, 10]] }] });
    const read = await none.reader.query(api.insightsFreshness.freshnessList, { siteId: none.siteId, ...month });
    expect(await none.reader.query(api.insightsFreshness.freshnessFigures, { siteId: none.siteId, period: "thisMonth" })).toMatchObject({ dates: "NOT_READ", before: null, longTailKept: { now: false, before: false } });
    expect(read.rows.map((row) => [row.page, row.clicks, row.move, row.longTail])).toEqual([["/b/", 5, null, null], ["/a/", 1, null, null]]);

    const undated = await website(harness(), { pages: [["/a/", null]], console: false });
    expect(await undated.reader.query(api.insightsFreshness.freshnessFigures, { siteId: undated.siteId, period: "thisMonth" })).toMatchObject({ dates: "NO_DATES", searchConsole: false, span: null });
    expect((await undated.reader.query(api.insightsFreshness.freshnessList, { siteId: undated.siteId, ...month })).rows).toMatchObject([{ clicks: null, impressions: null }]);
  });

  test("is refused for a tracked website, another company, and a company with Insights off", async () => {
    const t = harness();
    const { siteId, rivalId, companyId, reader } = await website(t, { pages: PAGES });
    await expect(reader.query(api.insightsFreshness.freshnessList, { siteId: rivalId, ...month })).rejects.toThrow();
    const other = t.withIdentity({ subject: await t.run(async (ctx) => await ctx.db.insert("users", { name: "Rival", email: "r@rival.test", role: "USER", companyId: await ctx.db.insert("companies", { name: "Rival", createdAt: 1 }), createdAt: 1 })) });
    await expect(other.query(api.insightsFreshness.freshnessList, { siteId, ...month })).rejects.toThrow();
    await t.run(async (ctx) => await writeFeaturesOff(ctx, companyId, [MENU_FEATURES.insights]));
    await expect(reader.query(api.insightsFreshness.freshnessList, { siteId, ...month })).rejects.toThrow();
  });
});
