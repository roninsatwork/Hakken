import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { setPoint } from "./positionHistory";
import { useFixedDay } from "@/src/test/realTime";
import { writeKeywordCopy } from "@/src/test/keywordCopies";

/**
 * A page's own screen reads each check's searches for the page in the dates chosen, the tracked websites' page-one
 * counts on those searches, and the links still pointing at it (Anthony picked Way 3, 27 November 2026;
 * visibility-top-pages-and-page-detail-plan-2026-11-27.md).
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

const UK = 2826;
const PAGE = "/cupboard-handles.html";
const URL_OF = (path: string) => `https://www.morehandles.co.uk${path}`;

beforeEach(() => useFixedDay("2026-11-20"));
afterEach(() => vi.useRealTimers());

type Search = { keyword: string; page: string; previousPage?: string; checks: Array<[string, number, string]>; status?: string; volume?: number; traffic?: number };

/**
 * More Handles with four searches checked on 5 October and 15 November:
 * - "cupboard handles", on the page both times, 5th then 2nd;
 * - "sideboard handles", on the page both times, 14th both times;
 * - "drawer handles", on the page on 5 October, on /drawers.html now;
 * - "knobs", on the page on 5 October, lost since;
 * - "brass knobs", new to the page on 15 November, 4th.
 * The page's searches now are found in the website's keyword copy, and the moved one by its page at the check before.
 * A tracked website holds "cupboard handles" (3rd, then 1st) and "sideboard handles" (8th, then 12th).
 */
async function seed(t: Harness) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Period House Group", createdAt: now });
    const otherCompanyId = await ctx.db.insert("companies", { name: "Someone else", createdAt: now });
    const ownId = await ctx.db.insert("websites", { host: "morehandles.co.uk", displayHost: "morehandles.co.uk", firstSeenAt: now });
    const rivalId = await ctx.db.insert("websites", { host: "handlestore.com", displayHost: "handlestore.com", firstSeenAt: now });
    const ownHold = await ctx.db.insert("companyWebsites", { companyId, websiteId: ownId, relationship: "OWNED", locationCode: UK, createdAt: now });
    await ctx.db.insert("companyWebsites", { companyId, websiteId: rivalId, relationship: "TRACKED", locationCode: UK, againstWebsiteId: ownId, createdAt: now });
    const otherHold = await ctx.db.insert("companyWebsites", { companyId: otherCompanyId, websiteId: ownId, relationship: "OWNED", locationCode: UK, createdAt: now });
    const searches: Search[] = [
      { keyword: "cupboard handles", page: PAGE, previousPage: PAGE, checks: [["2026-10-05", 5, PAGE], ["2026-11-15", 2, PAGE]], volume: 5_400, traffic: 120 },
      { keyword: "sideboard handles", page: PAGE, previousPage: PAGE, checks: [["2026-10-05", 14, PAGE], ["2026-11-15", 14, PAGE]], volume: 260, traffic: 3 },
      { keyword: "drawer handles", page: "/drawers.html", previousPage: PAGE, checks: [["2026-10-05", 7, PAGE], ["2026-11-15", 6, "/drawers.html"]], volume: 880, traffic: 9 },
      { keyword: "knobs", page: PAGE, previousPage: PAGE, status: "LOST", checks: [["2026-10-05", 9, PAGE]], volume: 90 },
      { keyword: "brass knobs", page: PAGE, checks: [["2026-11-15", 4, PAGE]], volume: 140, traffic: 6 },
    ];
    for (const search of searches) {
      const newest = search.checks.at(-1)!;
      await ctx.db.insert("siteKeywordRanks", {
        websiteId: ownId, locationCode: UK, keyword: search.keyword, band: "p04_10", page: search.page, previousPage: search.previousPage,
        volume: search.volume ?? 0, volumeKnown: true, intent: "BUYING", status: search.status ?? "SAME", change: 0,
        day: newest[0], firstSeenDay: "2026-10-05", position: newest[1], traffic: search.traffic,
      } as never);
      for (const [day, position, path] of search.checks) {
        await setPoint(ctx, { websiteId: ownId, keyword: search.keyword, locationCode: UK, day }, { position, url: URL_OF(path), kind: "LIST" });
      }
    }
    await writeKeywordCopy(ctx, ownId, UK, searches.filter((search) => search.page === PAGE).map((search) => ({
      keyword: search.keyword, page: search.page, position: search.status === "LOST" ? null : search.checks.at(-1)![1], day: search.checks.at(-1)![0],
      volume: search.volume ?? null, traffic: search.traffic ?? null,
    })), "2026-11-15");
    for (const [keyword, before, after] of [["cupboard handles", 3, 1], ["sideboard handles", 8, 12]] as const) {
      await setPoint(ctx, { websiteId: rivalId, keyword, locationCode: UK, day: "2026-10-05" }, { position: before, kind: "LIST" });
      await setPoint(ctx, { websiteId: rivalId, keyword, locationCode: UK, day: "2026-11-15" }, { position: after, kind: "LIST" });
    }
    await writeKeywordCopy(ctx, rivalId, UK, [
      { keyword: "cupboard handles", position: 1, day: "2026-11-15" },
      { keyword: "sideboard handles", position: 12, day: "2026-11-15" },
    ], "2026-11-15");
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: "backlinks_all", family: "Backlinks", mode: "LIVE", websiteId: ownId, taskArgsJson: "{}",
      status: "READY", tag: "links", attempts: 0, costUsd: 0.02, sandbox: false, submittedAt: now,
    } as never);
    for (const [domainFrom, status] of [["blog.example", "NEW"], ["blog.example", "LOST"], ["shop.example", "LIVE"]] as const) {
      await ctx.db.insert("siteBacklinks", {
        websiteId: ownId, pass: "ALL", pullId, day: "2026-11-15", domainFrom, urlFrom: `https://${domainFrom}/${status}`, urlTo: URL_OF(PAGE),
        pageTo: PAGE, dofollow: true, status, isBroken: false, domainRank: 100, searchText: domainFrom,
      } as never);
    }
    const userId = await ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "ADMIN" as const, companyId, createdAt: now });
    return { ownHold, otherHold, userId, ownId };
  }).then(async (seeded) => {
    // The links are counted from the copy of every link, built as the site's own build builds it.
    await t.action(internal.siteListCopyBuilders.buildListCopy, { kind: "links", key: seeded.ownId });
    return seeded;
  });
}

const asMember = (t: Harness, userId: Id<"users">) => t.withIdentity({ subject: userId });
const SIX_MONTHS = { from: "2026-05-21", to: "2026-11-20", step: "day" as const };

describe("a page's checks in the dates chosen", () => {
  test("counts each check's searches for the page, the ones that moved or were lost since among them", async () => {
    const t = harness();
    const s = await seed(t);
    const read = await asMember(t, s.userId).query(api.sitePageChecks.pageChecks, { siteId: s.ownHold, page: PAGE, ...SIX_MONTHS });
    expect(read.steps.map((step) => [step.lastDay, step.ranking, step.best, step.pageOne])).toEqual([
      ["2026-10-05", 4, 5, 3],
      ["2026-11-15", 3, 2, 2],
    ]);
    const byKeyword = Object.fromEntries(read.searches.map((search) => [search.keyword, [search.before, search.position]]));
    expect(byKeyword).toEqual({ "cupboard handles": [5, 2], "sideboard handles": [14, 14], "drawer handles": [7, null], knobs: [9, null], "brass knobs": [null, 4] });
  });

  test("gives visits for the newest check alone, and only for a search still on the page", async () => {
    const t = harness();
    const s = await seed(t);
    const newest = await asMember(t, s.userId).query(api.sitePageChecks.pageChecks, { siteId: s.ownHold, page: PAGE, ...SIX_MONTHS });
    expect(newest.visitsDay).toBe("2026-11-15");
    expect(newest.searches.find((search) => search.keyword === "cupboard handles")?.traffic).toBe(120);
    expect(newest.searches.find((search) => search.keyword === "drawer handles")?.traffic).toBeNull();
    const october = await asMember(t, s.userId).query(api.sitePageChecks.pageChecks, { siteId: s.ownHold, page: PAGE, from: "2026-10-01", to: "2026-10-31", step: "day" });
    expect(october.steps.map((step) => step.lastDay)).toEqual(["2026-10-05"]);
    expect(october.visitsDay).toBeNull();
    expect(october.searches.every((search) => search.traffic === null)).toBe(true);
  });

  test("counts each tracked website's page-one places on the searches the page had at each check", async () => {
    const t = harness();
    const s = await seed(t);
    const read = await asMember(t, s.userId).query(api.sitePageChecks.pageChecks, { siteId: s.ownHold, page: PAGE, ...SIX_MONTHS });
    expect(read.tracked.map((site) => [site.host, site.steps.map((step) => [step.lastDay, step.pageOne])])).toEqual([
      ["handlestore.com", [["2026-10-05", 2], ["2026-11-15", 1]]],
    ]);
  });

  test("counts only the links still pointing at the page, and their websites", async () => {
    const t = harness();
    const s = await seed(t);
    const read = await asMember(t, s.userId).query(api.sitePageChecks.pageChecks, { siteId: s.ownHold, page: PAGE, ...SIX_MONTHS });
    expect(read.links).toEqual({ live: 2, websites: 2, preparing: false });
  });

  test("counts no links while the copy of every link is still being built", async () => {
    const t = harness();
    const s = await seed(t);
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("siteListCopies").filter((q) => q.eq(q.field("kind"), "links")).collect()) await ctx.db.delete(row._id);
    });
    const read = await asMember(t, s.userId).query(api.sitePageChecks.pageChecks, { siteId: s.ownHold, page: PAGE, ...SIX_MONTHS });
    expect(read.links).toEqual({ live: 0, websites: 0, preparing: true });
  });

  test("refuses a website another company holds", async () => {
    const t = harness();
    const s = await seed(t);
    await expect(asMember(t, s.userId).query(api.sitePageChecks.pageChecks, { siteId: s.otherHold, page: PAGE, ...SIX_MONTHS })).rejects.toThrow();
  });
});
