import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, internalQuery } from "./_generated/server";
import { fitPageRead, readBudget } from "./utils/topicPages";

/**
 * Pages read for Insights' topics (`topicMapSchema.ts`, `topicPageReads`): once a month each, shared between every
 * company whose topics need them. They're the pages What to do's steps are about, and the tracked websites' pages beside them
 * (`topicAdviceRun.ts`). Where a ranking page landed is checked apart, without reading it (`saveLandingsInternal`).
 */

/** Addresses looked up at once. */
const LOOKUP_MOST = 200;
/** Pages read are kept two months, so this month's can be set beside last month's. */
const READS_KEPT_MONTHS = 2;

const readValidator = v.object({
  url: v.string(), landedUrl: v.string(), host: v.string(), month: v.string(),
  status: v.union(v.literal("READ"), v.literal("FAILED")),
  why: v.optional(v.string()), title: v.optional(v.string()), words: v.number(),
  headings: v.array(v.object({ level: v.number(), text: v.string() })),
  links: v.array(v.object({ to: v.string(), words: v.string() })),
  figures: v.number(), author: v.boolean(), dates: v.array(v.string()), updated: v.array(v.string()), faq: v.boolean(),
  text: v.string(), cut: v.optional(v.boolean()),
});

/** A page read, or why it couldn't be: once a month, so a second save the same month replaces the first. Cut to fit one row. */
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

/** This month's reads of these addresses, as many as one query may read: `checked` says how many it looked at, from the first. */
export const pageReadsInternal = internalQuery({
  args: { urls: v.array(v.string()), month: v.string() },
  returns: v.object({
    rows: v.array(v.object({ url: v.string(), landedUrl: v.string(), read: v.boolean(), words: v.number(), text: v.string(), cut: v.boolean() })),
    checked: v.number(),
  }),
  handler: async (ctx, args) => {
    const rows = [];
    const budget = readBudget();
    let checked = 0;
    for (const url of args.urls.slice(0, LOOKUP_MOST)) {
      if (budget.spent()) break;
      const row = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", args.month)).first();
      budget.add(row);
      checked += 1;
      if (row) rows.push({ url, landedUrl: row.landedUrl, read: row.status === "READ", words: row.words, text: row.text, cut: row.cut ?? false });
    }
    return { rows, checked };
  },
});

/** Addresses a map looks up at once: a read row holds its page's words, up to 800KB, so a few dozen at a time. */
export const MAP_READS_AT_ONCE = 40;

/** Which of these addresses have a read saved this month, read or failed: a failed one isn't read again until next month. */
export const readsHeldInternal = internalQuery({
  args: { urls: v.array(v.string()), month: v.string() },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const held: string[] = [];
    for (const url of args.urls.slice(0, MAP_READS_AT_ONCE)) {
      const row = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", args.month)).first();
      if (row) held.push(url);
    }
    return held;
  },
});

/**
 * Each address's headings and the links in its words, from its newest read this month or last: what a topical map
 * reads of a website's own pages (`siteAuditPageReads.ts`). Never the page's words.
 */
export const headingsAndLinksInternal = internalQuery({
  args: { urls: v.array(v.string()), month: v.string() },
  returns: v.array(v.object({ url: v.string(), landedUrl: v.string(), headings: v.array(v.object({ level: v.number(), text: v.string() })), links: v.array(v.object({ to: v.string(), words: v.string() })) })),
  handler: async (ctx, args) => {
    const rows = [];
    for (const url of args.urls.slice(0, MAP_READS_AT_ONCE)) {
      for (const month of [args.month, monthsBefore(args.month, 1)]) {
        const row = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", month)).first();
        if (!row) continue;
        if (row.status === "READ") rows.push({ url, landedUrl: row.landedUrl, headings: row.headings, links: row.links });
        break;
      }
    }
    return rows;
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

/** A page read whole can be most of a row's 1 MB, and one change may read 16. */
const READS_CLEARED = 10;

/** Pages read more than two months back, cleared a part at a time after each month's reading. */
export const clearOldReads = internalMutation({
  args: { month: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const before = monthsBefore(args.month, READS_KEPT_MONTHS);
    const old = await ctx.db.query("topicPageReads").withIndex("by_month_read", (q) => q.lt("month", before)).take(READS_CLEARED);
    for (const row of old) await ctx.db.delete(row._id);
    if (old.length === READS_CLEARED) await ctx.scheduler.runAfter(0, internal.topicPages.clearOldReads, args);
    return null;
  },
});
