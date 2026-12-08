import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { tenantQuery } from "./tenantFunctions";
import { newestBuild } from "./topicScreens";
import { auditPages, buildKeywords, buildTopics, topicKeywords } from "./topicReads";
import { monthsBefore, pointsBetween } from "./positionHistory";
import { samePage } from "./utils/topicalAuthority";
import { KEYWORD_LIST_OPERATION_ID } from "./dataForSeoKeywordListOperations";
import type { SiteReader } from "./siteAccess";

/**
 * What the Topical Authority screens read beside `topicScreens.ts` (the Topics canvas,
 * `docs/plans/assets/insights-topics/`, signed off on 6 December 2026): your pages across every topic and one of them,
 * a keyword's places at each monthly check, the AI Overviews for a subtopic's keywords and the keywords two of your
 * pages share. Each read starts from the website's newest finished topic build, and only while Insights is on for the
 * company (`newestBuild`).
 *
 * Nothing here asks Google or the AI. The figures are the build's, Visibility's site audit, its monthly checks and the
 * Google pages its collection filed.
 */

/** Google pages looked up at most for one subtopic's AI Overviews. */
const MOST_OVERVIEWS = 300;
/** Subtopics a subtopic's page answers, at most: its own and those joining it. */
const MOST_SUBTOPICS = 50;
/** Months a keyword's places are drawn over: the last 12, the month of the build's check included. */
const MONTHS_DRAWN = 12;

type Reader = SiteReader;

const placeValidator = v.object({ site: v.number(), position: v.number(), page: v.string() });

/** The build's topics in the business, by key: the topics every figure counts, as the Topics screens do. */
async function businessTopics(ctx: Reader, buildId: Id<"insightTopicBuilds">): Promise<Map<string, Doc<"insightTopics">>> {
  const topics = await buildTopics(ctx, buildId);
  return new Map(topics.filter((topic) => topic.inBusiness && topic.keywords > 0).map((topic) => [topic.key, topic]));
}

/** Every keyword of the build in a topic of the business, with its places. */
async function businessRows(ctx: Reader, buildId: Id<"insightTopicBuilds">, topics: ReadonlyMap<string, unknown>) {
  const rows = await buildKeywords(ctx, buildId);
  return rows.filter((row): row is typeof row & { topicKey: string } => !!row.topicKey && topics.has(row.topicKey));
}

/** The website's own place for a keyword: the build's first website is the company's own. */
const ownPlace = (row: Pick<Doc<"insightTopicKeywords">, "places">) => row.places?.find((place) => place.site === 0) ?? null;

/**
 * The newest site audit's pages that answered with a page, its day and how many web pages it found in all, those that
 * redirect or fail too. Null while the website has no audit.
 */
async function newestAudit(ctx: Reader, websiteId: Id<"websites">) {
  const crawl = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", websiteId)).order("desc").first();
  if (!crawl) return null;
  const pages = (await auditPages(ctx, crawl.pullId)).filter((page) => !page.resourceType || page.resourceType === "html");
  return { day: crawl.day, found: pages.length, pages: pages.filter((page) => page.statusCode === 200) };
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
  })),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const topics = await businessTopics(ctx, build._id);
    const rows = await businessRows(ctx, build._id, topics);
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
    const pages = new Map<string, { page: string; words: number | null; depth: number | null; linksIn: number | null }>();
    for (const page of audit?.pages ?? []) {
      const key = samePage(page.page);
      if (!pages.has(key)) pages.set(key, { page: page.page, words: page.words ?? null, depth: page.clickDepth ?? null, linksIn: page.inboundLinks ?? null });
    }
    // A page that ranks but the audit didn't reach is listed too, with nothing from the audit.
    for (const [key, entry] of ranking) if (!pages.has(key)) pages.set(key, { page: entry.page, words: null, depth: null, linksIn: null });
    return {
      host: site.website.displayHost,
      auditDay: audit?.day ?? null,
      auditFound: audit?.found ?? null,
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
 * One of your pages across every topic: every keyword it ranks for, with each website's place, its topic and subtopic,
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
      subtopicKey: v.union(v.string(), v.null()),
      places: v.array(placeValidator),
    })),
    topics: v.array(v.object({ key: v.string(), name: v.string() })),
    subtopics: v.array(v.object({ topicKey: v.string(), key: v.string(), name: v.string() })),
    /** The subtopic the page is the plan's page for, and the topic it ranks in most. */
    pageFor: v.union(v.null(), v.object({ topicKey: v.string(), key: v.string(), name: v.string() })),
    mainTopic: v.union(v.null(), v.object({ key: v.string(), name: v.string() })),
    audit: v.union(v.null(), v.object({
      day: v.string(),
      words: v.union(v.number(), v.null()),
      depth: v.union(v.number(), v.null()),
      linksIn: v.union(v.number(), v.null()),
    })),
  })),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const wanted = samePage(args.page);
    const topics = await businessTopics(ctx, build._id);
    const rows = (await businessRows(ctx, build._id, topics)).filter((row) => {
      const own = ownPlace(row);
      return !!own && samePage(own.page) === wanted;
    });
    const counts = new Map<string, number>();
    for (const row of rows) counts.set(row.topicKey, (counts.get(row.topicKey) ?? 0) + 1);
    const mainKey = [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? null;
    const subtopics: { topicKey: string; key: string; name: string }[] = [];
    let pageFor: { topicKey: string; key: string; name: string } | null = null;
    // Only measured topics are split into subtopics, and only their keywords carry one.
    for (const topicKey of new Set(rows.filter((row) => row.subtopicKey).map((row) => row.topicKey))) {
      const held = await ctx.db.query("insightSubtopics").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", topicKey)).take(MOST_SUBTOPICS);
      for (const sub of held) {
        subtopics.push({ topicKey, key: sub.key, name: sub.name });
        const own = sub.page && (sub.page.kind === "MAIN" || sub.page.kind === "OWN") && sub.page.path && samePage(sub.page.path) === wanted;
        if (own && (!pageFor || topicKey === mainKey)) pageFor = { topicKey, key: sub.key, name: sub.name };
      }
    }
    const crawl = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", site.website._id)).order("desc").first();
    let audit = null;
    if (crawl) {
      const bare = args.page.replace(/\/+$/, "") || "/";
      for (const way of [...new Set([args.page, bare, `${bare}/`])]) {
        const found = await ctx.db.query("siteCrawlPages").withIndex("by_site_page", (q) => q.eq("websiteId", site.website._id).eq("page", way)).filter((q) => q.eq(q.field("pullId"), crawl.pullId)).first();
        if (found) {
          audit = { day: crawl.day, words: found.words ?? null, depth: found.clickDepth ?? null, linksIn: found.inboundLinks ?? null };
          break;
        }
      }
    }
    const main = mainKey ? topics.get(mainKey) : undefined;
    return {
      host: site.website.displayHost,
      page: rows.map((row) => ownPlace(row)?.page).find(Boolean) ?? args.page,
      rows: rows.map((row) => ({ keyword: row.keyword, volume: row.volume, topicKey: row.topicKey, subtopicKey: row.subtopicKey ?? null, places: row.places ?? [] })),
      topics: [...counts.keys()].map((key) => ({ key, name: topics.get(key)?.name ?? key })),
      subtopics,
      pageFor,
      mainTopic: main ? { key: main.key, name: main.name } : null,
      audit,
    };
  },
});

/** The last day of a month, `2026-11` as "2026-11-30". */
const monthEnd = (month: string) => {
  const [year, number] = month.split("-").map(Number);
  return new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10);
};

/** A website's keyword list rows read at most, over a year of checks: a check a month is a handful of rows. */
const LIST_ROWS_READ = 2000;

/** Each month's last day a website's keyword list was checked, between two days. */
async function lastListDays(ctx: Reader, websiteId: Id<"websites">, locationCode: number, from: string, to: string): Promise<Map<string, string>> {
  const rows = await ctx.db.query("seoWebsiteMetrics")
    .withIndex("by_website_operation_day", (q) => q.eq("websiteId", websiteId).eq("operationId", KEYWORD_LIST_OPERATION_ID).gte("day", from).lte("day", to))
    .take(LIST_ROWS_READ);
  const out = new Map<string, string>();
  for (const row of rows) {
    if (row.locationCode !== undefined && row.locationCode !== locationCode) continue;
    const month = row.day.slice(0, 7);
    if ((out.get(month) ?? "") < row.day) out.set(month, row.day);
  }
  return out;
}

/**
 * A keyword's place for each website at Visibility's monthly checks over the last 12 months, the month of the build's
 * check the last: one point a month, the website's last check that month. A check that didn't find the keyword means it
 * didn't rank that month (8 December 2026: the chart kept the first website built 28th for "web design london" in November from
 * the 12 November check, where the 27 November check the table counts didn't find it). Each website's line ends at the
 * check the build counts, so the chart and the table agree. Only the places the websites' keyword lists recorded are
 * read, never a one-by-one check of the search, which exists only because some company tracks it
 * (`siteGoogle.readSearchPositions`). Null when the keyword isn't in the topic or the website has no build.
 */
export const topicKeywordLines = tenantQuery({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string(), keyword: v.string() },
  returns: v.union(v.null(), v.object({
    from: v.string(),
    to: v.string(),
    /** Each website's points, by its place in the build's `sites`. */
    lines: v.array(v.object({ site: v.number(), points: v.array(v.object({ month: v.string(), lastDay: v.string(), position: v.union(v.number(), v.null()) })) })),
  })),
  handler: async (ctx, args) => {
    const { build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const row = await ctx.db.query("insightTopicKeywords").withIndex("by_build_keyword", (q) => q.eq("buildId", build._id).eq("keyword", args.keyword)).filter((q) => q.eq(q.field("topicKey"), args.topicKey)).first();
    if (!row) return null;
    const to = (build.rankedOn ?? `${build.month}-01`).slice(0, 7);
    const from = monthsBefore(to, MONTHS_DRAWN - 1);
    const lines = [];
    for (const [site, each] of build.sites.entries()) {
      const counted = build.checkDays?.[site]?.to;
      const end = counted && counted < monthEnd(to) ? counted : monthEnd(to);
      const points = await pointsBetween(ctx, { websiteId: each.websiteId, keyword: args.keyword, locationCode: build.locationCode }, `${from}-01`, end);
      const byMonth = new Map<string, { month: string; lastDay: string; position: number | null }>();
      for (const point of points) {
        if (point.kind !== "LIST") continue;
        byMonth.set(point.day.slice(0, 7), { month: point.day.slice(0, 7), lastDay: point.day, position: point.position });
      }
      for (const [month, day] of await lastListDays(ctx, each.websiteId, build.locationCode, `${from}-01`, end)) {
        const kept = byMonth.get(month);
        if (!kept || kept.lastDay < day) byMonth.set(month, { month, lastDay: day, position: null });
      }
      lines.push({ site, points: [...byMonth.values()].sort((a, b) => a.month.localeCompare(b.month)) });
    }
    return { from, to, lines };
  },
});

/**
 * Google's AI Overviews for the keywords of some of a topic's subtopics, from the Google pages filed in the build's
 * month: how many keywords had one, and how many of those quoted the website. Null while the website has no build.
 */
export const subtopicOverviews = tenantQuery({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string(), subtopicKeys: v.array(v.string()) },
  returns: v.union(v.null(), v.object({ checked: v.number(), shown: v.number(), quoting: v.number() })),
  handler: async (ctx, args) => {
    const { site, build } = await newestBuild(ctx, args.siteId);
    if (!build) return null;
    const wanted = new Set(args.subtopicKeys.slice(0, MOST_SUBTOPICS));
    const rows = (await topicKeywords(ctx, build._id, args.topicKey))
      .filter((row) => row.subtopicKey && wanted.has(row.subtopicKey))
      .sort((a, b) => b.volume - a.volume || a.keyword.localeCompare(b.keyword))
      .slice(0, MOST_OVERVIEWS);
    const host = (build.sites[0]?.host ?? site.website.displayHost).replace(/^www\./, "").toLowerCase();
    // Google's pages filed in the build's month, as the topic's AI Overviews screen reads them (`topicSerpScreens.ts`).
    const [year, month] = build.month.split("-").map(Number);
    const from = `${build.month}-01`;
    const to = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10);
    let checked = 0;
    let shown = 0;
    let quoting = 0;
    for (const row of rows) {
      const page = await ctx.db.query("siteSerpPages").withIndex("by_keyword_place_day", (q) => q.eq("keyword", row.keyword).eq("locationCode", build.locationCode).gte("day", from).lt("day", to)).order("desc").first();
      if (!page) continue;
      checked += 1;
      if (!page.features.includes("ai_overview")) continue;
      shown += 1;
      if (page.aiOverviewDomains.some((domain) => domain.replace(/^www\./, "").toLowerCase() === host)) quoting += 1;
    }
    return { checked, shown, quoting };
  },
});

/**
 * The keywords of a measured topic that two of your pages share in Search Console, and the two pages, as the
 * Topical Authority specialist was handed them. Empty for a topic that isn't measured.
 */
export const topicKeywordShares = tenantQuery({
  args: { siteId: v.id("companyWebsites"), topicKey: v.string() },
  returns: v.array(v.object({ keyword: v.string(), top: v.string(), next: v.string() })),
  handler: async (ctx, args) => {
    const { build } = await newestBuild(ctx, args.siteId);
    if (!build) return [];
    const plan = await ctx.db.query("insightTopicPlans").withIndex("by_build_topic", (q) => q.eq("buildId", build._id).eq("topicKey", args.topicKey)).first();
    return (plan?.facts.keywords ?? []).flatMap((row) => (row.shared ? [{ keyword: row.search, top: row.shared.top, next: row.shared.next }] : []));
  },
});
