import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { tenantQuery } from "./tenantFunctions";
import { MAX_HOLDS, requireMySite, type SiteReader } from "./siteAccess";
import { lastBuild, MOST_GROUPS } from "./topicMap";
import { MOST_TRACKED } from "./utils/topicCounts";
import { nextCollectionDay } from "./seoCollectionDue";
import { buildTopics } from "./topicReads";
import { insightsOn } from "./topicResults";
import { groupFactsOf } from "./topicAdvice";
import { groupPicks } from "./utils/topicGroupAdvice";
import { OTHER_GROUP } from "./utils/topicCounts";
import {
  checkDaysValidator, groupAdviceValidator, topicSiteFiguresValidator,
} from "./topicMapSchema";
import { appError } from "./utils/appError";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * What Insights' Topical Authority screens read (the Topics canvas, `docs/plans/assets/insights-topics/`; plan
 * topical-authority-plan-2026-12-06.md, phase 5): a website's newest finished topic build, as the monthly build saved
 * it. Nothing here asks Google or the AI: every figure was worked out and saved by the build.
 *
 * Each read is for one of the company's own websites, and only while Insights is on for the company.
 */

/** A topic's figures, as every Topics screen reads them. */
const topicValidator = v.object({
  key: v.string(),
  name: v.string(),
  groupKey: v.string(),
  inBusiness: v.boolean(),
  from: v.union(v.literal("PAGES"), v.literal("AI")),
  keywords: v.number(),
  volume: v.number(),
  /** Each website's figures, in the order of the build's `sites`, the company's own first. */
  sites: v.array(topicSiteFiguresValidator),
  missing: v.number(),
  missingVolume: v.number(),
  links: v.array(v.object({ key: v.string(), shared: v.number() })),
});

export const buildValidator = v.object({
  buildId: v.id("insightTopicBuilds"),
  month: v.string(),
  /** The day Visibility last checked the keywords, and when the build finished. */
  rankedOn: v.union(v.string(), v.null()),
  finishedAt: v.union(v.number(), v.null()),
  /** The websites compared, the company's own first. */
  sites: v.array(v.object({ websiteId: v.id("websites"), host: v.string() })),
  /** Each website's oldest and newest check among the places shown, in the order of `sites`; absent from an older build. */
  checkDays: v.optional(v.array(checkDaysValidator)),
});

type Reader = SiteReader;

/** The website, its newest finished build, or null while it has none. Throws when Insights is off for the company. */
export async function newestBuild(ctx: Reader, siteId: Id<"companyWebsites">) {
  const site = await requireMySite(ctx, siteId);
  if (!(await insightsOn(ctx, site.hold.companyId))) throw appError("NOT_FOUND", "Insights is switched off for this company.");
  return { site, build: await lastBuild(ctx, siteId) };
}

export function buildOf(build: Doc<"insightTopicBuilds">) {
  return { buildId: build._id, month: build.month, rankedOn: build.rankedOn ?? null, finishedAt: build.finishedAt ?? null, sites: build.sites, ...(build.checkDays ? { checkDays: build.checkDays } : {}) };
}

function topicOf(topic: Doc<"insightTopics">) {
  return {
    key: topic.key, name: topic.name, groupKey: topic.groupKey, inBusiness: topic.inBusiness, from: topic.from, keywords: topic.keywords, volume: topic.volume,
    sites: topic.sites, missing: topic.missing ?? 0, missingVolume: topic.missingVolume ?? 0, links: topic.links ?? [],
  };
}

const waitingValidator = v.object({
  /** Tracked websites in no figure because they weren't checked: added since the check, or with no rankings saved then. */
  hosts: v.array(v.string()),
  /** Tracked websites past the most one check compares, the last added. */
  cut: v.array(v.string()),
  /** The UK day the website is next collected, when its next check comes after; null while it isn't collected. */
  day: v.union(v.string(), v.null()),
});

type Waiting = { hosts: string[]; cut: string[]; day: string | null };
const NONE_WAITING: Waiting = { hosts: [], cut: [], day: null };

/**
 * The website's tracked websites missing from the build, and why (Anthony, 6 December 2026: "fix and collect", across
 * every chart with tracked websites). kyan.com, added on 6 December, was left out of every Topics chart with a line
 * saying it didn't rank for any keyword, when it had never been looked up.
 */
/** Whether a website had rankings filed, from the website's place, by the day the check's rankings are from. */
async function rankedBy(ctx: Reader, websiteId: Id<"websites">, build: Doc<"insightTopicBuilds">): Promise<boolean> {
  const day = build.rankedOn ?? new Date(build.startedAt).toISOString().slice(0, 10);
  const row = await ctx.db
    .query("siteDaySummaries")
    .withIndex("by_site_day", (q) => q.eq("websiteId", websiteId).eq("locationCode", build.locationCode).lte("day", day))
    .first();
  return row !== null;
}

async function waitingSites(ctx: Reader, hold: Doc<"companyWebsites">, build: Doc<"insightTopicBuilds">): Promise<Waiting> {
  // In the order the build reads them (`buildInputsInternal`), so the first `MOST_TRACKED` are the ones it compares.
  const against = await ctx.db
    .query("companyWebsites")
    .withIndex("by_company_against", (q) => q.eq("companyId", hold.companyId).eq("againstWebsiteId", hold.websiteId))
    .take(MAX_HOLDS);
  const compared = new Set(build.sites.map((site) => site.websiteId));
  const notChecked = new Set(build.notChecked ?? []);
  const hosts: string[] = [];
  const cut: string[] = [];
  for (const [at, each] of against.entries()) {
    if (!isTrackedHold(each)) continue;
    const website = await ctx.db.get(each.websiteId);
    if (!website) continue;
    // Past the most one check compares, unless the last check compared it (a website moved here from another of the
    // company's websites keeps its first added date): one the chart draws is never named as left out.
    if (at >= MOST_TRACKED) {
      if (!compared.has(website._id)) cut.push(website.host);
    }
    // In the check with rankings from before it, but ranking for none of its keywords: that's the `unchecked` line,
    // never a promise to join the next check.
    else if (!compared.has(website._id) || (notChecked.has(website.host) && !(await rankedBy(ctx, website._id, build)))) hosts.push(website.host);
  }
  return { hosts, cut, day: hosts.length ? await nextCollectionDay(ctx, hold) : null };
}

/**
 * Topics, a group's own page and Every topic: each topic's figures, the groups with each website's pages in them, and
 * each website's pages in every topic, and the tracked websites in none of them. Null build while the website has none
 * finished.
 */
export const topicsHome = tenantQuery({
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    host: v.string(),
    build: v.union(v.null(), buildValidator),
    topics: v.array(topicValidator),
    groups: v.array(v.object({ key: v.string(), name: v.string(), topics: v.number(), pages: v.array(v.number()) })),
    /** Each website's ranking pages in every topic, counted once. */
    pages: v.array(v.number()),
    waiting: waitingValidator,
  }),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    const host = site.website.displayHost;
    if (!build) return { host, build: null, topics: [], groups: [], pages: [], waiting: NONE_WAITING };
    const topics = (await buildTopics(ctx, build._id)).filter((topic) => topic.keywords > 0);
    const groups = await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(MOST_GROUPS);
    return {
      host,
      build: buildOf(build),
      topics: topics.map(topicOf),
      groups: groups.map((group) => ({ key: group.key, name: group.name, topics: group.topics, pages: group.pages ?? [] })),
      pages: build.pages ?? [],
      waiting: await waitingSites(ctx, site.hold, build),
    };
  },
});

/** Why a group with no What to do gets none whatever the month, or null where it's another reason. */
async function neverAdvised(ctx: Reader, build: Doc<"insightTopicBuilds">, groupKey: string): Promise<"OTHER" | "NOT_SOLD" | null> {
  const group = (await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(MOST_GROUPS)).find((each) => each.key === groupKey);
  if (!group) return null;
  if (group.name === OTHER_GROUP) return "OTHER";
  const facts = groupFactsOf(build, group, await buildTopics(ctx, build._id));
  return facts.topics.some((topic) => topic.missing > 0) && groupPicks(facts).length === 0 ? "NOT_SOLD" : null;
}

/** A group's What to do, as the monthly build saved it: null while it's not written, with why where it failed. */
export const groupAdvice = tenantQuery({
  args: { siteId: v.id("companyWebsites"), groupKey: v.string() },
  returns: v.object({
    advice: v.union(v.null(), groupAdviceValidator),
    failed: v.union(v.string(), v.null()),
    faults: v.number(),
    /** Whether the newest build is still running, and whether it wrote What to do for any group. A build made before 9 December 2026 wrote none. */
    running: v.boolean(),
    advised: v.boolean(),
    /** Why a group is never given any: it's Other, or none of the topics it misses is clearly something the business sells. */
    never: v.union(v.null(), v.literal("OTHER"), v.literal("NOT_SOLD")),
  }),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    const latest = await ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", site.hold._id)).order("desc").first();
    const running = latest?.status === "RUNNING";
    if (!build) return { advice: null, failed: null, faults: 0, running, advised: false, never: null };
    const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.groupKey)).first();
    const advised = !!held || !!(await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", build._id)).first());
    return { advice: held?.advice ?? null, failed: held?.failed ?? null, faults: held?.faults?.length ?? 0, running, advised, never: held ? null : await neverAdvised(ctx, build, args.groupKey) };
  },
});

/** The company's own websites with a finished topic build, for the website picker and the section's front. */
export const topicWebsites = tenantQuery({
  args: {},
  returns: v.array(v.object({ siteId: v.id("companyWebsites"), host: v.string(), built: v.boolean() })),
  handler: async (ctx) => {
    if (!ctx.companyId || !(await insightsOn(ctx, ctx.companyId))) return [];
    const holds = await ctx.db.query("companyWebsites").withIndex("by_company", (q) => q.eq("companyId", ctx.companyId as Id<"companies">)).take(MAX_HOLDS);
    const out = [];
    for (const hold of holds) {
      if (isTrackedHold(hold)) continue;
      const website = await ctx.db.get(hold.websiteId);
      if (!website) continue;
      out.push({ siteId: hold._id, host: website.displayHost, built: (await lastBuild(ctx, hold._id)) !== null });
    }
    return out.sort((a, b) => Number(b.built) - Number(a.built) || a.host.localeCompare(b.host));
  },
});
