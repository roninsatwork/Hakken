import type { FunctionReturnType } from "convex/server";
import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { api, internal } from "./_generated/api";
import { internalQuery, type ActionCtx } from "./_generated/server";
import { addressesOf, refOf } from "./holdPageRefs";
import { laidOnto, targetOf, type Bucket } from "./insightsPages";
import { pageKey } from "./insightsPagesRead";
import { historyLimitDay, shiftDay } from "./searchConsoleDays";
import { monthOfDay } from "./searchConsoleKeywordBooks";
import { MONTH_SETTLE_DAYS } from "./searchConsolePageMonths";
import { tenantAction } from "./tenantFunctions";
import type { Grain } from "./utils/analyticsHistory";
import { monthStart, stepEnd } from "./utils/searchConsolePacks";
import { onWebsite } from "./utils/sitemapReading";
import { connectionOf as analyticsConnectionOf } from "./googleAnalyticsRows";
import { connectionOf, stateOf } from "./websiteSources";

/**
 * Insights → Pages → one page: its last 16 whole months, a bar each (insights-pages-plan-2026-12-15.md, "A page's months
 * as bars"; Anthony, 16 December 2026: a vertical bar a month with the month in view and the month it's compared with
 * highlighted, "13 bars", then on the canvas "can this go back further 16 months", "lets move this straight under the
 * hero boxes", "this is good lets build this"). The newest is the last whole month, whatever dates are chosen, and the
 * same month a year back is drawn beside it in colour: the chart is how a page's month is set against last year's, as
 * monthly totals (AGENTS.md, Insights).
 *
 * It reads what the sections keep each night for every page, and asks Google nothing: Search Console's months
 * (`searchConsolePageMonths`, the main home country, 16 months) and Google Analytics' page series, laid onto months as its own
 * page chart lays them (days for 92 days, weeks to a year, months to two years).
 */

/** Months drawn: 16, as far back as Search Console keeps a page's months (`PAGE_MONTHS_KEPT`). */
export const PAGE_MONTHS_SHOWN = 16;
/** Months between a month and the same month a year back. */
const YEAR_MONTHS = 12;

const nullableNumber = v.union(v.number(), v.null());
/**
 * Why a month has no Google Analytics figure: Google Analytics' nightly hasn't reached the month's last day, so the
 * month isn't whole yet ("notIn"), or it needs connecting again, so nothing new comes in ("connectAgain"). Its months go
 * back two years, so it has none too old.
 */
const analyticsMissingValidator = v.union(v.null(), v.literal("notIn"), v.literal("connectAgain"));
/**
 * Why a month has no Search Console figure: Google doesn't hold all of it ("tooOld"), it ended too lately for Google's
 * figures to have settled (`MONTH_SETTLE_DAYS`, "settling"), Search Console needs connecting again so the nightly can't
 * ask for it ("connectAgain"), or Search Console hasn't kept it yet and will overnight ("notKept").
 */
const searchMissingValidator = v.union(v.null(), v.literal("tooOld"), v.literal("settling"), v.literal("connectAgain"), v.literal("notKept"));
const monthValidator = v.object({
  month: v.string(),
  clicks: nullableNumber,
  impressions: nullableNumber,
  visits: nullableNumber,
  conversions: nullableNumber,
  searchMissing: searchMissingValidator,
  analyticsMissing: analyticsMissingValidator,
});
/**
 * The month still going, from its first day to the newest day held (Anthony, 18 December 2026, of a page on This month
 * whose bars stopped at November: "if the date range shows this month then surely we need show this month", then "Add
 * December"). Its figures are the page's boxes on This month, read through the boxes' own read, so they always match:
 * the main home country's clicks, as the whole months count them, not part 02's every country. It's drawn
 * grey after the whole months and never set against last year's, as half a month beside a whole one would mislead.
 */
const soFarValidator = v.union(v.null(), v.object({
  month: v.string(),
  to: v.string(),
  clicks: nullableNumber,
  impressions: nullableNumber,
  visits: nullableNumber,
  conversions: nullableNumber,
}));
const monthsValidator = v.object({ now: v.union(v.string(), v.null()), year: v.union(v.string(), v.null()), months: v.array(monthValidator), soFar: soFarValidator });
type Months = typeof monthsValidator.type;
type WholeMonths = Omit<Months, "soFar">;

/** The month before the one `month` ("2026-11") names. */
const monthBefore = (month: string) => monthOfDay(shiftDay(`${month}-01`, -1));

/** The last whole month on `newest`: its own month when `newest` is that month's last day, else the month before. */
export function lastWholeMonth(newest: string): string {
  const month = monthOfDay(newest);
  return stepEnd(monthStart(newest), "month") === newest ? month : monthBefore(month);
}

/** The months drawn, oldest first, the last whole month last. */
export function monthsShown(newest: string): string[] {
  const months = [lastWholeMonth(newest)];
  while (months.length < PAGE_MONTHS_SHOWN) months.unshift(monthBefore(months[0]!));
  return months;
}

/** The same month a year back: "2025-11" for "2026-11". */
export function yearBack(month: string): string {
  let back = month;
  for (let at = 0; at < YEAR_MONTHS; at += 1) back = monthBefore(back);
  return back;
}

/**
 * A page's months (the contract's `pageMonths`): each of the last 16 whole months' clicks and impressions from Search
 * Console, and visits and conversions from Google Analytics, null where nothing is kept. `now` is the last whole month
 * and `year` the same month a year back.
 */
export const pageMonths = tenantAction({
  args: { siteId: v.id("companyWebsites"), key: v.string() },
  returns: monthsValidator,
  handler: async (ctx, args): Promise<Months> => {
    const whole = await monthsOf(ctx, await targetOf(ctx, args.siteId, "lastMonth"), args.key);
    return { ...whole, soFar: await soFarOf(ctx, args.siteId, args.key, whole.now) };
  },
});

/** The month after the one `month` ("2026-11") names. */
const monthAfter = (month: string) => monthOfDay(shiftDay(stepEnd(`${month}-01`, "month"), 1));

/**
 * The month still going, after the last whole month `now`: the page's boxes on This month (`pageDetail`), so its bar
 * and the boxes never disagree. None when This month isn't the month after `now`, or no day of it is held.
 */
async function soFarOf(ctx: ActionCtx, siteId: Id<"companyWebsites">, key: string, now: string | null): Promise<Months["soFar"]> {
  if (!now) return null;
  const month = monthAfter(now);
  const detail: FunctionReturnType<typeof api.insightsPages.pageDetail> = await ctx.runQuery(api.insightsPages.pageDetail, { siteId, period: "thisMonth", key, against: "nothing" });
  if (!detail?.span || monthOfDay(detail.span.from) !== month) return null;
  const { clicks, impressions, visits, conversions } = detail.figures;
  return { month, to: detail.span.to, clicks, impressions, visits, conversions };
}

type Target = Awaited<ReturnType<typeof targetOf>>;

/**
 * What the months need from the connections: whether Search Console needs connecting again (the nightly can't ask Google
 * for its months till then), and the newest day Google Analytics holds (a month past it isn't whole). The website's
 * newest day is the newest of every section's, so a night Google Analytics missed would otherwise draw part of a month
 * as the whole of it.
 */
export const monthsConnections = internalQuery({
  args: { holdId: v.id("companyWebsites") },
  returns: v.object({ searchConsoleAgain: v.boolean(), analyticsAgain: v.boolean(), analyticsNewest: v.union(v.string(), v.null()) }),
  handler: async (ctx, args) => {
    const search = await connectionOf(ctx, "SEARCH_CONSOLE", args.holdId);
    const analytics = await analyticsConnectionOf(ctx, args.holdId);
    return {
      searchConsoleAgain: search ? stateOf(search.status) === "CONNECT_AGAIN" : false,
      analyticsAgain: analytics ? stateOf(analytics.status) === "CONNECT_AGAIN" : false,
      analyticsNewest: analytics?.newestDay ?? null,
    };
  },
});

/** The months for a website already allowed: `pageMonths`' answer. */
export async function monthsOf(ctx: ActionCtx, target: Target, pageAsked: string): Promise<WholeMonths> {
  if (!target.newest) return { now: null, year: null, months: [] };
  const shown = monthsShown(target.newest);
  const now = shown[shown.length - 1]!;
  const key = pageKey(pageAsked);

  // Every form of the page on the website's page list: its addresses for Search Console, its numbers for Analytics.
  const book = await addressesOf(ctx, target.holdId);
  const addresses: string[] = [];
  const refs: string[] = [];
  book.addresses.forEach((address, number) => {
    if (!address || !onWebsite(address, target.host) || pageKey(address) !== key) return;
    addresses.push(address);
    refs.push(refOf(number));
  });

  // Search Console: each month as it keeps it, the main home country's, as the Clicks box. A page missing from a month held had no impressions then.
  const googleFrom = historyLimitDay(Date.now());
  // A month is asked of Google once its newest day held is `MONTH_SETTLE_DAYS` past its end: before, the last whole month
  // is on its way. With no day held at all, nothing is on its way yet: it's simply not kept.
  const settling = (month: string) => month === now && target.searchConsoleNewest !== null && target.searchConsoleNewest < shiftDay(stepEnd(`${month}-01`, "month"), MONTH_SETTLE_DAYS);
  const connections: { searchConsoleAgain: boolean; analyticsAgain: boolean; analyticsNewest: string | null } = await ctx.runQuery(internal.insightsPageMonths.monthsConnections, { holdId: target.holdId });
  const again = target.sections.searchConsole && connections.searchConsoleAgain;
  // Google Analytics' month is whole once its newest day held reaches the month's last.
  const analyticsWhole = (month: string) => connections.analyticsNewest !== null && connections.analyticsNewest >= stepEnd(`${month}-01`, "month");
  const search = new Map<string, { clicks: number; impressions: number } | null>();
  for (const month of shown) {
    if (!target.sections.searchConsole || !target.searchConsoleNewest) {
      search.set(month, null);
      continue;
    }
    const held: { rows: Array<{ clicks: number; impressions: number }> } | null = await ctx.runQuery(internal.searchConsolePageMonths.pageMonth, { companyWebsiteId: target.holdId, month: `${month}-01`, pages: addresses });
    search.set(month, held ? held.rows.reduce((sums, row) => ({ clicks: sums.clicks + row.clicks, impressions: sums.impressions + row.impressions }), { clicks: 0, impressions: 0 }) : null);
  }

  // Google Analytics: the visits that began on the page and its conversions, laid onto months as its own chart lays them.
  const buckets: Bucket[] = shown.map((month) => ({ day: `${month}-01`, lastDay: stepEnd(`${month}-01`, "month"), to: stepEnd(`${month}-01`, "month") }));
  const analytics = async (list: "landing" | "page"): Promise<Array<number | null>> => {
    if (!target.sections.analytics) return shown.map(() => null);
    const points: Array<{ grain: Grain; start: string; end: string; value: number }> | null = await ctx.runQuery(internal.insightsPages.pageSeriesPoints, { holdId: target.holdId, refs, list, from: buckets[0]!.day, to: buckets[buckets.length - 1]!.to });
    return laidOnto(points, buckets, "month").values;
  };
  const visits = await analytics("landing");
  const conversions = await analytics("page");

  return {
    now,
    year: yearBack(now),
    months: shown.map((month, at) => {
      const sums = search.get(month) ?? null;
      const whole = target.sections.analytics && analyticsWhole(month);
      return {
        month,
        clicks: sums?.clicks ?? null,
        impressions: sums?.impressions ?? null,
        visits: whole ? (visits[at] ?? null) : null,
        conversions: whole ? (conversions[at] ?? null) : null,
        searchMissing: sums || !target.sections.searchConsole ? null : `${month}-01` < googleFrom ? "tooOld" : again ? "connectAgain" : settling(month) ? "settling" : "notKept",
        analyticsMissing: target.sections.analytics && !whole ? (connections.analyticsAgain ? "connectAgain" : "notIn") : null,
      };
    }),
  };
}
