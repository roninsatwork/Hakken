import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useFixedDay } from "@/src/test/realTime";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import schema from "./schema";
import { SORT_KEY, sortIntoKeyTopics, type Sortable } from "./topicKeySort";
import type { TypesafeAskResult } from "./typesafeProviderService";
import { FITS_NONE } from "./utils/keyTopics";

/**
 * A website's small topics sorted into its key topics by Jev, with a made-up Jev: what fits none is left out, there's no
 * Other, and a change in Settings sorts the saved build again from its own figures.
 */

// Google's judgment model, asked on Vertex, sorts the topics since 16 December 2026: its answers are made up here.
const jev = vi.hoisted(() => ({ ask: vi.fn() }));
vi.mock("./vertexDecisionsService", async (original) => ({ ...(await original<typeof import("./vertexDecisionsService")>()), askVertexDecisions: jev.ask }));

const KEY_TOPICS = [{ name: "Boilers", covers: "Boiler repairs and new boilers" }, { name: "Drains", covers: "Blocked drains" }, { name: "Bathrooms", covers: "Wet rooms" }];
const chose = (choice: string, sure = 0.95): TypesafeAskResult => ({
  model: "judge-model",
  answers: { [SORT_KEY]: { type: "choice", choice, probabilities: { [choice]: sure, "another topic": 1 - sure }, confidence: sure } } as TypesafeAskResult["answers"],
  usage: { inputTokens: 300, outputTokens: 0 },
});
type Asked = { state: { keywords: { searches: string[]; page?: string } } };
/** Jev answering by the first search it's shown. One not named here can't be reached. */
const answers = (by: Record<string, string | [string, number]>) => async (request: Asked) => {
  const said = by[request.state.keywords.searches[0] ?? ""];
  if (!said) throw new Error("Jev is down");
  return typeof said === "string" ? chose(said) : chose(...said);
};

beforeEach(() => {
  useFixedDay("2026-12-10");
  jev.ask.mockReset();
  vi.spyOn(console, "warn").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("sorting small topics into key topics", () => {
  const ctx = { runQuery: vi.fn(), runMutation: vi.fn(async () => ({ runIds: [], costUsd: 0 })) } as unknown as ActionCtx;
  const run = { companyId: "c1" as Id<"companies">, runId: "r1" as Id<"agentRuns"> };
  const prepared = { modes: { [SORT_KEY]: "ACT" }, model: { modelId: "m1", providerKey: "google-decisions", providerModelId: "judge-model", source: "default" } } as never;
  const topic = (search: string, volume: number, outside = false): Sortable => ({ key: search.replace(/ /g, "-"), name: search, searches: [search], page: null, outside, volume });
  const sort = (topics: Sortable[], by: Parameters<typeof answers>[0]) => sortIntoKeyTopics(ctx, run, prepared, { address: "plumbs.example", does: "Plumbing" }, KEY_TOPICS, topics, { ask: answers(by) as never });

  test("each goes where Jev says, the most searched first, and what fits none is in no group", async () => {
    const sorted = await sort([topic("boiler repair", 100), topic("blocked drains", 900), topic("combi boiler", 50), topic("cheap flights", 5000)], {
      "boiler repair": "Boilers", "blocked drains": "Drains", "combi boiler": ["Boilers", 0.55], "cheap flights": FITS_NONE,
    });
    expect(sorted).toEqual({
      groups: [{ key: "drains", name: "Drains", topics: ["blocked-drains"] }, { key: "boilers", name: "Boilers", topics: ["boiler-repair", "combi-boiler"] }],
      none: ["cheap-flights"], byWords: 0,
    });
  });

  test("one Jev can't tell about goes by its words, or is left out", async () => {
    const sorted = await sort([topic("boiler help", 10), topic("strange thing", 10)], { "boiler help": "other", "strange thing": "other" });
    expect(sorted).toMatchObject({ groups: [{ name: "Boilers", topics: ["boiler-help"] }], none: ["strange-thing"], byWords: 0 });
  });

  test("one judged nothing to do with the business comes back only where Jev is sure", async () => {
    const sorted = await sort([topic("boiler land", 10, true), topic("drain jetting", 10, true)], { "boiler land": ["Boilers", 0.55], "drain jetting": ["Drains", 0.99] });
    expect(sorted?.groups.map((group) => group.topics)).toEqual([["drain-jetting"]]);
    expect(sorted?.none).toEqual(["boiler-land"]);
  });

  test("one Jev can't be reached for goes by its words, and with no answer at all nothing is sorted", async () => {
    const sorted = await sort([topic("boiler repair", 100), topic("blocked drains", 90)], { "boiler repair": "Boilers" });
    expect(sorted?.groups.map((group) => group.name)).toEqual(["Boilers", "Drains"]);
    expect(sorted?.byWords).toBe(1);
    expect(await sort([topic("boiler repair", 100)], {})).toBeNull();
  });
});

describe("a change in Settings sorts the saved build again", () => {
  async function seeded(options: { on?: boolean; status?: "DONE" | "RUNNING" } = {}) {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));
    const ids = await t.run(async (ctx) => {
      const now = Date.now();
      const companyId = await ctx.db.insert("companies", { name: "Plumbs", createdAt: now });
      const websiteId = await ctx.db.insert("websites", { host: "plumbs.example", displayHost: "plumbs.example", firstSeenAt: now });
      const rivalId = await ctx.db.insert("websites", { host: "pipes.example", displayHost: "pipes.example", firstSeenAt: now });
      const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: now });
      const agentId = await ctx.db.insert("agents", { name: "Topical Authority", modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now, systemKey: "INSIGHTS_TOPICAL_AUTHORITY" });
      const runId = await ctx.db.insert("agentRuns", { agentId, triggerType: "EVENT", objective: "Build", status: "SUCCESS", companyId, startedAt: now, updatedAt: now });
      await ctx.db.insert("aiModels", { modelId: "google-decisions:judge-model", displayName: "Judge model", providerKey: "google-decisions", providerModelId: "judge-model", isEnabled: true, isDefault: false, lastSyncedAt: now });
      if (options.on !== false) await ctx.db.insert("decisionSettings", { scope: "global", decisionKey: SORT_KEY, mode: "ACT", updatedAt: now });
      const buildId = await ctx.db.insert("insightTopicBuilds", {
        companyId, companyWebsiteId: holdId, month: "2026-12", status: options.status ?? "DONE", startedAt: now, stepAt: now, runId, groups: 1, topics: 3,
        websiteId, locationCode: 2826, keywords: 3, brand: 0, unrelated: 0, byPages: 3, byAi: 0,
        sites: [{ websiteId, host: "plumbs.example" }, { websiteId: rivalId, host: "pipes.example" }],
      });
      await ctx.db.insert("insightTopicGroups", { buildId, key: "other", name: "Other", topics: 3, pages: [2, 2] });
      for (const [key, search, volume, page] of [["boiler", "boiler repair", 100, "/boilers/"], ["drain", "blocked drains", 900, "/drains/"], ["flights", "cheap flights", 5000, "/flights/"]] as const) {
        await ctx.db.insert("insightTopics", { buildId, key, name: search, groupKey: "other", inBusiness: true, from: "PAGES", keywords: 1, volume, sites: [] });
        await ctx.db.insert("insightTopicKeywords", { buildId, keyword: search, topicKey: key, volume, places: [{ site: 0, position: 3, page }, { site: 1, position: 8, page }] });
      }
      await ctx.db.insert("insightGroupAdvice", { buildId, groupKey: "other", at: now });
      for (const topic of KEY_TOPICS) await ctx.db.insert("keyTopics", { companyId, companyWebsiteId: holdId, ...topic, from: "WEBSITE", updatedAt: now });
      return { holdId, buildId };
    });
    const groups = () => t.run(async (ctx) => (await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", ids.buildId)).collect()).map(({ name, topics, pages }) => ({ name, topics, pages })));
    return { t, ...ids, groups };
  }

  test("Other goes, each key topic counts its own pages, and what fits none is out of the report", async () => {
    const { t, holdId, buildId, groups } = await seeded();
    jev.ask.mockImplementation(answers({ "boiler repair": "Boilers", "blocked drains": "Drains", "cheap flights": FITS_NONE }));
    expect(await t.action(internal.topicKeySort.sortAgain, { companyWebsiteId: holdId })).toEqual({ buildId, groups: [{ name: "Drains", topics: 1 }, { name: "Boilers", topics: 1 }], leftOut: 1 });
    expect(await groups()).toEqual([{ name: "Drains", topics: 1, pages: [1, 1] }, { name: "Boilers", topics: 1, pages: [1, 1] }]);
    const { build, topics, advice } = await t.run(async (ctx) => ({ build: await ctx.db.get(buildId), topics: await ctx.db.query("insightTopics").collect(), advice: await ctx.db.query("insightGroupAdvice").collect() }));
    expect(Object.fromEntries(topics.map((topic) => [topic.key, [topic.groupKey, topic.inBusiness]]))).toEqual({ boiler: ["boilers", true], drain: ["drains", true], flights: ["", false] });
    expect(build).toMatchObject({ groups: 2, pages: [2, 2] });
    // What to do is kept, and older than the sort, so it isn't shown for the new groups.
    expect(advice).toHaveLength(1);
    expect(build?.sortedAt).toBeGreaterThanOrEqual(advice[0].at);
    // Nothing is paid for by itself: the new ones wait for the next monthly check.
    expect(build?.advising).toBeUndefined();
    expect(await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).map((job) => job.name))).not.toContain("topicAdviceRun:adviseStep");
  });

  test("a key topic that didn't change keeps its What to do, and one that did doesn't", async () => {
    const { t, holdId, buildId } = await seeded();
    const steps = [{ title: "Write a guide", paragraphs: ["Say how it works."] }];
    const [kept, changed] = KEY_TOPICS;
    await t.run(async (ctx) => {
      await ctx.db.insert("insightGroupAdvice", { buildId, groupKey: kept!.name.toLowerCase(), steps, standing: `team:${kept!.name}|${kept!.covers}`, at: 1 });
      await ctx.db.insert("insightGroupAdvice", { buildId, groupKey: changed!.name.toLowerCase(), steps, standing: `team:${changed!.name}|Something else`, at: 1 });
    });
    jev.ask.mockImplementation(answers({ "boiler repair": "Boilers", "blocked drains": "Drains", "cheap flights": FITS_NONE }));
    await t.action(internal.topicKeySort.sortAgain, { companyWebsiteId: holdId });
    const { sortedAt, at } = await t.run(async (ctx) => ({
      sortedAt: (await ctx.db.get(buildId))?.sortedAt ?? 0,
      at: Object.fromEntries((await ctx.db.query("insightGroupAdvice").collect()).map((row) => [row.groupKey, row.at])),
    }));
    expect(at[kept!.name.toLowerCase()]).toBeGreaterThanOrEqual(sortedAt);
    expect(at[changed!.name.toLowerCase()]).toBe(1);
  });

  test("switched off, or with Jev down, the groups stay as they were", async () => {
    const off = await seeded({ on: false });
    expect(await off.t.action(internal.topicKeySort.sortAgain, { companyWebsiteId: off.holdId })).toBeNull();
    expect(jev.ask).not.toHaveBeenCalled();
    const down = await seeded();
    jev.ask.mockRejectedValue(new Error("Jev is down"));
    expect(await down.t.action(internal.topicKeySort.sortAgain, { companyWebsiteId: down.holdId })).toBeNull();
    for (const each of [off, down]) expect((await each.groups()).map((group) => group.name)).toEqual(["Other"]);
  });

  test("with Insights switched off for the company, nothing is asked, even when a build was waited for", async () => {
    for (const status of ["DONE", "RUNNING"] as const) {
      const { t, holdId, groups } = await seeded({ status });
      await t.run(async (ctx) => {
        const hold = await ctx.db.get(holdId);
        await ctx.db.insert("featureSwitches", { companyId: hold!.companyId, featuresOff: ["insights"], updatedAt: Date.now() });
      });
      expect(await t.action(internal.topicKeySort.sortAgain, { companyWebsiteId: holdId })).toBeNull();
      expect((await groups()).map((group) => group.name)).toEqual(["Other"]);
      expect(await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).length)).toBe(0);
    }
    expect(jev.ask).not.toHaveBeenCalled();
  });

  test("a change made while it sorts leaves it to the next sort, and a build still running is waited for", async () => {
    const { t, holdId, groups } = await seeded();
    jev.ask.mockImplementation(async (request: Asked) => {
      await t.run(async (ctx) => await ctx.db.patch(holdId, { keyTopicsChangedAt: Date.now() }));
      return await answers({ "boiler repair": "Boilers", "blocked drains": "Drains", "cheap flights": FITS_NONE })(request);
    });
    expect(await t.action(internal.topicKeySort.sortAgain, { companyWebsiteId: holdId })).toBeNull();
    expect((await groups()).map((group) => group.name)).toEqual(["Other"]);

    const running = await seeded({ status: "RUNNING" });
    expect(await running.t.action(internal.topicKeySort.sortAgain, { companyWebsiteId: running.holdId })).toBeNull();
    const waiting = await running.t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).map((job) => job.name));
    expect(waiting).toEqual(["topicKeySort:sortAgain"]);
  });
});
