import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import { isTrackedHold } from "./utils/websitePairing";
import { mainConsoleCountry } from "./searchConsoleCountries";
import { collectPeriod, conversionTargetOf, countryIdOf, openSession, siteOrigin, slotKey, type CollectTarget } from "./googleAnalyticsCollect";
import { perVisitOf } from "./googleAnalyticsRows";
import { FINISHED, dueJobs, fetchedKey } from "./googleAnalyticsJobs";
import { LIVE_PARTS } from "./googleAnalyticsLists";
import { analyticsListValidator, analyticsPackedRows, analyticsPeriodValidator } from "./googleAnalyticsSchema";
import { keptCountry } from "./googleAnalyticsCountries";

/**
 * The figures kept apart from the ready-made lists (docs/plans/active/ga-stored-figures-plan.md SF8): the people who did an
 * event and converted after it, a funnel Google works out for each event. The night's run asks them all since 18 December 2026
 * (`googleAnalyticsActionFunnels.ts`; Anthony: "move to overnight"), where an event's screen asked when it opened. No screen
 * asks Google but Live (`googleAnalyticsRealtime.ts`). Custom dates' lists, asked while someone waited, went the same day.
 */

/** What Live's ask needs (`googleAnalyticsRealtime.ts`): the website, its connection, and the dates of the ready-made period it stands beside. */
export const liveTarget = internalQuery({
  args: { companyId: v.id("companies"), siteId: v.id("companyWebsites"), period: analyticsPeriodValidator, country: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.siteId);
    if (!hold || hold.companyId !== args.companyId || isTrackedHold(hold)) return null;
    const connection = await ctx.db
      .query("googleAnalyticsConnections")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", hold._id))
      .first();
    if (!connection || connection.status !== "CONNECTED" || !connection.property || connection.clearing) return null;
    // The home country asked for, as its lists are named; a country the website does not keep reads as the main one (§18.6.1).
    const country = await keptCountry(ctx, hold, args.country);
    const slot = await ctx.db
      .query("googleAnalyticsPeriodSlots")
      .withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", hold._id).eq("key", slotKey("total", args.period, "NOW", "", country)))
      .first();
    if (!slot) return null;
    const website = await ctx.db.get(hold.websiteId);
    const addresses = connection.addresses ?? (website ? [website.host] : []);
    const conversion = conversionTargetOf(connection);
    const target: CollectTarget = {
      status: connection.status,
      clearing: false,
      owned: true,
      companyWebsiteId: hold._id,
      property: connection.property,
      addresses,
      origin: siteOrigin(addresses, website?.host ?? ""),
      timeZone: connection.timeZone ?? "Europe/London",
      events: (connection.events ?? []).map((event) => event.eventName),
      counted: (connection.events ?? []).filter((event) => event.counted).map((event) => event.eventName),
      perVisit: perVisitOf(connection),
      ...conversion,
      newestDay: connection.newestDay,
      oldestDay: connection.oldestDay,
      pagesHeld: connection.pageHistoryFrom !== undefined,
      weeklyPeriodsAt: connection.weeklyPeriodsAt,
      periodsFetched: connection.periodsFetched ?? [],
      country: countryIdOf(country || mainConsoleCountry(hold)),
      others: [],
      countryHistory: [],
      untitled: false,
      shop: connection.shop === true || conversion.salesElsewhere,
      shopNoted: connection.shop === true,
      fillsReached: [],
      eventless: false,
    };
    // What counts as a conversion: an event's screen asks who converted after it (§18.6.5).
    const counted = (connection.events ?? []).filter((event) => event.counted).map((event) => event.eventName);
    return { connectionId: connection._id, target, from: slot.from, to: slot.to, country, counted };
  },
});

const packedPartValidator = v.object(analyticsPackedRows);

/** A live list, written whole: what was asked under the same name before goes. */
export const putLive = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    ask: v.string(),
    parts: v.array(packedPartValidator),
    folded: v.boolean(),
    thresholded: v.boolean(),
    cut: v.boolean(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const old of await ctx.db
      .query("googleAnalyticsLive")
      .withIndex("by_hold_ask_part", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("ask", args.ask))
      .take(LIVE_PARTS)) {
      await ctx.db.delete(old._id);
    }
    const flags = { folded: args.folded || undefined, thresholded: args.thresholded || undefined, cut: args.cut || undefined };
    for (const [part, packed] of args.parts.entries()) {
      await ctx.db.insert("googleAnalyticsLive", {
        companyWebsiteId: args.companyWebsiteId, ask: args.ask, part, parts: args.parts.length, ...packed, ...flags, askedAt: Date.now(),
      });
    }
    return null;
  },
});

/**
 * The name an event's funnel is held under (§18.6.5): the people who did it
 * and converted after it, for the date range, device and home country —
 * named without its dates, so a collection's new day keeps it its week (SF8).
 */
export function funnelAsk(event: string, period: string, device: string, country = ""): string {
  return `funnel:${event}|${period}|${device}${country ? `|${country}` : ""}`;
}

/**
 * One list filled now for one website, for every period the screens offer, from the command line (Anthony,
 * 2026-11-01: "run that single collection now"): a list added to the nightly run fills here without waiting for the
 * night. The main home country only; the run fills the rest. Inside the website's allowance (openSession); the first
 * refusal stops it and is said, never retried.
 */
export const fillListNow = internalAction({
  args: { connectionId: v.id("googleAnalyticsConnections"), list: analyticsListValidator },
  returns: v.object({ jobs: v.number(), rows: v.number(), requests: v.number(), problem: v.union(v.null(), v.string()) }),
  handler: async (ctx, args): Promise<{ jobs: number; rows: number; requests: number; problem: string | null }> => {
    const target: CollectTarget | null = await ctx.runQuery(internal.googleAnalyticsCollect.collectTarget, { connectionId: args.connectionId });
    if (!target?.owned || target.status !== "CONNECTED" || target.clearing || !target.property || !target.newestDay) {
      return { jobs: 0, rows: 0, requests: 0, problem: "This website has no ready Analytics connection." };
    }
    const opened = await openSession(ctx, args.connectionId);
    if (!opened.ok) return { jobs: 0, rows: 0, requests: 0, problem: opened.problem };
    const jobs = dueJobs({ weeklyPeriodsAt: undefined, shop: target.shop }, Date.now(), [], target.newestDay, FINISHED.map((period) => fetchedKey(period)))
      .filter((job) => job.list === args.list);
    let rows = 0;
    for (const job of jobs) {
      const step = await collectPeriod(ctx, opened.session, args.connectionId, target, job, target.newestDay);
      if (!step.ok) return { jobs: jobs.length, rows, requests: opened.session.requests, problem: step.busy ? "GOOGLE_BUSY" : "GOOGLE_REFUSED" };
      rows += step.rows;
    }
    return { jobs: jobs.length, rows, requests: opened.session.requests, problem: null };
  },
});
