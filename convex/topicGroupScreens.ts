import { v } from "convex/values";
import { tenantQuery } from "./tenantFunctions";
import { MOST_GROUPS } from "./topicMap";
import { buildOf, buildValidator, newestBuild } from "./topicScreens";
import { buildTopics, topicKeywords } from "./topicReads";

/**
 * What a group's websites read (the Topics canvas's boards "sites", "site", "sitepages" and "sitepage", drawn on
 * 7 December 2026 after Anthony asked of lightflows.co.uk's 342 keywords in Web design "where can i see them and what
 * pages they have"): every keyword in the group's topics with each website's place and page, as the monthly build
 * saved them. The screens count each website's keywords, pages and places from it. Nothing here asks Google or the AI.
 *
 * It reads the website's newest finished build, and only while Insights is on for the company (`newestBuild`).
 */

const placeValidator = v.object({ site: v.number(), position: v.number(), page: v.string() });

export const groupKeywords = tenantQuery({
  args: { siteId: v.id("companyWebsites"), groupKey: v.string() },
  returns: v.union(v.null(), v.object({
    host: v.string(),
    build: buildValidator,
    group: v.object({ key: v.string(), name: v.string() }),
    /** The group's topics about the business, as every Topics figure counts them. */
    topics: v.array(v.object({ key: v.string(), name: v.string() })),
    /** Their keywords, the most searched first, each with every website's place and page. */
    keywords: v.array(v.object({ keyword: v.string(), topicKey: v.string(), volume: v.number(), places: v.array(placeValidator) })),
  })),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const groups = await ctx.db.query("insightTopicGroups").withIndex("by_build", (q) => q.eq("buildId", build._id)).take(MOST_GROUPS);
    const group = groups.find((each) => each.key === args.groupKey);
    if (!group) return null;
    const topics = (await buildTopics(ctx, build._id)).filter((topic) => topic.groupKey === group.key && topic.inBusiness && topic.keywords > 0);
    const keywords = [];
    for (const topic of topics) {
      for (const row of await topicKeywords(ctx, build._id, topic.key)) {
        keywords.push({ keyword: row.keyword, topicKey: topic.key, volume: row.volume, places: row.places ?? [] });
      }
    }
    return {
      host: site.website.displayHost,
      build: buildOf(build),
      group: { key: group.key, name: group.name },
      topics: topics.map((topic) => ({ key: topic.key, name: topic.name })),
      keywords: keywords.sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword)),
    };
  },
});
