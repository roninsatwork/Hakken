import type { Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { newestWholeDay, shiftDay } from "./searchConsoleDays";
import { linesMissingFrom } from "./searchConsoleRollups";

/**
 * The days a Search Console run fetches for a website (search-console-plan.md §12): the new days and the last few again,
 * a first run's 90, and any day inside the 90 kept whose lists are missing. Moved out of `searchConsoleSync.ts` on 16
 * December 2026, when its lines went back to 90 days.
 */

/** Days fetched again each day, until Google's figures for them settle. */
export const REFETCH_DAYS = 4;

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
export async function withMissingLines(ctx: { db: QueryCtx["db"] }, companyWebsiteId: Id<"companyWebsites">, country: string | undefined, newestDay: string | undefined, window: { from: string; top: string }): Promise<{ from: string; top: string }> {
  if (!newestDay) return window;
  const missing = await linesMissingFrom(ctx.db, companyWebsiteId, country, window.top);
  return missing !== null && missing < window.from ? { from: missing, top: window.top } : window;
}
