import { v } from "convex/values";
import { holdFirstCheck, holdSearch } from "./holdLists";
import { ownSite, pageKey } from "./insightsPagesRead";
import { listHold, myRivals, type SiteReader } from "./siteAccess";
import { keywordStanding, readKeywordCopy } from "./siteKeywordCopy";
import { newestSerpPage, readKeywordRecord, rivalCheckDays, rivalRanksOf, serpShown, standingStatsOf, trackedStandings } from "./siteRecords";
import { tenantQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { menuFeaturesFor } from "./utils/featureSwitchReads";
import type { Site } from "./websiteSiteRows";

/**
 * Insights → Pages → a page's part 07, Visibility, and the keyword page it opens
 * (insights-page-tracked-ranks-plan-2026-12-18.md): where the company's tracked websites rank on Google for the page's
 * keywords, at Visibility's newest check. Both read what Visibility's own screens read: a page's keywords as its page
 * screen lists them (`listKeywords` with `path`, from the keyword copy), and each tracked website's standing as its
 * keyword screen does (`readKeywordRecord`, `trackedStandings`). Nothing here is kept for Insights alone.
 */

/**
 * The most lookups part 07 makes in one read: one for each tracked website's latest check, then a keyword costs one for
 * each tracked website and four more (whether it's tracked, its first check, its figures and Google's page). With Ronins' 7 tracked websites that's 181 keywords, past
 * the 75 its busiest page, /web-design-london/, ranks for. The answer says how many were looked up, and the part says when some weren't.
 */
export const RANK_LOOKUPS_MOST = 2_000;
const LOOKUPS_A_KEYWORD = 4;

const standingValidator = v.object({
  siteId: v.id("companyWebsites"),
  host: v.string(),
  position: v.union(v.number(), v.null()),
  /** Its ranking page's path, or null when it isn't on Google's page. */
  page: v.union(v.string(), v.null()),
  day: v.union(v.string(), v.null()),
});

/** Whether the company has Visibility: without it neither screen shows its figures. */
async function visibilityOn(ctx: SiteReader, site: Site): Promise<boolean> {
  return (await menuFeaturesFor(ctx, site.hold.companyId)).includes(MENU_FEATURES.visibility);
}

/** A page's path as Visibility's page list holds it: with its closing slash or without. */
async function pageNamed(ctx: SiteReader, site: Site, key: string): Promise<string | null> {
  for (const page of key === "/" ? ["/"] : [`${key}/`, key]) {
    const row = await ctx.db
      .query("sitePageRanks")
      .withIndex("by_site_page", (q) => q.eq("websiteId", site.website._id).eq("locationCode", site.place).eq("page", page))
      .first();
    if (row) return row.page;
  }
  return null;
}

/** The company's other websites in the order their colours are given: owned first, then by host (`myRivals`). */
/**
 * The company's tracked websites, in Visibility's order, each saying whether Visibility has checked its keywords yet. One
 * not checked has no place on any keyword, which isn't "not on Google": the screens name it apart.
 */
const websitesOf = (rivals: Awaited<ReturnType<typeof myRivals>>, checkDays: ReadonlyMap<string, string | null>) =>
  rivals.map((rival) => ({ siteId: rival.hold._id, host: rival.summary.host, checked: (checkDays.get(rival.hold._id) ?? null) !== null }));
const websiteValidator = v.object({ siteId: v.id("companyWebsites"), host: v.string(), checked: v.boolean() });

/**
 * Tracked websites best first: by position, those Google didn't show last. Visibility's keyword screen keeps its own
 * order (owned websites first, then by name), so the top website is found here, never taken as the first in its list.
 */
function bestFirst<T extends { position: number | null; host: string }>(standings: T[]): T[] {
  return [...standings].sort((a, b) => (a.position ?? Infinity) - (b.position ?? Infinity) || a.host.localeCompare(b.host));
}

/** Part 07: the page's keywords where a tracked website shows on Google, with each website above the page and below it. */
export const pageRanks = tenantQuery({
  args: { siteId: v.id("companyWebsites"), key: v.string() },
  returns: v.union(
    v.object({ state: v.literal("OFF") }),
    v.object({
      state: v.literal("READY"),
      /** The page's keywords on Google now, in Visibility, and how many of them were looked up. */
      keywords: v.number(),
      read: v.number(),
      /** The newest check of the page's keywords. */
      day: v.union(v.string(), v.null()),
      /** False while Visibility hasn't checked the website yet: no keyword is known, so none is said. */
      checked: v.boolean(),
      websites: v.array(websiteValidator),
      rows: v.array(v.object({
        keyword: v.string(),
        volume: v.union(v.number(), v.null()),
        position: v.number(),
        page: v.string(),
        day: v.string(),
        /** The tracked websites above the page on it, best first. */
        above: v.array(standingValidator),
        /** The tracked websites below the page on it, best first (Anthony, 18 December 2026: "can we add the below us too"). */
        below: v.array(standingValidator),
      })),
    }),
  ),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    if (!(await visibilityOn(ctx, site))) return { state: "OFF" as const };
    const key = pageKey(args.key);
    const [copy, rivals] = await Promise.all([readKeywordCopy(ctx, site.website._id, site.place), myRivals(ctx, site)]);
    // As Visibility's page screen lists them: ranking now, with this page as the website's page on Google.
    const own = (copy?.rows ?? [])
      .filter((row) => keywordStanding(row, copy?.latestCheckDay ?? null) === "current" && row.position !== null && pageKey(row.page) === key)
      .sort((left, right) => (right.volume ?? -1) - (left.volume ?? -1) || left.keyword.localeCompare(right.keyword));
    // Each tracked website's latest check, read once: one lookup each, before the keywords' own.
    const checkDays = await rivalCheckDays(ctx, rivals, site.place);
    const most = Math.floor((RANK_LOOKUPS_MOST - rivals.length) / (rivals.length + LOOKUPS_A_KEYWORD));
    const holdId = listHold(site);
    const rows = [];
    for (const row of own.slice(0, most)) {
      const position = row.position as number;
      const [listed, firstCheck] = await Promise.all([holdSearch(ctx, holdId, row.keyword), holdFirstCheck(ctx, holdId, row.keyword)]);
      const stats = !listed && firstCheck ? await standingStatsOf(ctx, site, row.keyword) : null;
      const serp = listed || stats ? await newestSerpPage(ctx, row.keyword, site.place) : null;
      const { shownSerp } = serpShown(listed, firstCheck, stats, serp);
      const standings = trackedStandings(await rivalRanksOf(ctx, rivals, site.place, row.keyword, checkDays), shownSerp);
      const placed = bestFirst(standings)
        .filter((standing) => standing.position !== null)
        .map(({ siteId, host, position: at, page, day }) => ({ siteId, host, position: at, page, day }));
      const above = placed.filter((standing) => (standing.position as number) < position);
      const below = placed.filter((standing) => (standing.position as number) >= position);
      // Every keyword where a tracked website shows on Google, above the page or below it (Anthony, 18 December 2026:
      // "all keywords").
      if (placed.length > 0) rows.push({ keyword: row.keyword, volume: row.volume, position, page: row.page, day: row.day, above, below });
    }
    const day = copy?.latestCheckDay ?? own.reduce<string | null>((newest, row) => (newest === null || row.day > newest ? row.day : newest), null);
    return { state: "READY" as const, keywords: own.length, read: Math.min(own.length, most), day, checked: copy !== null, websites: websitesOf(rivals, checkDays), rows };
  },
});

/** The keyword page: where the website and every tracked website rank for one keyword, as Visibility's keyword screen reads it. */
export const keywordRanks = tenantQuery({
  /** `key`: the page it was opened from, named by its address in the way back. */
  args: { siteId: v.id("companyWebsites"), keyword: v.string(), key: v.string() },
  returns: v.union(
    v.object({ state: v.literal("OFF") }),
    v.object({
      state: v.literal("READY"),
      keyword: v.string(),
      /** The page it was opened from, as Visibility names it ("/ai-agency/"), or null when Visibility has no record of it. */
      from: v.union(v.string(), v.null()),
      /** Monthly searches, from Visibility's keyword list, else Google Ads' figure Visibility bought for it. */
      volume: v.union(v.number(), v.null()),
      /** The website's own standing: its page on Google and that page's key, for its Insights page. */
      yours: v.union(v.null(), v.object({ position: v.union(v.number(), v.null()), page: v.string(), key: v.string(), day: v.string() })),
      websites: v.array(websiteValidator),
      tracked: v.array(standingValidator),
    }),
  ),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    if (!(await visibilityOn(ctx, site))) return { state: "OFF" as const };
    const [record, rivals, from] = await Promise.all([
      readKeywordRecord(ctx, { siteId: args.siteId, keyword: args.keyword }),
      myRivals(ctx, site),
      pageNamed(ctx, site, pageKey(args.key)),
    ]);
    const checkDays = await rivalCheckDays(ctx, rivals, site.place);
    const rank = record.rank && record.rank.status !== "LOST" ? record.rank : null;
    return {
      state: "READY" as const,
      keyword: record.keyword,
      from,
      volume: record.search?.volume ?? record.bought?.volume ?? null,
      yours: rank ? { position: rank.position, page: rank.page, key: pageKey(rank.page || "/"), day: rank.day } : null,
      websites: websitesOf(rivals, checkDays),
      tracked: bestFirst(record.rivals).map(({ siteId, host, position, page, day }) => ({ siteId, host, position, page, day })),
    };
  },
});
