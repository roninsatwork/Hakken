import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { tenantQuery } from "./tenantFunctions";
import { newestBuild } from "./topicScreens";
import { auditPagesWithin, buildTopics, ownPageKeywordsWithin, topicsKeywordsWithin, type ReadShare } from "./topicReads";
import { samePage } from "./utils/topicalAuthority";
import type { SiteReader } from "./siteAccess";
import { linkCountOf, linkCounts } from "./sitePageReach";
import { pathKey } from "./utils/harmonicCentrality";

/**
 * What the Topical Authority screens read beside `topicScreens.ts` (the Topics canvas,
 * `docs/plans/assets/insights-topics/`, signed off on 6 December 2026): your pages across every topic and one of them.
 * A keyword's places over the year and the keywords two of your pages share went with the topic pages on 9 December
 * 2026. Each read starts from the website's newest finished topic build, and only while Insights is on for the
 * company (`newestBuild`).
 *
 * Nothing here asks Google or the AI. The figures are the build's, Visibility's site audit, its monthly checks and the
 * Google pages its collection filed.
 */

type Reader = SiteReader;

const placeValidator = v.object({ site: v.number(), position: v.number(), page: v.string() });

/** The build's topics in the business, by key: the topics every figure counts, as the Topics screens do. */
async function businessTopics(ctx: Reader, buildId: Id<"insightTopicBuilds">): Promise<Map<string, Doc<"insightTopics">>> {
  const topics = await buildTopics(ctx, buildId);
  return new Map(topics.filter((topic) => topic.inBusiness && topic.keywords > 0).map((topic) => [topic.key, topic]));
}

/**
 * The share of one query the build's keywords may take, and the site audit's pages: beside the topics, both stay inside
 * what one query may read (16,384 rows, 8MB) on a website of 20,000 keywords and more. A website of a few thousand
 * keywords is read whole, as before; past that, the most searched topics are read first and the screen says the
 * rest were cut (`cut`).
 */
const KEYWORDS_SHARE: ReadShare = { rows: 8_000, bytes: 3_500_000 };
const AUDIT_SHARE: ReadShare = { rows: 5_000, bytes: 2_500_000 };

type BusinessRow = Doc<"insightTopicKeywords"> & { topicKey: string };
const inBusiness = (topics: ReadonlyMap<string, unknown>) => (row: Doc<"insightTopicKeywords">): row is BusinessRow => !!row.topicKey && topics.has(row.topicKey);

/** Every keyword of the build in a topic of the business, with its places, the most searched topics first. */
async function businessRows(ctx: Reader, buildId: Id<"insightTopicBuilds">, topics: ReadonlyMap<string, Doc<"insightTopics">>) {
  const order = [...topics.values()].sort((a, b) => b.volume - a.volume || a.key.localeCompare(b.key)).map((topic) => topic.key);
  const read = await topicsKeywordsWithin(ctx, buildId, order, KEYWORDS_SHARE);
  return { rows: byKeyword(read.rows.filter(inBusiness(topics))), cut: read.cut };
}

/** Rows in the order of their keywords, as the build's index holds them: a page is shown as its first keyword's place writes it. */
const byKeyword = <Row extends { keyword: string }>(rows: Row[]): Row[] => rows.sort((a, b) => (a.keyword < b.keyword ? -1 : a.keyword > b.keyword ? 1 : 0));

/** The website's own place for a keyword: the build's first website is the company's own. */
const ownPlace = (row: Pick<Doc<"insightTopicKeywords">, "places">) => row.places?.find((place) => place.site === 0) ?? null;

/**
 * The newest site audit's pages that answered with a page, its day and how many web pages it found in all, those that
 * redirect or fail too. Null while the website has no audit.
 */
async function newestAudit(ctx: Reader, websiteId: Id<"websites">) {
  const crawl = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", websiteId)).order("desc").first();
  if (!crawl) return null;
  const read = await auditPagesWithin(ctx, crawl.pullId, AUDIT_SHARE);
  const pages = read.rows.filter((page) => !page.resourceType || page.resourceType === "html");
  return { day: crawl.day, found: pages.length, pages: pages.filter((page) => page.statusCode === 200), cut: read.cut };
}

const yourPageValidator = v.object({
  page: v.string(),
  /** Keywords it ranks for in the business's topics, its best place for any and the topics it ranks in. */
  keywords: v.number(),
  best: v.union(v.number(), v.null()),
  topics: v.number(),
  /** The topic it ranks for the most keywords in, the home page's too (8 December 2026: "home in"). */
  topic: v.union(v.null(), v.object({ key: v.string(), name: v.string() })),
  /** The site audit's words, clicks from the home page and links in from the website's own pages; null when it isn't in the audit. */
  words: v.union(v.number(), v.null()),
  depth: v.union(v.number(), v.null()),
  linksIn: v.union(v.number(), v.null()),
});

/**
 * Your pages across every topic: each page of the newest site audit, and any other page that ranks, with the topic it
 * ranks in most, its keywords and best place, and what the audit found. Null while the website has no build.
 */
export const yourTopicPages = tenantQuery({
  args: { siteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({
    host: v.string(),
    /** The day of the site audit, null while there's none. */
    auditDay: v.union(v.string(), v.null()),
    /** Every web page the site audit found, those that redirect or fail too; null while there's no audit. */
    auditFound: v.union(v.number(), v.null()),
    pages: v.array(yourPageValidator),
    /** True when the website is too big to read whole in one go: the most searched topics' keywords were read, and the audit's first pages. */
    cut: v.optional(v.boolean()),
  })),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const topics = await businessTopics(ctx, build._id);
    const { rows, cut: keywordsCut } = await businessRows(ctx, build._id, topics);
    const ranking = new Map<string, { page: string; keywords: number; best: number; byTopic: Map<string, { count: number; volume: number }> }>();
    for (const row of rows) {
      const own = ownPlace(row);
      if (!own) continue;
      const key = samePage(own.page);
      const entry = ranking.get(key) ?? { page: own.page, keywords: 0, best: own.position, byTopic: new Map() };
      entry.keywords += 1;
      entry.best = Math.min(entry.best, own.position);
      const topic = entry.byTopic.get(row.topicKey) ?? { count: 0, volume: 0 };
      entry.byTopic.set(row.topicKey, { count: topic.count + 1, volume: topic.volume + row.volume });
      ranking.set(key, entry);
    }
    const audit = await newestAudit(ctx, site.website._id);
    // Each page's internal links, the one number every screen shows: counted from the words of the pages, menus left out.
    const counted = await linkCounts(ctx, site.website._id);
    const pages = new Map<string, { page: string; words: number | null; depth: number | null; linksIn: number | null }>();
    for (const page of audit?.pages ?? []) {
      const key = samePage(page.page);
      if (!pages.has(key)) pages.set(key, { page: page.page, words: page.words ?? null, depth: page.clickDepth ?? null, linksIn: counted?.get(pathKey(page.page)) ?? null });
    }
    // A page that ranks but the audit didn't reach is listed too, with nothing from the audit.
    for (const [key, entry] of ranking) if (!pages.has(key)) pages.set(key, { page: entry.page, words: null, depth: null, linksIn: null });
    return {
      host: site.website.displayHost,
      auditDay: audit?.day ?? null,
      auditFound: audit?.found ?? null,
      ...(keywordsCut || audit?.cut ? { cut: true } : {}),
      pages: [...pages].map(([key, page]) => {
        const ranks = ranking.get(key);
        const [topicKey] = ranks
          ? [...ranks.byTopic].sort((a, b) => b[1].count - a[1].count || b[1].volume - a[1].volume || a[0].localeCompare(b[0]))[0] ?? []
          : [];
        const topic = topicKey ? topics.get(topicKey) : undefined;
        return {
          ...page,
          keywords: ranks?.keywords ?? 0,
          best: ranks?.best ?? null,
          topics: ranks?.byTopic.size ?? 0,
          topic: topic ? { key: topic.key, name: topic.name } : null,
        };
      }),
    };
  },
});

/**
 * One of your pages across every topic: every keyword it ranks for, with each website's place and its topic,
 * and what the newest site audit found on it. Null while the website has no build.
 */
export const yourTopicPage = tenantQuery({
  args: { siteId: v.id("companyWebsites"), page: v.string() },
  returns: v.union(v.null(), v.object({
    host: v.string(),
    page: v.string(),
    rows: v.array(v.object({
      keyword: v.string(),
      volume: v.number(),
      topicKey: v.string(),
      places: v.array(placeValidator),
    })),
    topics: v.array(v.object({ key: v.string(), name: v.string() })),
    /** The topic it ranks in most. */
    mainTopic: v.union(v.null(), v.object({ key: v.string(), name: v.string() })),
    audit: v.union(v.null(), v.object({
      day: v.string(),
      words: v.union(v.number(), v.null()),
      depth: v.union(v.number(), v.null()),
      linksIn: v.union(v.number(), v.null()),
    })),
    /** It's one of the website's pages, though it may rank for nothing and be in no site audit: What to do names such pages. */
    held: v.boolean(),
    /** True when the page ranks for too many keywords to read in one go, or the build is too big to search whole. */
    cut: v.optional(v.boolean()),
  })),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const wanted = samePage(args.page);
    const topics = await businessTopics(ctx, build._id);
    // The page's own keywords by the page saved on each; a build made before they were saved is searched whole.
    const read = build.ownPagesSaved
      ? await ownPageKeywordsWithin(ctx, build._id, wanted, KEYWORDS_SHARE).then((own) => ({ rows: byKeyword(own.rows.filter(inBusiness(topics))), cut: own.cut }))
      : await businessRows(ctx, build._id, topics);
    const rows = read.rows.filter((row) => {
      const own = ownPlace(row);
      return !!own && samePage(own.page) === wanted;
    });
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.topicKey, (counts.get(row.topicKey) ?? 0) + 1);
    const mainKey = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
    const crawl = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", site.website._id)).order("desc").first();
    const bare = args.page.replace(/\/+$/, "") || "/";
    const ways = [...new Set([args.page, bare, `${bare}/`])];
    let held = false;
    for (const way of ways) held ||= !!(await ctx.db.query("holdPages").withIndex("by_hold_page", (q) => q.eq("companyWebsiteId", args.siteId).eq("page", way)).first());
    let audit = null;
    if (crawl) {
      for (const way of ways) {
        const found = await ctx.db.query("siteCrawlPages").withIndex("by_site_page", (q) => q.eq("websiteId", site.website._id).eq("page", way)).filter((q) => q.eq(q.field("pullId"), crawl.pullId)).first();
        if (found) {
          audit = { day: crawl.day, words: found.words ?? null, depth: found.clickDepth ?? null, linksIn: await linkCountOf(ctx, site.website._id, found.page) };
          break;
        }
      }
    }
    const main = mainKey ? topics.get(mainKey) : undefined;
    return {
      host: site.website.displayHost,
      page: rows.map((row) => ownPlace(row)?.page).find(Boolean) ?? args.page,
      rows: rows.map((row) => ({ keyword: row.keyword, volume: row.volume, topicKey: row.topicKey, places: row.places ?? [] })),
      topics: [...counts.keys()].map((key) => ({ key, name: topics.get(key)?.name ?? key })),
      mainTopic: main ? { key: main.key, name: main.name } : null,
      audit,
      held,
      ...(read.cut ? { cut: true } : {}),
    };
  },
});
