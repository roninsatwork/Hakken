import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { mergePoints } from "./positionHistory";
import { useFixedDay } from "@/src/test/realTime";

/**
 * The Topical Authority detail screens' own reads (`topicPageScreens.ts`; the Topics canvas, signed off on 6 December
 * 2026): your pages across every topic and one of them, a keyword's places at each monthly check, a subtopic's AI
 * Overviews and the keywords two of your pages share. Each reads the newest finished build of one of the company's
 * own websites, and only while Insights is on.
 */

// Insights isn't one of the menu's features until it's back with its screens, so it's switched on here.
const insights = vi.hoisted(() => ({ on: true }));
vi.mock("./topicResults", async (original) => ({ ...(await original<typeof import("./topicResults")>()), insightsOn: async () => insights.on }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const YOU = "ronins.co.uk";
const RIVAL = "lightflows.co.uk";

beforeEach(() => {
  useFixedDay("2026-12-06");
  insights.on = true;
});
afterEach(() => vi.useRealTimers());

async function website(t: Harness, host: string) {
  return await t.run(async (ctx) => await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: Date.now() }));
}

/** A company holding ronins.co.uk, a member of it, and a finished build comparing it with lightflows.co.uk. */
async function seeded(t: Harness) {
  const you = await website(t, YOU);
  const rival = await website(t, RIVAL);
  const held = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: Date.now() });
    const userId = await ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "ADMIN" as const, companyId, createdAt: Date.now() });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: you, relationship: "OWNED", locationCode: UK, createdAt: Date.now() });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId, companyWebsiteId: siteId, websiteId: you, locationCode: UK, month: "2026-11", status: "DONE",
      sites: [{ websiteId: you, host: YOU }, { websiteId: rival, host: RIVAL }], rankedOn: "2026-11-27",
      keywords: 4, topics: 2, groups: 1, brand: 0, unrelated: 0, byPages: 4, byAi: 0, startedAt: Date.now(), finishedAt: Date.now(),
    });
    const figures = (ranked: number) => [{ websiteId: you, host: YOU, ranked, top10: ranked, best: 2, page: "/web-apps/", pages: 1, traffic: 0 }];
    await ctx.db.insert("insightTopics", { buildId, key: "apps", name: "App development", groupKey: "g1", inBusiness: true, from: "PAGES", keywords: 3, volume: 900, sites: figures(2) });
    await ctx.db.insert("insightTopics", { buildId, key: "flights", name: "Cheap flights", groupKey: "g1", inBusiness: false, from: "AI", keywords: 1, volume: 50, sites: figures(1) });
    await ctx.db.insert("insightSubtopics", { buildId, topicKey: "apps", key: "web", name: "Web app development", target: "web app development", keywords: 2, volume: 800, questions: [], mapId: "s1", page: { kind: "OWN", path: "/web-apps/" } });
    const keyword = (word: string, topicKey: string, volume: number, places: { site: number; position: number; page: string }[], subtopicKey?: string) =>
      ctx.db.insert("insightTopicKeywords", { buildId, keyword: word, topicKey, volume, places, ...(subtopicKey ? { subtopicKey } : {}) });
    await keyword("web app development", "apps", 500, [{ site: 0, position: 2, page: "/web-apps/" }, { site: 1, position: 4, page: "/web/" }], "web");
    await keyword("web app agency", "apps", 300, [{ site: 1, position: 1, page: "/web/" }, { site: 0, position: 9, page: "/web-apps" }], "web");
    await keyword("app developers", "apps", 100, [{ site: 0, position: 5, page: "/" }]);
    await keyword("cheap flights to rome", "flights", 50, [{ site: 0, position: 3, page: "/web-apps/" }]);
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: "on_page", family: "On-Page", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "audit", attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now(),
    });
    await ctx.db.insert("siteCrawls", { websiteId: you, pullId, day: "2026-12-02", pagesCrawled: 3, issues: [], createdAt: Date.now() });
    const crawled = (page: string, words: number, clickDepth: number, inboundLinks: number, statusCode = 200) =>
      ctx.db.insert("siteCrawlPages", { websiteId: you, pullId, day: "2026-12-02", url: `https://${YOU}${page}`, page, statusCode, problems: [], words, clickDepth, inboundLinks });
    await crawled("/", 2000, 0, 40);
    await crawled("/web-apps/", 1500, 2, 12);
    await crawled("/about/", 400, 1, 30);
    await crawled("/gone/", 0, 3, 1, 404);
    return { siteId, buildId, userId };
  });
  return { ...held, you, rival, member: t.withIdentity({ subject: held.userId }) };
}

describe("your pages across every topic", () => {
  test("lists the audit's pages, with the topic each ranks in most, its keywords and what the audit found", async () => {
    const t = harness();
    const { siteId, member } = await seeded(t);
    const read = await member.query(api.topicPageScreens.yourTopicPages, { siteId });
    expect(read?.auditDay).toBe("2026-12-02");
    // Every web page the audit found, the one that answered with an error too.
    expect(read?.auditFound).toBe(4);
    const byPage = new Map(read?.pages.map((page) => [page.page, page]));
    // The audit's page that answered with an error is left out; a trailing slash is one page.
    expect([...byPage.keys()].sort()).toEqual(["/", "/about/", "/web-apps/"]);
    // Two keywords in App development. Cheap flights is outside the business, so it's left out.
    expect(byPage.get("/web-apps/")).toMatchObject({ keywords: 2, best: 2, topics: 1, topic: { key: "apps", name: "App development" }, words: 1500, depth: 2, linksIn: 12 });
    // The home page counts like any page, with its topic (8 December 2026: "home in").
    expect(byPage.get("/")).toMatchObject({ keywords: 1, best: 5, topic: { key: "apps", name: "App development" }, depth: 0 });
    expect(byPage.get("/about/")).toMatchObject({ keywords: 0, best: null, topic: null, words: 400 });
  });

  test("one page: every keyword it ranks for, its subtopic and its audit", async () => {
    const t = harness();
    const { siteId, member } = await seeded(t);
    const read = await member.query(api.topicPageScreens.yourTopicPage, { siteId, page: "/web-apps/" });
    expect(read?.rows.map((row) => row.keyword).sort()).toEqual(["web app agency", "web app development"]);
    expect(read?.pageFor).toEqual({ topicKey: "apps", key: "web", name: "Web app development" });
    expect(read?.mainTopic).toEqual({ key: "apps", name: "App development" });
    expect(read?.audit).toEqual({ day: "2026-12-02", words: 1500, depth: 2, linksIn: 12 });
    const none = await member.query(api.topicPageScreens.yourTopicPage, { siteId, page: "/nowhere/" });
    expect(none?.rows).toEqual([]);
    expect(none?.audit).toBeNull();
  });
});

describe("a keyword's places at each check", () => {
  test("one point a month over the 12 to the build's check, from the keyword lists only", async () => {
    const t = harness();
    const { siteId, member, you, rival } = await seeded(t);
    await t.run(async (ctx) => {
      const key = { keyword: "web app development", locationCode: UK };
      await mergePoints(ctx, { ...key, websiteId: you, month: "2026-10" }, [
        { day: "2026-10-03", position: 6, pagePosition: null, url: null, kind: "LIST" },
        { day: "2026-10-27", position: 4, pagePosition: null, url: null, kind: "LIST" },
      ]);
      await mergePoints(ctx, { ...key, websiteId: you, month: "2026-11" }, [{ day: "2026-11-27", position: 2, pagePosition: null, url: null, kind: "LIST" }]);
      // A one-by-one check exists only because some company tracks the search: never read here.
      await mergePoints(ctx, { ...key, websiteId: rival, month: "2026-11" }, [{ day: "2026-11-20", position: 1, pagePosition: null, url: null, kind: "CHECK" }]);
    });
    const read = await member.query(api.topicPageScreens.topicKeywordLines, { siteId, topicKey: "apps", keyword: "web app development" });
    expect(read).toEqual({
      from: "2025-12",
      to: "2026-11",
      lines: [
        { site: 0, points: [{ month: "2026-10", lastDay: "2026-10-27", position: 4 }, { month: "2026-11", lastDay: "2026-11-27", position: 2 }] },
        { site: 1, points: [] },
      ],
    });
    // A keyword of another topic isn't this topic's.
    expect(await member.query(api.topicPageScreens.topicKeywordLines, { siteId, topicKey: "apps", keyword: "cheap flights to rome" })).toBeNull();
  });

  test("a later check that didn't find the keyword says it didn't rank, and each line ends at the check the table counts (8 December 2026)", async () => {
    const t = harness();
    const { siteId, member, you, rival } = await seeded(t);
    await t.run(async (ctx) => {
      const key = { keyword: "web app development", locationCode: UK };
      await mergePoints(ctx, { ...key, websiteId: you, month: "2026-11" }, [{ day: "2026-11-12", position: 28, pagePosition: null, url: null, kind: "LIST" }]);
      await mergePoints(ctx, { ...key, websiteId: rival, month: "2026-11" }, [{ day: "2026-11-27", position: 3, pagePosition: null, url: null, kind: "LIST" }]);
      const build = await ctx.db.query("insightTopicBuilds").first();
      if (build) await ctx.db.patch(build._id, { checkDays: [{ from: "2026-11-27", to: "2026-11-27" }, { from: "2026-11-20", to: "2026-11-20" }] });
      // Each website's keyword list as checked: yours on 12 and 27 November, the rival's on 20 and 27 November.
      const list = async (websiteId: typeof you, day: string) => {
        const pullId = await ctx.db.insert("seoDataPulls", {
          websiteId, operationId: "domain_ranked_keywords_list", family: "DataForSEO Labs", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "list", attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now(),
        });
        await ctx.db.insert("seoWebsiteMetrics", { websiteId, day, operationId: "domain_ranked_keywords_list", pullId, metricsJson: "{}", locationCode: UK, createdAt: Date.now() });
      };
      await list(you, "2026-11-12");
      await list(you, "2026-11-27");
      await list(rival, "2026-11-20");
      await list(rival, "2026-11-27");
    });
    const read = await member.query(api.topicPageScreens.topicKeywordLines, { siteId, topicKey: "apps", keyword: "web app development" });
    expect(read?.lines).toEqual([
      { site: 0, points: [{ month: "2026-11", lastDay: "2026-11-27", position: null }] },
      // The rival's 27 November check came after the one the build counts, so its line ends on 20 November.
      { site: 1, points: [{ month: "2026-11", lastDay: "2026-11-20", position: null }] },
    ]);
  });
});

describe("a subtopic's AI Overviews and the keywords two of your pages share", () => {
  test("counts the Google pages of the build's month that had an AI Overview, and those quoting the website", async () => {
    const t = harness();
    const { siteId, member } = await seeded(t);
    await t.run(async (ctx) => {
      const pullId = await ctx.db.insert("seoDataPulls", {
        operationId: "serp", family: "SERP", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "serp", attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now(),
      });
      const serp = (keyword: string, day: string, overview: boolean, quotes: string[]) => ctx.db.insert("siteSerpPages", {
        keyword, locationCode: UK, day, pullId, resultCount: 0, results: [], features: overview ? ["ai_overview"] : [], aiOverviewDomains: quotes,
        localPackDomains: [], questions: [], related: [], createdAt: Date.now(),
      });
      await serp("web app development", "2026-11-12", true, ["www.ronins.co.uk", RIVAL]);
      await serp("web app agency", "2026-11-12", true, [RIVAL]);
      // Before the build's month, and after it: neither is this month's page.
      await serp("web app agency", "2026-10-01", true, [YOU]);
      await serp("web app agency", "2026-12-03", true, [YOU]);
      const facts = {
        host: YOU, topic: "App development", tracked: [RIVAL], rankedOn: "2026-11-27", searchConsole: { from: "2026-09-05", to: "2026-12-04" }, crawledOn: "2026-12-02", pages: [],
        keywords: [
          { search: "web app development", volume: 500, intent: "BUYING" as const, you: { place: 2, page: "/web-apps/" }, sites: [], sc: null, shared: { top: "/web-apps/", next: "/blog/web-apps/" } },
          { search: "web app agency", volume: 300, intent: "BUYING" as const, you: null, sites: [], sc: null },
        ],
      };
      const buildId = (await ctx.db.query("insightTopicBuilds").first())?._id as Id<"insightTopicBuilds">;
      await ctx.db.insert("insightTopicPlans", { buildId, topicKey: "apps", facts, at: Date.now() });
    });
    expect(await member.query(api.topicPageScreens.subtopicOverviews, { siteId, topicKey: "apps", subtopicKeys: ["web"] })).toEqual({ checked: 2, shown: 2, quoting: 1 });
    expect(await member.query(api.topicPageScreens.topicKeywordShares, { siteId, topicKey: "apps" })).toEqual([{ keyword: "web app development", top: "/web-apps/", next: "/blog/web-apps/" }]);
    expect(await member.query(api.topicPageScreens.topicKeywordShares, { siteId, topicKey: "flights" })).toEqual([]);
  });
});

describe("who may read them", () => {
  test("another company's member reads none, and nobody reads them while Insights is off", async () => {
    const t = harness();
    const { siteId, member } = await seeded(t);
    const stranger = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "Other", createdAt: Date.now() });
      return await ctx.db.insert("users", { name: "Stranger", email: "stranger@test.com", role: "ADMIN" as const, companyId, createdAt: Date.now() });
    });
    await expect(t.withIdentity({ subject: stranger }).query(api.topicPageScreens.yourTopicPages, { siteId })).rejects.toThrow(/not one your company holds/);
    expect(await member.query(api.topicPageScreens.yourTopicPages, { siteId })).not.toBeNull();
    insights.on = false;
    await expect(member.query(api.topicPageScreens.yourTopicPage, { siteId, page: "/web-apps/" })).rejects.toThrow(/switched off/);
  });
});
