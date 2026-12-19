import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { keyTopicsOf } from "./keyTopics";
import { keepAdvice } from "./topicAdvice";
import { businessOf, lastBuild, MOST_GROUPS, TOPICS_ROLE } from "./topicMap";
import { buildTopics } from "./topicReads";
import { insightsOn } from "./topicResults";

/** What sorting a website's saved topics into its key topics reads and saves (`topicKeySort.sortAgain`). */

/** Keywords read in one go: each has up to twenty-one places. */
const KEYWORDS_A_PART = 1_000;

const linksValidator = v.array(v.object({ key: v.string(), shared: v.number() }));

/**
 * The website's newest topics and the run that sorts them, or why not: a build is still running, so it's sorted after, or
 * there's nothing to sort (no topics yet, no key topics, the Topical Authority specialist is off, or the company's Insights is,
 * which can go off while a sort waits for a build).
 */
export const startSort = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.literal("BUILDING"), v.object({
    buildId: v.id("insightTopicBuilds"), runId: v.id("agentRuns"), companyId: v.id("companies"), host: v.string(), siteCount: v.number(), does: v.string(),
    keyTopics: v.array(v.object({ name: v.string(), covers: v.string() })), keyTopicsChangedAt: v.union(v.null(), v.number()),
  })),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.companyWebsiteId);
    const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", TOPICS_ROLE)).first();
    if (!hold || !agent || agent.isActive === false || !(await insightsOn(ctx, hold.companyId))) return null;
    const newest = await ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", hold._id)).order("desc").first();
    if (newest?.status === "RUNNING") return "BUILDING";
    const build = await lastBuild(ctx, hold._id);
    const topics = await keyTopicsOf(ctx, hold._id);
    if (!build || !topics.length) return null;
    const host = build.sites[0]?.host ?? "the website";
    const now = Date.now();
    const runId = await ctx.db.insert("agentRuns", {
      agentId: agent._id, triggerType: "EVENT", objective: `Sort ${host}'s saved topics into its key topics.`, title: `Key topics sorted: ${host}`,
      status: "RUNNING", companyId: hold.companyId, startedAt: now, updatedAt: now,
    });
    return {
      buildId: build._id, runId, companyId: hold.companyId, host, siteCount: build.sites.length, does: await businessOf(ctx, hold._id),
      keyTopics: topics.map(({ name, covers }) => ({ name, covers })), keyTopicsChangedAt: hold.keyTopicsChangedAt ?? null,
    };
  },
});

export const topicsToSort = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.array(v.object({ key: v.string(), name: v.string(), page: v.union(v.null(), v.string()), outside: v.boolean(), volume: v.number() })),
  handler: async (ctx, args) => (await buildTopics(ctx, args.buildId)).map((topic) => {
    // The page that ranks for the most of it, whoever's: it tells "app land", a client's project, from making apps.
    const [best] = [...topic.sites].filter((site) => site.page).sort((a, b) => b.ranked - a.ranked);
    return { key: topic.key, name: topic.name, page: best ? `${best.host}${best.page}` : null, outside: topic.fit === "OUTSIDE", volume: topic.volume };
  }),
});

/** The build's keywords that are in a topic and have places saved, a part at a time. */
export const placedKeywords = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), cursor: v.union(v.null(), v.string()) },
  returns: v.object({
    rows: v.array(v.object({ keyword: v.string(), topicKey: v.string(), volume: v.number(), places: v.array(v.object({ site: v.number(), position: v.number(), page: v.string() })) })),
    cursor: v.string(), done: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const part = await ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => q.eq("buildId", args.buildId)).paginate({ cursor: args.cursor, numItems: KEYWORDS_A_PART });
    return {
      rows: part.page.flatMap((row) => (row.topicKey && row.places ? [{ keyword: row.keyword, topicKey: row.topicKey, volume: row.volume, places: row.places }] : [])),
      cursor: part.continueCursor, done: part.isDone,
    };
  },
});

/**
 * The new groups, all saved at once so no page shows half of them. False, and nothing saved, where the key topics changed
 * while they were being sorted. What to do written before `sortedAt` was for the groups before (`topicScreens.groupAdvice`), so
 * that of the key topics that didn't change is kept on in the same save (`topicAdvice.keepAdvice`).
 */
export const saveSort = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"), keyTopicsChangedAt: v.union(v.null(), v.number()),
    groups: v.array(v.object({ key: v.string(), name: v.string(), topics: v.number(), pages: v.array(v.number()) })),
    topics: v.array(v.object({ key: v.string(), groupKey: v.string(), links: linksValidator })),
    pages: v.array(v.number()),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    const hold = build ? await ctx.db.get(build.companyWebsiteId) : null;
    if (!build || !hold || (hold.keyTopicsChangedAt ?? null) !== args.keyTopicsChangedAt) return false;
    for (const held of await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(MOST_GROUPS)) await ctx.db.delete(held._id);
    for (const group of args.groups) await ctx.db.insert("insightTopicGroups", { buildId: build._id, ...group });
    const sorted = new Map(args.topics.map((topic) => [topic.key, topic]));
    for (const topic of await buildTopics(ctx, build._id)) {
      const now = sorted.get(topic.key);
      if (now) await ctx.db.patch(topic._id, { groupKey: now.groupKey, inBusiness: now.groupKey !== "", links: now.links });
    }
    await ctx.db.patch(build._id, { groups: args.groups.length, pages: args.pages, sortedAt: Date.now() });
    await keepAdvice(ctx, build);
    return true;
  },
});
