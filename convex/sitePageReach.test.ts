import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { keepPageLinks } from "@/src/test/pageLinkFixtures";
import { useFixedDay } from "@/src/test/realTime";

/**
 * How easy a page is to get to, as Site audit and Insights show it (internal-links-build-plan-2026-12-19.md): one set of
 * figures, read only by the company that owns the website.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

beforeEach(() => useFixedDay("2026-12-19"));
afterEach(() => void vi.useRealTimers());

async function seed(t: Harness, { links = true } = {}) {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: 1 });
    const userId = await ctx.db.insert("users", { name: "Admin", email: "admin@ronins.test", role: "ADMIN", companyId, createdAt: 1 });
    const strangerCompany = await ctx.db.insert("companies", { name: "Stranger", createdAt: 1 });
    const strangerId = await ctx.db.insert("users", { name: "Stranger", email: "x@stranger.test", role: "ADMIN", companyId: strangerCompany, createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "ronins.test", displayHost: "ronins.test", firstSeenAt: 1 });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: 1 });
    // home → services → apps → team, blog → apps, and contact only in the menu.
    if (links) {
      await keepPageLinks(ctx, websiteId, [
        { page: "/", depth: 0, to: { "/services/": "What we do" } },
        { page: "/services/", depth: 1, to: { "/apps/": "mobile apps" } },
        { page: "/blog/", depth: 1, to: { "/apps/": "apps" } },
        { page: "/apps/", depth: 2, to: { "/team/": "our team" } },
        { page: "/team/", depth: 3 },
        { page: "/contact/", depth: 1 },
      ]);
    }
    return { companyId, websiteId, siteId, user: userId, stranger: strangerId };
  });
}
const off = async (t: Harness, companyId: Id<"companies">, featuresOff: string[]) =>
  await t.run(async (ctx) => {
    const held = await ctx.db.query("featureSwitches").first();
    if (held) await ctx.db.patch(held._id, { featuresOff: featuresOff as never });
    else await ctx.db.insert("featureSwitches", { companyId, featuresOff: featuresOff as never, updatedAt: 1 });
  });

describe("a page's harmonic centrality", () => {
  test("its place, links, click depth and every page round it by clicks, the same on Site audit and in Insights", async () => {
    const t = harness();
    const { siteId, user } = await seed(t);
    const member = t.withIdentity({ subject: user });
    const audit = await member.query(api.sitePageReach.pageReach, { siteId, page: "/apps/" });
    expect(audit).toMatchObject({ state: "READY", shown: { pages: 6, read: 6, day: "2026-12-19" }, page: { page: "/apps/", links: 2, depth: 2, clicks: [2, 1, 0, 0], menuOnly: 2, noLinks: null }, nearCut: null });
    expect(audit?.near).toEqual([{ page: "/blog/", clicks: 1, words: "apps" }, { page: "/services/", clicks: 1, words: "mobile apps" }, { page: "/", clicks: 2, words: null }]);
    // With or without its closing slash it's one page, and Insights reads the same figures.
    expect(await member.query(api.insightsCentrality.pageCentrality, { siteId, page: "/apps" })).toEqual(audit);
    expect((await member.query(api.sitePageReach.pageReach, { siteId, page: "/nowhere/" }))).toMatchObject({ state: "READY", page: null, near: [] });
  });

  test("the pages linking to it, easiest to get to first, with the words they link with", async () => {
    const t = harness();
    const { siteId, user } = await seed(t);
    const member = t.withIdentity({ subject: user });
    const linkers = await member.query(api.sitePageReach.pageLinkers, { siteId, page: "/apps/" });
    expect(linkers.map((row) => [row.page, row.words, row.depth])).toEqual([["/services/", "mobile apps", 1], ["/blog/", "apps", 1]]);
    expect(await member.query(api.insightsCentrality.pageCentralityLinkers, { siteId, page: "/apps/" })).toEqual(linkers);
    expect(await member.query(api.sitePageReach.pageLinkers, { siteId, page: "/contact/" })).toEqual([]);
  });

  test("says what's missing before a first read, and Site audit has no such part for a company without Insights", async () => {
    const t = harness();
    const { siteId, companyId, user } = await seed(t, { links: false });
    const member = t.withIdentity({ subject: user });
    expect(await member.query(api.sitePageReach.pageReach, { siteId, page: "/" })).toMatchObject({ state: "NONE", shown: null });
    expect(await member.query(api.insightsCentrality.centralityPages, { siteId })).toMatchObject({ state: "NONE", pages: [], audit: null });
    await off(t, companyId, ["insights"]);
    expect(await member.query(api.sitePageReach.pageReach, { siteId, page: "/" })).toBeNull();
  });

  test("is refused to a stranger, refused in Insights when it's switched off, and empty there without Visibility", async () => {
    const t = harness();
    const { siteId, companyId, user, stranger } = await seed(t);
    const outsider = t.withIdentity({ subject: stranger });
    await expect(outsider.query(api.sitePageReach.pageReach, { siteId, page: "/" })).rejects.toThrow("not one your company holds");
    await expect(outsider.query(api.insightsCentrality.centralityPages, { siteId })).rejects.toThrow("not one your company holds");
    const member = t.withIdentity({ subject: user });
    await off(t, companyId, ["visibility"]);
    expect(await member.query(api.insightsCentrality.pageCentrality, { siteId, page: "/" })).toBeNull();
    expect(await member.query(api.insightsCentrality.centralityPages, { siteId })).toMatchObject({ state: "OFF", pages: [] });
    await off(t, companyId, ["insights"]);
    await expect(member.query(api.insightsCentrality.centralityPages, { siteId })).rejects.toThrow("Insights is switched off");
  });
});

describe("whose figures they are", () => {
  test("a company that only tracks the website reads none of them, though another company here owns it", async () => {
    const t = harness();
    const { websiteId, stranger } = await seed(t);
    const tracked = await t.run(async (ctx) => {
      const companyId = (await ctx.db.get(stranger))!.companyId!;
      return await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "TRACKED", locationCode: 2826, createdAt: 1 });
    });
    const rival = t.withIdentity({ subject: stranger });
    expect(await rival.query(api.sitePageReach.pageReach, { siteId: tracked, page: "/apps/" })).toBeNull();
    expect(await rival.query(api.sitePageReach.pageLinkers, { siteId: tracked, page: "/apps/" })).toEqual([]);
    await expect(rival.query(api.insightsCentrality.centralityPages, { siteId: tracked })).rejects.toThrow("isn't one your company owns");
  });
});

describe("every page of a website", () => {
  test("each with its place, links, clicks from home and the page nearer home", async () => {
    const t = harness();
    const { siteId, user } = await seed(t);
    const read = await t.withIdentity({ subject: user }).query(api.insightsCentrality.centralityPages, { siteId });
    expect(read.pages).toHaveLength(6);
    expect(read.pages.find((page) => page.page === "/apps/")).toMatchObject({ key: "/apps", links: 2, depth: 2, noLinks: null });
    expect(read.pages.find((page) => page.page === "/contact/")).toMatchObject({ links: 0, noLinks: "MENU" });
    expect(await t.withIdentity({ subject: user }).query(api.insightsCentrality.centralityFigures, { siteId })).toBeNull();
  });
});
