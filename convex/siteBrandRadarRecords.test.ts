import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";
import { packColumn } from "./utils/packedColumns";

/**
 * A page AI cites and one of your searches, Brand radar's two new pages in Generative Search
 * (brand-radar-generative-search-plan-2026-11-26.md, step 4): read from what's saved, the monthly readings and the
 * newest Google check, for the company's own list only.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

beforeEach(() => useFixedDay("2026-11-03"));
afterEach(() => vi.useRealTimers());

const RIVAL_PAGE = "https://www.wolseyhall.example/";

async function seed() {
  const t = harness();
  const ids = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "College", createdAt: Date.now() });
    const otherCompany = await ctx.db.insert("companies", { name: "Other", createdAt: Date.now() });
    const userId = await ctx.db.insert("users", { name: "Member", email: "m@college.test", role: "ADMIN" as const, companyId, createdAt: Date.now() });
    const site = (host: string) => ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: Date.now() });
    const own = await site("college.example");
    const rival = await site("wolseyhall.example");
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId: own, relationship: "OWNED", locationCode: 2826, createdAt: Date.now() });
    await ctx.db.insert("companyWebsites", { companyId, websiteId: rival, relationship: "TRACKED", againstWebsiteId: own, locationCode: 2826, createdAt: Date.now() });
    const otherHold = await ctx.db.insert("companyWebsites", { companyId: otherCompany, websiteId: own, relationship: "OWNED", locationCode: 2826, createdAt: Date.now() });

    const pullId = await ctx.db.insert("seoDataPulls", { operationId: "radar_mentions", family: "AI Optimization", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "r", attempts: 0, costUsd: 0.25, sandbox: false, submittedAt: Date.now() });
    const reading = (websiteId: Id<"websites">, questions: Array<{ question: string; volume: number; firstAt?: number; pages: string[] }>) => {
      const pages = [...new Set(questions.flatMap((entry) => entry.pages))];
      const starts: number[] = [];
      const sourceOf: number[] = [];
      for (const entry of questions) {
        starts.push(sourceOf.length);
        sourceOf.push(...entry.pages.map((url) => pages.indexOf(url)));
      }
      return ctx.db.insert("brandRadarQuestionParts", {
        websiteId, locationCode: 2826, month: "2026-10", total: questions.length,
        questions: questions.map((entry) => entry.question), volumes: packColumn(questions.map((entry) => entry.volume)),
        firstAt: packColumn(questions.map((entry) => entry.firstAt)), pages, starts: packColumn(starts), sourceOf: packColumn(sourceOf), pullId, updatedAt: Date.now(),
      });
    };
    await reading(own, [{ question: "home schooling uk online", volume: 260, firstAt: 30, pages: [RIVAL_PAGE, "https://college.example/home-educators/"] }]);
    await reading(rival, [
      { question: "uk homeschooling", volume: 8100, firstAt: 5, pages: [RIVAL_PAGE] },
      { question: "home schooling uk online", volume: 260, firstAt: 10, pages: [RIVAL_PAGE] },
      { question: "online school uk", volume: 4400, firstAt: 2, pages: ["https://elsewhere.example/"] },
    ]);

    // One tracked search, checked twice, its AI Overview at each check, and Google's results at the newest.
    await ctx.db.insert("websiteKeywords", { websiteId: own, companyWebsiteId: holdId, keyword: "home schooling uk online", isActive: true, createdAt: Date.now() });
    await ctx.db.insert("websiteSearchStats", { websiteId: own, keyword: "home schooling uk online", locationCode: 2826, firstCheckedDay: "2026-10-20", lastCheckedDay: "2026-11-02", lastPosition: 4, previousCheckedDay: "2026-10-20", previousPosition: 6, everRanked: true, updatedAt: Date.now() });
    const serpPull = await ctx.db.insert("seoDataPulls", { operationId: "serp_google_organic", family: "SERP", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "s", attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now() });
    await ctx.db.insert("serpOverviews", { keyword: "home schooling uk online", locationCode: 2826, day: "2026-10-20", pullId: serpPull, overview: true, domains: ["gov.example", "videos.example"] });
    await ctx.db.insert("serpOverviews", { keyword: "home schooling uk online", locationCode: 2826, day: "2026-11-02", pullId: serpPull, overview: true, domains: ["gov.example", "www.wolseyhall.example", "www.college.example", "videos.example"] });
    await ctx.db.insert("siteSerpPages", {
      keyword: "home schooling uk online", locationCode: 2826, day: "2026-11-02", pullId: serpPull, resultCount: 1_000,
      results: [{ position: 1, domain: "www.scope.example", url: "https://www.scope.example/a" }, { position: 2, domain: "wolseyhall.example", url: RIVAL_PAGE }, { position: 4, domain: "www.college.example", url: "https://www.college.example/home-educators/" }],
      features: ["ai_overview"], aiOverviewDomains: [], localPackDomains: [], questions: [], related: [], createdAt: Date.now(),
    });
    return { userId, holdId, otherHold };
  });
  return { t, as: t.withIdentity({ subject: ids.userId }), ...ids };
}

describe("a page AI cites", () => {
  test("its questions from your reading and your rivals', each once, where it named you and your page cited beside it", async () => {
    const { as, holdId } = await seed();
    const page = await as.query(api.siteBrandRadarRecords.pageDetail, { siteId: holdId, url: RIVAL_PAGE });
    expect(page).toMatchObject({ host: "wolseyhall.example", kind: "RIVAL", found: true, month: "2026-10", times: 3 });
    expect(page.questions).toEqual(expect.arrayContaining([
      { question: "uk homeschooling", volume: 8100, you: null, yourPage: null },
      { question: "home schooling uk online", volume: 260, you: 2, yourPage: "/home-educators/" },
    ]));
    expect(page.questions.map((row) => row.question)).not.toContain("online school uk");
  });

  test("a page no AI Overview cited is not found", async () => {
    const { as, holdId } = await seed();
    const page = await as.query(api.siteBrandRadarRecords.pageDetail, { siteId: holdId, url: "https://nowhere.example/" });
    expect(page).toMatchObject({ found: false, times: 0, questions: [] });
  });
});

describe("one of your searches", () => {
  test("your place at the newest check and the one before, every website its AI Overview cites, yours first, and Google's results", async () => {
    const { as, holdId } = await seed();
    const search = await as.query(api.siteBrandRadarRecords.searchDetail, { siteId: holdId, keyword: "home schooling uk online" });
    expect(search).toMatchObject({ found: true, place: 4, checked: "2026-11-02", placeBefore: 6, checkedBefore: "2026-10-20", overview: true });
    expect(search.cites).toEqual(["college.example", "gov.example", "wolseyhall.example", "videos.example"]);
    expect(search.citedBefore).toEqual(["gov.example", "videos.example"]);
    expect(search.rivals).toEqual(["wolseyhall.example"]);
    expect(search.results.map((row) => [row.position, row.domain, row.isYou])).toEqual([[1, "scope.example", false], [2, "wolseyhall.example", false], [4, "college.example", true]]);
  });

  test("a search that isn't on the company's own list answers as not found", async () => {
    const { as, holdId } = await seed();
    const search = await as.query(api.siteBrandRadarRecords.searchDetail, { siteId: holdId, keyword: "something nobody tracks" });
    expect(search).toMatchObject({ found: false, results: [], cites: [] });
  });

  test("another company's website can't be read", async () => {
    const { as, otherHold } = await seed();
    await expect(as.query(api.siteBrandRadarRecords.searchDetail, { siteId: otherHold, keyword: "home schooling uk online" })).rejects.toThrow();
  });
});
