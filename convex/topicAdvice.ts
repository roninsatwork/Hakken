import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { groupAdviceValidator, topicFitValidator } from "./topicMapSchema";
import { buildTopics } from "./topicReads";
import { groupPicks, missedSearches, type GroupFacts } from "./utils/topicGroupAdvice";
import { GROUPS_ADVISED, OTHER_GROUP } from "./utils/topicCounts";

/**
 * Reads and saves for each group's What to do (`topicAdviceRun.ts`), after the build has sorted its topics
 * (`topicMapRun.ts`). A topic's brief went with its page on 9 December 2026.
 */

/** A group's topics in the business, as its What to do reads them: your website's figures first. */
export function groupFactsOf(build: Doc<"insightTopicBuilds">, group: Pick<Doc<"insightTopicGroups">, "key" | "name">, topics: readonly Doc<"insightTopics">[]): GroupFacts {
  return {
    host: build.sites[0]?.host ?? "",
    group: group.name,
    tracked: build.sites.slice(1).map((site) => site.host),
    topics: topics.filter((topic) => topic.groupKey === group.key && topic.inBusiness).map((topic) => ({
      key: topic.key,
      name: topic.name,
      keywords: topic.keywords,
      searches: topic.volume,
      missing: topic.missing ?? 0,
      missed: topic.missingVolume ?? 0,
      ...(topic.fit ? { fit: topic.fit } : {}),
      sites: build.sites.map((site, at) => {
        const figures = topic.sites[at];
        return { host: site.host, ranked: figures?.ranked ?? 0, top10: figures?.top10 ?? 0, page: figures?.page ?? null };
      }),
    })),
  };
}

const groupFactsValidator = v.object({
  host: v.string(),
  group: v.string(),
  tracked: v.array(v.string()),
  topics: v.array(v.object({
    key: v.string(), name: v.string(), keywords: v.number(), searches: v.number(), missing: v.number(), missed: v.number(), fit: v.optional(topicFitValidator),
    sites: v.array(v.object({ host: v.string(), ranked: v.number(), top10: v.number(), page: v.union(v.string(), v.null()) })),
  })),
});

/**
 * The groups given What to do, the most missed searches first, each with its facts and where it has got to: written,
 * carried on or failed, and the AI's waits. A group with no topic to work on gets none, and nor does Other, whose topics
 * have no subject in common.
 */
export const groupAdviceStateInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.array(v.object({ groupKey: v.string(), facts: groupFactsValidator, done: v.boolean(), written: v.boolean(), waits: v.number(), runId: v.optional(v.id("agentRuns")) })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return [];
    const topics = await buildTopics(ctx, args.buildId);
    const groups = await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", args.buildId)).take(GROUPS_ADVISED * 10);
    const ranked = groups
      .map((group) => ({ group, facts: groupFactsOf(build, group, topics) }))
      .filter((entry) => entry.group.name !== OTHER_GROUP && groupPicks(entry.facts).length > 0)
      .sort((a, b) => b.facts.topics.reduce((sum, topic) => sum + topic.missed, 0) - a.facts.topics.reduce((sum, topic) => sum + topic.missed, 0) || a.group.key.localeCompare(b.group.key))
      .slice(0, GROUPS_ADVISED);
    const out = [];
    for (const { group, facts } of ranked) {
      const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", args.buildId).eq("groupKey", group.key)).first();
      out.push({
        groupKey: group.key, facts,
        done: !!(held?.advice || held?.failed),
        written: !!held?.advice,
        waits: held?.waits ?? 0,
        ...(held?.runId && await openRun(ctx, held.runId) ? { runId: held.runId } : {}),
      });
    }
    return out;
  },
});

/** A topic's keywords read for the searches it misses most, at most: a topic holds hundreds, and one past this is read in part. */
const MISSED_READ = 2_000;

/** For each picked topic, the most searched keywords a tracked website ranks for and the company's own doesn't. */
export const missedSearchesInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKeys: v.array(v.string()) },
  returns: v.array(v.object({ topicKey: v.string(), searches: v.array(v.string()) })),
  handler: async (ctx, args) => {
    const out = [];
    for (const topicKey of args.topicKeys) {
      const rows = await ctx.db.query("insightTopicKeywords").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", topicKey)).take(MISSED_READ);
      out.push({ topicKey, searches: missedSearches(rows) });
    }
    return out;
  },
});

/** Last month's What to do for the same group, from the website's newest finished build before this one. */
export const previousGroupAdviceInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), groupKey: v.string() },
  returns: v.union(v.null(), v.object({ buildId: v.id("insightTopicBuilds"), standing: v.string(), advice: groupAdviceValidator, faults: v.optional(v.array(v.string())) })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const before = await ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", build.companyWebsiteId).lt("startedAt", build.startedAt)).order("desc").take(12);
    const previous = before.find((each) => each.status === "DONE");
    if (!previous) return null;
    const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", previous._id).eq("groupKey", args.groupKey)).first();
    if (!held?.advice || !held.standing) return null;
    return { buildId: previous._id, standing: held.standing, advice: held.advice, ...(held.faults ? { faults: held.faults } : {}) };
  },
});

/** A group's What to do, made or added to: only the fields given change. */
export const saveGroupAdviceInternal = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"),
    groupKey: v.string(),
    advice: v.optional(groupAdviceValidator),
    faults: v.optional(v.array(v.string())),
    standing: v.optional(v.string()),
    carriedFrom: v.optional(v.id("insightTopicBuilds")),
    failed: v.optional(v.string()),
    waits: v.optional(v.number()),
    runId: v.optional(v.id("agentRuns")),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { buildId, groupKey, ...fields } = args;
    const held = await ctx.db.query("insightGroupAdvice").withIndex("by_build_group", (q) => q.eq("buildId", buildId).eq("groupKey", groupKey)).first();
    if (held) await ctx.db.patch(held._id, { ...fields, at: Date.now() });
    else await ctx.db.insert("insightGroupAdvice", { buildId, groupKey, ...fields, at: Date.now() });
    return null;
  },
});

/** A run a step carries on with only while it's still running: a finished run refuses every ask. */
async function openRun(ctx: QueryCtx, runId: Id<"agentRuns"> | undefined): Promise<boolean> {
  return !!runId && (await ctx.db.get(runId))?.status === "RUNNING";
}
