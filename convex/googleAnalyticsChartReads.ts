import { isPicked, picksValidator, type Picks } from "./utils/picks";
import { v, type ObjectType } from "convex/values";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { DAY_BEFORE_PERIODS } from "./utils/calendarPeriods";
import { requireMySite, type SiteReader } from "./siteAccess";
import { shiftDay } from "./searchConsoleDays";
import { periodRange, slotKey } from "./googleAnalyticsCollect";
import { keptCountry } from "./googleAnalyticsCountries";
import { UNTAGGED, splitChannelKey, unpackPart, type ListRow, type PackedPart } from "./googleAnalyticsLists";
import { analyticsPeriodValidator, type AnalyticsPeriod } from "./googleAnalyticsSchema";
import type { Id } from "./_generated/dataModel";
import { blank, connectionOf, conversionsOf, countedOf, readSlot } from "./googleAnalyticsReads";
import { eventUnits } from "./googleAnalyticsRows";
import { merged, readDayPoints } from "./googleAnalyticsHistory";
import { coverageOf } from "./googleAnalyticsCoverage";
import { dayDevice } from "./utils/analyticsHistory";
import { cameFromOf } from "./utils/campaignNames";

/**
 * What the Google Analytics charts read (docs/plans/active/google-analytics-plan.md
 * §5, GA35, §18.2): the website's figures a day, the same over the days
 * just before, and the campaigns' figures a day. Apart from `googleAnalyticsReads.ts` to keep each module inside its
 * size. Only the caller's own website (`requireMySite`).
 */

/** Days a chart reads from the days kept; longer spans read the long charts asked of Google weekly. */
const DAYS_CHARTED = 30;
/** Its records: a part a day, with room to spare. */
const CHART_RECORDS_READ = 100;

const analyticsChartArgs = { siteId: v.id("companyWebsites"), period: analyticsPeriodValidator, device: v.string(), country: v.optional(v.string()) };

/**
 * The website's figures a day at a time over the span chosen, for one device
 * or every device: from the days kept (§4.3) for up to 30 days, from the long
 * chart asked of Google ready-made for the 90 days and 12 months. Each counted
 * event's own line comes with it, for Conversions' chart.
 */
export const analyticsChart = moduleQuery({
  module: [MENU_FEATURES.searchConsole, MENU_FEATURES.googleAnalytics],
  args: analyticsChartArgs,
  returns: v.object({
    points: v.array(v.object({
      day: v.string(),
      /** A week's or month's last day: the past beyond 90 days is held by week, then month (SF2b). */
      lastDay: v.optional(v.string()),
      visits: v.number(), engaged: v.number(),
      /** Page views (GA26): Overview's chart leads with them. */
      views: v.number(),
      /** How long the visits lasted, in seconds all told, so a visit's length adds up. */
      length: v.number(),
      conversions: v.number(),
      /** Each counted event's visits and times that day (conversion-charts-plan.md): Google's own count stands in on a day kept before both units were. */
      eventVisits: v.optional(v.array(v.number())),
      eventTimes: v.optional(v.array(v.number())),
      events: v.array(v.number()),
    })),
    /** The counted events, in the order of each point's `events`. */
    events: v.array(v.string()),
  }),
  handler: async (ctx, args) => await readChart(ctx, args),
});

/**
 * Its screen's read, for the screen and Ask Hakken alike (google-analytics-plan.md §18.6.8): the caller's own website
 * only. Never money (Anthony, 2026-11-03: "Take money off").
 */
export async function readChart(ctx: SiteReader, args: ObjectType<typeof analyticsChartArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = site.hold._id;
  const country = await keptCountry(ctx, site.hold, args.country);
  const connection = await connectionOf(ctx, holdId);
  const counted = connection ? countedOf(connection) : [];
  const events = counted.map((event) => event.eventName);
  if (!connection?.newestDay) return { points: [], events };
  const unitsOf = eventUnits(connection);
  const point = (day: string, row: ListRow, lastDay?: string) => {
    const { conversions } = conversionsOf(row, counted);
    return {
      day, ...(lastDay && lastDay !== day ? { lastDay } : {}), visits: row.visits, engaged: row.engaged, views: row.views, length: row.length, conversions,
      events: events.map((event) => row.counts.get(event) ?? 0),
      eventVisits: events.map((event) => unitsOf(row, event).visits),
      eventTimes: events.map((event) => unitsOf(row, event).times),
    };
  };
  // The website's totals stored a day, then a week, then a month (ga-stored-figures-plan.md SF12): any dates.
  const total = await readSlot(ctx, holdId, slotKey("total", args.period, "NOW", "", country));
  // Another home country's own days, kept beside the main one's (SF7).
  const held = total ? await readDayPoints(ctx, connection, "total", args.device, total.from, total.to, country) : null;
  if (held) return { points: held.map((one) => point(one.start, merged(one.rows)[0] ?? blank(""), one.end)), events };
  const newest = coverageOf(connection, country).newestDay;
  // Not built yet: the period's days, while they are among the days kept.
  const range = newest ? periodRange(args.period, "NOW", newest) : null;
  if (range && newest && range.from >= shiftDay(newest, -(DAYS_CHARTED - 1))) {
    const first = range.from;
    const parts = await ctx.db
      .query("googleAnalyticsDays")
      .withIndex("by_hold_list_device_day", (q) => q.eq("companyWebsiteId", holdId).eq("list", "total").eq("device", dayDevice(args.device, country)).gte("day", first))
      .take(CHART_RECORDS_READ);
    return { points: parts.map((part) => point(part.day, unpackPart(part as PackedPart)[0] ?? blank(""))), events };
  }
  // Past what is held: the minutes before a new website's two years are filled.
  return { points: [], events };
}

/** The periods whose span before is drawn day for day (calendar-periods-plan.md, phase 6): `DAY_BEFORE_PERIODS`. */
const PERIODS_DRAWN_BEFORE = DAY_BEFORE_PERIODS;

const beforePointValidator = v.object({
  day: v.string(), visits: v.number(), engaged: v.number(), views: v.number(), length: v.number(), conversions: v.number(),
  events: v.array(v.number()), eventVisits: v.optional(v.array(v.number())), eventTimes: v.optional(v.array(v.number())),
});

/**
 * Conversions' "Visits needed for one conversion" (Anthony, 2026-10-20): the
 * website's visits and counted conversions a day over the span the period is
 * set against — the period before, or its same days for one still going, as
 * the figures at the top compare with — each day laid over the same day of the
 * period (its first over the first), so the two lines share the chart's days
 * whatever the months' lengths. A longer month's last days have no day here to
 * be laid over: 31 October drew a 31st day, with no visits, onto November
 * (18 December 2026). They come apart, as `beyond`, for a total of the whole
 * span before, and no chart draws them. Only for the weeks and months, whose span
 * before is held as days; `held` is false for the longer periods and while
 * those days are not held. Each counted kind's own count beside them, for the
 * chart's tick boxes. Nothing is asked of Google.
 */
export const analyticsPeriodBeforeChart = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: analyticsChartArgs,
  returns: v.object({
    held: v.boolean(),
    /** The days each point is moved forward by: the period's length. */
    shift: v.number(),
    points: v.array(beforePointValidator),
    /** A longer month's last days, which have no day of the period to be laid over: for a total, never drawn. */
    beyond: v.array(beforePointValidator),
    /** The counted events, in the order of each point's `events`: the chart's own order. */
    events: v.array(v.string()),
  }),
  handler: async (ctx, args) => await readPeriodBeforeChart(ctx, args),
});

/** Its read, for the screen and Ask Hakken's chart alike: the caller's own website only. */
export async function readPeriodBeforeChart(ctx: SiteReader, args: ObjectType<typeof analyticsChartArgs>) {
    const site = await requireMySite(ctx, args.siteId);
    const holdId = site.hold._id;
    const country = await keptCountry(ctx, site.hold, args.country);
    const connection = await connectionOf(ctx, holdId);
    const counted = connection ? countedOf(connection) : [];
    const events = counted.map((event) => event.eventName);
    const [total, totalBefore] = connection?.newestDay && PERIODS_DRAWN_BEFORE.has(args.period)
      ? await Promise.all([
        readSlot(ctx, holdId, slotKey("total", args.period, "NOW", "", country)),
        readSlot(ctx, holdId, slotKey("total", args.period, "BEFORE", "", country)),
      ])
      : [null, null];
    const before = connection?.newestDay ? totalBefore ?? periodRange(args.period, "BEFORE", connection.newestDay) : null;
    // The days each point moves forward by: from the span before's first day to the period's.
    const shift = total && before ? daysBetween(before.from, total.from) : 0;
    const none = { held: false, shift, points: [], beyond: [], events };
    if (!connection || !total || !before) return none;
    const held = await readDayPoints(ctx, connection, "total", args.device, before.from, before.to, country);
    // Every point a day: anything coarser is not the day-for-day line this is.
    if (!held || held.some((point) => point.grain !== "day")) return none;
    const unitsOf = eventUnits(connection);
    // Its place in the span before, laid over the same place in the period.
    const laid = held.map((point) => {
      const row = merged(point.rows)[0] ?? blank("");
      return {
        day: shiftDay(total.from, daysBetween(before.from, point.start)),
        visits: row.visits,
        engaged: row.engaged,
        views: row.views,
        length: row.length,
        conversions: conversionsOf(row, counted).conversions,
        events: events.map((event) => row.counts.get(event) ?? 0),
        eventVisits: events.map((event) => unitsOf(row, event).visits),
        eventTimes: events.map((event) => unitsOf(row, event).times),
      };
    });
    return { held: true, shift, points: laid.filter((point) => point.day <= total.to), beyond: laid.filter((point) => point.day > total.to), events };
}

const campaignPointValidator = v.object({ day: v.string(), lastDay: v.optional(v.string()), visits: v.number(), engaged: v.number(), conversions: v.number(), bought: v.number() });

/**
 * Campaigns' chart (GA28; §18.2 board 17; campaigns-new-page-plan-2026-11-05.md, step 1): the campaigns' figures a day, every
 * campaign added up, or those in one place. From each campaign kept a day, then a week, then a month (ga-stored-figures-plan.md
 * SF12): `live` while the dates reach past what is held, the minutes before a new website's two years are filled. Every point
 * of the period is drawn, one with none as none. Nothing is asked of Google.
 *
 * `before` is the same over the span the dates are set against, on its own dates, for the page's Up or down. `drawn` says whether
 * it can also be drawn as a line under the dates: only on the weeks and months, whose span before is all days. `shift` moves its
 * days over the period's. A month's or a year's span before reaching past what's held is null.
 */
export const analyticsCampaignChart = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: { siteId: v.id("companyWebsites"), period: analyticsPeriodValidator, device: v.string(), country: v.optional(v.string()), cameFrom: picksValidator, campaign: v.optional(v.string()) },
  returns: v.object({
    live: v.boolean(),
    points: v.array(campaignPointValidator),
    before: v.union(v.null(), v.object({ drawn: v.boolean(), shift: v.number(), points: v.array(campaignPointValidator) })),
  }),
  handler: async (ctx, args) => await readCampaignChart(ctx, args),
});

/** Its read, for the screen and Ask Hakken alike: the caller's own website only. Never money. `campaign` is one campaign by its key, for its own page. */
export async function readCampaignChart(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; period: AnalyticsPeriod; device: string; country?: string; cameFrom?: Picks; campaign?: string }) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = site.hold._id;
  const country = await keptCountry(ctx, site.hold, args.country);
  // Each campaign stored a day, then a week, then a month (ga-stored-figures-plan.md SF12), its untagged visits apart.
  const connection = await connectionOf(ctx, holdId);
  const total = connection ? await readSlot(ctx, holdId, slotKey("total", args.period, "NOW", "", country)) : null;
  const held = connection && total ? await readDayPoints(ctx, connection, "campaign", args.device, total.from, total.to, country) : null;
  if (!connection || !total || !held) return { live: Boolean(total), points: [], before: null };
  const counted = countedOf(connection);
  const point = (one: (typeof held)[number]) => {
    const figures = { visits: 0, engaged: 0, conversions: 0, bought: 0 };
    for (const row of one.rows) {
      if (row.key === UNTAGGED) continue;
      if (args.campaign !== undefined && row.key !== args.campaign) continue;
      if (!isPicked(args.cameFrom, cameFromOf(splitChannelKey(row.key).source))) continue;
      figures.visits += row.visits;
      figures.engaged += row.engaged;
      figures.conversions += conversionsOf(row, counted).conversions;
      figures.bought += row.purchases;
    }
    return { day: one.start, ...(one.end !== one.start ? { lastDay: one.end } : {}), ...figures };
  };
  const totalBefore = await readSlot(ctx, holdId, slotKey("total", args.period, "BEFORE", "", country));
  const range = connection.newestDay ? totalBefore ?? periodRange(args.period, "BEFORE", connection.newestDay) : null;
  const heldBefore = range ? await readDayPoints(ctx, connection, "campaign", args.device, range.from, range.to, country) : null;
  return {
    live: false,
    points: held.map(point),
    before: range && heldBefore ? {
      drawn: PERIODS_DRAWN_BEFORE.has(args.period) && heldBefore.every((one) => one.grain === "day"),
      shift: daysBetween(range.from, total.from),
      points: heldBefore.map(point),
    } : null,
  };
}

/** Whole days from one day to another. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
