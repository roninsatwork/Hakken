import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { MAP_RESULTS_OPERATION, findSeoOperation, mapResultsParams } from "./dataForSeoRegistry";
import { buildSeoIdempotencyKey } from "./seoIdempotency";
import { normaliseKeyword } from "./seoJudgments";
import { DEFAULT_LOCATION_CODE } from "./utils/seoLocations";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * Google's first page for the searches on a website's topical maps, bought by Visibility (topical-maps-full-map-plan-2026-12-11.md,
 * step 2; Anthony, 7 December 2026: "if we need more data we strengthen the pillar it comes from"). Each is filed as Visibility
 * files a results page (`siteSerpPages`), with Google's questions and related searches, and shared: a search whose page anyone
 * bought this month, for any company or section, isn't bought again. Queued and sent at once, as searches a month are
 * (`searchVolumes.askVolumesFor`); a map waits for them, looking every few minutes.
 */

/** The first day of the month a time falls in, "2026-12-01": a search's page filed since then is this month's. */
export const monthFirstDay = (at: number) => `${new Date(at).toISOString().slice(0, 7)}-01`;

/** Whether a search's page was filed this month, by any purchase. */
async function filedSince(ctx: MutationCtx, keyword: string, locationCode: number, firstDay: string): Promise<boolean> {
  const page = await ctx.db.query("siteSerpPages").withIndex("by_keyword_place_day", (q) => q.eq("keyword", keyword).eq("locationCode", locationCode).gte("day", firstDay)).first();
  return page !== null;
}

/**
 * The searches whose first page isn't held this month, queued for the collector and sent now. Keyed by the search, the
 * place and the month alone, so two companies' maps asking for one search buy it once. Returns how many were asked for.
 */
export async function askMapResultsFor(ctx: MutationCtx, hold: Doc<"companyWebsites">, searches: readonly string[], at: number): Promise<number> {
  if (isTrackedHold(hold)) return 0;
  const website = await ctx.db.get(hold.websiteId);
  const operation = findSeoOperation(MAP_RESULTS_OPERATION);
  if (!website || !operation) return 0;
  const locationCode = hold.locationCode ?? DEFAULT_LOCATION_CODE;
  const firstDay = monthFirstDay(at);
  const monthStart = Date.parse(`${firstDay}T00:00:00Z`);
  let asked = 0;
  for (const keyword of new Set(searches.map(normaliseKeyword).filter(Boolean))) {
    if (await filedSince(ctx, keyword, locationCode, firstDay)) continue;
    const params = mapResultsParams(keyword, locationCode);
    const idempotencyKey = buildSeoIdempotencyKey({ operationId: operation.id, websiteId: "maps", params, cycleStartedAt: monthStart });
    const held = await ctx.db.query("seoDataPulls").withIndex("by_idempotency", (q) => q.eq("idempotencyKey", idempotencyKey)).first();
    if (held && held.status !== "FAILED") continue;
    await ctx.db.insert("seoDataPulls", {
      operationId: operation.id, family: operation.family, mode: operation.mode, target: website.host, websiteId: hold.websiteId, companyId: hold.companyId,
      taskArgsJson: JSON.stringify(params), status: "PENDING", tag: idempotencyKey, idempotencyKey, dueAt: at, attempts: 0, costUsd: 0, sandbox: false, submittedAt: at,
      // Making a map is part of the core software fee: charged to no one's credits.
      coreFee: true,
    });
    asked += 1;
  }
  // Queued, and sent now: a Collector sending takes them in; with none going, one starts.
  if (asked > 0) await ctx.scheduler.runAfter(0, internal.seoAgentRuns.sendIfWaiting, {});
  return asked;
}

/** Results of Google's first page the map reads: its top 10. */
const TOP_RESULTS = 10;

const heldPage = v.object({
  search: v.string(),
  day: v.string(),
  results: v.array(v.object({ position: v.number(), domain: v.string(), url: v.optional(v.string()) })),
  questions: v.array(v.string()),
  related: v.array(v.string()),
});

/** A search's newest first page filed since `firstDay`, as the map reads it, or null where none is. */
export async function firstPageHeld(ctx: { db: QueryCtx["db"] }, search: string, locationCode: number, firstDay: string) {
  const keyword = normaliseKeyword(search);
  const page = await ctx.db.query("siteSerpPages").withIndex("by_keyword_place_day", (q) => q.eq("keyword", keyword).eq("locationCode", locationCode).gte("day", firstDay)).order("desc").first();
  return page ? { search, day: page.day, results: page.results.slice(0, TOP_RESULTS), questions: page.questions, related: page.related } : null;
}

/** Each search's newest first page filed since `firstDay`, as the map reads it. A search with none this month is left out. */
export const mapResultsHeldInternal = internalQuery({
  args: { searches: v.array(v.string()), locationCode: v.number(), firstDay: v.string() },
  returns: v.array(heldPage),
  handler: async (ctx, args) => {
    const pages = [];
    for (const search of args.searches) {
      const page = await firstPageHeld(ctx, search, args.locationCode, args.firstDay);
      if (page) pages.push(page);
    }
    return pages;
  },
});
