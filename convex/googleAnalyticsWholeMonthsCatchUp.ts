"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { openSession } from "./googleAnalyticsCollect";
import { fillReachedOf } from "./googleAnalyticsFillAfter";
import { WHOLE_MONTHS_FILL, askWholeMonths } from "./googleAnalyticsPageSeries";
import { shiftDay } from "./searchConsoleDays";
import { historyFloors } from "./utils/analyticsHistory";
import type { Lead } from "./googleAnalyticsLists";

/** The months after `month`'s start: its first day a month on. */
const nextMonth = (month: string) => `${shiftDay(month, 32).slice(0, 7)}-01`;

/**
 * A website filled before 16 December 2026 caught up: each month its weeks made asked whole (`wholeMonthsPlan`), then
 * noted, so the nightly asks each month after as it falls due. Never scheduled: run by hand on Anthony's go,
 * `npx convex run googleAnalyticsWholeMonthsCatchUp:catchUpWholeMonths '{"connectionId": "…"}'`, after reading the plan.
 */
async function catchUpWholeMonthsStep(ctx: ActionCtx, args: { connectionId: Id<"googleAnalyticsConnections">; country?: string }): Promise<{ ok: boolean; months: number; rows: number; requests: number; problem?: string }> {
  const plan = await ctx.runQuery(internal.googleAnalyticsWholeMonths.wholeMonthsPlan, args);
  const target = await ctx.runQuery(internal.googleAnalyticsCollect.collectTarget, { connectionId: args.connectionId });
  if (!plan || !target?.property) return { ok: false, months: 0, rows: 0, requests: 0, problem: "Not connected, or each page's two years aren't filled yet." };
  const opened = await openSession(ctx, args.connectionId);
  if (!opened.ok) return { ok: false, months: 0, rows: 0, requests: 0, problem: opened.problem };
  const due = plan.months.map((month) => ({ lead: "yearMonth" as Lead, from: month, to: shiftDay(nextMonth(month), -1) }));
  const asked = await askWholeMonths(ctx, opened.session, args.connectionId, target, plan.newest, due, args.country);
  // Nothing was due: the month before the weeks still due is noted, so the nightly takes over from there.
  if (asked.ok && due.length === 0) {
    const reached = fillReachedOf(target, args.country ?? "", WHOLE_MONTHS_FILL);
    if (reached === null) await ctx.runMutation(internal.googleAnalyticsFillAfter.noteFillReached, { connectionId: args.connectionId, property: target.property, country: args.country ?? "", fill: WHOLE_MONTHS_FILL, to: shiftDay(historyFloors(plan.newest).month, -1) });
  }
  return asked.ok ? { ok: true, months: due.length, rows: asked.rows, requests: asked.requests } : { ok: false, months: 0, rows: 0, requests: asked.requests, problem: asked.reason };
}


/** A website's months its weeks made, asked whole once (`catchUpWholeMonthsStep`): by hand only, on Anthony's go. */
export const catchUpWholeMonths = internalAction({
  args: { connectionId: v.id("googleAnalyticsConnections"), country: v.optional(v.string()) },
  returns: v.object({ ok: v.boolean(), months: v.number(), rows: v.number(), requests: v.number(), problem: v.optional(v.string()) }),
  handler: async (ctx, args) => await catchUpWholeMonthsStep(ctx, args),
});
