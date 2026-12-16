import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery, type ActionCtx } from "./_generated/server";
import { decodePages, encodePagesFromAction } from "./holdPageRefs";
import { askGoogle } from "./searchConsoleLiveAsks";
import { historyLimitDay, shiftDay } from "./searchConsoleDays";
import { storedNumbersValidator } from "./searchConsoleSchema";
import { addUpRows, monthStart, PART_ROWS, packNumbers, stepEnd, unpackNumbers, weekStart, type Row } from "./utils/searchConsolePacks";

/**
 * Each page's web clicks, impressions and place for each whole month, in the main home country, kept for 16 months (Anthony, 16
 * December 2026: "we ingest data from google analytics and search console going back 16 months or 24 months then we
 * ingest new stuff each night", "this is for every website", "we can summarise monthly totals this november vs last
 * november just not day by day"). Insights sets a page's month against the same month a year back from these, as
 * Google Analytics' months already let it (AGENTS.md, Insights). The home country's, as the page's Clicks box and Search
 * Console's own Pages screen count it (Anthony, 15 December 2026: "UK, like Search Console"), so a month's bar and the box
 * agree. Every country's until the evening of 16 December, when the bars read 99 clicks beside a box of 60 ("Fix them").
 *
 * Search Console kept a page's months until 7 October 2026 and then only 60 days and 26 weeks (keep-less-history-plan.md,
 * part 3). Now each month is asked of Google once it has ended and its days have settled: one ask a month, a website's
 * pages for the whole month (more only where Google cuts the month off at its most rows: then its weeks, added up).
 * The months a website lacks, the 15 or so whole months Google still holds on the night it is first built, are asked
 * the same way, one at a time, a second apart, by the nightly build itself (`keepPageMonths`): on connecting, and for
 * every website already connected. Nobody starts it. A month Google refuses is left for the next night.
 *
 * Every limit here is named below: `PAGE_MONTHS_KEPT`, `MONTH_SETTLE_DAYS`, `PAGE_MONTHS_PACE_MS`, `PARTS_READ`
 * and `PARTS_A_WRITE`.
 */

/** The months kept: 16, as far back as Google holds Search Console's figures. A month older than 16 before the newest day's goes. */
export const PAGE_MONTHS_KEPT = 16;

/**
 * Days past a month's end before it is asked of Google: 4, as each night fetches its last four days again until Google's
 * figures for them settle (`REFETCH_DAYS`, `searchConsoleRunDays.ts`). November is asked once the newest day held is 4 December.
 */
export const MONTH_SETTLE_DAYS = 4;

/** A second between a fill's asks: about 60 a minute, a twentieth of the 1,200 Google allows a website (AGENTS.md, Google's quotas). */
export const PAGE_MONTHS_PACE_MS = 1_000;

/** Records of one month's pages read or removed at a time: each up to 2,000 pages (`PART_ROWS`). */
const PARTS_READ = 64;

/** Records written a call: 16,000 pages, well inside what one write may send. */
const PARTS_A_WRITE = 8;

const pagePartValidator = v.object({
  pages: v.array(v.string()),
  clicks: storedNumbersValidator,
  impressions: storedNumbersValidator,
  positionSums: storedNumbersValidator,
});

/** The first day of the month after the one `month` starts. */
const nextMonth = (month: string) => shiftDay(stepEnd(month, "month"), 1);

/**
 * The whole months a website should hold, oldest first: from the first month that starts on or after Google's line
 * (`historyLimitDay`) and inside the 16 kept, to the last month whose days have settled by `newest`.
 */
export function pageMonthsWanted(newest: string, now: number): string[] {
  const line = historyLimitDay(now);
  const fromGoogle = monthStart(line) === line ? line : nextMonth(monthStart(line));
  const kept = firstMonthKept(newest);
  const months: string[] = [];
  for (let month = fromGoogle > kept ? fromGoogle : kept; shiftDay(stepEnd(month, "month"), MONTH_SETTLE_DAYS) <= newest; month = nextMonth(month)) {
    months.push(month);
  }
  return months;
}

/** The oldest month kept: 16 months before the newest day's. */
export function firstMonthKept(newest: string): string {
  const [year, month] = newest.split("-").map(Number);
  const back = new Date(Date.UTC(year, month - 1 - PAGE_MONTHS_KEPT, 1));
  return back.toISOString().slice(0, 10);
}

/** One month's pages, replacing what was held for it: `first` clears the month's old parts, the rest add to it. */
export const writePageMonth = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    month: v.string(),
    first: v.boolean(),
    fromPart: v.number(),
    parts: v.array(pagePartValidator),
    builtAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.first) {
      for (;;) {
        const old = await ctx.db.query("searchConsolePageMonths")
          .withIndex("by_hold_month", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("month", args.month))
          .take(PARTS_READ);
        for (const record of old) await ctx.db.delete(record._id);
        if (old.length < PARTS_READ) break;
      }
    }
    for (const [at, part] of args.parts.entries()) {
      await ctx.db.insert("searchConsolePageMonths", {
        companyWebsiteId: args.companyWebsiteId, month: args.month, part: args.fromPart + at, ...part, builtAt: args.builtAt,
      });
    }
    return null;
  },
});

/** The keep rule (`keepRules.ts`): a website's page months older than 16 removed, a few at a time; true while more are left. */
export const keepPageMonths = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), before: v.string() },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const old = await ctx.db.query("searchConsolePageMonths")
      .withIndex("by_hold_month", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).lt("month", args.before))
      .take(PARTS_READ);
    for (const record of old) await ctx.db.delete(record._id);
    return old.length === PARTS_READ;
  },
});

/** The months of `wanted` a website doesn't hold yet. */
export const monthsToFill = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), wanted: v.array(v.string()) },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const missing: string[] = [];
    for (const month of args.wanted) {
      const held = await ctx.db.query("searchConsolePageMonths")
        .withIndex("by_hold_month", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("month", month))
        .first();
      if (!held) missing.push(month);
    }
    return missing;
  },
});

/** One month's pages written from rows, its pages kept as the website's page references, 2,000 a record. */
async function savePageMonth(ctx: ActionCtx, companyWebsiteId: Id<"companyWebsites">, month: string, rows: readonly Row[], builtAt: number): Promise<void> {
  const refs = await encodePagesFromAction(ctx, companyWebsiteId, rows.map((row) => row.key));
  const parts = [];
  // A month with no pages shown keeps one empty part, so it reads as held.
  for (let at = 0; at < Math.max(1, rows.length); at += PART_ROWS) {
    const slice = rows.slice(at, at + PART_ROWS);
    parts.push({
      pages: refs.slice(at, at + PART_ROWS),
      clicks: packNumbers(slice.map((row) => row.clicks)),
      impressions: packNumbers(slice.map((row) => row.impressions)),
      positionSums: packNumbers(slice.map((row) => row.positionSum)),
    });
  }
  for (let at = 0; at < parts.length; at += PARTS_A_WRITE) {
    await ctx.runMutation(internal.searchConsolePageMonths.writePageMonth, {
      companyWebsiteId, month, first: at === 0, fromPart: at, parts: parts.slice(at, at + PARTS_A_WRITE), builtAt,
    });
  }
}

/**
 * The nightly build's part (`searchConsolePeriods.buildSitePeriods`, web results, the main home country): the months past 16
 * removed, and the whole months not held asked of Google in a job of its own.
 */
export async function keepPageMonthsOf(
  ctx: ActionCtx,
  build: {
    companyWebsiteId: Id<"companyWebsites">;
    newest: string;
    google: { connectionId: Id<"searchConsoleConnections">; property: string };
    builtAt: number;
  },
): Promise<void> {
  const { companyWebsiteId, newest, builtAt } = build;
  while (await ctx.runMutation(internal.searchConsolePageMonths.keepPageMonths, { companyWebsiteId, before: firstMonthKept(newest) })) { /* until none is left */ }
  const months = await ctx.runQuery(internal.searchConsolePageMonths.monthsToFill, { companyWebsiteId, wanted: pageMonthsWanted(newest, builtAt) });
  if (months.length > 0) {
    await ctx.scheduler.runAfter(0, internal.searchConsolePageMonths.fillPageMonths, { companyWebsiteId, ...build.google, months, builtAt });
  }
}

/** A month's pages from Google in the main home country: the whole month in one ask, or where Google cuts it off, its weeks added up. */
async function monthPages(
  ctx: ActionCtx,
  google: { connectionId: Id<"searchConsoleConnections">; property: string },
  month: string,
): Promise<{ rows: Row[]; asks: number } | null> {
  const end = stepEnd(month, "month");
  const whole = await askGoogle(ctx, google, "web", "page", month, end);
  if (!whole.ok) return null;
  if (!whole.cut) return { rows: whole.rows, asks: 1 };
  const pieces: Row[][] = [];
  let asks = 1;
  for (let week = weekStart(month); week <= end; week = shiftDay(week, 7)) {
    const from = week < month ? month : week;
    const weekEnd = shiftDay(week, 6);
    const to = weekEnd < end ? weekEnd : end;
    await new Promise((resolve) => setTimeout(resolve, PAGE_MONTHS_PACE_MS));
    const piece = await askGoogle(ctx, google, "web", "page", from, to);
    asks += 1;
    if (!piece.ok) return null;
    pieces.push(piece.rows);
  }
  return { rows: addUpRows(pieces), asks };
}

/**
 * The months a website lacks asked of Google, one at a time, a second apart (see the top of this file). Stops at the
 * first refusal: what was asked is kept, and the next night's build asks for the rest.
 */
export const fillPageMonths = internalAction({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    connectionId: v.id("searchConsoleConnections"),
    property: v.string(),
    months: v.array(v.string()),
    builtAt: v.number(),
  },
  returns: v.object({ months: v.number(), asks: v.number() }),
  handler: async (ctx, args): Promise<{ months: number; asks: number }> => {
    const google = { connectionId: args.connectionId, property: args.property };
    let asks = 0;
    let months = 0;
    for (const [at, month] of args.months.entries()) {
      if (at > 0) await new Promise((resolve) => setTimeout(resolve, PAGE_MONTHS_PACE_MS));
      const pages = await monthPages(ctx, google, month);
      if (!pages) break;
      asks += pages.asks;
      await savePageMonth(ctx, args.companyWebsiteId, month, pages.rows, args.builtAt);
      months += 1;
    }
    return { months, asks };
  },
});

const pageFiguresValidator = v.object({ page: v.string(), clicks: v.number(), impressions: v.number(), position: v.union(v.number(), v.null()) });

/**
 * One month's figures for the pages asked for, web results, the main home country: null when the month isn't held. A page not in
 * the month's list had no impressions that month. Held to the website asked for: the caller passes its own website.
 */
export const pageMonth = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), month: v.string(), pages: v.array(v.string()) },
  returns: v.union(v.null(), v.object({ rows: v.array(pageFiguresValidator) })),
  handler: async (ctx, args) => {
    const wanted = new Set(args.pages);
    const rows: Array<{ page: string; clicks: number; impressions: number; position: number | null }> = [];
    let held = false;
    for (let from = 0; ; from += PARTS_READ) {
      const parts = await ctx.db.query("searchConsolePageMonths")
        .withIndex("by_hold_month", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("month", args.month).gte("part", from))
        .take(PARTS_READ);
      for (const part of parts) {
        held = true;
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
    return held ? { rows } : null;
  },
});
