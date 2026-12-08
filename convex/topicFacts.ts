import { v } from "convex/values";
import { internalQuery } from "./_generated/server";
import { auditPages } from "./topicReads";
import { readList } from "./searchConsoleLists";
import { connectionOf } from "./searchConsoleListSources";
import { namedRows } from "./searchConsolePeriodBooks";
import { normaliseKeyword } from "./seoJudgments";
import { periodSpan, ukDay } from "./utils/calendarPeriods";
import { pathOfPage } from "./utils/cannibalisationRule";

/**
 * What the Topical Authority specialist is handed for one topic, beside Visibility's places (`topicMapRun.mapStep`,
 * `utils/topicalAuthority.ts`, `TopicFacts`): Search Console's last three months, the site audit's pages and each
 * keyword's intent. Each read is one the app's own screens already make, so the figures agree with them.
 */

/** Keywords looked up at once, where each costs a read or two. */
const LOOKUP_MOST = 200;
/** Search Console's span the specialist reads: the last three months, as Your pages reads it. */
const SPAN = "last3Months" as const;

const scRowValidator = v.object({
  keyword: v.string(),
  shown: v.number(),
  position: v.number(),
  page: v.string(),
  shared: v.optional(v.object({ top: v.string(), next: v.string() })),
});

/**
 * Search Console's last three months for some keywords: how often each was shown, its average place, the page it
 * brought people to most and, where two pages share it (Keyword cannibalisation's rule), those two. Null span while
 * Search Console isn't connected or has sent nothing yet.
 */
export const searchConsoleFactsInternal = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), keywords: v.array(v.string()) },
  returns: v.object({ from: v.union(v.null(), v.string()), to: v.union(v.null(), v.string()), rows: v.array(scRowValidator) }),
  handler: async (ctx, args) => {
    const none = { from: null, to: null, rows: [] };
    const connection = await connectionOf(ctx, args.companyWebsiteId);
    if (!connection?.newestDay) return none;
    const span = periodSpan(SPAN, ukDay(), connection.newestDay);
    if (!span) return none;
    const ask = { searchType: "web" as const, dimension: "query" as const, from: span.from, to: span.to, period: SPAN };
    const list = await readList(ctx, args.companyWebsiteId, ask);
    if (list.live || list.preparing) return none;
    const wanted = new Set(args.keywords.map(normaliseKeyword));
    const rows = new Map<string, { keyword: string; shown: number; position: number; page: string; shared?: { top: string; next: string } }>();
    for (const row of await namedRows(list, list.rows.slice(0, list.rows.length))) {
      const keyword = normaliseKeyword(row.key);
      if (!wanted.has(keyword) || !row.top || rows.has(keyword)) continue;
      rows.set(keyword, { keyword, shown: row.impressions, position: Math.round(row.position * 10) / 10, page: pathOfPage(row.top) });
    }
    const competing = await readList(ctx, args.companyWebsiteId, { ...ask, view: "competing" });
    for (const row of await namedRows(competing, competing.rows.slice(0, competing.rows.length))) {
      const held = rows.get(normaliseKeyword(row.key));
      if (held && row.top && row.next) held.shared = { top: pathOfPage(row.top), next: pathOfPage(row.next) };
    }
    return { from: list.from ?? span.from, to: list.to ?? span.to, rows: [...rows.values()] };
  },
});

/**
 * The newest site audit's figures for some of a website's pages: words, clicks from the home page and links in from
 * its own pages. Null day while it has no audit.
 */
export const auditPagesInternal = internalQuery({
  args: { websiteId: v.id("websites"), paths: v.array(v.string()) },
  returns: v.object({
    day: v.union(v.null(), v.string()),
    pages: v.array(v.object({ page: v.string(), words: v.number(), depth: v.union(v.number(), v.null()), linksIn: v.number() })),
  }),
  handler: async (ctx, args) => {
    const crawl = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", args.websiteId)).order("desc").first();
    if (!crawl) return { day: null, pages: [] };
    const pages = [];
    for (const path of args.paths.slice(0, LOOKUP_MOST)) {
      const bare = path.replace(/\/+$/, "") || "/";
      const ways = [...new Set([path, bare, `${bare}/`])];
      let found = null;
      for (const way of ways) {
        found = await ctx.db.query("siteCrawlPages").withIndex("by_site_page", (q) => q.eq("websiteId", args.websiteId).eq("page", way)).filter((q) => q.eq(q.field("pullId"), crawl.pullId)).first();
        if (found) break;
      }
      if (found) pages.push({ page: path, words: found.words ?? 0, depth: found.clickDepth ?? null, linksIn: found.inboundLinks ?? 0 });
    }
    return { day: crawl.day, pages };
  },
});

/**
 * Each keyword's intent as Visibility judged it for the website, else as judged anywhere (one phrase means the same
 * everywhere), as Search Console's lists read it (`searchConsoleFacts.keyFacts`). Only buying and researching are
 * named; the rest are unjudged.
 */
export const intentsInternal = internalQuery({
  args: { websiteId: v.id("websites"), locationCode: v.number(), keywords: v.array(v.string()) },
  returns: v.array(v.object({ keyword: v.string(), intent: v.union(v.literal("BUYING"), v.literal("RESEARCHING"), v.literal("UNJUDGED")) })),
  handler: async (ctx, args) => {
    const out = [];
    for (const keyword of args.keywords.slice(0, LOOKUP_MOST)) {
      const key = normaliseKeyword(keyword);
      const ranked = await ctx.db.query("siteKeywordRanks").withIndex("by_site_keyword", (q) => q.eq("websiteId", args.websiteId).eq("locationCode", args.locationCode).eq("keyword", key)).unique();
      const judged = ranked?.intent && ranked.intent !== "UNJUDGED" ? ranked.intent : (await ctx.db.query("seoKeywordIntents").withIndex("by_keyword", (q) => q.eq("keyword", key)).unique())?.intent;
      out.push({ keyword, intent: judged === "BUYING" || judged === "RESEARCHING" ? judged : ("UNJUDGED" as const) });
    }
    return out;
  },
});

/** Google's questions this month for each keyword, from the newest page any purchase filed. */
export const serpQuestionsByKeywordInternal = internalQuery({
  args: { keywords: v.array(v.string()), locationCode: v.number(), from: v.string() },
  returns: v.array(v.object({ keyword: v.string(), questions: v.array(v.string()) })),
  handler: async (ctx, args) => {
    const out = [];
    for (const keyword of args.keywords.slice(0, LOOKUP_MOST)) {
      const page = await ctx.db.query("siteSerpPages").withIndex("by_keyword_place_day", (q) => q.eq("keyword", keyword).eq("locationCode", args.locationCode).gte("day", args.from)).order("desc").first();
      if (page?.questions.length) out.push({ keyword, questions: page.questions });
    }
    return out;
  },
});

/** Every page address in a website's newest site audit that answered with a page, for the specialist's list of its pages. */
export const sitePathsInternal = internalQuery({
  args: { websiteId: v.id("websites") },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const crawl = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", args.websiteId)).order("desc").first();
    if (!crawl) return [];
    const pages = await auditPages(ctx, crawl.pullId);
    return pages.filter((page) => page.statusCode === 200 && (!page.resourceType || page.resourceType === "html")).map((page) => page.page);
  },
});
