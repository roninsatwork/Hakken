import { v } from "convex/values";
import { internalMutation, internalQuery } from "./_generated/server";
import { partValidator, topicSiteFiguresValidator } from "./topicMapSchema";
import { hasCaseStudy } from "./utils/topicParts";
import { readBudget } from "./utils/topicPages";

/**
 * Reads and saves for measuring a build's topics (`topicMapRun.measureStep`; the counting is `utils/topicParts.ts`).
 */

/** Lookups one query makes at most. */
const LOOKUP_MOST = 200;

/** Google's page this month for each keyword, as much as the measures read: whether it had an AI Overview, and whom it quoted. */
export const serpFactsInternal = internalQuery({
  args: { keywords: v.array(v.string()), locationCode: v.number(), from: v.string() },
  returns: v.array(v.object({ keyword: v.string(), aiOverview: v.boolean(), aiOverviewDomains: v.array(v.string()) })),
  handler: async (ctx, args) => {
    const out = [];
    for (const keyword of args.keywords.slice(0, LOOKUP_MOST)) {
      const page = await ctx.db.query("siteSerpPages").withIndex("by_keyword_place_day", (q) => q.eq("keyword", keyword).eq("locationCode", args.locationCode).gte("day", args.from)).order("desc").first();
      if (page) out.push({ keyword, aiOverview: page.features.includes("ai_overview"), aiOverviewDomains: page.aiOverviewDomains });
    }
    return out;
  },
});

/**
 * Pages read this month, as much as the measures read: never their words. A page read is a big row, so it stops once
 * it has read as much as one query may, and `checked` says how many of the addresses it looked at.
 */
export const pageFactsInternal = internalQuery({
  args: { urls: v.array(v.string()), month: v.string() },
  returns: v.object({
    facts: v.array(v.object({
      url: v.string(), landedUrl: v.string(), author: v.boolean(), caseStudy: v.boolean(), updated: v.array(v.string()),
      links: v.array(v.object({ to: v.string(), words: v.string() })),
    })),
    checked: v.number(),
  }),
  handler: async (ctx, args) => {
    const out = [];
    const budget = readBudget();
    let checked = 0;
    for (const url of args.urls.slice(0, LOOKUP_MOST)) {
      if (budget.spent()) break;
      const read = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", args.month)).first();
      budget.add(read);
      checked += 1;
      if (!read || read.status !== "READ") continue;
      out.push({
        url, landedUrl: read.landedUrl, author: read.author, updated: read.updated, links: read.links,
        caseStudy: hasCaseStudy(read.headings.map((heading) => heading.text), read.text),
      });
    }
    return { facts: out, checked };
  },
});

/** Links read in one part, for the websites linking to a topic's pages. */
const LINKS_A_PART = 500;

/**
 * The websites linking to one of a website's own pages, from a part of Visibility's list of every link to it, gone
 * ones left out. The build reads every part (`topicMapRun.ts`, `linkingWebsites`).
 */
export const linkingWebsitesInternal = internalQuery({
  args: { websiteId: v.id("websites"), path: v.string(), cursor: v.union(v.null(), v.string()) },
  returns: v.object({ domains: v.array(v.string()), cursor: v.string(), done: v.boolean() }),
  handler: async (ctx, args) => {
    const part = await ctx.db
      .query("siteBacklinks")
      .withIndex("by_site_pass_page_rank", (q) => q.eq("websiteId", args.websiteId).eq("pass", "ALL").eq("pageTo", args.path))
      .paginate({ cursor: args.cursor, numItems: LINKS_A_PART });
    const domains = new Set(part.page.filter((link) => link.status !== "LOST").map((link) => link.domainFrom));
    return { domains: [...domains], cursor: part.continueCursor, done: part.isDone };
  },
});

/** Whether Visibility holds a list of every link to a website: without one, its Links in isn't measured, and says so. */
export const holdsLinksInternal = internalQuery({
  args: { websiteId: v.id("websites") },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    return (await ctx.db.query("siteBacklinks").withIndex("by_site_pass_rank", (q) => q.eq("websiteId", args.websiteId).eq("pass", "ALL")).first()) !== null;
  },
});

const partsValidator = v.object({
  topicKey: v.string(), websiteId: v.id("websites"), host: v.string(),
  coverage: partValidator, keywords: partValidator, proof: partValidator, fresh: partValidator, ai: partValidator,
  linkingWebsites: v.optional(v.number()),
  mainPage: v.union(v.string(), v.null()), pages: v.array(v.string()),
  links: v.optional(v.array(v.object({ from: v.string(), to: v.string(), words: v.string() }))),
  cutOff: v.optional(v.array(v.string())),
});

/** One topic's parts for every website, and its subtopics' figures: saved afresh, so a step begun again saves them once. */
export const saveTopicMeasuresInternal = internalMutation({
  args: {
    buildId: v.id("insightTopicBuilds"),
    topicKey: v.string(),
    parts: v.array(partsValidator),
    subtopics: v.array(v.object({ key: v.string(), sites: v.array(topicSiteFiguresValidator) })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const held = await ctx.db.query("insightTopicParts").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).take(100);
    for (const row of held) await ctx.db.delete(row._id);
    for (const part of args.parts) await ctx.db.insert("insightTopicParts", { buildId: args.buildId, ...part });
    const subtopics = await ctx.db.query("insightSubtopics").withIndex("by_build_topic", (q) => q.eq("buildId", args.buildId).eq("topicKey", args.topicKey)).take(200);
    const figures = new Map(args.subtopics.map((subtopic) => [subtopic.key, subtopic.sites]));
    for (const subtopic of subtopics) {
      const sites = figures.get(subtopic.key);
      if (sites) await ctx.db.patch(subtopic._id, { sites });
    }
    return null;
  },
});
