import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery } from "./_generated/server";
import { resolvePlatformName } from "./settingsService";
import { REPLIER } from "./utils/reviewReplier";

/**
 * Replies drafted for a company's reviews still waiting (docs/plans/active/
 * discovery-local-reputation-ai-plan.md, step 2), each the company's own, kept
 * through its hold. Since 12 December 2026 one is written only when the eye is
 * pressed on the review's page (`reviewReplyActions.draftReply`).
 */

/** Idempotent: the replier's agent, created once and kept in step, never overwriting its switch. */
export const ensureReplierInternal = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const platformName = resolvePlatformName((await ctx.db.query("systemSettings").first())?.platformName);
    const definition = {
      name: REPLIER.nameFor(platformName),
      description: REPLIER.description,
      systemPrompt: REPLIER.systemPrompt,
      standingObjective: REPLIER.standingObjective,
    };
    const existing = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", REPLIER.systemKey)).first();
    if (!existing) {
      await ctx.db.insert("agents", {
        ...definition,
        systemKey: REPLIER.systemKey,
        modelId: "chat (resolved at run time)",
        thinkingMode: false,
        isActive: true,
        isGlobal: true,
        createdAt: now,
        updatedAt: now,
      });
      return null;
    }
    if (Object.entries(definition).some(([key, value]) => existing[key as keyof typeof definition] !== value)) {
      await ctx.db.patch(existing._id, { ...definition, updatedAt: now });
    }
    return null;
  },
});

/** Whether the replier's agent is switched on: off, no reply is written. */
export const replierOnInternal = internalQuery({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => (await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", REPLIER.systemKey)).first())?.isActive !== false,
});

/** A drafted reply kept for its company, replacing any earlier draft for the same review. */
export const writeReplyDraft = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), listingId: v.id("listings"), reviewId: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const held = await ctx.db
      .query("reviewReplyDrafts")
      .withIndex("by_hold_review", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("reviewId", args.reviewId))
      .first();
    const fields = { companyWebsiteId: args.companyWebsiteId, listingId: args.listingId as Id<"listings">, reviewId: args.reviewId, text: args.text, draftedAt: Date.now() };
    if (held) await ctx.db.replace(held._id, fields);
    else await ctx.db.insert("reviewReplyDrafts", fields);
    return null;
  },
});
