import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { firstPageHeld } from "./mapResults";
import { requireMySite } from "./siteAccess";
import { adminMutation, tenantQuery, type TenantMutationCtx, type TenantQueryCtx } from "./tenantFunctions";
import { insightsOn } from "./topicResults";
import { lastMapBuild, mapPagesOf, MOST_MAP_PAGES, newestMapBuild } from "./topicalMaps";
import { mapBriefValidator, mapKindValidator, mapSideValidator, mapStageValidator, mapStatusValidator } from "./topicalMapsSchema";
import { appError } from "./utils/appError";
import { PACES, PACE_START, placeOf, planOf, plannedPages, statusOf } from "./utils/topicalMapsFull";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * What Topical Maps' screens read (topical-maps-build-plan-2026-12-10.md, step 4; the full map, topical-maps-full-map-plan-2026-12-11.md,
 * step 12): a website's newest finished map, read once for every page under it, a key topic's links, and one page of the map
 * whole. Only the company's own websites, and only while it has Insights.
 */

type HoldId = Id<"companyWebsites">;
/** Months the charts of how much you cover and a page's place show. */
const CHART_MONTHS = 12;
/** Links a key topic's map can have: every page that sells to its main page and back, and each guide's few. */
const MOST_TOPIC_LINKS = 4_000;

async function ownMap(ctx: TenantQueryCtx | TenantMutationCtx, siteId: HoldId) {
  const site = await requireMySite(ctx, siteId);
  if (isTrackedHold(site.hold)) throw appError("NOT_FOUND", "That website isn't one your company owns.");
  if (!(await insightsOn(ctx, site.hold.companyId))) throw appError("NOT_FOUND", "Insights is switched off for this company.");
  const website = await ctx.db.get(site.hold.websiteId);
  return { hold: site.hold, host: website?.displayHost ?? "" };
}

/** The month a number of months before one, "2026-12" back 11 is "2026-01". */
function monthBack(month: string, back: number): string {
  const [year, at] = month.split("-").map(Number);
  return new Date(Date.UTC(year!, at! - 1 - back, 1)).toISOString().slice(0, 7);
}

const pageListValidator = v.object({
  key: v.string(), groupKey: v.string(), parentKey: v.union(v.null(), v.string()), depth: v.number(), kind: mapKindValidator, name: v.string(),
  status: mapStatusValidator, volume: v.union(v.null(), v.number()), page: v.union(v.null(), v.string()), from: v.union(v.literal("HAKKEN"), v.literal("PERSON")), order: v.number(),
  /** Its searches with a month's figure each, so a total across pages counts a search once. */
  searches: v.array(v.object({ search: v.string(), volume: v.union(v.null(), v.number()) })),
  /** The full map's: its group ("Platforms"), its side, the page a guide sends readers to, its main search and its month in the plan. */
  group: v.union(v.null(), v.string()),
  side: v.union(v.null(), mapSideValidator),
  feeds: v.union(v.null(), v.string()),
  mainSearch: v.union(v.null(), v.string()),
  month: v.union(v.null(), v.string()),
  /** Its searches Google shows the website for, on any page. */
  shown: v.number(),
  /** Its place on Google, for a page you have (`placeOf`). */
  place: v.union(v.null(), v.number()),
});

const listed = (row: Doc<"insightMapPages">) => ({
  key: row.key, groupKey: row.groupKey, parentKey: row.parentKey ?? null, depth: row.depth, kind: row.kind, name: row.name,
  status: row.status, volume: row.volume ?? null, page: row.page ?? null, from: row.from, order: row.order,
  searches: row.searches.map((each) => ({ search: each.search, volume: each.volume ?? null })),
  group: row.group ?? null, side: row.side ?? null, feeds: row.feeds ?? null, mainSearch: row.mainSearch ?? null, month: row.month ?? null,
  shown: row.searches.filter((each) => each.place !== undefined).length,
  place: row.status === "WRITE" ? null : placeOf(row.page, row.searches),
});

const coverValidator = v.object({ groupKey: v.string(), month: v.string(), share: v.number() });

/**
 * A website's map: its key topics and every page on them, how much it covers month by month, and whether a newer map is being
 * made or stopped.
 */
export const mapHome = tenantQuery({
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    host: v.string(),
    build: v.union(v.null(), v.object({
      finishedAt: v.number(), month: v.string(),
      /** Made searches first, with groups, a plan and links. */
      full: v.boolean(),
      /** The share of the map's searches a month where Google shows the website on its first page, 0 to 1. */
      cover: v.union(v.null(), v.number()),
      /** The pages a month its plan is at. */
      pace: v.number(),
    })),
    /** A map being made now: how many key topics it's done, of how many. */
    making: v.union(v.null(), v.object({ startedAt: v.number(), stage: mapStageValidator, done: v.number(), topics: v.number() })),
    /** The newest making stopped, after the map shown or with none, and why. */
    stopped: v.union(v.null(), v.string()),
    topics: v.array(v.object({ key: v.string(), name: v.string(), covers: v.string(), failed: v.union(v.null(), v.string()), cover: v.union(v.null(), v.number()) })),
    pages: v.array(pageListValidator),
    /** How much each key topic covers ("" the whole website), for the 12 months to the map's: only the months a map was made. */
    covers: v.array(coverValidator),
  }),
  handler: async (ctx, args) => {
    const { hold, host } = await ownMap(ctx, args.siteId);
    const [build, newest] = [await lastMapBuild(ctx, hold._id), await newestMapBuild(ctx, hold._id)];
    const making = newest?.status === "RUNNING" ? { startedAt: newest.startedAt, stage: newest.stage, done: newest.topics.filter((topic) => topic.done || topic.failed).length, topics: newest.topics.length } : null;
    const stopped = newest?.status === "FAILED" ? (newest.why ?? "It stopped.") : null;
    if (!build) return { host, build: null, making, stopped, topics: [], pages: [], covers: [] };
    const pages = (await mapPagesOf(ctx, build._id)).map(listed);
    const oldest = monthBack(build.month, CHART_MONTHS - 1);
    const covers: { groupKey: string; month: string; share: number }[] = [];
    for (const groupKey of ["", ...build.topics.map((topic) => topic.key)]) {
      const rows = await ctx.db.query("insightMapCovers").withIndex("by_hold_group_month", (q) => q.eq("companyWebsiteId", hold._id).eq("groupKey", groupKey).gte("month", oldest).lte("month", build.month)).take(CHART_MONTHS);
      covers.push(...rows.map((row) => ({ groupKey, month: row.month, share: row.share })));
    }
    const coverNow = (groupKey: string) => covers.find((each) => each.groupKey === groupKey && each.month === build.month)?.share ?? null;
    return {
      host,
      build: { finishedAt: build.finishedAt ?? build.startedAt, month: build.month, full: build.full === true, cover: build.cover ?? coverNow(""), pace: build.pace ?? PACE_START },
      making, stopped,
      topics: build.topics.map((topic) => ({ key: topic.key, name: topic.name, covers: topic.covers, failed: topic.done ? null : (topic.failed ?? null), cover: coverNow(topic.key) })),
      pages,
      covers,
    };
  },
});

const linkValidator = v.object({ from: v.string(), to: v.string(), words: v.string(), have: v.boolean(), rule: v.string() });

/** A key topic's links: which page should link to which, the words to use and whether the website has the link. */
export const mapLinks = tenantQuery({
  args: { siteId: v.id("companyWebsites"), groupKey: v.string() },
  returns: v.array(linkValidator),
  handler: async (ctx, args) => {
    const { hold } = await ownMap(ctx, args.siteId);
    const build = await lastMapBuild(ctx, hold._id);
    if (!build) return [];
    const rows = await ctx.db.query("insightMapLinks").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.groupKey)).take(MOST_TOPIC_LINKS);
    return rows.map((row) => ({ from: row.from, to: row.to, words: row.words, have: row.have, rule: row.rule }));
  },
});

/** A page of the map whole: why it's there, its brief, its searches with your place, its links and the pages under it. */
export const mapPage = tenantQuery({
  args: { siteId: v.id("companyWebsites"), groupKey: v.string(), key: v.string() },
  returns: v.union(v.null(), v.object({
    host: v.string(),
    finishedAt: v.number(),
    month: v.string(),
    topic: v.object({ key: v.string(), name: v.string() }),
    page: pageListValidator,
    why: v.string(),
    /** False where Search Console gave nothing when the map was made, so no place is known. */
    searchConsole: v.boolean(),
    searches: v.array(v.object({ search: v.string(), volume: v.union(v.null(), v.number()), place: v.union(v.null(), v.number()), page: v.union(v.null(), v.string()) })),
    candidates: v.array(v.string()),
    parent: v.union(v.null(), v.object({ key: v.string(), name: v.string() })),
    under: v.array(pageListValidator),
    /** When a person set it, where they did. */
    setAt: v.union(v.null(), v.number()),
    /** What the page needs, for a page to write or improve. */
    brief: v.union(v.null(), mapBriefValidator),
    /** The links it should get (`into`) and give (`out`), by the other page's key. */
    into: v.array(linkValidator),
    out: v.array(linkValidator),
    /** Its place on Google in each month a map was made, of the last 12. */
    places: v.array(v.object({ month: v.string(), place: v.number() })),
  })),
  handler: async (ctx, args) => {
    const { hold, host } = await ownMap(ctx, args.siteId);
    const build = await lastMapBuild(ctx, hold._id);
    if (!build) return null;
    const topic = build.topics.find((each) => each.key === args.groupKey);
    const group = await ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.groupKey)).take(MOST_MAP_PAGES);
    const row = group.find((each) => each.key === args.key);
    if (!topic || !row) return null;
    const parent = row.parentKey ? group.find((each) => each.key === row.parentKey) : undefined;
    const pageKey = `${row.groupKey}/${row.key}`;
    const choice = row.from === "PERSON"
      ? await ctx.db.query("insightMapChoices").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", hold._id).eq("pageKey", pageKey)).first()
      : null;
    const links = (await ctx.db.query("insightMapLinks").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.groupKey)).take(MOST_TOPIC_LINKS))
      .map((link) => ({ from: link.from, to: link.to, words: link.words, have: link.have, rule: link.rule }));
    const places = await ctx.db.query("insightMapPlaces").withIndex("by_hold_page_month", (q) => q.eq("companyWebsiteId", hold._id).eq("pageKey", pageKey).gte("month", monthBack(build.month, CHART_MONTHS - 1)).lte("month", build.month)).take(CHART_MONTHS);
    return {
      host,
      finishedAt: build.finishedAt ?? build.startedAt,
      month: build.month,
      topic: { key: topic.key, name: topic.name },
      page: listed(row),
      why: row.why,
      searchConsole: build.searchConsole !== false,
      searches: row.searches.map((each) => ({ search: each.search, volume: each.volume ?? null, place: each.place ?? null, page: each.page ?? null })),
      candidates: row.candidates,
      parent: parent ? { key: parent.key, name: parent.name } : null,
      under: group.filter((each) => each.parentKey === row.key).map(listed),
      setAt: choice?.at ?? null,
      brief: row.brief ?? null,
      into: links.filter((link) => link.to === row.key),
      out: links.filter((link) => link.from === row.key),
      places: places.map((each) => ({ month: each.month, place: each.place })),
    };
  },
});

/** The plan made again for a build's pages at a number of pages a month, each page whose month moved saved. */
async function planAgain(ctx: TenantMutationCtx, build: Doc<"insightMapBuilds">, pace: number) {
  const pages = await mapPagesOf(ctx, build._id);
  const months = planOf(plannedPages(pages.map((row) => ({ id: row._id, groupKey: row.groupKey, key: row.key, kind: row.kind, status: row.status, volume: row.volume ?? null, feeds: row.feeds ?? null }))), pace, build.month);
  for (const row of pages) {
    const month = months.get(row._id);
    if (month !== row.month) await ctx.db.patch(row._id, { month });
  }
  await ctx.db.patch(build._id, { pace });
}

/**
 * A person's word on a page (agreed 10 December 2026, point 3: "Hakken decides, and the person can correct it"): the page they
 * have for it, from the pages it could be, or that it needs writing. Kept for every later build, and shown now: a page they
 * have is marked "You have this" where Google shows it on its first page for its main search, and "To improve" where it
 * doesn't, as the map marks it. The plan moves with it.
 */
export const chooseMapPage = adminMutation({
  args: { siteId: v.id("companyWebsites"), groupKey: v.string(), key: v.string(), page: v.union(v.null(), v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { hold, host } = await ownMap(ctx, args.siteId);
    if (!ctx.userId) throw appError("UNAUTHENTICATED", "Sign in to change the map.");
    const build = await lastMapBuild(ctx, hold._id);
    const group = build ? await ctx.db.query("insightMapPages").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.groupKey)).take(MOST_MAP_PAGES) : [];
    const row = group.find((each) => each.key === args.key);
    if (!build || !row) throw appError("NOT_FOUND", "That page isn't on your map.");
    if (args.page !== null && !row.candidates.includes(args.page)) throw appError("INVALID_INPUT", "Choose one of the pages offered.");
    const pageKey = `${row.groupKey}/${row.key}`;
    const now = Date.now();
    const held = await ctx.db.query("insightMapChoices").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", hold._id).eq("pageKey", pageKey)).first();
    const choice = { companyId: hold.companyId, companyWebsiteId: hold._id, pageKey, page: args.page ?? undefined, by: ctx.userId as Id<"users">, at: now };
    if (held) await ctx.db.replace(held._id, choice);
    else await ctx.db.insert("insightMapChoices", choice);
    const firstPage = args.page && row.mainSearch ? await firstPageHeld(ctx, row.mainSearch, build.locationCode, `${build.month}-01`) : null;
    const console = row.searches.find((each) => each.search === row.mainSearch && each.page !== undefined && each.place !== undefined);
    const status = statusOf(
      { mainSearch: row.mainSearch ?? null },
      { page: args.page, have: args.page !== null },
      host,
      firstPage?.results,
      console ? { page: console.page as string, position: console.place as number } : undefined,
    );
    await ctx.db.patch(row._id, { status, page: args.page ?? row.candidates[0] ?? undefined, from: "PERSON" });
    if (build.full) await planAgain(ctx, build, build.pace ?? PACE_START);
    await ctx.db.insert("auditLogs", {
      actorId: ctx.userId as Id<"users">, actionType: "TOPICAL_MAP_PAGE_SET", entityId: hold._id, entityType: "companyWebsites", companyId: hold.companyId,
      metadata: JSON.stringify({ page: pageKey, set: args.page ?? "needs writing" }), timestamp: now,
    });
    return null;
  },
});

/**
 * The pages a month a person can do, for a website's plan: 2, 4, 6 or 8 (the canvas's Plan board, 11 December 2026). Kept for
 * every later map, and the plan made again now.
 */
export const setMapPace = adminMutation({
  args: { siteId: v.id("companyWebsites"), pace: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { hold } = await ownMap(ctx, args.siteId);
    if (!ctx.userId) throw appError("UNAUTHENTICATED", "Sign in to change the plan.");
    if (!(PACES as readonly number[]).includes(args.pace)) throw appError("INVALID_INPUT", "Choose 2, 4, 6 or 8 pages a month.");
    const now = Date.now();
    const held = await ctx.db.query("insightMapPace").withIndex("by_hold", (q) => q.eq("companyWebsiteId", hold._id)).first();
    const pace = { companyId: hold.companyId, companyWebsiteId: hold._id, pace: args.pace, by: ctx.userId as Id<"users">, at: now };
    if (held) await ctx.db.replace(held._id, pace);
    else await ctx.db.insert("insightMapPace", pace);
    const build = await lastMapBuild(ctx, hold._id);
    if (build?.full) await planAgain(ctx, build, args.pace);
    await ctx.db.insert("auditLogs", {
      actorId: ctx.userId as Id<"users">, actionType: "TOPICAL_MAP_PACE_SET", entityId: hold._id, entityType: "companyWebsites", companyId: hold.companyId,
      metadata: JSON.stringify({ pace: args.pace }), timestamp: now,
    });
    return null;
  },
});
