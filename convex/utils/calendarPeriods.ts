import { v } from "convex/values";
import { shiftDay } from "./insightFacts";
import { monthStart, stepEnd, stepStart, weekStart, type ChartStep } from "./searchConsolePacks";

/**
 * The periods every date menu offers (docs/plans/active/sees-header-and-rolling-dates-plan.md, part two; Anthony,
 * 2026-10-29: "I genuinely want to see the last 3 months … the last 6 months of data in a graph … the last year"),
 * the one rule for their days, what each is set against, and the step a chart draws them in. Pure, so the screens,
 * the collectors and their tests share it.
 *
 * - Weeks run Monday to Sunday; months are calendar ones; "today" is the UK's date (calendar-periods-plan.md, rule 1).
 * - A week or month runs from its first day to the newest day its source holds, never past its own end (rules 2 and 3).
 * - **A rolling period** — Last 2 weeks, or Last 3, 6 or 12 months — runs back from the newest day its source holds, the
 *   same number of days or whole months: with 28 October held, Last 2 weeks is 15 to 28 October and Last 3 months is
 *   29 July to 28 October. It is always whole, and set against the same length straight before it.
 * - A whole period is set against the whole period before; one still going — or one its source hasn't sent all of
 *   yet — against the same dates of the period before, cut at its end (rule 4: "same days").
 *
 * The quarters and This year left the menu on 2026-10-29 (Anthony: "what was built was the financial quarter. Which
 * is what I never asked for"); the rows prepared for them were deleted the same day on his word, and the names went
 * from the type and the validator with them.
 *
 * Last 2 weeks came in on 2026-12-06 (Anthony: "this is the last 14 days from today"), after Last week, set against
 * the 14 days before it.
 */

/** The menu's periods, in its order. */
export const CALENDAR_PERIODS = ["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth", "last3Months", "last6Months", "last12Months"] as const;
export type MenuPeriod = (typeof CALENDAR_PERIODS)[number];
/** The same list by its older name, which most of the code reads. */
export type CalendarPeriod = MenuPeriod;

export const calendarPeriodValidator = v.union(
  v.literal("thisWeek"),
  v.literal("lastWeek"),
  v.literal("last2Weeks"),
  v.literal("thisMonth"),
  v.literal("lastMonth"),
  v.literal("last3Months"),
  v.literal("last6Months"),
  v.literal("last12Months"),
);

/**
 * The whole month a screen opens on when its source has sent nothing of this month yet (rule 6: whole, final and
 * comparable), and the period the nightly runs and Ask Hakken's tools take as the usual one. Every Dates menu opened
 * on it until 17 December 2026; now each opens on This month once its source has sent a day of it (`openingPeriod`).
 */
export const OPENING_PERIOD: MenuPeriod = "lastMonth";

/** The periods set against the same period a year before as well (rule 5, narrowed 2026-10-29): Last 12 months, whose year before is the 12 months before it. */
export const YEAR_BEFORE_PERIODS: readonly CalendarPeriod[] = ["last12Months"];

/**
 * The periods Google Analytics asks Google for every run: the ones that move each day and are short enough to go
 * stale in a week. The longer rolling periods are asked with the weekly lists (`googleAnalyticsJobs.ts`).
 */
export const DAILY_PERIODS: readonly CalendarPeriod[] = ["thisWeek", "last2Weeks", "thisMonth"];

/**
 * The periods whose span before is drawn day for day beside them on a chart: the weeks, 2 weeks and months, whose
 * span before is among the days kept ("only keep the second line for another 30 days or below").
 */
export const DAY_BEFORE_PERIODS: ReadonlySet<string> = new Set(["thisWeek", "lastWeek", "last2Weeks", "thisMonth", "lastMonth"]);

/** A value the menu offers today. */
export function isCalendarPeriod(value: unknown): value is MenuPeriod {
  return typeof value === "string" && (CALENDAR_PERIODS as readonly string[]).includes(value);
}

/** How many days a rolling period of days reaches back: 14 for Last 2 weeks; 0 for any other period. */
export function daysOf(period: CalendarPeriod): number {
  return period === "last2Weeks" ? 14 : 0;
}

/** How many months a rolling period reaches back: 3, 6 or 12; 0 for any other period, which callers rule out first (`unitOf`). */
export function monthsOf(period: CalendarPeriod): number {
  if (period === "last3Months") return 3;
  if (period === "last6Months") return 6;
  if (period === "last12Months") return 12;
  return 0;
}

/** A rolling period: the last so many days or whole months, back from the newest day held. */
export const isRolling = (period: CalendarPeriod) => daysOf(period) > 0 || monthsOf(period) > 0;

/** A calendar week or month, or a rolling period of so many days or so many months. */
export type PeriodUnit = "week" | "month" | "days" | "months";

export function unitOf(period: CalendarPeriod): PeriodUnit {
  if (period === "thisWeek" || period === "lastWeek") return "week";
  if (period === "thisMonth" || period === "lastMonth") return "month";
  return daysOf(period) > 0 ? "days" : "months";
}

/**
 * Whether the period moves with the days: This Week, This Month and the rolling periods, which run to the newest
 * day held and so change every day (asked every run); a Last week or Last month is fixed once it ends.
 */
export const isRunning = (period: CalendarPeriod) => period.startsWith("this") || isRolling(period);

/** The step a chart draws a period in (rule 8): days for weeks, 2 weeks and months, weeks for 3 and 6 months, months for 12 months. */
export function stepOf(period: CalendarPeriod): ChartStep {
  const unit = unitOf(period);
  if (unit === "months") return monthsOf(period) >= 12 ? "month" : "week";
  return "day";
}

/**
 * The step a span of so many days is drawn in, for custom dates by the same rule: up to six weeks by the day, up to
 * about seven months by the week, longer by the month.
 */
export function stepForDays(days: number): ChartStep {
  return days <= 45 ? "day" : days <= 215 ? "week" : "month";
}

const ukDate = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/London", year: "numeric", month: "2-digit", day: "2-digit" });

/** A moment's date in the UK, `YYYY-MM-DD` (rule 1: weeks and months turn at UK midnight). */
export function ukDay(at: number = Date.now()): string {
  return ukDate.format(at);
}

/** A day moved by whole months, its day of the month kept, or the month's last day where the month is shorter. */
export function shiftMonths(day: string, months: number): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7)) - 1 + months;
  const first = new Date(Date.UTC(year, month, 1));
  const length = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(Number(day.slice(8, 10)), length));
  return first.toISOString().slice(0, 10);
}

/** A calendar unit: a week from Monday, or a month from the 1st. */
type CalendarUnit = Exclude<PeriodUnit, "days" | "months">;

/** A day moved back or forward by whole units: seven days a week, else months with the day kept or cut. */
function shiftUnits(day: string, unit: CalendarUnit, by: number): string {
  return unit === "week" ? shiftDay(day, 7 * by) : shiftMonths(day, by);
}

/** The first day of the unit a day falls in. */
function unitStart(day: string, unit: CalendarUnit): string {
  return unit === "week" ? weekStart(day) : monthStart(day);
}

/** The whole unit starting on `start`: its first and last days. */
function wholeUnit(start: string, unit: CalendarUnit): { from: string; to: string } {
  return { from: start, to: shiftDay(shiftUnits(start, unit, 1), -1) };
}

/**
 * The rolling period ending on `to`: so many days back, `to` the last of them (Last 2 weeks on 6 December is 23
 * November to 6 December), or so many whole months, from the day after the same day of the month so many months back.
 */
function rollingTo(to: string, period: CalendarPeriod): { from: string; to: string } {
  const days = daysOf(period);
  if (days > 0) return { from: shiftDay(to, -(days - 1)), to };
  return { from: shiftDay(shiftMonths(to, -monthsOf(period)), 1), to };
}

/** The period's whole days on the UK day `today`, whatever its source holds; a rolling period's end on today itself. */
export function periodBounds(period: CalendarPeriod, today: string): { from: string; to: string } {
  if (isRolling(period)) return rollingTo(today, period);
  const unit = unitOf(period) as CalendarUnit;
  const current = unitStart(today, unit);
  return wholeUnit(isRunning(period) ? current : shiftUnits(current, unit, -1), unit);
}

/**
 * What a website's Dates menu opens on, in every section: This month once the section's source has sent a day of it
 * (`newestDay`). Search Console's screens opened so first (Anthony, 17 December 2026: "i tjnk we need to degalt search
 * comsole data range to this month across all teh pages ... i am finding myself lookign more at this month than last
 * moth"), then every screen the same day ("we need this compontent to degault to this month everywhere").
 *
 * On a month's first days, before the source has sent any of it, This month would open empty, so it opens on Last
 * month. A website holding nothing of last month either (its first day held after last month ended) opens on This
 * month (agreed 2026-10-20). With nothing held at all, Last month, which says so.
 */
export function openingPeriod(newestDay: string | null | undefined, heldFrom: string | null | undefined, today: string): MenuPeriod {
  if (newestDay && newestDay >= periodBounds("thisMonth", today).from) return "thisMonth";
  if (heldFrom && heldFrom > periodBounds(OPENING_PERIOD, today).to) return "thisMonth";
  return OPENING_PERIOD;
}

/**
 * What a screen with no one source opens on (the Dashboard, Insights, Settings, Governance): This month, except on its
 * 1st, before any source has sent a day of it, when Last month. Google Analytics sends yesterday by the morning.
 */
export function openingOn(today: string): MenuPeriod {
  return today.endsWith("-01") ? OPENING_PERIOD : "thisMonth";
}

/**
 * The days of a period, or of the span before one: inclusive `from` and `to`, and whether they are the whole period
 * (false for one still going, and for one whose last days its source hasn't sent yet; always true for a rolling one).
 */
export type PeriodSpan = { from: string; to: string; whole: boolean };

/**
 * The days of the period a source holds: from its first day to the source's newest day, never past its end. A
 * rolling period runs back from the newest day itself (or today, where the source is ahead of it). Null when the
 * source holds none of it yet — This Week on a Monday, when Google's newest day is the Saturday before (rule 9).
 */
export function periodSpan(period: CalendarPeriod, today: string, newest: string): PeriodSpan | null {
  if (isRolling(period)) return { ...rollingTo(newest < today ? newest : today, period), whole: true };
  const bounds = periodBounds(period, today);
  const to = newest < bounds.to ? newest : bounds.to;
  if (to < bounds.from) return null;
  return { from: bounds.from, to, whole: to === bounds.to };
}

/**
 * The span `units` whole units before (1 the period before): the whole one for a whole period, the same dates of it
 * — cut at its end — for one in part (This Month on 31 October: 1–30 September).
 */
function spanBack(span: PeriodSpan, unit: CalendarUnit, units: number): PeriodSpan {
  const from = shiftUnits(span.from, unit, -units);
  if (span.whole) return { ...wholeUnit(from, unit), whole: true };
  const end = wholeUnit(from, unit).to;
  const to = shiftUnits(span.to, unit, -units);
  return { from, to: to < end ? to : end, whole: false };
}

/**
 * The same length straight before a rolling span: the 14 days before 23 November to 6 December are 9 to 22 November;
 * the 3 months before 29 July to 28 October are 29 April to 28 July.
 */
function rollingBefore(span: PeriodSpan, period: CalendarPeriod): PeriodSpan {
  const days = daysOf(period);
  const from = days > 0 ? shiftDay(span.from, -days) : shiftMonths(span.from, -monthsOf(period));
  return { from, to: shiftDay(span.from, -1), whole: true };
}

/** What a period is set against (rule 4): the period before, whole or the same dates; a rolling period, the same length before. */
export function spanBefore(period: CalendarPeriod, span: PeriodSpan): PeriodSpan {
  if (isRolling(period)) return rollingBefore(span, period);
  return spanBack(span, unitOf(period) as CalendarUnit, 1);
}

/**
 * The same period a year before (rule 5): Last 12 months against the 12 months before it (the same as its span
 * before). Null for weeks, 2 weeks, months, and 3 or 6 months, which have none.
 */
export function spanYearBefore(period: CalendarPeriod, span: PeriodSpan): PeriodSpan | null {
  return YEAR_BEFORE_PERIODS.includes(period) ? rollingBefore(span, "last12Months") : null;
}

/**
 * The same dates last year, for Compare with on every chart (Anthony, 15 December 2026: "if a chart has a comparison
 * it needs the same period last year"). A week, Last week and Last 2 weeks go back 52 weeks, so the weekdays match
 * (7–13 December 2026 against 8–14 December 2025). A month goes back to the same month, the same days of it while it's
 * still going (1–14 December 2025 for This month on 15 December 2026). Last 3 and 6 months go back to the same dates.
 * Last 12 months is set against the 12 months before.
 */
export function sameDatesYearBefore(period: CalendarPeriod, span: PeriodSpan): PeriodSpan {
  const unit = unitOf(period);
  if (unit === "week" || unit === "days") return { from: shiftDay(span.from, -364), to: shiftDay(span.to, -364), whole: span.whole };
  if (unit === "month") return spanBack(span, "month", 12);
  if (period === "last12Months") return rollingBefore(span, period);
  return { from: shiftMonths(span.from, -12), to: shiftMonths(span.to, -12), whole: true };
}

/** The days of custom dates, and the same number of days straight before them (part two, rule 4). */
export function customSpans(from: string, to: string): { span: PeriodSpan; before: PeriodSpan; step: ChartStep } {
  const days = Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1;
  return {
    span: { from, to, whole: true },
    before: { from: shiftDay(from, -days), to: shiftDay(from, -1), whole: true },
    step: stepForDays(days),
  };
}

/**
 * The steps a span is drawn in: each step's first day (`key`: the day, its week's Monday, or the 1st) and the span's
 * days within it, so a week or month the span cuts — the newest, still going — says it is a part of one.
 */
export function stepsOf(span: { from: string; to: string }, step: ChartStep): Array<{ key: string; from: string; to: string }> {
  const out: Array<{ key: string; from: string; to: string }> = [];
  for (let key = stepStart(span.from, step); key <= span.to; key = shiftDay(stepEnd(key, step), 1)) {
    const end = stepEnd(key, step);
    out.push({ key, from: key < span.from ? span.from : key, to: end > span.to ? span.to : end });
  }
  return out;
}

/**
 * A day's match in the period before (rule 4): seven days back for a week, the same day of the month a month back —
 * or that month's last — 14 days back for Last 2 weeks, and so many months back for a rolling period of months, so a
 * chart sets each day beside its own.
 */
export function sameDayBefore(period: CalendarPeriod, day: string): string {
  if (daysOf(period) > 0) return shiftDay(day, -daysOf(period));
  if (monthsOf(period) > 0) return shiftMonths(day, -monthsOf(period));
  return shiftUnits(day, unitOf(period) as CalendarUnit, -1);
}
