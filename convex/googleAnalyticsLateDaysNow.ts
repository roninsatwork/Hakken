"use node";

import { v } from "convex/values";
import { internalAction } from "./_generated/server";
import { internal } from "./_generated/api";
import { openSession } from "./googleAnalyticsSession";
import { collectLateDays, lateDays } from "./googleAnalyticsLateDays";
import { quotaFields } from "./googleAnalyticsQuota";
import { shiftDay } from "./searchConsoleDays";

/**
 * A website's days Google sent late, collected now rather than in its next night's run (`googleAnalyticsLateDays.ts`), for an
 * operator on the command line, on Anthony's go. With `look`, only which days they are: one ask. The session stops itself before
 * a fifth of the allowance is left, as every run does. Read the allowance first (`googleAnalyticsQuotaActions.readAllowance`).
 */
export const collectLateDaysNow = internalAction({
  args: { connectionId: v.id("googleAnalyticsConnections"), look: v.optional(v.boolean()) },
  returns: v.object({
    ok: v.boolean(), days: v.array(v.object({ from: v.string(), to: v.string() })), rows: v.number(), requests: v.number(),
    quota: v.union(v.null(), v.object(quotaFields)), problem: v.union(v.null(), v.string()),
  }),
  handler: async (ctx, args) => {
    const nothing = { ok: false, days: [], rows: 0, requests: 0, quota: null };
    const target = await ctx.runQuery(internal.googleAnalyticsCollect.collectTarget, { connectionId: args.connectionId });
    if (!target?.owned || target.status !== "CONNECTED" || target.clearing || !target.property || !target.newestDay) return { ...nothing, problem: "This website can't be asked right now." };
    const opened = await openSession(ctx, args.connectionId);
    if (!opened.ok) return { ...nothing, problem: opened.problem };
    const { session } = opened;
    const found = await lateDays(ctx, session, target, shiftDay(target.newestDay, 1));
    if (!found.ok) return { ...nothing, requests: session.requests, quota: session.quota, problem: found.reason };
    let rows = 0;
    for (const span of args.look ? [] : found.spans) {
      const result = await collectLateDays(ctx, session, args.connectionId, target, span);
      if (!result.ok) return { ok: false, days: found.spans, rows, requests: session.requests, quota: session.quota, problem: result.reason };
      rows += result.rows;
    }
    return { ok: true, days: found.spans, rows, requests: session.requests, quota: session.quota, problem: null };
  },
});
