import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import { fitPageRead, readBudget } from "./utils/topicPages";

/**
 * Pages read for Insights' topics (`topicMapSchema.ts`, `topicPageReads`): once a month each, shared between every
 * company whose topics need them. The reading is `topicMapRun.readStep`; what's kept is `utils/topicPages.ts`.
 */

/** Addresses looked up at once. */
const LOOKUP_MOST = 200;
/** What one row keeps of a page's words: a row holds a megabyte, and a page's main content is rarely past 100,000. */
export const TEXT_MOST = 400_000;
/** Pages read are kept two months, so this month's can be set beside last month's. */
const READS_KEPT_MONTHS = 2;

/**
 * How far a lookup of pages read got: `checked` is how many of the addresses given it looked at, from the first. A
 * page read is a big row, its words kept whole, so a lookup stops once it has read as much as one query may
 * (`readBudget`) and the caller asks again from where it stopped (`topicMapRun.ts`, `inReadBatches`).
 */
const checkedValidator = v.number();

/** Which of these addresses were read this month already, read or failed: neither is read again until next month. */
export const readThisMonthInternal = internalQuery({
  args: { urls: v.array(v.string()), month: v.string() },
  returns: v.object({ done: v.array(v.string()), checked: checkedValidator }),
  handler: async (ctx, args) => {
    const done: string[] = [];
    const budget = readBudget();
    let checked = 0;
    for (const url of args.urls.slice(0, LOOKUP_MOST)) {
      if (budget.spent()) break;
      const row = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", args.month)).first();
      budget.add(row);
      checked += 1;
      if (row) done.push(url);
    }
    return { done, checked };
  },
});

const readValidator = v.object({
  url: v.string(),
  landedUrl: v.string(),
  host: v.string(),
  month: v.string(),
  status: v.union(v.literal("READ"), v.literal("FAILED")),
  why: v.optional(v.string()),
  title: v.optional(v.string()),
  words: v.number(),
  headings: v.array(v.object({ level: v.number(), text: v.string() })),
  links: v.array(v.object({ to: v.string(), words: v.string() })),
  figures: v.number(),
  author: v.boolean(),
  dates: v.array(v.string()),
  updated: v.array(v.string()),
  faq: v.boolean(),
  text: v.string(),
  cut: v.optional(v.boolean()),
});

/**
 * A page read, or why it couldn't be: once a month, so a second save the same month replaces the first. Cut to fit one
 * row (`fitPageRead`), so no page is too big to save.
 */
export const savePageReadInternal = internalMutation({
  args: { read: readValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const held = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", args.read.url).eq("month", args.read.month)).first();
    if (held) await ctx.db.delete(held._id);
    await ctx.db.insert("topicPageReads", { ...fitPageRead(args.read), readAt: Date.now() });
    return null;
  },
});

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
  returns: v.object({ left: v.array(v.string()), checked: checkedValidator }),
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
