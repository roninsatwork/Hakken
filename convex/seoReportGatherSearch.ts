import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalQuery, type ActionCtx, type QueryCtx } from "./_generated/server";
import { forEachKeptPart } from "./searchConsoleKeptSums";
import { readChartFigures } from "./searchConsolePeriods";
import { readNewLost } from "./searchConsoleChanges";
import { failureSummary } from "./roleRuns";
import { SITE_PAGE_MAX, type SiteReader } from "./siteAccess";
import { isNearPlace } from "./utils/searchConsoleChartDays";
import { EMPTY_SEARCH, MOST_PART_ROWS, SEARCH_CONSOLE_ENDS_ON_NEWEST, shiftDay, type GatherInput, type NowBefore, type ReportRow, type ReportRowPart, type SearchSlice } from "./utils/seoReportShape";

/**
 * The SEO Report's Search Console parts (insights-seo-report-plan-2026-12-07.md, phase 5), read from what Search
 * Console keeps and never asked of Google (R14). Every read here is the company's own website: each query takes the
 * website the run resolved for the company, and the screens' own reads (`readChartFigures`, `readNewLost`) are made
 * as that company, so a website it doesn't hold reads nothing.
 *
 * Search Console's parts end on Google's newest day (`SEARCH_CONSOLE_ENDS_ON_NEWEST`), with the 30 days before it and
 * the 30 before those: the 60 days of lines Search Console keeps, read a few days at a time (`forEachKeptPart`). Its
 * weeks come from what it keeps week by week since 7 December 2026 (`searchConsoleReportWeeks.ts`).
 */

/** Pages of New and lost's keywords read at once: a busy website's list is read a few pages at a time, not one by one. */
const KEYWORD_PAGES_AT_ONCE = 6;
/** Pages drawn week by week on Pages up and down: the five that rose most and the five that fell most. */
const LINES_EACH_WAY = 5;
/** Tracked pages drawn week by week: every one, up to this many. */
const TRACKED_READ = 500;

const reader = (ctx: QueryCtx, companyId: Id<"companies">): SiteReader => ({ db: ctx.db, companyId });

/** The website's Search Console connection: its newest and oldest days held, or null when it isn't connected. */
export const searchTarget = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({ newestDay: v.string(), oldestDay: v.string() })),
  handler: async (ctx, args) => {
    const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId)).first();
    if (!connection || connection.status !== "CONNECTED" || !connection.newestDay || !connection.oldestDay) return null;
    return { newestDay: connection.newestDay, oldestDay: connection.oldestDay };
  },
});

/** The website's web totals day by day, every country, as the Performance screen draws them: 200 days at most. */
export const searchDays = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), from: v.string(), to: v.string() },
  returns: v.array(v.object({ day: v.string(), clicks: v.number(), impressions: v.number(), position: v.union(v.number(), v.null()) })),
  handler: async (ctx, args) => {
    const days = await ctx.db.query("searchConsoleDays")
      .withIndex("by_hold_country_type_day", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("country", undefined).eq("searchType", "web").gte("day", args.from).lte("day", args.to))
      .take(200);
    return days.map((day) => ({ day: day.day, clicks: day.clicks, impressions: day.impressions, position: day.impressions > 0 ? day.position : null }));
  },
});

/** Volatility day by day, as its screen reads the charts' days (`readChartFigures`); a day not held as a day has no score. */
export const volatilityDays = internalQuery({
  args: { companyId: v.id("companies"), companyWebsiteId: v.id("companyWebsites"), from: v.string(), to: v.string() },
  returns: v.array(v.object({ day: v.string(), score: v.union(v.number(), v.null()), up: v.union(v.number(), v.null()), down: v.union(v.number(), v.null()) })),
  handler: async (ctx, args) => {
    const ask = (from: string) => readChartFigures(reader(ctx, args.companyId), { siteId: args.companyWebsiteId, searchType: "web", from, to: args.to, step: "day" });
    let figures = await ask(args.from);
    // A website held before 7 December 2026 keeps its days from the 60 back, reaching 90 a month on: read from the first.
    if (figures.byWeek && figures.dayFrom) figures = await ask(figures.dayFrom);
    const byDay = new Map(figures.step === "day" ? figures.periods.map((period) => [period.start, period]) : []);
    const days: Array<{ day: string; score: number | null; up: number | null; down: number | null }> = [];
    for (let day = args.from; day <= args.to; day = shiftDay(day, 1)) {
      const held = byDay.get(day);
      days.push({ day, score: held?.volatility ?? null, up: held?.volatilityUp ?? null, down: held?.volatilityDown ?? null });
    }
    return days;
  },
});

const newLostArgs = { companyId: v.id("companies"), companyWebsiteId: v.id("companyWebsites"), from: v.string(), to: v.string(), page: v.number() };

/** New and lost's own read (`readNewLost`) for the dates, by week: its counts, its weeks and one page of its keywords. */
export const newLost = internalQuery({
  args: newLostArgs,
  returns: v.object({
    won: v.number(),
    lost: v.number(),
    pages: v.number(),
    periods: v.array(v.object({ start: v.string(), lastDay: v.string(), gained: v.number(), lost: v.number() })),
    rows: v.array(v.object({ key: v.string(), won: v.boolean(), position: v.union(v.number(), v.null()), shown: v.number() })),
    /** New and lost's own list stops short of every keyword won and lost (its Limits page's most a list). */
    cut: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const read = await readNewLost(reader(ctx, args.companyId), {
      siteId: args.companyWebsiteId, searchType: "web", from: args.from, to: args.to, step: "week", page: args.page, rows: SITE_PAGE_MAX,
    });
    return {
      won: read.counts.newKeywords,
      lost: read.counts.lostKeywords,
      pages: "pages" in read ? read.pages : 1,
      periods: read.periods,
      rows: read.rows.map((row) => ({ key: row.key, won: row.status === "new", position: row.position, shown: row.impressions })),
      cut: "cut" in read && read.cut !== null,
    };
  },
});

/** The pages the company tracks on Search Console's Tracked pages. */
export const trackedPages = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const tracked = await ctx.db.query("searchConsoleTracked")
      .withIndex("by_hold_kind_key", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("kind", "page"))
      .take(TRACKED_READ);
    return tracked.map((one) => one.key);
  },
});

/** New and lost's refusal of dates longer than the website's longest range (`checkedLongest`, its Limits page). */
const RANGE_TOO_LONG = "longest date range";

type Sums = { clicks: number; impressions: number; positionSum: number };
type Sides = { now: Map<string, Sums>; before: Map<string, Sums>; beforeHeld: boolean };

/**
 * One list's kept lines over the 30 days and the 30 before, each key's sums on each side. `beforeHeld` only when lines
 * for the 30 before were read and Search Console holds the whole of them (`beforeWhole`).
 */
async function sidesOf(ctx: ActionCtx, companyWebsiteId: Id<"companyWebsites">, list: "page" | "query", span: { from: string; to: string; beforeFrom: string; beforeWhole: boolean }): Promise<Sides> {
  const sides: Sides = { now: new Map(), before: new Map(), beforeHeld: false };
  await forEachKeptPart(ctx, companyWebsiteId, undefined, "web", list, span.to, (part) => {
    if (part.start < span.beforeFrom || part.start > span.to) return;
    const now = part.start >= span.from;
    if (!now) sides.beforeHeld = true;
    const into = now ? sides.now : sides.before;
    part.packed.keys.forEach((key, at) => {
      const sums = into.get(key) ?? { clicks: 0, impressions: 0, positionSum: 0 };
      sums.clicks += part.packed.clicks[at];
      sums.impressions += part.packed.impressions[at];
      sums.positionSum += part.packed.positionSums[at];
      into.set(key, sums);
    });
  }, { from: span.beforeFrom, to: span.to });
  sides.beforeHeld &&= span.beforeWhole;
  return sides;
}

const total = (sums: Map<string, Sums>, keys?: Iterable<string>) =>
  [...(keys ?? sums.keys())].reduce((all, key) => all + (sums.get(key)?.clicks ?? 0), 0);

/** Each week's clicks for the pages asked: null for a week Search Console doesn't hold yet. */
async function weeklyClicks(ctx: ActionCtx, companyWebsiteId: Id<"companyWebsites">, weeks: readonly string[], pages: readonly string[]): Promise<Map<string, Array<number | null>>> {
  const out = new Map(pages.map((page) => [page, [] as Array<number | null>]));
  for (const week of weeks) {
    const held = pages.length > 0 ? await ctx.runQuery(internal.searchConsoleReportWeeks.pageWeek, { companyWebsiteId, week, pages: [...pages] }) : null;
    const clicks = new Map((held?.rows ?? []).map((row) => [row.page, row.clicks]));
    for (const page of pages) out.get(page)!.push(held ? (clicks.get(page) ?? 0) : null);
  }
  return out;
}

export async function gatherSearch(ctx: ActionCtx, input: GatherInput): Promise<SearchSlice> {
  const id = input.companyWebsiteId;
  const target = await ctx.runQuery(internal.seoReportGatherSearch.searchTarget, { companyWebsiteId: id });
  if (!target) return { connected: false, ...EMPTY_SEARCH };
  const to = SEARCH_CONSOLE_ENDS_ON_NEWEST && target.newestDay < input.dates.to ? target.newestDay : input.dates.to;
  const from = shiftDay(to, -29);
  const beforeTo = shiftDay(from, -1);
  const beforeFrom = shiftDay(beforeTo, -29);
  const rows: ReportRow[] = [];
  const notes: NonNullable<SearchSlice["notes"]> = [];
  // The 30 days before are known only when Search Console holds every one of them: ten days held against thirty read as
  // "up 200%" (8 December 2026). Otherwise each Before is null, never part of the days.
  const beforeWhole = target.oldestDay <= beforeFrom;

  // Clicks and Performance: the day totals, 180 days, the days held only.
  const performance = await ctx.runQuery(internal.seoReportGatherSearch.searchDays, { companyWebsiteId: id, from: shiftDay(to, -179), to });
  const inSpan = (a: string, b: string) => performance.filter((day) => day.day >= a && day.day <= b);
  const beforeDays = inSpan(beforeFrom, beforeTo);
  const clicks: NowBefore = {
    now: inSpan(from, to).reduce((all, day) => all + day.clicks, 0),
    before: beforeWhole && beforeDays.length > 0 ? beforeDays.reduce((all, day) => all + day.clicks, 0) : null,
  };

  const volatility = await ctx.runQuery(internal.seoReportGatherSearch.volatilityDays, { companyId: input.companyId, companyWebsiteId: id, from: shiftDay(to, -89), to });

  // Pages up and down, and Tracked pages: each page's clicks in the 30 days and the 30 before, from the page lines.
  const span = { from, to, beforeFrom, beforeWhole };
  const pages = await sidesOf(ctx, id, "page", span);
  const moves = [...new Set([...pages.now.keys(), ...pages.before.keys()])]
    .map((page) => ({ page, clicks: pages.now.get(page)?.clicks ?? 0, before: pages.before.get(page)?.clicks ?? 0 }))
    // Only pages that rose or fell: an unchanged page is neither up nor down, so the table matches its two boxes.
    .filter((page) => page.clicks !== page.before)
    .sort((a, b) => Math.abs(b.clicks - b.before) - Math.abs(a.clicks - a.before) || a.page.localeCompare(b.page));
  const rises = moves.filter((page) => page.clicks > page.before).sort((a, b) => (b.clicks - b.before) - (a.clicks - a.before)).slice(0, LINES_EACH_WAY);
  const falls = moves.filter((page) => page.clicks < page.before).sort((a, b) => (a.clicks - a.before) - (b.clicks - b.before)).slice(0, LINES_EACH_WAY);
  const tracked = await ctx.runQuery(internal.seoReportGatherSearch.trackedPages, { companyWebsiteId: id });
  const weekly = await weeklyClicks(ctx, id, input.weeks, [...new Set([...rises, ...falls].map((page) => page.page).concat(tracked))]);
  // Every page that moved, the biggest moves first, up to what a table holds.
  const cut: ReportRowPart[] = moves.length > MOST_PART_ROWS ? ["pages"] : [];
  for (const page of moves.slice(0, MOST_PART_ROWS)) rows.push({ part: "pages", ...page });

  // Keywords won and lost: New and lost's own read, the 30 days, and the 13 weeks by week. A part that can't be read is
  // not known, never 0 won and 0 lost (8 December 2026): it says so, the summary leaves it out and the run log says why.
  let keywordsMoved: SearchSlice["keywordsMoved"] = EMPTY_SEARCH.keywordsMoved;
  try {
    const ask = (from: string, page: number, until = to) => ctx.runQuery(internal.seoReportGatherSearch.newLost, { companyId: input.companyId, companyWebsiteId: id, from, to: until, page });
    const month = await ask(from, 1);
    // The 13 whole weeks, as every weekly chart: never a part week after them.
    const lastWeek = input.weeks.at(-1);
    const weeks = await ask(input.weeks[0] ?? from, 1, lastWeek ? shiftDay(lastWeek, 6) : to);
    // Every keyword New and lost lists, as its own screen does, a page of 100 at a time, up to what a table holds.
    const pagesKept = Math.min(month.pages, Math.ceil(MOST_PART_ROWS / SITE_PAGE_MAX));
    const read = [month];
    for (let first = 2; first <= pagesKept; first += KEYWORD_PAGES_AT_ONCE) {
      const asked = Array.from({ length: Math.min(KEYWORD_PAGES_AT_ONCE, pagesKept - first + 1) }, (_, at) => ask(from, first + at));
      read.push(...(await Promise.all(asked)));
    }
    const keywords = read.flatMap((one) => one.rows).slice(0, MOST_PART_ROWS);
    keywordsMoved = { won: month.won, lost: month.lost, steps: weeks.periods.map((period) => ({ from: period.start, to: period.lastDay, won: period.gained, lost: period.lost })) };
    for (const row of keywords) rows.push({ part: "keywords", keyword: row.key, won: row.won, position: row.position, shown: row.shown });
    if (month.cut || month.pages > pagesKept || keywords.length < read.reduce((all, one) => all + one.rows.length, 0)) cut.push("keywords");
  } catch (error) {
    const why = failureSummary(error);
    keywordsMoved = { ...EMPTY_SEARCH.keywordsMoved, unavailable: true };
    // New and lost refuses dates longer than the website's longest range (its Limits page): expected, so not a fault.
    const tooLong = why.includes(RANGE_TOO_LONG);
    notes.push({ heading: "Keywords won and lost not known", detail: tooLong ? `New and lost can't show these dates. ${why}` : `New and lost couldn't be read. ${why}`, failed: !tooLong });
  }

  // Quick wins: searches 4th to 15th in the 30 days and the 30 before, from the search lines; each week's from the charts.
  const searches = await sidesOf(ctx, id, "query", span);
  const near = (sums: Map<string, Sums>) => [...sums.entries()].filter(([, one]) => one.impressions > 0 && isNearPlace(one.positionSum / one.impressions));
  const nearNow = near(searches.now).sort((a, b) => b[1].impressions - a[1].impressions || a[0].localeCompare(b[0]));
  const searchWeeks = new Map((await ctx.runQuery(internal.searchConsoleReportWeeks.searchWeeks, { companyWebsiteId: id, from: input.weeks[0] ?? from, to: input.weeks.at(-1) ?? to }))
    .map((week) => [week.week, week]));
  // Every quick win, the most shown first, up to what a table holds.
  if (nearNow.length > MOST_PART_ROWS) cut.push("quickWins");
  for (const [keyword, one] of nearNow.slice(0, MOST_PART_ROWS)) {
    rows.push({ part: "quickWins", keyword, position: one.positionSum / one.impressions, shown: one.impressions, clicks: one.clicks });
  }

  for (const page of tracked) {
    rows.push({ part: "trackedPages", page, clicks: pages.now.get(page)?.clicks ?? 0, before: pages.before.get(page)?.clicks ?? 0, shown: pages.now.get(page)?.impressions ?? 0 });
  }
  const biggest = rises[0];
  return {
    connected: true,
    searchConsoleTo: to,
    clicks,
    volatility,
    performance,
    pagesMoved: {
      up: moves.filter((page) => page.clicks > page.before).length,
      down: moves.filter((page) => page.clicks < page.before).length,
      biggestRise: biggest ? { page: biggest.page, by: biggest.clicks - biggest.before } : null,
      weeks: input.weeks,
      lines: [
        ...rises.map((page) => ({ page: page.page, way: "up" as const, clicks: weekly.get(page.page) ?? [] })),
        ...falls.map((page) => ({ page: page.page, way: "down" as const, clicks: weekly.get(page.page) ?? [] })),
      ],
    },
    keywordsMoved,
    quickWins: {
      count: { now: nearNow.length, before: searches.beforeHeld ? near(searches.before).length : null },
      weeks: input.weeks.map((week) => ({ week, near: searchWeeks.get(week)?.near ?? null, top3: searchWeeks.get(week)?.top3 ?? null })),
    },
    trackedPages: {
      pages: tracked.length,
      clicks: { now: total(pages.now, tracked), before: pages.beforeHeld ? total(pages.before, tracked) : null },
      weeks: input.weeks,
      lines: tracked.map((page) => ({ page, clicks: weekly.get(page) ?? [] })),
    },
    rows,
    cut,
    notes,
  };
}
