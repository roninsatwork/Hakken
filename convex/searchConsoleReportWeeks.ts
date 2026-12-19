import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type ActionCtx } from "./_generated/server";
import { decodePages, encodePagesFromAction } from "./holdPageRefs";
import { askGoogle } from "./searchConsoleLiveAsks";
import { searchesOf } from "./searchConsoleChartRefill";
import { periodFigures } from "./searchConsoleHistoryDays";
import { shiftDay } from "./searchConsoleDays";
import type { ListStream, Span } from "./searchConsoleKeptSums";
import { spanKey } from "./searchConsoleKeptSums";
import { pagePartValidator } from "./searchConsoleSchema";
import { LINES_READ_DAYS, daysBetween, daysFrom } from "./utils/searchConsoleChartDays";
import { PART_ROWS, packNumbers, unpackNumbers, weekStart, type Row } from "./utils/searchConsolePacks";
import { reportWeeks } from "./utils/seoReportShape";

/**
 * What the SEO Report needs from Search Console week by week, kept by Search Console itself (7 December 2026: "if we
 * need more data we strengthen the pillar it comes from"). The report never asks Google: it reads these.
 *
 * - Each page's web clicks, impressions and place for each week, every country (`searchConsolePageWeeks`), added up
 *   each night from the page lines for each week inside them. The lines are kept 90 days, the weeks 183 (26 weeks).
 * - Each week's count of searches 4th to 15th (`near`, on the charts' own week rows beside `top3`), added up with the
 *   charts from 7 December 2026.
 *
 * A week built before then, older than the lines, has neither. It is asked of Google once (`fillReportWeeks`), for the
 * report's 13 weeks only: one ask for its pages and one for its searches (more only where Google cuts a week off at its
 * most rows, as the charts' refill asks). About 5 weeks a website, once; one at a time, far inside Google's 1,200 asks a
 * minute (AGENTS.md, Google's quotas). A week Google refuses is left, and asked again after the next night's build.
 */

/** The weeks of page clicks kept: 26, so the report can set its 13 weeks against the 13 before. */
export const PAGE_WEEKS_KEPT_DAYS = 183;

/** Records of one week's pages read or removed at a time: each up to 2,000 pages. */
const PARTS_READ = 64;

export { pagePartValidator };

/** The Monday weeks the lines read could cover: from the oldest day read to the newest, each cut at the newest day. */
export function pageWeekSpans(newest: string): Span[] {
  const spans: Span[] = [];
  for (let week = weekStart(shiftDay(newest, 1 - LINES_READ_DAYS)); week <= newest; week = shiftDay(week, 7)) {
    const end = shiftDay(week, 6);
    spans.push({ from: week, to: end < newest ? end : newest });
  }
  return spans;
}

/** A week's pages can be added up from the lines when every day of it is inside the lines (`dayLineOf`), or was read. */
export function weekFromLines(span: Span, dayLine: string, daysRead: ReadonlySet<string>): boolean {
  return daysFrom(span.from, span.to).every((day) => day >= dayLine || daysRead.has(day));
}

/** One week's pages, replacing what was held for it: `first` clears the week's old parts, the rest add to it. */
export const writePageWeek = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    week: v.string(),
    days: v.number(),
    first: v.boolean(),
    fromPart: v.number(),
    parts: v.array(pagePartValidator),
    builtAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.first) {
      for (;;) {
        const old = await ctx.db.query("searchConsolePageWeeks")
          .withIndex("by_hold_week", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("week", args.week))
          .take(PARTS_READ);
        for (const record of old) await ctx.db.delete(record._id);
        if (old.length < PARTS_READ) break;
      }
    }
    for (const [at, part] of args.parts.entries()) {
      await ctx.db.insert("searchConsolePageWeeks", {
        companyWebsiteId: args.companyWebsiteId, week: args.week, part: args.fromPart + at, days: args.days, ...part, builtAt: args.builtAt,
      });
    }
    return null;
  },
});

/** The keep rule (`keepRules.ts`): a website's page weeks older than 183 days removed, a few at a time; true while more are left. */
export const keepPageWeeks = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), before: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const old = await ctx.db.query("searchConsolePageWeeks")
      .withIndex("by_hold_week", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).lt("week", args.before))
      .take(PARTS_READ);
    for (const record of old) await ctx.db.delete(record._id);
    return old.length === PARTS_READ;
  },
});

/** Pages' figures as they're kept, its pages as the website's page references, 2,000 a record. With none, one empty record, so it reads as held. */
export async function pagePartsOf(ctx: ActionCtx, companyWebsiteId: Id<"companyWebsites">, rows: readonly Row[]): Promise<Array<{ pages: string[]; clicks: string; impressions: string; positionSums: string }>> {
  const refs = await encodePagesFromAction(ctx, companyWebsiteId, rows.map((row) => row.key));
  const parts = [];
  for (let at = 0; at < Math.max(1, rows.length); at += PART_ROWS) {
    const slice = rows.slice(at, at + PART_ROWS);
    parts.push({
      pages: refs.slice(at, at + PART_ROWS),
      clicks: packNumbers(slice.map((row) => row.clicks)),
      impressions: packNumbers(slice.map((row) => row.impressions)),
      positionSums: packNumbers(slice.map((row) => row.positionSum)),
    });
  }
  return parts;
}

/** One week's pages written from rows. */
async function savePageWeek(ctx: ActionCtx, companyWebsiteId: Id<"companyWebsites">, span: Span, rows: readonly Row[], builtAt: number): Promise<void> {
  const parts = await pagePartsOf(ctx, companyWebsiteId, rows);
  // Eight parts a write: 16,000 pages, well inside what one write may send.
  for (let at = 0; at < parts.length; at += 8) {
    await ctx.runMutation(internal.searchConsoleReportWeeks.writePageWeek, {
      companyWebsiteId, week: span.from, days: daysBetween(span.from, span.to), first: at === 0, fromPart: at, parts: parts.slice(at, at + 8), builtAt,
    });
  }
}

/**
 * The nightly build's part (`searchConsolePeriods.buildSitePeriods`, web results, every country): each week inside the
 * lines written from the page list's stream, the weeks past 183 days removed, and the report's older weeks built
 * before 7 December 2026 asked of Google once, in a job of their own.
 */
export async function keepReportWeeks(
  ctx: ActionCtx,
  build: {
    companyWebsiteId: Id<"companyWebsites">;
    newest: string;
    dayLine: string;
    listed: ListStream;
    spans: readonly Span[];
    google: { connectionId: Id<"searchConsoleConnections">; property: string } | null;
    builtAt: number;
  },
): Promise<void> {
  const { companyWebsiteId, newest, builtAt } = build;
  for (const span of build.spans) {
    if (!weekFromLines(span, build.dayLine, build.listed.daysRead)) continue;
    await savePageWeek(ctx, companyWebsiteId, span, build.listed.sums.get(spanKey(span))?.rows() ?? [], builtAt);
  }
  while (await ctx.runMutation(internal.searchConsoleReportWeeks.keepPageWeeks, { companyWebsiteId, before: shiftDay(newest, 1 - PAGE_WEEKS_KEPT_DAYS) })) { /* until none is left */ }
  if (!build.google) return;
  // The Google updates from before its days were held, two a night (google-update-lengths-plan-2026-12-19.md, step 5b).
  await ctx.scheduler.runAfter(0, internal.searchConsoleUpdateFill.fillPastUpdates, { connectionId: build.google.connectionId });
  const weeks = await ctx.runQuery(internal.searchConsoleReportWeeks.weeksToFill, { companyWebsiteId, newest });
  if (weeks.length > 0) {
    await ctx.scheduler.runAfter(0, internal.searchConsoleReportWeeks.fillReportWeeks, { companyWebsiteId, ...build.google, newest, weeks, builtAt });
  }
}

/** The first Monday of the report's 13 whole weeks to `newest`, as the report counts them (`reportWeeks`). */
const firstReportWeek = (newest: string) => reportWeeks(newest)[0];

/**
 * The report's weeks built before 7 December 2026: a chart week held, web results, the main country, with no count of
 * searches 4th to 15th. Only those are asked of Google: a week built since has its count and its pages from the lines.
 */
export const weeksToFill = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), newest: v.string() },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("searchConsoleWeeks")
      .withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("country", undefined).eq("searchType", "web")
        .gte("week", firstReportWeek(args.newest)).lte("week", args.newest))
      // 13 weeks, with their days and months: under 120 rows.
      .take(200);
    return rows.filter((row) => (row.grain ?? "WEEK") === "WEEK" && row.near === undefined).map((row) => row.week);
  },
});

/** A week's searches by place, from Google's own keyword list for it: its four bands and its quick wins. */
export const patchWeekSearches = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    week: v.string(),
    figures: v.object({ top3: v.number(), top10: v.number(), top20: v.number(), rest: v.number(), near: v.number() }),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("searchConsoleWeeks")
      .withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("country", undefined).eq("searchType", "web").eq("week", args.week))
      .take(3);
    const held = rows.find((row) => (row.grain ?? "WEEK") === "WEEK");
    if (held) await ctx.db.patch(held._id, args.figures);
    return null;
  },
});

/**
 * The report's older weeks asked of Google once (see the top of this file): each week's pages, every country, as the
 * page lines are kept since 17 November 2026; and its searches, the main country, as the charts count them, which
 * also puts the week's bands on Google's whole list, as the charts' refill does. Stops at the first refusal.
 */
export const fillReportWeeks = internalAction({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    connectionId: v.id("searchConsoleConnections"),
    property: v.string(),
    newest: v.string(),
    weeks: v.array(v.string()),
    builtAt: v.number(),
  },
  returns: v.object({ weeks: v.number(), asks: v.number() }),
  handler: async (ctx, args): Promise<{ weeks: number; asks: number }> => {
    const google = { connectionId: args.connectionId, property: args.property };
    let asks = 0;
    let weeks = 0;
    for (const week of args.weeks) {
      const end = shiftDay(week, 6);
      const span = { from: week, to: end < args.newest ? end : args.newest };
      const pages = await askGoogle(ctx, google, "web", "page", span.from, span.to, [], { everyCountry: true });
      asks += 1;
      if (!pages.ok) break;
      const searches = await searchesOf(ctx, google, "web", span, undefined);
      if (!searches) break;
      asks += searches.asks;
      await savePageWeek(ctx, args.companyWebsiteId, span, pages.rows, args.builtAt);
      const rows = searches.rows.map((row) => ({ key: row.key, clicks: row.clicks, impressions: row.impressions, position: row.impressions > 0 ? row.positionSum / row.impressions : 0 }));
      const { top3, top10, top20, rest, near } = periodFigures(rows, []);
      await ctx.runMutation(internal.searchConsoleReportWeeks.patchWeekSearches, { companyWebsiteId: args.companyWebsiteId, week, figures: { top3, top10, top20, rest, near } });
      weeks += 1;
    }
    return { weeks, asks };
  },
});

const pageFiguresValidator = v.object({ page: v.string(), clicks: v.number(), impressions: v.number(), position: v.union(v.number(), v.null()) });

/**
 * One week's figures for the pages asked for, web results, every country: null when the week isn't held. A page not in
 * the week's list had no impressions that week. Held to the website asked for: the caller passes its own website.
 */
export const pageWeek = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), week: v.string(), pages: v.array(v.string()) },
  returns: v.union(v.null(), v.object({ days: v.number(), rows: v.array(pageFiguresValidator) })),
  handler: async (ctx, args) => {
    const wanted = new Set(args.pages);
    const rows: Array<{ page: string; clicks: number; impressions: number; position: number | null }> = [];
    let days: number | null = null;
    for (let from = 0; ; from += PARTS_READ) {
      const parts = await ctx.db.query("searchConsolePageWeeks")
        .withIndex("by_hold_week", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("week", args.week).gte("part", from))
        .take(PARTS_READ);
      for (const part of parts) {
        days = part.days;
        const pages = await decodePages(ctx, args.companyWebsiteId, part.pages);
        const clicks = unpackNumbers(part.clicks);
        const impressions = unpackNumbers(part.impressions);
        const positionSums = unpackNumbers(part.positionSums);
        pages.forEach((page, at) => {
          if (!wanted.has(page)) return;
          rows.push({ page, clicks: clicks[at], impressions: impressions[at], position: impressions[at] > 0 ? positionSums[at] / impressions[at] : null });
        });
      }
      if (parts.length < PARTS_READ) break;
    }
    return days === null ? null : { days, rows };
  },
});

/**
 * Each week's count of searches in the top 3 and 4th to 15th, web results, the main country, from the charts' own week
 * rows: `near` is null on a week built before 7 December 2026 and not yet filled from Google.
 */
export const searchWeeks = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), from: v.string(), to: v.string() },
  returns: v.array(v.object({ week: v.string(), days: v.union(v.number(), v.null()), top3: v.number(), near: v.union(v.number(), v.null()) })),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("searchConsoleWeeks")
      .withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("country", undefined).eq("searchType", "web")
        .gte("week", args.from).lte("week", args.to))
      // 26 weeks with their days and months: under 250 rows.
      .take(400);
    return rows.filter((row) => (row.grain ?? "WEEK") === "WEEK")
      .map((row) => ({ week: row.week, days: row.days ?? null, top3: row.top3, near: row.near ?? null }));
  },
});
