import { v, type ObjectType } from "convex/values";
import { seenValidator } from "./utils/hakkenSees";
import { overviewGapsSees } from "./utils/sees/radar";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { listHold, listWebsiteId, requireMySite, type SiteReader } from "./siteAccess";
import { holdSearches } from "./holdLists";
import { searchVolumeOf } from "./searchVolumes";
import { MAX_LIST, type Site } from "./websiteSiteRows";
import { asOfListCheck, searchStats } from "./siteGoogle";
import type { QueryCtx } from "./_generated/server";

type Reader = { db: QueryCtx["db"] };

/**
 * Generative Search → Brand radar → AI Overview gaps (moved from Visibility on
 * 26 November 2026, brand-radar-generative-search-plan-2026-11-26.md; first
 * docs/plans/active/discovery-local-reputation-ai-plan.md, step 3, D18): the
 * website's tracked searches where Google shows an AI Overview, whether it
 * cites the website, who it cites instead, and the website's own page for the
 * search, read from the Google checks already bought, each in small
 * (`serpOverviews`), so it costs nothing more.
 *
 * The place is the newest check's, as the search's own page shows it, never the
 * estimate (`siteKeywordRanks`): "gcse courses" read 2nd from the estimate when
 * the check on 2 November 2026 found 88th. Every website cited is kept: the
 * first 3 left out a rival on "home schooling uk online".
 */
const DAY_MS = 86_400_000;

const overviewGapsArgs = { siteId: v.id("companyWebsites") };

export const overviewGaps = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: overviewGapsArgs,
  returns: v.object({
    searches: v.number(),
    quotedBefore: v.union(v.number(), v.null()),
    /** The newest check day that's at least a month old, which `quotedBefore` counts from. */
    beforeDay: v.union(v.string(), v.null()),
    rows: v.array(v.object({
      keyword: v.string(),
      volume: v.union(v.number(), v.null()),
      /** Where the newest check found the website, or null when it wasn't in the top 100 (or not checked yet). */
      position: v.union(v.number(), v.null()),
      /** The newest check's day. */
      checked: v.union(v.string(), v.null()),
      overview: v.boolean(),
      quotesYou: v.boolean(),
      /** Every website it cites, this one first where cited. */
      quotes: v.array(v.string()),
      yourPage: v.union(v.string(), v.null()),
    })),
    seen: seenValidator,
  }),
  handler: async (ctx, args) => await readOverviewGaps(ctx, args),
});

/** overviewGaps's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readOverviewGaps(ctx: SiteReader, args: ObjectType<typeof overviewGapsArgs>) {
  const result = await readOverviews(ctx, await requireMySite(ctx, args.siteId));
  return { ...result, seen: overviewGapsSees(result) };
}

/** Each tracked search's AI Overview from its newest check, and how many quoted the website a month before: the page's rows, and Your assets'. */
export async function readOverviews(ctx: Reader, site: Site) {
  const host = site.website.host;
  const websiteId = listWebsiteId(site);
  const searches = await holdSearches(ctx, listHold(site), MAX_LIST, { activeOnly: true });
  const isHost = (domain: string) => {
    const name = domain.toLowerCase().replace(/^www\./, "");
    return name === host || name.endsWith(`.${host}`);
  };
  const monthAgo = new Date(Date.now() - 30 * DAY_MS).toISOString().slice(0, 10);
  let quotedBefore: number | null = null;
  let beforeDay: string | null = null;
  const rows = [];
  for (const search of searches) {
    const [page, before, rank, own, list] = await Promise.all([
      ctx.db.query("serpOverviews").withIndex("by_keyword_place_day", (q) => q.eq("keyword", search.keyword).eq("locationCode", site.place)).order("desc").first(),
      ctx.db.query("serpOverviews").withIndex("by_keyword_place_day", (q) => q.eq("keyword", search.keyword).eq("locationCode", site.place).lte("day", monthAgo)).order("desc").first(),
      ctx.db.query("siteKeywordRanks").withIndex("by_site_keyword", (q) => q.eq("websiteId", websiteId).eq("locationCode", site.place).eq("keyword", search.keyword)).first(),
      searchStats(ctx, site.website._id, search.keyword, site.place),
      websiteId === site.website._id ? Promise.resolve(null) : searchStats(ctx, websiteId, search.keyword, site.place),
    ]);
    // A competitor's place as of the list's newest check, as the search's own page reads it (`asOfListCheck`).
    const checked = websiteId === site.website._id ? own : asOfListCheck(own, list);
    if (before) {
      quotedBefore = (quotedBefore ?? 0) + (before.domains.some(isHost) ? 1 : 0);
      if (!beforeDay || before.day > beforeDay) beforeDay = before.day;
    }
    if (!page) continue;
    const yourPage = rank?.page || null;
    const volume = rank?.volumeKnown ? rank.volume : (await searchVolumeOf(ctx, search.keyword, site.place))?.volume ?? null;
    rows.push({
      keyword: search.keyword,
      volume,
      position: checked?.lastPosition ?? null,
      checked: checked?.lastCheckedDay ?? null,
      overview: page.overview,
      quotesYou: page.domains.some(isHost),
      // Every website it cites, this one first where it is among them, as drawn.
      quotes: [...new Set(page.domains.map((domain) => domain.replace(/^www\./, "")))].sort((left, right) => Number(isHost(right)) - Number(isHost(left))),
      yourPage: yourPage || null,
    });
  }
  return { searches: rows.length, quotedBefore, beforeDay, rows };
}
