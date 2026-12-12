import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import schema from "./schema";
import { ask } from "./insightsAsk";
import { movedOn, readPage } from "./topicAdviceRun";
import { askTexts } from "./topicStepJudge";
import { fetchPage } from "./webScrapeActions";

/**
 * The end of the monthly build, which writes no What to do: it's written only when someone presses the eye (Anthony,
 * 12 December 2026: "what to do should never exist on the page, its an ask hakken task only"). The AI, Jev and the page reader
 * are stubbed, so a test that asks or reads anything shows it.
 */
vi.mock("./insightsAsk", async (importOriginal) => ({ ...(await importOriginal<typeof import("./insightsAsk")>()), ask: vi.fn() }));
vi.mock("./webScrapeActions", async (importOriginal) => ({ ...(await importOriginal<typeof import("./webScrapeActions")>()), fetchPage: vi.fn() }));
vi.mock("./topicStepJudge", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicStepJudge")>()), askTexts: vi.fn() }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const [asked, fetched, texts] = [vi.mocked(ask), vi.mocked(fetchPage), vi.mocked(askTexts)];

const OURS = "/app-development/";
const THEIRS = "/apps/";
const page = (words: string, metadata: Record<string, unknown> = { statusCode: 200 }) => ({ status: "success" as const, markdown: `${words} ${"We make apps for people who run a business. ".repeat(20)}`, metadata, structuredData: [] }) as never;

beforeEach(() => {
  vi.useFakeTimers();
  for (const mock of [asked, fetched, texts]) mock.mockReset();
});
afterEach(() => {
  vi.useRealTimers();
});

/** A company, its website and one tracked website, the specialist, and a build at its last step with one group of one topic. */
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
    return { buildId, runId, companyWebsiteId, sites };
  });
}

const look = (t: Harness, buildId: Id<"insightTopicBuilds">, runId: Id<"agentRuns">) => t.run(async (ctx) => ({
  build: await ctx.db.get(buildId),
  run: await ctx.db.get(runId),
  advice: await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", buildId)).collect(),
  waiting: (await ctx.db.system.query("_scheduled_functions").collect()).filter((job) => job.state.kind === "pending").map((job) => job.name).sort(),
}));

describe("the monthly build's last step", () => {
  test("finishes the build with no What to do written, asking and reading nothing", async () => {
    const t = harness();
    const { buildId, runId } = await seeded(t);
    expect(await t.action(internal.topicAdviceRun.adviseStep, { buildId })).toEqual({ ok: true, buildId });
    const { build, run, advice, waiting } = await look(t, buildId, runId);
    expect(build?.status).toBe("DONE");
    expect(advice.filter((row) => row.steps?.length || row.stand?.length)).toEqual([]);
    expect(run).toMatchObject({ status: "SUCCESS", finalOutput: "Topics sorted and measured. What to do is written when the eye is pressed." });
    for (const mock of [asked, fetched, texts]) expect(mock).not.toHaveBeenCalled();
    // Nothing hands on to write it later: only the clearing up and the topical map are left to run.
    expect(waiting).toEqual(["topicMap:clearOldBuilds", "topicPages:clearOldReads", "topicalMaps:startMapInternal"]);
  });

  test("a build woken at an older step finishes the same way, and one that's done has nothing to do", async () => {
    const t = harness();
    const { buildId, runId } = await seeded(t);
    expect(await t.action(internal.topicAdviceRun.briefStep, { buildId })).toMatchObject({ ok: true });
    expect((await look(t, buildId, runId)).build?.status).toBe("DONE");
    for (const step of [internal.topicAdviceRun.adviseStep, internal.topicAdviceRun.plainStep]) {
      expect(await t.action(step, { buildId })).toEqual({ ok: false, buildId, why: "The build isn't running." });
    }
    expect((await look(t, buildId, runId)).advice).toEqual([]);
  });
});

test("Other gets no What to do, nor does a group where nothing it misses is sold", async () => {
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

describe("one page read", () => {
  const ADDRESS = `https://ronins.co.uk${OURS}`;
  /** What a read saves, without a database: only the save is called. */
  const reading = () => {
    const runMutation = vi.fn(async () => null);
    return { ctx: { runMutation } as unknown as ActionCtx, saved: () => runMutation.mock.calls.map((call) => (call as unknown[])[1] as { read: { status: string; why?: string; words: number } }).map(({ read }) => read) };
  };

  test("a page read is saved with its words", async () => {
    const { ctx, saved } = reading();
    fetched.mockResolvedValue(page("App development"));
    expect(await readPage(ctx, ADDRESS, "2026-12")).toBe("READ");
    expect(saved()).toEqual([expect.objectContaining({ status: "READ", url: ADDRESS, host: "ronins.co.uk", month: "2026-12" })]);
    expect(saved()[0]?.words).toBeGreaterThan(100);
  });

  test("an error page, or one sent on to another website or the home page, is saved as failed", async () => {
    for (const [metadata, why] of [
      [{ statusCode: 404 }, "The page answered 404."],
      [{ statusCode: 200, url: "https://elsewhere.example/apps/" }, "It sends people on to another website."],
      [{ statusCode: 200, url: "https://ronins.co.uk/" }, "It sends people on to the home page."],
    ] as const) {
      const { ctx, saved } = reading();
      fetched.mockResolvedValue(page("App development", metadata));
      expect(await readPage(ctx, ADDRESS, "2026-12")).toBe("FAILED");
      expect(saved()).toEqual([expect.objectContaining({ status: "FAILED", why })]);
    }
  });

  test("the reader out of credit stops the rest, and its own fault is tried again later, and neither is saved", async () => {
    const { ctx, saved } = reading();
    fetched.mockResolvedValue({ status: "error", reason: "refused", httpStatus: 402 } as never);
    expect(await readPage(ctx, ADDRESS, "2026-12")).toBe("STOPPED");
    fetched.mockResolvedValue({ status: "error", reason: "refused", httpStatus: 500, detail: "" } as never);
    expect(await readPage(ctx, ADDRESS, "2026-12")).toBe("NOT_YET");
    fetched.mockResolvedValue({ status: "error", reason: "timeout" } as never);
    expect(await readPage(ctx, ADDRESS, "2026-12")).toBe("NOT_YET");
    expect(saved()).toEqual([]);
  });

  test("a page of ours that landed on another page has moved on", () => {
    expect(movedOn(OURS, `https://ronins.co.uk${OURS}`)).toBe(false);
    expect(movedOn("/app-development", `https://ronins.co.uk${OURS}`)).toBe(false);
    expect(movedOn(OURS, "https://ronins.co.uk/all-services/")).toBe(true);
    expect(movedOn(OURS, "not an address")).toBe(true);
  });
});
