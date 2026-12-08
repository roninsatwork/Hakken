import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { holdProfileOf } from "./holdProfiles";
import { listPlace } from "./siteListAi";
import { checkDaysValidator, subtopicPageValidator, topicLeftOutValidator, topicMapValidator, topicSiteFiguresValidator, topicStageValidator } from "./topicMapSchema";
import { topicFactsValidator, MOST_SUBTOPICS, BUSY_WAIT_MS, samePage } from "./utils/topicalAuthority";
import { readBudget } from "./utils/topicPages";
import { insightsOn, measuredTopics } from "./topicResults";
import { buildTopics } from "./topicReads";
import { isTrackedHold } from "./utils/websitePairing";
import { addressOf } from "./utils/pageAddresses";
import { MOST_TRACKED } from "./utils/topicCounts";

/**
 * Reads and saves for Insights' topic map (topicMapSchema.ts). The sorting itself is `topicMapRun.ts`; the rules it
 * follows are `utils/topicMap.ts`.
 */

const ROLE = "INSIGHTS_TOPICAL_AUTHORITY" as const;

/** Ranked keywords read at a time: each row is small, as only what the sorting needs is handed back. */
const RANK_PAGE = 2_000;
/** Rows saved at a time. */
export const SAVE_CHUNK = 400;

type Reader = Pick<QueryCtx, "db">;

/** The last finished build for a website, if any. */
export async function lastBuild(ctx: Reader, companyWebsiteId: Id<"companyWebsites">): Promise<Doc<"insightTopicBuilds"> | null> {
  for await (const build of ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", companyWebsiteId)).order("desc")) {
    if (build.status === "DONE") return build;
  }
  return null;
}

const siteValidator = v.object({ websiteId: v.id("websites"), host: v.string() });

/** Who is compared, where from, what the business does and last month's places: all the sorting needs but the keywords. */
export const buildInputsInternal = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({
    companyId: v.id("companies"),
    websiteId: v.id("websites"),
    locationCode: v.number(),
    sites: v.array(siteValidator),
    business: v.string(),
    brandNames: v.array(v.string()),
    previousBuildId: v.union(v.null(), v.id("insightTopicBuilds")),
    previousGroups: v.array(v.string()),
  })),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.companyWebsiteId);
    if (!hold || isTrackedHold(hold)) return null;
    const tracked = (await ctx.db.query("companyWebsites").withIndex("by_company_against", (q) => q.eq("companyId", hold.companyId).eq("againstWebsiteId", hold.websiteId)).take(MOST_TRACKED)).filter(isTrackedHold);
    const sites: { websiteId: Id<"websites">; host: string }[] = [];
    for (const each of [hold, ...tracked]) {
      const website = await ctx.db.get(each.websiteId);
      if (website) sites.push({ websiteId: website._id, host: website.host });
    }
    const brandNames: string[] = [];
    for (const each of [hold, ...tracked]) {
      const profile = await holdProfileOf(ctx, each._id);
      for (const brand of profile?.brandNames ?? []) brandNames.push(brand.name);
    }
    const profile = await holdProfileOf(ctx, hold._id);
    const business = [profile?.businessDescription, profile?.sector ? `Sector: ${profile.sector}.` : "", profile?.marketLabel ? `Sells to: ${profile.marketLabel}.` : ""].filter(Boolean).join(" ");
    const previous = await lastBuild(ctx, hold._id);
    const previousGroups = previous ? (await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", previous._id)).take(100)).map((group) => group.name) : [];
    return {
      companyId: hold.companyId,
      websiteId: hold.websiteId,
      locationCode: listPlace(hold),
      sites,
      business,
      brandNames,
      previousBuildId: previous?._id ?? null,
      previousGroups,
    };
  },
});

const rankRowValidator = v.object({ keyword: v.string(), page: v.string(), url: v.union(v.string(), v.null()), position: v.union(v.number(), v.null()), volume: v.number(), traffic: v.number(), day: v.string() });

/**
 * One page of a website's ranked keywords, slimmed to what the sorting reads, with each ranking page's full address.
 *
 * Only the places its latest keyword check found (`from`, `siteSummaries.latestKeywordCheck`), as Visibility counts
 * them (Anthony, 8 December 2026: "i dont trust the data i am seeing"). A tracked website's check returns part of its
 * list, so a place it didn't find again is never marked lost, and the topics had counted chilliapple.co.uk's places from
 * 26 September beside the first website built's from 27 November. A keyword lost, with no place, isn't read either.
 */
export const rankPageInternal = internalQuery({
  args: { websiteId: v.id("websites"), host: v.string(), locationCode: v.number(), cursor: v.union(v.null(), v.string()), from: v.optional(v.union(v.null(), v.string())) },
  returns: v.object({ rows: v.array(rankRowValidator), day: v.union(v.null(), v.string()), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("siteKeywordRanks").withIndex("by_site_keyword", (q) => q.eq("websiteId", args.websiteId).eq("locationCode", args.locationCode)).paginate({ cursor: args.cursor, numItems: RANK_PAGE });
    let day: string | null = null;
    const rows = page.page
      .filter((row) => row.position !== undefined && (!args.from || row.day >= args.from))
      .map((row) => {
        if (!day || row.day > day) day = row.day;
        return { keyword: row.keyword, page: row.page, url: addressOf(row, args.host) ?? null, position: row.position ?? null, volume: row.volume, traffic: typeof row.traffic === "number" ? row.traffic : 0, day: row.day };
      });
    return { rows, day, cursor: page.continueCursor, done: page.isDone };
  },
});

/** Pages looked up at once for where their addresses land. */
const LANDED_LOOKUP_MOST = 200;

/**
 * Where some addresses land, this month or last: checked by the build's landing step (`topicPageLandings`) or read
 * whole for a topic (`topicPageReads`). pixelfield.co.uk's Leeds, Birmingham, Glasgow, Liverpool and startups
 * addresses all landed on its London page on 8 December 2026, and the topics counted them as five more pages. Only
 * addresses landing elsewhere are returned.
 */
export const landedAddressesInternal = internalQuery({
  args: { urls: v.array(v.string()), months: v.array(v.string()) },
  // `checked`: how many of the addresses it looked at, from the first. A page read is a big row, so it stops once it
  // has read as much as one query may and the caller asks again from there.
  returns: v.object({ landed: v.array(v.object({ url: v.string(), landedUrl: v.string() })), checked: v.number() }),
  handler: async (ctx, args) => {
    const out: { url: string; landedUrl: string }[] = [];
    const budget = readBudget();
    let checked = 0;
    for (const url of args.urls.slice(0, LANDED_LOOKUP_MOST)) {
      if (budget.spent()) break;
      checked += 1;
      for (const month of args.months) {
        // Checked where it lands, or read whole, the newest month first.
        const landing = await ctx.db.query("topicPageLandings").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", month)).first();
        const read = landing?.landedUrl ? null : await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", month)).first();
        budget.add(read);
        const landedUrl = landing?.landedUrl ?? (read?.status === "READ" ? read.landedUrl : null);
        if (!landedUrl) continue;
        if (landedUrl !== url) out.push({ url, landedUrl });
        break;
      }
    }
    return { landed: out, checked };
  },
});

/** Last month's topic for each keyword, a page at a time. */
export const previousPlacesInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), cursor: v.union(v.null(), v.string()) },
  returns: v.object({ places: v.array(v.object({ keyword: v.string(), topicKey: v.string(), topicName: v.string() })), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => q.eq("buildId", args.buildId)).paginate({ cursor: args.cursor, numItems: RANK_PAGE });
    const names = new Map<string, string>();
    const places: { keyword: string; topicKey: string; topicName: string }[] = [];
    for (const row of page.page) {
      if (!row.topicKey) continue;
      if (!names.has(row.topicKey)) {
        const topic = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", args.buildId).eq("key", row.topicKey as string)).first();
        names.set(row.topicKey, topic?.name ?? row.topicKey);
      }
      places.push({ keyword: row.keyword, topicKey: row.topicKey, topicName: names.get(row.topicKey) as string });
    }
    return { places, cursor: page.continueCursor, done: page.isDone };
  },
});

/** A website's builds looked at for one still running: a build a month, and a year and more kept. */
const RUNNING_LOOKED_AT = 20;

/**
 * A build started, with the Topical Authority specialist's run to log it on, and watched from its first step (`watchBuild`):
 * null while the specialist isn't made or is switched off. A website has one build running for a month at a time, so
 * a second asked for while one runs is refused and named (`running`). A build left running with no step alive, from
 * before steps were all watched, is failed first, saying so.
 */
export const startBuildInternal = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), companyId: v.id("companies"), websiteId: v.id("websites"), locationCode: v.number(), sites: v.array(siteValidator), month: v.string() },
  returns: v.union(v.null(), v.object({ buildId: v.id("insightTopicBuilds"), runId: v.id("agentRuns") }), v.object({ running: v.id("insightTopicBuilds") })),
  handler: async (ctx, args) => {
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", ROLE)).first();
    if (!agent || agent.isActive === false) return null;
    const now = Date.now();
    const held = await ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", args.companyWebsiteId)).order("desc").take(RUNNING_LOOKED_AT);
    for (const build of held) {
      if (build.status !== "RUNNING") continue;
      if (await failIfStalled(ctx, build, now)) continue;
      if (build.month === args.month) return { running: build._id };
    }
    const host = args.sites[0]?.host ?? "the website";
    const runId = await ctx.db.insert("agentRuns", {
      agentId: agent._id,
      triggerType: "EVENT",
      objective: `Sort ${host}'s keywords, and its tracked websites', into topics and groups for ${args.month}.`,
      title: `Topics for ${host}, ${args.month}`,
      status: "RUNNING",
      companyId: args.companyId,
      startedAt: now,
      updatedAt: now,
    });
    const buildId = await ctx.db.insert("insightTopicBuilds", {
      companyId: args.companyId,
      companyWebsiteId: args.companyWebsiteId,
      websiteId: args.websiteId,
      locationCode: args.locationCode,
      month: args.month,
      status: "RUNNING",
      runId,
      sites: args.sites,
      keywords: 0, topics: 0, groups: 0, brand: 0, unrelated: 0, byPages: 0, byAi: 0,
      startedAt: now,
      // Watched from the first step: one cut off at an action's ten minutes is begun again, like any other.
      stage: "START",
      stepAt: now,
    });
    await ctx.scheduler.runAfter(STEP_STALLED_MS, internal.topicMap.watchBuild, { buildId, stepAt: now });
    return { buildId, runId };
  },
});

/**
 * The first step begun again (`watchBuild`): what an earlier try saved of the build's topics and keywords is cleared a
 * part at a time, so the step saves them once. True while there's more to clear.
 */
export const clearFirstStepInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const keywords = await ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => q.eq("buildId", args.buildId)).take(SAVE_CHUNK * 4);
    for (const row of keywords) await ctx.db.delete(row._id);
    const topics = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", args.buildId)).take(SAVE_CHUNK);
    for (const row of topics) await ctx.db.delete(row._id);
    return keywords.length === SAVE_CHUNK * 4 || topics.length === SAVE_CHUNK;
  },
});

export const saveGroupsInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), groups: v.array(v.object({ key: v.string(), name: v.string(), topics: v.number() })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    // Saved afresh, so a finishing step begun again doesn't save them twice.
    for (const held of await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", args.buildId)).take(MOST_GROUPS)) await ctx.db.delete(held._id);
    for (const group of args.groups) await ctx.db.insert("insightTopicGroups", { buildId: args.buildId, ...group });
    return null;
  },
});

/** Topics named while the sorting runs, saved with their figures to come (`finishTopicsInternal`). */
export const addTopicsInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), topics: v.array(v.object({ key: v.string(), name: v.string() })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const topic of args.topics) {
      const held = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", args.buildId).eq("key", topic.key)).first();
      if (held) continue;
      await ctx.db.insert("insightTopics", { buildId: args.buildId, key: topic.key, name: topic.name, groupKey: "", inBusiness: true, from: "AI", keywords: 0, volume: 0, sites: [] });
    }
    return null;
  },
});

const buildStateValidator = v.object({
  companyWebsiteId: v.id("companyWebsites"),
  companyId: v.id("companies"),
  status: v.union(v.literal("RUNNING"), v.literal("DONE"), v.literal("FAILED")),
  runId: v.union(v.null(), v.id("agentRuns")),
  /** The month it sorts: every step reads that month's pages and Google's results, whatever the day it runs. */
  month: v.string(),
  locationCode: v.number(),
  sites: v.array(siteValidator),
  /** Its group once the topics are grouped, else empty. */
  topics: v.array(v.object({ key: v.string(), name: v.string(), groupKey: v.string(), inBusiness: v.boolean() })),
});

/** A build while it runs: who it's for and the topics named so far. */
export const buildStateInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.union(v.null(), buildStateValidator),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const topics = await buildTopics(ctx, args.buildId);
    return {
      companyWebsiteId: build.companyWebsiteId, companyId: build.companyId, status: build.status, runId: build.runId ?? null, month: build.month,
      locationCode: build.locationCode, sites: build.sites, topics: topics.map((topic) => ({ key: topic.key, name: topic.name, groupKey: topic.groupKey, inBusiness: topic.inBusiness })),
    };
  },
});

/** Groups one build holds at most: a build sorts its topics into ten to thirty. */
export const MOST_GROUPS = 200;

/** Subtopics one build holds at most: twenty measured topics' maps of `MOST_SUBTOPICS` each. */
export const MOST_BUILD_SUBTOPICS = 20 * MOST_SUBTOPICS;

/** Websites one build compares at most, each with its parts in a topic: the company's own and its tracked websites. */
export const MOST_SITES = 50;

/** Plans one build holds at most: one for each topic it measures, carried on or mapped. */
export const MOST_PLANS = 100;

const keywordRowValidator = v.object({ keyword: v.string(), topicKey: v.optional(v.string()), leftOut: v.optional(topicLeftOutValidator), volume: v.number(), byAi: v.optional(v.boolean()) });

/** A build's keywords, a page at a time, with where each sits so far. */
export const keywordPageInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), cursor: v.union(v.null(), v.string()) },
  returns: v.object({ rows: v.array(keywordRowValidator), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => q.eq("buildId", args.buildId)).paginate({ cursor: args.cursor, numItems: RANK_PAGE });
    return {
      rows: page.page.map((row) => ({ keyword: row.keyword, volume: row.volume, ...(row.topicKey ? { topicKey: row.topicKey } : {}), ...(row.leftOut ? { leftOut: row.leftOut } : {}), ...(row.byAi ? { byAi: true } : {}) })),
      cursor: page.continueCursor,
      done: page.isDone,
    };
  },
});

/**
 * The topics a build measures, without their keywords: a measured topic can hold thousands, and ten of them read in one
 * query passed what a query may read on a big website. The steps read each topic's keywords a part at a time
 * (`topicKeywordPageInternal`, `topicMapRun.readMeasured`).
 */
export const measuredInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.array(v.object({ key: v.string(), name: v.string() })),
  handler: async (ctx, args) => {
    return measuredTopics(await buildTopics(ctx, args.buildId)).map((topic) => ({ key: topic.key, name: topic.name }));
  },
});

/** One topic's keywords, a page at a time, with each one's subtopic once the topic is mapped. */
export const topicKeywordPageInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), cursor: v.union(v.null(), v.string()) },
  returns: v.object({ rows: v.array(v.object({ keyword: v.string(), volume: v.number(), subtopicKey: v.optional(v.string()) })), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, args) => {
    const page = await ctx.db.query("insightTopicKeywords").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).paginate({ cursor: args.cursor, numItems: RANK_PAGE });
    return {
      rows: page.page.map((row) => ({ keyword: row.keyword, volume: row.volume, ...(row.subtopicKey ? { subtopicKey: row.subtopicKey } : {}) })),
      cursor: page.continueCursor,
      done: page.isDone,
    };
  },
});

/** Google's top results this month for some keywords, from any purchase that filed them, the newest day first. */
export const serpTopsInternal = internalQuery({
  args: { keywords: v.array(v.string()), locationCode: v.number(), from: v.string(), most: v.number() },
  returns: v.array(v.object({ keyword: v.string(), urls: v.array(v.string()) })),
  handler: async (ctx, args) => {
    const out = [];
    for (const keyword of args.keywords.slice(0, LOOKUP_MOST)) {
      const page = await ctx.db.query("siteSerpPages").withIndex("by_keyword_place_day", (q) => q.eq("keyword", keyword).eq("locationCode", args.locationCode).gte("day", args.from)).order("desc").first();
      if (!page) continue;
      out.push({ keyword, urls: page.results.filter((row) => row.url).sort((a, b) => a.position - b.position).slice(0, args.most).map((row) => row.url as string) });
    }
    return out;
  },
});

/** Lookups one query makes at most. */
const LOOKUP_MOST = 200;

/** Which measured topics have a plan already, mapped or failed: a step begun again doesn't map one twice. */
export const plannedTopicsInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId)).take(MOST_PLANS);
    // A plan with neither a map nor a failure is waiting for the AI, so it's still to map.
    return rows.filter((row) => row.map || row.failed).map((row) => row.topicKey);
  },
});

/** Times the AI was too busy to map a topic in this build. */
export const planWaitsInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).first();
    return plan?.waits ?? 0;
  },
});

/** Last month's map of a topic and the keywords it placed, from the website's newest finished build before this one. */
export const previousPlanInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({ buildId: v.id("insightTopicBuilds"), map: topicMapValidator, searches: v.array(v.string()) })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const before = await ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", build.companyWebsiteId).lt("startedAt", build.startedAt)).order("desc").take(12);
    const previous = before.find((each) => each.status === "DONE");
    if (!previous) return null;
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", previous._id).eq("topicKey", args.topicKey)).first();
    return plan?.map ? { buildId: previous._id, map: plan.map, searches: plan.facts.keywords.map((row) => row.search) } : null;
  },
});

/** One topic's plan, its subtopics and each keyword's subtopic, saved afresh so a step begun again saves them once. */
export const savePlanInternal = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"),
    topicKey: v.string(),
    facts: topicFactsValidator,
    map: v.optional(topicMapValidator),
    mended: v.optional(v.number()),
    failed: v.optional(v.string()),
    waits: v.optional(v.number()),
    runId: v.optional(v.id("agentRuns")),
    subtopics: v.array(v.object({
      key: v.string(), mapId: v.string(), name: v.string(), target: v.string(), keywords: v.array(v.string()), volume: v.number(), questions: v.array(v.string()),
      wants: v.string(), page: subtopicPageValidator, why: v.string(),
    })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const table of ["insightTopicPlans", "insightSubtopics"] as const) {
      const held = await ctx.db.query(table).withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).take(500);
      for (const row of held) await ctx.db.delete(row._id);
    }
    const { subtopics, ...plan } = args;
    await ctx.db.insert("insightTopicPlans", { ...plan, at: Date.now() });
    for (const { keywords, ...subtopic } of subtopics) {
      await ctx.db.insert("insightSubtopics", { buildId: args.buildId, topicKey: args.topicKey, ...subtopic, keywords: keywords.length });
      for (const keyword of keywords) {
        const held = await ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => q.eq("buildId", args.buildId).eq("keyword", keyword)).first();
        if (held) await ctx.db.patch(held._id, { subtopicKey: subtopic.key });
      }
    }
    return null;
  },
});

/** A build's subtopics. */
export const subtopicsInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.array(v.object({ topicKey: v.string(), key: v.string(), name: v.string(), target: v.string(), questions: v.array(v.string()), page: v.optional(subtopicPageValidator) })),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("insightSubtopics").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId)).take(MOST_BUILD_SUBTOPICS);
    return rows.map((row) => ({ topicKey: row.topicKey, key: row.key, name: row.name, target: row.target, questions: row.questions, ...(row.page ? { page: row.page } : {}) }));
  },
});

/** Keywords placed by one answer: a topic, or left out. */
export const placeInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), rows: v.array(v.object({ keyword: v.string(), topicKey: v.optional(v.string()), leftOut: v.optional(topicLeftOutValidator), byAi: v.boolean() })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const row of args.rows) {
      const held = await ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => q.eq("buildId", args.buildId).eq("keyword", row.keyword)).first();
      if (!held) continue;
      await ctx.db.patch(held._id, { topicKey: row.topicKey, leftOut: row.leftOut, byAi: row.byAi || undefined });
    }
    return null;
  },
});

/** Each topic's group and figures, once every keyword is placed. */
export const finishTopicsInternal = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"),
    topics: v.array(v.object({
      key: v.string(), groupKey: v.string(), inBusiness: v.boolean(), from: v.union(v.literal("PAGES"), v.literal("AI")),
      keywords: v.number(), volume: v.number(), sites: v.array(topicSiteFiguresValidator),
      missing: v.optional(v.number()), missingVolume: v.optional(v.number()), links: v.optional(v.array(v.object({ key: v.string(), shared: v.number() }))),
    })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const { key, ...figures } of args.topics) {
      const held = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", args.buildId).eq("key", key)).first();
      if (held) await ctx.db.patch(held._id, figures);
    }
    return null;
  },
});

/** What the Topics screens read beside each topic's figures: each website's pages in each group and in all. */
export const savePageCountsInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), groups: v.array(v.object({ key: v.string(), pages: v.array(v.number()) })), all: v.array(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const pagesOf = new Map(args.groups.map((group) => [group.key, group.pages]));
    for (const group of await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", args.buildId)).take(MOST_GROUPS)) {
      const pages = pagesOf.get(group.key);
      if (pages) await ctx.db.patch(group._id, { pages });
    }
    await ctx.db.patch(args.buildId, { pages: args.all });
    return null;
  },
});

/** Each topic's missing keywords and links, for a build made before they were saved (`topicMapRun.fillScreenFigures`). */
export const patchTopicExtrasInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), topics: v.array(v.object({ key: v.string(), missing: v.number(), missingVolume: v.number(), links: v.array(v.object({ key: v.string(), shared: v.number() })) })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const { key, ...extra } of args.topics) {
      const held = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", args.buildId).eq("key", key)).first();
      if (held) await ctx.db.patch(held._id, extra);
    }
    return null;
  },
});

/** Each keyword's places, saved on its row for the keyword lists and a keyword's own page. */
export const saveKeywordPlacesInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), keywords: v.array(v.object({ keyword: v.string(), places: v.array(v.object({ site: v.number(), position: v.number(), page: v.string() })) })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const { keyword, places } of args.keywords) {
      const held = await ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => q.eq("buildId", args.buildId).eq("keyword", keyword)).first();
      // The company's own page with it, so one of your pages reads only its own keywords (`by_build_own_page`).
      const own = places.find((place) => place.site === 0);
      if (held) await ctx.db.patch(held._id, { places, ownPage: own ? samePage(own.page) : undefined });
    }
    return null;
  },
});

/** A named topic left with no keyword, such as a page group the AI later split, is taken out. */
export const dropEmptyTopicsInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), keys: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const key of args.keys) {
      const held = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", args.buildId).eq("key", key)).first();
      if (held) await ctx.db.delete(held._id);
    }
    return null;
  },
});

/** How long a step may go without moving before it's begun again: past an action's ten minutes, with room. */
const STEP_STALLED_MS = 13 * 60 * 1000;
/** Times one step is begun again before the build is called failed: a step that hands on starts its count again. */
const MOST_RESTARTS = 2;
/**
 * A running build whose step hasn't moved for this long has no step alive: its watch would have begun the step again
 * or failed the build long before (a step's watch fires `STEP_STALLED_MS` on, after any wait for a busy AI). Only a
 * build from before every step was watched, or one whose watch was lost, gets here.
 */
export const STALLED_FOR_GOOD_MS = 2 * 60 * 60 * 1000;

const STEP_NAMES = { START: "first", PLACE: "placing", LAND: "landing check", FINISH: "grouping", MAP: "mapping", READ: "page reading", MEASURE: "measuring", ADVISE: "advice", BRIEF: "briefs", PLAIN: "plainer words" } as const;

/**
 * A running build with no step alive, failed and saying so, with its run: true when it was. Its rows are cleared with
 * it a month on, as any failed build's are (`clearOldBuilds`).
 */
async function failIfStalled(ctx: MutationCtx, build: Doc<"insightTopicBuilds">, now: number): Promise<boolean> {
  if (build.status !== "RUNNING" || now - (build.stepAt ?? build.startedAt) < STALLED_FOR_GOOD_MS + BUSY_WAIT_MS) return false;
  const why = `The ${build.stage ? STEP_NAMES[build.stage] : "first"} step stopped without handing on, and nothing began it again.`;
  await ctx.db.patch(build._id, { status: "FAILED", why, finishedAt: now });
  if (build.runId) await ctx.scheduler.runAfter(0, internal.roleRuns.finishRoleRun, { runId: build.runId, status: "FAILED", summary: why });
  return true;
}

/** A step begins: marked, and watched. Handing on means the step before finished, so its count of restarts starts again. */
export const stepInternal = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"),
    stage: topicStageValidator,
    /** How long the next step waits before it starts, while the AI is too busy: the watch allows for it. */
    waitMs: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const stepAt = Date.now();
    await ctx.db.patch(args.buildId, { stage: args.stage, stepAt, restarts: 0 });
    await ctx.scheduler.runAfter(STEP_STALLED_MS + (args.waitMs ?? 0), internal.topicMap.watchBuild, { buildId: args.buildId, stepAt });
    return null;
  },
});

/**
 * A step that never handed on, begun again where it stopped, and watched again: placing reads what's still to place,
 * finishing saves its groups afresh and the first step clears what it saved and starts over. A step that stalls a
 * third time running is failed, saying so, rather than left running. A build from before the first step was watched
 * (no step named) is failed.
 */
export const watchBuild = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), stepAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build || build.status !== "RUNNING" || build.stepAt !== args.stepAt) return null;
    const restarts = build.restarts ?? 0;
    if (!build.stage || restarts >= MOST_RESTARTS) {
      const why = build.stage ? `The ${STEP_NAMES[build.stage]} step stopped ${restarts + 1} times without handing on.` : "The first step stopped without handing on.";
      await ctx.db.patch(args.buildId, { status: "FAILED", why, finishedAt: Date.now() });
      if (build.runId) await ctx.scheduler.runAfter(0, internal.roleRuns.finishRoleRun, { runId: build.runId, status: "FAILED", summary: why });
      return null;
    }
    // Watched again, so a step begun again and cut off again is caught too.
    const stepAt = Date.now();
    await ctx.db.patch(args.buildId, { restarts: restarts + 1, stepAt });
    await ctx.scheduler.runAfter(STEP_STALLED_MS, internal.topicMap.watchBuild, { buildId: args.buildId, stepAt });
    if (build.stage === "START") {
      await ctx.scheduler.runAfter(0, internal.topicMapRun.buildTopicMap, { companyWebsiteId: build.companyWebsiteId, month: build.month, buildId: args.buildId });
      return null;
    }
    const step = { PLACE: internal.topicMapRun.placeStep, LAND: internal.topicMapRun.landStep, FINISH: internal.topicMapRun.finishStep, MAP: internal.topicMapRun.mapStep, READ: internal.topicMapRun.readStep, MEASURE: internal.topicMapRun.measureStep,
      ADVISE: internal.topicAdviceRun.adviseStep, BRIEF: internal.topicAdviceRun.briefStep, PLAIN: internal.topicAdviceRun.plainStep }[build.stage];
    await ctx.scheduler.runAfter(0, step, { buildId: args.buildId });
    return null;
  },
});

/**
 * The run a topic's map was being asked on, while it's still running: a mapping step begun again asks on the same run,
 * so the answers it already had are read back rather than asked for again (`insightsAsk.ask`).
 */
export const openMapRunInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string() },
  returns: v.union(v.null(), v.id("agentRuns")),
  handler: async (ctx, args) => {
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).first();
    if (!plan?.runId || plan.map || plan.failed) return null;
    return (await ctx.db.get(plan.runId))?.status === "RUNNING" ? plan.runId : null;
  },
});

export const saveTopicsInternal = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"),
    topics: v.array(v.object({
      key: v.string(), name: v.string(), groupKey: v.string(), inBusiness: v.boolean(), from: v.union(v.literal("PAGES"), v.literal("AI")),
      keywords: v.number(), volume: v.number(), sites: v.array(topicSiteFiguresValidator),
    })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const topic of args.topics) await ctx.db.insert("insightTopics", { buildId: args.buildId, ...topic });
    return null;
  },
});

export const saveKeywordsInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), keywords: v.array(v.object({ keyword: v.string(), topicKey: v.optional(v.string()), leftOut: v.optional(topicLeftOutValidator), volume: v.number(), byAi: v.optional(v.boolean()) })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const keyword of args.keywords) {
      // Saved once: a first step begun again after saving part of its keywords doesn't save them twice.
      const held = await ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => q.eq("buildId", args.buildId).eq("keyword", keyword.keyword)).first();
      if (held) await ctx.db.patch(held._id, { topicKey: keyword.topicKey, leftOut: keyword.leftOut, volume: keyword.volume, byAi: keyword.byAi });
      else await ctx.db.insert("insightTopicKeywords", { buildId: args.buildId, ...keyword });
    }
    return null;
  },
});

export const finishBuildInternal = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"),
    /** Absent: still running, saving only the day Visibility checked the keywords, or the counts once the topics are saved. */
    status: v.optional(v.union(v.literal("DONE"), v.literal("FAILED"))),
    why: v.optional(v.string()),
    rankedOn: v.optional(v.string()),
    /** The tracked websites with no rankings saved yet, read with the keywords. */
    notChecked: v.optional(v.array(v.string())),
    /** Each website's oldest and newest check among the places saved, in the order of the build's websites. */
    checkDays: v.optional(v.array(checkDaysValidator)),
    /** Each keyword's own page is saved on its row (`saveKeywordPlacesInternal`). */
    ownPagesSaved: v.optional(v.boolean()),
    counts: v.optional(v.object({ keywords: v.number(), topics: v.number(), groups: v.number(), brand: v.number(), unrelated: v.number(), byPages: v.number(), byAi: v.number() })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    if (!args.status) {
      await ctx.db.patch(args.buildId, {
        ...(args.rankedOn ? { rankedOn: args.rankedOn } : {}),
        ...(args.notChecked ? { notChecked: args.notChecked } : {}),
        ...(args.checkDays ? { checkDays: args.checkDays } : {}),
        ...(args.ownPagesSaved ? { ownPagesSaved: true } : {}),
        ...(args.counts ?? {}),
      });
      return null;
    }
    const run = build.runId ? await ctx.db.get(build.runId) : null;
    await ctx.db.patch(args.buildId, {
      status: args.status,
      ...(args.why ? { why: args.why } : {}),
      ...(args.rankedOn ? { rankedOn: args.rankedOn } : {}),
      ...(args.counts ?? {}),
      ...(typeof run?.costUsd === "number" ? { costUsd: run.costUsd } : {}),
      finishedAt: Date.now(),
    });
    return null;
  },
});

/** Builds kept for a website: a year and the month before it, so each month has its month a year back. */
const BUILDS_KEPT_DAYS = 13 * 31;
/** A failed build is kept a month, to read why. */
const FAILED_KEPT_DAYS = 31;

/**
 * A website's builds past keeping, cleared with their groups, topics and keywords, a part at a time: called after each
 * new build, and again by itself until none is left.
 */
export const clearOldBuilds = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const now = Date.now();
    const builds = await ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", args.companyWebsiteId)).order("asc").take(50);
    // A build left running with no step alive is failed, so it's cleared with the failed builds.
    for (const build of builds) if (await failIfStalled(ctx, build, now)) Object.assign(build, { status: "FAILED" });
    const old = builds.find((build) => build.status !== "RUNNING" && now - build.startedAt > (build.status === "FAILED" ? FAILED_KEPT_DAYS : BUILDS_KEPT_DAYS) * 86_400_000);
    if (!old) return null;
    let left = SAVE_CHUNK * 4;
    for (const table of ["insightTopicKeywords", "insightTopics", "insightTopicGroups", "insightSubtopics", "insightTopicParts", "insightTopicPlans", "insightTopicAdvice"] as const) {
      const rows = table === "insightTopicKeywords"
        ? await ctx.db.query(table).withIndex("by_build_keyword", (q) => q.eq("buildId", old._id)).take(left)
        : table === "insightTopics"
          ? await ctx.db.query(table).withIndex("by_build_key", (q) => q.eq("buildId", old._id)).take(left)
          : table === "insightSubtopics" || table === "insightTopicParts" || table === "insightTopicPlans" || table === "insightTopicAdvice"
            ? await ctx.db.query(table).withIndex("by_build_topic", (q) => q.eq("buildId", old._id)).take(left)
            : await ctx.db.query(table).withIndex("by_build", (q) => q.eq("buildId", old._id)).take(left);
      for (const row of rows) await ctx.db.delete(row._id);
      left -= rows.length;
      if (left <= 0) break;
    }
    if (left > 0) await ctx.db.delete(old._id);
    await ctx.scheduler.runAfter(0, internal.topicMap.clearOldBuilds, args);
    return null;
  },
});

/** A website's lines read a page at a time while looking for one of a collection's own, 2,000 at most. */
const CYCLE_LINES_PAGE = 500;
const CYCLE_LINES_PAGES = 4;

/**
 * Whether this collection checked a website: one of its own lines names it. Read by the website's lines since the
 * collection started, as a collection's lines run to thousands, and only this collection's count: another of the
 * company's collections running at the same time, for another of its websites' days, files lines too. Read in pages,
 * each from the last line's time, stopping at the first of its own.
 */
async function cycleChecked(ctx: Reader, cycle: Doc<"seoCollectionCycles">, websiteId: Id<"websites">): Promise<boolean> {
  let from = cycle.startedAt;
  for (let page = 0; page < CYCLE_LINES_PAGES; page += 1) {
    const lines = await ctx.db
      .query("seoCycleLines")
      .withIndex("by_company_website", (q) => q.eq("companyId", cycle.companyId).eq("websiteId", websiteId).gte("createdAt", from))
      .take(CYCLE_LINES_PAGE);
    if (lines.some((line) => line.cycleId === cycle._id)) return true;
    if (lines.length < CYCLE_LINES_PAGE) return false;
    const last = lines[lines.length - 1]!.createdAt;
    from = last > from ? last : from + 1;
  }
  return false;
}

/** Own websites read after a collection, at most. */
const OWNERS_READ = 200;
/** How long after a collection ends the sorting starts: its last answers are filed and its rebuilds released by then. */
const AFTER_COLLECTION_MS = 15 * 60 * 1000;

/**
 * After a company's monthly collection: each of its own websites collected is sorted into topics again, once a month,
 * while Insights is on for the company (Anthony, 6 December 2026: "Monthly"). It reads what Visibility saved and buys
 * nothing. The AI cost about $1.60 the first month for the first website built, against 7 tracked websites, 4,160 keywords (6
 * December 2026), and less after, as last month's places carry on.
 */
export const afterCompanyCollection = internalMutation({
  args: { cycleId: v.id("seoCollectionCycles") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const cycle = await ctx.db.get(args.cycleId);
    if (!cycle) return null;
    if (!(await insightsOn(ctx, cycle.companyId))) return null;
    const month = new Date().toISOString().slice(0, 7);
    const holds = await ctx.db.query("companyWebsites").withIndex("by_company", (q) => q.eq("companyId", cycle.companyId)).take(OWNERS_READ);
    for (const hold of holds) {
      if (isTrackedHold(hold) || hold.collectionEnabled === false) continue;
      // Only a website this collection checked: a company's websites each have their own day, and one built on another's
      // day would be built from last month's rankings, then skipped on its own day as built this month.
      if (!(await cycleChecked(ctx, cycle, hold.websiteId))) continue;
      const latest = await ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", hold._id)).order("desc").first();
      // A build left running with no step alive is failed, and the month built again.
      const stalled = latest ? await failIfStalled(ctx, latest, Date.now()) : false;
      if (latest && !stalled && latest.month === month && latest.status !== "FAILED") continue;
      await ctx.scheduler.runAfter(AFTER_COLLECTION_MS, internal.topicMapRun.buildTopicMap, { companyWebsiteId: hold._id, month });
    }
    return null;
  },
});
