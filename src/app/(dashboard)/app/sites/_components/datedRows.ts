import { whole } from "@/src/ui/components/screens/chartExplorerRule";
import { formatMonth, formatShortDay, formatShortMonth } from "./siteFormat";

/**
 * A row of a Sites chart that runs over dates: its `day` (the first day of
 * its day, week or month), the newest day folded into it, and what the axis
 * calls it. Every row carrying a `day` is how the chart parts know the chart
 * runs over dates, and so draws the Google updates inside them (docs/plans/
 * active/knowledge-news-and-digest-plan.md, "Google updates on the Sites
 * charts"); a chart of named things — engines, sites, countries — carries none.
 */
export type DatedRow = Record<string, unknown> & {
  day: string;
  lastDay: string;
  label: string;
  /** The hover readout's heading, when it says more than the axis: "28 Sep – 2 Oct, 5 days". */
  readout?: string;
  /** A week or month holding only some of its days, at an edge of the history: drawn lighter, so it does not read as a drop. */
  part?: boolean;
};

export function datedRow(
  point: { day: string; lastDay?: string; readout?: string; part?: boolean },
  values: Record<string, unknown>,
  label: string = formatShortDay(point.day),
): DatedRow {
  return {
    ...values,
    day: point.day,
    lastDay: point.lastDay ?? point.day,
    label,
    ...(point.readout ? { readout: point.readout } : {}),
    ...(point.part ? { part: true } : {}),
  };
}

/**
 * What a month's hover is headed when the dates hold only part of it: its days, "1 Dec – 10 Dec", so a line that starts or
 * ends low reads as fewer days, never as a fall. A whole month keeps its name.
 */
export function partMonth(step: "day" | "week" | "month", month: string, first: string, last: string): { readout?: string } {
  if (step !== "month" || whole({ key: month, first, last }, step)) return {};
  return { readout: first === last ? formatShortDay(first) : `${formatShortDay(first)} – ${formatShortDay(last)}` };
}

/**
 * A month's row, `2024-12`, for a chart of calendar months: "Dec 24" along
 * the axis, "December 2024" in the readout, dated so the chart knows it runs
 * over dates; its `month` lets a bar chart word its axis to the room each
 * bar has (`MonthTick`).
 */
export function monthRow(month: string, values: Record<string, unknown>, options: { part?: boolean; readout?: string } = {}): DatedRow {
  const [year, number] = month.split("-").map(Number);
  const lastDay = new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
  // A month still in progress is drawn lighter and says so in its readout, so a part month never reads as a jump.
  return { ...datedRow({ day: `${month}-01`, lastDay, readout: options.readout ?? formatMonth(month), part: options.part }, values, formatShortMonth(month)), month };
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/**
 * The dates a chart's rows run over, first day to newest, when every row is
 * dated; null for a chart of named things, or one with nothing on it.
 */
export function chartDates(rows: ReadonlyArray<Record<string, unknown>>): { days: string[]; from: string; to: string } | null {
  if (rows.length === 0) return null;
  const days: string[] = [];
  for (const row of rows) {
    if (typeof row.day !== "string" || !DAY.test(row.day)) return null;
    days.push(row.day);
  }
  const newest = days[days.length - 1];
  const lastDay = rows[rows.length - 1].lastDay;
  const to = typeof lastDay === "string" && DAY.test(lastDay) && lastDay > newest ? lastDay : newest;
  return { days, from: days[0], to };
}

/** The first day of each day, week (from Monday) or month between two days, oldest first. */
function stepStarts(from: string, to: string, step: "day" | "week" | "month"): string[] {
  const start = new Date(`${from}T00:00:00Z`);
  if (step === "month") start.setUTCDate(1);
  if (step === "week") start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  const days: string[] = [];
  for (const date = start; date.toISOString().slice(0, 10) <= to && days.length < 400;) {
    days.push(date.toISOString().slice(0, 10));
    if (step === "month") date.setUTCMonth(date.getUTCMonth() + 1);
    else date.setUTCDate(date.getUTCDate() + (step === "week" ? 7 : 1));
  }
  return days;
}

/**
 * A dated chart's rows over the whole of the dates chosen, month by month: every month between them on the axis, one
 * with no check left empty, rather than the axis starting at the first check (Anthony, 30 November 2026: "when we show
 * graphs over time and say the last 12 months show the last 12 months"). A month's rows say their month, "Oct 26".
 */
export function overTheDates(rows: readonly DatedRow[], from: string, to: string, step: "day" | "week" | "month"): DatedRow[] {
  // Month by month only: on a day-by-day axis a lone check between empty days draws no line, so it would vanish.
  if (rows.length === 0 || step !== "month") return [...rows];
  const byDay = new Map(rows.map((row) => [row.day, row]));
  return stepStarts(from, to, step).map((day) => {
    const row = byDay.get(day) ?? datedRow({ day }, {});
    return step === "month" ? { ...row, label: formatShortMonth(day.slice(0, 7)) } : row;
  });
}
