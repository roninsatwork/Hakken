import { v } from "convex/values";
import { competitorGapShape, competitorStartsShape } from "./keywordResearchShapes";
import type { QueryCtx } from "./_generated/server";
import type { Id } from "./_generated/dataModel";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { myRivals, requireMySite, type MyRival, type SiteReader } from "./siteAccess";
import { contentGapOf } from "./siteContentGap";
import { websiteIconUrl } from "./websiteIcons";
import type { Site } from "./websiteSiteRows";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * Start from a competitor (boards 1 and 6; docs/plans/active/keyword-
 * research-plan.md): the searches a competitor ranks for that the website
 * does not rank for at all, read from Content gap — what Websites already
 * holds — so nothing is bought. A keyword opened from here is looked up as
 * any other, at the usual cost.
 */

type GapRow = { keyword: string; position: number; volume: number | null; difficulty: number | null; intent: string; traffic: number | null };

/**
 * Each of the website's competitors' gaps, from Content gap as it is worked
 * out when read (`siteContentGap.ts`). Null while the website's keyword copy
 * is being prepared; none for a competitor, which has no Content gap.
 */
async function gapsByRival(ctx: QueryCtx, site: Site, rivals: MyRival[]): Promise<Map<string, GapRow[]> | null> {
  const byRival = new Map<string, GapRow[]>(rivals.map((rival) => [rival.website._id as string, []]));
  if (isTrackedHold(site.hold)) return byRival;
  const gap = await contentGapOf(ctx, { websiteId: site.website._id, place: site.place }, rivals.map((rival) => rival.website._id));
  if (!gap) return null;
  for (const row of gap.rows) {
    for (const rival of row.rivals) {
      byRival.get(rival.websiteId)?.push({
        keyword: row.keyword, position: rival.position, volume: row.volume, difficulty: row.difficulty, intent: row.intent, traffic: rival.traffic,
      });
    }
  }
  return byRival;
}

/** How many keywords a website ranks for in all, from its newest day that says. */
async function organicKeywordsOf(ctx: QueryCtx, websiteId: Id<"websites">, place: number): Promise<number | null> {
  const days = await ctx.db.query("siteDaySummaries").withIndex("by_site_day", (q) => q.eq("websiteId", websiteId).eq("locationCode", place)).order("desc").take(30);
  const day = days.find((entry) => entry.rankedKeywordsTotal !== undefined || entry.keywords !== undefined);
  return day ? day.rankedKeywordsTotal ?? day.keywords ?? null : null;
}

/** Board 1: each competitor of the website, and how many searches it ranks for that the website doesn't. */
export const competitorStarts = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites") },
  returns: competitorStartsShape,
  handler: async (ctx, args) => await readCompetitorStarts(ctx, args.siteId),
});

/** Board 1's rows, for the page and for Ask Hakken's read of it: one read, so the two never differ. */
export async function readCompetitorStarts(ctx: SiteReader & QueryCtx, siteId: Id<"companyWebsites">) {
  const site = await requireMySite(ctx, siteId);
  const rivals = await myRivals(ctx, site);
  const gaps = await gapsByRival(ctx, site, rivals);
  return {
    preparing: gaps === null,
    rivals: await Promise.all(rivals.map(async (rival) => {
      const rows = gaps?.get(rival.website._id) ?? null;
      return {
        rivalSiteId: rival.hold._id,
        host: rival.website.displayHost,
        iconUrl: await websiteIconUrl(ctx, rival.website._id),
        gap: rows?.length ?? null,
        ranksFor: await organicKeywordsOf(ctx, rival.website._id, site.place),
        gapTraffic: rows ? rows.reduce((sum, row) => sum + (row.traffic ?? 0), 0) : null,
      };
    })),
  };
}

/** Board 6: one competitor's gap, the most searched first. */
export const competitorGap = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites"), rivalSiteId: v.id("companyWebsites") },
  returns: competitorGapShape,
  handler: async (ctx, args) => await readCompetitorGap(ctx, args.siteId, args.rivalSiteId),
});

/** Board 6's competitor, for the page and for Ask Hakken's read of it. Null for a website that isn't one of its competitors. */
export async function readCompetitorGap(ctx: SiteReader & QueryCtx, siteId: Id<"companyWebsites">, rivalSiteId: Id<"companyWebsites">) {
  const site = await requireMySite(ctx, siteId);
  const rivals = await myRivals(ctx, site);
  const rival = rivals.find((entry) => entry.hold._id === rivalSiteId);
  if (!rival) return null;
  const gaps = await gapsByRival(ctx, site, rivals);
  const rows = (gaps?.get(rival.website._id) ?? []).sort((left, right) => (right.volume ?? -1) - (left.volume ?? -1));
  return {
    host: site.website.displayHost,
    rivalHost: rival.website.displayHost,
    locationCode: site.place,
    preparing: gaps === null,
    ranksFor: await organicKeywordsOf(ctx, rival.website._id, site.place),
    /** The visits a month these searches bring the competitor, as DataForSEO estimates them. */
    visits: gaps === null ? null : rows.reduce((sum, row) => sum + (row.traffic ?? 0), 0),
    rows,
  };
}
