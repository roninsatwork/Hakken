import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation } from "./_generated/server";
import { tenantMutation } from "./tenantFunctions";
import { newestBuild } from "./topicScreens";
import { briefsFor } from "./utils/topicalAuthority";
import { BRIEF_ASK_FRESH_MS } from "./utils/topicCounts";

/**
 * A brief is written the first time someone opens it (Anthony, 9 December 2026: "Yes i want this", to writing each
 * brief only when it's opened). Writing every page's brief each month was most of a rebuild's cost, and most were
 * never read. The page asks for its brief when it has none; the Topical Authority specialist writes it
 * (`topicAdviceRun.writeOpenedBrief`), and the page shows it once it's saved.
 */

/** Asks for one brief of a topic on the website's newest build: nothing when it's written or being written. */
export const askBrief = tenantMutation({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string(), briefId: v.string() },
  returns: v.union(v.literal("WRITTEN"), v.literal("WRITING"), v.literal("ASKED"), v.literal("NONE")),
  handler: async (ctx, args) => {
    const { build } = await newestBuild(ctx, args.siteId);
    if (!build) return "NONE";
    const advice = await ctx.db.query("insightTopicAdvice").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).first();
    if (!advice?.advice) return "NONE";
    if (advice.briefs?.some((brief) => brief.for === args.briefId)) return "WRITTEN";
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).first();
    if (!plan?.map || !briefsFor(plan.map, advice.rows).some((want) => want.id === args.briefId)) return "NONE";
    const now = Date.now();
    const asked = (advice.briefsAsked ?? []).filter((entry) => now - entry.at < BRIEF_ASK_FRESH_MS);
    if (asked.some((entry) => entry.id === args.briefId)) return "WRITING";
    await ctx.db.patch(advice._id, { briefsAsked: [...asked, { id: args.briefId, at: now }] });
    await ctx.scheduler.runAfter(0, internal.topicAdviceRun.writeOpenedBrief, { buildId: build._id, topicKey: args.topicKey, briefId: args.briefId });
    return "ASKED";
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
