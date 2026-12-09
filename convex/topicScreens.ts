import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { tenantQuery } from "./tenantFunctions";
import { MAX_HOLDS, requireMySite, type SiteReader } from "./siteAccess";
import { lastBuild, MOST_GROUPS, MOST_SITES } from "./topicMap";
import { BRIEF_ASK_FRESH_MS, MOST_TRACKED } from "./utils/topicCounts";
import { nextCollectionDay } from "./seoCollectionDue";
import { buildTopics, topicKeywords } from "./topicReads";
import { TOPIC_BRIEF, onePageMap } from "./utils/topicOnePage";
import { insightsOn, measuredTopics } from "./topicResults";
import {
  checkDaysValidator, groupAdviceValidator, partValidator, topicBriefValidator, topicSiteFiguresValidator,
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
  /** Whether it's one of the topics mapped and advised this month (the most searched in the business). */
  measured: v.boolean(),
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

/**
 * The topics measured this month: the most searched in the business. A topic outside them gets a plan too when its
 * brief is first opened (since 9 December 2026), so a plan no longer says a topic was measured.
 */
async function measuredKeys(ctx: Reader, buildId: Id<"insightTopicBuilds">): Promise<Set<string>> {
  return new Set(measuredTopics(await buildTopics(ctx, buildId)).map((topic) => topic.key));
}

function topicOf(topic: Doc<"insightTopics">, measured: ReadonlySet<string>) {
  return {
    key: topic.key, name: topic.name, groupKey: topic.groupKey, inBusiness: topic.inBusiness, from: topic.from, keywords: topic.keywords, volume: topic.volume,
    sites: topic.sites, missing: topic.missing ?? 0, missingVolume: topic.missingVolume ?? 0, links: topic.links ?? [], measured: measured.has(topic.key),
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
    const measured = await measuredKeys(ctx, build._id);
    const topics = (await buildTopics(ctx, build._id)).filter((topic) => topic.keywords > 0);
    const groups = await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(MOST_GROUPS);
    return {
      host,
      build: buildOf(build),
      topics: topics.map((topic) => topicOf(topic, measured)),
      groups: groups.map((group) => ({ key: group.key, name: group.name, topics: group.topics, pages: group.pages ?? [] })),
      pages: build.pages ?? [],
      waiting: await waitingSites(ctx, site.hold, build),
    };
  },
});

const partsValidator = v.object({
  websiteId: v.id("websites"),
  host: v.string(),
  keywords: partValidator,
  proof: partValidator,
  outside: v.optional(partValidator),
  linkingWebsites: v.optional(v.number()),
  fresh: partValidator,
  ai: partValidator,
  mainPage: v.union(v.string(), v.null()),
  pages: v.array(v.string()),
  links: v.optional(v.array(v.object({ from: v.string(), to: v.string(), words: v.string() }))),
  cutOff: v.optional(v.array(v.string())),
});

/**
 * A topic's own page (the Topics canvas's "Topic" board, 9 December 2026): its figures and group, each website's five
 * parts for a measured topic, its one page and the brief for it. Every topic in the business has a brief, written the
 * first time its page is opened (`topicBriefAsk.askBrief`). Null while the website has no build or no such topic.
 */
export const topicDetail = tenantQuery({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({
    host: v.string(),
    build: buildValidator,
    topic: topicValidator,
    group: v.union(v.null(), v.object({ key: v.string(), name: v.string() })),
    /** The figures the specialist was handed: Search Console's span and the site audit's day. */
    searchConsole: v.union(v.null(), v.object({ from: v.string(), to: v.string() })),
    crawledOn: v.union(v.string(), v.null()),
    /** The topic's one page, and whether your website has it; null until the topic is planned. */
    page: v.union(v.null(), v.object({ path: v.string(), isNew: v.boolean() })),
    parts: v.array(partsValidator),
    /** The brief for the topic's page, once it's written, and whether it's being written now. */
    brief: v.union(v.null(), topicBriefValidator),
    briefWriting: v.boolean(),
    /** Lines the checks still found at fault in the brief, said beside it rather than hidden. */
    briefFaults: v.number(),
  })),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const topic = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", build._id).eq("key", args.topicKey)).first();
    if (!topic) return null;
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).first();
    const group = await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).filter((q) => q.eq(q.field("key"), topic.groupKey)).first();
    const parts = await ctx.db.query("insightTopicParts").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).take(MOST_SITES);
    const advice = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).first();
    const measured = await measuredKeys(ctx, build._id);
    const page = plan ? onePageMap(plan.facts).subtopics[0] : undefined;
    const path = page?.page.path ?? null;
    // A build made before 9 December 2026 kept briefs for other pages of the topic: only its one page's counts.
    const brief = path ? advice?.briefs?.find((each) => each.for === TOPIC_BRIEF && each.path === path) ?? null : null;
    return {
      host: site.website.displayHost,
      build: buildOf(build),
      topic: topicOf(topic, measured),
      group: group ? { key: group.key, name: group.name } : null,
      searchConsole: plan?.facts.searchConsole ?? null,
      crawledOn: plan?.facts.crawledOn ?? null,
      page: path ? { path, isNew: page?.page.kind === "NEW" } : null,
      parts: parts.map(({ _id, _creationTime, buildId, topicKey, coverage, depth, ...part }) => part),
      brief,
      // A query's clock is the moment it ran, so an ask past its window shows as asked until the page reads again.
      briefWriting: !brief && (advice?.briefsAsked ?? []).some((entry) => entry.id === TOPIC_BRIEF && Date.now() - entry.at < BRIEF_ASK_FRESH_MS),
      briefFaults: brief ? advice?.briefFaults?.length ?? 0 : 0,
    };
  },
});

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
  }),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    const latest = await ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", site.hold._id)).order("desc").first();
    const running = latest?.status === "RUNNING";
    if (!build) return { advice: null, failed: null, faults: 0, running, advised: false };
    const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", build._id).eq("groupKey", args.groupKey)).first();
    const advised = !!held || !!(await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", build._id)).first());
    return { advice: held?.advice ?? null, failed: held?.failed ?? null, faults: held?.faults?.length ?? 0, running, advised };
  },
});

const placeValidator = v.object({ site: v.number(), position: v.number(), page: v.string() });

/**
 * A topic's keywords, the most searched first: each website's place and page, and for a measured topic
 * Search Console's figures for the website over the specialist's span.
 */
export const topicKeywordRows = tenantQuery({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string() },
  returns: v.array(v.object({
    keyword: v.string(),
    volume: v.number(),
    places: v.array(placeValidator),
    sc: v.union(v.null(), v.object({ shown: v.number(), position: v.number(), page: v.string() })),
  })),
  handler: async (ctx, args) => {
    const { build } = await newestBuild(ctx, args.siteId);
    if (!build) return [];
    const rows = await topicKeywords(ctx, build._id, args.topicKey);
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).first();
    const scOf = new Map((plan?.facts.keywords ?? []).filter((row) => row.sc).map((row) => [row.search, row.sc]));
    return rows
      .map((row) => ({ keyword: row.keyword, volume: row.volume, places: row.places ?? [], sc: scOf.get(row.keyword) ?? null }))
      .sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword));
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
