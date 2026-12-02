import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";

/**
 * What Google last said is left of a website's allowances, kept in its own
 * row (`googleAnalyticsQuotaSeen`; ga-stored-figures-plan.md SF18; AGENTS.md,
 * "Respect Google's quotas"): each answer's count written as it comes, and
 * read by the next session to start from (`openSession`, `quotaStillSeen`),
 * so no first ask of a step, a fill or a resumed run is made blind.
 *
 * Writing it never reads the connection (2026-12-02). It was a field on the
 * connection until then, and a note after every page of every report fought
 * every other write to that row and made each screen reading it fetch again.
 */

export const quotaFields = {
  tokensPerDay: v.union(v.number(), v.null()),
  tokensPerHour: v.union(v.number(), v.null()),
  tokensPerProjectPerHour: v.union(v.number(), v.null()),
  thresholdedPerHour: v.union(v.number(), v.null()),
};

/**
 * A connection's website, for its session's notes, and what Google last said
 * is left for it, and when: null before any answer said. Null for a
 * connection that is gone.
 */
export const quotaSeenOf = internalQuery({
  args: { connectionId: v.id("googleAnalyticsConnections") },
  returns: v.union(
    v.object({ holdId: v.id("companyWebsites"), seen: v.union(v.object({ at: v.number(), ...quotaFields }), v.null()) }),
    v.null(),
  ),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection) return null;
    const row = await ctx.db
      .query("googleAnalyticsQuotaSeen")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId))
      .first();
    const seen = row
      ? { at: row.at, tokensPerDay: row.tokensPerDay, tokensPerHour: row.tokensPerHour, tokensPerProjectPerHour: row.tokensPerProjectPerHour, thresholdedPerHour: row.thresholdedPerHour }
      : null;
    return { holdId: connection.companyWebsiteId, seen };
  },
});

/** Each answer's count of what is left, written over the website's last, for the next session to start from. */
export const noteQuota = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), quota: v.object(quotaFields) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const fields = { at: Date.now(), ...args.quota };
    const held = await ctx.db
      .query("googleAnalyticsQuotaSeen")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .first();
    if (held) await ctx.db.patch(held._id, fields);
    else await ctx.db.insert("googleAnalyticsQuotaSeen", { companyWebsiteId: args.companyWebsiteId, ...fields });
    return null;
  },
});
