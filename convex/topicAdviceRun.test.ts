import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { ask } from "./insightsAsk";
import { askPages, askSearches, askTexts, prepareStepJudge } from "./topicStepJudge";
import { fetchPage } from "./webScrapeActions";
import { WHOLE_WEBSITE } from "./utils/topicCounts";

/**
 * The monthly build's What to do, worded from the pages themselves (Anthony, 10 December 2026: "Yes", to building Ronins'
 * steps into the monthly update). Jev, the page reader and the specialist are stubbed; everything between them is the real code.
 */
const wiki = vi.hoisted(() => ({ calls: [] as Array<Record<string, unknown>> }));
vi.mock("./insightsAsk", async (importOriginal) => ({ ...(await importOriginal<typeof import("./insightsAsk")>()), ask: vi.fn() }));
vi.mock("./webScrapeActions", async (importOriginal) => ({ ...(await importOriginal<typeof import("./webScrapeActions")>()), fetchPage: vi.fn() }));
vi.mock("./topicStepJudge", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicStepJudge")>()), prepareStepJudge: vi.fn(), askPages: vi.fn(), askSearches: vi.fn(), askTexts: vi.fn() }));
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
        return { context: "WIKI PAGE: a page says its price.", pageKeys: ["topical-authority"] };
      },
    }),
  };
});

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const [asked, fetched, pages, searches, texts, prepared] = [vi.mocked(ask), vi.mocked(fetchPage), vi.mocked(askPages), vi.mocked(askSearches), vi.mocked(askTexts), vi.mocked(prepareStepJudge)];

const OURS = "/app-development/";
const THEIRS = "/apps/";
const check = (key: string, say: string) => ({ key, asks: `Does \`text\` show ${key}?`, counts: "It counts however it's worded.", say });
const LIST = { checks: [check("says-price", "Share your prices."), check("says-time", "Say how long the work takes."), check("says-steps", "Share the steps you take."), check("says-who", "Say who does the work.")] };
const jev = (mode: "ACT" | "OFF") => ({
  modes: { "insights.topic-page": mode, "insights.topic-search": mode, "insights.page-check": mode },
  ...(mode === "ACT" ? { model: { modelId: "m1", providerKey: "typesafe", providerModelId: "jev", source: "default" } as never } : {}),
});
const page = (words: string) => ({ status: "success" as const, markdown: `${words} ${"We make apps for people who run a business. ".repeat(20)}`, metadata: { statusCode: 200 }, structuredData: [] }) as never;

beforeEach(() => {
  wiki.calls = [];
  vi.stubEnv("FIRECRAWL_API_KEY", "test");
  for (const mock of [asked, fetched, pages, searches, texts, prepared]) mock.mockReset();
  prepared.mockResolvedValue(jev("ACT"));
  asked.mockResolvedValue(LIST);
  fetched.mockImplementation(async ({ url }) => page(url));
  pages.mockImplementation(async (_ctx, _run, _prepared, asks) => asks.map(({ key }) => ({ key, said: { choice: OURS, sure: true, likely: [{ choice: OURS, value: 0.97 }] } })));
  searches.mockImplementation(async (_ctx, _run, _prepared, asks) => asks.map(({ key }) => ({ key, likely: 0.95 })));
  // The tracked website's page has everything. Ours has all but its prices.
  texts.mockImplementation(async (_ctx, _run, _prepared, checks, asks) => asks.map(({ key, search }) => ({
    key, yes: search !== undefined ? { offers: 0.95 } : Object.fromEntries(checks.map((each) => [each.key, key.startsWith("ronins") && each.key === "says-price" ? 0.02 : 0.97])),
  })));
});
afterEach(() => {
  vi.useRealTimers();
});

/** A company, its website and one tracked website, the specialist, and a running build with one group of one topic. */
async function seeded(t: Harness) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const sites: Array<{ websiteId: Id<"websites">; host: string }> = [];
    for (const host of ["ronins.co.uk", "lightflows.co.uk"]) sites.push({ websiteId: await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now }), host });
    const companyWebsiteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: sites[0].websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    const agentId = await ctx.db.insert("agents", { name: "Insights: Topical Authority specialist", systemKey: "INSIGHTS_TOPICAL_AUTHORITY", modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now });
    const runId = await ctx.db.insert("agentRuns", { agentId, triggerType: "EVENT", objective: "Build the topics", title: "Topics", status: "RUNNING", companyId, startedAt: now, updatedAt: now });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId, companyWebsiteId, websiteId: sites[0].websiteId, locationCode: 2826, month: "2026-12", status: "RUNNING", runId,
      sites, keywords: 2, topics: 1, groups: 1, brand: 0, unrelated: 0, byPages: 2, byAi: 0, startedAt: now, stage: "ADVISE",
    });
    await ctx.db.insert("insightTopicGroups", { buildId, key: "apps", name: "Apps", topics: 1 });
    const figures = (at: number, ranked: number, top3: number, address: string) => ({ websiteId: sites[at].websiteId, host: sites[at].host, ranked, top10: top3, top3, best: 2, page: address, pages: 1, traffic: 0 });
    await ctx.db.insert("insightTopics", {
      buildId, key: "app-development", name: "App development", groupKey: "apps", inBusiness: true, from: "PAGES", keywords: 2, volume: 3400, missing: 1, missingVolume: 1000, fit: "SELLS",
      own: { pages: [{ page: OURS, title: "App Development", same: true }], products: 0, mayBeNew: false },
      sites: [figures(0, 1, 0, OURS), figures(1, 2, 2, THEIRS)],
    });
    await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "app development", topicKey: "app-development", volume: 2400, places: [{ site: 0, position: 8, page: OURS }, { site: 1, position: 2, page: THEIRS }] });
    await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "app development company", topicKey: "app-development", volume: 1000, places: [{ site: 1, position: 1, page: THEIRS }] });
    await ctx.db.insert("holdPages", { companyWebsiteId, page: OURS, title: "App Development", crawled: true, shown: true, clicks: 4, ranks: true, pageType: "SERVICE" });
    return { buildId, companyWebsiteId, sites };
  });
}

const run = (t: Harness, buildId: Id<"insightTopicBuilds">) => t.action(internal.topicAdviceRun.adviseStep, { buildId });
const look = (t: Harness, buildId: Id<"insightTopicBuilds">) => t.run(async (ctx) => {
  const rows = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", buildId)).collect();
  return {
    build: await ctx.db.get(buildId),
    group: rows.find((row) => row.groupKey === "apps"),
    website: rows.find((row) => row.groupKey === WHOLE_WEBSITE),
    log: (await ctx.db.query("agentRunSteps").collect()).map((step) => `${step.input ?? ""} ${step.output ?? ""}`).join("\n"),
    waiting: (await ctx.db.system.query("_scheduled_functions").collect()).filter((job) => job.name.includes("adviseStep") && job.state.kind === "pending").length,
  };
});
const wordsOf = (group: { steps?: { title: string; paragraphs: string[] }[] } | undefined) => (group?.steps ?? []).flatMap((step) => [step.title, ...step.paragraphs]).join(" ");

describe("What to do from the pages themselves", () => {
  test("says what the tracked website's page plainly has and ours plainly hasn't, and ends the build", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    expect(await run(t, buildId)).toMatchObject({ ok: true });
    const { build, group } = await look(t, buildId);
    expect(build?.status).toBe("DONE");
    expect(group?.steps).toHaveLength(1);
    expect(wordsOf(group)).toContain(OURS);
    expect(wordsOf(group)).toMatch(/share your prices/i);
    expect(wordsOf(group)).toContain(`lightflows.co.uk${THEIRS}`);
    expect(wordsOf(group)).not.toMatch(/how long the work takes/i);
    expect(fetched.mock.calls.map(([args]) => args.url).sort()).toEqual([`https://lightflows.co.uk${THEIRS}`, `https://ronins.co.uk${OURS}`]);
    // The platform's own wiki alone, never a company's pages.
    expect(wiki.calls).toEqual([expect.objectContaining({ includeCustomerPages: false })]);
    expect(wiki.calls[0]).not.toHaveProperty("companyId");
  });

  test("a page that couldn't be read is never said to lack anything", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    fetched.mockImplementation(async ({ url }) => (url.includes("ronins") ? ({ status: "success", markdown: "Not found", metadata: { statusCode: 404 }, structuredData: [] } as never) : page(url)));
    await run(t, buildId);
    const { build, group, log } = await look(t, buildId);
    expect(build?.status).toBe("DONE");
    expect(wordsOf(group)).toContain("Check that");
    expect(wordsOf(group)).not.toMatch(/share your prices/i);
    expect(log).toContain("1 couldn't be read whole");
  });

  test("with the questions switched off nothing is asked, read or bought", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    prepared.mockResolvedValue(jev("OFF"));
    await run(t, buildId);
    for (const mock of [asked, fetched, pages, searches, texts]) expect(mock).not.toHaveBeenCalled();
    const { build, group } = await look(t, buildId);
    expect(build?.status).toBe("DONE");
    expect(wordsOf(group)).toContain("Check that");
  });

  test("a group with no page to be sure of saves no steps", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    pages.mockImplementation(async (_ctx, _run, _prepared, asks) => asks.map(({ key }) => ({ key, said: { choice: "other", sure: true, likely: [] } })));
    await run(t, buildId);
    const { build, group } = await look(t, buildId);
    expect(build?.status).toBe("DONE");
    expect(group?.steps).toEqual([]);
    expect(group?.stepsIn).toBeUndefined();
    expect(fetched).not.toHaveBeenCalled();
    expect(asked).not.toHaveBeenCalled();
  });
});

describe("a step that stops part way", () => {
  test("waits while Jev can't be reached, then carries on without asking or buying anything twice", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    const answer = texts.getMockImplementation()!;
    texts.mockImplementation(async (_ctx, _run, _prepared, _checks, asks) => asks.map(({ key }) => ({ key, yes: undefined })));
    await run(t, buildId);
    const first = await look(t, buildId);
    expect(first.build).toMatchObject({ status: "RUNNING", stage: "ADVISE" });
    expect(first.website?.waits).toBe(1);
    expect(first.waiting).toBe(1);
    expect(first.group?.steps).toBeUndefined();

    texts.mockImplementation(answer);
    await run(t, buildId);
    const second = await look(t, buildId);
    expect(second.build?.status).toBe("DONE");
    expect(wordsOf(second.group)).toMatch(/share your prices/i);
    expect(pages).toHaveBeenCalledTimes(1);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(fetched).toHaveBeenCalledTimes(2);
  });

  test("after the last wait it does without, so no build hangs on an outage", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    texts.mockImplementation(async (_ctx, _run, _prepared, _checks, asks) => asks.map(({ key }) => ({ key, yes: undefined })));
    for (let at = 0; at < 3; at += 1) await run(t, buildId);
    const { build, group } = await look(t, buildId);
    expect(build?.status).toBe("DONE");
    expect(wordsOf(group)).toContain("Check that");
  });

  test("the page reader out of credit is waited for, and the page isn't marked as failed", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    fetched.mockResolvedValue({ status: "error", reason: "refused", httpStatus: 402 } as never);
    await run(t, buildId);
    expect((await look(t, buildId)).build?.status).toBe("RUNNING");
    expect(await t.run(async (ctx) => await ctx.db.query("topicPageReads").collect())).toEqual([]);
    expect(await t.run(async (ctx) => (await ctx.db.query("agentRuns").first())?.costUsd ?? 0)).toBe(0);
  });

  test("a page the reader can't manage is tried twice and left, and the rest are read", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    fetched.mockImplementation(async ({ url }) => (url.includes("lightflows") ? ({ status: "error", reason: "refused", httpStatus: 500, detail: "" } as never) : page(url)));
    await run(t, buildId);
    const { build, group, log } = await look(t, buildId);
    expect(build?.status).toBe("DONE");
    expect(fetched).toHaveBeenCalledTimes(3);
    expect(wordsOf(group)).toContain("Check that");
    expect(log).toContain("1 not read, as the reader failed on them twice");
    // Nothing is kept against the page, so another build can read it.
    expect(await t.run(async (ctx) => (await ctx.db.query("topicPageReads").collect()).map((row) => [row.host, row.status]))).toEqual([["ronins.co.uk", "READ"]]);
  });

  test("a page of ours that sends people on to another is told nothing from the other's words", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    fetched.mockImplementation(async ({ url }) => ({ ...(page(url) as object), metadata: { statusCode: 200, url: url.includes("ronins") ? "https://ronins.co.uk/all-services/" : url } }) as never);
    await run(t, buildId);
    expect(wordsOf((await look(t, buildId)).group)).toContain("Check that");
  });

  test("checks that broke the rules are paid for once, and the tried ones are used", async () => {
    const t = harness();
    const { buildId } = await seeded(t);
    asked.mockResolvedValue({ checks: [] });
    const answer = texts.getMockImplementation()!;
    texts.mockImplementation(async (_ctx, _run, _prepared, _checks, asks) => asks.map(({ key }) => ({ key, yes: undefined })));
    await run(t, buildId);
    texts.mockImplementation(answer);
    await run(t, buildId);
    expect(asked).toHaveBeenCalledTimes(1);
    expect((await look(t, buildId)).build?.status).toBe("DONE");
    expect(texts.mock.calls.at(-1)?.[3].map((each) => each.key)).toEqual(["client-words", "work-shown"]);
  });
});

test("the checks are written once, and again only when the articles that teach change", async () => {
  const t = harness();
  const checks = LIST.checks;
  const before = await t.query(internal.topicAdvice.pageChecksInternal, { kind: "SERVICE" });
  expect(before).toEqual({ checks: null, taught: "", changed: true });
  await t.mutation(internal.topicAdvice.savePageChecksInternal, { kind: "SERVICE", checks, taught: before.taught });
  expect(await t.query(internal.topicAdvice.pageChecksInternal, { kind: "SERVICE" })).toMatchObject({ checks, changed: false });
  expect((await t.query(internal.topicAdvice.pageChecksInternal, { kind: "SHOP" })).checks).toBeNull();
  await t.run(async (ctx) => { await ctx.db.insert("knowledgeList", { kind: "OURS", title: "Topical authority", came: "WRITTEN", fromName: "", words: 900, status: "PUBLISHED", addedAt: 1, teachesAgents: true }); });
  expect((await t.query(internal.topicAdvice.pageChecksInternal, { kind: "SERVICE" })).changed).toBe(true);
});

test("links to a page leave out lost and broken ones, and none collected isn't none", async () => {
  const t = harness();
  const { sites } = await seeded(t);
  const websiteId = sites[0].websiteId;
  expect(await t.query(internal.topicAdvice.linksToPagesInternal, { websiteId, pages: [OURS] })).toEqual({ rows: [{ page: OURS, links: null }], checked: 1 });
  await t.run(async (ctx) => {
    const pullId = await ctx.db.insert("seoDataPulls", { operationId: "backlinks", family: "Backlinks", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "links", attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now() });
    for (const [domainFrom, pageTo, status, isBroken] of [["a.example", OURS, "LIVE", false], ["a.example", "/app-development", "LIVE", false], ["b.example", OURS, "LOST", false], ["c.example", OURS, "LIVE", true], ["d.example", "/app-development", "NEW", false]] as const) {
      await ctx.db.insert("siteBacklinks", { websiteId, pass: "ALL", pullId, day: "2026-12-01", domainFrom, urlFrom: `https://${domainFrom}/`, urlTo: `https://ronins.co.uk${pageTo}`, pageTo, dofollow: true, status, isBroken, domainRank: 10, searchText: domainFrom });
    }
  });
  expect((await t.query(internal.topicAdvice.linksToPagesInternal, { websiteId, pages: [OURS, "/none/"] })).rows).toEqual([{ page: OURS, links: 2 }, { page: "/none/", links: 0 }]);
});

test("Other gets no steps, nor does a group where nothing it misses is sold", async () => {
  const t = harness();
  const { buildId } = await seeded(t);
  const topic = await t.run(async (ctx) => (await ctx.db.query("insightTopics").collect())[0]);
  await t.run(async (ctx) => {
    const { _id, _creationTime, ...rest } = topic;
    await ctx.db.insert("insightTopicGroups", { buildId, key: "other", name: "Other", topics: 1 });
    await ctx.db.insert("insightTopics", { ...rest, key: "chatgpt", name: "What is chatgpt", groupKey: "other" });
  });
  expect((await t.query(internal.topicAdvice.groupAdviceStateInternal, { buildId })).map((group) => group.groupKey)).toEqual(["apps"]);
  await t.run(async (ctx) => { await ctx.db.patch(topic._id, { fit: "READS" }); });
  expect(await t.query(internal.topicAdvice.groupAdviceStateInternal, { buildId })).toEqual([]);
});

describe("written again once a finished build's topics are sorted again", () => {
  /** The build done, with old advice for the group, ready to be written again. */
  async function sortedAgain(t: Harness) {
    const ids = await seeded(t);
    await t.run(async (ctx) => {
      const now = Date.now();
      await ctx.db.patch(ids.buildId, { status: "DONE", finishedAt: now - 1_000, sortedAt: now });
      await ctx.db.insert("insightGroupAdvice", { buildId: ids.buildId, groupKey: "apps", advice: { stand: "For the old groups.", steps: [] }, stepsIn: "old", section: "lighting", at: now - 5_000 });
      await ctx.db.insert("insightStepAnswers", { buildId: ids.buildId, kind: "TEXT", key: "lightflows.co.uk/apps", yes: [{ key: "an-old-check", value: 0.9 }] });
      await ctx.db.insert("insightStepAnswers", { buildId: ids.buildId, kind: "PAGE", key: "app-development", said: { choice: OURS, sure: true, likely: [{ choice: OURS, value: 0.97 }] } });
    });
    return { ...ids, begin: () => t.mutation(internal.topicAdvice.adviseAgainInternal, { buildId: ids.buildId }) };
  }

  test("the build stays done, the old groups' words go, and what's already known isn't asked again", async () => {
    vi.useFakeTimers();
    const t = harness();
    const { buildId, begin } = await sortedAgain(t);
    const runId = await begin();
    expect((await look(t, buildId)).build).toMatchObject({ status: "DONE", advising: runId });
    expect(await run(t, buildId)).toMatchObject({ ok: true });
    const { build, group } = await look(t, buildId);
    expect(build?.status).toBe("DONE");
    expect(build?.advising).toBeUndefined();
    expect(wordsOf(group)).toMatch(/share your prices/i);
    expect(group).not.toHaveProperty("advice");
    expect(group).not.toHaveProperty("stepsIn");
    expect(group?.at).toBeGreaterThanOrEqual(build?.sortedAt ?? Infinity);
    expect(pages).not.toHaveBeenCalled();
    expect(await t.run(async (ctx) => await ctx.db.get(runId as Id<"agentRuns">))).toMatchObject({ status: "SUCCESS" });
    // Done, so a step woken late has nothing to do.
    expect(await run(t, buildId)).toMatchObject({ ok: false });
  });

  test("worded again from what's saved, nothing is asked or read", async () => {
    vi.useFakeTimers();
    const t = harness();
    const { buildId, begin } = await sortedAgain(t);
    await begin();
    await run(t, buildId);
    for (const mock of [pages, searches, texts, fetched]) mock.mockClear();
    await t.mutation(internal.topicAdvice.adviseAgainInternal, { buildId, fromSaved: true });
    expect(await run(t, buildId)).toMatchObject({ ok: true });
    expect((await look(t, buildId)).group?.steps).toHaveLength(1);
    for (const mock of [pages, searches, texts, fetched]) expect(mock).not.toHaveBeenCalled();
  });

  test("a sort made while it's being written takes over, and the one before saves nothing", async () => {
    vi.useFakeTimers();
    const t = harness();
    const { buildId, begin } = await sortedAgain(t);
    const first = await begin();
    let second: Id<"agentRuns"> | null = null;
    const answer = texts.getMockImplementation() as NonNullable<ReturnType<typeof texts.getMockImplementation>>;
    texts.mockImplementationOnce(async (...args) => { second = await begin(); return await answer(...args); });
    expect(await run(t, buildId)).toMatchObject({ ok: false });
    const { build, group } = await look(t, buildId);
    expect(build?.advising).toBe(second);
    expect(second).not.toBe(first);
    expect(group?.steps).toBeUndefined();
    expect(await run(t, buildId)).toMatchObject({ ok: true });
    expect((await look(t, buildId)).group?.steps).toHaveLength(1);
  });

  test("a failure leaves the build done and its map up", async () => {
    vi.useFakeTimers();
    const t = harness();
    const { buildId, begin } = await sortedAgain(t);
    const runId = await begin();
    texts.mockRejectedValue(new Error("Broken"));
    expect(await run(t, buildId)).toMatchObject({ ok: false });
    expect((await look(t, buildId)).build).toMatchObject({ status: "DONE" });
    expect((await look(t, buildId)).build?.advising).toBeUndefined();
    expect(await t.run(async (ctx) => await ctx.db.get(runId as Id<"agentRuns">))).toMatchObject({ status: "FAILED" });
  });

  test("a step that keeps stopping is begun again twice, then given up with the build still done", async () => {
    vi.useFakeTimers();
    const t = harness();
    const { buildId, begin } = await sortedAgain(t);
    await begin();
    for (let restarts = 0; restarts < 3; restarts += 1) {
      const { build } = await look(t, buildId);
      expect(build).toMatchObject({ status: "DONE", restarts });
      vi.setSystemTime(Date.now() + 14 * 60_000);
      await t.mutation(internal.topicMap.watchBuild, { buildId, stepAt: build?.stepAt ?? 0 });
    }
    const { build } = await look(t, buildId);
    expect(build?.status).toBe("DONE");
    expect(build?.advising).toBeUndefined();
  });

  test("with the specialist switched off, nothing is begun", async () => {
    vi.useFakeTimers();
    const t = harness();
    const { buildId, begin } = await sortedAgain(t);
    await t.run(async (ctx) => { for (const agent of await ctx.db.query("agents").collect()) await ctx.db.patch(agent._id, { isActive: false }); });
    expect(await begin()).toBeNull();
    expect((await look(t, buildId)).waiting).toBe(0);
  });
});
