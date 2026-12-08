import { v } from "convex/values";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { DAY_BEFORE_PERIODS } from "./utils/calendarPeriods";
import { requireMySite } from "./siteAccess";
import { isPageRef } from "./holdPageRefs";
import { periodRange, slotKey } from "./googleAnalyticsCollect";
import { keptCountry } from "./googleAnalyticsCountries";
import { shiftDay } from "./searchConsoleDays";
import { splitChannelKey, type ListRow, type PartOnly } from "./googleAnalyticsLists";
import { analyticsPeriodValidator } from "./googleAnalyticsSchema";
import { connectionOf, conversionsOf, countedOf, readFor, readSlot } from "./googleAnalyticsRows";
import { readPageSeries } from "./googleAnalyticsPageSeries";
import { eachLandingByChannel } from "./googleAnalyticsChannelReads";
import { landingKeyOf } from "./googleAnalyticsPageNumbers";

/**
 * A page's own conversions on its All pages screen, under "Views a day"
 * (Anthony, 2026-10-20: "add the same graph style to the page detail screen
 * … using the data just for the individual page", and Conversions' squares
 * "aligned to this page"): the visits that started on it and the conversions
 * they went on to make, a day at a time, against the days just before; and
 * those conversions by the channel the visits came from. Read from what every
 * collection keeps — each page over time as a landing page
 * (ga-stored-figures-plan.md SF5) and the landing pages by channel
 * Conversions' squares read (CV3) — so nothing is asked of Google. Only the
 * caller's own website (`requireMySite`).
 */

const pageArgs = { siteId: v.id("companyWebsites"), page: v.string(), period: analyticsPeriodValidator, device: v.string(), country: v.optional(v.string()) };

/** The periods drawn with the span before beside them, day for day: the weeks, 2 weeks and months, as Conversions' chart. */
const PERIODS_DRAWN_BEFORE = DAY_BEFORE_PERIODS;

const pointValidator = v.object({ day: v.string(), lastDay: v.optional(v.string()), visits: v.number(), conversions: v.number(), events: v.array(v.number()) });

/**
 * The page's "Visits needed for one conversion": its visits as a landing page
 * and their conversions a point at the grain held — a day for 90 days, then a
 * week, then a month — each counted kind's own count beside them, for the tick
 * boxes; for the weeks and months the span before, each day dated onto the day it is
 * laid over; and the period's figures as the screen's "Visits that started
 * here" counts them, now and before, so the words and the figures agree.
 * `live` while the page's days are not held yet.
 */
export const analyticsPageVisitsPerConversion = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: pageArgs,
  returns: v.object({
    live: v.boolean(),
    /** The counted events, in the order of each point's `events`. */
    events: v.array(v.string()),
    points: v.array(pointValidator),
    before: v.union(v.null(), v.object({ shift: v.number(), points: v.array(pointValidator) })),
    figures: v.union(v.null(), v.object({
      visits: v.number(),
      visitsBefore: v.union(v.number(), v.null()),
      kinds: v.array(v.object({ eventName: v.string(), count: v.number(), countBefore: v.union(v.number(), v.null()) })),
    })),
  }),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const holdId = site.hold._id;
    const country = await keptCountry(ctx, site.hold, args.country);
    const connection = await connectionOf(ctx, holdId);
    const counted = connection ? countedOf(connection) : [];
    const events = counted.map((event) => event.eventName);
    const none = { live: false, events, points: [], before: null, figures: null };
    if (!connection?.newestDay || !isPageRef(args.page)) return none;
    // The ready-made period's dates, as "Views a day" beside it is drawn over.
    const total = await readSlot(ctx, holdId, slotKey("total", args.period, "NOW", "", country));
    if (!total) return none;
    const pointOf = (day: string, row: ListRow, lastDay?: string) => ({
      day,
      ...(lastDay && lastDay !== day ? { lastDay } : {}),
      visits: row.visits,
      conversions: conversionsOf(row, counted).conversions,
      events: events.map((event) => row.counts.get(event) ?? 0),
    });
    const stored = await readPageSeries(ctx, connection, "landing", args.page, args.device, total.from, total.to, country);
    if (!stored) return { ...none, live: true };
    // The span the period is set against (calendar-periods-plan.md, phase 6), each of its days laid over the same day
    // of the period, its first over the first.
    const totalBefore = PERIODS_DRAWN_BEFORE.has(args.period) ? await readSlot(ctx, holdId, slotKey("total", args.period, "BEFORE", "", country)) : null;
    const beforeRange = PERIODS_DRAWN_BEFORE.has(args.period) && connection.newestDay ? totalBefore ?? periodRange(args.period, "BEFORE", connection.newestDay) : null;
    const shift = beforeRange ? daysBetween(beforeRange.from, total.from) : 0;
    const earlier = beforeRange
      ? await readPageSeries(ctx, connection, "landing", args.page, args.device, beforeRange.from, beforeRange.to, country)
      : null;
    // The landing pages' ready-made lists, as the screen's "Visits that started here" reads them (PS1).
    const now = await readFor(ctx, holdId, "landing", args.period, "NOW", args.device, undefined, country);
    const was = await readFor(ctx, holdId, "landing", args.period, "BEFORE", args.device, undefined, country);
    const own = now && now !== "LIVE" ? now.rows.find((row) => row.key === args.page) ?? null : null;
    const ownBefore = was && was !== "LIVE" ? was.rows.find((row) => row.key === args.page) ?? null : null;
    const heldBefore = was !== null && was !== "LIVE";
    return {
      live: false,
      events,
      points: stored.map((point) => pointOf(point.start, point.row, point.end)),
      // Every point a day: anything coarser is not the day-for-day line this is.
      before: earlier && earlier.every((point) => point.grain === "day")
        ? { shift, points: earlier.map((point) => pointOf(shiftDay(total.from, shift + daysBetween(total.from, point.start)), point.row)) }
        : null,
      figures: now && now !== "LIVE" ? {
        visits: own?.visits ?? 0,
        visitsBefore: heldBefore ? ownBefore?.visits ?? 0 : null,
        kinds: events.map((eventName) => ({
          eventName,
          count: own?.counts.get(eventName) ?? 0,
          countBefore: heldBefore ? ownBefore?.counts.get(eventName) ?? 0 : null,
        })),
      } : null,
    };
  },
});

/**
 * The page's conversions by channel, Conversions' squares "aligned to this
 * page": each counted kind, happened or not, and each key event not counted
 * that happened, down the side; each channel whose visits started here
 * across, the most visits first; each square that event's count from visits
 * that came from that channel and started here. Each channel's visits that
 * started here and their conversions beside the whole website's from the same
 * channel, for its bars ("it's the channels I want"). From the same landing
 * pages by channel Conversions' squares read, so they all say one thing. Null
 * until that list is kept.
 *
 * Since 2026-10-29 (conversion-charts-plan.md) each square carries both units
 * — the visits that made the conversion and the times it happened — and the
 * span before's, so the page's screen draws the Conversions map with Count and
 * Compare. A row kept before the two units were stored carries Google's own
 * count, which stands in for both until the next night's run.
 */
export const analyticsPageConversionGrid = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: pageArgs,
  returns: v.union(v.null(), v.object({
    /** One device's landing pages by channel not kept yet: every device's are shown. */
    everyDevice: v.boolean(),
    /** Whether the span before's landing pages by channel are held, so Compare can show each square's change. */
    hasBefore: v.boolean(),
    /** Whether the rows carry both units yet. */
    bothUnits: v.boolean(),
    /** Each channel's visits that started here and their counted conversions; the whole website's from it beside them. */
    channels: v.array(v.object({ channel: v.string(), visits: v.number(), visitsBefore: v.union(v.number(), v.null()), conversions: v.number(), websiteVisits: v.number(), websiteConversions: v.number() })),
    /** Each row's `count` is Google's own count over the channels; its cells carry both units, and the span before's. */
    rows: v.array(v.object({
      eventName: v.string(),
      counted: v.boolean(),
      count: v.number(),
      cells: v.array(v.object({ visits: v.number(), times: v.number(), visitsBefore: v.union(v.number(), v.null()), timesBefore: v.union(v.number(), v.null()) })),
    })),
  })),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const holdId = site.hold._id;
    const country = await keptCountry(ctx, site.hold, args.country);
    const connection = await connectionOf(ctx, holdId);
    if (!connection?.newestDay || !isPageRef(args.page)) return null;
    const countedEvents = countedOf(connection);
    // Every page's visits and conversions from each channel, the website's, read a part at a time with the counted
    // events alone; then this page's own rows whole, now and before (2026-11-04: read whole as rows, a year's landing
    // pages by channel ran this out of its 64MB from Last 3 months on More Handles).
    const pages = new Set<string>();
    const website = new Map<string, { visits: number; conversions: number }>();
    const byChannel = await eachLandingByChannel(ctx, holdId, args.period, "NOW", country, args.device, { events: new Set(countedEvents.map((event) => event.eventName)) }, (row) => {
      const { channel: page, source: channel } = splitChannelKey(row.key);
      pages.add(page);
      const whole = website.get(channel) ?? website.set(channel, { visits: 0, conversions: 0 }).get(channel)!;
      whole.visits += row.visits;
      whole.conversions += conversionsOf(row, countedEvents).conversions;
    });
    if (!byChannel) return null;
    // The landing pages' number for it: its own, or its address without the trailing slash's (`landingKeyOf`).
    const landed = await landingKeyOf(ctx, holdId, args.page, [...pages]);
    const whole: PartOnly = { events: null, units: true, zeros: true, keep: (page) => page === landed };
    // This page's rows, one a channel: keyed page then channel.
    const own = new Map<string, ListRow>();
    await eachLandingByChannel(ctx, holdId, args.period, "NOW", country, args.device, whole, (row) => {
      const { channel: page, source: channel } = splitChannelKey(row.key);
      if (page === landed && row.visits > 0) own.set(channel, row);
    });
    // The span before's rows for this page, a channel each, where that span is held.
    const ownBefore = new Map<string, ListRow>();
    const wasByChannel = await eachLandingByChannel(ctx, holdId, args.period, "BEFORE", country, args.device, whole, (row) => {
      const { channel: page, source: channel } = splitChannelKey(row.key);
      if (page === landed) ownBefore.set(channel, row);
    });
    const hasBefore = wasByChannel !== null;
    const channels = [...own.entries()].sort((left, right) => right[1].visits - left[1].visits || left[0].localeCompare(right[0]));
    // A square's two units: the visits with the event and its times, Google's own count standing in for both on an older row.
    const unitsOf = (row: ListRow | undefined, event: string) => {
      const count = row?.counts.get(event) ?? 0;
      return { visits: row?.eventVisits?.get(event) ?? count, times: row?.eventTimes?.get(event) ?? count };
    };
    const countOf = (event: string) => channels.reduce((sum, [, row]) => sum + (row.counts.get(event) ?? 0), 0);
    const counted = countedEvents.map((event) => event.eventName);
    const countedNames = new Set(counted);
    const notCounted = (connection.events ?? []).map((event) => event.eventName).filter((event) => !countedNames.has(event) && countOf(event) > 0);
    const byCount = (left: string, right: string) => countOf(right) - countOf(left);
    return {
      everyDevice: byChannel.everyDevice,
      hasBefore,
      bothUnits: channels.some(([, row]) => (row.eventVisits?.size ?? 0) > 0),
      channels: channels.map(([channel, row]) => ({
        channel,
        visits: row.visits,
        visitsBefore: hasBefore ? ownBefore.get(channel)?.visits ?? 0 : null,
        conversions: conversionsOf(row, countedEvents).conversions,
        websiteVisits: website.get(channel)?.visits ?? 0,
        websiteConversions: website.get(channel)?.conversions ?? 0,
      })),
      rows: [...[...counted].sort(byCount).map((event) => ({ event, counted: true })), ...notCounted.sort(byCount).map((event) => ({ event, counted: false }))]
        .map(({ event, counted: isCounted }) => ({
          eventName: event,
          counted: isCounted,
          count: countOf(event),
          cells: channels.map(([channel, row]) => {
            const now = unitsOf(row, event);
            const before = hasBefore ? unitsOf(ownBefore.get(channel), event) : null;
            return { visits: now.visits, times: now.times, visitsBefore: before?.visits ?? null, timesBefore: before?.times ?? null };
          }),
        })),
    };
  },
});

/** Whole days from one day to another. */
function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
