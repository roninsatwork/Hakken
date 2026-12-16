import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalQuery, type QueryCtx } from "./_generated/server";
import { getActiveCompanyId } from "./authz";
import { holdSearch } from "./holdLists";
import { pageKey } from "./insightsPagesRead";
import { normaliseKeyword } from "./seoJudgments";
import { listHold, myRivals } from "./siteAccess";
import { isHost } from "./siteGoogleSerp";
import { tenantAction, type TenantActionCtx } from "./tenantFunctions";
import { lastMapBuild, mapPagesOf } from "./topicalMaps";
import { monthsBefore } from "./topicPages";
import { insightsOn } from "./topicResults";
import type { Site } from "./websiteSiteRows";
import { appError } from "./utils/appError";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * Insights → Cannibalisation's reads from the other sections (insights-cannibalisation-plan-2026-12-16.md): Google's
 * results for a keyword from Visibility, kept for the searches a company tracks there, and what each page of a pair
 * says, from the page reads Topical Maps already makes of the website's pages each month. Nothing is bought or read
 * afresh: a page or a keyword these don't hold says so.
 */

type Reader = { db: QueryCtx["db"] };

/** The most keywords a pair's page looks up on the company's Visibility list, the most shown first. */
export const VISIBILITY_KEYWORDS_READ = 500;
/** The most of the map's page reads read to find the links into a pair's pages: a big map's pages past it aren't counted. */
export const LINK_READS_MOST = 300;
/** Page reads read at once, inside what one query holds: each holds the page's words too. */
const READS_AT_ONCE = 20;
/** The link words named for a page, the most used first. */
export const LINK_WORDS_NAMED = 3;

// ---------------------------------------------------------------------------------------------------------------------
// Google's results, from Visibility
// ---------------------------------------------------------------------------------------------------------------------

/** One result on Google's page for a keyword, as Visibility kept it: a website's best place on it. */
export const resultValidator = v.object({
  position: v.number(),
  domain: v.string(),
  /** The address's path; empty when Visibility kept none. */
  page: v.string(),
  /** Its key (`pageKey`), for the website's own pages, which open their Insights page. */
  key: v.union(v.string(), v.null()),
  /** The website itself, one of the company's tracked websites, or neither. */
  whose: v.union(v.literal("YOURS"), v.literal("TRACKED"), v.literal("OTHER")),
});
export type KeywordResult = Infer<typeof resultValidator>;

/** Google's page for a keyword at Visibility's newest check, when the company tracks it there; null otherwise. */
export type KeptResults = { day: string; results: KeywordResult[] };

/** The company's tracked websites' hosts, for telling their results apart. */
export async function trackedHostsOf(ctx: Reader & { companyId?: unknown }, site: Site): Promise<string[]> {
  const rivals = await myRivals(ctx, site);
  return rivals.filter((rival) => rival.summary.relationship === "TRACKED").map((rival) => rival.website.host);
}

/**
 * A keyword's newest page of Google's results, as Visibility's own keyword screen reads it (`readKeywordRecord`): only
 * while the keyword is on the company's own list there, as the pages are shared between companies. Null when it isn't,
 * or none is kept.
 */
export async function resultsOf(ctx: Reader, site: Site, keyword: string, tracked: readonly string[]): Promise<KeptResults | null> {
  const searched = normaliseKeyword(keyword);
  if (!(await holdSearch(ctx, listHold(site), searched))) return null;
  const serp = await ctx.db
    .query("siteSerpPages")
    .withIndex("by_keyword_place_day", (q) => q.eq("keyword", searched).eq("locationCode", site.place))
    .order("desc")
    .first();
  if (!serp) return null;
  const host = site.website.host;
  return {
    day: serp.day,
    results: serp.results.map((result) => {
      const yours = isHost(result.domain, host);
      const page = result.url ? pathOf(result.url) : "";
      return {
        position: result.position,
        domain: result.domain,
        page,
        key: yours && result.url ? pageKey(result.url) : null,
        whose: yours ? "YOURS" as const : tracked.some((other) => isHost(result.domain, other)) ? "TRACKED" as const : "OTHER" as const,
      };
    }),
  };
}

/**
 * Whether one of the company's tracked websites is above both of a pair's pages on Google's page for a keyword. Google's
 * page keeps a website's best place only, so above the website's best is above both its pages. Null when Visibility
 * holds no page for the keyword.
 */
export function trackedAbove(kept: KeptResults | null): boolean | null {
  if (!kept) return null;
  const own = kept.results.filter((result) => result.whose === "YOURS").reduce((best, result) => Math.min(best, result.position), Number.POSITIVE_INFINITY);
  return kept.results.some((result) => result.whose === "TRACKED" && result.position < own);
}

function pathOf(address: string): string {
  const match = /^https?:\/\/[^/]+(\/[^?#]*)?/i.exec(address.trim());
  return match ? match[1] || "/" : address.trim();
}

// ---------------------------------------------------------------------------------------------------------------------
// What each page says, from Topical Maps' page reads
// ---------------------------------------------------------------------------------------------------------------------

const saysValidator = v.object({
  /** The month the page was read in, "2026-12", and the day. */
  month: v.string(),
  readOn: v.string(),
  title: v.union(v.string(), v.null()),
  heading: v.union(v.string(), v.null()),
  words: v.number(),
  /** Its key topic on the website's topical map, and whether it's that topic's main page; null when not on it. */
  topic: v.union(v.null(), v.object({ name: v.string(), main: v.boolean() })),
  /** Links to it from the website's other pages that were read, and the words those links use most. */
  linksIn: v.number(),
  linkWords: v.array(v.string()),
});
export type PageSays = Infer<typeof saysValidator>;

const pairSaysValidator = v.object({
  /** The website's newest topical map, when there is one: the pages it reads are what's counted. */
  mapped: v.boolean(),
  /** Pages of the map read, and those counted for links (at most `LINK_READS_MOST`). */
  read: v.number(),
  a: v.union(saysValidator, v.null()),
  b: v.union(saysValidator, v.null()),
});
export type PairSays = Infer<typeof pairSaysValidator>;

/** The website's newest map: its host, month and each page on it with its topic, when the caller's company owns it. */
export const mapPagesFor = internalQuery({
  args: { companyId: v.id("companies"), siteId: v.id("companyWebsites") },
  returns: v.object({
    refused: v.union(v.string(), v.null()),
    host: v.string(),
    month: v.union(v.string(), v.null()),
    pages: v.array(v.object({ page: v.string(), topic: v.string(), main: v.boolean() })),
  }),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.siteId);
    const none = { host: "", month: null, pages: [] };
    if (!hold || hold.companyId !== args.companyId) return { refused: "That website is not one your company holds.", ...none };
    if (isTrackedHold(hold)) return { refused: "That website isn't one your company owns.", ...none };
    if (!(await insightsOn(ctx, hold.companyId))) return { refused: "Insights is switched off for this company.", ...none };
    const website = await ctx.db.get(hold.websiteId);
    const build = await lastMapBuild(ctx, hold._id);
    if (!build) return { refused: null, ...none, host: website?.host ?? "" };
    const names = new Map(build.topics.map((topic) => [topic.key, topic.name]));
    const pages = (await mapPagesOf(ctx, build._id))
      .filter((row: Doc<"insightMapPages">) => row.page && (row.status === "HAVE" || row.status === "IMPROVE"))
      .map((row) => ({ page: row.page!, topic: names.get(row.groupKey) ?? row.groupKey, main: row.depth === 1 }));
    return { refused: null, host: build.host, month: build.month, pages };
  },
});

/** Pages' newest reads this month or last: their title, main heading, words counted and links. Never their words. */
export const pageReadsFor = internalQuery({
  args: { urls: v.array(v.string()), month: v.string() },
  returns: v.array(v.object({
    url: v.string(),
    month: v.string(),
    readAt: v.number(),
    title: v.union(v.string(), v.null()),
    heading: v.union(v.string(), v.null()),
    words: v.number(),
    links: v.array(v.object({ to: v.string(), words: v.string() })),
  })),
  handler: async (ctx, args) => {
    const rows = [];
    for (const url of args.urls.slice(0, READS_AT_ONCE)) {
      for (const month of [args.month, monthsBefore(args.month, 1)]) {
        const row = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", month)).first();
        if (!row) continue;
        if (row.status === "READ") {
          rows.push({
            url,
            month,
            readAt: row.readAt,
            title: row.title ?? null,
            heading: row.headings.find((heading) => heading.level === 1)?.text ?? null,
            words: row.words,
            links: row.links,
          });
        }
        break;
      }
    }
    return rows;
  },
});

export const pairSays = tenantAction({
  args: { siteId: v.id("companyWebsites"), a: v.string(), b: v.string() },
  returns: pairSaysValidator,
  handler: async (ctx, args): Promise<PairSays> => await saysOf(ctx, args.siteId, pageKey(args.a), pageKey(args.b)),
});

/** The two pages' reads, and the links to each from the map's other pages that were read. */
async function saysOf(ctx: TenantActionCtx, siteId: Id<"companyWebsites">, a: string, b: string): Promise<PairSays> {
  const companyId = getActiveCompanyId(ctx.user);
  if (!companyId) throw appError("NOT_FOUND", "That website is not one your company holds.");
  const map: { refused: string | null; host: string; month: string | null; pages: Array<{ page: string; topic: string; main: boolean }> } =
    await ctx.runQuery(internal.insightsCannibalisationReads.mapPagesFor, { companyId: companyId as Id<"companies">, siteId });
  if (map.refused) throw appError("NOT_FOUND", map.refused);
  if (!map.month) return { mapped: false, read: 0, a: null, b: null };
  const host = map.host.replace(/^www\./, "").toLowerCase();
  // The map reads a page by its address on the website's own host (`topicalMapsFullRun.ts`); either form may be held.
  const forms = (path: string) => [`https://${map.host}${path}`, `https://www.${host}${path}`, `https://${host}${path}`]
    .filter((form, at, all) => all.indexOf(form) === at);
  const pathsOf = (key: string) => (key === "/" ? ["/"] : [`${key}/`, key]);
  const read = async (urls: string[]) => {
    const rows: Array<{ url: string; month: string; readAt: number; title: string | null; heading: string | null; words: number; links: Array<{ to: string; words: string }> }> = [];
    for (let at = 0; at < urls.length; at += READS_AT_ONCE) {
      rows.push(...await ctx.runQuery(internal.insightsCannibalisationReads.pageReadsFor, { urls: urls.slice(at, at + READS_AT_ONCE), month: map.month! }));
    }
    return rows;
  };
  // The map's own pages, each read once, for the links to the pair's pages in their words.
  const mapPaths = [...new Set(map.pages.map((page) => page.page))].slice(0, LINK_READS_MOST);
  const mapReads = await read(mapPaths.flatMap((path) => forms(path.startsWith("/") ? path : pathOf(path))));
  const byPage = new Map<string, (typeof mapReads)[number]>();
  for (const row of mapReads) if (!byPage.has(pageKey(row.url))) byPage.set(pageKey(row.url), row);
  const own = async (key: string) => byPage.get(key) ?? (await read(pathsOf(key).flatMap(forms)))[0] ?? null;
  const says = async (key: string): Promise<PageSays | null> => {
    const row = await own(key);
    if (!row) return null;
    let linksIn = 0;
    const words = new Map<string, number>();
    for (const [from, other] of byPage) {
      if (from === key) continue;
      for (const link of other.links) {
        if (!onHost(link.to, host) || pageKey(link.to) !== key) continue;
        linksIn += 1;
        const said = link.words.trim().toLowerCase();
        if (said) words.set(said, (words.get(said) ?? 0) + 1);
      }
    }
    const onMap = map.pages.find((page) => pageKey(page.page) === key) ?? null;
    return {
      month: row.month,
      readOn: new Date(row.readAt).toISOString().slice(0, 10),
      title: row.title,
      heading: row.heading,
      words: row.words,
      topic: onMap ? { name: onMap.topic, main: onMap.main } : null,
      linksIn,
      linkWords: [...words].sort((left, right) => right[1] - left[1] || left[0].localeCompare(right[0])).slice(0, LINK_WORDS_NAMED).map(([said]) => said),
    };
  };
  return { mapped: true, read: byPage.size, a: await says(a), b: await says(b) };
}

function onHost(address: string, host: string): boolean {
  try {
    return new URL(address).hostname.replace(/^www\./, "").toLowerCase() === host;
  } catch {
    return false;
  }
}
