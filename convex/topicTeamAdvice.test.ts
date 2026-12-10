import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { ask } from "./insightsAsk";
import { askTexts, prepareStepJudge } from "./topicStepJudge";
import { systemFor } from "./topicalAuthorityRun";
import { fetchPage } from "./webScrapeActions";
import { finishDueNow } from "../src/test/finishScheduled";

/**
 * A key topic's What to do by Ask Hakken, from the short list code finds (stage 3 of what-to-do-plan-2026-12-10.md). The AI, Jev
 * and the page reader are stubbed: nothing here is paid for.
 */
vi.mock("./insightsAsk", async (importOriginal) => ({ ...(await importOriginal<typeof import("./insightsAsk")>()), ask: vi.fn() }));
vi.mock("./webScrapeActions", async (importOriginal) => ({ ...(await importOriginal<typeof import("./webScrapeActions")>()), fetchPage: vi.fn() }));
vi.mock("./topicStepJudge", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicStepJudge")>()), prepareStepJudge: vi.fn(), askTexts: vi.fn() }));
vi.mock("./topicalAuthorityRun", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicalAuthorityRun")>()), systemFor: vi.fn() }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
const [asked, fetched, texts, prepared, system] = [vi.mocked(ask), vi.mocked(fetchPage), vi.mocked(askTexts), vi.mocked(prepareStepJudge), vi.mocked(systemFor)];
const OURS = "/shopify/";
const CHOSEN = { steps: [{ id: "missing-1", do: "Write a guide to how Shopify works.", link: OURS }], none: null };
const WORDS = { stand: ["You're behind on Shopify, and we don't know why yet."], steps: [{ id: "missing-1", title: "Write a guide to how Shopify works", paragraphs: ["Say what it does and who it suits. Link it with /shopify/.", "People search \"how does shopify work\" 880 times a month."] }] };
const MAIN = { stand: [], steps: [{ id: "weakest-1", title: "Start with Shopify", paragraphs: ["Your page /shopify/ is behind. See What to do in Ecommerce."] }] };
const answers = (what: string) => (what.startsWith("the steps") ? CHOSEN : what.includes("whole website") ? MAIN : WORDS);

beforeEach(() => {
  for (const mock of [asked, fetched, texts, prepared, system]) mock.mockReset();
  system.mockResolvedValue(Object.assign((format: string) => `WIKI ${format}`, { bare: (format: string) => format, chars: 4 }));
  prepared.mockResolvedValue({ modes: { "insights.page-check": "ACT" }, model: { modelId: "m1", providerKey: "typesafe", providerModelId: "jev", source: "default" } as never } as never);
  asked.mockImplementation(async (_ctx, _run, _member, what) => answers(what));
  // Jev says yes to every question.
  texts.mockImplementation(async (_ctx, _run, _prepared, checks, asks) => asks.map(({ key }) => ({ key, yes: Object.fromEntries(checks.map((check) => [check.key, 0.9])) })));
});

async function seeded(t: ReturnType<typeof harness>): Promise<Id<"insightTopicBuilds">> {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ours", createdAt: now });
    const sites: Array<{ websiteId: Id<"websites">; host: string }> = [];
    for (const host of ["ours.example", "theirs.example"]) sites.push({ websiteId: await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now }), host });
    const companyWebsiteId = await ctx.db.insert("companyWebsites", { companyId, websiteId: sites[0].websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    for (const systemKey of ["INSIGHTS_TOPICAL_AUTHORITY", "INSIGHTS_HEAD_OF_STRATEGY"] as const) await ctx.db.insert("agents", { name: systemKey, systemKey, modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now });
    await ctx.db.insert("aiModels", { modelId: "model-test", providerKey: "google", providerModelId: "model-test", displayName: "Test", isEnabled: true, isDefault: true, status: "ACTIVE", supportedUseCases: ["agent"], lastSyncedAt: now, standardInputCostBelow200k: 4, outputResponseCost: 15 });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId, companyWebsiteId, websiteId: sites[0].websiteId, locationCode: 2826, month: "2026-12", status: "DONE",
      sites, keywords: 3, topics: 1, groups: 1, brand: 0, unrelated: 0, byPages: 1, byAi: 0, startedAt: now,
    });
    await ctx.db.insert("insightTopicGroups", { buildId, key: "ecommerce", name: "Ecommerce", topics: 1 });
    await ctx.db.insert("keyTopics", { companyId, companyWebsiteId, name: "Ecommerce", covers: "Shopify and WooCommerce", from: "PERSON", updatedAt: now });
    const figures = (at: number, page: string) => ({ websiteId: sites[at].websiteId, host: sites[at].host, ranked: at, top10: at, top3: at, best: 2, page, pages: 1, traffic: 0 });
    await ctx.db.insert("insightTopics", { buildId, key: "shopify", name: "Shopify", groupKey: "ecommerce", inBusiness: true, from: "PAGES", keywords: 3, volume: 2240, missing: 3, missingVolume: 2240, sites: [figures(0, OURS), figures(1, "/shopify-agency")] });
    for (const [keyword, volume, position, page] of [["shopify developers", 880, 2, "/shopify-agency"], ["shopify agency", 480, 3, "/shopify-agency"], ["how does shopify work", 880, 9, "/blog/how-does-shopify-work"]] as const) {
      await ctx.db.insert("insightTopicKeywords", { buildId, keyword, topicKey: "shopify", volume, places: [{ site: 1, position, page }] });
    }
    await ctx.db.insert("holdPages", { companyWebsiteId, page: OURS, title: "Shopify Agency", crawled: true, shown: true, clicks: 4, ranks: true, pageType: "SERVICE" });
    return buildId;
  });
}
const write = (t: ReturnType<typeof harness>, buildId: Id<"insightTopicBuilds">, mostUsd = 0.35) => t.action(internal.topicTeamAdvice.writeTopic, { buildId, groupKey: "ecommerce", mostUsd });
const roles = () => asked.mock.calls.map(([, , member, what, told, prompt]) => ({ role: member?.role, what, told, prompt }));

test("the specialist chooses from the short list with the wiki, and Ask Hakken writes it up, reading no page", async () => {
  const t = harness();
  const buildId = await seeded(t);
  const got = await write(t, buildId);
  expect(got).toMatchObject({ ok: true, stand: WORDS.stand, steps: [{ title: "Write a guide to how Shopify works" }] });
  const calls = roles();
  expect(calls.map((call) => call.role)).toEqual(["INSIGHTS_TOPICAL_AUTHORITY", "INSIGHTS_HEAD_OF_STRATEGY"]);
  expect(calls[0]?.told).toContain("WIKI");
  expect(calls[0]?.told).toContain("Never ask for prices, reviews, team members or hosting.");
  // The short list, not a whole page: the tracked page it's behind, and the guide it hasn't got.
  expect(calls[0]?.prompt).toContain("theirs.example/shopify-agency is in Google's top 10 for 2 keywords");
  expect(calls[0]?.prompt).toContain("theirs.example/blog/how-does-shopify-work, a guide");
  expect(calls[1]?.prompt).toContain("Write a guide to how Shopify works.");
  expect(fetched).not.toHaveBeenCalled();
  // Nothing the app shows is saved, and Jev's answers are kept for the build.
  const [advice, kept] = await t.run(async (ctx) => [await ctx.db.query("insightGroupAdvice").collect(), await ctx.db.query("insightStepAnswers").collect()] as const);
  expect(advice).toEqual([]);
  expect(kept.map((row) => [row.kind, row.key.split("|")[0]]).sort()).toEqual([["FINDING", "missing"], ["FINDING", "same"]]);
});

test("Jev isn't asked twice in a build, and a no from Jev keeps a thing off the list", async () => {
  const t = harness();
  const buildId = await seeded(t);
  texts.mockImplementation(async (_ctx, _run, _prepared, checks, asks) => asks.map(({ key }) => ({ key, yes: Object.fromEntries(checks.map((check) => [check.key, 0.1])) })));
  await write(t, buildId);
  expect(texts).toHaveBeenCalledTimes(2);
  expect(roles()[0]?.prompt ?? "").not.toContain("how-does-shopify-work");
  texts.mockClear();
  await write(t, buildId);
  expect(texts).not.toHaveBeenCalled();
});

test("a step that breaks a rule is sent back once, then left out", async () => {
  const t = harness();
  const buildId = await seeded(t);
  asked.mockImplementation(async (_ctx, _run, _member, what) => (what.startsWith("the steps") ? CHOSEN : { ...WORDS, steps: [{ ...WORDS.steps[0], paragraphs: ["Write it for 500 more sales. Link it with /shopify/."] }] }));
  const got = await write(t, buildId);
  expect(asked).toHaveBeenCalledTimes(3);
  expect(got.steps).toEqual([]);
  expect(got.stand).toEqual(WORDS.stand);
  expect(got.left.join(" ")).toContain("500");
});

test("never sends an ask that could cost more than it may spend", async () => {
  const t = harness();
  const got = await write(t, await seeded(t), 0.001);
  expect(got).toMatchObject({ ok: false, why: expect.stringContaining("of the $0.001") });
  expect(asked).not.toHaveBeenCalled();
});

describe("a build's key topics, written one after another", () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  /** Two key topics of a finished build, and What to do begun again for them. */
  async function begun(t: ReturnType<typeof harness>) {
    const buildId = await seeded(t);
    await t.run(async (ctx) => {
      const build = (await ctx.db.get(buildId))!;
      await ctx.db.insert("insightTopicGroups", { buildId, key: "branding", name: "Branding", topics: 1 });
      await ctx.db.insert("keyTopics", { companyId: build.companyId, companyWebsiteId: build.companyWebsiteId, name: "Branding", covers: "Logos", from: "PERSON", updatedAt: Date.now() });
    });
    return buildId;
  }
  const again = (t: ReturnType<typeof harness>, buildId: Id<"insightTopicBuilds">) => t.mutation(internal.topicAdvice.adviseAgainInternal, { buildId });
  const rows = (t: ReturnType<typeof harness>) => t.run(async (ctx) => await ctx.db.query("insightGroupAdvice").collect());

  test("are shown together once each is written, with the main page's, and only one that changed is written again", async () => {
    const t = harness();
    const buildId = await begun(t);
    expect(await again(t, buildId)).not.toBeNull();
    await finishDueNow(t);
    const first = await rows(t);
    expect(first.find((row) => row.groupKey === "ecommerce")?.steps).toEqual([expect.objectContaining({ title: "Write a guide to how Shopify works" })]);
    // Where you stand is saved with the steps, to show above them (10 December 2026).
    expect(first.find((row) => row.groupKey === "ecommerce")?.stand).toEqual(WORDS.stand);
    expect(first.find((row) => row.groupKey === "*")?.steps).toEqual([expect.objectContaining({ title: "Start with Shopify" })]);
    expect(first.every((row) => !row.draft)).toBe(true);
    expect((await t.run(async (ctx) => await ctx.db.get(buildId)))?.advising).toBeUndefined();

    asked.mockClear();
    await t.run(async (ctx) => {
      const branding = (await ctx.db.query("keyTopics").collect()).find((topic) => topic.name === "Branding")!;
      await ctx.db.patch(branding._id, { covers: "Logos and names" });
    });
    await again(t, buildId);
    await finishDueNow(t);
    expect(asked.mock.calls.every(([, , , what]) => !what.includes("Ecommerce"))).toBe(true);
  });

  test("one that fails every time says so on its page, and the month's report still finishes with the rest", async () => {
    const t = harness();
    const buildId = await begun(t);
    const runId = await t.run(async (ctx) => {
      const agent = (await ctx.db.query("agents").collect())[0];
      const run = await ctx.db.insert("agentRuns", { agentId: agent._id, triggerType: "EVENT", objective: "Topics", title: "Topics", status: "RUNNING", startedAt: Date.now(), updatedAt: Date.now() });
      await ctx.db.patch(buildId, { status: "RUNNING", runId: run });
      return run;
    });
    texts.mockRejectedValue(new Error("busy"));
    await t.run(async (ctx) => { await ctx.db.insert("insightStepAnswers", { buildId, kind: "FINDING", key: "never-asked", yes: [{ key: "yes", value: 1 }] }); });
    asked.mockImplementation(async (_ctx, _run, _member, what) => {
      if (what.includes("Ecommerce")) throw new Error("busy");
      return answers(what);
    });
    for (let step = 0; step < 5; step += 1) await t.action(internal.topicTeamAdvice.teamStep, { buildId });
    const saved = await rows(t);
    expect(saved.find((row) => row.groupKey === "ecommerce")).toMatchObject({ failed: expect.stringContaining("busy") });
    expect(saved.every((row) => !row.draft)).toBe(true);
    const [build, run] = await t.run(async (ctx) => [await ctx.db.get(buildId), await ctx.db.get(runId)] as const);
    expect([build?.status, run?.status]).toEqual(["DONE", "SUCCESS"]);
  });
});

test("a run carried on weighs an ask by what was spent before it was first asked", async () => {
  const t = harness();
  await seeded(t);
  const runId = await t.run(async (ctx) => {
    const agent = (await ctx.db.query("agents").collect())[0];
    const run = await ctx.db.insert("agentRuns", { agentId: agent._id, triggerType: "EVENT", objective: "x", title: "x", status: "RUNNING", costUsd: 0.25, startedAt: 0, updatedAt: 0 });
    for (const [stepIndex, what, costUsd] of [[0, "the steps", 0.05], [1, "the words", 0.2]] as const) await ctx.db.insert("agentRunSteps", { runId: run, agentId: agent._id, stepIndex, kind: "MODEL", status: "SUCCESS", input: `Insights: ${what} for ours.example`, costUsd, startedAt: 0 });
    return run;
  });
  expect(await t.query(internal.topicAdvice.spentBeforeInternal, { runId, what: "the words" })).toEqual({ beforeUsd: 0.05, spentUsd: 0.25 });
  expect(await t.query(internal.topicAdvice.spentBeforeInternal, { runId, what: "the summary" })).toEqual({ beforeUsd: 0.25, spentUsd: 0.25 });
});
