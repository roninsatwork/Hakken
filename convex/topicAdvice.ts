import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { partValidator, topicAdviceValidator, topicBriefValidator, topicMapValidator, topicPageRowValidator } from "./topicMapSchema";
import { DEPTH_TEXT_CHARS } from "./utils/topicDepth";
import { pageKey, readBudget } from "./utils/topicPages";
import { MOST_SUBTOPICS, pageKeyOf, topicFactsValidator } from "./utils/topicalAuthority";

/**
 * Reads and saves for each measured topic's Depth, advice and briefs (`topicAdviceRun.ts`), after the build has mapped,
 * read and measured its topics (`topicMapRun.ts`).
 */

/** Measured topics a build holds at most. */
const PLANS_READ = 100;
/** Pages looked up at once. */
const LOOKUP_MOST = 200;
/** Tracked websites' pages a topic's briefs read the headings of: one set against each page of the plan, and the page first for the most. */
const HEADED_PAGES_MOST = 30;
/** Google's questions kept for each subtopic's brief: the outline lists fewer. */
const QUESTIONS_MOST = 20;
/** Headings kept for each page: the outline lists fewer. */
const HEADINGS_MOST = 30;

/** Where each measured topic has got to: its map, advice and briefs, in the order the topics were mapped. */
export const adviceStateInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds") },
  returns: v.array(v.object({
    topicKey: v.string(),
    mapped: v.boolean(),
    /** Advised: written, carried on or failed. A topic waiting for the AI isn't advised yet. */
    advised: v.boolean(),
    hasAdvice: v.boolean(),
    carried: v.boolean(),
    briefTries: v.number(),
    briefsAtFault: v.number(),
    waits: v.number(),
    depthTried: v.boolean(),
    plainDone: v.boolean(),
  })),
  handler: async (ctx, args) => {
    const plans = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId)).take(PLANS_READ);
    const out = [];
    for (const plan of plans.sort((a, b) => a.at - b.at)) {
      const advice = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", plan.topicKey)).first();
      out.push({
        topicKey: plan.topicKey,
        mapped: !!plan.map,
        advised: !!(advice?.advice || advice?.carriedFrom || advice?.failed),
        hasAdvice: !!advice?.advice,
        carried: !!advice?.carriedFrom,
        briefTries: advice?.briefTries ?? 0,
        briefsAtFault: advice?.briefsAtFault?.length ?? 0,
        waits: advice?.waits ?? 0,
        depthTried: advice?.depthTried === true,
        plainDone: advice?.plainDone === true,
      });
    }
    return out;
  },
});

/** A topic's advice row as saved. */
export const topicAdviceInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({
    rows: v.array(topicPageRowValidator), advice: v.optional(topicAdviceValidator), adviceFaults: v.optional(v.array(v.string())), adviceRunId: v.optional(v.id("agentRuns")),
    briefs: v.optional(v.array(topicBriefValidator)), briefFaults: v.optional(v.array(v.string())), briefsAtFault: v.optional(v.array(v.string())), briefTries: v.optional(v.number()), briefRunId: v.optional(v.id("agentRuns")),
    plainRunId: v.optional(v.id("agentRuns")),
  })),
  handler: async (ctx, args) => {
    const row = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).first();
    if (!row) return null;
    return {
      rows: row.rows,
      ...(row.advice ? { advice: row.advice } : {}),
      ...(row.briefs ? { briefs: row.briefs } : {}),
      ...(row.briefFaults ? { briefFaults: row.briefFaults } : {}),
      ...(row.briefsAtFault ? { briefsAtFault: row.briefsAtFault } : {}),
      ...(row.briefTries ? { briefTries: row.briefTries } : {}),
      ...(await openRun(ctx, row.briefRunId) ? { briefRunId: row.briefRunId } : {}),
      ...(row.adviceFaults ? { adviceFaults: row.adviceFaults } : {}),
      ...(await openRun(ctx, row.adviceRunId) ? { adviceRunId: row.adviceRunId } : {}),
      ...(await openRun(ctx, row.plainRunId) ? { plainRunId: row.plainRunId } : {}),
    };
  },
});

/** A run a step carries on with only while it's still running: a finished run refuses every ask. */
async function openRun(ctx: QueryCtx, runId: Id<"agentRuns"> | undefined): Promise<boolean> {
  return !!runId && (await ctx.db.get(runId))?.status === "RUNNING";
}

/** One topic's advice and briefs taken out of a build, so a build still advising writes them again. */
export const clearAdviceInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const held = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).first();
    if (held) await ctx.db.delete(held._id);
    return null;
  },
});

const standingPartsValidator = v.object({
  websiteId: v.id("websites"), host: v.string(), mainPage: v.union(v.string(), v.null()),
  coverage: partValidator, keywords: partValidator, proof: partValidator, fresh: partValidator, ai: partValidator, depth: v.optional(partValidator),
});

/** One measured topic's plan and each website's parts. */
export const topicPlanInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({ name: v.string(), facts: topicFactsValidator, map: v.union(v.null(), topicMapValidator), parts: v.array(standingPartsValidator) })),
  handler: async (ctx, args) => {
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).first();
    const topic = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", args.buildId).eq("key", args.topicKey)).first();
    if (!plan || !topic) return null;
    const parts = await ctx.db.query("insightTopicParts").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).take(100);
    return {
      name: topic.name,
      facts: plan.facts,
      map: plan.map ?? null,
      parts: parts.map((part) => ({
        websiteId: part.websiteId, host: part.host, mainPage: part.mainPage,
        coverage: part.coverage, keywords: part.keywords, proof: part.proof, fresh: part.fresh, ai: part.ai, ...(part.depth ? { depth: part.depth } : {}),
      })),
    };
  },
});

/**
 * The main pages read this month: their headings and the start of their words, as much as Depth is judged from. A page
 * read is a big row, so it stops once it has read as much as one query may, and `checked` says how far it got.
 */
export const mainPagesInternal = internalQuery({
  args: { urls: v.array(v.string()), month: v.string() },
  returns: v.object({ pages: v.array(v.object({ url: v.string(), landedUrl: v.string(), headings: v.array(v.string()), text: v.string() })), checked: v.number() }),
  handler: async (ctx, args) => {
    const out = [];
    const budget = readBudget();
    let checked = 0;
    for (const url of args.urls.slice(0, LOOKUP_MOST)) {
      if (budget.spent()) break;
      const read = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", args.month)).first();
      budget.add(read);
      checked += 1;
      if (read?.status !== "READ") continue;
      out.push({ url, landedUrl: read.landedUrl, headings: read.headings.filter((heading) => heading.level <= 3).map((heading) => heading.text), text: read.text.slice(0, DEPTH_TEXT_CHARS) });
    }
    return { pages: out, checked };
  },
});

/** Each website's Depth in a topic: a website whose main page wasn't read has none, and a screen says so. */
export const saveDepthInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), depth: v.array(v.object({ websiteId: v.id("websites"), depth: partValidator })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const parts = await ctx.db.query("insightTopicParts").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).take(100);
    const byWebsite = new Map(args.depth.map((entry) => [entry.websiteId, entry.depth]));
    for (const part of parts) {
      const depth = byWebsite.get(part.websiteId);
      if (depth) await ctx.db.patch(part._id, { depth });
    }
    return null;
  },
});

const adviceFieldsValidator = {
  rows: v.optional(v.array(topicPageRowValidator)),
  advice: v.optional(topicAdviceValidator),
  adviceFaults: v.optional(v.array(v.string())),
  adviceRunId: v.optional(v.id("agentRuns")),
  briefs: v.optional(v.array(topicBriefValidator)),
  briefFaults: v.optional(v.array(v.string())),
  briefsAtFault: v.optional(v.array(v.string())),
  briefTries: v.optional(v.number()),
  briefRunId: v.optional(v.id("agentRuns")),
  briefsAsked: v.optional(v.array(v.object({ id: v.string(), at: v.number() }))),
  carriedFrom: v.optional(v.id("insightTopicBuilds")),
  rules: v.optional(v.string()),
  failed: v.optional(v.string()),
  waits: v.optional(v.number()),
  depthTried: v.optional(v.boolean()),
  plainDone: v.optional(v.boolean()),
  plainRunId: v.optional(v.id("agentRuns")),
};

/**
 * Last month's standing, advice and briefs for the same topic, from the website's newest finished build before this
 * one: null when there's none, or it had no advice for the topic.
 */
export const previousAdviceInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string() },
  returns: v.union(v.null(), v.object({ buildId: v.id("insightTopicBuilds"), map: topicMapValidator, parts: standingPartsValidator, ...adviceFieldsValidator, rows: v.array(topicPageRowValidator) })),
  handler: async (ctx, args) => {
    const build = await ctx.db.get(args.buildId);
    if (!build) return null;
    const before = await ctx.db.query("insightTopicBuilds").withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", build.companyWebsiteId).lt("startedAt", build.startedAt)).order("desc").take(12);
    const previous = before.find((each) => each.status === "DONE");
    if (!previous) return null;
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", previous._id).eq("topicKey", args.topicKey)).first();
    const advice = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", previous._id).eq("topicKey", args.topicKey)).first();
    const parts = (await ctx.db.query("insightTopicParts").withIndex("by_build_topic", (q) => q.eq("buildId", previous._id).eq("topicKey", args.topicKey)).take(100)).find((part) => part.websiteId === build.websiteId);
    if (!plan?.map || !advice?.advice || !parts) return null;
    return {
      buildId: previous._id,
      map: plan.map,
      parts: { websiteId: parts.websiteId, host: parts.host, mainPage: parts.mainPage, coverage: parts.coverage, keywords: parts.keywords, proof: parts.proof, fresh: parts.fresh, ai: parts.ai, ...(parts.depth ? { depth: parts.depth } : {}) },
      rows: advice.rows,
      advice: advice.advice,
      ...(advice.adviceFaults ? { adviceFaults: advice.adviceFaults } : {}),
      ...(advice.briefs ? { briefs: advice.briefs } : {}),
      ...(advice.briefFaults ? { briefFaults: advice.briefFaults } : {}),
      ...(advice.briefsAtFault ? { briefsAtFault: advice.briefsAtFault } : {}),
      ...(advice.briefTries ? { briefTries: advice.briefTries } : {}),
      ...(advice.rules ? { rules: advice.rules } : {}),
    };
  },
});

/** A topic's advice row, made or added to: only the fields given change. */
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
 * What code adds to a topic's brief outlines from the month's saved reads (topical-authority-cheap-plan-2026-12-08.md,
 * item 5): Google's questions on each subtopic's keywords, by its id in the map, and the headings on the tracked
 * websites' pages each brief is set against, from the pages read this month (`topicPageReads`). A page not read this
 * month has none, and its brief goes without. A page read is a big row, so it stops once it has read as much as one
 * query may.
 */
export const briefExtrasInternal = internalQuery({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), month: v.string(), pages: v.array(v.object({ host: v.string(), page: v.string() })) },
  returns: v.object({
    questions: v.array(v.object({ id: v.string(), questions: v.array(v.string()) })),
    headings: v.array(v.object({ key: v.string(), headings: v.array(v.string()) })),
  }),
  handler: async (ctx, args) => {
    const subtopics = await ctx.db.query("insightSubtopics").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).take(MOST_SUBTOPICS);
    const questions = subtopics.flatMap((sub) => (sub.mapId && sub.questions.length ? [{ id: sub.mapId, questions: sub.questions.slice(0, QUESTIONS_MOST) }] : []));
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
    return { questions, headings };
  },
});
