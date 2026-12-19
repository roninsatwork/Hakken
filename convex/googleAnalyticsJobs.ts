import type { Doc } from "./_generated/dataModel";
import { shiftDay } from "./searchConsoleDays";
import { ANALYTICS_DAYS_KEPT as DAYS_KEPT } from "./utils/analyticsHistory";
import { VISITOR_LISTS, slotKey } from "./googleAnalyticsLists";
import { SERIES_PERIOD, type AnalyticsList, type AnalyticsPeriod, type AnalyticsWhich, customRangeOf } from "./googleAnalyticsSchema";
import { CALENDAR_PERIODS, DAILY_PERIODS, customSpans, isRunning, periodSpan, spanBefore, spanYearBefore, type CalendarPeriod , isCalendarPeriod } from "./utils/calendarPeriods";

/**
 * What a website's Google Analytics run asks, and for which dates — plain
 * workings from what is held, read by the run, its steps and the screens
 * (google-analytics-plan.md §4; moved out of `googleAnalyticsCollect.ts`,
 * which names them as before, to keep it under the module ceiling).
 */

/** The days fetched again each run while Google's figures settle (24 to 48 hours, §2.5): the newest and the two before. */
export const REFETCH_DAYS = 3;

/** The days a website's first collection fetched before 92 were kept (calendar-periods-plan.md). */
const FIRST_DAYS = 90;

/** The weekly periods are asked again once this old. */
const WEEK_MS = 6.5 * 24 * 60 * 60 * 1000;

/** A ready-made list's name, as every reader of the lists names it (`googleAnalyticsLists.ts`). */
export { slotKey };

/** The newest whole day in the property's own time zone (§2.5): yesterday there. */
export function newestWholeDayIn(now: number, timeZone: string): string {
  let today: string;
  try {
    today = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date(now));
  } catch {
    today = new Date(now).toISOString().slice(0, 10);
  }
  return shiftDay(today, -1);
}

/**
 * The days a run fetches: every day after the newest held, up to the newest
 * whole day, and the two before the first of them again while they settle —
 * so a day a run missed is caught by the next. With none held yet (or a first
 * collection that stopped part-way), the 92 days kept.
 */
export function analyticsWindow(newestDay: string | undefined, oldestDay: string | undefined, top: string): { from: string; top: string } {
  const oldest = shiftDay(top, -(DAYS_KEPT - 1));
  // A website holding the 90 days it was first fetched counts as collected: the two more now kept fill in by themselves
  // as the days roll on, rather than every website fetching its days again the night they went from 90 to 92.
  const collected = shiftDay(top, -(FIRST_DAYS - 1));
  if (!newestDay || (oldestDay !== undefined && oldestDay > collected)) return { from: oldest, top };
  const firstNew = shiftDay(newestDay, 1) < top ? shiftDay(newestDay, 1) : top;
  const from = shiftDay(firstNew, -(REFETCH_DAYS - 1));
  return { from: from > oldest ? from : oldest, top };
}

/**
 * A ready-made list's dates (calendar-periods-plan.md, phase 6): the calendar period on the property's own day — its
 * newest whole day `top` is yesterday there — the span it is set against (`BEFORE`: the period before, or its same
 * days for one still going), or the same period a year before (`YEAR`). The 12 months a day (`SERIES_PERIOD`) end on
 * the newest day, and their year before is the 365 days before them, sharing none (Insights reads it, option C). Null
 * while Google has sent none of the period: This week on a Monday, This month on the 1st.
 */
export function periodRange(period: AnalyticsPeriod, which: AnalyticsWhich, top: string): { from: string; to: string } | null {
  if (period === SERIES_PERIOD) {
    const to = which === "NOW" ? top : shiftDay(top, -365);
    return { from: shiftDay(to, -364), to };
  }
  const custom = customRangeOf(period);
  if (custom) {
    // Custom dates, cut at the newest whole day; the same number of days before them; no year before.
    const to = custom.to < top ? custom.to : top;
    if (custom.from > to) return null;
    const span = customSpans(custom.from, to);
    return which === "NOW" ? { from: custom.from, to } : which === "BEFORE" ? { from: span.before.from, to: span.before.to } : null;
  }
  if (!isCalendarPeriod(period)) return null;
  const span = periodSpan(period, shiftDay(top, 1), top);
  if (!span) return null;
  const range = which === "NOW" ? span : which === "BEFORE" ? spanBefore(period, span) : spanYearBefore(period, span);
  return range ? { from: range.from, to: range.to } : null;
}

/** The periods still going, asked every run (Anthony, 2026-10-14: "I want everything once a day"). */
const RUNNING: readonly CalendarPeriod[] = CALENDAR_PERIODS.filter(isRunning);
/** The finished periods: asked once they end, again once Google's figures settle, once more a week on, then kept. */
export const FINISHED: readonly CalendarPeriod[] = CALENDAR_PERIODS.filter((period) => !isRunning(period));
/** The spans each period is asked with: itself and its span before; the 12 months' span before is already the year before, so no period asks a third. */
function whichOf(_period: CalendarPeriod): readonly AnalyticsWhich[] {
  return ["NOW", "BEFORE"];
}
/** Days Google's figures take to settle after a period ends (§2.5): it is asked again once this many have passed. */
const SETTLE_DAYS = 2;

/**
 * Days after a period ends when it is asked one last time (search-console-and-analytics-data-plan-2026-11-21.md, fix 3):
 * Google goes on sorting adverts' visits into channels for some days after its figures first settle. October 2026, asked
 * on 3 November and never again, had Channels up to 1% out three weeks later, and the eye said Cross-network lost 1,917
 * visits where Google by then said 1,792.
 */
const FINAL_DAYS = 7;

/** A finished period's record: asked settled (two days on), and asked the last time (a week on). */
type Fetched = { key: string; from: string; settled: boolean; final?: boolean };

/** A finished period's record on the connection: the main home country's bare, another's `lastMonth|fra`. */
export function fetchedKey(period: CalendarPeriod, country?: string): string {
  return country ? `${period}|${country}` : period;
}

/**
 * The website's people and views by the day of the week and the hour, for Live's usual half hour at this time of the week
 * (live-new-page-plan-2026-11-06.md, question 1): last month's, for the main home country. It's recorded on the connection and
 * asked as a finished period is, so it costs two asks when a month ends and two when its figures settle, and a website that
 * has none yet gets it on its next run. Since 2026-11-11 it's also one of `PAGE_LISTS`, asked for every period like the rest,
 * for "When people convert"'s Visits (Anthony, 2026-11-01: "visits is just visits"); this record only fills last month
 * for a website that has none yet, never a second ask of it.
 */
const HOURS_PERIOD = "lastMonth" satisfies CalendarPeriod;
export const HOURS_DUE = `${HOURS_PERIOD}|hours`;

/**
 * A period's event funnels on the connection's record (Anthony, 18 December 2026: "move to overnight"): apart from its lists, so a
 * website whose last month was fetched before funnels were collected at night still gets them on its next run.
 */
export function funnelsKey(period: CalendarPeriod, country?: string): string {
  return country ? `${period}|funnels|${country}` : `${period}|funnels`;
}
/** Whether a record is a period's funnels: they go when what counts changes, as "converted after it" then means something else. */
export const isFunnelsKey = (key: string) => key.split("|")[1] === "funnels";
/** The periods whose funnels a run asks: those of every day, the long ones with the weekly lists or when they have none, and a finished one due. One Google has sent none of yet isn't. */
export function funnelPeriods(weekly: boolean, finished: readonly string[], top: string, country?: string): CalendarPeriod[] {
  return CALENDAR_PERIODS.filter((period) => periodRange(period, "NOW", top) !== null
    && (DAILY_PERIODS.includes(period) || (weekly && RUNNING.includes(period)) || finished.includes(funnelsKey(period, country))));
}

/**
 * The finished periods a run asks (calendar-periods-plan.md, phase 6), each home country's, as `fetchedKey`s: one not
 * fetched since it ended, or fetched before Google's figures settled once they have. Worked out as the run's days
 * finish, and carried through its steps so every step asks the same lists.
 */
export function finishedDue(fetched: ReadonlyArray<Fetched>, top: string, others: readonly string[] = []): string[] {
  const due: string[] = [];
  // Due when never asked since it ended, asked before Google's figures settled once they have, or not yet asked a week on.
  const isDue = (held: Fetched | undefined, range: { from: string; to: string }) => !held || held.from !== range.from
    || (!held.settled && top >= shiftDay(range.to, SETTLE_DAYS))
    || (!held.final && top >= shiftDay(range.to, FINAL_DAYS));
  for (const country of [undefined, ...others]) {
    for (const period of FINISHED) {
      const range = periodRange(period, "NOW", top);
      if (!range) continue;
      if (isDue(fetched.find((entry) => entry.key === fetchedKey(period, country)), range)) due.push(fetchedKey(period, country));
      if (isDue(fetched.find((entry) => entry.key === funnelsKey(period, country)), range)) due.push(funnelsKey(period, country));
    }
    // The long periods' funnels come with the weekly lists, and once on the next run for a website that has none.
    for (const period of RUNNING) {
      if (!DAILY_PERIODS.includes(period) && !fetched.some((entry) => entry.key === funnelsKey(period, country))) due.push(funnelsKey(period, country));
    }
  }
  const hours = periodRange(HOURS_PERIOD, "NOW", top);
  if (hours && isDue(fetched.find((entry) => entry.key === HOURS_DUE), hours)) due.push(HOURS_DUE);
  return due;
}

/** The finished periods' records once a whole run fetched those due: each marked settled when Google's figures were. */
export function fetchedAfter(fetched: ReadonlyArray<Fetched>, due: readonly string[], top: string): Fetched[] {
  const out = fetched.filter((entry) => !due.includes(entry.key));
  for (const key of due) {
    const period = key.split("|")[0] as CalendarPeriod;
    const range = periodRange(period, "NOW", top);
    if (range) out.push({ key, from: range.from, settled: top >= shiftDay(range.to, SETTLE_DAYS), final: top >= shiftDay(range.to, FINAL_DAYS) });
  }
  return out;
}

/**
 * The finished periods' records without those holding a day Google sent late (`googleAnalyticsLateDays.ts`), or set against
 * one: they were fetched without it, so they're due again.
 */
export function fetchedWithout(fetched: ReadonlyArray<Fetched>, late: ReadonlyArray<{ from: string; to: string }>, top: string): Fetched[] {
  return fetched.filter((entry) => {
    const period = entry.key.split("|")[0] as CalendarPeriod;
    return !(["NOW", "BEFORE"] as const).some((which) => {
      const range = periodRange(period, which, top);
      return range !== null && late.some((span) => span.from <= range.to && span.to >= range.from);
    });
  });
}

/**
 * Insights' 12 months (calendar-periods-plan.md, phase 6, option C, Anthony 2026-10-21: "Yes if it's optimised for
 * speed and storage"): the lists Insights reads for a whole year, asked of Google as the last 12 months — people
 * can't be added up across days — for the main home country, every device only, now and a year before. Each is one
 * list, replaced each night, never kept by device or period.
 */
export const INSIGHTS_YEAR_LISTS: readonly AnalyticsList[] = ["total", "channel", "firstChannel", "landing", "landingChannel", "event", "visitorType"];

/** Insights' 12-month asks: asked after every other list, so a run going when they were added asks its other lists in their places. */
export function insightsYearJobs(): PeriodJob[] {
  return INSIGHTS_YEAR_LISTS.flatMap((list) => (["NOW", "YEAR"] as const).map((which) => ({ list, period: SERIES_PERIOD, which })));
}

/** A ready-made list to ask: for the main home country, or — `country`, its code — for another home country (§18.6.1). */
export type PeriodJob = { list: AnalyticsList; period: AnalyticsPeriod; which: AnalyticsWhich; country?: string };

/**
 * All pages before landing pages: a landing page finds its address, slash and
 * all, already numbered (`numberPages`). Every event beside them (§18.6.5),
 * the campaigns and the words their links carry, and Visitors' lists (§18.6.6).
 */
export const PAGE_LISTS: readonly AnalyticsList[] = [
  "total", "channel", "page", "landing", "event",
  // When people convert (conversions-and-agents-build-plan-2026-10-30.md, phase 3): the counted events by weekday and hour.
  "eventHour",
  // And every visit by weekday and hour, for its Visits (Anthony, 2026-11-01), the same list Live's usual reads.
  "totalHour",
  "campaign", "adKeyword", ...VISITOR_LISTS,
  // Insights' two (insights-analyst-plan.md I35, §8): the channel that first brought each person, and each landing page by channel.
  "firstChannel", "landingChannel",
  // AI assistants' landing pages, whichever channel Google filed them under (ga-channel-pages-plan.md CH13).
  "landingAssistant",
];

/** A shop's own list (§18.6.6): each product, with the span before. */
const SHOP_LISTS: readonly AnalyticsList[] = ["product"];

/**
 * The ready-made lists a run asks for (calendar-periods-plan.md, phase 6): each period still going, with its span
 * before — This Week, Last 2 weeks and This Month every run (`DAILY_PERIODS`), the longer rolling periods with the
 * weekly lists; and each finished period due (`finishedDue`). A period Google has
 * sent none of yet is not asked. Every chart reads what is kept a day, a week and a month (ga-stored-figures-plan.md
 * SF12), each home country's; the main one's 12 months a day stays a list of its own, every device, for Insights'
 * months and profile changes.
 */
export function dueJobs(
  connection: Pick<Doc<"googleAnalyticsConnections">, "weeklyPeriodsAt" | "shop">,
  now: number,
  others: readonly string[] = [],
  top?: string,
  finished: readonly string[] = [],
): PeriodJob[] {
  const jobs: PeriodJob[] = [];
  const weekly = connection.weeklyPeriodsAt === undefined || now - connection.weeklyPeriodsAt >= WEEK_MS;
  // A shop's products beside the rest (§18.6.6): never asked of a website that sells nothing.
  const lists = connection.shop ? [...PAGE_LISTS, ...SHOP_LISTS] : PAGE_LISTS;
  for (const country of [undefined, ...others]) {
    const of = country ? { country } : {};
    const periods = [
      ...RUNNING.filter((period) => weekly || DAILY_PERIODS.includes(period)),
      ...FINISHED.filter((period) => finished.includes(fetchedKey(period, country))),
    ];
    for (const period of periods) {
      // Google has sent none of it yet: nothing to ask.
      if (top !== undefined && !periodRange(period, "NOW", top)) continue;
      for (const which of whichOf(period)) {
        if (top !== undefined && !periodRange(period, which, top)) continue;
        for (const list of lists) jobs.push({ list, period, which, ...of });
      }
    }
    if (weekly && !country) jobs.push({ list: "series", period: SERIES_PERIOD, which: "NOW" });
  }
  // Already asked with last month's other lists when that month is due: asked again only for a website that has none yet.
  const hoursAsked = jobs.some((job) => job.list === "totalHour" && job.period === HOURS_PERIOD && job.which === "NOW" && !job.country);
  if (finished.includes(HOURS_DUE) && !hoursAsked) jobs.push({ list: "totalHour", period: HOURS_PERIOD, which: "NOW" });
  return jobs;
}
