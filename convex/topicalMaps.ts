import { v } from "convex/values";
import { internal } from "./_generated/api";
import { markRunMoving } from "./agentRunStepWriter";
import type { Doc, Id, TableNames } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { keyTopicsOf } from "./keyTopics";
import { wholeBook } from "./searchConsolePeriodBooks";
import { readPeriod } from "./searchConsolePeriodReads";
import { normaliseKeyword } from "./seoJudgments";
import { askVolumesFor, searchVolumeOf } from "./searchVolumes";
import { businessOf, lastBuild, TOPICS_ROLE } from "./topicMap";
import { buildTopics } from "./topicReads";
import { insightsOn } from "./topicResults";
import { mapKindValidator, mapSearchValidator, mapStageValidator, mapStatusValidator, mapTopicValidator } from "./topicalMapsSchema";
import { sameName } from "./utils/keyTopics";
import { tokenPlace } from "./utils/searchConsoleTerms";
import { DEFAULT_LOCATION_CODE } from "./utils/seoLocations";
import { keyFor } from "./utils/topicMap";
import { volumeOf } from "./utils/topicalMaps";
import { MAP_METHOD } from "./utils/topicalMapsFull";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * Topical Maps' saved reads and writes (topical-maps-build-plan-2026-12-10.md, step 3). The build itself, its asks of the
 * Topical Authority specialist and of Jev, is `topicalMapsRun.ts`; the screens' reads are `topicalMapScreens.ts`.
 */

type Reader = { db: QueryCtx["db"] };
type HoldId = Id<"companyWebsites">;

/** The most one map's build may spend on the specialist, for every key topic it asks about. Nine key topics are about $1.50. */
export const MAP_MOST_USD = 3;
/** A step that hasn't moved in this long is begun again, twice at most; then the build stops and says why. */
export const WATCH_MS = 15 * 60 * 1000;
const MOST_RESTARTS = 2;
/** Searches a month a key topic's ask is handed from its topic build, the most searched first. */
const TOPIC_SEARCHES = 80;
/** Search Console's pages read for the matching, the most shown first, and each one's searches. */
const SC_PAGES = 1_500;
const SC_SEARCHES_A_PAGE = 40;
/** Builds a website keeps: this month's and the last few, so a carried key topic has its pages to carry. */
const BUILDS_KEPT = 3;
/** Topics Compared's groups read to find a key topic's: a website has 25 key topics at most. */
const TOPIC_GROUPS_READ = 100;
/** Keywords read from each of Topics Compared's small topics for the first maps' asks. */
const KEYWORDS_A_TOPIC = 400;
/** Rows deleted at a time when a map is dropped, until none are left. */
const DROP_AT_ONCE = 500;
/** What's deleted when a website is removed: its maps and plans at most. Its covers, places and choices all go. */
const PURGE_BUILDS = 50;
const PURGE_PACE = 10;

const monthOf = (at: number) => new Date(at).toISOString().slice(0, 7);

/** The newest map of a website that finished, or null. */
export async function lastMapBuild(ctx: Reader, holdId: HoldId): Promise<Doc<"insightMapBuilds"> | null> {
  for await (const build of ctx.db.query("insightMapBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", holdId)).order("desc")) {
    if (build.status === "DONE") return build;
  }
  return null;
}

/** The newest map's build of a website, finished or not. */
export async function newestMapBuild(ctx: Reader, holdId: HoldId): Promise<Doc<"insightMapBuilds"> | null> {
  return await ctx.db.query("insightMapBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", holdId)).order("desc").first();
}

/**
 * Every row a query finds, read a part at a time as the database hands them on, each kept as `keep` makes it (null leaves it
 * out). The map's lists were read whole, up to 2,000 to 8,000 rows in one go, which cut a big website's lists short (12
 * December 2026, Anthony: "Go"). Nothing is cut short now, and a read that needs a few fields of each row keeps only those.
 */
export async function eachRow<Row, Kept>(rows: AsyncIterable<Row>, keep: (row: Row) => Kept | null): Promise<Kept[]> {
  const kept: Kept[] = [];
  for await (const row of rows) {
    const one = keep(row);
    if (one !== null) kept.push(one);
  }
  return kept;
}

/** Every row a query finds deleted, a part at a time, but those `spare` keeps. */
export async function dropEach<Row extends { _id: Id<TableNames> }>(ctx: { db: MutationCtx["db"] }, rows: AsyncIterable<Row>, spare?: (row: Row) => boolean): Promise<void> {
  for await (const row of rows) if (!spare?.(row)) await ctx.db.delete(row._id);
}

/** Every row of a website's table deleted, DROP_AT_ONCE at a time until none are left. */
async function dropAll(ctx: { db: MutationCtx["db"] }, read: () => { take: (most: number) => Promise<{ _id: Id<TableNames> }[]> }): Promise<void> {
  for (;;) {
    const rows = await read().take(DROP_AT_ONCE);
    for (const row of rows) await ctx.db.delete(row._id);
    if (rows.length < DROP_AT_ONCE) return;
  }
}

/** A build's pages, every key topic's, in each topic's own order. */
export async function mapPagesOf(ctx: Reader, buildId: Id<"insightMapBuilds">): Promise<Doc<"insightMapPages">[]> {
  return await eachRow(ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", buildId)), (row) => row);
}

/** One page of a build's map, by its key topic and its key: a key is one of a kind in its key topic. */
export async function mapPageOf(ctx: Reader, buildId: Id<"insightMapBuilds">, groupKey: string, key: string): Promise<Doc<"insightMapPages"> | null> {
  for await (const row of ctx.db.query("insightMapPages").withIndex("by_build_key", (q) => q.eq("buildId", buildId).eq("key", key))) if (row.groupKey === groupKey) return row;
  return null;
}

/**
 * A map begun for a website, or why not, as null: it's a tracked website, Insights is off, the specialist is off, it has no key
 * topics, or a map is being made now. Each key topic whose name and words haven't changed since the last map is carried on
 * from it, so only a new or changed key topic is asked about (plan, "What it should cost").
 */
export async function startMap(ctx: MutationCtx, holdId: HoldId, now: number, only?: string): Promise<Id<"insightMapBuilds"> | null> {
  const hold = await ctx.db.get(holdId);
  if (!hold || isTrackedHold(hold) || !(await insightsOn(ctx, hold.companyId))) return null;
  const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", TOPICS_ROLE)).first();
  const website = await ctx.db.get(hold.websiteId);
  // One key topic alone where it's named: how a full map's price and time are measured before a whole website's (plan step 19).
  const keyTopics = (await keyTopicsOf(ctx, holdId)).filter((topic) => !only || sameName(topic.name, only));
  if (!agent || agent.isActive === false || !website || !keyTopics.length) return null;
  const newest = await newestMapBuild(ctx, holdId);
  if (newest?.status === "RUNNING") return null;
  const host = website.displayHost;
  const runId = await ctx.db.insert("agentRuns", {
    agentId: agent._id, triggerType: "EVENT", objective: `Make ${host}'s topical map: the pages each key topic needs, and which it has.`, title: `Topical map: ${host}`,
    status: "RUNNING", companyId: hold.companyId, startedAt: now, updatedAt: now,
  });
  const taken = new Set<string>();
  const buildId = await ctx.db.insert("insightMapBuilds", {
    companyId: hold.companyId, companyWebsiteId: holdId, websiteId: hold.websiteId, host, locationCode: hold.locationCode ?? DEFAULT_LOCATION_CODE,
    month: monthOf(now), status: "RUNNING", runId,
    topics: keyTopics.map((topic) => ({ key: keyFor(topic.name, taken), name: topic.name, covers: topic.covers, done: false, tries: 0 })),
    // Searches first, the full map (Anthony, 11 December 2026: "Searches first").
    stage: "IDEAS", full: true, method: MAP_METHOD, stepAt: now, restarts: 0, startedAt: now,
  });
  await ctx.scheduler.runAfter(0, internal.topicalMapsRun.mapStep, { buildId });
  await ctx.scheduler.runAfter(WATCH_MS, internal.topicalMaps.watchMap, { buildId, stepAt: now });
  return buildId;
}

/** Begun after the monthly topic build, when key topics change, or by hand for one website (plan step 9). */
export const startMapInternal = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), only: v.optional(v.string()) },
  returns: v.union(v.null(), v.id("insightMapBuilds")),
  handler: async (ctx, args) => await startMap(ctx, args.companyWebsiteId, Date.now(), args.only),
});

/** The step a build moves to, or the same step again after a wait, with its watch. */
export const stepInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), stage: mapStageValidator, waitMs: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING") return null;
    const stepAt = Date.now() + (args.waitMs ?? 0);
    // What the step just left spent, as the run counts it: the run's spend less what the steps before it spent.
    const spend = build.spend ?? [];
    if (args.stage !== build.stage) {
      const run = await ctx.db.get(build.runId);
      const usd = (run?.costUsd ?? 0) - spend.reduce((sum, each) => sum + each.usd, 0);
      const held = spend.find((each) => each.stage === build.stage);
      if (held) held.usd += usd;
      else spend.push({ stage: build.stage, usd });
    }
    await ctx.db.patch(build._id, { stage: args.stage, stepAt, restarts: 0, ...(args.stage !== build.stage ? { spend } : {}) });
    // Each step marks the run as moving, a wait for Google's first pages included. That wait writes no line for up to an
    // hour, and the hourly sweep closes a run silent for twenty minutes: on 12 December 2026 it closed the full map's run
    // in that wait, so the check after it couldn't ask the specialist.
    const run = await ctx.db.get(build.runId);
    if (run?.status === "RUNNING") await markRunMoving(ctx, run, Date.now(), 0);
    await ctx.scheduler.runAfter((args.waitMs ?? 0) + WATCH_MS, internal.topicalMaps.watchMap, { buildId: build._id, stepAt });
    return null;
  },
});

/** A step that hasn't moved since `stepAt` is begun again, twice at most; then the build stops, saying why. */
export const watchMap = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), stepAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING" || build.stepAt !== args.stepAt) return null;
    const now = Date.now();
    if (build.restarts >= MOST_RESTARTS) {
      const why = `Its ${build.stage.toLowerCase()} step stopped moving and was begun again twice.`;
      await ctx.db.patch(build._id, { status: "FAILED", why, finishedAt: now });
      await ctx.scheduler.runAfter(0, internal.roleRuns.finishRoleRun, { runId: build.runId, status: "FAILED", summary: why });
      return null;
    }
    await ctx.db.patch(build._id, { stepAt: now, restarts: build.restarts + 1 });
    await ctx.scheduler.runAfter(0, internal.topicalMapsRun.mapStep, { buildId: build._id });
    await ctx.scheduler.runAfter(WATCH_MS, internal.topicalMaps.watchMap, { buildId: build._id, stepAt: now });
    return null;
  },
});

const stateValidator = v.object({
  status: v.union(v.literal("RUNNING"), v.literal("DONE"), v.literal("FAILED")),
  runId: v.id("agentRuns"), companyId: v.id("companies"), companyWebsiteId: v.id("companyWebsites"), websiteId: v.id("websites"),
  host: v.string(), stage: mapStageValidator, topics: v.array(mapTopicValidator), volumesAsked: v.union(v.null(), v.number()), volumesAskedAt: v.union(v.null(), v.number()),
  spentUsd: v.number(), full: v.boolean(),
});

export const mapStateInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.union(v.null(), stateValidator),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const run = await ctx.db.get(build.runId);
    return {
      status: build.status, runId: build.runId, companyId: build.companyId, companyWebsiteId: build.companyWebsiteId, websiteId: build.websiteId,
      host: build.host, stage: build.stage, topics: build.topics, volumesAsked: build.volumesAsked ?? null, volumesAskedAt: build.volumesAskedAt ?? null,
      spentUsd: run?.costUsd ?? 0, full: build.full === true,
    };
  },
});

const proposedValidator = v.object({
  key: v.string(), name: v.string(), kind: mapKindValidator, parentKey: v.union(v.null(), v.string()), depth: v.number(), searches: v.array(v.string()), why: v.string(), order: v.number(),
});

/**
 * What a key topic's ask is handed: the business, and the searches people make in it from the website's topic build (its group
 * of the same name). `carried` is the last map's pages for it where the key topic hasn't changed since, so nothing is asked.
 */
export const proposeInputsInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds"), key: v.string() },
  returns: v.union(v.null(), v.object({
    business: v.string(),
    searches: v.array(v.object({ search: v.string(), volume: v.number() })),
    carried: v.union(v.null(), v.array(proposedValidator)),
  })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    const topic = build?.topics.find((each) => each.key === args.key);
    if (!build || !topic) return null;
    const last = await lastMapBuild(ctx, build.companyWebsiteId);
    const before = last?.topics.find((each) => each.key === topic.key);
    const same = before && before.done && !before.failed && sameName(before.name, topic.name) && before.covers.trim() === topic.covers.trim();
    const carried = last && same
      ? await eachRow(ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", last._id).eq("groupKey", topic.key)),
          (row) => ({ key: row.key, name: row.name, kind: row.kind, parentKey: row.parentKey ?? null, depth: row.depth, searches: row.searches.map((each) => each.search), why: row.why, order: row.order }))
      : null;
    return { business: await businessOf(ctx, build.companyWebsiteId), searches: carried ? [] : await topicSearches(ctx, build.companyWebsiteId, topic.name), carried: carried?.length ? carried : null };
  },
});

/**
 * The small topics Jev sorted into the key topic on Topics Compared's last build (`topicKeySort.ts`), by its name: null where
 * the website has no build yet, or the build has no such key topic.
 */
export async function sortedTopicsOf(ctx: Reader, holdId: HoldId, name: string): Promise<{ build: Doc<"insightTopicBuilds">; keys: string[] } | null> {
  const build = await lastBuild(ctx, holdId);
  if (!build) return null;
  const group = (await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(TOPIC_GROUPS_READ)).find((each) => sameName(each.name, name));
  if (!group) return null;
  return { build, keys: (await buildTopics(ctx, build._id)).filter((topic) => topic.groupKey === group.key).map((topic) => topic.key) };
}

/** The searches in the topic build's group named as the key topic, the most searched first. */
async function topicSearches(ctx: Reader, holdId: HoldId, name: string): Promise<{ search: string; volume: number }[]> {
  const sorted = await sortedTopicsOf(ctx, holdId, name);
  if (!sorted) return [];
  const { build, keys } = sorted;
  const rows: { search: string; volume: number }[] = [];
  for (const key of keys) {
    const keywords = await ctx.db.query("insightTopicKeywords").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", key)).take(KEYWORDS_A_TOPIC);
    for (const row of keywords) rows.push({ search: row.keyword, volume: row.volume });
  }
  return rows.sort((a, b) => b.volume - a.volume).slice(0, TOPIC_SEARCHES);
}

/** A key topic's proposed pages saved, or its try counted and, after the last, why it has none. */
export const saveProposalInternal = internalMutation({
  args: {
    buildId: v.id("insightMapBuilds"), key: v.string(),
    pages: v.optional(v.array(proposedValidator)), carried: v.optional(v.boolean()), tries: v.number(), failed: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING") return null;
    await dropEach(ctx, ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.key)));
    for (const page of args.pages ?? []) {
      await ctx.db.insert("insightMapPages", {
        buildId: build._id, companyWebsiteId: build.companyWebsiteId, groupKey: args.key, key: page.key, ...(page.parentKey ? { parentKey: page.parentKey } : {}),
        depth: page.depth, kind: page.kind, name: page.name, why: page.why, searches: page.searches.map((search) => ({ search })),
        status: "WRITE", candidates: [], from: "HAKKEN", order: page.order,
      });
    }
    await ctx.db.patch(build._id, {
      topics: build.topics.map((topic) => (topic.key !== args.key ? topic : {
        ...topic, tries: args.tries, done: args.pages !== undefined,
        ...(args.carried ? { carried: true } : {}), ...(args.failed !== undefined ? { failed: args.failed } : {}),
      })),
    });
    return null;
  },
});

const pageRowValidator = v.object({
  id: v.id("insightMapPages"), groupKey: v.string(), key: v.string(), name: v.string(), kind: mapKindValidator, depth: v.number(),
  searches: v.array(v.string()), why: v.string(), mainSearch: v.optional(v.string()),
});

/** What setting the website's pages against the map reads: its pages, the person's words and last month's answers. */
export const matchInputsInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.object({
    pages: v.array(pageRowValidator),
    choices: v.array(v.object({ pageKey: v.string(), page: v.union(v.null(), v.string()) })),
    /** Jev's answers on the last map, by page ("key topic/page") and the website's page it was asked about, so a month that hasn't changed asks nothing. */
    answered: v.array(v.object({ key: v.string(), page: v.string(), sure: v.number() })),
  }),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return { pages: [], choices: [], answered: [] };
    const pages = await eachRow(ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", build._id)),
      (row) => ({ id: row._id, groupKey: row.groupKey, key: row.key, name: row.name, kind: row.kind, depth: row.depth, searches: row.searches.map((each) => each.search), why: row.why, ...(row.mainSearch ? { mainSearch: row.mainSearch } : {}) }));
    const choices = await eachRow(ctx.db.query("insightMapChoices").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", build.companyWebsiteId)), (row) => ({ pageKey: row.pageKey, page: row.page ?? null }));
    const last = await lastMapBuild(ctx, build.companyWebsiteId);
    const answered = last
      ? await eachRow(ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", last._id)),
          (row) => (row.sure !== undefined && row.from === "HAKKEN" && row.page ? { key: `${row.groupKey}/${row.key}`, page: row.page, sure: row.sure } : null))
      : [];
    return { pages, choices, answered };
  },
});

/** A page's address on the website, from Search Console's full address: "https://ours.example/apps/" is "/apps/". */
export const pathOf = (address: string) => {
  try {
    return new URL(address).pathname || "/";
  } catch {
    return address.startsWith("/") ? address : `/${address}`;
  }
};

/**
 * Search Console's searches by page over the last 3 months, from the ready-made list the section keeps (`readPeriod`): each
 * page's searches with how often Google showed it and its average place. Insights asks Google nothing itself.
 */
export const searchConsolePagesInternal = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), wanted: v.array(v.string()) },
  returns: v.object({
    /** False where Search Console gave nothing for the last 3 months: not connected, or no figures yet. */
    connected: v.boolean(),
    pages: v.array(v.object({ page: v.string(), searches: v.array(v.object({ search: v.string(), impressions: v.number(), position: v.number() })) })),
    /**
     * Each of the map's searches Google showed the website for: the page it showed most for it, and the website's average
     * place for it. Read from every search, so one low on a page's list still has its place (the fresh reader, 11 December 2026).
     */
    places: v.array(v.object({ search: v.string(), page: v.string(), position: v.number(), impressions: v.number() })),
  }),
  handler: async (ctx, args) => {
    // Search Console's searches for the last 3 months, each with the page Google showed most for it (`top`). The pairs of a
    // page and a search aren't kept (keep-less-history-plan.md, 5.1), so a page's searches are those it's the top page for.
    // The map's first build read the pairs and found nothing (Ronins, 11 December 2026).
    const read = await readPeriod(ctx, args.companyWebsiteId, "web", "query", "last3Months", "NOW");
    if (!read || !read.rows.length) return { connected: false, pages: [], places: [] };
    // A period's searches and pages are kept as places in the build's word lists: named here from those lists.
    const [searchBook, pageBook] = read.book ? [await wholeBook(ctx, read.book, "query"), await wholeBook(ctx, read.book, "page")] : [[], []];
    const named = (value: string) => {
      const at = tokenPlace(value);
      return at ? ((at.kind === "page" ? pageBook : searchBook)[at.place] ?? "") : value;
    };
    const wanted = new Map(args.wanted.map((search) => [normaliseKeyword(search), search]));
    const pages = new Map<string, { shown: number; searches: Map<string, { impressions: number; positionSum: number }> }>();
    const places: { search: string; page: string; position: number; impressions: number }[] = [];
    for (const row of read.rows) {
      const top = row.top ? named(row.top) : "";
      if (!top || row.impressions <= 0) continue;
      const path = pathOf(top);
      const search = normaliseKeyword(named(row.key));
      const held = pages.get(path) ?? { shown: 0, searches: new Map() };
      held.searches.set(search, { impressions: row.impressions, positionSum: row.positionSum });
      held.shown += row.impressions;
      pages.set(path, held);
      const asked = wanted.get(search);
      if (asked !== undefined) places.push({ search: asked, page: path, position: row.positionSum / row.impressions, impressions: row.impressions });
    }
    return {
      connected: true,
      pages: [...pages].sort((a, b) => b[1].shown - a[1].shown).slice(0, SC_PAGES).map(([page, held]) => ({
        page,
        searches: [...held.searches].sort((a, b) => b[1].impressions - a[1].impressions).slice(0, SC_SEARCHES_A_PAGE)
          .map(([search, figures]) => ({ search, impressions: figures.impressions, position: figures.positionSum / figures.impressions })),
      })),
      places,
    };
  },
});

/** Each page set against the website's own: its page, whether it has it, the pages it could be and its searches' places. */
export const saveMatchesInternal = internalMutation({
  args: {
    buildId: v.id("insightMapBuilds"),
    /** Whether Search Console gave the website's figures, kept on the build for the pages to say. */
    searchConsole: v.boolean(),
    rows: v.array(v.object({
      id: v.id("insightMapPages"), status: mapStatusValidator, page: v.union(v.null(), v.string()), candidates: v.array(v.string()),
      sure: v.union(v.null(), v.number()), from: v.union(v.literal("HAKKEN"), v.literal("PERSON")), searches: v.array(mapSearchValidator),
    })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.buildId, { searchConsole: args.searchConsole });
    for (const row of args.rows) {
      const held = await ctx.db.get(row.id);
      if (!held || held.buildId !== args.buildId) continue;
      // A search's figure already held stays: the full map fills them before its pages are matched.
      const figure = new Map(held.searches.flatMap((each) => (each.volume !== undefined ? [[each.search, each.volume] as const] : [])));
      const searches = row.searches.map((each) => (each.volume === undefined && figure.has(each.search) ? { ...each, volume: figure.get(each.search) } : each));
      await ctx.db.patch(row.id, { status: row.status, page: row.page ?? undefined, candidates: row.candidates, sure: row.sure ?? undefined, from: row.from, searches });
    }
    return null;
  },
});

/** A search's searches a month as the website's own list or Visibility's shared figures hold it, or undefined where neither does. */
async function heldVolume(ctx: Reader, websiteId: Id<"websites">, locationCode: number, search: string): Promise<number | undefined> {
  const own = await ctx.db.query("siteKeywordRanks").withIndex("by_site_keyword", (q) => q.eq("websiteId", websiteId).eq("locationCode", locationCode).eq("keyword", search)).first();
  if (own?.volumeKnown) return own.volume;
  const shared = await searchVolumeOf(ctx, search, locationCode);
  // Google Ads gives no figure for a search made too few times to count.
  return shared ? (shared.volume ?? 0) : undefined;
}

/**
 * The searches on the map with no figure held, bought by Visibility (`askVolumesFor`, $0.06 a request of up to 1,000), the
 * section the figure comes from (Anthony, 11 December 2026: "yse to all"). Returns how many were asked for.
 */
export const askVolumesInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.number(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    const hold = build ? await ctx.db.get(build.companyWebsiteId) : null;
    if (!build || !hold) return 0;
    const missing = new Set<string>();
    for (const row of await mapPagesOf(ctx, build._id)) {
      for (const { search } of row.searches) if ((await heldVolume(ctx, build.websiteId, build.locationCode, search)) === undefined) missing.add(search);
    }
    const now = Date.now();
    const asked = missing.size ? await askVolumesFor(ctx, hold, [...missing], now) : 0;
    await ctx.db.patch(build._id, { volumesAsked: asked, volumesAskedAt: now });
    return asked;
  },
});

/**
 * Each page's searches given their figures, and its searches a month added up. A guide whose searches all have figures and none
 * is searched comes off the map: a guide is on it only where people search for it. Returns the searches still with no figure.
 */
export const fillVolumesInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.number(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return 0;
    let missing = 0;
    for (const row of await mapPagesOf(ctx, build._id)) {
      const searches = [];
      for (const each of row.searches) {
        const volume = await heldVolume(ctx, build.websiteId, build.locationCode, each.search);
        if (volume === undefined) missing += 1;
        searches.push({ ...each, ...(volume === undefined ? {} : { volume }) });
      }
      const volume = volumeOf(searches);
      if (row.kind === "GUIDE" && volume === 0 && searches.every((each) => each.volume !== undefined)) {
        await ctx.db.delete(row._id);
        continue;
      }
      await ctx.db.patch(row._id, { searches, volume: volume ?? undefined });
    }
    return missing;
  },
});

/** The build finished, or stopped with why, and its spend; builds older than the last few go, with their pages. */
export const finishMapInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), status: v.union(v.literal("DONE"), v.literal("FAILED")), why: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING") return null;
    const run = await ctx.db.get(build.runId);
    await ctx.db.patch(build._id, { status: args.status, finishedAt: Date.now(), costUsd: run?.costUsd ?? 0, ...(args.why ? { why: args.why } : {}) });
    if (args.status === "DONE") {
      const older = await ctx.db.query("insightMapBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", build.companyWebsiteId)).order("desc").take(BUILDS_KEPT + 5);
      for (const old of older.slice(BUILDS_KEPT)) await dropBuild(ctx, old._id);
    }
    return null;
  },
});

/** A build's links and searches left out, its pages and the build itself. */
async function dropBuild(ctx: { db: MutationCtx["db"] }, buildId: Id<"insightMapBuilds">) {
  for (const table of ["insightMapLinks", "insightMapLeftOut", "insightMapFits", "insightMapPages"] as const) {
    await dropAll(ctx, () => ctx.db.query(table).withIndex("by_build_group", (q) => q.eq("buildId", buildId)));
  }
  await ctx.db.delete(buildId);
}

/** A removed website's maps and the person's words on them go with it. */
export async function purgeHoldMaps(ctx: { db: MutationCtx["db"] }, holdId: HoldId): Promise<void> {
  for (const build of await ctx.db.query("insightMapBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", holdId)).take(PURGE_BUILDS)) await dropBuild(ctx, build._id);
  await dropAll(ctx, () => ctx.db.query("insightMapChoices").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", holdId)));
  for (const row of await ctx.db.query("insightMapPace").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).take(PURGE_PACE)) await ctx.db.delete(row._id);
  await dropAll(ctx, () => ctx.db.query("insightMapCovers").withIndex("by_hold_group_month", (q) => q.eq("companyWebsiteId", holdId)));
  await dropAll(ctx, () => ctx.db.query("insightMapPlaces").withIndex("by_hold_page_month", (q) => q.eq("companyWebsiteId", holdId)));
}
