import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { groupAdviceValidator, topicBriefValidator, topicMapValidator, topicPageRowValidator } from "./topicMapSchema";
import { buildTopics } from "./topicReads";
import { pageKey, readBudget } from "./utils/topicPages";
import { pageKeyOf, topicFactsValidator } from "./utils/topicalAuthority";
import { groupPicks, type GroupFacts } from "./utils/topicGroupAdvice";
import { GROUPS_ADVISED } from "./utils/topicCounts";

/**
 * Reads and saves for each group's What to do and each topic's brief (`topicAdviceRun.ts`), after the build has planned,
 * read and measured its topics (`topicMapRun.ts`).
 */

/** Tracked websites' pages a topic's brief reads the headings of: the one set against its page, and the page first for the most. */
const HEADED_PAGES_MOST = 30;
/** Headings kept for each page: the outline lists fewer. */
const HEADINGS_MOST = 30;

/** A group's topics in the business, as its What to do reads them: your website's figures first. */
function groupFactsOf(build: Doc<"insightTopicBuilds">, group: Pick<Doc<"insightTopicGroups">, "key" | "name">, topics: readonly Doc<"insightTopics">[]): GroupFacts {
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
    key: v.string(), name: v.string(), keywords: v.number(), searches: v.number(), missing: v.number(), missed: v.number(),
    sites: v.array(v.object({ host: v.string(), ranked: v.number(), top10: v.number(), page: v.union(v.string(), v.null()) })),
  })),
});

/**
 * The groups given What to do, the most missed searches first, each with its facts and where it has got to: written,
 * carried on or failed, and the AI's waits. A group with no topic to work on gets none.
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
      .filter((entry) => groupPicks(entry.facts).length > 0)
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

/** A topic's briefs as saved. */
export const topicAdviceInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({ briefs: v.optional(v.array(topicBriefValidator)) })),
  handler: async (ctx, args) => {
    const row = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).first();
    if (!row) return null;
    return row.briefs ? { briefs: row.briefs } : {};
  },
});

/** A run a step carries on with only while it's still running: a finished run refuses every ask. */
async function openRun(ctx: QueryCtx, runId: Id<"agentRuns"> | undefined): Promise<boolean> {
  return !!runId && (await ctx.db.get(runId))?.status === "RUNNING";
}

/** One topic's plan: its facts and its one page. */
export const topicPlanInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({ name: v.string(), facts: topicFactsValidator, map: v.union(v.null(), topicMapValidator) })),
  handler: async (ctx, args) => {
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).first();
    const topic = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", args.buildId).eq("key", args.topicKey)).first();
    if (!plan || !topic) return null;
    return { name: topic.name, facts: plan.facts, map: plan.map ?? null };
  },
});

const adviceFieldsValidator = {
  rows: v.optional(v.array(topicPageRowValidator)),
  briefs: v.optional(v.array(topicBriefValidator)),
  briefFaults: v.optional(v.array(v.string())),
  briefRunId: v.optional(v.id("agentRuns")),
  briefsAsked: v.optional(v.array(v.object({ id: v.string(), at: v.number() }))),
  waits: v.optional(v.number()),
};

/** A topic's row of briefs, made or added to: only the fields given change. */
export const saveAdviceInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), ...adviceFieldsValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const { buildId, topicKey, ...fields } = args;
    const held = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", buildId).eq("topicKey", topicKey)).first();
    if (held) await ctx.db.patch(held._id, { ...fields, at: Date.now() });
    else await ctx.db.insert("insightTopicAdvice", { buildId, topicKey, rows: [], ...fields, at: Date.now() });
    return null;
  },
});

/**
 * The headings on the tracked websites' pages a topic's brief is set against, from the pages read this month
 * (`topicPageReads`), for its outline (topical-authority-cheap-plan-2026-12-08.md, item 5). A page not read this month
 * has none, and its brief goes without. A page read is a big row, so it stops once it has read as much as one query may.
 */
export const briefExtrasInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), month: v.string(), pages: v.array(v.object({ host: v.string(), page: v.string() })) },
  returns: v.object({ headings: v.array(v.object({ key: v.string(), headings: v.array(v.string()) })) }),
  handler: async (ctx, args) => {
    const parts = await ctx.db.query("insightTopicParts").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).take(100);
    const bare = (host: string) => host.toLowerCase().replace(/^www\./, "");
    const budget = readBudget();
    const headings: { key: string; headings: string[] }[] = [];
    const done = new Set<string>();
    for (const page of args.pages.slice(0, HEADED_PAGES_MOST)) {
      const key = pageKeyOf(page.host, page.page);
      if (done.has(key) || budget.spent()) continue;
      done.add(key);
      // The address as the build saved it among the website's ranking pages, else as it's named: a page read is kept by
      // the address it was asked for.
      const wanted = pageKey(`https://${bare(page.host)}${page.page}`);
      const saved = parts.find((part) => bare(part.host) === bare(page.host))?.pages.find((url) => pageKey(url) === wanted);
      const urls = [...new Set([saved, `https://www.${bare(page.host)}${page.page}`, `https://${bare(page.host)}${page.page}`].filter((url): url is string => !!url))];
      for (const url of urls) {
        const read = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", args.month)).first();
        budget.add(read);
        if (read?.status !== "READ") continue;
        const list = read.headings.filter((heading) => heading.level >= 1 && heading.level <= 3).map((heading) => heading.text.trim()).filter(Boolean);
        if (list.length) headings.push({ key, headings: list.slice(0, HEADINGS_MOST) });
        break;
      }
    }
    return { headings };
  },
});
