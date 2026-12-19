import { v, type ObjectType } from "convex/values";
import { savePageSpans } from "./searchConsoleUpdatePages";
import { internalMutation, internalQuery } from "./_generated/server";
import type { ActionCtx, QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { LISTS_OF } from "./searchConsoleApi";
import {
  FAN_OUT_PERIODS,
  VOLATILITY_PERIOD,
  periodListValidator,
  periodValidator,
  searchTypeValidator,
  type SearchConsoleList,
  type SearchConsolePeriod,
  type SearchConsolePeriodList,
  type SearchType,
} from "./searchConsoleSchema";
import { historyLimitDay, shiftDay } from "./searchConsoleDays";
import { UNKNOWN, factsFor, type Facts, type FactsWanted } from "./searchConsoleFacts";
import { countryScope, stillKeptReady } from "./searchConsoleCountries";
import { DEVICE_CURVES, keepLookMonths, lookMonthSpans, pagesPerAppearance } from "./searchConsoleBreakdowns";
import { consoleLimitsOf } from "./searchConsoleLimits";
import { FAN_OUT_LIMITS } from "./fanOutLimits";
import { buildSeenDays } from "./searchConsoleSeenDays";
import { longListRows, rowsFor, type PairsCarry } from "./searchConsoleLongLists";
import {
  bookedColumns,
  RanLong,
  bySide,
  firstDayKeptFor,
  firstDayRowKept,
  firstWeekKept,
  monthStart,
  pack,
  packedColumns,
  weekStart,
  type ChartStep,
  type Packed,
  type Row,
} from "./utils/searchConsolePacks";
import { pageWithoutSection } from "./utils/searchConsoleViews";
import { longTailClicks } from "./utils/freshness";
import { VOLATILITY_IMPRESSIONS, completeDays } from "./utils/searchConsoleVolatility";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { forgetListBuild, noteListBuild, writeBook } from "./searchConsolePeriodBooks";
import { FIRST_PARTS_READ } from "./searchConsolePeriodReads";
import { inBook, termsOf, type StoredPart } from "./searchConsolePeriodTerms";

export { inBook, termsOf, type StoredPart } from "./searchConsolePeriodTerms";
import { requireMySite, type SiteReader } from "./siteAccess";
import { keywordsOnDay, searchLinesCover, spanKey, streamList, streamPairs } from "./searchConsoleKeptSums";
import { dayLineOf } from "./searchConsoleRollups";
import { keepReportWeeks, pageWeekSpans } from "./searchConsoleReportWeeks";
import { keepPageMonthsOf } from "./searchConsolePageMonths";
import { chartReach, daysBetween, lastDayOf, type ChartGrain } from "./utils/searchConsoleChartDays";
import { CALENDAR_PERIODS, isCalendarPeriod, periodSpan as calendarSpan, spanBefore as calendarBefore, ukDay } from "./utils/calendarPeriods";

export { chartReach, daysBetween } from "./utils/searchConsoleChartDays";

/** What the nightly build looks up for a page: its type, never its estimated visits (2026-11-20). */
const PAGE_TYPE_ONLY: FactsWanted = { kind: true, number: false };

/**
 * The ready-made periods every Search Console list reads
 * (docs/plans/active/search-console-plan.md §14.3, item 4): the date menu's
 * seven calendar periods, each to the newest day held, and what each is set
 * against where it is held (calendar-periods-plan.md, phase 4), each list
 * added up once after every collection — so a screen reads one record or a
 * few, never a day at a time.
 *
 * A search's list is added up from the pairs, with how many of the
 * website's pages it brought people to and the top one; a page's list is
 * Google's own page totals (the rare searches it hides included), with how
 * many searches and the top one from the pairs. The pages are every
 * country's, the only way Google keeps those searches in (2026-11-17,
 * `EVERY_COUNTRY_LISTS`); their searches are the home country's.
 *
 * Built for all countries and for each country kept ready (§16), the same
 * way: `country` missing is all countries, and every read and write is by
 * the hold's index, country second.
 */

import { daysSpan, type PeriodSpan } from "./searchConsoleKeptPeriods";

export { chartFigures, daysSpan, keptIn, type Kept, type PeriodSpan } from "./searchConsoleKeptPeriods";

type Counts = Map<string, { count: number; top: string }>;


type Grain = ChartGrain;
const GRAIN_OF: Record<ChartStep, Grain> = { day: "DAY", week: "WEEK", month: "MONTH" };

const grainValidator = v.union(v.literal("DAY"), v.literal("WEEK"), v.literal("MONTH"));
/** A chart's step, as the page chose it. */
export const chartStepValidator = v.union(v.literal("day"), v.literal("week"), v.literal("month"));

export const chartPeriodValidator = v.object({
  grain: grainValidator,
  week: v.string(),
  days: v.number(),
  top3: v.number(),
  top10: v.number(),
  top20: v.number(),
  rest: v.number(),
  brandClicks: v.number(),
  otherClicks: v.number(),
  near: v.optional(v.number()),
  volatility: v.optional(v.number()),
  volatilityUp: v.optional(v.number()),
  volatilityDown: v.optional(v.number()),
  volatilityKeywords: v.optional(v.number()),
  movedUp5: v.optional(v.number()),
  movedDown5: v.optional(v.number()),
});

/**
 * A kind of result's days, weeks and months, for all countries or one: the
 * ones inside the days kept replace theirs; one starting before them is
 * written by a first build alone — its 90 days all held — and otherwise the
 * finished week or month worked out before stays as it was
 * (keep-less-history-plan.md, part 3); a week or month before the charts'
 * reach goes.
 *
 * A day's row stays for 90 days (`DAY_ROWS_KEPT`, 7 December 2026), as long as
 * the lines it is worked out from since 16 December 2026: so Volatility is held
 * day by day for 90 days. A day read before the lines begin (`earlyDays`) is
 * written only where no row is held for it. A day before the 90 goes.
 */
export const writeWeeks = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    weeks: v.array(chartPeriodValidator),
    /** Days read before the lines begin, on or after `dayRowsFrom`. */
    earlyDays: v.optional(v.array(chartPeriodValidator)),
    /** The first day kept as a day, the first day a day's row is kept for, and the first day the charts reach. */
    dayLine: v.string(),
    dayRowsFrom: v.string(),
    reach: v.string(),
    builtAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!(await stillKeptReady(ctx, args.companyWebsiteId, args.country))) return null;
    const fresh = new Set(args.weeks.map((week) => `${week.grain}|${week.week}`));
    const firstKept: Record<Grain, string> = { DAY: args.dayRowsFrom, WEEK: weekStart(args.reach), MONTH: monthStart(args.reach) };
    const rows = await weeksOf(ctx, args.companyWebsiteId, args.country, args.searchType);
    // The days whose rows stay: an early day is written only where none is.
    const daysHeld = new Set(rows.filter((held) => held.grain === "DAY" && held.week >= args.dayRowsFrom).map((held) => held.week));
    // A first build holds none of its own rows: rows before its first week and month were filled from Google (phase 9).
    const freshFrom = (grain: Grain) => args.weeks.filter((one) => one.grain === grain).map((one) => one.week).sort()[0];
    const first = !rows.some((held) => {
      const from = freshFrom(held.grain ?? "WEEK");
      return from === undefined || held.week >= from;
    });
    for (const held of rows) {
      // Rows built before 2026-10-04 carry no grain: they are weeks.
      const grain = held.grain ?? "WEEK";
      if (held.week < firstKept[grain] || (held.week >= args.dayLine && fresh.has(`${grain}|${held.week}`))) await ctx.db.delete(held._id);
    }
    const early = (args.earlyDays ?? []).filter((day) => day.grain === "DAY" && day.week >= args.dayRowsFrom && day.week < args.dayLine && !daysHeld.has(day.week));
    for (const week of [...args.weeks.filter((one) => one.week >= args.dayLine || (first && one.grain !== "DAY")), ...early]) {
      await ctx.db.insert("searchConsoleWeeks", {
        companyWebsiteId: args.companyWebsiteId,
        ...(args.country === undefined ? {} : { country: args.country }),
        searchType: args.searchType,
        ...week,
        builtAt: args.builtAt,
      });
    }
    return null;
  },
});

/** Work the night can do without: a failure is logged, and tomorrow's run does it again. */
async function orLater(companyWebsiteId: Id<"companyWebsites">, what: string, work: Promise<unknown>): Promise<void> {
  try {
    await work;
  } catch (error) {
    console.error(`${what} not saved for ${companyWebsiteId}; the next run tries again.`, error);
  }
}

/** Rows one read returns: more than the most a kind of result holds — 90 days, 52 weeks and 13 months. */
const WEEKS_READ = 200;

/** One kind of result's days, weeks and months, for all countries or one, oldest first. */
async function weeksOf(ctx: { db: QueryCtx["db"] }, companyWebsiteId: Id<"companyWebsites">, country: string | undefined, searchType: SearchType) {
  return await ctx.db
    .query("searchConsoleWeeks")
    .withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", companyWebsiteId).eq("country", country).eq("searchType", searchType))
    .take(WEEKS_READ);
}

const shownPeriodValidator = v.object({
  start: v.string(),
  /** Its last day held: the newest day, for the period still going. */
  lastDay: v.string(),
  /** Its days held, against all its days: fewer is a part-week or part-month, drawn as one. */
  days: v.number(),
  length: v.number(),
  top3: v.number(),
  top10: v.number(),
  top20: v.number(),
  rest: v.number(),
  brandClicks: v.number(),
  otherClicks: v.number(),
  /** Volatility's score (search-console-volatility-plan.md §3): missing where too few keywords counted, or on a row built before it. */
  volatility: v.optional(v.number()),
  /** Its Up and Down parts, which add up to it: missing on a row built before 2026-11-20. */
  volatilityUp: v.optional(v.number()),
  volatilityDown: v.optional(v.number()),
});

/**
 * A website's Position bands and Brand charts, in the dates and step chosen
 * (Anthony, 2026-10-04: the chart did not move with the dates) — for all
 * countries, or one country kept ready (§16). Every day, week or month
 * touching the dates, oldest first, each whole: a week's keywords by band
 * cannot be cut to the days chosen.
 *
 * Days are kept for 90 days (`DAY_ROWS_KEPT`), so daily dates reaching
 * further back than the days held are drawn by week (`byWeek`, his choice),
 * saying from which day they are held (`dayFrom`). A day's row stays once its
 * 60 days of lines go (7 December 2026), so a website held before then has
 * its days from the 60 back, reaching 90 a month on: the day line is the
 * first day held, never later than the 60. Dates reaching past the weeks the charts
 * keep (`consoleChartWeeks`) start at the first of them (`reach`), and say so.
 * Sixteen weeks of keywords by position are not asked of Google live, so a
 * country not kept ready is `notReady` ("Add this country on the Market page
 * to see this"), and one just added, before its first collection, is
 * `preparing`. A step not built yet — days and months, until the first
 * collection after 2026-10-04 — is `notBuilt`.
 */
const chartFiguresArgs = { siteId: v.id("companyWebsites"), searchType: searchTypeValidator, country: v.optional(v.string()), from: v.string(), to: v.string(), step: chartStepValidator };

export const searchConsoleChartFigures = moduleQuery({
  module: MENU_FEATURES.searchConsole,
  args: chartFiguresArgs,
  returns: v.object({
    periods: v.array(shownPeriodValidator),
    step: chartStepValidator,
    byWeek: v.boolean(),
    /** When shown by week: the first day held as a day, for the chart's note. */
    dayFrom: v.optional(v.string()),
    /** Weeks asked for reaching past the six months kept as weeks: shown by month. */
    byMonth: v.optional(v.boolean()),
    /** A kind of result keeping no searches (Google Images, Discover): its bands and brand split are not kept. */
    noSearches: v.optional(v.boolean()),
    reach: v.union(v.null(), v.string()),
    chartWeeks: v.number(),
    notReady: v.boolean(),
    preparing: v.boolean(),
    notBuilt: v.boolean(),
  }),
  handler: async (ctx, args) => await readChartFigures(ctx, args),
});

/** The charts' days, weeks or months: the screens' read, and a chat app's (`chatAppEyes/searchConsole.ts`). */
export async function readChartFigures(ctx: SiteReader, args: ObjectType<typeof chartFiguresArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const connection = await ctx.db
    .query("searchConsoleConnections")
    .withIndex("by_hold", (q) => q.eq("companyWebsiteId", site.hold._id))
    .first();
  const { chartWeeks } = await consoleLimitsOf(ctx, site.hold);
  const nothing = { periods: [], step: args.step, byWeek: false, reach: null, chartWeeks, notBuilt: false, noSearches: false };
  const scope = await countryScope(ctx, site.hold, connection, args.country);
  if (scope.read === "LIVE") return { ...nothing, notReady: !scope.kept, preparing: scope.kept };
  const newest = scope.read === "KEPT" ? scope.newestDay : connection?.newestDay;
  const oldest = scope.read === "KEPT" ? scope.oldestDay : connection?.oldestDay;
  if (!newest || !oldest) return { ...nothing, notReady: false, preparing: false };

  // The main country's weeks and months reach back past collection, filled from Google (phase 9): its days begin there.
  const heldFrom = scope.read === "KEPT" ? oldest : (connection?.daysFrom ?? oldest);
  const rows = await weeksOf(ctx, site.hold._id, scope.read === "KEPT" ? scope.country : undefined, args.searchType);
  // The first day held as a day: the oldest day's row kept, or where the lines begin (`dayLineOf`).
  const linesFrom = await dayLineOf(ctx.db, site.hold._id, scope.read === "KEPT" ? scope.country : undefined, newest);
  const firstDayRow = rows.find((row) => row.grain === "DAY")?.week;
  const dayLine = firstDayRow !== undefined && firstDayRow < linesFrom ? firstDayRow : linesFrom;
  const byWeek = args.step === "day" && args.from < dayLine && heldFrom < dayLine;
  // Weeks past six months are kept as months (`firstWeekKept`): weeks reaching there are shown by month.
  const weekLine = firstWeekKept(newest);
  const byMonth = (byWeek || args.step === "week") && args.from < weekLine && heldFrom < weekLine;
  const step: ChartStep = byMonth ? "month" : byWeek ? "week" : args.step;
  const grain = GRAIN_OF[step];
  const reachFrom = chartReach(newest, chartWeeks);
  const reach = args.from < reachFrom && heldFrom < reachFrom ? reachFrom : null;

  // Rows built before 2026-10-04 carry no grain: they are weeks.
  const ofGrain = rows.filter((row) => (row.grain ?? "WEEK") === grain);
  // Volatility's chart leaves out a day Google has only half filled in (search-console-volatility-plan.md §3).
  const complete = grain === "DAY" ? completeDays(ofGrain) : null;
  const periods = ofGrain
    .filter((row) => row.week <= args.to && lastDayOf(grain, row.week) >= args.from)
    .map((row) => {
      const end = lastDayOf(grain, row.week);
      const from = row.week > oldest ? row.week : oldest;
      const lastDay = end < newest ? end : newest;
      return {
        start: row.week,
        lastDay,
        days: row.days ?? daysBetween(from, lastDay),
        length: daysBetween(row.week, end),
        top3: row.top3,
        top10: row.top10,
        top20: row.top20,
        rest: row.rest,
        brandClicks: row.brandClicks,
        otherClicks: row.otherClicks,
        ...(row.volatility === undefined || (complete && !complete.has(row.week))
          ? {}
          : { volatility: row.volatility, ...(row.volatilityUp === undefined || row.volatilityDown === undefined ? {} : { volatilityUp: row.volatilityUp, volatilityDown: row.volatilityDown }) }),
      };
    });
  if (!LISTS_OF[args.searchType].includes("pair")) return { ...nothing, notReady: false, preparing: false, noSearches: true };
  return { periods, step, byWeek, dayFrom: byWeek ? dayLine : undefined, byMonth, reach, chartWeeks, notReady: false, preparing: false, notBuilt: rows.length > 0 && ofGrain.length === 0, noSearches: false };
}

/**
 * A period's slot: what it is (`NOW`) or is set against (`BEFORE`), its days
 * held (null when none are, or — before — when not every one is), and whether
 * those days reach back past the 90 kept day by day, so are asked of Google a
 * week at a time (`long`).
 */
type Slot = { period: SearchConsolePeriod; which: "NOW" | "BEFORE"; span: PeriodSpan | null; now: PeriodSpan; long: boolean };

/**
 * Every calendar period and what it is set against, as spans of days, on the
 * UK day `today` (calendar-periods-plan.md, phase 4). A span reaching past
 * the days kept (`dayLine`) is asked of Google a week at a time, so reaches
 * back to Google's sixteen-month line (`googleFrom`; insights-intelligence-
 * plan.md phase 9); one inside them is added up from the days collected and
 * stops where collection began. A period Google has sent none of yet — This
 * week on a Monday — has no span, so its lists are emptied; what it is set
 * against is held only when every day of it is.
 */
export function slotsOf(newest: string, oldest: string, googleFrom: string = oldest, today: string = ukDay(), dayLine: string = firstDayKeptFor("web", newest)): Slot[] {
  const floorOf = (from: string) => (from < dayLine && googleFrom < oldest ? googleFrom : oldest);
  return CALENDAR_PERIODS.flatMap((period): Slot[] => {
    const whole = calendarSpan(period, today, newest);
    const nowFrom = whole ? (whole.from < floorOf(whole.from) ? floorOf(whole.from) : whole.from) : null;
    if (!whole || nowFrom === null || nowFrom > whole.to) {
      const none = { from: newest, to: newest };
      return [
        { period, which: "NOW", span: null, now: none, long: false },
        { period, which: "BEFORE", span: null, now: none, long: false },
      ];
    }
    const now = { from: nowFrom, to: whole.to };
    const before = calendarBefore(period, whole);
    const beforeHeld = before.from >= floorOf(before.from);
    return [
      { period, which: "NOW", span: now, now, long: now.from < dayLine },
      { period, which: "BEFORE", span: beforeHeld ? { from: before.from, to: before.to } : null, now, long: beforeHeld && before.from < dayLine },
    ];
  });
}

const slotKey = (slot: Slot) => `${slot.period}|${slot.which}`;

/** A long slot's group, each a settle stage of its own: the 12 months' (`YEAR`), and every other period's (`QUARTERS`, named for the quarters the 3 and 6 months replaced on 2026-10-29). */
export type LongGroup = "QUARTERS" | "YEAR";
const groupOf = (slot: Slot): LongGroup => (slot.period === "last12Months" ? "YEAR" : "QUARTERS");

/**
 * The period whose identical days a NOW slot repeats — This month and This
 * quarter in a quarter's first month, This quarter and This year in its first
 * quarter — or null: kept once, under the first of them in the menu's order
 * (finish-off plan item 2E, 2026-10-05: a third of morehandles.co.uk's
 * ready-made periods, 138 MB, were the 90 days twice). Its slot keeps one
 * empty part saying its days, and the readers read the other (`partsToRead`).
 *
 * Only a menu period is kept so, as only a menu period's readers look for the other (`sameDaysInstead`). Fan-out's own
 * 14 days fall on Last 2 weeks' very days (8 December 2026), and its readers read its own slot, so it keeps its keywords.
 */
function sameDaysAs(slot: Slot, slots: readonly Slot[]): SearchConsolePeriod | null {
  if (slot.which !== "NOW" || !slot.span || !isCalendarPeriod(slot.period)) return null;
  const first = slots.find((other) => other.which === "NOW" && other.span !== null && other.span.from === slot.span!.from && other.span.to === slot.span!.to);
  return first && first.period !== slot.period ? first.period : null;
}

/** Google settles a day's figures within three days: a finished period built this long after its last day is final. */
const SETTLED_AFTER_MS = 4 * 86_400_000;

/**
 * A long slot of a finished period already built once its days settled, for
 * the same days: kept as it is, never asked of Google again (calendar-periods-
 * plan.md: "the finished periods once") — Last quarter, and what it and Last
 * month are set against.
 */
export const settledSlots = internalQuery({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    slots: v.array(v.object({ period: periodValidator, which: v.union(v.literal("NOW"), v.literal("BEFORE")), from: v.string(), to: v.string() })),
  },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const settled: string[] = [];
    for (const slot of args.slots) {
      for (const list of ["page", "query"] as const) {
        const first = await ctx.db
          .query("searchConsolePeriods")
          .withIndex("by_hold_country_type_list_period", (q) => q
            .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", args.searchType)
            .eq("list", list).eq("period", slot.period).eq("which", slot.which).eq("part", 0))
          .first();
        if (first && first.from === slot.from && first.to === slot.to && first.builtAt >= Date.parse(`${slot.to}T00:00:00Z`) + SETTLED_AFTER_MS) {
          settled.push(`${slot.period}|${slot.which}`);
          break;
        }
      }
    }
    return settled;
  },
});

/**
 * The lists whose spans before are kept, for each row's change: the pages', and since 18 November 2026 the countries'
 * and devices', for Countries and devices' boxes and Up or down (search-console-countries-and-devices-way-1-plan-
 * 2026-11-18.md); since 20 November 2026 the kinds of rich result's, for Rich results' boxes and Up or down
 * (search-console-breakdowns-plan-2026-11-20.md).
 */
const KEEPS_BEFORE: ReadonlySet<SearchConsoleList> = new Set<SearchConsoleList>(["page", "country", "device", "appearance"]);

/** A part as written: its rows, and what each row carries beside them. */
export type PartToWrite = Packed & {
  counts?: number[];
  tops?: string[];
  kinds?: string[];
  volumes?: number[];
  longTail?: number[];
  firstKey?: string;
  shown?: number;
};

const EMPTY_PART: PartToWrite = { keys: [], clicks: [], impressions: [], positionSums: [] };

/** Spans once each, in order. */
function uniqueSpans(spans: readonly PeriodSpan[]): PeriodSpan[] {
  const seen = new Map<string, PeriodSpan>();
  for (const span of spans) if (!seen.has(spanKey(span))) seen.set(spanKey(span), span);
  return [...seen.values()];
}

/**
 * What a website's periods are built by: the connection its few asks of
 * Google go through — only a connected website's — and the limits the build
 * reads (the weeks the charts show, the kinds of rich result counted).
 */
export const buildTarget = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.object({
    google: v.union(v.null(), v.object({ connectionId: v.id("searchConsoleConnections"), property: v.string() })),
    chartWeeks: v.number(),
    richResultKinds: v.number(),
    /** Click rate by position's whole positions, 1 to this: its mobile and desktop lists keep as many. */
    curvePositions: v.number(),
    /** Whether the website has Classifications of its own: the home country's own pages then need no page types kept. */
    classified: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.companyWebsiteId);
    const connection = await ctx.db
      .query("searchConsoleConnections")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .first();
    const limits = hold ? await consoleLimitsOf(ctx, hold) : null;
    return {
      google: connection && connection.status === "CONNECTED" && connection.property ? { connectionId: connection._id, property: connection.property } : null,
      chartWeeks: limits?.chartWeeks ?? FAN_OUT_LIMITS.consoleChartWeeks.fallback,
      richResultKinds: limits?.richResultKinds ?? FAN_OUT_LIMITS.consoleRichResultKinds.fallback,
      curvePositions: limits?.curvePositions ?? FAN_OUT_LIMITS.consoleCurvePositions.fallback,
      classified: (await ctx.db.query("pageClassifications").withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId)).first()) !== null,
    };
  },
});

/**
 * A website's ready-made periods, rebuilt from what is kept: every list of
 * every kind of result it has, for each period and the period before — for
 * all countries, or one country kept ready from its own held days. A slot
 * with nothing now is emptied, so no period outlives its days. One kept list
 * is read at a time, so a run holds one list's days at once, never all.
 *
 * The pairs of keywords two or more pages were shown for are written for
 * Pages competing. One keyword's pages and one page's keywords are asked of
 * Google when opened, their counts read from the keyword and page lists
 * (keep-less-history-plan.md, 5.1; in key order here until 2026-10-08).
 */
export async function buildSitePeriods(
  ctx: ActionCtx,
  companyWebsiteId: Id<"companyWebsites">,
  newest: string,
  oldest: string,
  country?: string,
  /**
   * One kind of result only — a settle's jobs each take one, side by side —
   * and whether its 90 days and twelve months are added up too: every night
   * since 2026-11-26, as the 7 and 30 days are (`searchConsoleSettling.ts`).
   */
  // `longGroup`, with `onlyLong`: one group of long periods alone, a job of its own; `stopAt`: past it the job stops itself (`RanLong`),
  // its long periods' pairs pausing for the next job a little before (`PairsPaused`); `carry`: where a job before paused them.
  // `fresh`: every long period asked of Google again, settled or not — once what Google is asked changes, as when the pages
  // became every country's (2026-11-17, `searchConsolePageRefetch.ts`).
  options: { searchType?: SearchType; long?: boolean; onlyLong?: boolean; longGroup?: LongGroup; stopAt?: number; careful?: boolean; held?: { pruned: boolean }; carry?: PairsCarry; fresh?: boolean } = {},
): Promise<number> {
  let written = 0;
  const builtAt = Date.now();
  const long = options.long ?? true;
  // Caught up when a screen asks (`searchConsoleCatchUp.ts`): the 90 days and twelve months alone, the 7 and 30 days left as built.
  const onlyLong = options.onlyLong === true;
  // Where the lines begin: the 90 days kept, or later for a website whose older days are still to be fetched again.
  const dayLine = await ctx.runQuery(internal.searchConsoleRollups.dayLineHeld, { companyWebsiteId, ...(country === undefined ? {} : { country }), newest });
  const allSlots = slotsOf(newest, oldest, historyLimitDay(builtAt), ukDay(builtAt), dayLine);
  const slots = onlyLong
    ? allSlots.filter((slot) => slot.long && (options.longGroup === undefined || groupOf(slot) === options.longGroup))
    : long ? allSlots : allSlots.filter((slot) => !slot.long);
  const inTime = (what: string) => { if (options.stopAt !== undefined && Date.now() > options.stopAt) throw new RanLong(what); };
  // The long periods alone read only whether a line is kept: their rows are asked of Google (the adding-up that hands on).
  const anyKeptOf = async (searchType: SearchType, list: SearchConsoleList): Promise<boolean> =>
    await ctx.runQuery(internal.searchConsoleRollups.anyKept, { companyWebsiteId, ...scope, searchType, list });
  const scope = country === undefined ? {} : { country };
  // A period on another's very days, kept once under the first (`sameDaysAs`).
  const asNinety = (slot: Slot) => sameDaysAs(slot, allSlots) !== null;
  // A kind of result's lists, held until all are worked out: then its book, then each list holding places in it
  // (core-data-normalisation-plan.md §5.1, `searchConsolePeriodBooks.ts`).
  const waiting: Array<{ searchType: SearchType; list: SearchConsolePeriodList; slot: Slot; parts: PartToWrite[] }> = [];
  const writeParts = async (searchType: SearchType, list: SearchConsolePeriodList, slot: Slot, given: PartToWrite[] | null) => {
    // A period on another's very days: one empty part saying its days, the other read instead (`sameDaysAs`).
    const parts = given !== null && asNinety(slot) ? [] : given;
    // Not held, or a list this kind of result does not have: the slot is only emptied.
    if (parts === null) {
      const where = { companyWebsiteId, ...scope, searchType, list, period: slot.period, which: slot.which };
      while (await ctx.runMutation(internal.searchConsolePeriods.clearPeriodSlot, where)) { /* until none is left */ }
      return;
    }
    waiting.push({ searchType, list, slot, parts });
  };
  const writeHeld = async (searchType: SearchType) => {
    const lists = waiting.filter((one) => one.searchType === searchType);
    const book = { companyWebsiteId, ...scope, searchType, builtAt };
    const places = {
      query: await writeBook(ctx, book, "query", lists.flatMap((one) => one.parts.flatMap((part) => termsOf(one.list, part, "query")))),
      page: await writeBook(ctx, book, "page", lists.flatMap((one) => one.parts.flatMap((part) => termsOf(one.list, part, "page")))),
    };
    const brandWords = target?.brandWords ?? [];
    for (const one of lists) await writeList(searchType, one.list, one.slot, one.parts.map((part) => inBook(one.list, part, places, brandWords)));
    while (await ctx.runMutation(internal.searchConsolePeriodBooks.dropUnusedBooks, { companyWebsiteId, ...scope, searchType })) { /* until none is left */ }
  };
  const writeList = async (searchType: SearchType, list: SearchConsolePeriodList, slot: Slot, parts: StoredPart[]) => {
    const where = { companyWebsiteId, ...scope, searchType, list, period: slot.period, which: slot.which };
    // Swapped in whole (2026-10-05): the new build's parts first, its first part — which makes it the one read —
    // last, then the builds before it cleared a few parts at a time. A screen never reads half a list.
    const toWrite = (parts.length > 0 ? parts : [EMPTY_PART]).map((packed, part) => ({ packed, part }));
    for (const { packed, part } of [...toWrite.slice(1), toWrite[0]]) {
      await ctx.runMutation(internal.searchConsolePeriods.writePeriodPart, {
        companyWebsiteId,
        ...scope,
        searchType,
        list,
        period: slot.period,
        which: slot.which,
        part,
        from: slot.span?.from ?? slot.now.from,
        to: slot.span?.to ?? slot.now.to,
        ...packed,
        builtAt,
      });
      written += 1;
    }
    while (await ctx.runMutation(internal.searchConsolePeriods.clearPeriodSlot, { ...where, before: builtAt })) { /* until none is left */ }
  };
  const write = async (searchType: SearchType, list: SearchConsolePeriodList, slot: Slot, rows: Row[] | null, counts?: Counts, facts?: Facts, longTail?: ReadonlyMap<string, number>) => {
    if (rows === null) return await writeParts(searchType, list, slot, null);
    await writeParts(searchType, list, slot, pack(rows, list === "pair" || list === "competing").map((packed) => ({
      ...packed,
      ...(counts ? {
        counts: packed.keys.map((key) => counts.get(key)?.count ?? 0),
        tops: packed.keys.map((key) => counts.get(key)?.top ?? ""),
      } : {}),
      ...(longTail ? { longTail: packed.keys.map((key) => longTail.get(key) ?? 0) } : {}),
      // Sites' facts, on the periods the screens list (the ones before are read for the change alone). The home country's
      // own pages carry their page type both sides, as Demand by Classification adds each side up by it without classifications.
      ...(facts && list === "countryPage" ? { kinds: packed.keys.map((key) => facts.get(key)?.kind ?? "UNJUDGED") } : facts && slot.which === "NOW" ? {
        kinds: packed.keys.map((key) => facts.get(key)?.kind ?? "UNJUDGED"),
        ...(list === "query" ? { volumes: packed.keys.map((key) => facts.get(key)?.number ?? UNKNOWN) } : {}),
      } : {}),
    })));
  };

  const held = await ctx.runQuery(internal.searchConsoleRollups.typesHeld, { companyWebsiteId, ...scope });
  const types = options.searchType === undefined ? held : held.filter((type) => type === options.searchType);
  const target = await ctx.runQuery(internal.searchConsoleFacts.factsTarget, { companyWebsiteId });
  const { google, chartWeeks, richResultKinds, curvePositions, classified } = await ctx.runQuery(internal.searchConsolePeriods.buildTarget, { companyWebsiteId });
  // Periods reaching past the days kept, the 90 days before and twelve months asked of Google, a week at a time
  // (`searchConsoleLongLists.ts`; keep-less-history-plan.md, part 3). Asked of nobody when
  // the website is not connected, or Google will not answer: the long periods built before then stay.
  const isLong = (slot: Slot) => slot.long && !asNinety(slot);
  // The periods added up from the days kept: those inside the 90 days and the spans before them (SL1).
  const shortSpans = uniqueSpans(slots.filter((slot) => !isLong(slot) && !asNinety(slot) && slot.span).map((slot) => slot.span!));
  // A finished period's long slot, built once its days settled, is kept as it is: never asked of Google again — but by a
  // fresh build, which asks for every one.
  const settledOf = async (searchType: SearchType): Promise<Set<string>> => {
    if (options.fresh) return new Set();
    const finished = slots.filter((slot) => isLong(slot) && slot.span !== null && slot.span.to < newest);
    if (finished.length === 0) return new Set();
    return new Set(await ctx.runQuery(internal.searchConsolePeriods.settledSlots, {
      companyWebsiteId, ...scope, searchType,
      slots: finished.map((slot) => ({ period: slot.period, which: slot.which, from: slot.span!.from, to: slot.span!.to })),
    }));
  };
  let settled = new Set<string>();
  const longSpansOf = (nowOnly = false) => uniqueSpans(slots.filter((slot) => isLong(slot) && slot.span !== null && !settled.has(slotKey(slot)) && (!nowOnly || slot.which === "NOW")).map((slot) => slot.span!));
  const tracked = google && slots.some((slot) => isLong(slot) && slot.span !== null) ? await ctx.runQuery(internal.searchConsoleKeep.trackedSearches, { holdId: companyWebsiteId }) : [];
  // `also`: settled slots asked once more for one list, whose span before it didn't keep then (`missingBefore`).
  // `nowOnly`: the periods, not the spans before them, whose pairs nothing reads once their searches are Google's own.
  const askedOf = async (searchType: SearchType, list: SearchConsoleList, also: ReadonlySet<string> = new Set(), nowOnly = false) => {
    const longSpans = uniqueSpans([...longSpansOf(nowOnly), ...slots.filter((slot) => also.has(slotKey(slot)) && slot.span !== null).map((slot) => slot.span!)]);
    return google && longSpans.length > 0 ? await longListRows(ctx, google, { searchType, list, country }, longSpans, tracked, options.stopAt, options.held, list === "pair" ? options.carry : undefined) : null;
  };
  // A finished long period's span before, settled before its countries' and devices' were kept (18 November 2026): those
  // lists are asked of Google for it once more, one ask a span, and kept; the period's other lists stay as they are. The
  // main home country's own pages (`countryPage`, the same day) are asked so for its settled periods and spans before both.
  const missingBefore = async (searchType: SearchType, list: SearchConsolePeriodList, which: ReadonlyArray<"NOW" | "BEFORE"> = ["BEFORE"]): Promise<Set<string>> => {
    const settledBefore = slots.filter((slot) => which.includes(slot.which) && slot.span !== null && settled.has(slotKey(slot)));
    if (settledBefore.length === 0) return new Set();
    const kept = new Set(await ctx.runQuery(internal.searchConsoleSlotsKept.slotsKept, {
      companyWebsiteId, ...scope, searchType, list,
      slots: settledBefore.map((slot) => ({ period: slot.period, which: slot.which, from: slot.span!.from, to: slot.span!.to })),
    }));
    return new Set(settledBefore.map(slotKey).filter((key) => !kept.has(key)));
  };
  const keysAsked = (asked: Map<string, Row[]> | null, side: "key" | "page") =>
    [...(asked?.values() ?? [])].flatMap((rows) => rows.map((row) => (side === "key" ? row.key : row.page ?? "")));
  // Sites' facts for each keyword and page, looked up once for every kind of result. A page's type alone: its estimated
  // visits went with Real against estimated (2026-11-20, "Yes, remove it"), and were the only reason to read its ranks.
  const known: Record<"query" | "page", Facts> = { query: new Map(), page: new Map() };
  const factsOf = async (kind: "query" | "page", keys: Iterable<string>): Promise<Facts | undefined> => {
    if (!target) return undefined;
    const missing = [...keys].filter((key) => !known[kind].has(key));
    for (const [key, fact] of await factsFor(ctx, target, kind, missing, kind === "page" ? PAGE_TYPE_ONLY : undefined)) known[kind].set(key, fact);
    return known[kind];
  };
  for (const searchType of types) {
    const lists = LISTS_OF[searchType];
    settled = await settledOf(searchType);
    const pageCounts = new Map<string, Counts>();
    // Each page's clicks from long-tail searches, both sides of a period, where its searches were added up (Insights, Freshness).
    const pageLongTail = new Map<string, Map<string, number>>();
    // Each search's own figures from its own lines where they cover the pairs' days; else from its pairs (`searchLinesCover`).
    const fromSearches = !onlyLong && await searchLinesCover(ctx, companyWebsiteId, country, searchType, newest);
    const fanOutSpans = searchType === "web" && country === undefined ? FAN_OUT_PERIODS.map((period) => daysSpan(period, newest, oldest)) : [];
    const chart = { chartWeeks, brandWords: target?.brandWords ?? [], dayLine, dayRowsFrom: firstDayRowKept(newest) };
    // The days kept read once, a day at a time, into every period they count for (SL1). The long periods alone read none.
    const streamed = lists.includes("pair") && !onlyLong ? await streamPairs(ctx, companyWebsiteId, country, searchType, {
      newest, oldest, pairSpans: shortSpans,
      keywordSpans: fromSearches ? [] : fanOutSpans, chart: fromSearches ? null : chart, keywords: !fromSearches,
      // Keyword cannibalisation's Swaps, for the periods every day of which is kept (20 November 2026).
      swapSpans: uniqueSpans(slots.filter((slot) => slot.which === "NOW" && !isLong(slot) && !asNinety(slot) && slot.span).map((slot) => slot.span!)),
    }) : null;
    const searchLines = fromSearches && streamed ? await streamPairs(ctx, companyWebsiteId, country, searchType, { newest, oldest, pairSpans: [], keywordSpans: uniqueSpans([...shortSpans, ...fanOutSpans]), chart }, "query") : null;
    const keywordStream = searchLines ?? streamed;
    const keywordList = searchLines ? "query" as const : "pair" as const;
    const anyPairs = streamed !== null || (lists.includes("pair") && onlyLong && await anyKeptOf(searchType, "pair"));
    // The long periods' searches asked of Google as Google counts them, a week at a time, before the pairs, which may pause.
    const searchesAsked = anyPairs && lists.includes("query") ? await askedOf(searchType, "query") : null;
    const pairsAsked = anyPairs ? await askedOf(searchType, "pair", undefined, searchesAsked !== null) : null;
    const queryFacts = anyPairs ? await factsOf("query", [...(streamed?.keys.texts ?? []), ...(searchLines?.keys.texts ?? []), ...keysAsked(pairsAsked, "key"), ...keysAsked(searchesAsked, "key")]) : undefined;
    // The charts are written by the nightly build alone, never the long periods'.
    const weeks = keywordStream ? keywordStream.weeks() : [];
    // Each finished Google update's two totals, from the days held before tonight's are written, as writing clears the old
    // ones (google-update-lengths-plan-2026-12-19.md). One that fails is tried again tomorrow, weeks before its days go.
    if (!onlyLong) await orLater(companyWebsiteId, "Google update totals for the charts", ctx.runMutation(internal.searchConsoleUpdateChanges.saveChartSpans, { companyWebsiteId, ...scope, searchType }));
    if (!onlyLong) await ctx.runMutation(internal.searchConsolePeriods.writeWeeks, {
      companyWebsiteId,
      ...scope,
      searchType,
      weeks,
      earlyDays: keywordStream ? keywordStream.earlyDays() : [],
      dayLine,
      dayRowsFrom: firstDayRowKept(newest),
      reach: chartReach(newest, chartWeeks),
      builtAt,
    });
    // New and lost's counts by day, from the whole first- and last-seen register (2026-10-04).
    // New and lost is kept for web search, in each home country (search-console-home-countries-plan.md).
    // Kept up as the register is written (`noteRegister`): counted whole only when none is held, or a month on.
    if (searchType === "web" && !onlyLong && await ctx.runQuery(internal.searchConsoleSeenDays.recountDue, { companyWebsiteId, ...scope, searchType, now: builtAt })) {
      await buildSeenDays(ctx, { companyWebsiteId, country, searchType }, builtAt);
    }
    for (const slot of slots) {
      inTime(`Adding up the ${searchType} searches`);
      // A finished period settled and kept: left as it is.
      if (settled.has(slotKey(slot))) continue;
      if (!anyPairs || !slot.span) {
        for (const list of ["pair", "pairByPage", "competing", "query"] as const) await writeParts(searchType, list, slot, null);
        continue;
      }
      if (asNinety(slot)) {
        for (const list of ["pair", "pairByPage", "competing", "query"] as const) await writeParts(searchType, list, slot, []);
        continue;
      }
      // A search's own figures: its own lines, or Google's own for a long period, else its pairs' sums. A long period Google
      // didn't answer stays as built, never half and half; a long span before needs no pairs, its pages read for nothing (5.3).
      const searchRows: Row[] | undefined = isLong(slot) ? (searchesAsked !== null ? rowsFor(searchesAsked, slot.span) : undefined)
        : searchLines ? [...(searchLines.keywords.get(spanKey(slot.span))?.summed() ?? [])] : undefined;
      if (isLong(slot) && searchesAsked !== null && searchRows === undefined) continue;
      const pairs = isLong(slot) ? rowsFor(pairsAsked, slot.span) ?? (slot.which === "BEFORE" && searchRows ? [] : undefined) : streamed?.pairs.get(spanKey(slot.span))?.rows() ?? [];
      // Google not asked, or not answering: the long period built before stays.
      if (pairs === undefined) continue;
      const queries = bySide(pairs, "query");
      const pages = bySide(pairs, "page");
      const queryCounts: Counts = new Map([...queries.values()].map((summed) => [summed.key, { count: summed.count, top: summed.top }]));
      const pagesCounted: Counts = new Map([...pages.values()].map((summed) => [summed.key, { count: summed.count, top: summed.top }]));
      // One keyword's pages and one page's keywords are asked of Google when opened (keep-less-history-plan.md, 5.1):
      // not kept, and the lists kept before cleared.
      await writeParts(searchType, "pair", slot, null);
      await writeParts(searchType, "pairByPage", slot, null);
      // Pages competing: the pairs of keywords two or more pages were shown for, and how many pages Google showed at all.
      if (slot.which === "NOW") {
        const competing = pairs.filter((pair) => (queries.get(pair.key)?.count ?? 0) >= 2);
        // Each page once, a link to one of its sections being part of it (2026-10-04).
        const shown = new Set([...pages.keys()].map(pageWithoutSection)).size;
        // Its positions are never read (`pagesByKeyword`): not kept (keep-less-history-plan.md, 5.2). A link to one of a
        // page's sections folded into the page here, at build, so the screen groups by place (core-data plan §5.2).
        const folded = competing.map((pair) => ({ ...pair, page: pageWithoutSection(pair.page ?? "") }));
        // Keyword cannibalisation's Swaps beside each pair (`withSwaps`): only where every day of the period was read, never part-counted.
        const parts = pack(folded, true).map((packed) => ({ ...packed, positionSums: [], shown }));
        await writeParts(searchType, "competing", slot, !isLong(slot) && streamed ? streamed.withSwaps(slot.span!, parts) : parts);
      } else {
        await writeParts(searchType, "competing", slot, null);
      }
      await write(
        searchType,
        "query",
        slot,
        searchRows
          ? searchRows.map((row) => ({ key: row.key, clicks: row.clicks, impressions: row.impressions, positionSum: row.positionSum }))
          : [...queries.values()].map((summed) => ({ key: summed.key, clicks: summed.clicks, impressions: summed.impressions, positionSum: summed.positionSum })),
        // Each search's page count and top page, on the period the screens list: a period before's are read for nothing (5.3).
        slot.which === "NOW" ? queryCounts : undefined,
        queryFacts,
      );
      pageCounts.set(slotKey(slot), pagesCounted);
      // A long span before has no searches asked of Google for it (`nowOnly`), so nothing to add up: none rather than 0.
      if (searchType === "web" && country === undefined && !(isLong(slot) && slot.which === "BEFORE" && searchesAsked !== null)) pageLongTail.set(slotKey(slot), longTailClicks(pairs));
    }
    // Fan-out's 14 and 28 days (§15, decision 4): web keywords for all countries, no period before.
    if (searchType === "web" && country === undefined && !onlyLong) {
      for (const period of FAN_OUT_PERIODS) {
        const span = daysSpan(period, newest, oldest);
        const rows = keywordStream
          ? [...(keywordStream.keywords.get(spanKey(span))?.summed() ?? [])].map((summed) => ({ key: summed.key, clicks: summed.clicks, impressions: summed.impressions, positionSum: summed.positionSum }))
          : null;
        await write(searchType, "query", { period, which: "NOW", span, now: span, long: false }, rows);
      }
    }
    // Volatility's day (search-console-volatility-plan.md §2.1, V7): the web keywords counted on the newest day and the
    // day before — 10 or more impressions each day (§3) — for all countries and each country kept.
    if (searchType === "web" && !onlyLong) {
      // The newest day Google has filled in, as the page judges it (§3): a half-filled newest day is passed over.
      const days = weeks.filter((week) => week.grain === "DAY");
      const complete = completeDays(days);
      const judged = [...days].reverse().find((week) => complete.has(week.week))?.week ?? newest;
      const now = { from: judged, to: judged };
      for (const which of ["NOW", "BEFORE"] as const) {
        const day = which === "NOW" ? judged : shiftDay(judged, -1);
        const span = { from: day, to: day };
        const rows = keywordStream && day >= oldest
          ? [...(await keywordsOnDay(ctx, companyWebsiteId, country, searchType, keywordStream, newest, day, keywordList)).summed()]
            .filter((summed) => summed.impressions >= VOLATILITY_IMPRESSIONS)
            .map((summed) => ({ key: summed.key, clicks: summed.clicks, impressions: summed.impressions, positionSum: summed.positionSum }))
          : null;
        await write(searchType, "query", { period: VOLATILITY_PERIOD, which, span, now, long: false }, rows);
      }
    }
    // Pages, countries, devices and kinds of search appearance: Google's own totals, one list at a time.
    // A country has no country list of its own: its slots are only emptied.
    let pagesKept = false;
    for (const list of ["page", "country", "device", "appearance"] as const) {
      inTime(`Adding up the ${searchType} ${list} list`);
      const wanted = lists.includes(list) && !(country !== undefined && list === "country");
      // A day at a time into each period, as the pairs (SL1); the pages', countries' and devices' spans before too.
      const keepsBefore = KEEPS_BEFORE.has(list);
      // Rich results' months inside the days kept, added up with the periods (`keepLookMonths`, 20 November 2026).
      const monthSpans = list === "appearance" && !onlyLong ? lookMonthSpans(newest).filter((month) => month.from >= dayLine).map((month) => ({ from: month.from, to: month.to })) : [];
      // The SEO Report's page weeks (7 December 2026): web results, every country, each Monday week the lines cover.
      const weekSpans = list === "page" && searchType === "web" && country === undefined && !onlyLong ? pageWeekSpans(newest) : [];
      // Each finished Google update's days not saved yet (google-update-lengths-plan-2026-12-19.md): the same pages, once each.
      const updateSpans = weekSpans.length > 0 ? await ctx.runQuery(internal.searchConsoleUpdatePages.pageSpansDue, { companyWebsiteId, newest, dayLine }) : [];
      const listSpans = uniqueSpans([...slots.filter((slot) => !isLong(slot) && !asNinety(slot) && slot.span && (slot.which === "NOW" || keepsBefore)).map((slot) => slot.span!), ...monthSpans, ...weekSpans, ...updateSpans]);
      const listed = wanted && !onlyLong ? await streamList(ctx, companyWebsiteId, country, searchType, list, newest, listSpans) : null;
      if (listed && weekSpans.length > 0) await keepReportWeeks(ctx, { companyWebsiteId, newest, dayLine, listed, spans: weekSpans, google, builtAt });
      if (listed && updateSpans.length > 0) await orLater(companyWebsiteId, "Google update totals for pages", savePageSpans(ctx, { companyWebsiteId, dayLine, listed, spans: updateSpans }));
      // Each page's whole months, for Insights (16 December 2026): the months a website lacks asked of Google in a job of their own.
      if (listed && weekSpans.length > 0 && google) await keepPageMonthsOf(ctx, { companyWebsiteId, newest, google, builtAt });
      const anyKept = listed !== null || (wanted && onlyLong && await anyKeptOf(searchType, list));
      if (list === "page") pagesKept = anyKept;
      const missing = anyKept && keepsBefore && list !== "page" ? await missingBefore(searchType, list) : new Set<string>();
      const asked = anyKept ? await askedOf(searchType, list, missing) : null;
      const pageFacts = list === "page" && anyKept ? await factsOf("page", [...(listed?.keys.texts ?? []), ...keysAsked(asked, "key")]) : undefined;
      for (const slot of slots) {
        if (settled.has(slotKey(slot)) && !missing.has(slotKey(slot))) continue;
        // A list whose period before isn't kept: none is written for it (5.3).
        const before = slot.which === "BEFORE" && !keepsBefore;
        const rows = anyKept && slot.span && !before ? (isLong(slot) ? rowsFor(asked, slot.span) : listed?.sums.get(spanKey(slot.span))?.rows() ?? []) : null;
        // Google not asked, or not answering: the long period built before stays.
        if (rows === undefined) continue;
        // Rich results' pages for each kind, counted once here on the periods the screens list.
        const appearancePages = list === "appearance" && rows && slot.span && slot.which === "NOW"
          ? await pagesPerAppearance(ctx, google, searchType, slot.span, country, rows, richResultKinds)
          : null;
        await write(searchType, list, slot, rows, list === "page" ? (slot.which === "NOW" ? pageCounts.get(slotKey(slot)) : undefined) : (appearancePages ?? undefined), pageFacts);
      }
      // Rich results month by month, the last six (20 November 2026): with the nightly build, never the long periods' alone.
      if (list === "appearance" && anyKept && !onlyLong) {
        await keepLookMonths(ctx, { companyWebsiteId, ...scope, searchType }, google, newest, dayLine, (span) => listed?.sums.get(spanKey(span))?.rows() ?? null);
      }
    }
    // The main home country's own pages (18 November 2026, search-console-demand-by-classification-way-2-plan-2026-11-18.md):
    // Demand by Classification's figures follow the country menu, and the pages kept day by day are every country's since
    // 17 November, so each period and its span before is asked of Google with the country's filter on, an ask a span (25,000
    // pages a request), as it was kept before then. Web results, the main country: another country is asked when chosen.
    if (searchType === "web" && country === undefined) {
      inTime("Adding up the home country's pages");
      const missing = pagesKept ? await missingBefore(searchType, "countryPage", ["NOW", "BEFORE"]) : new Set<string>();
      const spans = uniqueSpans(slots.filter((slot) => slot.span !== null && (!settled.has(slotKey(slot)) || missing.has(slotKey(slot)))).map((slot) => slot.span!));
      const asked = pagesKept && google && spans.length > 0 ? await longListRows(ctx, google, { searchType, list: "page", country, inCountry: true }, spans, []) : null;
      // Each page's type, for a website with no Classifications yet: one with them sorts its pages when they're read.
      const facts = asked && !classified ? await factsOf("page", keysAsked(asked, "key")) : undefined;
      for (const slot of slots) {
        if (settled.has(slotKey(slot)) && !missing.has(slotKey(slot))) continue;
        const rows = pagesKept && slot.span ? rowsFor(asked, slot.span) : null;
        // Google not asked, or not answering: the list built before stays.
        if (rows === undefined) continue;
        // Each page's keywords and top one, from this build's pairs (the country's), for Pages' download (18 November 2026). A
        // settled period asked again here has no pairs added up in this build: its download leaves the two columns empty.
        await write(searchType, "countryPage", slot, rows, slot.which === "NOW" ? pageCounts.get(slotKey(slot)) : undefined, facts, pageLongTail.get(slotKey(slot)));
      }
    }
    // Click rate by position on mobile and on desktop (20 November 2026, search-console-breakdowns-plan-2026-11-20.md):
    // nothing kept splits keywords by device, so each period's pairs are asked of Google on each device a week at a time, in
    // a job of its own once this one is done (`keepDeviceCurves`): a year of weeks on two devices ran a settle past its time.
    // A finished period settled before then is asked once, and kept; a period on another's very days is kept once.
    if (anyPairs && google) {
      const wanted = new Map<string, Slot>();
      for (const [list] of DEVICE_CURVES) {
        const missing = await missingBefore(searchType, list, ["NOW"]);
        for (const slot of slots) {
          if (slot.which !== "NOW" || slot.span === null || (settled.has(slotKey(slot)) && !missing.has(slotKey(slot)))) continue;
          if (asNinety(slot)) await writeParts(searchType, list, slot, []);
          else wanted.set(slotKey(slot), slot);
        }
      }
      if (wanted.size > 0) {
        await ctx.scheduler.runAfter(0, internal.searchConsoleBreakdowns.keepDeviceCurves, {
          companyWebsiteId, ...scope, searchType, connectionId: google.connectionId, property: google.property, curvePositions, builtAt,
          slots: [...wanted.values()].map((slot) => ({ period: slot.period, from: slot.span!.from, to: slot.span!.to })),
        });
      }
    }
    await writeHeld(searchType);
  }
  return written;
}

/** Old parts of a ready-made period cleared per step: each up to a few hundred kilobytes, and a step reads at most 16 MB. */
const CLEAR_SLOT_PARTS = 8;

/** A few of a ready-made period's parts removed — every one, or the builds before `before` — true while more are left. */
export const clearPeriodSlot = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    list: periodListValidator,
    period: periodValidator,
    which: v.union(v.literal("NOW"), v.literal("BEFORE")),
    /** Keep the build of this time and any later: the one just written. */
    before: v.optional(v.number()),
  },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const old = await ctx.db
      .query("searchConsolePeriods")
      .withIndex("by_hold_slot_built", (q) => {
        const slot = q.eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", args.searchType)
          .eq("list", args.list).eq("period", args.period).eq("which", args.which);
        return args.before === undefined ? slot : slot.lt("builtAt", args.before);
      })
      .take(CLEAR_SLOT_PARTS);
    for (const part of old) await ctx.db.delete(part._id);
    // Emptied whole: the list names no build any more.
    if (args.before === undefined && old.length < CLEAR_SLOT_PARTS) {
      await forgetListBuild(ctx, { companyWebsiteId: args.companyWebsiteId, country: args.country, searchType: args.searchType, list: args.list, period: args.period as SearchConsolePeriod, which: args.which });
    }
    return old.length === CLEAR_SLOT_PARTS;
  },
});

/** One part of a ready-made period's list, for all countries or one; the first replaces the slot, and an empty first part empties it. */
export const writePeriodPart = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    list: periodListValidator,
    period: periodValidator,
    which: v.union(v.literal("NOW"), v.literal("BEFORE")),
    part: v.number(),
    from: v.string(),
    to: v.string(),
    // Places in the build's book, packed, for the keyword and page lists and Pages competing (§5.1); text for the rest.
    keys: v.union(v.array(v.string()), v.string()),
    pages: v.optional(v.union(v.array(v.string()), v.string())),
    brands: v.optional(v.string()),
    clicks: v.array(v.number()),
    impressions: v.array(v.number()),
    positionSums: v.array(v.number()),
    counts: v.optional(v.array(v.number())),
    tops: v.optional(v.union(v.array(v.string()), v.string())),
    kinds: v.optional(v.array(v.string())),
    volumes: v.optional(v.array(v.number())),
    longTail: v.optional(v.array(v.number())),
    firstKey: v.optional(v.string()),
    shown: v.optional(v.number()),
    builtAt: v.number(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!(await stillKeptReady(ctx, args.companyWebsiteId, args.country))) return null;
    // A held period with nothing in it keeps its first part, empty: held, and no clicks.
    if (args.keys.length === 0 && args.part > 0) return null;
    if (args.part === 0) {
      // The first part, written last, makes this build the one read: the first parts before it go now, their other parts after.
      const firsts = await ctx.db
        .query("searchConsolePeriods")
        .withIndex("by_hold_country_type_list_period", (q) => q
          .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", args.searchType)
          .eq("list", args.list).eq("period", args.period).eq("which", args.which).eq("part", 0))
        .take(FIRST_PARTS_READ);
      for (const old of firsts) if (old.builtAt <= args.builtAt) await ctx.db.delete(old._id);
      // The list is read from this build now: its book stays while it is (`searchConsolePeriodBooks.ts`).
      await noteListBuild(ctx, { companyWebsiteId: args.companyWebsiteId, country: args.country, searchType: args.searchType, list: args.list, period: args.period as SearchConsolePeriod, which: args.which }, args.builtAt);
    }
    // Its numbers packed as text, a few characters each where Convex keeps nine bytes (`packNumbers`), and its
    // page addresses once each in its own book (`bookPages`): a keyword's top page, Pages competing's pages.
    await ctx.db.insert("searchConsolePeriods", { ...args, ...packedColumns(args), ...bookedColumns(args) });
    return null;
  },
});
