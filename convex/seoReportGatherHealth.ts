import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalQuery, type ActionCtx } from "./_generated/server";
import { clarityBeforeOf, claritySpanOf, customKey } from "./clarity";
import { overviewOf, periodPageLines } from "./clarityScreens";
import { updateFacts } from "./googleUpdates";
import { checksDoneOf, problemPagesOf } from "./searchConsoleIndexing";
import { CRAWL_ISSUES } from "./siteCrawl";
import { ukDay } from "./utils/calendarPeriods";
import { MOST_PART_ROWS, shiftDay, updateFactValidator, type GatherInput, type HealthSlice, type ReportRow, type ReportRowPart } from "./utils/seoReportShape";
import type { PointUpdate } from "./utils/seoReportPoints";

/**
 * The SEO Report's Site health, How people read your pages and Google core updates (insights-seo-report-plan-
 * 2026-12-07.md, phase 5), each read as its section's own screen reads it:
 *
 * - **Site health**: Visibility's site audits (`siteCrawls`), the newest three, with the problems Site audit counts
 *   (`CRAWL_ISSUES`), and the pages Google hasn't indexed as Search Console's Indexing counts them (`checksDoneOf`).
 * - **How people read your pages**: Microsoft Clarity's Overview (`overviewOf`) for the report's 30 days and the 30
 *   before, built from the days Clarity's collector kept, as custom dates on its screens are.
 * - **Google core updates** (R19): the updates the Reading room lists, those with "core update" in their name that ran in
 *   the report's dates or were announced in them.
 */

/** Site audits the part draws. */
const AUDITS = 3;
/** Days before the report's first an update may have started and still run into its dates: Google's longest rollouts. */
const UPDATE_REACH_DAYS = 45;
/** Google updates read for the dates. */
const UPDATES_READ = 60;
/** A core update's name. */
const CORE = /core update/i;
/** Pages drawn as shapes, as Clarity's Overview draws them. */
const SHAPES = 8;

/** The newest site audits and their problems, and the pages not indexed. */
export const healthInternal = internalQuery({
  args: { holdId: v.id("companyWebsites"), websiteId: v.id("websites") },
  returns: v.object({
    audits: v.array(v.object({ day: v.string(), score: v.union(v.number(), v.null()), pagesRead: v.number(), issues: v.array(v.object({ check: v.string(), pages: v.number() })) })),
    /** Null when Search Console hasn't checked a page with Google yet: never 0, which says Google found nothing. */
    notIndexed: v.union(v.number(), v.null()),
    notIndexedPages: v.array(v.object({ page: v.string(), reason: v.string(), crawled: v.union(v.string(), v.null()) })),
    /** More pages had a reason than a table holds. */
    notIndexedCut: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const crawls = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", args.websiteId)).order("desc").take(AUDITS);
    const audits = crawls.map((crawl) => ({
      day: crawl.day,
      score: crawl.onPageScore === undefined ? null : Math.round(crawl.onPageScore),
      pagesRead: crawl.pagesCrawled,
      issues: crawl.issues.filter((issue) => CRAWL_ISSUES[issue.check] !== undefined && issue.pages > 0),
    }));
    const done = await checksDoneOf(ctx, args.holdId);
    const pages = done && done.notIndexed > 0 ? await problemPagesOf(ctx, args.holdId) : [];
    return {
      audits,
      // Ronins' website had never been checked and its report said "Google showed no problems" (8 December 2026).
      // A day with no page checked yet says "–", as Search Console's Indexing screen does, never 0.
      notIndexed: done && done.checked > 0 ? done.notIndexed : null,
      notIndexedPages: pages.slice(0, MOST_PART_ROWS).map((page) => ({ page: page.page, reason: page.reason, crawled: page.crawled })),
      notIndexedCut: pages.length > MOST_PART_ROWS,
    };
  },
});

/** The Clarity connection's newest day, or null without one (or switched off). */
export const clarityNewestInternal = internalQuery({
  args: { holdId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.string()),
  handler: async (ctx, args) => {
    const connection = await ctx.db.query("clarityConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.holdId)).first();
    if (!connection || connection.switchedOff) return null;
    return connection.newestDay ?? null;
  },
});

const pageValidator = v.object({ page: v.string(), visits: v.number(), scroll: v.union(v.number(), v.null()), before: v.union(v.number(), v.null()), kind: v.union(v.string(), v.null()) });

/** Clarity's Overview for the report's dates, as its screen reads custom dates once they are built. */
export const readingInternal = internalQuery({
  args: { holdId: v.id("companyWebsites"), from: v.string(), to: v.string() },
  returns: v.union(v.null(), v.object({
    visits: v.number(),
    visitsBefore: v.union(v.number(), v.null()),
    scroll: v.union(v.number(), v.null()),
    scrollBefore: v.union(v.number(), v.null()),
    broke: v.number(),
    brokeBefore: v.union(v.number(), v.null()),
    byDay: v.array(v.object({ day: v.string(), visits: v.number(), scroll: v.union(v.number(), v.null()), broke: v.number() })),
    pages: v.array(pageValidator),
    /** More pages were read than a table holds. */
    pagesCut: v.boolean(),
  })),
  handler: async (ctx, args) => {
    const overview = await overviewOf(ctx, args.holdId, { period: { from: args.from, to: args.to } });
    if (!overview.period.now) return null;
    return {
      visits: overview.now.visits,
      visitsBefore: overview.before?.visits ?? null,
      scroll: overview.now.scroll,
      scrollBefore: overview.before?.scroll ?? null,
      broke: overview.now.errors,
      brokeBefore: overview.before?.errors ?? null,
      byDay: overview.byDay.map((day) => ({ day: day.day, visits: day.visits, scroll: day.scroll, broke: day.errors ?? 0 })),
      ...(await pagesOf(ctx, args.holdId, args.from, args.to)),
    };
  },
});

/** Every page Clarity read in the dates, the busiest first, with how far down people read it now and before. */
async function pagesOf(ctx: Parameters<typeof overviewOf>[0], holdId: Id<"companyWebsites">, from: string, to: string) {
  const lines = await periodPageLines(ctx, holdId, { from, to });
  return {
    pages: lines.slice(0, MOST_PART_ROWS).map((line) => ({ page: line.page, visits: line.now.visits, scroll: line.now.scroll, before: line.scrollBefore, kind: line.kindName ?? null })),
    pagesCut: lines.length > MOST_PART_ROWS,
  };
}

/**
 * The Google core updates that ran in the dates, or were announced in them, oldest first, each with its dates and state
 * as they stand now: the report saves them, so it shows them as they were when it was written.
 */
export const coreUpdatesInternal = internalQuery({
  args: { from: v.string(), to: v.string() },
  returns: v.array(updateFactValidator),
  handler: async (ctx, args) => {
    const rows = await ctx.db
      .query("googleUpdates")
      .withIndex("by_started", (q) => q.gte("startedOn", shiftDay(args.from, -UPDATE_REACH_DAYS)).lte("startedOn", args.to))
      .take(UPDATES_READ);
    return rows
      .filter((row) => CORE.test(row.titleEn))
      .filter((row) => {
        if (row.comingIn !== undefined) return row.startedOn >= args.from;
        const ended = row.finishedOn ?? shiftDay(row.startedOn, row.expectedDays ?? 14);
        return ended >= args.from || row.finishedOn === undefined;
      })
      .map((row) => ({ id: row._id, ...updateFacts(row) }));
  },
});

/** The core updates as the summary reads them, in English. */
export const updatesForSummary = internalQuery({
  args: { ids: v.array(v.id("googleUpdates")) },
  returns: v.array(v.object({ title: v.string(), startedOn: v.string(), finishedOn: v.union(v.string(), v.null()), announced: v.boolean() })),
  handler: async (ctx, args) => {
    const out: PointUpdate[] = [];
    for (const id of args.ids) {
      const row = await ctx.db.get(id);
      if (row) out.push({ title: row.titleEn, startedOn: row.startedOn, finishedOn: row.finishedOn ?? null, announced: row.comingIn !== undefined });
    }
    return out;
  },
});

/** Site health, How people read your pages and Google core updates. */
export async function gatherHealth(ctx: ActionCtx, input: GatherInput): Promise<HealthSlice> {
  const { from, to } = input.dates;
  const health = await ctx.runQuery(internal.seoReportGatherHealth.healthInternal, { holdId: input.companyWebsiteId, websiteId: input.websiteId });
  const [newest, previous] = health.audits;
  const rows: ReportRow[] = [];
  const before = new Map((previous?.issues ?? []).map((issue) => [issue.check, issue.pages]));
  for (const issue of [...(newest?.issues ?? [])].sort((left, right) => right.pages - left.pages)) {
    rows.push({ part: "problems", problem: issue.check, pages: issue.pages, before: previous ? before.get(issue.check) ?? 0 : null });
  }
  for (const page of health.notIndexedPages) rows.push({ part: "notIndexed", page: page.page, reason: page.reason, checked: page.crawled });
  const cut: ReportRowPart[] = health.notIndexedCut ? ["notIndexed"] : [];

  // Clarity: the report's dates and the 30 before built from the days kept, as custom dates are on its screens.
  const clarityNewest = await ctx.runQuery(internal.seoReportGatherHealth.clarityNewestInternal, { holdId: input.companyWebsiteId });
  let reading: HealthSlice["reading"] = null;
  if (clarityNewest) {
    const span = claritySpanOf({ from, to }, ukDay(), clarityNewest);
    if (span) {
      const key = customKey({ from, to });
      await ctx.runMutation(internal.clarity.buildSpan, { holdId: input.companyWebsiteId, span: "PERIOD", key, from: span.from, to: span.to });
      const earlier = clarityBeforeOf({ from, to }, span);
      await ctx.runMutation(internal.clarity.buildSpan, { holdId: input.companyWebsiteId, span: "PERIOD_BEFORE", key, from: earlier.from, to: earlier.to });
      const read = await ctx.runQuery(internal.seoReportGatherHealth.readingInternal, { holdId: input.companyWebsiteId, from, to });
      if (read) {
        reading = {
          visits: { now: read.visits, before: read.visitsBefore },
          scroll: { now: read.scroll, before: read.scrollBefore },
          broke: { now: read.broke, before: read.brokeBefore },
          byDay: read.byDay,
          busiest: read.pages.filter((page) => page.scroll !== null).slice(0, SHAPES).map((page) => ({ page: page.page, visits: page.visits, scroll: page.scroll ?? 0, kind: page.kind })),
        };
        for (const page of read.pages) {
          if (page.scroll === null) continue;
          rows.push({ part: "readPages", page: page.page, visits: page.visits, scroll: page.scroll, before: page.before });
        }
        if (read.pagesCut) cut.push("readPages");
      }
    }
  }

  const updates = await ctx.runQuery(internal.seoReportGatherHealth.coreUpdatesInternal, { from, to });
  return {
    clarity: clarityNewest !== null,
    siteHealth: {
      score: newest?.score !== null && newest?.score !== undefined ? { now: newest.score, before: previous?.score ?? null } : null,
      problems: newest?.issues.length ?? 0,
      ...(newest ? { pagesRead: newest.pagesRead, newestDay: newest.day } : {}),
      notIndexed: health.notIndexed,
      audits: [...health.audits].reverse().flatMap((audit) => (audit.score === null ? [] : [{ day: audit.day, score: audit.score, pagesRead: audit.pagesRead }])),
      ...(previous ? { beforeDay: previous.day, beforePagesRead: previous.pagesRead } : {}),
    },
    reading,
    coreUpdates: updates.map((update) => update.id),
    updateFacts: updates,
    rows,
    cut,
  };
}
