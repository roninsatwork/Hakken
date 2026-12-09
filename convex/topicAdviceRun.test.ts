import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { finishScheduled } from "@/src/test/finishScheduled";
import { ask } from "./insightsAsk";
import type { TopicFacts, TopicKeyword } from "./utils/topicalAuthority";

/**
 * The monthly build's What to do, a group of topics at a time, and each topic's brief, written when its page is first
 * opened (Anthony, 9 December 2026: the groups are the main topics, each topic is one page). The writer gets only the
 * short list code found and the global wiki's pages, never the Reading room's articles; a line at fault is asked for
 * again on its own; and a group whose figures didn't move keeps last month's What to do, asking nothing. The model's
 * answers and the wiki's reader are stubbed; every check they meet is the real one.
 */
const wiki = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>>, context: "" }));
vi.mock("./insightsAsk", async (importOriginal) => ({ ...(await importOriginal<typeof import("./insightsAsk")>()), ask: vi.fn() }));
vi.mock("./wikiActions", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./wikiActions")>();
  const { internalAction } = await import("./_generated/server");
  const { v } = await import("convex/values");
  return {
    ...actual,
    selectWikiContextForQuery: internalAction({
      args: { companyId: v.optional(v.id("companies")), query: v.string(), includeCustomerPages: v.boolean(), maxChars: v.optional(v.number()), agentId: v.optional(v.id("agents")) },
      handler: async (_ctx, args) => {
        wiki.calls.push(args);
        return { context: wiki.context, pageKeys: wiki.context ? ["topical-authority"] : [] };
      },
    }),
  };
});

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
const asked = vi.mocked(ask);

beforeEach(() => {
  asked.mockReset();
  wiki.calls = [];
  wiki.context = "WIKI PAGE: a topic is covered by one strong page, linked from the pages near it.";
});
afterEach(() => {
  vi.useRealTimers();
});

const keyword = (search: string, volume: number, rest: Partial<TopicKeyword> = {}): TopicKeyword => ({ search, volume, intent: "BUYING", you: null, sites: [], sc: null, ...rest });

const FACTS: TopicFacts = {
  host: "ronins.co.uk",
  topic: "App development",
  tracked: ["lightflows.co.uk", "chilliapple.co.uk"],
  rankedOn: "2026-11-27",
  searchConsole: { from: "2026-09-05", to: "2026-12-04" },
  crawledOn: "2026-12-02",
  keywords: [
    keyword("app development", 2400, { you: { place: 8, page: "/app-development" }, sites: [{ host: "lightflows.co.uk", place: 2, page: "/apps/" }], sc: { shown: 900, position: 7.4, page: "/app-development/" } }),
    keyword("app developers london", 1000, { sites: [{ host: "lightflows.co.uk", place: 1, page: "/apps/" }, { host: "chilliapple.co.uk", place: 3, page: "/london/" }] }),
    keyword("how much does an app cost", 500, { intent: "RESEARCHING", sites: [{ host: "chilliapple.co.uk", place: 1, page: "/blog/app-cost/" }] }),
    keyword("flutter app development", 300, { you: { place: 12, page: "/flutter/" }, sc: { shown: 200, position: 11, page: "/flutter/" } }),
  ],
  pages: [{ page: "/app-development/", words: 1200, depth: 1, linksIn: 40 }, { page: "/flutter/", words: 600, depth: 2, linksIn: 5 }],
};

/** The Reading room article that taught the specialist until 8 December 2026: never sent again. */
const ARTICLE = "READING ROOM ARTICLE: the whole of a long article on topical authority.";

/** A paragraph of five short sentences that passes every check. */
const good = (words: string) => `${words} It helps people find you. Make it short and clear. Then check it each month. Keep it up to date.`;
/** One paragraph that types a figure: the line a mend asks for again. */
const TYPED = "It ranks for 12 keywords today. It helps people find you. Make it short and clear. Then check it each month.";

/** What to do in the group, as the specialist writes it: its one step's paragraph types a figure. */
const GROUP_ANSWER = {
  stand: good("You rank for [[you.ranked]] of the group's keywords, and lightflows.co.uk ranks for [[lightflows.co.uk.ranked]]."),
  steps: [{ topic: "t1", paragraph: TYPED }],
};

const brief = (faulted = false) => ({
  for: "p1",
  steps: ["Open with the answer", "Say what it costs", "Show the work", "End with a call"].map((title, at) => ({ title, paragraphs: [good("Build the page round \"app development\"."), faulted && at === 1 ? TYPED : good("Check it each month.")] })),
});

type Owner = { companyId: Id<"companies">; companyWebsiteId: Id<"companyWebsites">; sites: Array<{ websiteId: Id<"websites">; host: string }> };

/** A company, its website and two tracked websites, the specialist, and a build of December with one group of one topic. */
async function seeded(t: ReturnType<typeof harness>, build: { status: "RUNNING" | "DONE"; startedAt: number; owner?: Owner }) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    let owner = build.owner;
    if (!owner) {
      const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
      const sites = [];
      for (const host of [FACTS.host, ...FACTS.tracked]) sites.push({ websiteId: await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now }), host });
      const companyWebsiteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: sites[0].websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
      await ctx.db.insert("agents", { name: "Insights: Topical Authority specialist", systemKey: "INSIGHTS_TOPICAL_AUTHORITY", modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now });
      await ctx.db.insert("knowledgeArticles", { titleEn: "Topical authority", bodyEn: ARTICLE, status: "PUBLISHED", topic: "TOPICAL_AUTHORITY", publishedAt: now, updatedAt: now });
      owner = { companyId, companyWebsiteId, sites };
    }
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", "INSIGHTS_TOPICAL_AUTHORITY")).first();
    const runId = await ctx.db.insert("agentRuns", { agentId: agent!._id, triggerType: "EVENT", objective: "Build the topics", title: "Topics", status: build.status === "RUNNING" ? "RUNNING" : "SUCCESS", companyId: owner.companyId, startedAt: build.startedAt, updatedAt: build.startedAt });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId: owner.companyId, companyWebsiteId: owner.companyWebsiteId, websiteId: owner.sites[0].websiteId, locationCode: 2826, month: "2026-12", status: build.status, runId,
      sites: owner.sites, keywords: 4, topics: 1, groups: 1, brand: 0, unrelated: 0, byPages: 4, byAi: 0, startedAt: build.startedAt, stage: "ADVISE",
    });
    await ctx.db.insert("insightTopicGroups", { buildId, key: "apps", name: "Apps", topics: 1 });
    const figures = (at: number, ranked: number, top10: number, page: string) => ({ websiteId: owner.sites[at].websiteId, host: owner.sites[at].host, ranked, top10, best: 2, page, pages: 1, traffic: 0 });
    await ctx.db.insert("insightTopics", {
      buildId, key: "app-development", name: FACTS.topic, groupKey: "apps", inBusiness: true, from: "PAGES", keywords: 4, volume: 4200, missing: 2, missingVolume: 1500,
      sites: [figures(0, 2, 1, "/app-development/"), figures(1, 3, 2, "/apps/"), figures(2, 2, 2, "/london/")],
    });
    await ctx.db.insert("insightTopicPlans", { buildId, topicKey: "app-development", facts: FACTS, at: now });
    for (const site of owner.sites) {
      await ctx.db.insert("insightTopicParts", {
        buildId, topicKey: "app-development", websiteId: site.websiteId, host: site.host, keywords: [1, 4], proof: [0, 2], fresh: [2, 2], ai: [0, 1], mainPage: null,
        pages: site.host === "lightflows.co.uk" ? ["https://www.lightflows.co.uk/apps/"] : [],
      });
    }
    return { buildId, owner };
  });
}

const groupRow = async (t: ReturnType<typeof harness>, buildId: Id<"insightTopicBuilds">) =>
  await t.run(async (ctx) => await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", buildId).eq("groupKey", "apps")).first());

const every = (at: number) => asked.mock.calls[at] as unknown as [unknown, unknown, unknown, string, string, string];

describe("What to do in each group, the eye's way", () => {
  test("is written from the short list and the wiki, and only its line at fault is asked for again", async () => {
    const t = harness();
    const { buildId } = await seeded(t, { status: "RUNNING", startedAt: Date.now() });
    asked.mockResolvedValueOnce(GROUP_ANSWER).mockImplementationOnce(async (_ctx, _run, _member, _what, _system, prompt) => {
      const id = /^(L\d+) \([^)]*Step 1\)/m.exec(prompt)?.[1];
      return { lines: [{ id, text: good("It ranks for [[t1.you]] keywords.") }] };
    });
    await t.action(internal.topicAdviceRun.adviseStep, { buildId });

    expect(asked).toHaveBeenCalledTimes(2);
    const [, , , what, system, prompt] = every(0);
    expect(what).toBe("What to do in Apps");
    // The wiki, read with no company, so only the platform's own; never the Reading room's articles.
    expect(wiki.calls).toEqual([expect.objectContaining({ includeCustomerPages: false })]);
    expect(wiki.calls[0]).not.toHaveProperty("companyId");
    expect(system).toContain("WIKI PAGE: a topic is covered");
    expect(system).not.toContain(ARTICLE);
    expect(prompt).not.toContain(ARTICLE);
    // The short list: the group's figures and its one topic, with the page that ranks for it.
    expect(prompt).toContain("The group of topics: Apps.");
    expect(prompt).toContain("t1 App development | its page: /app-development/");
    expect(prompt).toContain("  the tracked website that ranks for the most of its keywords: lightflows.co.uk, with lightflows.co.uk/apps/");
    expect(prompt.length + system.length).toBeLessThan(20_000);

    // The mend: the one line at fault with its faults, never the knowledge or the short list again.
    const [, , , mendWhat, mendSystem, mendPrompt] = every(1);
    expect(mendWhat).toBe("What to do in Apps, lines at fault");
    expect(mendPrompt).toContain("It ranks for 12 keywords today.");
    expect(mendPrompt).toContain("types 12: name each figure by its key.");
    expect(mendPrompt).not.toContain("The group of topics");
    expect(mendSystem).not.toContain("WIKI PAGE");
    expect(mendPrompt.length).toBeLessThan(3_000);

    const saved = await groupRow(t, buildId);
    expect(saved?.faults).toEqual([]);
    expect(saved?.advice?.stand).toMatch(/^You rank for 2 of the group's keywords, and lightflows\.co\.uk ranks for 3\./);
    expect(saved?.advice?.steps).toEqual([expect.objectContaining({ topicKey: "app-development", topic: "App development", page: "/app-development/" })]);
    expect(saved?.advice?.steps[0].paragraph).toMatch(/^It ranks for 2 keywords\./);
    // The last group's What to do ends the build: no brief is written until someone opens it.
    expect((await t.run(async (ctx) => await ctx.db.get(buildId)))?.status).toBe("DONE");
    expect(await t.run(async (ctx) => await ctx.db.query("insightTopicAdvice").collect())).toEqual([]);
  });

  test("the run log says so when the global wiki has nothing on topical authority yet", async () => {
    const t = harness();
    wiki.context = "";
    const { buildId } = await seeded(t, { status: "RUNNING", startedAt: Date.now() });
    asked.mockResolvedValueOnce({ ...GROUP_ANSWER, steps: [{ topic: "t1", paragraph: good("Add to /app-development/.") }] });
    await t.action(internal.topicAdviceRun.adviseStep, { buildId });
    expect(asked).toHaveBeenCalledTimes(1);
    expect(every(0)[4]).not.toContain("platform wiki");
    const lines = await t.run(async (ctx) => (await ctx.db.query("agentRunSteps").collect()).map((step) => `${step.input ?? ""} ${step.output ?? ""}`).join("\n"));
    expect(lines).toContain("The global wiki has no pages on topical authority yet, so it works from its brief alone.");
  });

  test("a group whose figures didn't move keeps last month's What to do, and asks nothing", async () => {
    const t = harness();
    const last = await seeded(t, { status: "RUNNING", startedAt: Date.now() - 30 * 24 * 60 * 60 * 1000 });
    asked.mockResolvedValueOnce({ ...GROUP_ANSWER, steps: [{ topic: "t1", paragraph: good("Add to /app-development/.") }] });
    await t.action(internal.topicAdviceRun.adviseStep, { buildId: last.buildId });
    expect(asked).toHaveBeenCalledTimes(1);
    const { buildId } = await seeded(t, { status: "RUNNING", startedAt: Date.now(), owner: last.owner });
    await t.action(internal.topicAdviceRun.adviseStep, { buildId });
    expect(asked).toHaveBeenCalledTimes(1);
    const saved = await groupRow(t, buildId);
    expect(saved?.carriedFrom).toBe(last.buildId);
    expect(saved?.advice?.steps[0].paragraph).toMatch(/^Add to \/app-development\/\./);
  });
});

describe("a topic's brief, written when its page is first opened", () => {
  test("is one brief for the topic's page, from an outline in one step, and only its lines at fault are asked for again", async () => {
    // The clock is faked so the brief booked on opening runs when the test says, never on its own.
    vi.useFakeTimers();
    const t = harness();
    // The build is done: it ends with the groups' What to do, and a brief is written when it's opened.
    const { buildId, owner: held } = await seeded(t, { status: "DONE", startedAt: Date.now() });
    const siteId = held.companyWebsiteId;
    const KEY = "app-development";
    const owner = { subject: await t.run(async (ctx) => ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "ADMIN" as const, companyId: held.companyId, createdAt: Date.now() })) };
    await t.run(async (ctx) => {
      await ctx.db.insert("topicPageReads", {
        url: "https://www.lightflows.co.uk/apps/", landedUrl: "https://www.lightflows.co.uk/apps/", host: "lightflows.co.uk", month: "2026-12", status: "READ",
        words: 900, headings: [{ level: 1, text: "Apps we build" }, { level: 2, text: "What an app costs" }, { level: 4, text: "Too deep to list" }], links: [], figures: 0, author: false, dates: [], updated: [], faq: false, text: "", readAt: Date.now(),
      });
      const pullId = await ctx.db.insert("seoDataPulls", {
        operationId: "serp_google_organic", family: "SERP", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "serp", attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now(),
      });
      const serp = (search: string, questions: string[]) => ctx.db.insert("siteSerpPages", {
        keyword: search, locationCode: 2826, day: "2026-12-03", pullId, resultCount: 100, results: [], features: [], aiOverviewDomains: [], localPackDomains: [], questions, related: [], createdAt: Date.now(),
      });
      await serp("app development", ["How much does an app cost in the UK?", "How long does an app take?"]);
      await serp("app developers london", ["how much does an app cost in the uk?"]);
    });
    asked.mockResolvedValueOnce({ briefs: [brief(true)] }).mockImplementationOnce(async (_ctx, _run, _member, _what, _system, prompt) => {
      const id = /^(L\d+) \(a paragraph, p1, step 2, paragraph 2\)/m.exec(prompt)?.[1];
      return { lines: [{ id, text: good("It ranks for [[you.ranked]] keywords.") }] };
    });
    // Opened, its brief is asked for; asked again while it's written, nothing more is booked.
    expect(await t.withIdentity(owner).mutation(api.topicBriefAsk.askBrief, { siteId, topicKey: KEY })).toBe("ASKED");
    expect(await t.withIdentity(owner).mutation(api.topicBriefAsk.askBrief, { siteId, topicKey: KEY })).toBe("WRITING");
    expect(await t.withIdentity(owner).mutation(api.topicBriefAsk.askBrief, { siteId, topicKey: "nope" })).toBe("NONE");
    await finishScheduled(t);

    expect(asked).toHaveBeenCalledTimes(2);
    const [, , , what, system, prompt] = every(0);
    expect(what).toBe("the briefs for App development");
    expect(system).toContain("WIKI PAGE");
    expect(system).not.toContain(ARTICLE);
    // The outline: the topic's one page, Google's questions on its keywords and the tracked page's headings.
    expect(prompt).toContain("Brief p1: /app-development/ | the topic's page, which the website has");
    expect(prompt).toContain("  its target keyword: \"app development\". Build the page round it.");
    expect(prompt).toContain("  Google's questions on them:\n    How much does an app cost in the UK?\n    How long does an app take?");
    expect(prompt).toContain("  the headings on lightflows.co.uk/apps/, to learn from and never copy:\n    Apps we build\n    What an app costs");
    expect(prompt).not.toContain("Too deep to list");
    expect(prompt).not.toContain("subtopic");
    expect(prompt.length + system.length).toBeLessThan(20_000);
    const mendPrompt = every(1)[5];
    expect(mendPrompt).toContain("p1, step 2, paragraph 2): It ranks for 12 keywords today.");
    expect(every(1)[4]).not.toContain("WIKI PAGE");

    const saved = await t.run(async (ctx) => await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", buildId).eq("topicKey", KEY)).first());
    expect(saved?.briefs?.map((entry) => [entry.for, entry.path])).toEqual([["p1", "/app-development/"]]);
    expect(saved?.briefsAsked).toEqual([]);
    expect(saved?.briefs?.[0].steps[1].paragraphs[1]).toMatch(/^It ranks for 2 keywords\./);
    expect(await t.withIdentity(owner).mutation(api.topicBriefAsk.askBrief, { siteId, topicKey: KEY })).toBe("WRITTEN");
  });

  test("stays asked for while the AI is too busy, so the page says it's being written and never that it failed", async () => {
    vi.useFakeTimers();
    const t = harness();
    const { buildId } = await seeded(t, { status: "DONE", startedAt: Date.now() });
    const long = Date.now() - 14 * 60 * 1000;
    await t.run(async (ctx) => {
      await ctx.db.insert("insightTopicAdvice", { buildId, topicKey: "app-development", rows: [], briefsAsked: [{ id: "p1", at: long }], at: long });
    });
    asked.mockRejectedValue(new Error('{"error":{"code":429,"message":"Resource exhausted. Please try again later.","status":"RESOURCE_EXHAUSTED"}}'));
    await t.action(internal.topicAdviceRun.writeOpenedBrief, { buildId, topicKey: "app-development" });
    const saved = await t.run(async (ctx) => await ctx.db.query("insightTopicAdvice").first());
    expect(saved?.briefsAsked).toEqual([{ id: "p1", at: expect.any(Number) }]);
    expect(saved!.briefsAsked![0].at).toBeGreaterThan(long);
    expect(saved?.briefs ?? []).toEqual([]);
  });
});
