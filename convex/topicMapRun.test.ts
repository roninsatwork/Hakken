import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { WHOLE_WEBSITE } from "./utils/topicCounts";
import schema from "./schema";
import { STALLED_FOR_GOOD_MS } from "./topicMap";
import { useFixedDay } from "@/src/test/realTime";
import { DECISION_JUDGE_NAME } from "./aiModelService";

/**
 * The Topical Authority monthly build's reliability (8 December 2026): every step watched from the first, one build a
 * website and month, a collection's own websites, the build's month whatever the clock says, a step's restarts counted
 * per step, a page read that always fits one row, and reads that stay inside what one query may read.
 */

// Insights isn't one of the menu's features until it's back with its screens, so it's switched on here.
const insights = vi.hoisted(() => ({ on: true }));
vi.mock("./topicResults", async (original) => ({ ...(await original<typeof import("./topicResults")>()), insightsOn: async () => insights.on }));

// No page is really read: each address asked for is noted, and answers as the test says.
const fetched = vi.hoisted(() => ({ urls: [] as string[] }));
vi.mock("./webScrapeActions", () => ({
  fetchPage: async ({ url }: { url: string }) => {
    fetched.urls.push(url);
    if (url.includes("/gone/")) return { status: "error", reason: "refused", httpStatus: 404, detail: "" };
    return { status: "success", url, markdown: `# A page\nSome words about ${url}.`, links: [], metadata: { url }, structuredData: [] };
  },
}));

// A page whose facts can't be worked out stands for one whose save fails: the step passes over it.
vi.mock("./utils/topicPages", async (original) => {
  const real = await original<typeof import("./utils/topicPages")>();
  return {
    ...real,
    pageFacts: (markdown: string, landedUrl: string, title: string | null, data: readonly string[]) => {
      if (landedUrl.includes("/broken/")) throw new Error("This page couldn't be worked out.");
      return real.pageFacts(markdown, landedUrl, title, data);
    },
  };
});

// Jev is never really asked: every ask fails, as a provider that can't be reached does.
const jev = vi.hoisted(() => ({ asked: 0 }));
// No address is really checked: one with "old" in it is gone, and every other lands where it is.
vi.mock("./utils/pageLanding", () => ({ whereItLands: async (url: string) => ({ landedUrl: url, code: url.includes("old") ? 404 : 200 }) }));

vi.mock("./typesafeProviderService", async (original) => ({
  ...(await original<typeof import("./typesafeProviderService")>()),
  askTypesafe: async () => {
    jev.asked += 1;
    throw new Error("Jev couldn't be reached.");
  },
}));

// Whether the business sells each topic, as a test says: Jev itself is tested in topicJudge.test.ts.
const sold = vi.hoisted(() => ({ fits: {} as Record<string, "SELLS" | "READS" | "OUTSIDE" | "UNSURE">, asked: [] as { key: string; pages: readonly { website: string; page: string }[] }[] }));
vi.mock("./topicJudge", async (original) => ({
  ...(await original<typeof import("./topicJudge")>()),
  judgeFits: async (_ctx: unknown, _run: unknown, _prepared: unknown, _business: unknown, topics: typeof sold.asked) => {
    sold.asked = [...topics];
    const fits = new Map(Object.entries(sold.fits));
    return fits.size ? { fits } : { fits, notAsked: "MODE_OFF" };
  },
}));

// The sort into key topics, as a test says: Jev's part is tested in topicKeySort.test.ts.
const keySort = vi.hoisted(() => ({ by: null as Record<string, string> | null, asked: [] as { key: string; outside: boolean; page: string | null }[] }));
vi.mock("./topicKeySort", async (original) => ({
  ...(await original<typeof import("./topicKeySort")>()),
  prepareKeySort: async () => (keySort.by ? {} : null),
  sortIntoKeyTopics: async (_ctx: unknown, _run: unknown, _prepared: unknown, _business: unknown, _keyTopics: unknown, topics: typeof keySort.asked) => {
    keySort.asked = [...topics];
    const names = [...new Set(Object.values(keySort.by ?? {}))];
    return {
      groups: names.map((name) => ({ key: name.toLowerCase(), name, topics: topics.filter((topic) => keySort.by?.[topic.key] === name).map((topic) => topic.key) })),
      none: topics.filter((topic) => !keySort.by?.[topic.key]).map((topic) => topic.key), byWords: 0,
    };
  },
}));
// A website with no key topics has them read from its pages: nothing is found unless a test says so.
const reader = vi.hoisted(() => ({ topics: [] as { name: string; covers: string }[], calls: 0 }));
vi.mock("./keyTopicsRun", async (original) => ({
  ...(await original<typeof import("./keyTopicsRun")>()),
  findTopics: async () => { reader.calls += 1; return { topics: reader.topics, sells: "SERVICE", pages: 12 }; },
}));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const YOU = "ronins.co.uk";

beforeEach(() => {
  useFixedDay("2026-12-06");
  insights.on = true;
  fetched.urls = [];
  jev.asked = 0;
  sold.fits = {};
  sold.asked = [];
  keySort.by = null;
  keySort.asked = [];
  reader.topics = [];
  reader.calls = 0;
});
afterEach(() => vi.useRealTimers());

/** A company with its own website, and the Topical Authority specialist switched on. */
async function seeded(t: Harness) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host: YOU, displayHost: YOU, firstSeenAt: now });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: UK, createdAt: now });
    await ctx.db.insert("agents", { name: "Topical Authority", modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now, systemKey: "INSIGHTS_TOPICAL_AUTHORITY" });
    return { companyId, websiteId, holdId };
  });
}

type Seeded = Awaited<ReturnType<typeof seeded>>;

async function start(t: Harness, seed: Seeded, month = "2026-12") {
  return await t.mutation(internal.topicMap.startBuildInternal, {
    companyWebsiteId: seed.holdId, companyId: seed.companyId, websiteId: seed.websiteId, locationCode: UK, sites: [{ websiteId: seed.websiteId, host: YOU }], month,
  });
}

async function started(t: Harness, seed: Seeded, month = "2026-12") {
  const made = await start(t, seed, month);
  if (!made || !("buildId" in made) || !made.buildId || !made.runId) throw new Error("The build didn't start.");
  return { buildId: made.buildId, runId: made.runId };
}

const buildOf = (t: Harness, buildId: Id<"insightTopicBuilds">) => t.run(async (ctx) => await ctx.db.get(buildId));

/** The functions waiting to run, by name, with their arguments. */
const waiting = (t: Harness) => t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect())
  .filter((job) => job.state.kind === "pending")
  .map((job) => ({ name: job.name, args: job.args[0] as Record<string, unknown>, at: job.scheduledTime })));

describe("a build is watched from its first step", () => {
  test("a first step cut off is begun again on the same build, then failed once it's cut off three times running", async () => {
    const t = harness();
    const seed = await seeded(t);
    const { buildId } = await started(t, seed);
    const first = await buildOf(t, buildId);
    expect(first).toMatchObject({ status: "RUNNING", stage: "START" });
    // The watch is booked as the build is made, before any long work.
    const watch = (await waiting(t)).find((job) => job.name === "topicMap:watchBuild");
    expect(watch?.args).toEqual({ buildId, stepAt: first?.stepAt });

    // The first step never handed on: its watch begins it again on the same build, and watches it again.
    await t.mutation(internal.topicMap.watchBuild, { buildId, stepAt: first?.stepAt as number });
    const again = await buildOf(t, buildId);
    expect(again).toMatchObject({ status: "RUNNING", stage: "START", restarts: 1 });
    expect(again?.stepAt).not.toBe(first?.stepAt);
    const jobs = await waiting(t);
    expect(jobs.filter((job) => job.name === "topicMapRun:buildTopicMap").map((job) => job.args)).toEqual([{ companyWebsiteId: seed.holdId, month: "2026-12", buildId }]);
    expect(jobs.some((job) => job.name === "topicMap:watchBuild" && job.args.stepAt === again?.stepAt)).toBe(true);

    await t.mutation(internal.topicMap.watchBuild, { buildId, stepAt: again?.stepAt as number });
    const third = await buildOf(t, buildId);
    expect(third?.restarts).toBe(2);
    await t.mutation(internal.topicMap.watchBuild, { buildId, stepAt: third?.stepAt as number });
    expect(await buildOf(t, buildId)).toMatchObject({ status: "FAILED", why: "The first step stopped 3 times without handing on." });
    expect((await waiting(t)).some((job) => job.name === "roleRuns:finishRoleRun")).toBe(true);
  });

  test("a watch for a step that has since moved on does nothing", async () => {
    const t = harness();
    const seed = await seeded(t);
    const { buildId } = await started(t, seed);
    const first = await buildOf(t, buildId);
    await t.mutation(internal.topicMap.stepInternal, { buildId, stage: "PLACE" });
    await t.mutation(internal.topicMap.watchBuild, { buildId, stepAt: first?.stepAt as number });
    expect(await buildOf(t, buildId)).toMatchObject({ status: "RUNNING", stage: "PLACE", restarts: 0 });
  });

  test("the first step begun again clears what the try before saved", async () => {
    const t = harness();
    const seed = await seeded(t);
    const { buildId } = await started(t, seed);
    await t.mutation(internal.topicMap.addTopicsInternal, { buildId, topics: [{ key: "apps", name: "Apps" }] });
    await t.mutation(internal.topicMap.saveKeywordsInternal, { buildId, keywords: [{ keyword: "app developers", topicKey: "apps", volume: 100 }] });
    // Saved twice, as a step begun again might: one row.
    await t.mutation(internal.topicMap.saveKeywordsInternal, { buildId, keywords: [{ keyword: "app developers", topicKey: "apps", volume: 100 }] });
    expect(await t.run(async (ctx) => (await ctx.db.query("insightTopicKeywords").collect()).length)).toBe(1);
    expect(await t.mutation(internal.topicMap.clearFirstStepInternal, { buildId })).toBe(false);
    const left = await t.run(async (ctx) => [(await ctx.db.query("insightTopicKeywords").collect()).length, (await ctx.db.query("insightTopics").collect()).length]);
    expect(left).toEqual([0, 0]);
  });
});

describe("a step's restarts are counted per step", () => {
  test("a step that hands on starts the count again, so only a step that keeps dying fails the build", async () => {
    const t = harness();
    const seed = await seeded(t);
    const { buildId } = await started(t, seed);
    await t.mutation(internal.topicMap.stepInternal, { buildId, stage: "PLACE" });
    // Placing is cut off twice and begun again each time.
    for (let cut = 0; cut < 2; cut += 1) {
      const build = await buildOf(t, buildId);
      await t.mutation(internal.topicMap.watchBuild, { buildId, stepAt: build?.stepAt as number });
    }
    expect((await buildOf(t, buildId))?.restarts).toBe(2);
    // It then hands on to landing, which is cut off once: begun again, not failed.
    await t.mutation(internal.topicMap.stepInternal, { buildId, stage: "LAND" });
    expect((await buildOf(t, buildId))?.restarts).toBe(0);
    const landing = await buildOf(t, buildId);
    await t.mutation(internal.topicMap.watchBuild, { buildId, stepAt: landing?.stepAt as number });
    expect(await buildOf(t, buildId)).toMatchObject({ status: "RUNNING", stage: "LAND", restarts: 1 });
    expect((await waiting(t)).some((job) => job.name === "topicMapRun:landStep")).toBe(true);
  });
});

describe("keywords sorted by rules, with Jev only for doubts", () => {
  /** The website's own places, as Visibility saved them. */
  const ranks = (t: Harness, websiteId: Id<"websites">, list: [keyword: string, page: string, volume: number][]) => t.run(async (ctx) => {
    for (const [keyword, page, volume] of list) {
      await ctx.db.insert("siteKeywordRanks", {
        websiteId, locationCode: UK, keyword, position: 5, band: "p04_10", page, volume, volumeKnown: true, intent: "UNJUDGED", status: "SAME", change: 0, day: "2026-11-27", firstSeenDay: "2026-11-27",
      });
    }
  });

  test("the rules place what they can, the doubts are decided by the rules when Jev isn't asked, and the build goes on", async () => {
    const t = harness();
    const seed = await seeded(t);
    await ranks(t, seed.websiteId, [
      ["app developers", "/apps/", 900], ["app developers leeds", "/apps/", 300], ["app developer cost", "/apps/", 200],
      ["web design", "/web/", 800], ["web design leeds", "/web/", 250], ["web designers", "/web/", 150],
      ["ronins", "/", 500], ["type g plug", "/", 40],
    ]);
    const built = await t.action(internal.topicMapRun.buildTopicMap, { companyWebsiteId: seed.holdId, month: "2026-12" });
    expect(built.ok).toBe(true);
    const buildId = built.buildId as Id<"insightTopicBuilds">;
    expect(await buildOf(t, buildId)).toMatchObject({ status: "RUNNING", stage: "PLACE" });
    const saved = async () => Object.fromEntries((await t.run(async (ctx) => await ctx.db.query("insightTopicKeywords").collect())).map((row) => [row.keyword, row.topicKey ?? row.leftOut ?? null]));
    const first = await saved();
    expect(first["ronins"]).toBe("BRAND");
    // A keyword the rules placed waits for Jev's check, so a step begun again knows where it got to.
    expect(first["app developers"]).toBeNull();
    expect(first["type g plug"]).toBeNull();

    const placed = await t.action(internal.topicMapRun.placeStep, { buildId });
    expect(placed.ok).toBe(true);
    expect(await buildOf(t, buildId)).toMatchObject({ status: "RUNNING", stage: "LAND" });
    const after = await saved();
    // With Jev switched off, each keyword the rules placed stays where they put it.
    expect(after["app developers"]).not.toBeNull();
    expect(after["app developers leeds"]).toBe(after["app developers"]);
    expect(after["web designers"]).toBe(after["web design"]);
    expect(after["app developers"]).not.toBe(after["web design"]);
    // Left out rather than guessed.
    expect(after["type g plug"]).toBe("UNRELATED");
    const lines = await t.run(async (ctx) => (await ctx.db.query("agentLogs").collect()).map((row) => `${row.interactionType}: ${row.responseContent}`));
    expect(lines.some((line) => line.startsWith("Sorted by rules: 6 keywords placed in 2 topics"))).toBe(true);
    expect(lines.find((line) => line.startsWith(`Asked ${DECISION_JUDGE_NAME} about the doubtful keywords`))).toMatch(/7 doubts to decide\. The rules decided 7 \(7 as it's switched off in Admin → Decisions\)/);
    // No step of the build asks the specialist: no agent run besides the build's own.
    expect(await t.run(async (ctx) => (await ctx.db.query("agentRuns").collect()).length)).toBe(1);
  });
});

describe("one build a website and month", () => {
  test("a second build while one runs is refused, naming it; another month's isn't", async () => {
    const t = harness();
    const seed = await seeded(t);
    const { buildId } = await started(t, seed);
    expect(await start(t, seed)).toEqual({ running: buildId });
    const next = await start(t, seed, "2027-01");
    expect(next && "buildId" in next).toBe(true);
  });

  test("a build left running with no step alive is failed, and the month built again", async () => {
    const t = harness();
    const seed = await seeded(t);
    const stuck = await t.run(async (ctx) => await ctx.db.insert("insightTopicBuilds", {
      companyId: seed.companyId, companyWebsiteId: seed.holdId, websiteId: seed.websiteId, locationCode: UK, month: "2026-12", status: "RUNNING",
      sites: [{ websiteId: seed.websiteId, host: YOU }], keywords: 0, topics: 0, groups: 0, brand: 0, unrelated: 0, byPages: 0, byAi: 0,
      // From before the first step was watched: no step named, started hours ago.
      startedAt: Date.now() - STALLED_FOR_GOOD_MS - 60 * 60 * 1000,
    }));
    const made = await start(t, seed);
    expect(made && "buildId" in made).toBe(true);
    expect(await buildOf(t, stuck)).toMatchObject({ status: "FAILED", why: "The first step stopped without handing on, and nothing began it again." });
  });

  test("a website's old builds are cleared, a build stuck running among them failed first", async () => {
    const t = harness();
    const seed = await seeded(t);
    const stuck = await t.run(async (ctx) => await ctx.db.insert("insightTopicBuilds", {
      companyId: seed.companyId, companyWebsiteId: seed.holdId, websiteId: seed.websiteId, locationCode: UK, month: "2026-12", status: "RUNNING",
      sites: [], keywords: 0, topics: 0, groups: 0, brand: 0, unrelated: 0, byPages: 0, byAi: 0, startedAt: Date.now() - STALLED_FOR_GOOD_MS - 60 * 60 * 1000, stage: "MAP", stepAt: Date.now() - STALLED_FOR_GOOD_MS - 60 * 60 * 1000,
    }));
    await t.mutation(internal.topicMap.clearOldBuilds, { companyWebsiteId: seed.holdId });
    expect(await buildOf(t, stuck)).toMatchObject({ status: "FAILED", why: "The mapping step stopped without handing on, and nothing began it again." });
  });
});

describe("the topics after a collection", () => {
  test("count only the collection's own lines, never another collection's running at the same time", async () => {
    const t = harness();
    const seed = await seeded(t);
    const ids = await t.run(async (ctx) => {
      const now = Date.now();
      // A second website of the company's own, collected on its own day by a collection that overlaps this one.
      const other = await ctx.db.insert("websites", { host: "roninsdigital.com", displayHost: "roninsdigital.com", firstSeenAt: now });
      const otherHold = await ctx.db.insert("companyWebsites", { companyId: seed.companyId, websiteId: other, relationship: "OWNED", createdAt: now });
      const cycle = (startedAt: number) => ctx.db.insert("seoCollectionCycles", {
        companyId: seed.companyId, trigger: "SCHEDULE", status: "DONE", plannedCount: 1, reusedCount: 0, sentCount: 1, readyCount: 1, failedCount: 0, totalCostUsd: 0.1, startedAt,
      });
      const ours = await cycle(now);
      const theirs = await cycle(now - 60_000);
      const pullId = await ctx.db.insert("seoDataPulls", { operationId: "ranked_keywords", family: "DataForSEO Labs", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "r", attempts: 0, costUsd: 0.1, sandbox: false, submittedAt: now });
      await ctx.db.insert("seoCycleLines", { cycleId: ours, companyId: seed.companyId, websiteId: seed.websiteId, operationId: "ranked_keywords", pullId, reused: false, createdAt: now + 1 });
      // The other collection's line for the other website lands after this one started.
      await ctx.db.insert("seoCycleLines", { cycleId: theirs, companyId: seed.companyId, websiteId: other, operationId: "ranked_keywords", pullId, reused: false, createdAt: now + 2 });
      return { ours, otherHold };
    });
    await t.mutation(internal.topicMap.afterCompanyCollection, { cycleId: ids.ours });
    const builds = (await waiting(t)).filter((job) => job.name === "topicMapRun:buildTopicMap").map((job) => job.args.companyWebsiteId);
    expect(builds).toEqual([seed.holdId]);
  });

  test("a website whose build of the month is running isn't built again; one stuck running is", async () => {
    const t = harness();
    const seed = await seeded(t);
    const cycleId = await t.run(async (ctx) => {
      const now = Date.now();
      const id = await ctx.db.insert("seoCollectionCycles", {
        companyId: seed.companyId, trigger: "SCHEDULE", status: "DONE", plannedCount: 1, reusedCount: 0, sentCount: 1, readyCount: 1, failedCount: 0, totalCostUsd: 0.1, startedAt: now,
      });
      const pullId = await ctx.db.insert("seoDataPulls", { operationId: "ranked_keywords", family: "DataForSEO Labs", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "r", attempts: 0, costUsd: 0.1, sandbox: false, submittedAt: now });
      await ctx.db.insert("seoCycleLines", { cycleId: id, companyId: seed.companyId, websiteId: seed.websiteId, operationId: "ranked_keywords", pullId, reused: false, createdAt: now + 1 });
      return id;
    });
    const { buildId } = await started(t, seed);
    await t.mutation(internal.topicMap.afterCompanyCollection, { cycleId });
    expect((await waiting(t)).filter((job) => job.name === "topicMapRun:buildTopicMap")).toEqual([]);

    await t.run(async (ctx) => await ctx.db.patch(buildId, { stepAt: Date.now() - STALLED_FOR_GOOD_MS - 60 * 60 * 1000 }));
    await t.mutation(internal.topicMap.afterCompanyCollection, { cycleId });
    expect((await buildOf(t, buildId))?.status).toBe("FAILED");
    expect((await waiting(t)).filter((job) => job.name === "topicMapRun:buildTopicMap").map((job) => job.args.companyWebsiteId)).toEqual([seed.holdId]);
  });
});

describe("topics the business doesn't sell", () => {
  /** A build ready to finish: an app topic and a client's project, each ranked for by the website. */
  async function ready(t: Harness) {
    const seed = await seeded(t);
    const { buildId } = await started(t, seed);
    await t.run(async (ctx) => {
      for (const [key, name, keyword, page] of [["apps", "App developers", "app developers", "/apps/"], ["app-land", "App land", "app land", "/work/land-app/"]] as const) {
        await ctx.db.insert("insightTopics", { buildId, key, name, groupKey: "", inBusiness: true, from: "PAGES", keywords: 0, volume: 0, sites: [] });
        await ctx.db.insert("insightTopicKeywords", { buildId, keyword, topicKey: key, volume: 100 });
        await ctx.db.insert("siteKeywordRanks", {
          websiteId: seed.websiteId, locationCode: UK, keyword, position: 3, band: "p01_03", page, volume: 100, volumeKnown: true, intent: "UNJUDGED", status: "SAME", change: 0,
          day: "2026-11-27", firstSeenDay: "2026-11-27",
        });
      }
    });
    return buildId;
  }
  const saved = (t: Harness, buildId: Id<"insightTopicBuilds">) => t.run(async (ctx) => ({
    topics: Object.fromEntries((await ctx.db.query("insightTopics").collect()).map((topic) => [topic.key, topic])),
    grouped: (await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", buildId)).collect()).reduce((sum, group) => sum + group.topics, 0),
    log: (await ctx.db.query("agentRunSteps").collect()).map((step) => step.output ?? "").join("\n"),
  }));

  test("one nothing to do with the business is in no group, and kept only to be counted as left out", async () => {
    const t = harness();
    const buildId = await ready(t);
    sold.fits = { apps: "SELLS", "app-land": "OUTSIDE" };
    expect((await t.action(internal.topicMapRun.finishStep, { buildId })).ok).toBe(true);
    // Jev is shown the page that ranks, which is what gives a client's project away.
    expect(sold.asked.find((topic) => topic.key === "app-land")?.pages).toEqual([{ website: YOU, page: "/work/land-app/" }]);
    const { topics, grouped, log } = await saved(t, buildId);
    expect(topics.apps).toMatchObject({ inBusiness: true, fit: "SELLS", keywords: 1 });
    expect(topics.apps.groupKey).not.toBe("");
    expect(topics["app-land"]).toMatchObject({ inBusiness: false, fit: "OUTSIDE", groupKey: "", keywords: 1 });
    expect(grouped).toBe(1);
    expect(log).toContain("1 are nothing to do with the business and are left out: App land.");
    expect(await buildOf(t, buildId)).toMatchObject({ status: "RUNNING", stage: "ADVISE" });
  });

  test("the website's own pages are matched, checked live, and those that are gone kept for What to do", async () => {
    const t = harness();
    const buildId = await ready(t);
    await t.run(async (ctx) => {
      const build = await ctx.db.get(buildId);
      const rival = await ctx.db.insert("websites", { host: "rival.example", displayHost: "rival.example", firstSeenAt: Date.now() });
      await ctx.db.patch(buildId, { sites: [...build!.sites, { websiteId: rival, host: "rival.example" }] });
      // A tracked website ranks for another of the topic's keywords, so there's something to advise on.
      await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "app developers uk", topicKey: "apps", volume: 300 });
      await ctx.db.insert("siteKeywordRanks", {
        websiteId: rival, locationCode: UK, keyword: "app developers uk", position: 3, band: "p01_03", page: "/apps/", volume: 300, volumeKnown: true, intent: "UNJUDGED", status: "SAME", change: 0,
        day: "2026-11-27", firstSeenDay: "2026-11-27",
      });
      // Topics sharing the word "app", so the rules make a group of them and not Other.
      for (const keyword of ["app design", "app testing", "app hosting", "app support"]) {
        const key = keyword.replace(" ", "-");
        await ctx.db.insert("insightTopics", { buildId, key, name: keyword, groupKey: "", inBusiness: true, from: "PAGES", keywords: 0, volume: 0, sites: [] });
        await ctx.db.insert("insightTopicKeywords", { buildId, keyword, topicKey: key, volume: 50 });
      }
      for (const [page, pageType] of [["/app-developers/", "SERVICE"], ["/old-app-developers/", "SERVICE"], ["/brand-design/", "SERVICE"], ["/about/", "ABOUT"]] as const) {
        await ctx.db.insert("holdPages", { companyWebsiteId: build!.companyWebsiteId, page, crawled: true, shown: false, clicks: 0, ranks: false, pageType });
      }
    });
    sold.fits = { apps: "SELLS", "app-land": "READS" };
    expect((await t.action(internal.topicMapRun.finishStep, { buildId })).ok).toBe(true);
    const { topics, log } = await saved(t, buildId);
    expect(topics.apps.own).toMatchObject({ pages: [{ page: "/app-developers/", same: true }], mayBeNew: true });
    expect(topics["app-land"].own).toBeUndefined();
    expect(log).toContain("1 more are gone or send people on to another page");
    // The page that's gone is kept, so no step is about it.
    const held = await t.run(async (ctx) => await ctx.db.query("insightGroupAdvice").collect());
    expect(held.map((row) => [row.groupKey, row.gone])).toEqual([[WHOLE_WEBSITE, ["/old-app-developers/"]]]);
  });

  test("the website's key topics are its groups, and what fits none is left out with its places kept", async () => {
    const t = harness();
    const buildId = await ready(t);
    await t.run(async (ctx) => {
      const build = await ctx.db.get(buildId);
      await ctx.db.insert("keyTopics", { companyId: build!.companyId, companyWebsiteId: build!.companyWebsiteId, name: "Mobile", covers: "iPhone and Android apps", from: "PERSON", updatedAt: Date.now() });
    });
    sold.fits = { apps: "SELLS", "app-land": "OUTSIDE" };
    keySort.by = { apps: "Mobile" };
    expect((await t.action(internal.topicMapRun.finishStep, { buildId })).ok).toBe(true);
    expect(keySort.asked.map(({ key, outside, page }) => [key, outside, page]).sort()).toEqual([["app-land", true, `${YOU}/work/land-app/`], ["apps", false, `${YOU}/apps/`]]);
    const { topics } = await saved(t, buildId);
    expect(topics.apps).toMatchObject({ groupKey: "mobile", inBusiness: true });
    expect(topics["app-land"]).toMatchObject({ groupKey: "", inBusiness: false });
    const { groups, places } = await t.run(async (ctx) => ({
      groups: await ctx.db.query("insightTopicGroups").collect(),
      places: (await ctx.db.query("insightTopicKeywords").collect()).map((row) => [row.keyword, row.places?.length]),
    }));
    expect(groups.map(({ name, topics: held }) => [name, held])).toEqual([["Mobile", 1]]);
    expect(places).toEqual([["app developers", 1], ["app land", 1]]);
    // Its own topics are used as they are: nothing is read.
    expect(reader.calls).toBe(0);
  });

  test("a website with no key topics has them read from its own pages and saved", async () => {
    const t = harness();
    const buildId = await ready(t);
    reader.topics = [{ name: "Apps", covers: "iPhone and Android apps" }];
    keySort.by = { apps: "Apps" };
    expect((await t.action(internal.topicMapRun.finishStep, { buildId })).ok).toBe(true);
    const held = await t.run(async (ctx) => await ctx.db.query("keyTopics").collect());
    expect(held.map(({ name, from }) => [name, from])).toEqual([["Apps", "WEBSITE"]]);
    expect((await saved(t, buildId)).topics.apps.groupKey).toBe("apps");
  });

  test("with Jev switched off every topic counts, and the log says so", async () => {
    const t = harness();
    const buildId = await ready(t);
    expect((await t.action(internal.topicMapRun.finishStep, { buildId })).ok).toBe(true);
    const { topics, grouped, log } = await saved(t, buildId);
    expect(Object.values(topics).map((topic) => [topic.inBusiness, topic.fit])).toEqual([[true, undefined], [true, undefined]]);
    expect(grouped).toBe(2);
    expect(log).toContain("Nothing was judged, as it's switched off in Admin → Decisions.");
  });
});

describe("a build reads its own month", () => {
  const PAGE = `https://${YOU}/web-apps/`;

  /** November's build, mapped, woken at its old reading step after midnight on 1 December. */
  async function novemberBuild(t: Harness, seed: Seeded) {
    const { buildId } = await started(t, seed, "2026-11");
    await t.mutation(internal.topicMap.stepInternal, { buildId, stage: "READ" });
    await t.run(async (ctx) => {
      await ctx.db.insert("insightTopics", { buildId, key: "apps", name: "App development", groupKey: "g1", inBusiness: true, from: "PAGES", keywords: 4, volume: 900, sites: [] });
      for (const [keyword, page] of [["web app development", "/web-apps/"], ["new apps", "/new/"], ["gone apps", "/gone/"], ["broken apps", "/broken/"]] as const) {
        await ctx.db.insert("insightTopicKeywords", { buildId, keyword, topicKey: "apps", volume: 100 });
        await ctx.db.insert("siteKeywordRanks", {
          websiteId: seed.websiteId, locationCode: UK, keyword, position: 3, band: "p01_03", page, volume: 100, volumeKnown: true, intent: "UNJUDGED", status: "SAME", change: 0,
          day: "2026-11-27", firstSeenDay: "2026-11-27",
        });
      }
      // Read in November already: not read again, though the clock says December.
      await ctx.db.insert("topicPageReads", {
        url: PAGE, landedUrl: PAGE, host: YOU, month: "2026-11", status: "READ", words: 100, headings: [], links: [], figures: 0, author: false, dates: [], updated: [], faq: false, text: "", readAt: Date.now(),
      });
    });
    return buildId;
  }

  test("a build woken at the reading step taken out on 9 December 2026 reads no page and goes on to What to do", async () => {
    const t = harness();
    vi.setSystemTime(Date.parse("2026-12-01T00:05:00Z"));
    const seed = await seeded(t);
    const buildId = await novemberBuild(t, seed);

    const result = await t.action(internal.topicMapRun.readStep, { buildId });
    expect(result.ok).toBe(true);
    // Nothing is bought or read: a topic has no page of its own to read for.
    expect(fetched.urls).toEqual([]);
    const reads = await t.run(async (ctx) => (await ctx.db.query("topicPageReads").collect()).map((row) => row.url));
    expect(reads).toEqual([PAGE]);
    expect(await buildOf(t, buildId)).toMatchObject({ status: "RUNNING", stage: "ADVISE" });
  });

  test("the build's month, its year and its first day", async () => {
    const { buildMonth } = await import("./utils/topicPages");
    expect(buildMonth("2026-11")).toEqual({ month: "2026-11", year: "2026", from: "2026-11-01" });
    expect(buildMonth("2026-12")).toEqual({ month: "2026-12", year: "2026", from: "2026-12-01" });
  });

  test("a build's state carries its month to every step", async () => {
    const t = harness();
    const seed = await seeded(t);
    const { buildId } = await started(t, seed, "2026-11");
    expect((await t.query(internal.topicMap.buildStateInternal, { buildId }))?.month).toBe("2026-11");
  });
});

describe("reads that stay inside one query", () => {
  /** A page read of about `bytes` of words. */
  const bigRead = (url: string, bytes: number) => ({
    url, landedUrl: url, host: YOU, month: "2026-12", status: "READ" as const, words: 100, headings: [], links: [], figures: 0, author: false,
    dates: [], updated: [], faq: false, text: "x".repeat(bytes), readAt: 0,
  });

  test("a landing lookup through big page reads stops at its share and says how far it got", async () => {
    const t = harness();
    const urls = Array.from({ length: 8 }, (_, at) => `https://${YOU}/page-${at}/`);
    await t.run(async (ctx) => { for (const url of urls) await ctx.db.insert("topicPageReads", bigRead(url, 790_000)); });
    const first = await t.query(internal.topicPages.unlandedInternal, { urls, month: "2026-12" });
    expect(first.checked).toBeGreaterThan(0);
    expect(first.checked).toBeLessThan(urls.length);
    // A page read whole this month has landed: none is left to check.
    expect(first.left).toEqual([]);
    const rest = await t.query(internal.topicPages.unlandedInternal, { urls: urls.slice(first.checked), month: "2026-12" });
    expect(rest.left).toEqual([]);
  });

  test("a list read stops at its share of rows or bytes and says it was cut", async () => {
    const { rowsWithin } = await import("./topicReads");
    async function* rows(count: number, size = 10) { for (let at = 0; at < count; at += 1) yield { at, words: "x".repeat(size) }; }
    expect(await rowsWithin([rows(3), rows(2)], { rows: 10, bytes: 10_000 })).toMatchObject({ cut: false });
    expect((await rowsWithin([rows(3), rows(2)], { rows: 10, bytes: 10_000 })).rows).toHaveLength(5);
    const byRows = await rowsWithin([rows(30)], { rows: 10, bytes: 10_000 });
    expect([byRows.rows.length, byRows.cut]).toEqual([10, true]);
    const byBytes = await rowsWithin([rows(30, 1_000)], { rows: 100, bytes: 5_000 });
    expect(byBytes.cut).toBe(true);
    expect(byBytes.rows.length).toBeLessThan(10);
  });

  test("one of your pages reads only its own keywords once each keyword's own page is saved", async () => {
    const t = harness();
    const seed = await seeded(t);
    const ids = await t.run(async (ctx) => {
      const now = Date.now();
      const userId = await ctx.db.insert("users", { name: "Member", email: "member@test.com", role: "ADMIN" as const, companyId: seed.companyId, createdAt: now });
      const buildId = await ctx.db.insert("insightTopicBuilds", {
        companyId: seed.companyId, companyWebsiteId: seed.holdId, websiteId: seed.websiteId, locationCode: UK, month: "2026-11", status: "DONE",
        sites: [{ websiteId: seed.websiteId, host: YOU }], keywords: 3, topics: 1, groups: 1, brand: 0, unrelated: 0, byPages: 3, byAi: 0, startedAt: now, finishedAt: now,
      });
      await ctx.db.insert("insightTopics", { buildId, key: "apps", name: "App development", groupKey: "g1", inBusiness: true, from: "PAGES", keywords: 3, volume: 900, sites: [] });
      for (const keyword of ["web app development", "web app agency", "app developers"]) await ctx.db.insert("insightTopicKeywords", { buildId, keyword, topicKey: "apps", volume: 100 });
      return { buildId, userId };
    });
    // Each keyword's places saved, its own page with them, as the grouping step saves them.
    await t.mutation(internal.topicMap.saveKeywordPlacesInternal, { buildId: ids.buildId, keywords: [
      { keyword: "web app development", places: [{ site: 0, position: 2, page: "/web-apps/" }] },
      { keyword: "web app agency", places: [{ site: 1, position: 1, page: "/web/" }, { site: 0, position: 9, page: "/web-apps" }] },
      { keyword: "app developers", places: [{ site: 0, position: 5, page: "/" }] },
    ] });
    await t.mutation(internal.topicMap.finishBuildInternal, { buildId: ids.buildId, ownPagesSaved: true });
    const own = await t.run(async (ctx) => (await ctx.db.query("insightTopicKeywords").collect()).map((row) => [row.keyword, row.ownPage]).sort());
    expect(own).toEqual([["app developers", "/"], ["web app agency", "/web-apps/"], ["web app development", "/web-apps/"]]);

    const member = t.withIdentity({ subject: ids.userId });
    const read = await member.query(api.topicPageScreens.yourTopicPage, { siteId: seed.holdId, page: "/web-apps/" });
    expect(read?.rows.map((row) => row.keyword)).toEqual(["web app agency", "web app development"]);
    expect(read?.page).toBe("/web-apps");
    expect(read?.cut).toBeUndefined();
  });
});

