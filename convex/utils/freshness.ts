import { shiftDay } from "./insightFacts";
import { shiftMonths } from "./calendarPeriods";

/**
 * How old a website's pages are, by the date its sitemap gives each
 * (docs/plans/active/sitemap-and-freshness-plan-2026-12-18.md, step 5; Insights → Freshness): the ages, which dates can't
 * be trusted, and what counts as a long-tail search. Pure, so the page, its eye and Search Console's nightly build share
 * the one rule. Every number is in the plan's "Every limit" section.
 */

/** A page unchanged this long is old: /app-developers-london/, last changed on 1 November 2025, is on 19 December 2026. */
export const OLD_AFTER_MONTHS = 12;
/** A page changed within this is Changed lately. */
export const LATELY_MONTHS = 3;
/** A search of this many words or more is long-tail: "how much does an app cost", never "app development cost". */
export const LONG_TAIL_WORDS = 5;
/** Pages sharing one day, at least, before the day says little of any of them: fewer are never put under All at once. */
export const BULK_PAGES = 50;
/** And at least this share of the website's pages with a date: More Handles' 13,436 need 1,344 on one day. */
export const BULK_SHARE = 0.1;

/** The ages, newest first, then the dates that can't be trusted and the pages with none. */
export const AGES = ["under3", "to6", "to12", "to24", "over24", "bulk", "none"] as const;
export type Age = (typeof AGES)[number];

/** Where each age ends, in months back from today. */
const AGE_MONTHS: ReadonlyArray<readonly [Age, number]> = [["under3", LATELY_MONTHS], ["to6", 6], ["to12", OLD_AFTER_MONTHS], ["to24", 24]];
/** The ages of a page over a year old. */
export const OLD_AGES: readonly Age[] = ["to24", "over24"];
export const isOldAge = (age: Age): boolean => OLD_AGES.includes(age);

/** Before this a date is a default nobody set (1 January 1970, or year 1), not when a page changed. */
const FIRST_DAY = "1995-01-01";

/**
 * The day a sitemap says a page last changed, `YYYY-MM-DD`, or null when it gives none worth believing: no whole day, one
 * before the web, or one still to come (a day ahead is let through, as the website may sit in a time zone ahead of ours).
 */
export function changedDay(lastmod: string | null | undefined, today: string): string | null {
  const day = /^(\d{4}-\d{2}-\d{2})/.exec(lastmod ?? "")?.[1];
  if (!day || Number.isNaN(Date.parse(`${day}T00:00:00Z`)) || day < FIRST_DAY) return null;
  return day > shiftDay(today, 1) ? null : day;
}

/** The days so many of a website's pages share that they say nothing of any one: the sitemap was written again all at once. */
export function bulkDaysOf(days: readonly (string | null)[]): Set<string> {
  const held = new Map<string, number>();
  let dated = 0;
  for (const day of days) {
    if (day === null) continue;
    dated += 1;
    held.set(day, (held.get(day) ?? 0) + 1);
  }
  return new Set([...held].filter(([, pages]) => pages >= BULK_PAGES && pages >= dated * BULK_SHARE).map(([day]) => day));
}

/** A reader of each page's age on the UK day `today`, from the day it last changed and the days shared by too many. */
export function ageReader(today: string, bulk: ReadonlySet<string>): (changed: string | null) => Age {
  const cuts = AGE_MONTHS.map(([age, months]) => [age, shiftMonths(today, -months)] as const);
  return (changed) => {
    if (changed === null) return "none";
    if (bulk.has(changed)) return "bulk";
    return cuts.find(([, from]) => changed >= from)?.[0] ?? "over24";
  };
}

/** Whether a search is long-tail: `LONG_TAIL_WORDS` words or more. */
export function isLongTail(search: string): boolean {
  let words = 0;
  for (const word of search.split(/\s+/)) {
    if (word) words += 1;
    if (words >= LONG_TAIL_WORDS) return true;
  }
  return false;
}

/** Each page's clicks from long-tail searches, added up from its searches' own lines: only pages with any. */
export function longTailClicks(pairs: Iterable<{ key: string; page?: string; clicks: number }>): Map<string, number> {
  const clicks = new Map<string, number>();
  for (const pair of pairs) {
    if (pair.clicks <= 0 || !isLongTail(pair.key)) continue;
    const page = pair.page ?? "";
    clicks.set(page, (clicks.get(page) ?? 0) + pair.clicks);
  }
  return clicks;
}
