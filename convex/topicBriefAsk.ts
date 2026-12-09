import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { tenantMutation } from "./tenantFunctions";
import { newestBuild } from "./topicScreens";
import { BRIEF_ASK_FRESH_MS } from "./utils/topicCounts";
import { TOPIC_BRIEF, onePageMap } from "./utils/topicOnePage";

/**
 * A topic's brief is written the first time someone opens the topic's page (Anthony, 9 December 2026: "Yes i want
 * this", to writing each brief only when it's opened). Writing every page's brief each month was most of a rebuild's
 * cost, and most were never read. The page asks for its brief when it has none; the Topical Authority specialist writes
 * it (`topicAdviceRun.writeOpenedBrief`), and the page shows it once it's saved. Every topic in the business can have
 * one: a topic outside the ten measured is planned when it's first asked for.
 */

/** Asks for a topic's brief on the website's newest build: nothing when it's written or being written. */
export const askBrief = tenantMutation({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string() },
  returns: v.union(v.literal("WRITTEN"), v.literal("WRITING"), v.literal("ASKED"), v.literal("NONE")),
  handler: async (ctx, args) => {
    const { build } = await newestBuild(ctx, args.siteId);
    if (!build) return "NONE";
    const topic = await ctx.db.query("insightTopics").withIndex("by_build_key", (q) => q.eq("buildId", build._id).eq("key", args.topicKey)).first();
    if (!topic?.inBusiness) return "NONE";
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).first();
    const held = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).first();
    // A brief counts only for the page the topic has now: a build made before 9 December 2026 kept briefs for other pages.
    const path = plan ? onePageMap(plan.facts).main : null;
    if (path && held?.briefs?.some((brief) => brief.for === TOPIC_BRIEF && brief.path === path)) return "WRITTEN";
    const now = Date.now();
    const asked = (held?.briefsAsked ?? []).filter((entry) => now - entry.at < BRIEF_ASK_FRESH_MS);
    if (asked.some((entry) => entry.id === TOPIC_BRIEF)) return "WRITING";
    const briefsAsked = [...asked, { id: TOPIC_BRIEF, at: now }];
    if (held) await ctx.db.patch(held._id, { briefsAsked });
    else await ctx.db.insert("insightTopicAdvice", { buildId: build._id, topicKey: args.topicKey, rows: [], briefsAsked, at: now });
    await ctx.scheduler.runAfter(0, internal.topicAdviceRun.writeOpenedBrief, { buildId: build._id, topicKey: args.topicKey });
    return "ASKED";
  },
});

/**
 * A brief someone opened is still waiting for the AI, which was too busy: its ask is renewed, so the page says it's
 * being written through every wait rather than that it failed.
 */
export const briefStillAskedInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), briefId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const advice = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).first();
    if (!advice) return null;
    const now = Date.now();
    await ctx.db.patch(advice._id, { briefsAsked: [...(advice.briefsAsked ?? []).filter((entry) => entry.id !== args.briefId), { id: args.briefId, at: now }] });
    return null;
  },
});

/** A brief someone opened has been written, or given up on: it leaves the list of those being written. */
export const briefAnsweredInternal = internalMutation({
  args: { buildId: v.id("insightTopicBuilds"), topicKey: v.string(), briefId: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const advice = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).first();
    if (advice?.briefsAsked) await ctx.db.patch(advice._id, { briefsAsked: advice.briefsAsked.filter((entry) => entry.id !== args.briefId) });
    return null;
  },
});
