import { v } from "convex/values";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type QueryCtx } from "./_generated/server";
import { fileSerpPage, serpSnapshotValidator } from "./siteSerp";
import { MENU_FEATURES } from "./utils/coreModules";
import { companyHasFeature } from "./utils/featureSwitchReads";

/**
 * Whether a company has Insights on, and the filing of Google's top 20 for the keywords in its topics. Those results were
 * bought with the monthly collection for the topic pages, which went on 9 December 2026, and nothing has been bought for
 * them since: only what was already bought is filed.
 */

type Reader = Pick<QueryCtx, "db">;

/**
 * Whether a company has Insights on, which is what its topics are made and bought for: switched off for everyone or
 * for the company alone, nothing is sorted or bought.
 */
export async function insightsOn(ctx: Reader, companyId: Id<"companies">): Promise<boolean> {
  return await companyHasFeature(ctx, companyId, MENU_FEATURES.insights);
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
