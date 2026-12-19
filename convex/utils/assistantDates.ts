import { periodSpan, spanBefore, type CalendarPeriod, type PeriodSpan } from "./calendarPeriods";
import { shiftDay } from "../searchConsoleDays";

/**
 * The dates of the figures Ask Hakken is handed, in words it can say: "1 to 30 November 2026", and the dates before.
 *
 * Google Analytics' and Bing's reads gave it the period's code ("lastMonth") and how far the data ran, 18 December, and
 * never the period's own dates. So an answer gave November's 288 visits as "the dates up to 18 December 2026", and 1 to 18
 * November as "the 18 days before" December (19 December 2026: 3 of 48 answers, on both models tried). `figuresTo` is the
 * last day these figures count, never the newest day held. No database here.
 */

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Two days as a person writes them: "1 to 30 November 2026", "29 October to 28 November 2026". */
export function daysSaid(from: string, to: string): string {
  const [first, last] = [from, to].map((day) => ({ day: Number(day.slice(8, 10)), month: MONTHS[Number(day.slice(5, 7)) - 1], year: day.slice(0, 4) }));
  if (from === to) return `${last.day} ${last.month} ${last.year}`;
  const end = `${last.day} ${last.month} ${last.year}`;
  if (first.year !== last.year) return `${first.day} ${first.month} ${first.year} to ${end}`;
  return first.month === last.month ? `${first.day} to ${end}` : `${first.day} ${first.month} to ${end}`;
}

/** Said beside a read's dates, so a figure is never given another's. */
const DATES_RULE = "theseDates are the days these figures count, and datesBefore the days they're set against. When you date a figure, use only those.";

/** What a read says of its dates. `today` is the day its source counts periods from: the UK day, or for Google Analytics the day after its newest. */
export type DatesRead = { theseDates?: string; datesBefore?: string; datesRule?: string; figuresTo: string };

/** The days a period's figures count, or null where the source holds none of it yet. */
export function daysOfPeriod(period: CalendarPeriod, newest: string, today: string = shiftDay(newest, 1)): { from: string; to: string } | null {
  const span = periodSpan(period, today, newest);
  return span ? { from: span.from, to: span.to } : null;
}

export function datesRead(period: CalendarPeriod, newest: string, today: string = shiftDay(newest, 1)): DatesRead {
  const span: PeriodSpan | null = periodSpan(period, today, newest);
  if (!span) return { figuresTo: newest };
  const before = spanBefore(period, span);
  return { theseDates: daysSaid(span.from, span.to), datesBefore: daysSaid(before.from, before.to), datesRule: DATES_RULE, figuresTo: span.to };
}
