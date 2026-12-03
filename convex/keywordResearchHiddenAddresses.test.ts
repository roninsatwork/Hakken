import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";

/**
 * Google's results with addresses hidden behind Google's redirect links
 * (`isGoogleRedirect`, 2026-12-03). Keyword research asks DataForSEO for the
 * real addresses; results still holding a redirect link are not saved, the
 * older results stay, and the lookup and the run's timeline say why.
 */
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

beforeEach(() => {
  useFixedDay();
  vi.stubEnv("DATAFORSEO_LOGIN", "login");
  vi.stubEnv("DATAFORSEO_PASSWORD", "password");
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

const UK = 2826;
const KEYWORD = "web design agency";
const DAY_MS = 24 * 60 * 60 * 1000;

/** A company, a member signed in to it, its Keyword research agent, and one lookup waiting. */
async function lookingUp(t: Harness): Promise<{ runId: Id<"agentRuns"> }> {
  const userId = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Ronins Agency", createdAt: Date.now() });
    await ctx.db.insert("agents", {
      name: "Keyword research", modelId: "model-test", thinkingMode: false, isActive: true,
      systemKey: "KEYWORD_RESEARCH", createdAt: Date.now(), updatedAt: Date.now(),
    });
    return await ctx.db.insert("users", { name: "Anthony", email: `a-${Math.random()}@test.com`, role: "USER", companyId, createdAt: Date.now() });
  });
  await t.withIdentity({ subject: userId }).mutation(api.keywordResearch.lookUp, { keywords: [KEYWORD], locationCode: UK });
  return { runId: (await t.run(async (ctx) => await ctx.db.query("agentRuns").first()))!._id };
}

/** DataForSEO, answering the overview and its months, and Google's results with the second address hidden. */
function dataForSeo() {
  const months = (count: number) => Array.from({ length: count }, (_, index) => ({ year: 2025, month: (index % 12) + 1, search_volume: 3000 }));
  return vi.fn(async (url: string, init: { body: string }) => {
    const [task] = JSON.parse(init.body) as Array<{ tag: string; keywords?: string[] }>;
    const result = url.includes("keyword_overview")
      ? [{ items: (task.keywords ?? []).map((keyword) => ({ keyword, keyword_info: { search_volume: 3600, monthly_searches: months(12) } })) }]
      : url.includes("historical_search_volume")
        ? [{ items: (task.keywords ?? []).map((keyword) => ({ keyword, keyword_info: { monthly_searches: months(24) } })) }]
        : [{ items: [
          { type: "organic", rank_group: 1, url: "https://madebyshape.co.uk/", domain: "madebyshape.co.uk", title: "Made by Shape" },
          { type: "organic", rank_group: 2, url: "https://google.com/goto?url=CAESXgHEIkXX&gsessionid=abc", domain: "google.com", title: "Ronins" },
        ] }];
    return Response.json({ status_code: 20000, tasks: [{ id: "task", status_code: 20000, cost: 0.01, data: { tag: task.tag }, result }] });
  });
}

const paths = (fetch: ReturnType<typeof dataForSeo>) => fetch.mock.calls.map(([url]) => String(url).replace("https://api.dataforseo.com", ""));

describe("Google's results with addresses hidden", () => {
  test("asks for real addresses; results still holding a redirect link are not saved, and the older results stay", async () => {
    const t = harness();
    // Results bought two months ago: too old to reuse, still what the screens show.
    await t.run(async (ctx) => await ctx.db.insert("researchSerps", {
      keyword: KEYWORD, locationCode: UK, boughtAt: Date.now() - 60 * DAY_MS, sandbox: false,
      results: [{ position: 1, url: "https://ronins.co.uk/", domain: "ronins.co.uk", title: "Ronins" }],
    }));
    const { runId } = await lookingUp(t);
    const fetch = dataForSeo();
    vi.stubGlobal("fetch", fetch);

    await t.action(internal.keywordResearchRun.runKeywordResearchNow, { runId });

    // No top ten's visits are bought on results that were not kept.
    expect(paths(fetch)).toEqual([
      "/v3/dataforseo_labs/google/keyword_overview/live",
      "/v3/dataforseo_labs/google/historical_search_volume/live",
      "/v3/serp/google/organic/live/advanced",
    ]);
    const serpCall = fetch.mock.calls.find(([url]) => String(url).includes("/serp/"))!;
    expect(JSON.parse(serpCall[1].body)[0]).toMatchObject({ keyword: KEYWORD, resolve_goto_urls: true });

    const held = await t.run(async (ctx) => ({
      serps: await ctx.db.query("researchSerps").collect(),
      lookup: await ctx.db.query("keywordLookups").first(),
      steps: await ctx.db.query("agentRunSteps").withIndex("by_run_step", (q) => q.eq("runId", runId)).collect(),
      pulls: await ctx.db.query("seoDataPulls").collect(),
    }));
    expect(held.serps.map((serp) => serp.results.map((result) => result.domain))).toEqual([["ronins.co.uk"]]);
    expect(held.lookup).toMatchObject({ overview: "FAILED", problem: "ADDRESSES_HIDDEN" });
    expect(held.steps.filter((step) => step.status === "FAILED").map((step) => [step.input, step.output])).toEqual([
      ["Google's results, web design agency", "Google hid 1 of 2 page addresses. Nothing was saved, so the older results stay."],
    ]);
    // The call was paid for, and is written down like any other.
    expect(held.pulls.map((pull) => pull.operationId)).toContain("research_google_results");
  });

  test("a part carrying on does not buy again results that came back with addresses hidden", async () => {
    const t = harness();
    const { runId } = await lookingUp(t);
    const fetch = dataForSeo();
    vi.stubGlobal("fetch", fetch);

    await t.action(internal.keywordResearchRun.runKeywordResearchNow, { runId, part: 1, calls: 3, hidden: [{ keyword: KEYWORD, locationCode: UK }] });

    expect(paths(fetch).some((path) => path.includes("/serp/"))).toBe(false);
    const lookup = await t.run(async (ctx) => await ctx.db.query("keywordLookups").first());
    expect(lookup).toMatchObject({ overview: "FAILED", problem: "ADDRESSES_HIDDEN" });
  });
});
