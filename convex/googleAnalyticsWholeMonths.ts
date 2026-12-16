import { v } from "convex/values";
import { internalQuery } from "./_generated/server";
import { fillReachedOf } from "./googleAnalyticsFillAfter";
import { WHOLE_MONTHS_FILL, WHOLE_MONTH_ASKS, wholeMonthsDue } from "./googleAnalyticsPageSeries";
import { shiftDay } from "./searchConsoleDays";
import { monthStart } from "./utils/searchConsolePacks";

/**
 * Each page's months Google Analytics' weeks made, asked whole for a website filled before 16 December 2026 (Anthony:
 * "Fix them"): what it would ask, read first. The nightly asks each month after as it falls due (`wholeMonthsDue`),
 * and the catch-up itself runs by hand (`googleAnalyticsWholeMonthsCatchUp.ts`).
 */

/**
 * Days after a website's page fill began (`pageHistoryFrom`, its first month) that its weeks began at the earliest: the
 * fill asked its newest day's 730 days, months to a year back, then weeks, so its weeks began 359 to 395 days after its
 * first month. 334 is a month earlier still, so a catch-up never misses a month its weeks made.
 */
export const WEEKS_BEGAN_AFTER_DAYS = 334;

/**
 * What a website's catch-up would ask (`catchUpWholeMonths`): the months its weeks made, from a month before its weeks
 * began (`WEEKS_BEGAN_AFTER_DAYS`) or after the last asked whole, and the asks they take. Null with no pages held.
 */
export const wholeMonthsPlan = internalQuery({
  args: { connectionId: v.id("googleAnalyticsConnections"), country: v.optional(v.string()) },
  returns: v.union(v.null(), v.object({ newest: v.string(), months: v.array(v.string()), asks: v.number() })),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    const country = args.country ?? "";
    const kept = country ? connection?.countryHistory?.find((one) => one.country === country) : connection;
    if (!connection || !kept?.newestDay || !kept.pageHistoryFrom) return null;
    const reached = fillReachedOf(connection, country, WHOLE_MONTHS_FILL) ?? shiftDay(monthStart(shiftDay(kept.pageHistoryFrom, WEEKS_BEGAN_AFTER_DAYS)), -1);
    const months = wholeMonthsDue(kept.newestDay, reached).map((month) => month.from);
    return { newest: kept.newestDay, months, asks: months.length * WHOLE_MONTH_ASKS };
  },
});

