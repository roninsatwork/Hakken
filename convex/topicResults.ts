import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, type QueryCtx } from "./_generated/server";
import { fileSerpPage, serpSnapshotValidator } from "./siteSerp";
import { lastBuild } from "./topicMap";
import { buildTopics, topicKeywords } from "./topicReads";
import { MENU_FEATURES } from "./utils/coreModules";
import { companyHasFeature } from "./utils/featureSwitchReads";
import { TOPICS_MEASURED } from "./utils/topicCounts";

export { TOPICS_MEASURED };

/**
 * Google's top 20 for the keywords in a website's topics (topical-authority-plan-2026-12-06.md, "Decided 6 December"):
 * its results, questions, related searches and AI Overview, bought in the website's monthly collection for the
 * topics of its newest topic map (`seoCollection.ts`, `topicSteps`). A keyword's page bought that month by anyone, a
 * Tracked keywords check a hundred deep included, is used again and not bought.
 *
 * The topic map is made after the collection, from the keywords it brought, so a website's first collection with
 * Insights on buys none: its topics show with Visibility's places at once, and Google's pages for them come with the
 * next month's collection. A run of its own straight after the topic map was left out (6 December 2026): the run
 * reports, the estimate and the next collection's date all read a company's runs as its monthly collections.
 */


type Reader = Pick<QueryCtx, "db">;

/**
 * Whether a company has Insights on, which is what its topics are made and bought for: switched off for everyone or
 * for the company alone, nothing is sorted or bought.
 */
export async function insightsOn(ctx: Reader, companyId: Id<"companies">): Promise<boolean> {
  return await companyHasFeature(ctx, companyId, MENU_FEATURES.insights);
}

/**
 * Whether a topic keyword's top 20 is still wanted when it goes out (`seoCollectionQueue.ts`): it's Insights' alone, so
 * it is while any company buying it has Insights on.
 */
export async function insightsOnForAny(ctx: Reader, companies: Iterable<Id<"companies">>): Promise<boolean> {
  for (const companyId of companies) if (await insightsOn(ctx, companyId)) return true;
  return false;
}

/** The first moment of the month a time falls in: a month's purchase is keyed by it, so it's one purchase for everyone. */
export function monthStartOf(at: number): number {
  const day = new Date(at);
  return Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), 1);
}

/** The topics a build measures: in the business, most searched first. */
export function measuredTopics<T extends Pick<Doc<"insightTopics">, "inBusiness" | "volume" | "key">>(topics: readonly T[]): T[] {
  return topics.filter((topic) => topic.inBusiness).sort((a, b) => b.volume - a.volume || a.key.localeCompare(b.key)).slice(0, TOPICS_MEASURED);
}

/** The keywords a website's newest topic map wants Google's page for: every keyword in its measured topics, once each. */
export async function topicKeywordsToBuy(ctx: Reader, hold: Doc<"companyWebsites">): Promise<string[]> {
  const build = await lastBuild(ctx, hold._id);
  if (!build) return [];
  const keywords = new Set<string>();
  for (const topic of measuredTopics(await buildTopics(ctx, build._id))) {
    for (const row of await topicKeywords(ctx, build._id, topic.key)) keywords.add(row.keyword);
  }
  return [...keywords];
}

/** Whether Google's page for a keyword, from a place, was filed this month already, by any purchase. */
export async function pageThisMonth(ctx: Reader, keyword: string, locationCode: number, monthStart: number): Promise<boolean> {
  const first = new Date(monthStart).toISOString().slice(0, 10);
  const page = await ctx.db
    .query("siteSerpPages")
    .withIndex("by_keyword_place_day", (q) => q.eq("keyword", keyword).eq("locationCode", locationCode).gte("day", first))
    .first();
  return page !== null;
}

/** One topic keyword's page, filed as Visibility files a results page, and no website's place with it. */
export const fileTopicResults = internalMutation({
  args: {
    pullId: v.id("seoDataPulls"),
    keyword: v.string(),
    locationCode: v.number(),
    day: v.string(),
    serp: serpSnapshotValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    await fileSerpPage(ctx, { pullId: args.pullId, keyword: args.keyword, locationCode: args.locationCode, day: args.day, snapshot: args.serp });
    await ctx.db.patch(args.pullId, { error: undefined });
    return null;
  },
});
