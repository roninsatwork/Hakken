import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { askMapResultsFor } from "./mapResults";
import { appError } from "./utils/appError";
import { SEARCHES_PER_VOLUME_REQUEST, askVolumesFor, searchVolumeOf } from "./searchVolumes";
import { wholeBook } from "./searchConsolePeriodBooks";
import { readPeriod } from "./searchConsolePeriodReads";
import { normaliseKeyword } from "./seoJudgments";
import { businessOf } from "./topicMap";
import { dropEach, eachRow, lastMapBuild, mapPagesOf, sortedTopicsOf } from "./topicalMaps";
import { mapBriefValidator, mapKindValidator, mapSideValidator, mapStageValidator, mapStatusValidator, mapTopicValidator } from "./topicalMapsSchema";
import { sameName } from "./utils/keyTopics";
import { tokenPlace } from "./utils/searchConsoleTerms";
import { BARE_NAME, MAP_METHOD, PACE_START, RESULTS_ASKED_AT_ONCE, bareNames, placeOf } from "./utils/topicalMapsFull";

/**
 * The full map's saved reads and writes (topical-maps-full-map-plan-2026-12-11.md, steps 4 to 12). The steps themselves, and
 * their asks of the Topical Authority specialist and of Jev, are `topicalMapsFullRun.ts`.
 */

type Reader = { db: QueryCtx["db"] };
/** Search Console searches read for a map's seeds, the most shown first. */
const CONSOLE_SEARCHES = 400;
/** Rows written a mutation at a time by the steps that save many. */
const LEFT_OUT_MOST = 3_000;

const poolValidator = v.object({ search: v.string(), volume: v.union(v.number(), v.null()) });
const leftOutValidator = v.object({ search: v.string(), volume: v.optional(v.number()), why: v.string() });
const fullPageValidator = v.object({
  key: v.string(), name: v.string(), kind: mapKindValidator, group: v.union(v.null(), v.string()), side: mapSideValidator,
  feeds: v.union(v.null(), v.string()), parentKey: v.union(v.null(), v.string()), depth: v.number(), searches: v.array(v.string()),
  mainSearch: v.union(v.null(), v.string()), why: v.string(), order: v.number(),
});

export const fullStateInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.union(v.null(), v.object({
    status: v.union(v.literal("RUNNING"), v.literal("DONE"), v.literal("FAILED")), stage: mapStageValidator,
    runId: v.id("agentRuns"), companyId: v.id("companies"), companyWebsiteId: v.id("companyWebsites"), websiteId: v.id("websites"),
    host: v.string(), locationCode: v.number(), month: v.string(), startedAt: v.number(), topics: v.array(mapTopicValidator),
    resultsAskedAt: v.union(v.null(), v.number()), spentUsd: v.number(), firstMap: v.boolean(),
  })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const run = await ctx.db.get(build.runId);
    const last = await lastMapBuild(ctx, build.companyWebsiteId);
    // A first map, with the first map's cap, wherever a key topic is new since the last full map: after one key topic is
    // measured, the whole website's map that follows would otherwise get a month's cap and stop part way (11 December 2026).
    const firstMap = !last?.full || build.topics.some((topic) => !last.topics.some((had) => had.done && !had.failed && sameName(had.name, topic.name)));
    return {
      status: build.status, stage: build.stage, runId: build.runId, companyId: build.companyId, companyWebsiteId: build.companyWebsiteId, websiteId: build.websiteId,
      host: build.host, locationCode: build.locationCode, month: build.month, startedAt: build.startedAt, topics: build.topics,
      // Its own run's cost, with what it asked Visibility to buy for it on Visibility's run.
      resultsAskedAt: build.resultsAskedAt ?? null, spentUsd: (run?.costUsd ?? 0) + (build.askedUsd ?? 0), firstMap,
    };
  },
});

/** Keywords read a part at a time from one of Topics Compared's small topics. */
const SORTED_A_PART = 500;
/** Covers and places older than the months kept, deleted at a time as a map is saved. */
const OLD_COVERS_AT_ONCE = 50;
const OLD_PLACES_AT_ONCE = 20;

/** The small topics Jev sorted into a key topic on Topics Compared, by its name, or null where there's no sort to start from. */
export const sortedTopicsInternal = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), name: v.string() },
  returns: v.union(v.null(), v.object({ buildId: v.id("insightTopicBuilds"), keys: v.array(v.string()) })),
  handler: async (ctx, args) => {
    const sorted = await sortedTopicsOf(ctx, args.companyWebsiteId, args.name);
    return sorted ? { buildId: sorted.build._id, keys: sorted.keys } : null;
  },
});

/**
 * A part of one small topic's searches that the website itself is found for. A search only a tracked website is found for
 * never starts a map (Anthony, 11 December 2026: "Topics Compared uses competitors, topical maps does not").
 */
export const ownSortedPartInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), cursor: v.union(v.null(), v.string()) },
  returns: v.object({ rows: v.array(v.object({ search: v.string(), volume: v.number() })), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, args) => {
    const part = await ctx.db.query("insightTopicKeywords").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).paginate({ cursor: args.cursor, numItems: SORTED_A_PART });
    return { rows: part.page.flatMap((row) => (row.ownPage ? [{ search: row.keyword, volume: row.volume }] : [])), cursor: part.continueCursor, done: part.isDone };
  },
});

/** The business's own offices, by address, from the Local section's Google profiles: where a map may have a page for a place. */
export const officesInternal = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const addresses: string[] = [];
    for await (const link of ctx.db.query("holdListings").withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))) {
      if (link.role !== "OWN") continue;
      const listing = await ctx.db.get(link.listingId);
      if (listing?.address) addresses.push(listing.address);
    }
    return [...new Set(addresses)];
  },
});

/** The website's Search Console searches over the last 3 months, the most shown first, from the section's own list. */
export const consoleSearchesInternal = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.array(v.object({ search: v.string(), impressions: v.number() })),
  handler: async (ctx, args) => {
    const read = await readPeriod(ctx, args.companyWebsiteId, "web", "query", "last3Months", "NOW");
    if (!read || !read.rows.length) return [];
    const book = read.book ? await wholeBook(ctx, read.book, "query") : [];
    const named = (value: string) => {
      const at = tokenPlace(value);
      return at ? (book[at.place] ?? "") : value;
    };
    return [...read.rows].filter((row) => row.impressions > 0).sort((a, b) => b.impressions - a.impressions).slice(0, CONSOLE_SEARCHES)
      .map((row) => ({ search: normaliseKeyword(named(row.key)), impressions: row.impressions })).filter((row) => row.search);
  },
});

/** Every search already on the build, its key topic's or waiting to be grouped, with the key topic's name: no search is on two maps. */
export const buildSearchesInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.array(v.object({ search: v.string(), topic: v.string() })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return [];
    const name = new Map(build.topics.map((topic) => [topic.key, topic.name]));
    const rows: { search: string; topic: string }[] = [];
    for (const topic of build.topics) for (const each of topic.pool ?? []) rows.push({ search: each.search, topic: topic.name });
    for (const page of await mapPagesOf(ctx, build._id)) for (const each of page.searches) rows.push({ search: each.search, topic: name.get(page.groupKey) ?? page.groupKey });
    return rows;
  },
});

async function dropRows(ctx: { db: MutationCtx["db"] }, table: "insightMapLeftOut" | "insightMapLinks", buildId: Id<"insightMapBuilds">, groupKey: string, keep?: (row: Doc<"insightMapLeftOut">) => boolean) {
  await dropEach(ctx, ctx.db.query(table).withIndex("by_build_group", (q) => q.eq("buildId", buildId).eq("groupKey", groupKey)),
    (row) => !!keep && table === "insightMapLeftOut" && keep(row as Doc<"insightMapLeftOut">));
}

function patchTopic(build: Doc<"insightMapBuilds">, key: string, change: Partial<Doc<"insightMapBuilds">["topics"][number]>) {
  return build.topics.map((topic) => (topic.key === key ? { ...topic, ...change } : topic));
}

/** A key topic's seeds and cleaned searches saved, with each search left out and why. */
export const saveIdeasInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), key: v.string(), seeds: v.array(v.string()), found: v.number(), pool: v.array(poolValidator), leftOut: v.array(leftOutValidator) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING") return null;
    await dropRows(ctx, "insightMapLeftOut", build._id, args.key);
    for (const row of args.leftOut.slice(0, LEFT_OUT_MOST)) {
      await ctx.db.insert("insightMapLeftOut", { buildId: build._id, companyWebsiteId: build.companyWebsiteId, groupKey: args.key, search: row.search, ...(row.volume !== undefined ? { volume: row.volume } : {}), why: row.why, step: "CLEAN" });
    }
    await ctx.db.patch(build._id, { topics: patchTopic(build, args.key, { seeds: args.seeds, ideas: true, searchesFound: args.found, pool: args.pool }) });
    return null;
  },
});

/**
 * Jev's newest word on each search for a key topic of this website, from this map or one kept before it, where the key topic
 * took in the same then. `begun`: this map has asked Jev about the key topic already, so its ideas were bought.
 */
export const fitsInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds"), key: v.string(), covers: v.string(), asked: v.string(), searches: v.array(v.string()) },
  returns: v.object({ begun: v.boolean(), answers: v.array(v.object({ search: v.string(), fits: v.union(v.boolean(), v.null()), likely: v.union(v.number(), v.null()) })) }),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return { begun: false, answers: [] };
    const begun = !!(await ctx.db.query("insightMapFits").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.key)).first());
    const answers = [];
    for (const search of args.searches) {
      const row = await ctx.db.query("insightMapFits")
        .withIndex("by_hold_group_search", (q) => q.eq("companyWebsiteId", build.companyWebsiteId).eq("groupKey", args.key).eq("search", search))
        .order("desc")
        .first();
      if (row && row.covers === args.covers.trim() && row.asked === args.asked) answers.push({ search, fits: row.fits ?? null, likely: row.likely ?? null });
    }
    return { begun, answers };
  },
});

/** Jev's word on searches for a key topic, kept with the map, whether it's still running or was stopped. */
export const saveFitsInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), key: v.string(), covers: v.string(), asked: v.string(), answers: v.array(v.object({ search: v.string(), fits: v.union(v.boolean(), v.null()), likely: v.union(v.number(), v.null()) })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const at = Date.now();
    for (const each of args.answers) {
      await ctx.db.insert("insightMapFits", {
        buildId: build._id, companyWebsiteId: build.companyWebsiteId, groupKey: args.key, covers: args.covers.trim(), asked: args.asked, search: each.search,
        ...(each.fits !== null ? { fits: each.fits } : {}), ...(each.likely !== null ? { likely: each.likely } : {}), at,
      });
    }
    return null;
  },
});

/** A key topic's ideas couldn't be had: its try counted, and after the last, why. */
export const topicTriedInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), key: v.string(), tries: v.number(), failed: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING") return null;
    await ctx.db.patch(build._id, { topics: patchTopic(build, args.key, { tries: args.tries, ...(args.failed !== undefined ? { failed: args.failed } : {}) }) });
    return null;
  },
});

/**
 * What a key topic's grouping reads: the business, and its pages from the last full map where the key topic hasn't changed
 * since, so nothing is bought or asked for it.
 */
export const carriedTopicInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds"), key: v.string() },
  returns: v.object({
    business: v.string(),
    carried: v.union(v.null(), v.object({ pages: v.array(fullPageValidator), volumes: v.array(poolValidator), leftOut: v.array(v.object({ search: v.string(), volume: v.optional(v.number()), why: v.string(), step: v.union(v.literal("CLEAN"), v.literal("GROUP")) })) })),
  }),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    const topic = build?.topics.find((each) => each.key === args.key);
    if (!build || !topic) return { business: "", carried: null };
    const business = await businessOf(ctx, build.companyWebsiteId);
    const last = await lastMapBuild(ctx, build.companyWebsiteId);
    const before = last?.full ? last.topics.find((each) => each.key === topic.key) : undefined;
    // A map whose searches were chosen another way is made again: the first measure of Mobile apps started from its name alone.
    if (!last || (last.method ?? 1) !== MAP_METHOD || !before || !before.done || before.failed || !sameName(before.name, topic.name) || before.covers.trim() !== topic.covers.trim()) return { business, carried: null };
    const held = await eachRow(ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", last._id).eq("groupKey", topic.key)), (row) => row);
    // A single name in what it covers comes off a carried page too ("I don't think shopify is a target phrase for us alone",
    // 12 December 2026), and the page's most searched search left becomes its main one. A page it would empty is made again.
    const bare = new Set(bareNames(topic));
    const rows = held.map((row) => {
      const searches = row.searches.filter((each) => !bare.has(each.search));
      const mainSearch = row.mainSearch && bare.has(row.mainSearch) ? ([...searches].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1))[0]?.search ?? null) : (row.mainSearch ?? null);
      return { ...row, searches, mainSearch };
    });
    if (!rows.length || rows.some((row, at) => !row.searches.length && held[at]?.searches.length)) return { business, carried: null };
    const leftOut = await eachRow(ctx.db.query("insightMapLeftOut").withIndex("by_build_group", (q) => q.eq("buildId", last._id).eq("groupKey", topic.key)),
      (row) => ({ search: row.search, ...(row.volume !== undefined ? { volume: row.volume } : {}), why: row.why, step: row.step }));
    const taken = held.flatMap((row) => row.searches.filter((each) => bare.has(each.search)));
    return {
      business,
      carried: {
        pages: rows.map((row) => ({
          key: row.key, name: row.name, kind: row.kind, group: row.group ?? null, side: row.side ?? (row.kind === "SELLS" ? "SELLS" : "AROUND"), feeds: row.feeds ?? null,
          parentKey: row.parentKey ?? null, depth: row.depth, searches: row.searches.map((each) => each.search), mainSearch: row.mainSearch, why: row.why, order: row.order,
        })),
        volumes: rows.flatMap((row) => row.searches.map((each) => ({ search: each.search, volume: each.volume ?? null }))),
        leftOut: [
          ...taken.map((each) => ({ search: each.search, ...(each.volume !== undefined ? { volume: each.volume } : {}), why: BARE_NAME, step: "CLEAN" as const })),
          ...leftOut,
        ],
      },
    };
  },
});

/**
 * A key topic's pages saved from the specialist's grouping, or carried on, replacing any it had on this build, with the
 * searches it left out. Each search keeps its searches a month from the ideas. `faults` keeps the rules it broke while it's
 * asked again; with none to keep, the grouping is finished (`finishGroupingInternal`).
 */
export const saveGroupingInternal = internalMutation({
  args: {
    buildId: v.id("insightMapBuilds"), key: v.string(), pages: v.array(fullPageValidator), volumes: v.array(poolValidator),
    leftOut: v.array(v.object({ search: v.string(), volume: v.optional(v.number()), why: v.string(), step: v.union(v.literal("CLEAN"), v.literal("GROUP")) })),
    /** Carried pages bring their CLEAN rows too; a grouping keeps this build's CLEAN rows. */
    carried: v.optional(v.boolean()),
    faults: v.optional(v.array(v.string())),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING") return null;
    await dropEach(ctx, ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.key)));
    await dropRows(ctx, "insightMapLeftOut", build._id, args.key, args.carried ? undefined : (row) => row.step === "CLEAN");
    const volume = new Map(args.volumes.map((row) => [row.search, row.volume]));
    for (const page of args.pages) {
      const searches = page.searches.map((search) => {
        const held = volume.get(search);
        return { search, ...(typeof held === "number" ? { volume: held } : {}) };
      });
      const known = searches.filter((each) => each.volume !== undefined);
      await ctx.db.insert("insightMapPages", {
        buildId: build._id, companyWebsiteId: build.companyWebsiteId, groupKey: args.key, key: page.key, ...(page.parentKey ? { parentKey: page.parentKey } : {}),
        depth: page.depth, kind: page.kind, name: page.name, why: page.why, searches, status: "WRITE", candidates: [], from: "HAKKEN", order: page.order,
        ...(known.length ? { volume: known.reduce((sum, each) => sum + (each.volume ?? 0), 0) } : {}),
        ...(page.group ? { group: page.group } : {}), side: page.side, ...(page.feeds ? { feeds: page.feeds } : {}), ...(page.mainSearch ? { mainSearch: page.mainSearch } : {}),
      });
    }
    for (const row of args.leftOut.slice(0, LEFT_OUT_MOST)) {
      await ctx.db.insert("insightMapLeftOut", { buildId: build._id, companyWebsiteId: build.companyWebsiteId, groupKey: args.key, search: row.search, ...(row.volume !== undefined ? { volume: row.volume } : {}), why: row.why, step: row.step });
    }
    const topic = build.topics.find((each) => each.key === args.key);
    await ctx.db.patch(build._id, {
      topics: patchTopic(build, args.key, args.carried
        ? { ideas: true, grouped: true, checked: true, done: true, carried: true, pool: undefined, groupFaults: undefined, searchesPlaced: args.pages.reduce((sum, page) => sum + page.searches.length, 0), searchesFound: topic?.searchesFound ?? args.volumes.length + args.leftOut.length }
        : { groupFaults: args.faults }),
    });
    return null;
  },
});

/**
 * A key topic's grouping finished: every search in its pool that's on no page and not left out is left out, saying so, and
 * the pool is cleared. Returns how many were left out this way.
 */
export const finishGroupingInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), key: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    const topic = build?.topics.find((each) => each.key === args.key);
    if (!build || !topic || build.status !== "RUNNING") return 0;
    const placed = new Set<string>();
    let searchesPlaced = 0;
    for await (const page of ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.key))) {
      searchesPlaced += page.searches.length;
      for (const each of page.searches) placed.add(each.search);
    }
    for await (const row of ctx.db.query("insightMapLeftOut").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.key))) placed.add(row.search);
    let unplaced = 0;
    for (const each of topic.pool ?? []) {
      if (placed.has(each.search)) continue;
      unplaced += 1;
      await ctx.db.insert("insightMapLeftOut", { buildId: build._id, companyWebsiteId: build.companyWebsiteId, groupKey: args.key, search: each.search, ...(each.volume !== null ? { volume: each.volume } : {}), why: "It fits no page of this key topic.", step: "GROUP" });
    }
    await ctx.db.patch(build._id, { topics: patchTopic(build, args.key, { grouped: true, done: true, pool: undefined, groupFaults: undefined, searchesPlaced }) });
    return unplaced;
  },
});

/** A key topic's map as it stands, for the check against Google's results and for its briefs. */
export const topicPagesInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds"), key: v.string() },
  returns: v.object({
    pages: v.array(v.object({
      id: v.id("insightMapPages"), key: v.string(), name: v.string(), kind: mapKindValidator, group: v.union(v.null(), v.string()), side: mapSideValidator,
      feeds: v.union(v.null(), v.string()), parentKey: v.union(v.null(), v.string()), depth: v.number(), order: v.number(), why: v.string(),
      searches: v.array(v.object({ search: v.string(), volume: v.optional(v.number()) })), mainSearch: v.union(v.null(), v.string()),
      status: mapStatusValidator, page: v.union(v.null(), v.string()), brief: v.union(v.null(), mapBriefValidator),
    })),
    /** What the specialist left out, to hand back when it's asked to mend its map. */
    leftOut: v.array(v.object({ search: v.string(), volume: v.optional(v.number()), why: v.string(), step: v.union(v.literal("CLEAN"), v.literal("GROUP")) })),
  }),
  handler: async (ctx, args) => {
    const rows = await eachRow(ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", args.buildId).eq("groupKey", args.key)), (row) => row);
    const leftOut = await eachRow(ctx.db.query("insightMapLeftOut").withIndex("by_build_group", (q) => q.eq("buildId", args.buildId).eq("groupKey", args.key)), (row) => row);
    return {
      pages: rows.map((row) => ({
        id: row._id, key: row.key, name: row.name, kind: row.kind, group: row.group ?? null, side: row.side ?? (row.kind === "SELLS" ? "SELLS" : "AROUND"), feeds: row.feeds ?? null,
        parentKey: row.parentKey ?? null, depth: row.depth, order: row.order, why: row.why, searches: row.searches.map((each) => ({ search: each.search, ...(each.volume !== undefined ? { volume: each.volume } : {}) })),
        mainSearch: row.mainSearch ?? null, status: row.status, page: row.page ?? null, brief: row.brief ?? null,
      })),
      leftOut: leftOut.map((row) => ({ search: row.search, ...(row.volume !== undefined ? { volume: row.volume } : {}), why: row.why, step: row.step })),
    };
  },
});

/** A key topic marked checked against Google's results. */
export const topicCheckedInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), key: v.string(), briefed: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING") return null;
    await ctx.db.patch(build._id, { topics: patchTopic(build, args.key, args.briefed ? { briefed: true } : { checked: true }) });
    return null;
  },
});

/** A search's searches a month as the website's own list or Visibility's shared figures hold it, or undefined where neither does. */
async function heldVolume(ctx: Reader, websiteId: Id<"websites">, locationCode: number, search: string): Promise<number | undefined> {
  const own = await ctx.db.query("siteKeywordRanks").withIndex("by_site_keyword", (q) => q.eq("websiteId", websiteId).eq("locationCode", locationCode).eq("keyword", search)).first();
  if (own?.volumeKnown) return own.volume;
  const shared = await searchVolumeOf(ctx, search, locationCode);
  return shared ? (shared.volume ?? 0) : undefined;
}

/**
 * Google's first page asked of Visibility for every search on the map, once this month for everyone (`askMapResultsFor`),
 * and the searches a month for those with no figure (`askVolumesFor`). Returns how many of each were asked for.
 */
/**
 * Visibility's prices for what a map asks it to buy, as its purchases saved on dev were charged (11 December 2026): Google's
 * first page at $0.0006 a search, and search figures at $0.06 a request of up to `SEARCHES_PER_VOLUME_REQUEST` searches.
 */
export const FIRST_PAGE_USD = 0.0006;
export const VOLUME_REQUEST_USD = 0.06;
export const askedCostUsd = (results: number, volumes: number) =>
  Math.round((results * FIRST_PAGE_USD + Math.ceil(volumes / SEARCHES_PER_VOLUME_REQUEST) * VOLUME_REQUEST_USD) * 10_000) / 10_000;

export const askResultsInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), searches: v.array(v.string()), unknown: v.array(v.string()), last: v.boolean() },
  returns: v.object({ results: v.number(), volumes: v.number(), askedUsd: v.number() }),
  handler: async (ctx, args) => {
    // A piece at a time: the whole map in one step went over the reads a step may make (12 December 2026).
    if (args.searches.length > RESULTS_ASKED_AT_ONCE) throw appError("CONFLICT", `At most ${RESULTS_ASKED_AT_ONCE} searches are asked for at once.`);
    const build = await ctx.db.get(args.buildId);
    const hold = build ? await ctx.db.get(build.companyWebsiteId) : null;
    if (!build || !hold) return { results: 0, volumes: 0, askedUsd: 0 };
    const missing: string[] = [];
    for (const search of args.unknown) if ((await heldVolume(ctx, build.websiteId, build.locationCode, search)) === undefined) missing.push(search);
    const now = Date.now();
    const results = await askMapResultsFor(ctx, hold, args.searches, now);
    const volumes = missing.length ? await askVolumesFor(ctx, hold, missing, now) : 0;
    const askedUsd = askedCostUsd(results, volumes);
    await ctx.db.patch(build._id, {
      resultsAsked: (build.resultsAsked ?? 0) + results, volumesAsked: (build.volumesAsked ?? 0) + volumes, askedUsd: (build.askedUsd ?? 0) + askedUsd,
      ...(args.last ? { resultsAskedAt: now, volumesAskedAt: now } : {}),
    });
    return { results, volumes, askedUsd };
  },
});

/** Every search on the build once, and whether each already has its figure on the map. */
export const mapSearchesKnownInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.array(v.object({ search: v.string(), known: v.boolean() })),
  handler: async (ctx, args) => {
    const known = new Map<string, boolean>();
    for (const page of await mapPagesOf(ctx, args.buildId)) for (const each of page.searches) known.set(each.search, (known.get(each.search) ?? true) && each.volume !== undefined);
    return [...known].map(([search, has]) => ({ search, known: has }));
  },
});

/** Every search on the build, for the steps that read Google's first page for each. */
export const mapSearchesInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.array(v.string()),
  handler: async (ctx, args) => [...new Set((await mapPagesOf(ctx, args.buildId)).flatMap((page) => page.searches.map((each) => each.search)))],
});

/** The website's pages on the map, had or to improve, to read for their headings and links. */
export const pagesToReadInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.array(v.string()),
  handler: async (ctx, args) => [...new Set((await mapPagesOf(ctx, args.buildId)).flatMap((page) => (page.status !== "WRITE" && page.page ? [page.page] : [])))],
});

/** How many of the website's pages were read, and how many couldn't be. */
export const savePagesReadInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), read: v.number(), unread: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.db.patch(args.buildId, { pagesRead: args.read, pagesUnread: args.unread });
    return null;
  },
});

/** Briefs saved on their pages. */
export const saveBriefsInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), briefs: v.array(v.object({ id: v.id("insightMapPages"), brief: mapBriefValidator })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const each of args.briefs) {
      const page = await ctx.db.get(each.id);
      if (page && page.buildId === args.buildId) await ctx.db.patch(each.id, { brief: each.brief });
    }
    return null;
  },
});

/** The last full map's briefs for a key topic, by page, to keep where what they were written for hasn't changed. */
export const lastBriefsInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds"), key: v.string() },
  returns: v.array(v.object({ key: v.string(), brief: mapBriefValidator })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return [];
    const last = await lastMapBuild(ctx, build.companyWebsiteId);
    if (!last?.full) return [];
    return await eachRow(ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", last._id).eq("groupKey", args.key)), (row) => (row.brief ? { key: row.key, brief: row.brief } : null));
  },
});

/** The pages a month the website's plan is made at: a person's choice, or 6 to start. */
export const paceInternal = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.number(),
  handler: async (ctx, args) => (await ctx.db.query("insightMapPace").withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId)).first())?.pace ?? PACE_START,
});

/** Every page on the build, as the links, the plan and the cover read it. */
export const finishPagesInternal = internalQuery({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.array(v.object({
    id: v.id("insightMapPages"), groupKey: v.string(), key: v.string(), name: v.string(), kind: mapKindValidator, group: v.union(v.null(), v.string()),
    feeds: v.union(v.null(), v.string()), depth: v.number(), order: v.number(), searches: v.array(v.object({ search: v.string(), volume: v.optional(v.number()) })),
    page: v.union(v.null(), v.string()), status: mapStatusValidator, volume: v.union(v.null(), v.number()),
    /** Its place on Google, for a page you have (`placeOf`). */
    place: v.union(v.null(), v.number()),
  })),
  handler: async (ctx, args) => (await mapPagesOf(ctx, args.buildId)).map((row) => ({
    id: row._id, groupKey: row.groupKey, key: row.key, name: row.name, kind: row.kind, group: row.group ?? null, feeds: row.feeds ?? null, depth: row.depth, order: row.order,
    searches: row.searches.map((each) => ({ search: each.search, ...(each.volume !== undefined ? { volume: each.volume } : {}) })), page: row.page ?? null, status: row.status, volume: row.volume ?? null,
    place: row.status === "WRITE" ? null : placeOf(row.page, row.searches),
  })),
});

/** A key topic's links saved, replacing any it had on this build. */
export const saveLinksInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), groupKey: v.string(), links: v.array(v.object({ from: v.string(), to: v.string(), words: v.string(), have: v.boolean(), rule: v.string() })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING") return null;
    await dropRows(ctx, "insightMapLinks", build._id, args.groupKey);
    for (const link of args.links) await ctx.db.insert("insightMapLinks", { buildId: build._id, companyWebsiteId: build.companyWebsiteId, groupKey: args.groupKey, ...link });
    return null;
  },
});

/** Each page's month in the plan, or none, saved. */
export const saveMonthsInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds"), months: v.array(v.object({ id: v.id("insightMapPages"), month: v.union(v.null(), v.string()) })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const each of args.months) {
      const page = await ctx.db.get(each.id);
      if (page && page.buildId === args.buildId) await ctx.db.patch(each.id, { month: each.month ?? undefined });
    }
    return null;
  },
});

/** Months of cover a website keeps: 12 for the chart, and the one before. */
const COVER_MONTHS = 13;

/**
 * How much the website covers this month, for each key topic and the whole website (`groupKey` ""), saved over any held for
 * the month. Months older than the chart's are cleared.
 */
export const saveCoverInternal = internalMutation({
  args: {
    buildId: v.id("insightMapBuilds"), pace: v.number(),
    covers: v.array(v.object({ groupKey: v.string(), share: v.number(), searches: v.number(), volume: v.number() })),
    /** Each page you have's place on Google this month, by "key topic/page". */
    places: v.optional(v.array(v.object({ pageKey: v.string(), place: v.number() }))),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const oldest = (() => {
      const [year, month] = build.month.split("-").map(Number);
      return new Date(Date.UTC(year!, month! - COVER_MONTHS, 1)).toISOString().slice(0, 7);
    })();
    for (const cover of args.covers) {
      const held = await ctx.db.query("insightMapCovers").withIndex("by_hold_group_month", (q) => q.eq("companyWebsiteId", build.companyWebsiteId).eq("groupKey", cover.groupKey).eq("month", build.month)).first();
      if (held) await ctx.db.patch(held._id, { share: cover.share, searches: cover.searches, volume: cover.volume });
      else await ctx.db.insert("insightMapCovers", { companyWebsiteId: build.companyWebsiteId, month: build.month, ...cover });
      for (const old of await ctx.db.query("insightMapCovers").withIndex("by_hold_group_month", (q) => q.eq("companyWebsiteId", build.companyWebsiteId).eq("groupKey", cover.groupKey).lte("month", oldest)).take(OLD_COVERS_AT_ONCE)) await ctx.db.delete(old._id);
    }
    for (const { pageKey, place } of args.places ?? []) {
      const held = await ctx.db.query("insightMapPlaces").withIndex("by_hold_page_month", (q) => q.eq("companyWebsiteId", build.companyWebsiteId).eq("pageKey", pageKey).eq("month", build.month)).first();
      if (held) await ctx.db.patch(held._id, { place });
      else await ctx.db.insert("insightMapPlaces", { companyWebsiteId: build.companyWebsiteId, pageKey, month: build.month, place });
      for (const old of await ctx.db.query("insightMapPlaces").withIndex("by_hold_page_month", (q) => q.eq("companyWebsiteId", build.companyWebsiteId).eq("pageKey", pageKey).lte("month", oldest)).take(OLD_PLACES_AT_ONCE)) await ctx.db.delete(old._id);
    }
    const whole = args.covers.find((cover) => cover.groupKey === "");
    await ctx.db.patch(build._id, { pace: args.pace, ...(whole ? { cover: whole.share } : {}) });
    return null;
  },
});

/** Each page's searches given their figures once Visibility has them, and its searches a month added up. Returns the searches still with none. */
export const fillFullVolumesInternal = internalMutation({
  args: { buildId: v.id("insightMapBuilds") },
  returns: v.number(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return 0;
    let missing = 0;
    for (const row of await mapPagesOf(ctx, build._id)) {
      const searches = [];
      let total: number | null = null;
      for (const each of row.searches) {
        const volume = each.volume ?? (await heldVolume(ctx, build.websiteId, build.locationCode, each.search));
        if (volume === undefined) missing += 1;
        else total = (total ?? 0) + volume;
        searches.push({ ...each, ...(volume === undefined ? {} : { volume }) });
      }
      // The main search is the most searched, once the figures are in.
      const mainSearch = [...searches].sort((a, b) => (b.volume ?? -1) - (a.volume ?? -1))[0]?.search;
      await ctx.db.patch(row._id, { searches, volume: total ?? undefined, ...(mainSearch ? { mainSearch } : {}) });
    }
    return missing;
  },
});
