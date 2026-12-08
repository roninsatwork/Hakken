import { convexTest } from "convex-test";
import { describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";

/**
 * A measured topic's Questions, AI Overviews and Links screens (`topicSerpScreens.ts`) read Google's pages filed in
 * the build's month and the website's own classifications, for the company's own website only. Insights isn't one of
 * the menu's features until it's switched back on (insights-removal-2026-12-04.md), so it's switched on here.
 */
vi.mock("./topicResults", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicResults")>()), insightsOn: async () => true }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

async function seed(t: ReturnType<typeof harness>) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const otherId = await ctx.db.insert("companies", { name: "Korda", createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host: "ronins.co.uk", displayHost: "ronins.co.uk", firstSeenAt: now });
    const rivalId = await ctx.db.insert("websites", { host: "rival.co.uk", displayHost: "rival.co.uk", firstSeenAt: now });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    const memberId = await ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "USER", companyId, createdAt: now });
    const strangerId = await ctx.db.insert("users", { name: "Stranger", email: "stranger@test.com", role: "USER", companyId: otherId, createdAt: now });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId, companyWebsiteId: siteId, websiteId, locationCode: 2826, month: "2026-12", status: "DONE",
      sites: [{ websiteId, host: "ronins.co.uk" }, { websiteId: rivalId, host: "rival.co.uk" }],
      keywords: 2, topics: 1, groups: 1, brand: 0, unrelated: 0, byPages: 2, byAi: 0, startedAt: now, finishedAt: now,
    });
    await ctx.db.insert("insightTopicPlans", {
      buildId, topicKey: "apps", at: now,
      facts: { host: "ronins.co.uk", topic: "Apps", tracked: ["rival.co.uk"], rankedOn: "2026-11-27", searchConsole: { from: "2026-09-05", to: "2026-12-04" }, crawledOn: "2026-12-02", keywords: [], pages: [] },
      map: { main: "/apps/", subtopics: [{ id: "s1", name: "Hiring app developers", wants: "To hire a firm", keywords: [0, 1], page: { kind: "MAIN", path: "/apps/" }, why: "The main page" }] },
    });
    await ctx.db.insert("insightSubtopics", { buildId, topicKey: "apps", key: "hire", name: "Hiring app developers", target: "app developers", keywords: 2, volume: 1500, questions: ["How much does an app cost?"] });
    await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "app developers", topicKey: "apps", volume: 1000, subtopicKey: "hire" });
    await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "app company", topicKey: "apps", volume: 500, subtopicKey: "hire" });
    await ctx.db.insert("insightTopicParts", {
      buildId, topicKey: "apps", websiteId, host: "ronins.co.uk", coverage: [1, 1], keywords: [1, 2], proof: [0, 0], fresh: [0, 0], ai: [1, 1],
      mainPage: "https://ronins.co.uk/apps/", pages: ["https://ronins.co.uk/apps/", "https://ronins.co.uk/blog/cost/"],
    });
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: "serp_google_organic", family: "SERP", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "serp", attempts: 0, costUsd: 0, sandbox: false, submittedAt: now,
    });
    const page = (keyword: string, day: string, extra: { features?: string[]; aiOverviewDomains?: string[]; aiOverviewPages?: string[]; questions?: string[] }) =>
      ctx.db.insert("siteSerpPages", {
        keyword, locationCode: 2826, day, pullId, resultCount: 100, results: [], features: [], aiOverviewDomains: [], localPackDomains: [], questions: [], related: [], createdAt: now, ...extra,
      });
    await page("app developers", "2026-12-03", { features: ["ai_overview"], aiOverviewDomains: ["www.ronins.co.uk", "clutch.co"], aiOverviewPages: ["ronins.co.uk/apps/", "clutch.co/uk/"], questions: ["How much does an app cost?", "Who builds apps?"] });
    // Last month's page, and next month's, are left out: the build read December's.
    await page("app company", "2026-11-20", { features: ["ai_overview"], aiOverviewDomains: ["rival.co.uk"], questions: ["How much does an app cost?"] });
    await page("app company", "2027-01-02", { features: ["ai_overview"], aiOverviewDomains: ["rival.co.uk"], questions: ["How much does an app cost?"] });
    await page("app company", "2026-12-04", { questions: [" how much does an app cost? "] });
    return { siteId, memberId, strangerId };
  });
}

describe("a measured topic's Google pages", () => {
  test("counts each question under the keywords Google showed it for in the build's month", async () => {
    const t = harness();
    const { siteId, memberId } = await seed(t);
    const member = t.withIdentity({ subject: memberId });
    expect(await member.query(api.topicSerpScreens.topicQuestions, { siteId, topicKey: "apps" })).toEqual([{ question: "How much does an app cost?", subtopicKey: "hire", times: 2, shownFor: "app developers" }]);
    expect(await member.query(api.topicSerpScreens.topicQuestions, { siteId, topicKey: "not-measured" })).toBeNull();
  });

  test("lists the keywords with an AI Overview, whom each quotes and your pages, and the websites quoted most", async () => {
    const t = harness();
    const { siteId, memberId } = await seed(t);
    const overviews = await t.withIdentity({ subject: memberId }).query(api.topicSerpScreens.topicAiOverviews, { siteId, topicKey: "apps" });
    expect(overviews).toEqual({
      checked: 2,
      rows: [{ keyword: "app developers", volume: 1000, subtopicKey: "hire", quotes: ["ronins.co.uk"], yourPages: ["/apps/"] }],
      quoted: [{ host: "clutch.co", count: 1 }, { host: "ronins.co.uk", count: 1 }],
      quotedTotal: 2,
    });
  });

  test("says how many of the topic's keywords have Google's page this month, and when the rest come", async () => {
    const t = harness();
    const { siteId, memberId } = await seed(t);
    const member = t.withIdentity({ subject: memberId });
    // The days Google's pages were looked up, the first and the last, said on the page (8 December 2026).
    expect(await member.query(api.topicSerpScreens.topicGoogleChecked, { siteId, topicKey: "apps" })).toEqual({ checked: 2, keywords: 2, nextCheck: null, days: { from: "2026-12-03", to: "2026-12-04" } });
    // A keyword with no page this month: the rest come with the next check, which this company has no schedule for.
    await t.run(async (ctx) => {
      const build = await ctx.db.query("insightTopicBuilds").first();
      await ctx.db.insert("insightTopicKeywords", { buildId: build!._id, keyword: "app studio", topicKey: "apps", volume: 90, subtopicKey: "hire" });
    });
    expect(await member.query(api.topicSerpScreens.topicGoogleChecked, { siteId, topicKey: "apps" })).toEqual({ checked: 2, keywords: 3, nextCheck: null, days: { from: "2026-12-03", to: "2026-12-04" } });
    expect(await member.query(api.topicSerpScreens.topicGoogleChecked, { siteId, topicKey: "not-measured" })).toBeNull();
  });

  test("names each of your pages' classification, none while the website has none", async () => {
    const t = harness();
    const { siteId, memberId } = await seed(t);
    const member = t.withIdentity({ subject: memberId });
    expect(await member.query(api.topicSerpScreens.topicPageKinds, { siteId, topicKey: "apps" })).toEqual({
      classifications: [],
      pages: [{ page: "https://ronins.co.uk/apps/", classification: null }, { page: "https://ronins.co.uk/blog/cost/", classification: null }],
      readDays: null,
    });
    // The days your pages were read this month, the first and the last (8 December 2026).
    await t.run(async (ctx) => {
      const read = { landedUrl: "", host: "ronins.co.uk", month: "2026-12", words: 100, headings: [], links: [], figures: 0, author: false, dates: [], updated: [], faq: false, text: "" };
      await ctx.db.insert("topicPageReads", { ...read, url: "https://ronins.co.uk/apps/", landedUrl: "https://ronins.co.uk/apps/", status: "READ", readAt: Date.parse("2026-12-05T09:00:00Z") });
      await ctx.db.insert("topicPageReads", { ...read, url: "https://ronins.co.uk/blog/cost/", landedUrl: "https://ronins.co.uk/blog/cost/", status: "READ", readAt: Date.parse("2026-12-02T09:00:00Z") });
    });
    expect((await member.query(api.topicSerpScreens.topicPageKinds, { siteId, topicKey: "apps" }))?.readDays).toEqual({ from: "2026-12-02", to: "2026-12-05" });
  });

  test("refuses another company's website", async () => {
    const t = harness();
    const { siteId, strangerId } = await seed(t);
    await expect(t.withIdentity({ subject: strangerId }).query(api.topicSerpScreens.topicAiOverviews, { siteId, topicKey: "apps" })).rejects.toThrow();
  });
});
