import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalQuery } from "./_generated/server";
import { searchConsoleTables } from "./searchConsoleSchema";
import { firstPartOf, holdingPeriod } from "./searchConsolePeriodReads";
import { appError } from "./utils/appError";
import { decodePages } from "./holdPageRefs";
import { conversionsOf, countedOf } from "./googleAnalyticsRows";
import { EVERY_DEVICE, slotKey, unpackPart, type PackedPart } from "./googleAnalyticsLists";
import { SERIES_PERIOD } from "./googleAnalyticsSchema";
import { PURCHASE_EVENT } from "./utils/analyticsEvents";
import { normalisePage } from "./utils/pageClassification";

/**
 * What the site structure review reads, each a part at a time so a website five times More Handles' size never runs a
 * read out of its 64MB (AGENTS.md, "What Hakken sees": "read such a list a part at a time"). Only what the sections
 * saved: Insights asks Google for nothing (AGENTS.md, Anthony 2026-10-29). The run (`structureReviewSteps.ts`) puts
 * the parts together and hands the rows to the rules (`utils/structureReview.ts`).
 */

/** The landing pages' list the review reads: a year, every device. */
export const LANDING_KEY = slotKey("landing", SERIES_PERIOD, "NOW", EVERY_DEVICE);

/** The most pages a titles read names at once. */
export const TITLES_AT_ONCE = 100;

export const reviewTarget = internalQuery({
  args: { holdId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({
    companyId: v.id("companies"),
    websiteId: v.id("websites"),
    host: v.string(),
    searchConsole: v.boolean(),
    analytics: v.boolean(),
    saleWord: v.union(v.literal("SALES"), v.literal("CONVERSIONS")),
    currency: v.union(v.string(), v.null()),
  })),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.holdId);
    const website = hold ? await ctx.db.get(hold.websiteId) : null;
    if (!hold || !website) return null;
    const consoleLink = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.holdId)).first();
    const analytics = await ctx.db.query("googleAnalyticsConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.holdId)).first();
    const counted = analytics ? countedOf(analytics) : [];
    return {
      companyId: hold.companyId,
      websiteId: hold.websiteId,
      host: website.displayHost ?? website.host,
      searchConsole: consoleLink?.status === "CONNECTED",
      analytics: Boolean(analytics?.property),
      // A shop counts its purchases, and its review says sales; anything else says its Conversions.
      saleWord: counted.some((event) => event.eventName === PURCHASE_EVENT) ? "SALES" as const : "CONVERSIONS" as const,
      currency: analytics?.currency ?? null,
    };
  },
});

const storedPartValidator = v.object({ _id: v.id("searchConsolePeriods"), _creationTime: v.number(), ...searchConsoleTables.searchConsolePeriods.validator.fields });

/** One stored part of a saved Search Console list, from the same complete build as the part before it. */
export const reviewListPart = internalQuery({
  args: {
    holdId: v.id("companyWebsites"),
    list: v.union(v.literal("competing"), v.literal("query"), v.literal("page")),
    period: v.union(v.literal("last12Months"), v.literal("last3Months")),
    which: v.union(v.literal("NOW"), v.literal("BEFORE")),
    part: v.number(),
    builtAt: v.optional(v.number()),
  },
  returns: v.union(v.null(), storedPartValidator),
  handler: async (ctx, args): Promise<Doc<"searchConsolePeriods"> | null> => {
    const period = await holdingPeriod(ctx, { companyWebsiteId: args.holdId, country: undefined, searchType: "web", list: args.list }, args.period);
    const first = await firstPartOf(ctx, args.holdId, undefined, "web", args.list, period, args.which);
    if (!first) return null;
    if (args.builtAt !== undefined && first.builtAt !== args.builtAt) throw appError("CONFLICT", "Search Console changed while the review was reading it; the step runs again.");
    if (args.part === 0) return first;
    const part = await ctx.db.query("searchConsolePeriods")
      .withIndex("by_hold_slot_built", (q) => q.eq("companyWebsiteId", args.holdId).eq("country", undefined).eq("searchType", "web").eq("list", args.list)
        .eq("period", period).eq("which", args.which).eq("builtAt", first.builtAt).eq("part", args.part))
      .first();
    if (!part) {
      const later = await ctx.db.query("searchConsolePeriods")
        .withIndex("by_hold_slot_built", (q) => q.eq("companyWebsiteId", args.holdId).eq("country", undefined).eq("searchType", "web").eq("list", args.list)
          .eq("period", period).eq("which", args.which).eq("builtAt", first.builtAt).gt("part", args.part))
        .first();
      if (later) throw appError("UPSTREAM_FAILURE", "The saved Search Console list is incomplete.");
    }
    return part;
  },
});

/** One part of the year's landing pages: each page's visits, its sales or Conversions, and what they were worth. */
export const reviewLandingPart = internalQuery({
  args: { holdId: v.id("companyWebsites"), part: v.number() },
  returns: v.union(v.null(), v.object({
    parts: v.number(),
    from: v.string(),
    to: v.string(),
    rows: v.array(v.object({ path: v.string(), visits: v.number(), sales: v.number(), worth: v.number() })),
  })),
  handler: async (ctx, args) => {
    const connection = await ctx.db.query("googleAnalyticsConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.holdId)).first();
    if (!connection?.property) return null;
    const slot = await ctx.db.query("googleAnalyticsPeriodSlots").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", args.holdId).eq("key", LANDING_KEY)).first();
    if (!slot) return null;
    const stored = args.part < slot.parts
      ? (await ctx.db.query("googleAnalyticsPeriods")
        .withIndex("by_hold_key_slot_part", (q) => q.eq("companyWebsiteId", args.holdId).eq("key", LANDING_KEY).eq("slot", slot.slot).eq("part", args.part))
        .first()) as PackedPart | null
      : null;
    if (!stored) return { parts: slot.parts, from: slot.from, to: slot.to, rows: [] };
    const counted = countedOf(connection);
    const shop = counted.some((event) => event.eventName === PURCHASE_EVENT);
    const rows = unpackPart(stored);
    const addresses = await decodePages(ctx, args.holdId, rows.map((row) => row.key));
    return {
      parts: slot.parts,
      from: slot.from,
      to: slot.to,
      rows: rows.map((row, at) => {
        const made = shop ? { conversions: row.purchases, value: row.revenue } : conversionsOf(row, counted);
        return { path: addresses[at] ?? row.key, visits: row.visits, sales: made.conversions, worth: made.value };
      }),
    };
  },
});

/** The saved titles of a few pages, for their names in the review. */
export const reviewTitles = internalQuery({
  args: { holdId: v.id("companyWebsites"), paths: v.array(v.string()) },
  returns: v.array(v.object({ path: v.string(), title: v.union(v.string(), v.null()) })),
  handler: async (ctx, args) => {
    if (args.paths.length > TITLES_AT_ONCE) throw appError("INVALID_INPUT", `Read at most ${TITLES_AT_ONCE} page titles at once.`);
    const out: Array<{ path: string; title: string | null }> = [];
    for (const path of args.paths) {
      let title: string | null = null;
      for (const page of new Set([path, normalisePage(path), `${normalisePage(path)}/`])) {
        const held = await ctx.db.query("holdPages").withIndex("by_hold_page", (q) => q.eq("companyWebsiteId", args.holdId).eq("page", page)).first();
        if (held?.title) { title = held.title; break; }
      }
      out.push({ path, title });
    }
    return out;
  },
});

/** Page decisions' newest verdict on each page, so the review and Page decisions never disagree. */
export const reviewVerdicts = internalQuery({
  args: { holdId: v.id("companyWebsites"), part: v.number() },
  returns: v.union(v.null(), v.array(v.object({ path: v.string(), verdict: v.string() }))),
  handler: async (ctx, args) => {
    const held = await ctx.db.query("insightPageDecisions").withIndex("by_hold_part", (q) => q.eq("companyWebsiteId", args.holdId).eq("part", args.part)).first();
    return held ? held.decisions.map((decision) => ({ path: decision.path, verdict: decision.verdict })) : null;
  },
});
