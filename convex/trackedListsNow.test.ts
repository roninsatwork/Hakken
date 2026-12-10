import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import { KEYWORD_LIST_OPERATION_ID } from "./dataForSeoKeywordListOperations";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";

/** The tracked websites' full keyword lists, bought by hand (10 December 2026): only those lists, and never past the price agreed. */
const UK = 2826;

beforeEach(() => useFixedDay("2026-12-10"));
afterEach(() => vi.useRealTimers());

async function shop() {
  const t = convexTest(schema, import.meta.glob("./**/*.*s"));
  const ids = await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Period House Group", createdAt: now });
    await ctx.db.insert("companyDataLimits", { companyId, keywordsPerSite: 10_000, backlinksPerSite: 1_000, updatedAt: now });
    const site = async (host: string) => await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now });
    const [own, other, rival, theirs] = [await site("shop.co.uk"), await site("other.co.uk"), await site("rival.co.uk"), await site("theirs.co.uk")];
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId: own, relationship: "OWNED", createdAt: now });
    await ctx.db.insert("companyWebsites", { companyId, websiteId: other, relationship: "OWNED", createdAt: now });
    await ctx.db.insert("companyWebsites", { companyId, websiteId: rival, relationship: "TRACKED", againstWebsiteId: own, createdAt: now });
    await ctx.db.insert("companyWebsites", { companyId, websiteId: theirs, relationship: "TRACKED", againstWebsiteId: other, createdAt: now });
    // Last month's top 1,000, of a list 2,500 rows long.
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: KEYWORD_LIST_OPERATION_ID, family: "labs", mode: "LIVE", target: "rival.co.uk", websiteId: rival, companyId, taskArgsJson: JSON.stringify({ limit: 1_000, offset: 0, location_code: UK }),
      status: "READY", tag: "last", idempotencyKey: "last", attempts: 1, costUsd: 0.132, sandbox: false, listReach: 0, submittedAt: now - 25 * 86_400_000,
    } as never);
    await ctx.db.insert("seoWebsiteMetrics", {
      websiteId: rival, day: "2026-11-15", operationId: KEYWORD_LIST_OPERATION_ID, pullId, locationCode: UK, createdAt: now,
      metricsJson: JSON.stringify({ listOffset: 0, listLimit: 1_000, listItems: 1_000, returnedKeywords: 950, listTotal: 2_500, rankedKeywords: 2_400 }),
    });
    return { holdId };
  });
  const queued = async () => (await t.run(async (ctx) => await ctx.db.query("seoDataPulls").collect())).filter((pull) => pull.status === "PENDING").map((pull) => [pull.target, pull.operationId, pull.listReach]);
  return { t, ...ids, queued };
}

test("prices the lists without buying, and buys nothing past the most agreed", async () => {
  const { t, holdId, queued } = await shop();
  const priced = await t.mutation(internal.trackedListsNow.buyTrackedLists, { companyWebsiteId: holdId, mostUsd: 5, buy: false });
  expect(priced.lists).toMatchObject([{ host: "rival.co.uk", searches: 2_400, rows: 2_500, requests: 3 }]);
  expect(priced.usd).toBeCloseTo(0.336, 5);
  expect((await t.mutation(internal.trackedListsNow.buyTrackedLists, { companyWebsiteId: holdId, mostUsd: 0.3, buy: true })).queued).toBe(0);
  expect(await queued()).toEqual([]);
});

test("buys only the lists of the websites compared with this one, once", async () => {
  const { t, holdId, queued } = await shop();
  expect((await t.mutation(internal.trackedListsNow.buyTrackedLists, { companyWebsiteId: holdId, mostUsd: 5, buy: true })).queued).toBe(1);
  expect(await queued()).toEqual([["rival.co.uk", KEYWORD_LIST_OPERATION_ID, 10_000]]);
  expect((await t.mutation(internal.trackedListsNow.buyTrackedLists, { companyWebsiteId: holdId, mostUsd: 5, buy: true })).queued).toBe(0);
});
