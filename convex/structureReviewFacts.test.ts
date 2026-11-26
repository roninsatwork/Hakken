import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { RECENT, YEAR, seed, seedLists, type LandingPacker } from "@/src/test/structureReviewSeed";
import { packList } from "./googleAnalyticsLists";
import { LANDING_KEY } from "./structureReviewReads";

const LANDING: LandingPacker = { key: LANDING_KEY, pack: (rows, events) => packList("landing", rows, events) };

/**
 * The site structure review's facts read end to end from what the sections saved (site-structure-review-plan-2026-11-26.md
 * phase 1): Search Console's year and last 3 months, Analytics' year of landing pages, the website's Classifications,
 * and Page decisions' verdicts, each read a part at a time and worked out by the shared rules.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

describe("the review's facts from what the sections saved", () => {
  test("reads every list a part at a time and works out the review", async () => {
    const t = harness();
    const { holdId } = await seed(t);
    await seedLists(t, holdId, LANDING);
    const result = await t.action(internal.structureReviewFacts.factsOf, { holdId });
    if ("missing" in result) throw new Error(`missing ${result.missing}`);
    const { facts, host } = result;
    expect(host).toBe("www.shop.test");
    expect(facts.span).toEqual(YEAR);
    expect(facts.recent).toEqual(RECENT.NOW);
    expect(facts.analytics).toEqual(YEAR);
    expect(facts.saleWord).toBe("SALES");
    expect(facts.totals).toMatchObject({ clicks: 1_685, shared: 2, sales: 30, worth: 649_700, visits: 5_400 });
    expect(facts.sections.map((section) => section.name)).toEqual(["Door handles", "Blog"]);
    const rose = facts.pages.find((page) => page.path === "/door-handles/on-a-rose")!;
    expect(rose).toMatchObject({ name: "Door handles on a rose", section: facts.sections[0].id, recent: 50, before: 20, sales: 24, worth: 609_700 });
    expect(facts.blog).toMatchObject({ posts: 2, sales: 6 });
    expect(facts.filters.pages).toBe(1);
  });

  test("says what's missing for a website without Search Console", async () => {
    const t = harness();
    const { holdId } = await seed(t);
    await t.run(async (ctx) => {
      const link = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.patch(link!._id, { status: "DISCONNECTED" } as never);
    });
    expect(await t.action(internal.structureReviewFacts.factsOf, { holdId })).toEqual({ missing: "NO_SEARCH_CONSOLE" });
  });

  test("says the lists aren't built yet when Search Console has saved none", async () => {
    const t = harness();
    const { holdId } = await seed(t);
    expect(await t.action(internal.structureReviewFacts.factsOf, { holdId })).toEqual({ missing: "NOT_BUILT" });
  });
});
