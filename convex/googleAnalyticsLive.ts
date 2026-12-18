import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { moduleAction } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { getActiveCompanyId } from "./authz";
import { isTrackedHold } from "./utils/websitePairing";
import { mainConsoleCountry } from "./searchConsoleCountries";
import { appError } from "./utils/appError";
import { askFunnel, collectPeriod, conversionTargetOf, countryIdOf, openSession, siteOrigin, slotKey, type CollectTarget } from "./googleAnalyticsCollect";
import { perVisitOf } from "./googleAnalyticsRows";
import { FINISHED, PAGE_LISTS, dueJobs, fetchedKey } from "./googleAnalyticsJobs";
import { LIVE_PARTS, emptyRow, packList } from "./googleAnalyticsLists";
import { analyticsListValidator, analyticsPackedRows, analyticsPeriodValidator, customPeriodKey, customRangeOf } from "./googleAnalyticsSchema";
import { CUSTOM_LISTS_KEPT_MS, keptCountry } from "./googleAnalyticsCountries";

/**
 * The one figure a Google Analytics screen still asks Google for
 * (docs/plans/active/ga-stored-figures-plan.md SF1, SF8): an event's people
 * who did it and converted after it, a funnel Google works out for each pair
 * of events. Asked when the event's screen opens, held a week
 * (`googleAnalyticsLive`, kept by `googleAnalyticsCollect.dropLive`). Every
 * other figure is read from what each collection stores; Live, the realtime
 * page, asks Google itself (`googleAnalyticsRealtime.ts`). Only the caller's
 * own website.
 */

/** What a live ask needs: the website, its connection, and the dates of the ready-made period it stands beside. */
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
 * Ask Google for an event's funnel (Anthony, 2026-10-11): the people who did
 * it, and of them who converted after it, when anything else counts. Google's
 * funnel report is still in its alpha: a refusal is held too, so the screen
 * says Google could not answer rather than asking again and again. Answers
 * whether it was asked, or why not.
 */
export const askEventFunnel = moduleAction({
  module: MENU_FEATURES.googleAnalytics,
  args: {
    siteId: v.id("companyWebsites"),
    period: analyticsPeriodValidator,
    device: v.string(),
    /** A home country other than the main one (`fra`); left out for the main one (§18.6.1). */
    country: v.optional(v.string()),
    event: v.string(),
  },
  returns: v.object({ ok: v.boolean(), problem: v.union(v.null(), v.literal("NOT_CONNECTED"), v.literal("GOOGLE_BUSY"), v.literal("GOOGLE_REFUSED")) }),
  handler: async (ctx, args): Promise<{ ok: boolean; problem: null | "NOT_CONNECTED" | "GOOGLE_BUSY" | "GOOGLE_REFUSED" }> => {
    const companyId = getActiveCompanyId(ctx.user);
    if (!companyId) throw appError("NOT_FOUND", "That website is not one your company holds.");
    const found = await ctx.runQuery(internal.googleAnalyticsLive.liveTarget, { companyId: companyId as Id<"companies">, siteId: args.siteId, period: args.period, country: args.country });
    if (!found) return { ok: false, problem: "NOT_CONNECTED" };
    const conversions = found.counted.filter((name) => name !== args.event);
    if (conversions.length === 0) return { ok: true, problem: null };
    const opened = await openSession(ctx, found.connectionId);
    if (!opened.ok) return { ok: false, problem: opened.problem === "GOOGLE_BUSY" ? "GOOGLE_BUSY" : "NOT_CONNECTED" };
    const funnel = await askFunnel(opened.session, found.target.property!, {
      startDate: found.from, endDate: found.to, first: args.event, then: conversions,
      hostNames: found.target.addresses, countries: [found.target.country], ...(args.device ? { device: args.device } : {}),
      // The conversion on the shop too (conversion-addresses-plan.md), the event itself on the website's own address.
      ...(found.target.alsoConverting.length > 0 ? { thenHostNames: [...found.target.addresses, ...found.target.alsoConverting] } : {}),
    });
    const rows = funnel.ok ? [{ ...emptyRow("did"), people: funnel.did }, { ...emptyRow("then"), people: funnel.then }] : [emptyRow("refused")];
    await ctx.runMutation(internal.googleAnalyticsLive.putLive, {
      companyWebsiteId: found.target.companyWebsiteId,
      ask: funnelAsk(args.event, args.period, args.device, found.country),
      parts: packList("event", rows, found.target.events),
      folded: false,
      thresholded: false,
      cut: false,
    });
    return { ok: true, problem: null };
  },
});

/** The website a custom build is for, when the caller's company holds it and Google Analytics is connected: its connection, newest whole day, and when its custom lists were last asked. */
export const customTarget = internalQuery({
  args: { companyId: v.id("companies"), siteId: v.id("companyWebsites"), period: analyticsPeriodValidator },
  returns: v.union(v.null(), v.object({ connectionId: v.id("googleAnalyticsConnections"), newestDay: v.string(), askedAt: v.union(v.number(), v.null()) })),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.siteId);
    if (!hold || hold.companyId !== args.companyId || isTrackedHold(hold)) return null;
    const connection = await ctx.db.query("googleAnalyticsConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", hold._id)).first();
    if (!connection || connection.status !== "CONNECTED" || !connection.property || connection.clearing || !connection.newestDay) return null;
    const slot = await ctx.db.query("googleAnalyticsPeriodSlots").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", hold._id).eq("key", slotKey("total", args.period, "NOW", ""))).first();
    return { connectionId: connection._id, newestDay: connection.newestDay, askedAt: slot?.builtAt ?? null };
  },
});

/**
 * Custom dates' lists (sees-header-and-rolling-dates-plan.md, part two, rule 4): every list a run asks — Google's own
 * answers, people included — for the dates and the same number of days before them, asked of Google when a screen
 * first asks for them and once a day after (the nightly clean-up drops them a day old). About a twentieth of a
 * night's asks, inside the website's allowance (openSession); a refusal stops the build and is said, never retried.
 * The lists land under the custom key, so every screen reads them as it reads a period's.
 */
export const prepareAnalyticsCustom = moduleAction({
  module: MENU_FEATURES.googleAnalytics,
  args: { siteId: v.id("companyWebsites"), from: v.string(), to: v.string() },
  returns: v.object({ building: v.boolean(), problem: v.union(v.null(), v.literal("NOT_CONNECTED"), v.literal("GOOGLE_BUSY"), v.literal("GOOGLE_REFUSED")) }),
  handler: async (ctx, args): Promise<{ building: boolean; problem: null | "NOT_CONNECTED" | "GOOGLE_BUSY" | "GOOGLE_REFUSED" }> => {
    const companyId = getActiveCompanyId(ctx.user);
    if (!companyId) throw appError("NOT_FOUND", "That website is not one your company holds.");
    const period = customPeriodKey({ from: args.from, to: args.to });
    if (!customRangeOf(period)) throw appError("INVALID_INPUT", "Custom dates need a first and a last day, in order.");
    const found = await ctx.runQuery(internal.googleAnalyticsLive.customTarget, { companyId: companyId as Id<"companies">, siteId: args.siteId, period });
    if (!found) return { building: false, problem: "NOT_CONNECTED" };
    if (found.askedAt !== null && Date.now() - found.askedAt < CUSTOM_LISTS_KEPT_MS) return { building: false, problem: null };
    const target = await ctx.runQuery(internal.googleAnalyticsCollect.collectTarget, { connectionId: found.connectionId });
    if (!target?.property) return { building: false, problem: "NOT_CONNECTED" };
    const opened = await openSession(ctx, found.connectionId);
    if (!opened.ok) return { building: false, problem: opened.problem === "GOOGLE_BUSY" ? "GOOGLE_BUSY" : "NOT_CONNECTED" };
    const lists = target.shop ? [...PAGE_LISTS, "product" as const] : PAGE_LISTS;
    for (const which of ["NOW", "BEFORE"] as const) {
      for (const list of lists) {
        const step = await collectPeriod(ctx, opened.session, found.connectionId, target, { list, period, which }, found.newestDay);
        if (!step.ok) return { building: true, problem: step.busy ? "GOOGLE_BUSY" : "GOOGLE_REFUSED" };
      }
    }
    return { building: true, problem: null };
  },
});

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
