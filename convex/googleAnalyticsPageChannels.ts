import { v, type ObjectType } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite, type SiteReader } from "./siteAccess";
import { isPageRef } from "./holdPageRefs";
import { periodRange, slotKey } from "./googleAnalyticsCollect";
import { keptCountry } from "./googleAnalyticsCountries";
import { shiftDay } from "./searchConsoleDays";
import { EVERY_DEVICE, splitChannelKey, unpackPart, type ListRow, type PackedPart } from "./googleAnalyticsLists";
import { analyticsPeriodValidator } from "./googleAnalyticsSchema";
import { addInto, blank, connectionOf, countedOf, readFor, readSlot } from "./googleAnalyticsRows";
import { landingKeyOf } from "./googleAnalyticsPageNumbers";
import { coverageOf } from "./googleAnalyticsCoverage";
import { landingChannelOf, less } from "./googleAnalyticsChannelReads";
import { analyticsDaysHeld, onceEachDay, pointOf, twinGroups, yearMissingValidator, type YearMissing } from "./googleAnalyticsPageSeries";
import { customRangeOf, type AnalyticsPeriod } from "./googleAnalyticsSchema";
import { AI_ASSISTANTS_CHANNEL } from "./utils/aiAssistants";
import { dayDevice, daysIn, grainEnd, historyFloors, pointsBetween, type Grain } from "./utils/analyticsHistory";
import { isCalendarPeriod, isRolling, sameDatesYearBefore, stepForDays, stepOf, unitOf } from "./utils/calendarPeriods";
import type { ChartStep } from "./utils/searchConsolePacks";

/**
 * A page's conversions by channel over time (docs/plans/active/page-conversion-explorer-plan.md): the visits that
 * started on it and each counted kind's count, a point at the grain held — a day for 90 days, then a week, then a
 * month, to two years — by channel as the screens show them, AI assistants by their source. Read from each page's
 * records by channel (`googleAnalyticsPageSeries`, every device only), never asking Google. Only the caller's own
 * website (`requireMySite`).
 */

type Reader = { db: QueryCtx["db"] };

/** A point of a page's channels: its dates, at the grain held, and each channel's row. */
export type ChannelPoint = { grain: Grain; start: string; end: string; channels: Map<string, ListRow> };

/**
 * A page's channels over `from` to `to`, a point at the finest grain held for each date: Google's channel for each,
 * less the assistants' visits Google filed there, which count as AI assistants. `heldFrom` is the first day kept by
 * channel (null before any is): a date before it has nothing to say yet, not nought. `daysFrom`, the first day drawn
 * as a day: the 92 days' first unless given; a chart that draws a tracked page's year back gives `analyticsDaysFrom`'s.
 */
export async function readPageChannelPoints(
  ctx: Reader,
  connection: Doc<"googleAnalyticsConnections">,
  page: string | readonly string[],
  from: string,
  to: string,
  country = "",
  daysFrom?: string,
): Promise<{ heldFrom: string | null; points: ChannelPoint[] }> {
  const { newestDay: newest, pageChannelsFrom } = coverageOf(connection, country);
  if (!newest || !pageChannelsFrom) return { heldFrom: null, points: [] };
  const device = dayDevice(EVERY_DEVICE, country);
  // A page kept under two numbers (its address with and without the trailing slash, `landingKeyOf`) reads both, each
  // day once (`onceEachDay`); a service's pages are each read so.
  const groups = await twinGroups(ctx, connection.companyWebsiteId, typeof page === "string" ? [page] : page);
  const read = async (list: "landingChannel" | "landingAssistant") => {
    const rows: ListRow[] = [];
    for (const group of groups) {
      const records: ListRow[][] = [];
      for (const one of group) {
        const record = await ctx.db
          .query("googleAnalyticsPageSeries")
          .withIndex("by_hold_list_page_device", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("list", list).eq("page", one).eq("device", device))
          .first();
        records.push(record ? unpackPart(record as PackedPart) : []);
      }
      rows.push(...onceEachDay(records, (row) => pointOf(splitChannelKey(row.key).channel)));
    }
    return rows;
  };
  const [channelRows, assistantRows] = [await read("landingChannel"), await read("landingAssistant")];
  const points = pointsBetween(from, to, newest, daysFrom).map((point) => ({ ...point, filed: new Map<string, ListRow>(), assistants: new Map<string, ListRow>() }));
  const pointOfDay = (when: string) => {
    const day = pointOf(when).start;
    return points.find((point) => day >= point.start && day <= point.end) ?? null;
  };
  const add = (into: Map<string, ListRow>, key: string, row: ListRow) => addInto(into.get(key) ?? into.set(key, blank(key)).get(key)!, row);
  for (const row of channelRows) {
    const { channel: when, source: channel } = splitChannelKey(row.key);
    const point = pointOfDay(when);
    if (point) add(point.filed, channel, row);
  }
  // The assistants' visits, by the channel Google filed them under and their source: only the assistants' are kept.
  for (const row of assistantRows) {
    const { channel: when, source: rest } = splitChannelKey(row.key);
    const point = pointOfDay(when);
    if (point) add(point.assistants, splitChannelKey(rest).channel, row);
  }
  const floor = historyFloors(newest).month;
  return {
    heldFrom: pageChannelsFrom > floor ? pageChannelsFrom : floor,
    points: points.map((point) => ({ grain: point.grain, start: point.start, end: point.end, channels: pageChannelsOf(point.filed, point.assistants) })),
  };
}

/** A page's channels as the screens show them: Google's channel for each, less the assistants' visits it filed there, which count as AI assistants. */
export function pageChannelsOf(filed: ReadonlyMap<string, ListRow>, assistants: ReadonlyMap<string, ListRow>): Map<string, ListRow> {
  const channels = new Map<string, ListRow>();
  const add = (key: string, row: ListRow) => addInto(channels.get(key) ?? channels.set(key, blank(key)).get(key)!, row);
  for (const [channel, row] of filed) {
    const taken = assistants.get(channel);
    add(landingChannelOf(channel), taken ? less(row, taken) : row);
  }
  for (const row of assistants.values()) add(AI_ASSISTANTS_CHANNEL, row);
  return channels;
}

const pointValidator = v.object({
  day: v.string(),
  lastDay: v.string(),
  /** Each channel's visits that started on the page, and each counted kind's count in `events`' order. */
  rows: v.array(v.object({ channel: v.string(), visits: v.number(), counts: v.array(v.number()) })),
});

const explorerArgs = { siteId: v.id("companyWebsites"), page: v.string(), period: analyticsPeriodValidator, device: v.string(), country: v.optional(v.string()) };

/**
 * The page's figures by channel for its "Visits for one conversion" explorer: the dates chosen, the same span just
 * before them, and the same dates last year (`explorerYearSpan`), each a point at the grain held — a day at a time a
 * year back for a page tracked in Search Console whose days are filled (`analyticsDaysHeld`). `everyDevice` when a
 * device is chosen, as the page's channels are kept for every device only.
 */
export const analyticsPageChannelExplorer = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: explorerArgs,
  returns: v.object({
    heldFrom: v.union(v.string(), v.null()),
    everyDevice: v.boolean(),
    /** The numbers the page is kept under, with and without its closing slash: what its Google updates add up. */
    refs: v.optional(v.array(v.string())),
    /** The counted events, in the order of each row's `counts`. */
    events: v.array(v.string()),
    /** Every channel with a visit in any of the three spans, the most visits in the dates chosen first. */
    channels: v.array(v.string()),
    from: v.union(v.string(), v.null()),
    to: v.union(v.string(), v.null()),
    now: v.array(pointValidator),
    before: v.array(pointValidator),
    year: v.array(pointValidator),
    /** The same dates last year (`explorerYearSpan`): the year's points can reach wider, a week or month only partly in them. */
    yearFrom: v.union(v.string(), v.null()),
    yearTo: v.union(v.string(), v.null()),
    /** Whether every point of the year is held at the step the chart draws the period in (`yearHeldAt`). */
    yearHeld: v.boolean(),
    /** Why it isn't (`YearMissing`): always one when `yearHeld` is false; null when it's held, or with no figures for the dates. */
    yearMissing: yearMissingValidator,
  }),
  handler: async (ctx, args) => await readPageChannelExplorer(ctx, args),
});

/**
 * The same dates last year for a page's explorer (Anthony, 15 December 2026: "if a chart has a comparison it needs the
 * same period last year"): the menu's periods by `sameDatesYearBefore`, from the dates the chart draws; the 12 months
 * a day's 12 months before (`periodRange`); custom dates 52 weeks back, so the weekdays match.
 */
export function explorerYearSpan(period: AnalyticsPeriod, span: { from: string; to: string }, newest: string): { from: string; to: string } {
  if (isCalendarPeriod(period)) {
    // A week or month is whole when it runs to its own last day; a rolling period always is.
    const whole = isRolling(period) || span.to === grainEnd(unitOf(period) === "week" ? "week" : "month", span.from);
    const year = sameDatesYearBefore(period, { ...span, whole });
    return { from: year.from, to: year.to };
  }
  return periodRange(period, "YEAR", newest) ?? { from: shiftDay(span.from, -364), to: shiftDay(span.to, -364) };
}

/** The step the explorer draws a period in: the menu's own (`stepOf`), custom dates' by their length, the 12 months a day's by the month. */
export function explorerStep(period: AnalyticsPeriod, span: { from: string; to: string }): ChartStep {
  if (isCalendarPeriod(period)) return stepOf(period);
  if (customRangeOf(period)) return stepForDays(daysIn({ start: span.from, end: span.to }));
  return "month";
}

/** The grains a year's points may be at for a chart drawn by each step: by the day, days; by the week, days or weeks; by the month, any. */
const GRAINS_FOR_STEP: Record<ChartStep, readonly Grain[]> = { day: ["day"], week: ["day", "week"], month: ["day", "week", "month"] };

/**
 * Whether the same dates last year are held at the step the chart draws (15 December 2026): the page's channels kept
 * from the year's first day (`heldFrom`), and every point at a grain the step can draw — This week to Last month a day
 * at a time, Last 3 and 6 months by the week or finer, Last 12 months by the month or finer.
 */
export function yearHeldAt(step: ChartStep, heldFrom: string | null, yearFrom: string, points: ReadonlyArray<{ grain: Grain }>): boolean {
  return heldFrom !== null && yearFrom >= heldFrom && points.length > 0 && points.every((point) => GRAINS_FOR_STEP[step].includes(point.grain));
}

/** The explorer's figures, for the screen and a chat app's question alike: the caller's own website only. */
export async function readPageChannelExplorer(ctx: SiteReader, args: ObjectType<typeof explorerArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = site.hold._id;
  const country = await keptCountry(ctx, site.hold, args.country);
  const connection = await connectionOf(ctx, holdId);
  const events = connection ? countedOf(connection).map((event) => event.eventName) : [];
  const none = {
    heldFrom: null, everyDevice: args.device !== "", events, channels: [], from: null, to: null, now: [], before: [], year: [],
    yearFrom: null, yearTo: null, yearHeld: false, yearMissing: null,
  };
  if (!connection?.newestDay || !isPageRef(args.page)) return none;
  // The ready-made period's dates, as the page's other charts are drawn over.
  const total = await readSlot(ctx, holdId, slotKey("total", args.period, "NOW", "", country));
  if (!total) return none;
  // The span it is set against, as its lists were asked, and the same dates last year (15 December 2026), for every
  // period the menu offers.
  const totalBefore = await readSlot(ctx, holdId, slotKey("total", args.period, "BEFORE", "", country));
  const beforeRange = totalBefore ?? periodRange(args.period, "BEFORE", connection.newestDay) ?? total;
  const yearRange = explorerYearSpan(args.period, total, connection.newestDay);
  // Analytics names a landing page without its trailing slash, which can be a second number: its days are read from both.
  const landing = await readFor(ctx, holdId, "landing", args.period, "NOW", "", undefined, country);
  const twin = landing && landing !== "LIVE" ? await landingKeyOf(ctx, holdId, args.page, landing.rows.map((row) => row.key)) : args.page;
  // A page tracked in Search Console whose days are filled is drawn a day at a time a year back.
  const held = await analyticsDaysHeld(ctx, connection, [args.page, twin], country);
  const span = async (range: { from: string; to: string }) => await readPageChannelPoints(ctx, connection, [args.page, twin], range.from, range.to, country, held.daysFrom ?? undefined);
  const [now, before, year] = [await span(total), await span(beforeRange), await span(yearRange)];
  const step = explorerStep(args.period, total);
  const yearHeld = yearHeldAt(step, year.heldFrom, yearRange.from, year.points);
  // Kept only as coarser totals says so, as the page's boxes do compare with them: "nothing to compare" would be untrue.
  const coarse = year.points.some((point) => !GRAINS_FOR_STEP[step].includes(point.grain));
  const yearMissing: YearMissing | null = yearHeld ? null : coarse ? "coarse" : held.tracked ? "notFilled" : "untracked";
  const shape = (points: ChannelPoint[]) => points.map((point) => ({
    day: point.start,
    lastDay: point.end,
    rows: [...point.channels.values()].filter((row) => row.visits > 0 || events.some((event) => (row.counts.get(event) ?? 0) > 0)).map((row) => ({
      channel: row.key,
      visits: row.visits,
      counts: events.map((event) => row.counts.get(event) ?? 0),
    })),
  }));
  const visits = new Map<string, number>();
  for (const [at, points] of [now.points, before.points, year.points].entries()) {
    for (const point of points) for (const row of point.channels.values()) visits.set(row.key, (visits.get(row.key) ?? 0) + (at === 0 ? row.visits : row.visits / 1e6));
  }
  return {
    heldFrom: now.heldFrom,
    everyDevice: args.device !== "",
    refs: [...new Set([args.page, twin])],
    events,
    channels: [...visits.entries()].filter(([, count]) => count > 0).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([channel]) => channel),
    from: total.from,
    to: total.to,
    now: shape(now.points),
    before: shape(before.points),
    year: shape(year.points),
    yearFrom: yearRange.from,
    yearTo: yearRange.to,
    yearHeld,
    yearMissing,
  };
}
