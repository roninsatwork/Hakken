import { v, type ObjectType } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { postDataForSeoTask, readDataForSeoCredentials } from "./dataForSeoRest";
import { requireMySite, type SiteReader } from "./siteAccess";
import { CRAWL_ISSUES } from "./siteCrawl";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { getErrorMessage } from "./utils/lang";
import { pagePath } from "./utils/siteShapes";
import { heldTo, listWithCut } from "./siteListPages";
import { runDayOf } from "./seoRunDay";

/**
 * The page-by-page detail of a site crawl (Anthony, 2026-09-24: "store
 * whatever we can"): which pages have which problem, and which links are
 * broken and where. The crawl's summary said only how many pages had each
 * problem; DataForSEO keeps the pages and links behind it for thirty days
 * after the crawl, free to fetch — they were paid for with the crawl — so they
 * are fetched as soon as the summary is in, and kept for the newest crawl.
 *
 * **Never the page's words.** A page's title, description and text are page
 * text, which is not kept (docs/plans/active/user-sites-plan.md, "No page
 * text"). What is kept is its address, the answer it gave, the checks it
 * failed, and figures: size, speed, links, words counted.
 *
 * Paths and fields read from DataForSEO's docs on 2026-09-24
 * (docs.dataforseo.com/v3/on_page-pages, …/on_page-links).
 */

/** Rows one request returns at most. */
const DETAIL_PAGE = 1_000;

/** Requests per list: a crawl reads at most a thousand pages today, and ten thousand broken links is a site in trouble. */
const MAX_DETAIL_REQUESTS = 10;

/** Rows filed per mutation. */
const ROWS_PER_WRITE = 250;

/** An older crawl's rows cleared per pass. */
const OLD_ROWS_CLEARED = 500;

type Unknown = Record<string, unknown>;

const asRecord = (value: unknown): Unknown | null =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Unknown : null;
const asNumber = (value: unknown): number | undefined => (typeof value === "number" && Number.isFinite(value) ? value : undefined);
const asString = (value: unknown): string | undefined => (typeof value === "string" && value.length > 0 ? value : undefined);

/** The items of an On-Page result, wherever the envelope put them. */
function itemsOf(result: unknown): Unknown[] {
  const first = Array.isArray(result) ? asRecord(result[0]) : asRecord(result);
  return (Array.isArray(first?.items) ? first.items : []).flatMap((item) => (asRecord(item) ? [asRecord(item)!] : []));
}

export type CrawlPageRow = {
  url: string;
  page: string;
  statusCode?: number;
  resourceType?: string;
  problems: string[];
  score?: number;
  loadMs?: number;
  largestPaintMs?: number;
  sizeBytes?: number;
  words?: number;
  internalLinks?: number;
  externalLinks?: number;
  inboundLinks?: number;
  clickDepth?: number;
  redirectTo?: string;
  canonical?: string;
  duplicateMetaTags?: string[];
  textRate?: number;
};

/** Tag names kept for a page, and how long each may be: names such as "generator", never a tag's words. */
const TAG_NAMES_KEPT = 10;
const TAG_NAME_LENGTH = 60;

/**
 * One On-Page `pages` result as rows: the problems are the checks that failed, as the Site audit names them. Five of
 * them (broken links and resources, and the three duplicates) are flags on the item itself, not in its `checks`, so
 * no page listed them until 30 November 2026 (site-audit-redo-plan-2026-11-30.md).
 */
export function parseCrawlPages(result: unknown): CrawlPageRow[] {
  return itemsOf(result).flatMap((item) => {
    const url = asString(item.url);
    if (!url) return [];
    const checks = asRecord(item.checks);
    const meta = asRecord(item.meta);
    const timing = asRecord(item.page_timing);
    const content = asRecord(meta?.content);
    const problems = Object.keys(CRAWL_ISSUES).filter((check) => checks?.[check] === true || item[check] === true);
    const tags = Array.isArray(meta?.duplicate_meta_tags)
      ? [...new Set(meta.duplicate_meta_tags.flatMap((tag) => (typeof tag === "string" && tag.length > 0 ? [tag.slice(0, TAG_NAME_LENGTH)] : [])))].slice(0, TAG_NAMES_KEPT)
      : [];
    const optional = <T>(key: string, value: T | undefined) => (value === undefined ? {} : { [key]: value });
    return [{
      url,
      page: pagePath(url),
      problems,
      ...optional("statusCode", asNumber(item.status_code)),
      ...optional("resourceType", asString(item.resource_type)),
      ...optional("score", asNumber(item.onpage_score)),
      ...optional("loadMs", asNumber(timing?.duration_time)),
      ...optional("largestPaintMs", asNumber(timing?.largest_contentful_paint)),
      ...optional("sizeBytes", asNumber(item.size)),
      ...optional("words", asNumber(content?.plain_text_word_count)),
      ...optional("internalLinks", asNumber(meta?.internal_links_count)),
      ...optional("externalLinks", asNumber(meta?.external_links_count)),
      ...optional("inboundLinks", asNumber(meta?.inbound_links_count)),
      ...optional("clickDepth", asNumber(item.click_depth)),
      ...optional("redirectTo", asString(item.location)),
      ...optional("canonical", asString(meta?.canonical)),
      ...(tags.length > 0 ? { duplicateMetaTags: tags } : {}),
      ...optional("textRate", asNumber(content?.plain_text_rate)),
    } as CrawlPageRow];
  });
}

export type CrawlLinkRow = {
  from: string;
  fromPage: string;
  to: string;
  type?: string;
  direction?: string;
  statusCode?: number;
  dofollow?: boolean;
  kind?: "insecure";
};

/** One On-Page `links` result, asked for broken links only, as rows. The link's words are not kept. */
export function parseBrokenLinks(result: unknown): CrawlLinkRow[] {
  return itemsOf(result).flatMap((item) => {
    const from = asString(item.link_from);
    const to = asString(item.link_to);
    if (!from || !to) return [];
    const optional = <T>(key: string, value: T | undefined) => (value === undefined ? {} : { [key]: value });
    return [{
      from,
      fromPage: pagePath(from),
      to,
      ...optional("type", asString(item.type)),
      ...optional("direction", asString(item.direction)),
      ...optional("statusCode", asNumber(item.page_to_status_code)),
      ...(typeof item.dofollow === "boolean" ? { dofollow: item.dofollow } : {}),
    } as CrawlLinkRow];
  });
}

/** One On-Page `links` result, asked for links to addresses that start with http, as insecure rows. */
export function parseInsecureLinks(result: unknown): CrawlLinkRow[] {
  return parseBrokenLinks(result).filter((row) => row.to.toLowerCase().startsWith("http:")).map((row) => ({ ...row, kind: "insecure" as const }));
}

/** Each page's problems counted by how serious: one site audit's row per page in `siteCrawlPageHistory`. */
export function pageProblemCounts(
  pages: ReadonlyArray<{ page: string; problems: readonly string[] }>,
  linked: { broken?: ReadonlySet<string>; insecure?: ReadonlySet<string> } = {},
) {
  return pages.map((row) => {
    const problems = new Set(row.problems);
    if (linked.broken?.has(row.page)) problems.add("broken_links");
    if (linked.insecure?.has(row.page)) problems.add("https_to_http_links");
    const counts = { errors: 0, warnings: 0, notices: 0 };
    for (const check of problems) {
      const severity = CRAWL_ISSUES[check];
      if (severity === "ERROR") counts.errors += 1;
      else if (severity === "WARNING") counts.warnings += 1;
      else if (severity === "NOTICE") counts.notices += 1;
    }
    return { page: row.page, ...counts };
  });
}

/** The crawl pull behind a fetch: its task, its site and its day. */
export const crawlOf = internalQuery({
  args: { pullId: v.id("seoDataPulls") },
  returns: v.union(v.null(), v.object({ taskId: v.string(), websiteId: v.id("websites"), day: v.string() })),
  handler: async (ctx, args) => {
    const pull = await ctx.db.get(args.pullId);
    if (!pull?.taskId || !pull.websiteId || pull.operationId !== "site_crawl") return null;
    return { taskId: pull.taskId, websiteId: pull.websiteId, day: await runDayOf(ctx, pull) };
  },
});

/**
 * Fetch a finished crawl's pages and broken links, free, and keep them. Run
 * once the crawl's summary is in; safe to run again — each run replaces the
 * pull's rows.
 *
 * **Nothing is replaced until the whole detail is in hand.** A refusal on the
 * first request used to end the fetch as if the crawl had no pages, and the
 * older crawl's detail was then cleared: the Site audit was left empty
 * (reliability plan 3.6). Now a refusal or a failure changes nothing, and the
 * fetch is tried again later — the detail is kept free for thirty days — a
 * few times before the crawl says why it has none. Old rows are cleared
 * whole, not a thousand at a time, so a fetch run twice never doubles them.
 */
export const fetchCrawlDetail = internalAction({
  args: {
    pullId: v.id("seoDataPulls"),
    /** Tries so far; the first is none. */
    attempt: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const crawl: { taskId: string; websiteId: Id<"websites">; day: string } | null =
      await ctx.runQuery(internal.siteCrawlDetail.crawlOf, { pullId: args.pullId });
    if (!crawl) return null;
    let failure: string | null = null;
    try {
      const credentials = readDataForSeoCredentials();
      // Every row of one list, or why it could not all be read.
      const collect = async <Row>(
        path: string,
        extra: Record<string, unknown>,
        parse: (result: unknown) => Row[],
      ): Promise<{ rows: Row[]; cut: boolean } | { failure: string }> => {
        const rows: Row[] = [];
        for (let request = 0; request < MAX_DETAIL_REQUESTS; request += 1) {
          const envelope = await postDataForSeoTask(path, { id: crawl.taskId, limit: DETAIL_PAGE, offset: request * DETAIL_PAGE, ...extra }, credentials);
          const task = envelope.tasks?.[0];
          if (!task) return { failure: "DataForSEO's reply had no task in it." };
          if (task.status_code !== undefined && task.status_code >= 40000) {
            return { failure: task.status_message ?? `DataForSEO answered ${task.status_code}.` };
          }
          const page = parse(task.result);
          rows.push(...page);
          if (page.length < DETAIL_PAGE) return { rows, cut: false };
        }
        // Every request came back full: there may be more, never fetched.
        return { rows, cut: true };
      };
      const pages = await collect("/v3/on_page/pages", {}, parseCrawlPages);
      const links = "failure" in pages ? pages : await collect("/v3/on_page/links", { filters: [["is_broken", "=", true]] }, parseBrokenLinks);
      // Links to addresses that start with http: a problem's page lists each one. Kept when they can be read; a
      // refusal of this list alone leaves the rest of the detail as it is (site-audit-redo-plan-2026-11-30.md).
      const insecure = "failure" in pages || "failure" in links
        ? { rows: [], cut: false }
        : await collect("/v3/on_page/links", { filters: [["link_to", "like", "http:%"]] }, parseInsecureLinks);
      const insecureRows = "failure" in insecure ? [] : insecure.rows;
      if ("failure" in pages) failure = pages.failure;
      else if ("failure" in links) failure = links.failure;
      else {
        for (let more = true; more;) more = (await ctx.runMutation(internal.siteCrawlDetail.clearCrawlDetail, { pullId: args.pullId })).more;
        for (let start = 0; start < pages.rows.length; start += ROWS_PER_WRITE) {
          await ctx.runMutation(internal.siteCrawlDetail.writeCrawlPages, {
            websiteId: crawl.websiteId, pullId: args.pullId, day: crawl.day, rows: pages.rows.slice(start, start + ROWS_PER_WRITE),
          });
        }
        const everyLink = [...links.rows, ...insecureRows];
        for (let start = 0; start < everyLink.length; start += ROWS_PER_WRITE) {
          await ctx.runMutation(internal.siteCrawlDetail.writeCrawlLinks, {
            websiteId: crawl.websiteId, pullId: args.pullId, day: crawl.day, rows: everyLink.slice(start, start + ROWS_PER_WRITE),
          });
        }
        // Each page's problems by how serious, kept for every audit: a page's own site audit charts them.
        const counts = pageProblemCounts(pages.rows, { broken: new Set(links.rows.map((row) => row.fromPage)), insecure: new Set(insecureRows.map((row) => row.fromPage)) });
        for (let more = true; more;) more = (await ctx.runMutation(internal.siteCrawlDetail.clearCrawlPageHistory, { pullId: args.pullId })).more;
        for (let start = 0; start < counts.length; start += ROWS_PER_WRITE) {
          await ctx.runMutation(internal.siteCrawlDetail.writeCrawlPageHistory, {
            websiteId: crawl.websiteId, pullId: args.pullId, day: crawl.day, rows: counts.slice(start, start + ROWS_PER_WRITE),
          });
        }
        for (let more = true; more;) {
          more = (await ctx.runMutation(internal.siteCrawlDetail.clearOlderCrawlDetail, { websiteId: crawl.websiteId, pullId: args.pullId })).more;
        }
        await ctx.runMutation(internal.siteCrawlDetail.recordDetailCut, { pullId: args.pullId, cut: pages.cut || links.cut });
        // Your pages says which pages the crawl reached: rebuilt for every company whose own website it is.
        await ctx.runMutation(internal.holdPages.requestWebsiteRebuilds, { websiteId: crawl.websiteId });
        // Then the links in its pages' own words, read once a month for a company with Insights on (`sitePageLinks.ts`).
        await ctx.runMutation(internal.sitePageLinks.start, { websiteId: crawl.websiteId });
      }
    } catch (error) {
      failure = getErrorMessage(error);
    }
    if (failure === null) return null;

    const attempt = (args.attempt ?? 0) + 1;
    if (attempt < DETAIL_TRIES) {
      await ctx.scheduler.runAfter(DETAIL_RETRY_MS, internal.siteCrawlDetail.fetchCrawlDetail, { pullId: args.pullId, attempt });
      return null;
    }
    await ctx.runMutation(internal.seoCollectionParse.recordParseFailure, {
      pullId: args.pullId,
      error: `The crawl's page detail could not be fetched: ${failure}`,
    });
    return null;
  },
});

/** Whether the crawl's detail stopped at its request cap, on the crawl, so its lists say they are the first part. */
export const recordDetailCut = internalMutation({
  args: { pullId: v.id("seoDataPulls"), cut: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const row of await ctx.db.query("siteCrawls").withIndex("by_pull", (q) => q.eq("pullId", args.pullId)).take(5)) {
      await ctx.db.patch(row._id, { detailCut: args.cut ? true : undefined });
    }
    return null;
  },
});

/** Tries at a crawl's detail before it is left saying why, each a quarter of an hour after the last. */
const DETAIL_TRIES = 3;
const DETAIL_RETRY_MS = 15 * 60 * 1000;

const pageRowValidator = v.object({
  url: v.string(),
  page: v.string(),
  statusCode: v.optional(v.number()),
  resourceType: v.optional(v.string()),
  problems: v.array(v.string()),
  score: v.optional(v.number()),
  loadMs: v.optional(v.number()),
  largestPaintMs: v.optional(v.number()),
  sizeBytes: v.optional(v.number()),
  words: v.optional(v.number()),
  internalLinks: v.optional(v.number()),
  externalLinks: v.optional(v.number()),
  inboundLinks: v.optional(v.number()),
  clickDepth: v.optional(v.number()),
  redirectTo: v.optional(v.string()),
  canonical: v.optional(v.string()),
  duplicateMetaTags: v.optional(v.array(v.string())),
  textRate: v.optional(v.number()),
});

const linkRowValidator = v.object({
  from: v.string(),
  fromPage: v.string(),
  to: v.string(),
  type: v.optional(v.string()),
  direction: v.optional(v.string()),
  statusCode: v.optional(v.number()),
  dofollow: v.optional(v.boolean()),
  kind: v.optional(v.literal("insecure")),
});

const historyRowValidator = v.object({ page: v.string(), errors: v.number(), warnings: v.number(), notices: v.number() });

/** Clear a batch of one audit's page history, so a second fetch replaces it; `more` while any is left. */
export const clearCrawlPageHistory = internalMutation({
  args: { pullId: v.id("seoDataPulls") },
  returns: v.object({ more: v.boolean() }),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("siteCrawlPageHistory").withIndex("by_pull", (q) => q.eq("pullId", args.pullId)).take(OLD_ROWS_CLEARED);
    for (const row of rows) await ctx.db.delete(row._id);
    return { more: rows.length === OLD_ROWS_CLEARED };
  },
});

export const writeCrawlPageHistory = internalMutation({
  args: { websiteId: v.id("websites"), pullId: v.id("seoDataPulls"), day: v.string(), rows: v.array(historyRowValidator) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const row of args.rows) await ctx.db.insert("siteCrawlPageHistory", { websiteId: args.websiteId, pullId: args.pullId, day: args.day, ...row });
    return null;
  },
});

/**
 * A website's page history from the detail already kept, for its newest audit (site-audit-redo-plan-2026-11-30.md):
 * the audits before 30 November 2026 kept no history, and their detail is gone but the newest's. Safe to run again.
 */
export const fillPageHistoryFromNewest = internalMutation({
  args: { websiteId: v.id("websites") },
  returns: v.object({ pages: v.number() }),
  handler: async (ctx, args) => {
    const newest = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", args.websiteId)).order("desc").first();
    if (!newest) return { pages: 0 };
    const pages = await ctx.db.query("siteCrawlPages").withIndex("by_pull", (q) => q.eq("pullId", newest.pullId)).take(PAGES_READ);
    const broken = await ctx.db.query("siteCrawlLinks").withIndex("by_pull", (q) => q.eq("pullId", newest.pullId)).take(PAGES_READ);
    const linked = {
      broken: new Set(broken.filter((row) => row.kind === undefined).map((row) => row.fromPage)),
      insecure: new Set(broken.filter((row) => row.kind === "insecure").map((row) => row.fromPage)),
    };
    for (const row of await ctx.db.query("siteCrawlPageHistory").withIndex("by_pull", (q) => q.eq("pullId", newest.pullId)).take(PAGES_READ)) await ctx.db.delete(row._id);
    const counts = pageProblemCounts(pages, linked);
    for (const row of counts) await ctx.db.insert("siteCrawlPageHistory", { websiteId: args.websiteId, pullId: newest.pullId, day: newest.day, ...row });
    return { pages: counts.length };
  },
});

/** Clear a batch of what an earlier fetch of this crawl kept, so a second fetch replaces it; `more` while any is left. */
export const clearCrawlDetail = internalMutation({
  args: { pullId: v.id("seoDataPulls") },
  returns: v.object({ more: v.boolean() }),
  handler: async (ctx, args) => {
    const pages = await ctx.db.query("siteCrawlPages").withIndex("by_pull", (q) => q.eq("pullId", args.pullId)).take(OLD_ROWS_CLEARED);
    for (const row of pages) await ctx.db.delete(row._id);
    const links = await ctx.db.query("siteCrawlLinks").withIndex("by_pull", (q) => q.eq("pullId", args.pullId)).take(OLD_ROWS_CLEARED);
    for (const row of links) await ctx.db.delete(row._id);
    return { more: pages.length === OLD_ROWS_CLEARED || links.length === OLD_ROWS_CLEARED };
  },
});

export const writeCrawlPages = internalMutation({
  args: { websiteId: v.id("websites"), pullId: v.id("seoDataPulls"), day: v.string(), rows: v.array(pageRowValidator) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const row of args.rows) await ctx.db.insert("siteCrawlPages", { websiteId: args.websiteId, pullId: args.pullId, day: args.day, ...row });
    return null;
  },
});

export const writeCrawlLinks = internalMutation({
  args: { websiteId: v.id("websites"), pullId: v.id("seoDataPulls"), day: v.string(), rows: v.array(linkRowValidator) },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const row of args.rows) await ctx.db.insert("siteCrawlLinks", { websiteId: args.websiteId, pullId: args.pullId, day: args.day, ...row });
    return null;
  },
});

/**
 * A batch of an older crawl's pages and links, cleared once the newest
 * crawl's are in; `more` while any may be left. Oldest first — the index
 * keeps a site's rows in the order they were written — so a batch that finds
 * only the newest crawl's rows has cleared everything older.
 */
export const clearOlderCrawlDetail = internalMutation({
  args: { websiteId: v.id("websites"), pullId: v.id("seoDataPulls") },
  returns: v.object({ more: v.boolean() }),
  handler: async (ctx, args) => {
    let more = false;
    const pages = await ctx.db.query("siteCrawlPages").withIndex("by_site", (q) => q.eq("websiteId", args.websiteId)).take(OLD_ROWS_CLEARED);
    const oldPages = pages.filter((row) => row.pullId !== args.pullId);
    for (const row of oldPages) await ctx.db.delete(row._id);
    if (oldPages.length > 0 && pages.length === OLD_ROWS_CLEARED) more = true;
    const links = await ctx.db.query("siteCrawlLinks").withIndex("by_site", (q) => q.eq("websiteId", args.websiteId)).take(OLD_ROWS_CLEARED);
    const oldLinks = links.filter((row) => row.pullId !== args.pullId);
    for (const row of oldLinks) await ctx.db.delete(row._id);
    if (oldLinks.length > 0 && links.length === OLD_ROWS_CLEARED) more = true;
    return { more };
  },
});

/**
 * Pages read from the newest crawl: every page a standard crawl of 1,000
 * reaches. A crawl set larger is read this far and the screen says the list
 * is longer (docs/plans/active/sites-table-pages-plan.md, T11).
 */
const PAGES_READ = 1_000;

/** The problems whose pages come with the links behind them: each broken link, and each link to an http address. */
const LINKED_CHECKS = new Set(["broken_links", "https_to_http_links"]);

const crawlProblemPagesArgs = { siteId: v.id("companyWebsites"), check: v.string() };

/**
 * The pages of the newest crawl with one problem, and — for broken links —
 * the broken links on each: what "4 pages" on the Site audit is made of.
 */
export const crawlProblemPages = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: crawlProblemPagesArgs,
  returns: listWithCut(v.object({
    page: v.string(),
    url: v.string(),
    statusCode: v.union(v.number(), v.null()),
    brokenLinks: v.array(v.object({ to: v.string(), statusCode: v.union(v.number(), v.null()) })),
    /** For Secure pages linking to insecure ones: each link to an address that starts with http. */
    insecureLinks: v.array(v.object({ to: v.string() })),
    /** The page's figures that explain a problem on its page: where it redirects, how fast and big it is, its words. */
    redirectTo: v.union(v.string(), v.null()),
    loadMs: v.union(v.number(), v.null()),
    sizeBytes: v.union(v.number(), v.null()),
    words: v.union(v.number(), v.null()),
    textRate: v.union(v.number(), v.null()),
    duplicateMetaTags: v.array(v.string()),
  })),
  handler: async (ctx, args) => await readCrawlProblemPages(ctx, args),
});

/** crawlProblemPages's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readCrawlProblemPages(ctx: SiteReader, args: ObjectType<typeof crawlProblemPagesArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const newest = await ctx.db
    .query("siteCrawls")
    .withIndex("by_site_day", (q) => q.eq("websiteId", site.website._id))
    .order("desc")
    .first();
  if (!newest) return { rows: [], cut: null };
  const crawled = heldTo(await ctx.db.query("siteCrawlPages").withIndex("by_pull", (q) => q.eq("pullId", newest.pullId)).take(PAGES_READ + 1), PAGES_READ);
  const linked = LINKED_CHECKS.has(args.check);
  const links = linked
    ? heldTo(await ctx.db.query("siteCrawlLinks").withIndex("by_pull", (q) => q.eq("pullId", newest.pullId)).take(PAGES_READ + 1), PAGES_READ)
    : { rows: [], cut: null };
  const broken = args.check === "broken_links" ? links.rows.filter((link) => link.kind === undefined) : [];
  const insecure = args.check === "https_to_http_links" ? links.rows.filter((link) => link.kind === "insecure") : [];
  // Broken links was a flag on DataForSEO's page item, not among its `checks`, so the pages saved before 30 November
  // 2026 never list it (the problem's page listed none of the 2 November crawl's broken links). Its pages, and an
  // insecure link's, are the ones the saved links come from, with any page that does list the problem.
  const figures = (row: (typeof crawled.rows)[number] | undefined) => ({
    redirectTo: row?.redirectTo ?? null,
    loadMs: row?.loadMs ?? null,
    sizeBytes: row?.sizeBytes ?? null,
    words: row?.words ?? null,
    textRate: row?.textRate ?? null,
    duplicateMetaTags: row?.duplicateMetaTags ?? [],
  });
  const pages = new Map(crawled.rows.filter((row) => row.problems.includes(args.check)).map((row) => [row.url, { page: row.page, url: row.url, statusCode: row.statusCode ?? null, ...figures(row) }]));
  const byUrl = new Map(crawled.rows.map((row) => [row.url, row]));
  for (const link of [...broken, ...insecure]) {
    if (pages.has(link.from)) continue;
    const row = byUrl.get(link.from);
    pages.set(link.from, { page: row?.page ?? link.fromPage, url: link.from, statusCode: row?.statusCode ?? null, ...figures(row) });
  }
  const rows = [...pages.values()]
    .sort((left, right) => left.page.localeCompare(right.page))
    .map((row) => ({
      ...row,
      brokenLinks: broken
        .filter((link) => link.from === row.url)
        .map((link) => ({ to: link.to, statusCode: link.statusCode ?? null })),
      insecureLinks: insecure.filter((link) => link.from === row.url).map((link) => ({ to: link.to })),
    }));
  return { rows, cut: crawled.cut !== null || links.cut !== null || newest.detailCut === true ? rows.length : null };
}

const crawlPageAuditArgs = { siteId: v.id("companyWebsites"), page: v.string(), from: v.string() };
const nullableNumber = v.union(v.number(), v.null());

/** The middle of a list of figures, or null for none. */
function middleOf(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((left, right) => left - right);
  const half = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[half] : (sorted[half - 1] + sorted[half]) / 2;
}

/**
 * One page's own site audit (site-audit-redo-plan-2026-11-30.md; Anthony, 30 November 2026: "or do we need a third
 * level page"): what the newest audit found on it, its figures beside the website's typical page (the middle of every
 * page that answered), its problems with the links behind them, and its problems at each visit since `from`. Null when
 * the newest audit didn't reach the page.
 */
export const crawlPageAudit = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: crawlPageAuditArgs,
  returns: v.union(v.null(), v.object({
    day: v.string(),
    page: v.string(),
    url: v.string(),
    statusCode: nullableNumber,
    score: nullableNumber,
    loadMs: nullableNumber,
    sizeBytes: nullableNumber,
    words: nullableNumber,
    inboundLinks: nullableNumber,
    redirectTo: v.union(v.string(), v.null()),
    duplicateMetaTags: v.array(v.string()),
    textRate: nullableNumber,
    typical: v.object({ score: nullableNumber, loadMs: nullableNumber, sizeBytes: nullableNumber, words: nullableNumber, inboundLinks: nullableNumber }),
    /** The website's pages the audit opened that answered. */
    pagesAnswered: v.number(),
    /** How many of the website's pages have each of this page's problems: "as on 156 other pages". */
    problems: v.array(v.object({ check: v.string(), severity: v.union(v.literal("ERROR"), v.literal("WARNING"), v.literal("NOTICE")), pages: v.number() })),
    brokenLinks: v.array(v.object({ to: v.string(), statusCode: nullableNumber })),
    insecureLinks: v.array(v.object({ to: v.string() })),
    history: v.array(v.object({ day: v.string(), errors: v.number(), warnings: v.number(), notices: v.number() })),
  })),
  handler: async (ctx, args) => await readCrawlPageAudit(ctx, args),
});

export async function readCrawlPageAudit(ctx: SiteReader, args: ObjectType<typeof crawlPageAuditArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const websiteId = site.website._id;
  const newest = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", websiteId)).order("desc").first();
  if (!newest) return null;
  // Under its address as asked, or with its closing slash the other way: a sitemap and the audit can write one page two ways.
  let mine: Doc<"siteCrawlPages"> | undefined;
  for (const page of args.page === "/" ? ["/"] : [args.page, args.page.endsWith("/") ? args.page.slice(0, -1) : `${args.page}/`]) {
    mine ??= (await ctx.db.query("siteCrawlPages").withIndex("by_site_page", (q) => q.eq("websiteId", websiteId).eq("page", page)).take(5)).find((row) => row.pullId === newest.pullId);
  }
  if (!mine) return null;
  const every = await ctx.db.query("siteCrawlPages").withIndex("by_pull", (q) => q.eq("pullId", newest.pullId)).take(PAGES_READ);
  const answered = every.filter((row) => row.statusCode === 200);
  const middle = (field: "score" | "loadMs" | "sizeBytes" | "words" | "inboundLinks") =>
    middleOf(answered.flatMap((row) => (typeof row[field] === "number" ? [row[field] as number] : [])));
  const links = (await ctx.db.query("siteCrawlLinks").withIndex("by_pull", (q) => q.eq("pullId", newest.pullId)).take(PAGES_READ))
    .filter((link) => link.from === mine.url);
  const broken = links.filter((link) => link.kind === undefined);
  const insecure = links.filter((link) => link.kind === "insecure");
  const checks = new Set(mine.problems);
  if (broken.length > 0) checks.add("broken_links");
  if (insecure.length > 0) checks.add("https_to_http_links");
  const counted = new Map(newest.issues.map((issue) => [issue.check, issue.pages]));
  const weight = { ERROR: 0, WARNING: 1, NOTICE: 2 } as const;
  const problems = [...checks]
    .flatMap((check) => (CRAWL_ISSUES[check] ? [{ check, severity: CRAWL_ISSUES[check], pages: counted.get(check) ?? 1 }] : []))
    .sort((left, right) => weight[left.severity] - weight[right.severity] || right.pages - left.pages);
  const history = await ctx.db
    .query("siteCrawlPageHistory")
    .withIndex("by_site_page_day", (q) => q.eq("websiteId", websiteId).eq("page", mine.page).gte("day", args.from))
    .take(60);
  return {
    day: newest.day,
    page: mine.page,
    url: mine.url,
    statusCode: mine.statusCode ?? null,
    score: mine.score ?? null,
    loadMs: mine.loadMs ?? null,
    sizeBytes: mine.sizeBytes ?? null,
    words: mine.words ?? null,
    inboundLinks: mine.inboundLinks ?? null,
    redirectTo: mine.redirectTo ?? null,
    duplicateMetaTags: mine.duplicateMetaTags ?? [],
    textRate: mine.textRate ?? null,
    pagesAnswered: answered.length,
    typical: { score: middle("score"), loadMs: middle("loadMs"), sizeBytes: middle("sizeBytes"), words: middle("words"), inboundLinks: middle("inboundLinks") },
    problems,
    brokenLinks: broken.map((link) => ({ to: link.to, statusCode: link.statusCode ?? null })),
    insecureLinks: insecure.map((link) => ({ to: link.to })),
    history: history.map((row) => ({ day: row.day, errors: row.errors, warnings: row.warnings, notices: row.notices })),
  };
}
