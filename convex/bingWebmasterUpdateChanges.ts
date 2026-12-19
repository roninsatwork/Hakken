import { v } from "convex/values";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite } from "./siteAccess";
import { checkedRange } from "./searchConsoleReads";
import { bingDaysBetween } from "./bingWebmasterReads";
import { siteSpan } from "./searchConsoleUpdateChanges";
import { changesIn } from "./updateChanges";
import { updateChangeValidator, type Parts } from "./utils/updateChanges";

/**
 * Bing's charts while a Google update ran, and on the days each is set against (google-update-lengths-plan-2026-12-19.md):
 * the website's clicks, impressions, pages read and errors on Bing, and its clicks from Google for the charts that set the two
 * side by side. From Bing's day totals, kept for good. A keyword or a page on Bing has no figure for each day, only weeks.
 */
export const bingUpdates = moduleQuery({
  module: MENU_FEATURES.bingWebmaster,
  args: { siteId: v.id("companyWebsites"), from: v.string(), to: v.string(), google: v.optional(v.boolean()) },
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args) => {
    checkedRange(args.from, args.to);
    const site = await requireMySite(ctx, args.siteId);
    const connection = await ctx.db.query("bingConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", site.hold._id)).first();
    return await changesIn(ctx, args, connection?.newestDay, async (days) => {
      if (!connection?.oldestDay || days.from < connection.oldestDay) return null;
      const parts: Parts = { clicks: 0, impressions: 0, crawled: 0, errors: 0 };
      for (const day of await bingDaysBetween(ctx, site.hold._id, days.from, days.to)) {
        parts.clicks += day.clicks ?? 0;
        parts.impressions += day.impressions ?? 0;
        parts.crawled += day.crawl?.crawled ?? 0;
        parts.errors += day.crawl?.errors ?? 0;
      }
      if (!args.google) return parts;
      // Beside Google's only where Search Console holds the days: a share of part of them would be a change that never happened.
      const google = await siteSpan(ctx, site.hold._id, "web", undefined, days);
      return google && { ...parts, google: google.clicks };
    });
  },
});
