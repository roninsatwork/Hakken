import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { assembleBody, EMPTY_ANALYTICS, EMPTY_SEARCH, reportDates, reportWeeks, type SeoReportBody } from "./utils/seoReportShape";

/**
 * What Insights' Reports screens read (insights-seo-report-plan-2026-12-07.md, phase 8): a company sees only the
 * reports written for the websites it owns, never another company's and never one still gathering or failed.
 * Insights isn't one of the menu's features until it's switched on, so it's switched on here.
 */
vi.mock("./topicResults", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicResults")>()), insightsOn: async () => true }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

function body(runDay: string, coreUpdates: Id<"googleUpdates">[] = []): SeoReportBody {
  const dates = reportDates(runDay);
  return assembleBody(
    { companyId: "c" as Id<"companies">, companyWebsiteId: "h" as Id<"companyWebsites">, websiteId: "w" as Id<"websites">, host: "ronins.co.uk", dates, weeks: reportWeeks(dates.to) },
    { connected: true, ...EMPTY_SEARCH },
    { connected: true, ...EMPTY_ANALYTICS },
    { aiSearches: false, namedInAi: null, leaderboards: [], aiAnswers: { questions: 0, named: { now: 0, before: null }, mostNamed: null, checks: [] }, rows: [] },
    { clarity: false, siteHealth: { score: null, problems: 0, notIndexed: 0, audits: [] }, reading: null, coreUpdates, rows: [] },
  );
}

async function seed(t: ReturnType<typeof harness>) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const otherId = await ctx.db.insert("companies", { name: "Other", createdAt: now });
    const memberId = await ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "USER", companyId, createdAt: now });
    const strangerId = await ctx.db.insert("users", { name: "Stranger", email: "stranger@test.com", role: "USER", companyId: otherId, createdAt: now });
    const ownedSite = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: now });
    const rivalSite = await ctx.db.insert("websites", { host: "rival.co.uk", displayHost: "rival.co.uk", firstSeenAt: now });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: ownedSite, relationship: "OWNED", locationCode: 2826, createdAt: now });
    const trackedId = await ctx.db.insert("companyWebsites", { companyId, websiteId: rivalSite, relationship: "TRACKED", againstWebsiteId: ownedSite, createdAt: now });
    const updateId = await ctx.db.insert("googleUpdates", {
      titleEn: "November 2026 core update", descriptionEn: "Google's update.", startedOn: "2026-11-10", finishedOn: "2026-11-24", expectedDays: 14,
      url: "https://status.search.google.com/", createdAt: now, updatedAt: now,
    });
    const report = (runDay: string, status: "WRITTEN" | "GATHERING" | "FAILED", writtenAt?: number) => ctx.db.insert("reports", {
      companyId, companyWebsiteId: siteId, kind: "SEO", status, runDay, month: runDay.slice(0, 7), createdAt: now,
      ...(writtenAt ? { writtenAt } : {}), ...(status === "WRITTEN" ? { body: body(runDay, [updateId]) } : {}),
    });
    const november = await report("2026-11-04", "WRITTEN", Date.UTC(2026, 10, 4, 6, 9));
    const december = await report("2026-12-04", "WRITTEN", Date.UTC(2026, 11, 4, 6, 12));
    const gathering = await report("2027-01-04", "GATHERING");
    for (const [at, page] of ["/b/", "/a/"].entries()) {
      await ctx.db.insert("reportRows", { reportId: december, at, row: { part: "pages", page, clicks: 10 - at, before: 5 } });
    }
    await ctx.db.insert("reportRows", { reportId: december, at: 0, row: { part: "keywords", keyword: "shopify", won: true, position: 5, shown: 100 } });
    return { memberId, strangerId, siteId, trackedId, november, december, gathering, updateId };
  });
}

describe("Reports' reads", () => {
  test("list a website's written reports, newest first, and the websites the company owns", async () => {
    const t = harness();
    const { memberId, siteId, november, december } = await seed(t);
    const member = t.withIdentity({ subject: memberId });

    const list = await member.query(api.seoReportReads.listReports, { siteId });
    expect(list.host).toBe("ronins.co.uk");
    expect(list.reports.map((row) => row.reportId)).toEqual([december, november]);
    expect(await member.query(api.seoReportReads.reportWebsites, {})).toEqual([{ siteId, host: "ronins.co.uk", written: true }]);
  });

  test("read a report whole, and one part's rows in the order they open in", async () => {
    const t = harness();
    const { memberId, siteId, december, gathering } = await seed(t);
    const member = t.withIdentity({ subject: memberId });

    const report = await member.query(api.seoReportReads.report, { reportId: december });
    expect(report).toMatchObject({ siteId, host: "ronins.co.uk", kind: "SEO", runDay: "2026-12-04", writtenAt: Date.UTC(2026, 11, 4, 6, 12) });
    expect(report?.body.dates.from).toBe("2026-11-04");
    expect(await member.query(api.seoReportReads.reportPartRows, { reportId: december, part: "pages" })).toEqual({
      rows: [{ part: "pages", page: "/b/", clicks: 10, before: 5 }, { part: "pages", page: "/a/", clicks: 9, before: 5 }],
      cut: false,
    });
    // A report still being gathered isn't shown.
    expect(await member.query(api.seoReportReads.report, { reportId: gathering })).toBeNull();
    // A mistyped or cut address is "not found", never an error (8 December 2026).
    expect(await member.query(api.seoReportReads.report, { reportId: "not-a-report" })).toBeNull();
    expect(await member.query(api.seoReportReads.report, { reportId: siteId })).toBeNull();
  });

  test("never show another company's reports", async () => {
    const t = harness();
    const { strangerId, siteId, december, trackedId } = await seed(t);
    const stranger = t.withIdentity({ subject: strangerId });

    await expect(stranger.query(api.seoReportReads.listReports, { siteId })).rejects.toThrow();
    expect(await stranger.query(api.seoReportReads.report, { reportId: december })).toBeNull();
    expect(await stranger.query(api.seoReportReads.reportPartRows, { reportId: december, part: "pages" })).toEqual({ rows: [], cut: false });
    expect(await stranger.query(api.seoReportReads.reportWebsites, {})).toEqual([]);
    void trackedId;
  });

  test("never list reports for a website the company only tracks", async () => {
    const t = harness();
    const { memberId, trackedId } = await seed(t);
    await expect(t.withIdentity({ subject: memberId }).query(api.seoReportReads.listReports, { siteId: trackedId })).rejects.toThrow();
  });

  test("read the report's Google updates as the Reading room lists them", async () => {
    const t = harness();
    const { memberId, strangerId, december } = await seed(t);
    const updates = await t.withIdentity({ subject: memberId }).query(api.seoReportReads.reportUpdates, { reportId: december, language: "en" });
    expect(updates).toEqual([expect.objectContaining({ title: "November 2026 core update", itemId: null, startedOn: "2026-11-10", finishedOn: "2026-11-24", expectedDays: 14, comingIn: null })]);
    expect(await t.withIdentity({ subject: strangerId }).query(api.seoReportReads.reportUpdates, { reportId: december, language: "en" })).toEqual([]);
  });

  test("show each Google update as it stood when the report was written, not as the Reading room has it now", async () => {
    // The December 2026 core update was only announced when Ronins' report was written (8 December 2026). Once Google
    // starts it, the Reading room's row changes; the report must not.
    const t = harness();
    const { memberId, december, updateId } = await seed(t);
    await t.run(async (ctx) => {
      const saved = await ctx.db.get(december);
      await ctx.db.patch(december, { body: { ...saved!.body!, updateFacts: [{ id: updateId, startedOn: "2026-11-24", finishedOn: null, expectedDays: 14, comingIn: "2026-12" }] } });
    });
    const updates = await t.withIdentity({ subject: memberId }).query(api.seoReportReads.reportUpdates, { reportId: december, language: "en" });
    expect(updates).toEqual([expect.objectContaining({ title: "November 2026 core update", startedOn: "2026-11-24", finishedOn: null, comingIn: "2026-12" })]);
  });

  test("say a table is cut only when its list was longer than what was saved", async () => {
    const t = harness();
    const { memberId, december } = await seed(t);
    const member = t.withIdentity({ subject: memberId });
    expect((await member.query(api.seoReportReads.reportPartRows, { reportId: december, part: "keywords" })).cut).toBe(false);
    await t.run(async (ctx) => {
      const saved = await ctx.db.get(december);
      await ctx.db.patch(december, { body: { ...saved!.body!, cutParts: ["keywords"] } });
    });
    expect(await member.query(api.seoReportReads.reportPartRows, { reportId: december, part: "keywords" })).toEqual({
      rows: [{ part: "keywords", keyword: "shopify", won: true, position: 5, shown: 100 }],
      cut: true,
    });
    expect((await member.query(api.seoReportReads.reportPartRows, { reportId: december, part: "pages" })).cut).toBe(false);
  });
});
