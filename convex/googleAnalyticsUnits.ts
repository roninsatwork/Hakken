import { v } from "convex/values";
import { internalQuery } from "./_generated/server";
import { DAY_ONLY_LISTS, dayFactListValidator, type DayFactList } from "./googleAnalyticsSchema";
import { unpackPart, type PackedPart } from "./googleAnalyticsLists";
import { beforeUnits, connectionOf } from "./googleAnalyticsRows";

/**
 * Each event's visits and times, for the days, weeks and months kept before both were (29 October 2026). Until then a row kept
 * Google's one count, so a conversion that can happen more than once in a visit had every time read as a visit of its own: one
 * shop's chart said half its visits added to their basket until 28 October, where one in nine did (18 December 2026).
 *
 * The day lists' two-year fill asks them again (`fillHistoryStep` with `units`), only where they're missing, so a website
 * whose figures hold both asks Google for nothing. Run by hand for one website, on Anthony's go, after reading the allowance:
 * `npx convex run googleAnalyticsSteps:fillHistory '{"connectionId": "…", "units": true}'`.
 */

/** The day lists a conversion's lines are drawn from: the website and its devices, its channels and its classifications. */
export const UNITS_LISTS: DayFactList[] = ["total", "channel", "landingKind"];

/** The name this keeps its place under, apart from the list's own fill. */
export const unitsFill = (list: DayFactList) => `${list}Units`;

/** Records of one list and device read for this: its days, and its weeks and months, a part or more each (as `readDayPoints`). */
const RECORDS_READ = 600;

/** A list's days kept before both counts were, and whether any of its weeks or months was, or was added up partly from such days. */
export const keptBeforeUnits = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), list: dayFactListValidator, device: v.string() },
  returns: v.object({ days: v.array(v.string()), past: v.boolean() }),
  handler: async (ctx, args) => {
    const connection = await connectionOf(ctx, args.companyWebsiteId);
    if (!connection) return { days: [], past: false };
    const before = beforeUnits(connection);
    const missing = (part: unknown) => unpackPart(part as PackedPart).some(before);
    const days = await ctx.db
      .query("googleAnalyticsDays")
      .withIndex("by_hold_list_device_day", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("list", args.list).eq("device", args.device))
      .take(RECORDS_READ);
    const past = DAY_ONLY_LISTS.includes(args.list) ? [] : await ctx.db
      .query("googleAnalyticsHistory")
      .withIndex("by_hold_device_grain_start", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("list", args.list).eq("device", args.device))
      .take(RECORDS_READ);
    return { days: [...new Set(days.filter(missing).map((day) => day.day))], past: past.some(missing) };
  },
});
