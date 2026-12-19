import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";
import { writeKeywordCopy } from "@/src/test/keywordCopies";

/**
 * Insights → Pages → a page's part 07 and a keyword's page (insights-page-tracked-ranks-plan-2026-12-18.md): where the
 * company's tracked websites rank on Google for the page's keywords, read from what Visibility's own screens read, and
 * only by the company that owns the website, with Insights on.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const DAY = "2026-09-20";
/** A check before the latest. */
const OLDER = "2026-08-20";

beforeEach(() => useFixedDay());
afterEach(() => vi.useRealTimers());

type Seeded = { holdId: Id<"companyWebsites">; userId: Id<"users">; strangerId: Id<"users">; companyId: Id<"companies">; aId: Id<"companyWebsites">; bId: Id<"companyWebsites">; cId: Id<"companyWebsites"> };

/**
 * ronins.test owns /web-design/, ranking for three keywords. Both rivals are above it on "web design agency", Rival B
 * first though Rival A comes first by name, and Rival B alone on "web designers"; on "website design" nobody is above it
 * at the latest checks: Rival A's row at 1 there is from before its latest check. /seo/ is another page, which part 07 of /web-design/ leaves out.
 */
async function seed(t: Harness): Promise<Seeded> {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: 1 });
    const userId = await ctx.db.insert("users", { name: "Admin", email: "admin@ronins.test", role: "ADMIN", companyId, createdAt: 1 });
    const strangerCompany = await ctx.db.insert("companies", { name: "Stranger", createdAt: 1 });
    const strangerId = await ctx.db.insert("users", { name: "Stranger", email: "x@stranger.test", role: "ADMIN", companyId: strangerCompany, createdAt: 1 });
    const ownId = await ctx.db.insert("websites", { host: "ronins.test", displayHost: "ronins.test", firstSeenAt: 1 });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId: ownId, relationship: "OWNED", locationCode: UK, createdAt: 1 });
    const rival = async (host: string) => {
      const websiteId = await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: 1 });
      return { websiteId, holdId: await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "TRACKED", againstWebsiteId: ownId, createdAt: 1 }) };
    };
    const a = await rival("rival-a.test");
    const b = await rival("rival-b.test");
    // Rival C was added after the last check: Visibility hasn't checked its keywords yet.
    const c = await rival("rival-c.test");
    const rank = async (websiteId: Id<"websites">, keyword: string, position: number, page: string, volume = 100, day = DAY) => {
      await ctx.db.insert("siteKeywordRanks", {
        websiteId, locationCode: UK, keyword, position, band: "p04_10", page, volume, volumeKnown: true, intent: "BUYING",
        status: "SAME", change: 0, day, firstSeenDay: "2026-08-01",
      } as never);
    };
    await rank(ownId, "web design agency", 9, "/web-design/", 1900);
    await rank(ownId, "web designers", 6, "/web-design/", 500);
    await rank(ownId, "website design", 2, "/web-design/", 800);
    await rank(ownId, "seo agency", 4, "/seo/", 300);
    await rank(a.websiteId, "web design agency", 2, "/agency/");
    await rank(a.websiteId, "web designers", 11, "/designers/");
    await rank(b.websiteId, "web design agency", 1, "/top/");
    await rank(b.websiteId, "web designers", 3, "/team/");
    await rank(b.websiteId, "website design", 5, "/design/");
    await rank(a.websiteId, "seo agency", 1, "/seo/");
    // Rival A's row for "website design" is from an older check: its latest, on DAY, didn't find it there.
    await rank(a.websiteId, "website design", 1, "/old/", 100, OLDER);
    await writeKeywordCopy(ctx, a.websiteId, UK, [{ keyword: "web design agency", position: 2, day: DAY, page: "/agency/", volume: 100 }], DAY);
    await writeKeywordCopy(ctx, b.websiteId, UK, [{ keyword: "web designers", position: 3, day: DAY, page: "/team/", volume: 100 }], DAY);
    await writeKeywordCopy(ctx, ownId, UK, [
      { keyword: "web design agency", position: 9, day: DAY, page: "/web-design/", volume: 1900 },
      { keyword: "web designers", position: 6, day: DAY, page: "/web-design/", volume: 500 },
      { keyword: "website design", position: 2, day: DAY, page: "/web-design/", volume: 800 },
      { keyword: "seo agency", position: 4, day: DAY, page: "/seo/", volume: 300 },
    ], DAY);
    await ctx.db.insert("sitePageRanks", {
      websiteId: ownId, locationCode: UK, page: "/web-design/", section: "/", keywords: 3, rebuildId: "test",
      bestPosition: 2, top3: 1, topKeyword: "website design", topKeywordVolume: 800, firstSeenDay: "2026-08-01", day: DAY,
    } as never);
    return { holdId, userId, strangerId, companyId, aId: a.holdId, bId: b.holdId, cId: c.holdId };
  });
}

describe("part 07: tracked websites above a page", () => {
  test("lists the page's keywords with a tracked website on Google, the most searched first, each website above and below it", async () => {
    const t = harness();
    const { holdId, userId, aId, bId } = await seed(t);
    const read = await t.withIdentity({ subject: userId }).query(api.insightsPageRanks.pageRanks, { siteId: holdId, key: "/web-design" });
    if (read.state !== "READY") throw new Error("expected READY");
    expect(read.keywords).toBe(3);
    expect(read.read).toBe(3);
    expect(read.day).toBe(DAY);
    // Rival C, not checked yet, is named apart: it has no place on any keyword, which isn't "not on Google".
    expect(read.websites.map((website) => [website.host, website.checked])).toEqual([["rival-a.test", true], ["rival-b.test", true], ["rival-c.test", false]]);
    const sites = (standings: Array<{ siteId: unknown; position: number | null; page: string | null }>) => standings.map((standing) => [standing.siteId, standing.position, standing.page]);
    // Every keyword where a tracked website shows on Google, the most searched first ("all keywords", 18 December 2026).
    expect(read.rows.map((row) => [row.keyword, row.position, sites(row.above), sites(row.below)])).toEqual([
      // Best first, not in Visibility's order by name.
      ["web design agency", 9, [[bId, 1, "/top/"], [aId, 2, "/agency/"]], []],
      // Nobody above it: Rival B below, and Rival A's 1 is from before its latest check.
      ["website design", 2, [], [[bId, 5, "/design/"]]],
      ["web designers", 6, [[bId, 3, "/team/"]], [[aId, 11, "/designers/"]]],
    ]);
  });

  test("a page Visibility has no keywords for reads none", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t);
    const read = await t.withIdentity({ subject: userId }).query(api.insightsPageRanks.pageRanks, { siteId: holdId, key: "/contact" });
    expect(read).toMatchObject({ state: "READY", keywords: 0, rows: [] });
  });

  test("is off for a company without Visibility, and refused to a stranger and without Insights", async () => {
    const t = harness();
    const { holdId, userId, strangerId, companyId } = await seed(t);
    await expect(t.withIdentity({ subject: strangerId }).query(api.insightsPageRanks.pageRanks, { siteId: holdId, key: "/web-design" })).rejects.toThrow("not one your company holds");
    await t.run(async (ctx) => {
      await ctx.db.insert("featureSwitches", { companyId, featuresOff: ["visibility"], updatedAt: 1 });
    });
    const user = t.withIdentity({ subject: userId });
    expect(await user.query(api.insightsPageRanks.pageRanks, { siteId: holdId, key: "/web-design" })).toEqual({ state: "OFF" });
    expect(await user.query(api.insightsPageRanks.keywordRanks, { siteId: holdId, keyword: "web designers", key: "/web-design" })).toEqual({ state: "OFF" });
    await t.run(async (ctx) => {
      const row = await ctx.db.query("featureSwitches").first();
      await ctx.db.patch(row!._id, { featuresOff: ["insights"] });
    });
    await expect(user.query(api.insightsPageRanks.pageRanks, { siteId: holdId, key: "/web-design" })).rejects.toThrow("Insights is switched off");
  });
});

describe("a keyword's page", () => {
  test("reads the website and every tracked website as Visibility's keyword screen does, and names the page it came from", async () => {
    const t = harness();
    const { holdId, userId, aId, bId, cId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    const read = await user.query(api.insightsPageRanks.keywordRanks, { siteId: holdId, keyword: "web designers", key: "/web-design" });
    if (read.state !== "READY") throw new Error("expected READY");
    expect(read).toMatchObject({ keyword: "web designers", from: "/web-design/", volume: 500, yours: { position: 6, page: "/web-design/", key: "/web-design", day: DAY } });
    expect(read.tracked.map((standing) => [standing.siteId, standing.position])).toEqual([[bId, 3], [aId, 11], [cId, null]]);
    const visibility = await user.query(api.siteRecords.keywordRecord, { siteId: holdId, keyword: "web designers" });
    // The same standings as Visibility's keyword screen, which lists them in its own order.
    const byId = (rows: Array<{ siteId: unknown; position: number | null; page: string | null }>) => rows.map((row) => [row.siteId, row.position, row.page]).sort((x, y) => String(x[0]).localeCompare(String(y[0])));
    expect(byId(visibility.rivals)).toEqual(byId(read.tracked));
  });

  test("reads each tracked website at its latest check only, as Visibility's keyword screen does", async () => {
    const t = harness();
    const { holdId, userId, aId, bId, cId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    const read = await user.query(api.insightsPageRanks.keywordRanks, { siteId: holdId, keyword: "website design", key: "/web-design" });
    if (read.state !== "READY") throw new Error("expected READY");
    // Rival A's 1 is from before its latest check: no place, said as of that check.
    expect(read.tracked.map((standing) => [standing.siteId, standing.position, standing.day])).toEqual([[bId, 5, DAY], [aId, null, DAY], [cId, null, null]]);
    const visibility = await user.query(api.siteRecords.keywordRecord, { siteId: holdId, keyword: "website design" });
    expect(visibility.rivals.find((rival) => rival.siteId === aId)).toMatchObject({ position: null, page: null, day: DAY });
  });

  test("puts the best tracked website first, whatever Visibility's order", async () => {
    const t = harness();
    const { holdId, userId, aId, bId, cId } = await seed(t);
    const read = await t.withIdentity({ subject: userId }).query(api.insightsPageRanks.keywordRanks, { siteId: holdId, keyword: "web design agency", key: "/web-design" });
    if (read.state !== "READY") throw new Error("expected READY");
    expect(read.tracked.map((standing) => [standing.siteId, standing.position])).toEqual([[bId, 1], [aId, 2], [cId, null]]);
  });
});
