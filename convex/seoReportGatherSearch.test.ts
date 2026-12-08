import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";

/**
 * The SEO Report's Search Console reads (R14: never Google): the connection's newest day, the day totals, Volatility
 * day by day as its screen reads the charts' days, and the pages tracked. Each held to the company's own website.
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
  return { t, ...await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const otherCompanyId = await ctx.db.insert("companies", { name: "Other", createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    await ctx.db.insert("searchConsoleConnections", {
      companyId, companyWebsiteId: siteId, websiteId, status: "CONNECTED", property: "sc-domain:acme-shop.test", dataProperty: "sc-domain:acme-shop.test",
      newestDay: NEWEST, oldestDay: "2026-06-29", createdAt: 1, updatedAt: 1,
    });
    for (const day of ["2026-09-25", NEWEST]) {
      await ctx.db.insert("searchConsoleDays", { companyWebsiteId: siteId, searchType: "web", day, clicks: 12, impressions: 400, ctr: 0.03, position: 6.5, fetchedAt: 1 });
    }
    await ctx.db.insert("searchConsoleWeeks", {
      companyWebsiteId: siteId, searchType: "web", grain: "DAY", week: "2026-09-25", days: 1, top3: 1, top10: 0, top20: 0, rest: 0, brandClicks: 0, otherClicks: 0,
      volatility: 4, volatilityUp: 3, volatilityDown: 1, volatilityKeywords: 40, builtAt: 1,
    });
    await ctx.db.insert("searchConsoleTracked", { companyWebsiteId: siteId, kind: "page", key: "https://acme-shop.test/boots", createdAt: 1 });
    await ctx.db.insert("searchConsoleTracked", { companyWebsiteId: siteId, kind: "query", key: "boots", createdAt: 1 });
    return { companyId, otherCompanyId, siteId };
  }) };
}

describe("the SEO Report's Search Console reads", () => {
  test("the newest day, the day totals and the pages tracked", async () => {
    const { t, siteId } = await setup();
    expect(await t.query(internal.seoReportGatherSearch.searchTarget, { companyWebsiteId: siteId })).toEqual({ newestDay: NEWEST, oldestDay: "2026-06-29" });
    expect(await t.query(internal.seoReportGatherSearch.searchDays, { companyWebsiteId: siteId, from: "2026-09-01", to: NEWEST })).toEqual([
      { day: "2026-09-25", clicks: 12, impressions: 400, position: 6.5 },
      { day: NEWEST, clicks: 12, impressions: 400, position: 6.5 },
    ]);
    expect(await t.query(internal.seoReportGatherSearch.trackedPages, { companyWebsiteId: siteId })).toEqual(["https://acme-shop.test/boots"]);
  });

  test("Volatility day by day, as its screen reads it; another company's read of the website throws", async () => {
    const { t, companyId, otherCompanyId, siteId } = await setup();
    const days = await t.query(internal.seoReportGatherSearch.volatilityDays, { companyId, companyWebsiteId: siteId, from: "2026-09-24", to: NEWEST });
    expect(days).toEqual([
      { day: "2026-09-24", score: null, up: null, down: null },
      { day: "2026-09-25", score: 4, up: 3, down: 1 },
      { day: NEWEST, score: null, up: null, down: null },
    ]);
    await expect(t.query(internal.seoReportGatherSearch.volatilityDays, { companyId: otherCompanyId, companyWebsiteId: siteId, from: "2026-09-24", to: NEWEST })).rejects.toThrow();
  });
});
