import { isOldAge, type Age } from "../../freshness";

/**
 * Insights → Freshness as its page hands it to its eye (sitemap-and-freshness-plan-2026-12-18.md, step 8; findings in
 * `own/insightsFreshness.ts`): how many of a website's pages nobody has changed in a year, what Google still sends them,
 * and the old pages shown most, named one by one. Each figure is the one the page shows for its dates. The eye reads the
 * words of the first few of those on a press (`seesOldPages.ts`).
 */

type AgeFigures = { age: Age; pages: number; clicks: number; was: number; impressions: number; longTail: number; longTailWas: number };
type OldPage = { page: string; changed: string | null; clicks: number | null; was: number | null; impressions: number | null; longTail: number | null };
export type FreshnessSeen = {
  ages: readonly AgeFigures[];
  oldMost: readonly OldPage[];
  oldFell: readonly OldPage[];
  bulkDays: number;
  searchConsole: boolean;
  comparable: boolean;
  longTailKept: { now: boolean; before: boolean };
};

/** Whole months from the day a page last changed to the day given. */
export function monthsSince(changed: string, today: string): number {
  const months = (Number(today.slice(0, 4)) - Number(changed.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(changed.slice(5, 7));
  return Math.max(0, months - (today.slice(8, 10) < changed.slice(8, 10) ? 1 : 0));
}

const FIGURES = ["pages", "clicks", "was", "impressions", "longTail", "longTailWas"] as const;

/** The page's figures for its eye, or null before a page has a date. `names` are the ages as the page says them. */
export function freshnessEye(seen: FreshnessSeen, words: { website: string; dates: string; datesBefore: string; today: string; nameOf: (age: Age) => string; dayOf: (day: string) => string }) {
  const add = (keep: (age: Age) => boolean) => seen.ages.filter((one) => keep(one.age)).reduce((sums, one) => {
    for (const figure of FIGURES) sums[figure] += one[figure];
    return sums;
  }, { pages: 0, clicks: 0, was: 0, impressions: 0, longTail: 0, longTailWas: 0 });
  const dated = add((age) => age !== "none");
  if (dated.pages === 0) return null;
  const old = add(isOldAge);
  const every = add(() => true);
  const google = seen.searchConsole;
  const row = (page: OldPage) => ({
    name: page.page,
    ...(page.changed ? { lastChanged: words.dayOf(page.changed), monthsUnchanged: monthsSince(page.changed, words.today) } : {}),
    ...(google ? { impressions: page.impressions, clicks: page.clicks, ...(seen.comparable ? { clicksBefore: page.was } : {}) } : {}),
  });
  return {
    website: words.website,
    dates: words.dates,
    datesBefore: seen.comparable ? words.datesBefore : null,
    pagesWithADate: dated.pages,
    oldPages: old.pages,
    changedLately: add((age) => age === "under3").pages,
    google: google ? {
      clicks: every.clicks, impressions: every.impressions, oldClicks: old.clicks, oldImpressions: old.impressions,
      oldClicksBefore: seen.comparable ? old.was : null,
      oldLongTail: seen.longTailKept.now ? old.longTail : null,
      oldLongTailBefore: seen.longTailKept.before ? old.longTailWas : null,
      longTail: seen.longTailKept.now ? every.longTail : null,
    } : null,
    // Ages with nothing in them are left out: the page draws them so a gap is seen, and there's nothing to say of one.
    ages: seen.ages.filter((one) => one.pages > 0).map((one) => ({ name: words.nameOf(one.age), pageCount: one.pages, ...(google ? { clicks: one.clicks, impressions: one.impressions } : {}) })),
    sharedDates: seen.bulkDays > 0 ? { days: seen.bulkDays, pageCount: add((age) => age === "bulk").pages } : null,
    noDate: (() => {
      const none = add((age) => age === "none");
      return none.pages > 0 ? { pageCount: none.pages, clicks: google ? none.clicks : null } : null;
    })(),
    // With none of Google's figures no page is shown most, so none is named and none is read on a press.
    oldPagesShownMost: google ? seen.oldMost.map(row) : [],
    oldPagesThatLostClicks: google && seen.comparable ? seen.oldFell.map(row) : [],
  };
}
