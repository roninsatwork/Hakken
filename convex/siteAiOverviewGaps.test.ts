import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";

/**
 * AI Overview gaps, in Generative Search since 26 November 2026
 * (brand-radar-generative-search-plan-2026-11-26.md, step 3): the place is the
 * newest check's, never the estimate, and every website the AI Overview cites
 * is kept. On nec.ac.uk the estimate said 2nd for "gcse courses" when the
 * check on 2 November found 88th, and the first 3 websites left out a rival.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

beforeEach(() => useFixedDay("2026-11-03"));
afterEach(() => vi.useRealTimers());

const CITED = ["nationalcollege.ac.uk", "oxbridgehomelearning.uk", "clutch.co", "wolseyhalloxford.org.uk", "nec.ac.uk", "bbc.co.uk"];

async function seed(found: number | undefined) {
  const t = harness();
  const ids = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "NEC", createdAt: Date.now() });
    const userId = await ctx.db.insert("users", { name: "Member", email: "m@nec.test", role: "ADMIN" as const, companyId, createdAt: Date.now() });
    const websiteId = await ctx.db.insert("websites", { host: "nec.ac.uk", displayHost: "nec.ac.uk", firstSeenAt: Date.now() });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: Date.now() });
    await ctx.db.insert("websiteKeywords", { websiteId, companyWebsiteId: holdId, keyword: "gcse courses", isActive: true, createdAt: Date.now() });
    await ctx.db.insert("siteKeywordRanks", {
      websiteId, locationCode: 2826, keyword: "gcse courses", position: 2, band: "p01_03", page: "/gcse/", volume: 2_900, volumeKnown: true,
      intent: "BUYING", status: "SAME", change: 0, day: "2026-11-02", firstSeenDay: "2026-01-01", trend: [],
    } as never);
    await ctx.db.insert("websiteSearchStats", {
      websiteId, keyword: "gcse courses", locationCode: 2826, firstCheckedDay: "2026-10-20", lastCheckedDay: "2026-11-02",
      ...(found === undefined ? {} : { lastPosition: found }), everRanked: true, updatedAt: Date.now(),
    });
    const pullId = await ctx.db.insert("seoDataPulls", { operationId: "serp_google_organic", family: "SERP", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "s", attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now() });
    await ctx.db.insert("serpOverviews", { keyword: "gcse courses", locationCode: 2826, day: "2026-11-02", pullId, overview: true, domains: CITED.map((host) => `www.${host}`) });
    return { userId, holdId };
  });
  return { as: t.withIdentity({ subject: ids.userId }), siteId: ids.holdId };
}

describe("AI Overview gaps", () => {
  test("a search's place is the newest check's, not the estimate", async () => {
    const { as, siteId } = await seed(88);
    const gaps = await as.query(api.siteAiOverviewGaps.overviewGaps, { siteId });
    expect(gaps.rows[0]).toMatchObject({ keyword: "gcse courses", position: 88, checked: "2026-11-02" });
  });

  test("a search the newest check didn't find in the top 100 has no place", async () => {
    const { as, siteId } = await seed(undefined);
    const gaps = await as.query(api.siteAiOverviewGaps.overviewGaps, { siteId });
    expect(gaps.rows[0]).toMatchObject({ position: null, checked: "2026-11-02" });
  });

  test("every website the AI Overview cites is kept, yours first", async () => {
    const { as, siteId } = await seed(88);
    const gaps = await as.query(api.siteAiOverviewGaps.overviewGaps, { siteId });
    expect(gaps.rows[0]?.quotesYou).toBe(true);
    expect(gaps.rows[0]?.quotes).toEqual(["nec.ac.uk", ...CITED.filter((host) => host !== "nec.ac.uk")]);
  });
});
