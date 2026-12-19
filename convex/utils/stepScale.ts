import { weekStart, type ChartStep as Step } from "./searchConsolePacks";

/**
 * A chart point held coarser than its step (docs/plans/active/ga-stored-figures-plan.md
 * SF2b): past 90 days the channels are held by week, past a year by month, so
 * a daily chart over 12 months meets weeks, and a weekly one meets months.
 * Such a point is drawn as its average for the step — a week's daily
 * average, a month's weekly average — so it sits on the same scale as the
 * points beside it, never as a spike seven times as tall.
 *
 * Pure, so the screens' charts and the eye's figures built on the server
 * (`utils/sees/eyeData/`) bucket a point the same way.
 */

const DAY_MS = 86_400_000;

/** The days from `first` to `last`, both counted. */
export function daysSpanned(first: string, last: string): number {
  return Math.round((Date.parse(`${last}T00:00:00Z`) - Date.parse(`${first}T00:00:00Z`)) / DAY_MS) + 1;
}

/** `day` moved by a number of days: the span before laid over the dates chosen. */
export function shiftDays(day: string, days: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** Whether a bucket from `first` to `last` stands for more than the step it is drawn at. */
export function coarserThanStep(first: string, last: string, step: Step): boolean {
  if (step === "month") return false;
  return daysSpanned(first, last) > (step === "day" ? 1 : 7);
}

/** A bucket's figure as its step draws it: its average a day, or a week, where it stands for more. */
export function perStep(value: number, first: string, last: string, step: Step): number {
  if (!coarserThanStep(first, last, step)) return value;
  return (value * (step === "day" ? 1 : 7)) / daysSpanned(first, last);
}

/**
 * The bucket a point is drawn in at the step chosen: its day, its week's Monday, or its month. A point held as a week
 * that runs into the next month is that month's when most of its days are: the week of 29 December to 4 January is
 * January's (calendar periods audit, 2026-10-21: This Year's monthly charts began with a "December 2025" of three days).
 */
export function stepKey(step: Step, first: string, last: string = first): string {
  if (step === "day") return first;
  if (step === "week") return weekStart(first);
  const month = first.slice(0, 7);
  const lastMonth = last.slice(0, 7);
  if (lastMonth === month) return month;
  const next = `${lastMonth}-01`;
  return daysSpanned(first, shiftDays(next, -1)) >= daysSpanned(next, last) ? month : lastMonth;
}

/**
 * Whether a month may be set against the one it's compared with: both hold about the same days. Weeks are kept whole past 90
 * days, so a year's first and last months can hold 24 days beside 31, or 10 beside 7, and a channel's chart said "397
 * against 740" for days that weren't the same (18 December 2026). A month's own length, 28 days to 31, is let through.
 */
export function monthsMatch(step: Step, now: { first: string; last: string }, before: { first: string; last: string }): boolean {
  if (step !== "month") return true;
  const [left, right] = [daysSpanned(now.first, now.last), daysSpanned(before.first, before.last)];
  return Math.min(left, right) / Math.max(left, right) >= 0.9;
}

/** Every number in a point's figures changed, whatever shape they're kept in; its words and days left as they are. */
function eachFigure<Value>(value: Value, change: (figure: number) => number): Value {
  if (typeof value === "number") return change(value) as Value;
  if (Array.isArray(value)) return value.map((one) => eachFigure(one, change)) as Value;
  if (value !== null && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, one]) => [key, eachFigure(one, change)])) as Value;
  return value;
}

/**
 * The points a monthly chart adds up, each week that runs into the next month shared between the two by its days. A week
 * went whole to one month, so "June" was 1 June to 5 July and the next month 28 days: a line fell by a third where the
 * website's days had moved by half that (18 December 2026). The two shares are whole numbers and add up to the week.
 * Any other step takes the points as they are.
 */
export function splitAtMonths<Point extends { day: string; lastDay?: string }>(step: Step, points: readonly Point[]): Point[] {
  if (step !== "month") return [...points];
  return points.flatMap((point) => {
    const last = point.lastDay ?? point.day;
    if (last.slice(0, 7) === point.day.slice(0, 7)) return [point];
    const next = `${last.slice(0, 7)}-01`;
    const until = shiftDays(next, -1);
    const share = daysSpanned(point.day, until) / daysSpanned(point.day, last);
    const before = (figure: number) => Math.round(figure * share);
    return [
      { ...eachFigure(point, before), day: point.day, lastDay: until },
      { ...eachFigure(point, (figure) => figure - before(figure)), day: next, lastDay: last },
    ];
  });
}
