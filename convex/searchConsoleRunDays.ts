import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { newestWholeDay, shiftDay } from "./searchConsoleDays";
import { linesMissingFrom } from "./searchConsoleRollups";
import { DAYS_KEPT, firstDayKept } from "./utils/searchConsolePacks";

/**
 * The days a Search Console run fetches for a website (search-console-plan.md §12): the new days and the last few again,
 * a first run's 90, and any day inside the 90 kept whose lists are missing. Moved out of `searchConsoleSync.ts` on 16
 * December 2026, when its lines went back to 90 days.
 */

/** Days fetched again each day, until Google's figures for them settle. */
export const REFETCH_DAYS = 4;

/**
 * Days after a day ends before Google's lists for it are whole (data audit, 16 December 2026). Google settles a day's
 * totals within hours, and its lists of searches, pages and the rest days later: Ronins' lists for 22 to 26
 * November, fetched the next morning, held about four fifths of each day, and were never fetched again because their
 * totals didn't change. A day's lists fetched sooner are fetched again once this has passed, whatever its totals.
 */
export const LISTS_SETTLE_DAYS = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

/** When a day's lists are whole: `LISTS_SETTLE_DAYS` after the day ends at UTC−8, Google's day (`newestWholeDay`). */
export function listsSettleAt(day: string): number {
  return Date.parse(`${shiftDay(day, 1)}T08:00:00Z`) + LISTS_SETTLE_DAYS * DAY_MS;
}

/**
 * Whether lists fetched at `at` are Google's finished ones for the day: New and lost notes a search or a page only from
 * these (Anthony's "A", 17 December 2026). Google's first lists for a day hold searches it drops once the day settles,
 * and the register is only ever widened, so "knop door" on More Handles stayed new on 1 December and lost on 15
 * December though Google has no impression of it in 12 months. A day fetched sooner is fetched again once it settles
 * (`listsDue`), and noted then, so a new search shows about three days later than it did.
 */
export function listsSettled(day: string, at: number): boolean {
  return at >= listsSettleAt(day);
}

/** Days read back from the newest held for the newest finished one: more than the days a day takes to settle. */
const FINISHED_LOOK_BACK = 7;

/**
 * The newest day held whose lists are Google's finished ones (`listsSettled`): what New and lost knows up to, since its
 * register notes only those (17 December 2026). A search last shown before it counts as lost once 14 days pass this day,
 * not the newest day held, as it may have been shown again on a day still settling. With no day timed in the last week
 * (a website not collected since lists were timed), the newest day held.
 */
export async function newestFinishedDay(db: QueryCtx["db"], companyWebsiteId: Id<"companyWebsites">, country: string | undefined, newest: string): Promise<string> {
  const days = await db
    .query("searchConsoleDays")
    .withIndex("by_hold_country_type_day", (q) => q
      .eq("companyWebsiteId", companyWebsiteId).eq("country", country).eq("searchType", "web").gte("day", shiftDay(newest, -FINISHED_LOOK_BACK)).lte("day", newest))
    .order("desc")
    .take(FINISHED_LOOK_BACK + 1);
  const timed = days.filter((day) => day.listsAt !== undefined);
  if (timed.length === 0) return newest;
  return timed.find((day) => listsSettled(day.day, day.listsAt!))?.day ?? shiftDay(newest, -FINISHED_LOOK_BACK);
}

/**
 * Whether a day held needs its lists fetched again though its totals haven't changed: they were fetched before Google
 * had finished them (`listsAt`, missing when not known), and Google has finished them now.
 */
export function listsDue(day: string, listsAt: number | undefined, now: number): boolean {
  const settled = listsSettleAt(day);
  return (listsAt === undefined || listsAt < settled) && now >= settled;
}

const laterDay = (left: string, right: string) => (left > right ? left : right);

/**
 * A first run's days: 90, so a website's day totals and charts start with
 * them (§14.3, item 7). Its lines are kept 90 days (`DAYS_KEPT`), 60 from
 * 2026-10-07 to 2026-12-16 (keep-less-history-plan.md, part 3).
 */
const FIRST_RUN_DAYS = 90;

/**
 * The days a run fetches: from the newest held, and the last four again, up
 * to Google's newest whole day — or, with none held yet, the last 90 days.
 */
export function recentWindow(newestDay: string | undefined, now: number, oldestDay?: string): { from: string; top: string } {
  const top = newestWholeDay(now);
  const oldest = shiftDay(top, -(FIRST_RUN_DAYS - 1));
  // Nothing held, or a first 90 days that stopped part-way: the 90 days from their start.
  if (!newestDay || (oldestDay !== undefined && oldestDay > oldest)) return { from: oldest, top };
  const newest = newestDay < top ? newestDay : top;
  return { from: laterDay(oldest, shiftDay(newest, -(REFETCH_DAYS - 1))), top };
}

/**
 * A run's days reaching back to the oldest of the 90 kept whose lines aren't held (`linesMissingFrom`): a website held
 * while days were kept 60 has its other 30 fetched by its next nightly run, newest first, by itself (Anthony, 16
 * December 2026: "lets make this 90 days as a rule please"). A day whose lines are held and whose totals Google hasn't
 * changed is passed over, as every night.
 */
export async function withMissingLines(ctx: { db: QueryCtx["db"] }, companyWebsiteId: Id<"companyWebsites">, country: string | undefined, newestDay: string | undefined, window: { from: string; top: string }, now: number): Promise<{ from: string; top: string }> {
  if (!newestDay) return window;
  const missing = await linesMissingFrom(ctx.db, companyWebsiteId, country, window.top);
  const early = await listsDueFrom(ctx.db, companyWebsiteId, country, window.top, now);
  const from = [missing, early].reduce<string>((oldest, day) => (day !== null && day < oldest ? day : oldest), window.from);
  return { from, top: window.top };
}

/**
 * The oldest day of the 90 kept whose lists were fetched before Google finished them (`listsDue`): the nightly run
 * reaches back to it, as for a day whose lines are missing, and fetches its lists again. Read from the web totals, a
 * small record a day, up to 90.
 */
export async function listsDueFrom(db: QueryCtx["db"], companyWebsiteId: Id<"companyWebsites">, country: string | undefined, top: string, now: number): Promise<string | null> {
  const days = await db
    .query("searchConsoleDays")
    .withIndex("by_hold_country_type_day", (q) => q
      .eq("companyWebsiteId", companyWebsiteId).eq("country", country).eq("searchType", "web").gte("day", firstDayKept(top)).lte("day", top))
    .take(DAYS_KEPT);
  return days.find((day) => day.impressions > 0 && listsDue(day.day, day.listsAt, now))?.day ?? null;
}
