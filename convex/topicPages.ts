import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import { readBudget } from "./utils/topicPages";

/**
 * Pages read for Insights' topics (`topicMapSchema.ts`, `topicPageReads`): once a month each, shared between every
 * company whose topics need them. None is read since 9 December 2026, when the topic pages that used them went: what
 * was read is still cleared as it ages (`clearOldReads`), and where a page landed is still checked (`saveLandingsInternal`).
 */

/** Addresses looked up at once. */
const LOOKUP_MOST = 200;
/** Pages read are kept two months, so this month's can be set beside last month's. */
const READS_KEPT_MONTHS = 2;

/** The month a number of months before another, "2026-12" to "2026-10". */
export function monthsBefore(month: string, count: number): string {
  const [year, at] = month.split("-").map(Number) as [number, number];
  const day = new Date(Date.UTC(year, at - 1 - count, 1));
  return day.toISOString().slice(0, 7);
}

const landingValidator = v.object({ url: v.string(), month: v.string(), landedUrl: v.optional(v.string()), code: v.optional(v.number()), problem: v.optional(v.string()) });

/**
 * Which of these addresses nobody has checked this month: neither where it lands (`topicPageLandings`) nor read
 * whole, which finds where it lands too. Each is checked once a month, for every company that tracks it.
 */
export const unlandedInternal = internalQuery({
  args: { urls: v.array(v.string()), month: v.string() },
  returns: v.object({ left: v.array(v.string()), checked: v.number() }),
  handler: async (ctx, args) => {
    const left: string[] = [];
    const budget = readBudget();
    let checked = 0;
    for (const url of args.urls.slice(0, LOOKUP_MOST)) {
      if (budget.spent()) break;
      checked += 1;
      const landed = await ctx.db.query("topicPageLandings").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", args.month)).first();
      if (landed) continue;
      const read = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", args.month)).first();
      budget.add(read);
      if (read?.status !== "READ") left.push(url);
    }
    return { left, checked };
  },
});

/** Where each address landed, saved once a month: one already saved this month stays as it is. */
export const saveLandingsInternal = internalMutation({
  args: { landings: v.array(landingValidator) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const landing of args.landings) {
      const held = await ctx.db.query("topicPageLandings").withIndex("by_url_month", (q) => q.eq("url", landing.url).eq("month", landing.month)).first();
      if (!held) await ctx.db.insert("topicPageLandings", { ...landing, checkedAt: Date.now() });
    }
    return null;
  },
});

/** Landings checked more than two months back, cleared a part at a time after each month's checking. */
export const clearOldLandings = internalMutation({
  args: { month: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const before = monthsBefore(args.month, READS_KEPT_MONTHS);
    const old = await ctx.db.query("topicPageLandings").withIndex("by_month", (q) => q.lt("month", before)).take(100);
    for (const row of old) await ctx.db.delete(row._id);
    if (old.length === 100) await ctx.scheduler.runAfter(0, internal.topicPages.clearOldLandings, args);
    return null;
  },
});

/** Pages read more than two months back, cleared a part at a time after each month's reading. */
export const clearOldReads = internalMutation({
  args: { month: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const before = monthsBefore(args.month, READS_KEPT_MONTHS);
    const old = await ctx.db.query("topicPageReads").withIndex("by_month_read", (q) => q.lt("month", before)).take(100);
    for (const row of old) await ctx.db.delete(row._id);
    if (old.length === 100) await ctx.scheduler.runAfter(0, internal.topicPages.clearOldReads, args);
    return null;
  },
});
