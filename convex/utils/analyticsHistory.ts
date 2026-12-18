import { monthStart, weekStart } from "./searchConsolePacks";

/**
 * How Google Analytics' channels are kept over time (docs/plans/active/
 * ga-stored-figures-plan.md SF2, SF2b; Anthony, 2026-10-14: "90 days same as
 * other sections, then weekly then monthly"): a day for 90 days, a week to
 * 12 months, a month to two years, nothing older — the shape keyword
 * positions are kept in (keep-less-history-plan.md, Decision 1). A week or a
 * month holds the sum of its days; a week rolled into its month counts in the
 * month it starts in. Plain code, no Convex, so the collection, the screens'
 * reads and the tests share one rule.
 */

/**
 * Days kept as days, the newest included: 92, so the month before last month is always held a day at a time — on a
 * month's last day it starts 92 days back (calendar-periods-plan.md, the chart explorer's point 3).
 */
export const ANALYTICS_DAYS_KEPT = 92;
/**
 * The website's day totals (`total`) are kept as days for 183 (7 December 2026, "strengthen the pillar it comes
 * from"): the SEO Report draws its last 90 days over the 90 before, day by day. They roll into their weeks after that.
 * The charts still draw the 92 days as days and weeks before them: a week's total adds its days still held to what
 * was rolled into it, and no day is in both (`readDayPoints`).
 */
export const TOTAL_DAYS_KEPT = 183;
/**
 * Days a page tracked in Search Console keeps as days, the newest included (Anthony, 15 December 2026: every chart with
 * a Compare with menu offers "the same dates last year", and "it will be every page but today its tracked pages
 * only"). The furthest a year back is drawn day by day is Last 6 months': its 184 days at most, the year before them,
 * and a leap day, 184 + 365 + 1 = 550. A tracked page's older days roll into their months, as every page's do past a
 * year (`trackedDayFloor`).
 */
export const TRACKED_PAGE_DAYS_KEPT = 550;
/** Days back to which the past is kept by week: a year. */
export const WEEKS_REACH_DAYS = 365;
/** Days back to which anything is kept: two years. */
export const HISTORY_REACH_DAYS = 730;

export type Grain = "day" | "week" | "month";

const DAY_MS = 86_400_000;
const time = (day: string) => Date.parse(`${day}T00:00:00Z`);
const shift = (day: string, days: number) => new Date(time(day) + days * DAY_MS).toISOString().slice(0, 10);

/**
 * Where each grain begins, with `newest` the newest day held: the first day
 * kept as a day, the first week kept as a week (a Monday), the first month
 * kept at all.
 */
export function historyFloors(newest: string): { day: string; week: string; month: string } {
  return {
    day: shift(newest, -(ANALYTICS_DAYS_KEPT - 1)),
    week: weekStart(shift(newest, -(WEEKS_REACH_DAYS - 1))),
    month: monthStart(shift(newest, -(HISTORY_REACH_DAYS - 1))),
  };
}

/** The first day a page tracked in Search Console keeps as a day: 550 days back (`TRACKED_PAGE_DAYS_KEPT`). */
export function trackedDayFloor(newest: string): string {
  return shift(newest, -(TRACKED_PAGE_DAYS_KEPT - 1));
}

/** The first day a list keeps as a day: 183 days back for the day totals, 92 for every other list. */
export function dayFloorOf(list: string, newest: string): string {
  return list === "total" ? shift(newest, -(TOTAL_DAYS_KEPT - 1)) : historyFloors(newest).day;
}

/**
 * The record a day's figures live in: the day itself, its week, its month — or none, past two years. `daysFrom` is
 * the first day kept as a day: the 92 days' first unless given, a tracked page's 550 days' (`trackedDayFloor`), whose
 * older days go to their months, the year's weeks being all inside its days.
 */
export function homeOf(day: string, newest: string, daysFrom?: string): { grain: Grain; start: string } | null {
  const floors = historyFloors(newest);
  if (day >= (daysFrom ?? floors.day)) return { grain: "day", start: day };
  if (day >= floors.week) return { grain: "week", start: weekStart(day) };
  if (day >= floors.month) return { grain: "month", start: monthStart(day) };
  return null;
}

/** The month a week rolls into: the one it starts in. */
export function monthOfWeek(start: string): string {
  return monthStart(start);
}

/** The last day of a week or month starting on `start`. */
export function grainEnd(grain: Grain, start: string): string {
  if (grain === "day") return start;
  if (grain === "week") return shift(start, 6);
  return shift(monthStart(shift(start, 31)), -1);
}

/**
 * The points a chart over `from` to `to` draws, each at the finest grain kept
 * for its date (SF2b): days where days are kept, then weeks, then months. A
 * point's `end` is cut where the next grain begins, so no day is drawn twice;
 * a week or month only partly inside the dates is drawn when most of it is.
 * `daysFrom` is the first day held as a day: the 92 days' first unless given,
 * further back for a tracked page whose days are filled (`analyticsDaysFrom`).
 */
export function pointsBetween(from: string, to: string, newest: string, daysFrom?: string): Array<{ grain: Grain; start: string; end: string }> {
  const floors = historyFloors(newest);
  const dayFloor = daysFrom ?? floors.day;
  const out: Array<{ grain: Grain; start: string; end: string }> = [];
  const seen = new Set<string>();
  for (let day = from; day <= to; day = shift(day, 1)) {
    const home = homeOf(day, newest, dayFloor);
    if (!home) continue;
    const key = `${home.grain}|${home.start}`;
    if (seen.has(key)) continue;
    seen.add(key);
    // A month is cut where the weeks begin, or the days where they begin first (a tracked page's, before any week).
    const next = home.grain === "week" ? dayFloor : home.grain === "month" ? (dayFloor < floors.week ? dayFloor : floors.week) : null;
    const whole = grainEnd(home.grain, home.start);
    const end = next !== null && whole >= next ? shift(next, -1) : whole;
    // A coarse point mostly before the dates is the span before's, not these dates'.
    if (home.start < from && time(end) - time(from) < time(from) - time(home.start)) continue;
    // Nor one with more days past their end than inside: the next span keeps it, by the line above. The week of 8 December 2025
    // was drawn in the last 12 months and in the 12 months before them (18 December 2026). Split evenly, it stays here.
    if (end > to && home.start >= from && time(end) - time(to) > time(to) - time(home.start) + DAY_MS) continue;
    out.push({ grain: home.grain, start: home.start, end });
  }
  return out;
}

/** The days a point stands for: a day's 1, a week's 7 or fewer where it is cut. */
export function daysIn(point: { start: string; end: string }): number {
  return Math.round((time(point.end) - time(point.start)) / DAY_MS) + 1;
}

/**
 * A day, week or month record's device for a home country (ga-stored-figures-plan.md
 * SF7): the device alone for the main home country (`mobile`, or empty for
 * every device), and `mobile|fra` for another, so each country's records sit
 * beside the main one's and roll up the same way.
 */
export function dayDevice(device: string, country = ""): string {
  return country ? `${device}|${country}` : device;
}

/** The home country a record's device names: empty for the main one. */
export function countryOfDayDevice(key: string): string {
  const at = key.indexOf("|");
  return at < 0 ? "" : key.slice(at + 1);
}
