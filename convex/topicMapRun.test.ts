import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { STALLED_FOR_GOOD_MS } from "./topicMap";
import { useFixedDay } from "@/src/test/realTime";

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
vi.mock("./typesafeProviderService", async (original) => ({
  ...(await original<typeof import("./typesafeProviderService")>()),
  askTypesafe: async () => {
    jev.asked += 1;
    throw new Error("Jev couldn't be reached.");
  },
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
    expect(lines.find((line) => line.startsWith("Asked Jev about the doubtful keywords"))).toMatch(/7 doubts to decide\. The rules decided 7 \(7 as it's switched off in Admin → Decisions\)/);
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

describe("a build reads its own month", () => {
  const PAGE = `https://${YOU}/web-apps/`;
  const NEW_PAGE = `https://${YOU}/new/`;
  const GONE = `https://${YOU}/gone/`;
  const BROKEN = `https://${YOU}/broken/`;

  /** November's build, mapped, reaching its reading step after midnight on 1 December. */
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

  test("a step after midnight at the month's end reads and saves the build's month, never the clock's", async () => {
    const t = harness();
    vi.setSystemTime(Date.parse("2026-12-01T00:05:00Z"));
    const seed = await seeded(t);
    const buildId = await novemberBuild(t, seed);

    const result = await t.action(internal.topicMapRun.readStep, { buildId });
    expect(result.ok).toBe(true);
    // November's read page isn't read again; the others are, and saved as November's.
    expect(fetched.urls.sort()).toEqual([BROKEN, GONE, NEW_PAGE]);
    const reads = await t.run(async (ctx) => (await ctx.db.query("topicPageReads").collect()).map((row) => [row.url, row.month, row.status]));
    expect(reads.sort()).toEqual([
      [BROKEN, "2026-11", "FAILED"],
      [GONE, "2026-11", "FAILED"],
      [NEW_PAGE, "2026-11", "READ"],
      [PAGE, "2026-11", "READ"],
    ].sort());
    // A page that couldn't be saved is passed over, and the build goes on to measuring.
    expect(await t.run(async (ctx) => (await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", BROKEN).eq("month", "2026-11")).first())?.why)).toMatch(/couldn't be saved/);
    expect(await buildOf(t, buildId)).toMatchObject({ status: "RUNNING", stage: "MEASURE" });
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

  test("a lookup of big page reads stops at its share and says how far it got", async () => {
    const t = harness();
    const urls = Array.from({ length: 8 }, (_, at) => `https://${YOU}/page-${at}/`);
    await t.run(async (ctx) => { for (const url of urls) await ctx.db.insert("topicPageReads", bigRead(url, 790_000)); });
    const first = await t.query(internal.topicPages.readThisMonthInternal, { urls, month: "2026-12" });
    expect(first.checked).toBeGreaterThan(0);
    expect(first.checked).toBeLessThan(urls.length);
    expect(first.done).toEqual(urls.slice(0, first.checked));
    // The next lookup goes on from there and finds the rest.
    const rest = await t.query(internal.topicPages.readThisMonthInternal, { urls: urls.slice(first.checked), month: "2026-12" });
    expect([...first.done, ...rest.done]).toEqual(urls);
    const facts = await t.query(internal.topicMeasures.pageFactsInternal, { urls, month: "2026-12" });
    expect(facts.checked).toBe(first.checked);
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

  test("a measured topic's keywords are read a page at a time", async () => {
    const t = harness();
    const seed = await seeded(t);
    const { buildId } = await started(t, seed);
    await t.run(async (ctx) => {
      await ctx.db.insert("insightTopics", { buildId, key: "apps", name: "App development", groupKey: "g1", inBusiness: true, from: "PAGES", keywords: 2, volume: 900, sites: [] });
      await ctx.db.insert("insightTopics", { buildId, key: "flights", name: "Cheap flights", groupKey: "g1", inBusiness: false, from: "AI", keywords: 1, volume: 50, sites: [] });
      await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "web app development", topicKey: "apps", volume: 500, subtopicKey: "web" });
      await ctx.db.insert("insightTopicKeywords", { buildId, keyword: "app developers", topicKey: "apps", volume: 100 });
    });
    expect(await t.query(internal.topicMap.measuredInternal, { buildId })).toEqual([{ key: "apps", name: "App development" }]);
    const page = await t.query(internal.topicMap.topicKeywordPageInternal, { buildId, topicKey: "apps", cursor: null });
    expect(page.done).toBe(true);
    // A row an older build filed under a subtopic is read without it: subtopics went on 9 December 2026.
    expect(page.rows).toEqual([{ keyword: "app developers", volume: 100 }, { keyword: "web app development", volume: 500 }]);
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

describe("a page read always fits one row", () => {
  test("a huge page in another alphabet, with thousands of links and headings, is cut to fit and saved", async () => {
    const { fitPageRead, rowBytes, ROW_BYTES_MOST, READ_PARTS_MOST } = await import("./utils/topicPages");
    const huge = {
      url: `https://${YOU}/huge/`, landedUrl: `https://${YOU}/huge/`, host: YOU, month: "2026-12", status: "READ" as const, words: 1, figures: 0, author: false, faq: false,
      title: "Ж".repeat(2_000),
      headings: Array.from({ length: 1_000 }, (_, at) => ({ level: 2, text: `Заголовок ${at} ${"Ж".repeat(300)}` })),
      links: Array.from({ length: 2_000 }, (_, at) => ({ to: `https://${YOU}/page-${at}/`, words: "ссылка ".repeat(30) })),
      dates: Array.from({ length: 50 }, () => "2026-12-01"),
      updated: [],
      // 400,000 characters of three bytes each: past a row's megabyte on its own.
      text: "日本語".repeat(133_334),
    };
    const fitted = fitPageRead(huge);
    expect(rowBytes(fitted)).toBeLessThanOrEqual(ROW_BYTES_MOST);
    expect(fitted.cut).toBe(true);
    expect(fitted.headings.length).toBeLessThanOrEqual(READ_PARTS_MOST.headings);
    expect(fitted.links.length).toBeLessThanOrEqual(READ_PARTS_MOST.links);
    expect(fitted.text.length).toBeGreaterThan(0);
    expect(huge.text.startsWith(fitted.text)).toBe(true);

    const t = harness();
    await t.mutation(internal.topicPages.savePageReadInternal, { read: huge });
    const saved = await t.run(async (ctx) => await ctx.db.query("topicPageReads").first());
    expect(saved?.cut).toBe(true);
    expect(rowBytes(saved)).toBeLessThan(1_000_000);
  });

  test("a page that fits is kept whole", async () => {
    const { fitPageRead } = await import("./utils/topicPages");
    const read = { url: "u", landedUrl: "u", host: YOU, month: "2026-12", status: "READ" as const, words: 3, figures: 0, author: false, faq: false, headings: [{ level: 1, text: "Hi" }], links: [{ to: "https://a/", words: "a" }], dates: [], updated: [], text: "Three short words" };
    expect(fitPageRead(read)).toEqual(read);
  });
});
