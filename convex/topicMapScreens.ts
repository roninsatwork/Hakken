import { v } from "convex/values";
import { tenantQuery } from "./tenantFunctions";
import { MOST_BUILD_SUBTOPICS } from "./topicMap";
import { newestBuild } from "./topicScreens";

/**
 * What the topic map on Insights' Topics screen reads beside `topicsHome` (the Topics canvas,
 * `docs/plans/assets/insights-topics/main.tsx.txt`, `MindMap`): the mind map's third level, a measured topic's
 * subtopics under it, each with how many of its keywords each website ranks for and with how many pages.
 *
 * Only subtopics whose figures the monthly build has measured are listed: one still waiting has nothing to draw. Nothing
 * here asks Google or the AI.
 */
export const topicMapSubtopics = tenantQuery({
  args: { siteId: v.id("companyWebsites") },
  returns: v.array(v.object({
    topicKey: v.string(),
    key: v.string(),
    name: v.string(),
    keywords: v.number(),
    volume: v.number(),
    /** Each website's figures in it, by host. */
    sites: v.array(v.object({ host: v.string(), ranked: v.number(), pages: v.number() })),
  })),
  handler: async (ctx, args) => {
    const { build } = await newestBuild(ctx, args.siteId);
    if (!build) return [];
    const rows = await ctx.db.query("insightSubtopics").withIndex("by_build_topic", (q) => q.eq("buildId", build._id)).take(MOST_BUILD_SUBTOPICS);
    return rows
      .filter((row) => row.sites !== undefined)
      .map((row) => ({
        topicKey: row.topicKey,
        key: row.key,
        name: row.name,
        keywords: row.keywords,
        volume: row.volume,
        sites: (row.sites ?? []).map((site) => ({ host: site.host, ranked: site.ranked, pages: site.pages })),
      }));
  },
});
