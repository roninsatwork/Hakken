import { convexTest } from "convex-test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { ask } from "./insightsAsk";
import { askMapSearches, askTexts, prepareStepJudge } from "./topicStepJudge";
import { systemFor } from "./topicalAuthorityRun";
import { purgeHoldMaps } from "./topicalMaps";
import { askedCostUsd } from "./topicalMapsFull";
import { BARE_NAME, JEV_NO, RESULTS_ASKED_AT_ONCE } from "./utils/topicalMapsFull";
import { useFixedDay } from "../src/test/realTime";

/**
 * A website's full topical map made, searches first (topical-maps-full-map-plan-2026-12-11.md): Visibility's ideas for each
 * key topic's seeds, cleaned, grouped by the specialist and held to Google's first page, the website's pages set against the
 * map by Jev, then links, the plan by month and how much it covers, with no advice. The AI and Jev are stubbed, and every idea and
 * results page is saved beforehand, so nothing here is paid for.
 */
vi.mock("./insightsAsk", async (importOriginal) => ({ ...(await importOriginal<typeof import("./insightsAsk")>()), ask: vi.fn() }));
vi.mock("./topicStepJudge", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicStepJudge")>()), prepareStepJudge: vi.fn(), askTexts: vi.fn(), askMapSearches: vi.fn() }));
vi.mock("./topicalAuthorityRun", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicalAuthorityRun")>()), systemFor: vi.fn() }));
const insights = vi.hoisted(() => ({ on: true }));
vi.mock("./topicResults", async (original) => ({ ...(await original<typeof import("./topicResults")>()), insightsOn: async () => insights.on }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const [asked, texts, prepared, system, mapSearches] = [vi.mocked(ask), vi.mocked(askTexts), vi.mocked(prepareStepJudge), vi.mocked(systemFor), vi.mocked(askMapSearches)];
const WHY = "People search for this by name. It helps them find you.";
const page = (name: string, kind: string, group: string | null, searches: string[], feeds: string | null = null) => ({ name, kind, group, feeds, searches, why: WHY });
const GROUPED = {
  groups: ["Platforms", "Costs"],
  pages: [
    page("Mobile apps", "SELLS", null, ["mobile app developers", "mobile apps"]),
    page("iPhone app development", "SELLS", "Platforms", ["iphone app development", "iphone app developers", "iphone apps"]),
    page("Android app development", "SELLS", "Platforms", ["android app development", "android apps"]),
    page("How much does an app cost", "GUIDE", "Costs", ["how much does an app cost"], "Mobile apps"),
    page("An app we built", "CASE_STUDY", "Platforms", [], "iPhone app development"),
  ],
  leftOut: [],
};
/** Sent back as "android apps" shares none of Google's top 10 with its page, the specialist leaves it out. */
const MENDED = {
  ...GROUPED,
  pages: GROUPED.pages.map((each) => (each.name === "Android app development" ? { ...each, searches: ["android app development"] } : each)),
  leftOut: [{ search: "android apps", why: "People want the phones, not a developer." }],
};
const brief = (name: string, words: string[], extra: Record<string, string[]> = {}) => ({ name, who: "People who want an app made for their business.", headings: ["What it is", "How it works", "What it costs", "Ask us"], questions: [], words, proof: [], change: [], ...extra });
const BRIEFS = {
  briefs: [
    brief("iPhone app development", ["iphone app development", "iphone app developers", "iphone apps"], { proof: ["A named client's app", "Reviews"] }),
    brief("Android app development", ["android app development"], { proof: ["A named client's app", "Reviews"], change: ["Add prices", "Add a client's result"] }),
    brief("How much does an app cost", ["how much does an app cost", "app development cost uk"], { questions: ["How much does it cost to make an app?"] }),
    brief("An app we built", []),
  ],
};
const answerFor = (what: string) => (what.startsWith("briefs") ? BRIEFS : what.includes("held to Google") ? MENDED : GROUPED);

/** Each seed's ideas, held from this month so nothing is bought: [terms, questions]. */
const IDEAS: Record<string, [Array<[string, number | null]>, Array<[string, number | null]>]> = {
  "mobile apps": [[["mobile app developers", 2400], ["how much does an app cost", 1900]], [["how much does an app cost", 1900]]],
  "iphone apps": [[["iphone app development", 1300], ["iphone app developers", 400]], []],
  "android apps": [[["android app development", 900]], [["what is an android app", 5]]],
  "mobile app developers": [[["ours mobile app", 50]], []],
};
/** Searches a month for the seeds, which ideas don't give. */
const FIGURES: Array<[string, number]> = [["mobile apps", 300], ["iphone apps", 500], ["android apps", 400]];
/** Google's first page for each search this month: [address, …], Google's questions and related searches. */
const FIRST_PAGES: Record<string, { urls: string[]; questions?: string[]; related?: string[] }> = {
  "mobile app developers": { urls: ["https://ours.example/mobile-app-developers/", "https://a.com/x"] },
  "mobile apps": { urls: ["https://a.com/x", "https://b.com/y"] },
  "iphone app development": { urls: ["https://c.com/ios", "https://d.com/"] },
  "iphone app developers": { urls: ["https://c.com/ios"] },
  "iphone apps": { urls: ["https://c.com/ios", "https://e.com/"] },
  "android app development": { urls: ["https://f.com/android"] },
  "android apps": { urls: ["https://g.com/"] },
  "how much does an app cost": { urls: ["https://h.com/cost"], questions: ["How much does it cost to make an app?"], related: ["app development cost uk"] },
};

beforeEach(() => {
  useFixedDay("2026-12-11");
  insights.on = true;
  for (const mock of [asked, texts, prepared, system, mapSearches]) mock.mockReset();
  system.mockResolvedValue(Object.assign((format: string) => `WIKI ${format}`, { bare: (format: string) => format, chars: 4 }));
  prepared.mockResolvedValue({ modes: { "insights.page-check": "ACT" }, model: { modelId: "m1", providerKey: "google-decisions", providerModelId: "judge-model", source: "default" } as never } as never);
  asked.mockImplementation(async (_ctx, _run, _member, what) => answerFor(what));
  // Jev says the website's page is the main page and the Android page, and no other.
  texts.mockImplementation(async (_ctx, _run, _prepared, checks, asks) => asks.map(({ key }) => ({ key, yes: Object.fromEntries(checks.map((check) => [check.key, ["mobile-apps/mobile-apps", "mobile-apps/android-app-development"].includes(key) ? 0.9 : 0.1])) })));
});
afterEach(() => { vi.useRealTimers(); });

async function seeded(t: Harness, firstPages = FIRST_PAGES) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ours", createdAt: now });
    const websiteId = await ctx.db.insert("websites", { host: "ours.example", displayHost: "ours.example", firstSeenAt: now });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    await ctx.db.insert("agents", { name: "Topics", systemKey: "INSIGHTS_TOPICAL_AUTHORITY", modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now });
    await ctx.db.insert("aiModels", { modelId: "model-test", providerKey: "google", providerModelId: "model-test", displayName: "Test", isEnabled: true, isDefault: true, status: "ACTIVE", supportedUseCases: ["agent"], lastSyncedAt: now, standardInputCostBelow200k: 4, outputResponseCost: 15 });
    await ctx.db.insert("keyTopics", { companyId, companyWebsiteId: holdId, name: "Mobile apps", covers: "iPhone and Android apps", from: "PERSON", updatedAt: now });
    await ctx.db.insert("holdPages", { companyWebsiteId: holdId, page: "/mobile-app-developers/", title: "Mobile App Developers", crawled: true, shown: true, clicks: 9, ranks: true, pageType: "SERVICE" });
    await ctx.db.insert("holdPages", { companyWebsiteId: holdId, page: "/android-app-development/", title: "Android App Development", crawled: true, shown: true, clicks: 3, ranks: true, pageType: "SERVICE" });
    for (const [keyword, [terms, questions]] of Object.entries(IDEAS)) {
      for (const [kind, rows] of [["TERMS", terms], ["QUESTIONS", questions]] as const) {
        await ctx.db.insert("researchIdeas", { keyword, locationCode: 2826, kind, boughtAt: now - 86_400_000, sandbox: false, limit: 100, total: rows.length, rows: rows.map(([idea, volume]) => ({ keyword: idea, volume, difficulty: null, intent: null, cpc: null })) });
      }
    }
    const pullId = await ctx.db.insert("seoDataPulls", { operationId: "volume", family: "keywords", mode: "LIVE", taskArgsJson: "{}", status: "READY", tag: "t", costUsd: 0, sandbox: false, submittedAt: now });
    for (const [keyword, volume] of FIGURES) await ctx.db.insert("searchVolumes", { keyword, locationCode: 2826, volume, cpc: null, competition: null, trend: [], checkedDay: "2026-12-01", pullId, updatedAt: now });
    for (const [keyword, held] of Object.entries(firstPages)) {
      await ctx.db.insert("siteSerpPages", {
        keyword, locationCode: 2826, day: "2026-12-05", pullId, resultCount: held.urls.length, features: [], aiOverviewDomains: [], localPackDomains: [], createdAt: now,
        results: held.urls.map((url, at) => ({ position: at + 1, domain: new URL(url).hostname, url })), questions: held.questions ?? [], related: held.related ?? [],
      });
    }
    // The website's pages read this month: the main page links to the Android page in its words.
    const read = (url: string, links: string[], headings: string[]) => ctx.db.insert("topicPageReads", {
      url, landedUrl: url, host: "ours.example", month: "2026-12", status: "READ", words: 400, headings: headings.map((text) => ({ level: 2, text })), links: links.map((to) => ({ to, words: "apps" })),
      figures: 0, author: false, dates: [], updated: [], faq: false, text: "", readAt: now,
    });
    await read("https://ours.example/mobile-app-developers/", ["https://ours.example/android-app-development/"], ["Mobile apps"]);
    await read("https://ours.example/android-app-development/", [], ["Android apps", "Our work"]);
    await ctx.db.insert("searchConsolePeriods", {
      companyWebsiteId: holdId, searchType: "web", list: "query", period: "last3Months", which: "NOW", part: 0, from: "2026-09-10", to: "2026-12-09",
      keys: ["mobile app developers", "iphone app development", "ours"], clicks: [12, 3, 40], impressions: [400, 100, 900], positionSums: [3200, 2500, 1800],
      tops: ["https://ours.example/mobile-app-developers/", "https://ours.example/mobile-app-developers/", "https://ours.example/"], builtAt: now,
    });
    return { companyId, holdId };
  });
}

const start = (t: Harness, holdId: Id<"companyWebsites">, only?: string) => t.mutation(internal.topicalMaps.startMapInternal, { companyWebsiteId: holdId, ...(only ? { only } : {}) });
/** Each step of the build run in turn, as its scheduler would, until it finishes or stops. */
async function made(t: Harness, buildId: Id<"insightMapBuilds">) {
  for (let step = 0; step < 30; step += 1) {
    const build = await t.run(async (ctx) => await ctx.db.get(buildId));
    if (build?.status !== "RUNNING") return build;
    await t.action(internal.topicalMapsRun.mapStep, { buildId });
  }
  return await t.run(async (ctx) => await ctx.db.get(buildId));
}
const pagesOf = (t: Harness, buildId: Id<"insightMapBuilds">) => t.run(async (ctx) => await ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", buildId)).collect());
const byKey = async (t: Harness, buildId: Id<"insightMapBuilds">) => Object.fromEntries((await pagesOf(t, buildId)).map((row) => [row.key, row]));

test("a map made searches first: ideas cleaned, grouped, held to Google, matched, linked, planned and covered, with no advice", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  const buildId = (await start(t, holdId))!;
  const build = await made(t, buildId);
  expect(build).toMatchObject({ status: "DONE", full: true, topics: [{ name: "Mobile apps", done: true, seeds: ["mobile apps", "iphone apps", "android apps", "mobile app developers"] }] });
  // Nothing was bought: every seed's ideas and every search's first page were held.
  expect(await t.run(async (ctx) => (await ctx.db.query("seoDataPulls").collect()).filter((pull) => pull.status === "PENDING").length)).toBe(0);
  expect(asked.mock.calls[0]?.[4]).toContain("WIKI");
  expect(asked.mock.calls[0]?.[5]).toContain("mobile app developers (2400)");
  // Every search is on one page or left out, with why.
  const leftOut = await t.run(async (ctx) => await ctx.db.query("insightMapLeftOut").collect());
  expect(Object.fromEntries(leftOut.map((row) => [row.search, [row.step, row.why]]))).toEqual({
    "what is an android app": ["CLEAN", "Fewer than 10 people search for it a month."],
    "ours mobile app": ["CLEAN", "It searches for this business by name."],
    "android apps": ["GROUP", "People want the phones, not a developer."],
  });
  const rows = await byKey(t, buildId);
  expect(rows["mobile-apps"]).toMatchObject({ status: "HAVE", page: "/mobile-app-developers/", side: "SELLS", mainSearch: "mobile app developers", volume: 2700 });
  // You have the Android page, but Google doesn't show it on its first page for its main search.
  expect(rows["android-app-development"]).toMatchObject({ status: "IMPROVE", page: "/android-app-development/", group: "Platforms" });
  expect(rows["how-much-does-an-app-cost"]).toMatchObject({ status: "WRITE", side: "AROUND", feeds: "mobile-apps" });
  // No advice is written in advance: it comes only when someone presses the eye (Anthony, 12 December 2026).
  expect(Object.values(rows).filter((row) => row.brief)).toEqual([]);
  expect(asked.mock.calls.filter((call) => String(call[3]).startsWith("briefs"))).toEqual([]);
  // The plan: the page to improve first, then the rest, all the month after the map at 6 a month.
  expect(["android-app-development", "iphone-app-development", "how-much-does-an-app-cost", "an-app-we-built"].map((key) => rows[key]?.month)).toEqual(["2027-01", "2027-01", "2027-01", "2027-01"]);
  expect(rows["mobile-apps"]?.month).toBeUndefined();
  const links = await t.run(async (ctx) => await ctx.db.query("insightMapLinks").collect());
  expect(links.map((link) => `${link.from}>${link.to} ${link.rule} ${link.have}`).sort()).toEqual([
    "an-app-we-built>iphone-app-development WORK false",
    "android-app-development>mobile-apps MAIN false",
    "how-much-does-an-app-cost>mobile-apps FEEDS false",
    "iphone-app-development>an-app-we-built WORK false",
    "iphone-app-development>mobile-apps MAIN false",
    "mobile-apps>android-app-development MAIN true",
    "mobile-apps>how-much-does-an-app-cost FEEDS false",
    "mobile-apps>iphone-app-development MAIN false",
  ]);
  // Google shows the website on its first page for "mobile app developers" alone: 2,400 of 7,700 searches a month.
  const covers = await t.run(async (ctx) => await ctx.db.query("insightMapCovers").collect());
  expect(covers.find((cover) => cover.groupKey === "")).toMatchObject({ month: "2026-12", searches: 7, volume: 7700, share: 2400 / 7700 });
  expect(build).toMatchObject({ cover: 2400 / 7700, pace: 6, pagesRead: 2, pagesUnread: 0 });
});

/**
 * Topics Compared's last build, with Jev's sort of Mobile apps into two small topics. The website is found for "mobile app
 * developers" and "how much does an app cost"; only a tracked website is found for "react native developers".
 */
async function sortedByJev(t: Harness, holdId: Id<"companyWebsites">) {
  await t.run(async (ctx) => {
    const now = Date.now();
    const hold = (await ctx.db.get(holdId))!;
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId: hold.companyId, companyWebsiteId: holdId, websiteId: hold.websiteId, locationCode: 2826, month: "2026-12", status: "DONE", sites: [],
      keywords: 3, topics: 2, groups: 1, brand: 0, unrelated: 0, byPages: 3, byAi: 0, startedAt: now,
    });
    await ctx.db.insert("insightTopicGroups", { buildId, key: "mobile-apps", name: "Mobile apps", topics: 2 });
    for (const [key, name] of [["app-developers", "App developers"], ["app-costs", "App costs"]]) {
      await ctx.db.insert("insightTopics", { buildId, key, name, groupKey: "mobile-apps", inBusiness: true, from: "PAGES", keywords: 1, volume: 0, sites: [] });
    }
    const keywords: Array<[string, string, number, string | null]> = [
      ["mobile app developers", "app-developers", 2400, "/mobile-app-developers/"],
      ["react native developers", "app-developers", 800, null],
      ["how much does an app cost", "app-costs", 1900, "/app-cost/"],
      ["app dev cost", "app-costs", 400, "/app-cost/"],
    ];
    for (const [keyword, topicKey, volume, ownPage] of keywords) await ctx.db.insert("insightTopicKeywords", { buildId, keyword, topicKey, volume, ...(ownPage ? { ownPage } : {}) });
    for (const kind of ["TERMS", "QUESTIONS"] as const) await ctx.db.insert("researchIdeas", { keyword: "app dev cost", locationCode: 2826, kind, boughtAt: now - 86_400_000, sandbox: false, limit: 100, total: 0, rows: [] });
  });
}

// Anthony, 11 December 2026: "yes use jev on topical maps", "Topics Compared uses competitors, topical maps does not", and
// then "Use both".
test("a map starts from the key topic's own words, then Jev's sort, with only the searches the website itself is found for", async () => {
  const t = harness();
  const { holdId } = await seeded(t, { ...FIRST_PAGES, "app dev cost": { urls: ["https://h.com/cost"] } });
  await sortedByJev(t, holdId);
  const withCost = (answer: typeof MENDED) => ({ ...answer, pages: answer.pages.map((each) => (each.name === "How much does an app cost" ? { ...each, searches: [...each.searches, "app dev cost"] } : each)) });
  asked.mockImplementation(async (_ctx, _run, _member, what) => (what.startsWith("briefs") ? BRIEFS : what.includes("held to Google") ? withCost(MENDED) : withCost(GROUPED)));
  const build = await made(t, (await start(t, holdId))!);
  // Its own words first, then the sort's: "how much does an app cost" has six words, too many for a seed.
  expect(build).toMatchObject({ status: "DONE", method: 3, topics: [{ seeds: ["mobile apps", "iphone apps", "android apps", "mobile app developers", "app dev cost"] }] });
  expect((await byKey(t, build!._id))["how-much-does-an-app-cost"]?.searches.map((each) => each.search)).toContain("app dev cost");
  const everywhere = JSON.stringify([build, await t.run(async (ctx) => await ctx.db.query("insightMapLeftOut").collect())]);
  expect(everywhere).not.toContain("react native developers");
});

// The stopped map of 12 December 2026: keyword ideas for "ai" brought "gimi ai" at 1,000,000 a month and "is shopify down".
test("Jev's no leaves a search out before the specialist gets them, its likeliest answer counts, and its answers are kept", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  await t.run(async (ctx) => {
    const row = (await ctx.db.query("researchIdeas").collect()).find((each) => each.keyword === "mobile apps" && each.kind === "TERMS")!;
    await ctx.db.patch(row._id, { rows: [...row.rows, { keyword: "free app maker", volume: 8_100, difficulty: null, intent: null, cpc: null }, { keyword: "is app store down", volume: 2_900, difficulty: null, intent: null, cpc: null }] });
  });
  prepared.mockResolvedValue({ modes: { "insights.page-check": "ACT", "insights.map-search": "ACT" }, model: { modelId: "m1", providerKey: "google-decisions", providerModelId: "judge-model", source: "default" } as never } as never);
  // Sure of "free app maker", not sure of "is app store down", and couldn't be reached for "iphone app developers".
  const said: Record<string, { fits: boolean | null | undefined; likely: number | null }> = {
    "free app maker": { fits: false, likely: 0.1 }, "is app store down": { fits: null, likely: 0.4 }, "iphone app developers": { fits: undefined, likely: null },
  };
  mapSearches.mockImplementation(async (_ctx, _run, _prepared, asks) => asks.map(({ search }) => ({ search, ...(said[search] ?? { fits: true, likely: 0.9 }) })));
  const build = await made(t, (await start(t, holdId))!);
  expect(build).toMatchObject({ status: "DONE" });
  // The key topic's own words are asked about too. A search under the floor or with the business's name isn't.
  const askedAbout = mapSearches.mock.calls.flatMap((call) => call[3].map((each) => each.search)).sort();
  expect(askedAbout).toEqual(["android app development", "android apps", "free app maker", "how much does an app cost", "iphone app developers", "iphone app development", "iphone apps", "is app store down", "mobile apps"]);
  expect(mapSearches.mock.calls[0]?.[3][0]).toMatchObject({ business: { address: "ours.example" }, topic: { name: "Mobile apps", covers: "iPhone and Android apps" } });
  const leftOut = Object.fromEntries((await t.run(async (ctx) => await ctx.db.query("insightMapLeftOut").collect())).map((row) => [row.search, row.why]));
  expect(leftOut["free app maker"]).toBe(JEV_NO);
  expect(leftOut["is app store down"]).toBe(JEV_NO);
  expect(leftOut["iphone app developers"]).toBeUndefined();
  // What Jev answered is kept, so a later map asks only what's new; what it couldn't be reached for isn't.
  const kept = await t.run(async (ctx) => await ctx.db.query("insightMapFits").collect());
  expect(kept.map((row) => row.search).sort()).toEqual(["android app development", "android apps", "free app maker", "how much does an app cost", "iphone app development", "iphone apps", "is app store down", "mobile apps"]);
  expect(kept.find((row) => row.search === "is app store down")).toMatchObject({ likely: 0.4, covers: "iPhone and Android apps" });
  expect(kept.find((row) => row.search === "is app store down")?.fits).toBeUndefined();
});

test("with Jev's check on searches off, the code alone cleans them and nothing is asked", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  const build = await made(t, (await start(t, holdId))!);
  expect(build).toMatchObject({ status: "DONE" });
  expect(mapSearches).not.toHaveBeenCalled();
  expect(await t.run(async (ctx) => (await ctx.db.query("insightMapFits").collect()).length)).toBe(0);
});

test("a key topic on a map whose searches were chosen another way is made again, not carried on", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  const first = (await start(t, holdId))!;
  await made(t, first);
  await t.run(async (ctx) => await ctx.db.patch(first, { method: undefined }));
  asked.mockClear();
  const again = await made(t, (await start(t, holdId))!);
  expect(again?.topics[0]?.carried).toBeUndefined();
  expect(asked).toHaveBeenCalled();
});

test("a key topic that hasn't changed is carried on, and Jev's answers kept, so the next map asks nothing", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  await made(t, (await start(t, holdId))!);
  asked.mockClear();
  texts.mockClear();
  const again = (await start(t, holdId))!;
  expect(await made(t, again)).toMatchObject({ status: "DONE", topics: [{ carried: true }] });
  expect(asked).not.toHaveBeenCalled();
  expect(texts).not.toHaveBeenCalled();
  const rows = await byKey(t, again);
  expect(rows["mobile-apps"]).toMatchObject({ status: "HAVE", sure: 0.9 });
  expect(rows["iphone-app-development"]?.searches.map((each) => each.search)).toEqual(["iphone app development", "iphone app developers", "iphone apps"]);
});

test("a single name in what a key topic covers comes off a carried page, and the page's most searched left leads it", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  const first = (await start(t, holdId))!;
  await made(t, first);
  // The key topic took in Flutter too when the last map was made: "flutter" is a single name in it.
  const covers = "iPhone and Android apps, Flutter";
  await t.run(async (ctx) => {
    for (const row of await ctx.db.query("keyTopics").collect()) await ctx.db.patch(row._id, { covers });
    const build = (await ctx.db.get(first))!;
    await ctx.db.patch(first, { topics: build.topics.map((each) => ({ ...each, covers })) });
    const row = (await ctx.db.query("insightMapPages").collect()).find((each) => each.buildId === first && each.key === "iphone-app-development")!;
    await ctx.db.patch(row._id, { searches: [{ search: "flutter", volume: 90_000 }, ...row.searches], mainSearch: "flutter" });
  });
  const again = (await start(t, holdId))!;
  expect(await made(t, again)).toMatchObject({ status: "DONE", topics: [{ carried: true }] });
  const page = (await byKey(t, again))["iphone-app-development"];
  expect(page?.searches.map((each) => each.search)).not.toContain("flutter");
  expect(page?.mainSearch).toBe("iphone app development");
  const leftOut = await t.run(async (ctx) => (await ctx.db.query("insightMapLeftOut").collect()).filter((row) => row.buildId === again && row.search === "flutter"));
  expect(leftOut).toMatchObject([{ why: BARE_NAME, volume: 90_000 }]);
});

test("a person's word wins over Jev's, and is kept for the next map", async () => {
  const t = harness();
  const { companyId, holdId } = await seeded(t);
  await t.run(async (ctx) => {
    const by = await ctx.db.insert("users", { email: "admin@ours.example", name: "Admin" } as never);
    await ctx.db.insert("insightMapChoices", { companyId, companyWebsiteId: holdId, pageKey: "mobile-apps/iphone-app-development", page: "/mobile-app-developers/", by, at: Date.now() });
  });
  const buildId = (await start(t, holdId))!;
  await made(t, buildId);
  const rows = await byKey(t, buildId);
  // The person's page isn't on Google's first page for "iphone app development", so it's had and to improve.
  expect(rows["iphone-app-development"]).toMatchObject({ status: "IMPROVE", from: "PERSON", page: "/mobile-app-developers/" });
  expect(rows["mobile-apps"]).toMatchObject({ status: "WRITE" });
});

test("Visibility is asked for Google's first page it hasn't got, and the map goes on without it after an hour", async () => {
  const t = harness();
  const { "iphone apps": _left, ...firstPages } = FIRST_PAGES;
  const { holdId } = await seeded(t, firstPages);
  const buildId = (await start(t, holdId))!;
  expect((await made(t, buildId))?.status).toBe("RUNNING");
  const pulls = await t.run(async (ctx) => (await ctx.db.query("seoDataPulls").collect()).filter((pull) => pull.status === "PENDING"));
  expect(pulls.map((pull) => [pull.operationId, JSON.parse(pull.taskArgsJson).keyword, JSON.parse(pull.taskArgsJson).depth])).toEqual([["serp_google_page_one", "iphone apps", 10]]);
  // Making a map is part of the core software fee (12 December 2026): what it buys is charged to no one's credits.
  expect(pulls.every((pull) => pull.coreFee === true)).toBe(true);
  vi.advanceTimersByTime(61 * 60 * 1000);
  expect((await made(t, buildId))?.status).toBe("DONE");
});

test("a key topic the specialist can't group is tried three times, then said, and the build stops when none could be", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  asked.mockRejectedValue(new Error("busy"));
  const buildId = (await start(t, holdId))!;
  const build = await made(t, buildId);
  expect(asked).toHaveBeenCalledTimes(3);
  expect(build).toMatchObject({ status: "FAILED", topics: [{ failed: expect.stringContaining("busy"), tries: 3 }] });
  const run = await t.run(async (ctx) => await ctx.db.get(build!.runId));
  expect(run?.status).toBe("FAILED");
});

test("isn't begun with Insights off, with no key topics, for a key topic it hasn't, or while one is being made", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  insights.on = false;
  expect(await start(t, holdId)).toBeNull();
  insights.on = true;
  expect(await start(t, holdId, "Branding")).toBeNull();
  expect(await start(t, holdId, "mobile apps")).not.toBeNull();
  expect(await start(t, holdId)).toBeNull();
  await t.run(async (ctx) => { for (const topic of await ctx.db.query("keyTopics").collect()) await ctx.db.delete(topic._id); });
  expect(await t.run(async (ctx) => (await ctx.db.query("insightMapBuilds").collect()).length)).toBe(1);
});

test("a map with a key topic the last full map didn't make gets a first map's cap, and one with the same key topics a month's", async () => {
  const t = harness();
  const { companyId, holdId } = await seeded(t);
  const firstOf = async (buildId: Id<"insightMapBuilds">) => (await t.query(internal.topicalMapsFull.fullStateInternal, { buildId }))!.firstMap;
  // One key topic measured first (plan step 19), then the same key topic again: a month's cap.
  const measured = (await start(t, holdId, "mobile apps"))!;
  expect(await firstOf(measured)).toBe(true);
  expect((await made(t, measured))?.status).toBe("DONE");
  const again = (await start(t, holdId, "mobile apps"))!;
  expect(await firstOf(again)).toBe(false);
  // The whole website's map, with a key topic the measure didn't have: a first map's cap, so it isn't stopped part way.
  expect((await made(t, again))?.status).toBe("DONE");
  await t.run(async (ctx) => { await ctx.db.insert("keyTopics", { companyId, companyWebsiteId: holdId, name: "Branding", covers: "Brand design", from: "PERSON", updatedAt: Date.now() }); });
  const whole = (await start(t, holdId))!;
  expect(await firstOf(whole)).toBe(true);
});

test("each step marks the run as moving, so a long wait for Google's first pages never reads as a dead run", async () => {
  const t = harness();
  const { "iphone apps": _left, ...firstPages } = FIRST_PAGES;
  const { holdId } = await seeded(t, firstPages);
  const buildId = (await start(t, holdId))!;
  const build = (await made(t, buildId))!;
  await t.run(async (ctx) => { await ctx.db.patch(build.runId, { updatedAt: 0 }); });
  await t.mutation(internal.topicalMaps.stepInternal, { buildId, stage: build.stage, waitMs: 5 * 60 * 1000 });
  expect((await t.run(async (ctx) => await ctx.db.get(build.runId)))!.updatedAt).toBeGreaterThan(Date.now() - 60_000);
});

test("a step that stops moving is begun again twice, then the build stops, saying why", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  const buildId = (await start(t, holdId))!;
  for (let watch = 0; watch < 3; watch += 1) {
    const stepAt = (await t.run(async (ctx) => await ctx.db.get(buildId)))!.stepAt;
    await t.mutation(internal.topicalMaps.watchMap, { buildId, stepAt });
  }
  expect(await t.run(async (ctx) => await ctx.db.get(buildId))).toMatchObject({ status: "FAILED", why: expect.stringContaining("begun again twice") });
});

test("a page of the map reads its own row, the page over it, the pages under it and only its own links", async () => {
  const t = harness();
  const { companyId, holdId } = await seeded(t);
  const buildId = (await start(t, holdId))!;
  await made(t, buildId);
  const userId = await t.run(async (ctx) => await ctx.db.insert("users", { name: "Admin", email: "admin@ours.example", role: "ADMIN", companyId, createdAt: Date.now() }));
  const admin = t.withIdentity({ subject: userId });
  const rows = await pagesOf(t, buildId);
  const links = await t.run(async (ctx) => await ctx.db.query("insightMapLinks").collect());
  const main = rows.find((row) => row.key === "mobile-apps")!;
  const child = rows.find((row) => row.parentKey === main.key)!;
  const read = (await admin.query(api.topicalMapScreens.mapPage, { siteId: holdId, groupKey: main.groupKey, key: main.key }))!;
  expect(read.page.key).toBe(main.key);
  expect(read.parent).toBeNull();
  expect(read.under.length).toBeGreaterThan(0);
  expect(read.into.length + read.out.length).toBeGreaterThan(0);
  expect(read.under.map((each) => each.key).sort()).toEqual(rows.filter((row) => row.parentKey === main.key).map((row) => row.key).sort());
  expect(read.into.length + read.out.length).toBe(links.filter((link) => link.to === main.key || link.from === main.key).length);
  expect(read.into.every((link) => link.to === main.key) && read.out.every((link) => link.from === main.key)).toBe(true);
  expect((await admin.query(api.topicalMapScreens.mapPage, { siteId: holdId, groupKey: child.groupKey, key: child.key }))?.parent).toEqual({ key: main.key, name: main.name });
  expect(await admin.query(api.topicalMapScreens.mapPage, { siteId: holdId, groupKey: "no-such-topic", key: main.key })).toBeNull();
  expect(await admin.query(api.topicalMapScreens.mapLinks, { siteId: holdId, groupKey: main.groupKey })).toHaveLength(links.length);
  // A person's word on a page is found by its key alone.
  await admin.mutation(api.topicalMapScreens.chooseMapPage, { siteId: holdId, groupKey: child.groupKey, key: child.key, page: null });
  expect((await byKey(t, buildId))[child.key]).toMatchObject({ from: "PERSON", status: "WRITE" });
});

test("a removed website's maps, links, searches left out, choices, cover and places go with it", async () => {
  const t = harness();
  const { holdId } = await seeded(t);
  await made(t, (await start(t, holdId))!);
  await t.run(async (ctx) => { await purgeHoldMaps(ctx, holdId); });
  const left = await t.run(async (ctx) => await Promise.all((["insightMapBuilds", "insightMapPages", "insightMapLinks", "insightMapLeftOut", "insightMapCovers", "insightMapPlaces"] as const).map(async (table) => (await ctx.db.query(table).collect()).length)));
  expect(left).toEqual([0, 0, 0, 0, 0, 0]);
});

test("the map's spend counts what it asks Visibility to buy, at Visibility's prices", () => {
  // 3,000 first pages at $0.0006, and search figures a request of up to 1,000 at $0.06.
  expect(askedCostUsd(3_000, 0)).toBe(1.8);
  expect(askedCostUsd(0, 1)).toBe(0.06);
  expect(askedCostUsd(10, 1_001)).toBe(0.126);
  expect(askedCostUsd(0, 0)).toBe(0);
});

test("Google's first page is asked for a piece at a time, so a big map's step stays under the reads it may make", async () => {
  // Ronins' nine key topics put about 3,000 searches on one map, and asking them all in one step stopped it (12 December 2026).
  const t = harness();
  const { holdId } = await seeded(t);
  const buildId = (await start(t, holdId))!;
  const searches = Array.from({ length: RESULTS_ASKED_AT_ONCE + 1 }, (_, at) => `search ${at}`);
  await expect(t.mutation(internal.topicalMapsFull.askResultsInternal, { buildId, searches, unknown: [], last: true })).rejects.toThrow(`At most ${RESULTS_ASKED_AT_ONCE}`);
  const piece = await t.mutation(internal.topicalMapsFull.askResultsInternal, { buildId, searches: searches.slice(0, RESULTS_ASKED_AT_ONCE), unknown: [], last: false });
  expect(piece.results).toBe(RESULTS_ASKED_AT_ONCE);
  const build = await t.run(async (ctx) => await ctx.db.get(buildId));
  expect(build).toMatchObject({ resultsAsked: RESULTS_ASKED_AT_ONCE });
  expect(build?.resultsAskedAt).toBeUndefined();
});
