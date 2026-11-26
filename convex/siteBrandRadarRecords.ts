import { v } from "convex/values";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { listHold, listWebsiteId, myRivals, requireMySite } from "./siteAccess";
import { holdSearch } from "./holdLists";
import { questionsOf, readings } from "./siteBrandRadar";
import { asOfListCheck, searchStats } from "./siteGoogle";
import { searchVolumeOf } from "./searchVolumes";
import { normaliseKeyword } from "./seoJudgments";
import { siteKindOf } from "./utils/siteKinds";
import { hostOfUrl, pathOfUrl, urlIsOnHost } from "./utils/urlParts";

/**
 * Two of Brand radar's own pages in Generative Search (brand-radar-generative-search-plan-2026-11-26.md, step 4): a
 * page AI cites, and one of your tracked searches. Both read only what's already saved: the monthly readings, the
 * newest Google check and its AI Overview. Nothing is bought here.
 */

const kindValidator = v.union(v.literal("DIRECTORY"), v.literal("REVIEWS"), v.literal("FORUM"), v.literal("NEWS"), v.literal("VIDEO"), v.literal("REFERENCE"), v.literal("WEBSITE"), v.literal("RIVAL"), v.literal("YOURS"));
const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, "");
const sameUrl = (left: string, right: string) => left.replace(/\/$/, "").replace(/^https?:\/\/(www\.)?/, "") === right.replace(/\/$/, "").replace(/^https?:\/\/(www\.)?/, "");
/** The most results the search's page lists: Google's first 100. */
const MOST_RESULTS = 100;

/**
 * A page AI cites (way 2, "Its biggest questions"): the Brand radar questions it's cited for, how often each is
 * searched, where the AI Overview named you, and whether it cited one of your pages too.
 */
export const pageDetail = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), url: v.string() },
  returns: v.object({
    url: v.string(),
    host: v.string(),
    path: v.string(),
    kind: kindValidator,
    found: v.boolean(),
    month: v.union(v.string(), v.null()),
    /** Times an AI Overview cited it, in your reading and your rivals'. */
    times: v.number(),
    questions: v.array(v.object({
      question: v.string(),
      volume: v.number(),
      /** Where the AI Overview named you among those named, or null. */
      you: v.union(v.number(), v.null()),
      /** Your page the AI Overview cited for the same question, as a path. */
      yourPage: v.union(v.string(), v.null()),
    })),
  }),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const { readings: all } = await readings(ctx, site);
    const own = all.find((reading) => reading.you)?.website.host ?? site.website.host;
    const rivalHosts = all.filter((reading) => !reading.you).map((reading) => reading.website.host);
    const host = bareHost(hostOfUrl(args.url));
    const kind = urlIsOnHost(args.url, own) ? "YOURS" as const
      : rivalHosts.some((rival) => host === rival || host.endsWith(`.${rival}`)) ? "RIVAL" as const : siteKindOf(host);

    // Every question once: who each reading names and where, its pages, and whether it cites this page.
    const byQuestion = new Map<string, { question: string; volume: number; named: Array<{ you: boolean; at: number }>; cites: number; yourPage: string | null }>();
    for (const reading of all) {
      if (!reading.part) continue;
      for (const entry of questionsOf(reading.part)) {
        const key = entry.question.toLowerCase();
        const row = byQuestion.get(key) ?? { question: entry.question, volume: entry.volume, named: [], cites: 0, yourPage: null };
        if (entry.firstAt !== null) row.named.push({ you: reading.you, at: entry.firstAt });
        if (entry.pages.some((url) => sameUrl(url, args.url))) row.cites += 1;
        const yours = entry.pages.find((url) => urlIsOnHost(url, own));
        if (yours && !row.yourPage) row.yourPage = pathOfUrl(yours);
        byQuestion.set(key, row);
      }
    }
    const cited = [...byQuestion.values()].filter((row) => row.cites > 0);
    return {
      url: args.url,
      host,
      path: pathOfUrl(args.url),
      kind,
      found: cited.length > 0,
      month: all.find((reading) => reading.you)?.part?.month ?? null,
      times: cited.reduce((sum, row) => sum + row.cites, 0),
      questions: cited.map((row) => {
        const order = [...row.named].sort((left, right) => left.at - right.at);
        const you = order.findIndex((entry) => entry.you);
        return { question: row.question, volume: row.volume, you: you >= 0 ? you + 1 : null, yourPage: kind === "YOURS" ? null : row.yourPage };
      }),
    };
  },
});

/**
 * One of your tracked searches (way 2, "The results page"): where the newest check found you and the check before,
 * the websites the AI Overview cites at the top, then Google's results as it showed them that day, you lit. Only a
 * search on the company's own list is read: another company's searches answer as one not found.
 */
export const searchDetail = moduleQuery({
  module: MENU_FEATURES.generativeSearch,
  args: { siteId: v.id("companyWebsites"), keyword: v.string() },
  returns: v.object({
    keyword: v.string(),
    found: v.boolean(),
    /** Where the newest check found you, or null when you weren't in the top 100. */
    place: v.union(v.number(), v.null()),
    checked: v.union(v.string(), v.null()),
    placeBefore: v.union(v.number(), v.null()),
    checkedBefore: v.union(v.string(), v.null()),
    volume: v.union(v.number(), v.null()),
    overview: v.boolean(),
    /** Every website the newest AI Overview cites, yours first where it's one. */
    cites: v.array(v.string()),
    /** The websites the AI Overview cited at the check before. */
    citedBefore: v.array(v.string()),
    rivals: v.array(v.string()),
    results: v.array(v.object({ position: v.number(), domain: v.string(), url: v.union(v.string(), v.null()), isYou: v.boolean() })),
  }),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const keyword = normaliseKeyword(args.keyword);
    const host = site.website.host;
    const isYou = (domain: string) => {
      const name = bareHost(domain);
      return name === host || name.endsWith(`.${host}`);
    };
    const listed = await holdSearch(ctx, listHold(site), keyword);
    const empty = { keyword, found: false, place: null, checked: null, placeBefore: null, checkedBefore: null, volume: null, overview: false, cites: [], citedBefore: [], rivals: [], results: [] };
    if (!listed) return empty;

    const listSite = listWebsiteId(site);
    const [own, list, overviews, serp, rank, rivals] = await Promise.all([
      searchStats(ctx, site.website._id, keyword, site.place),
      listSite === site.website._id ? Promise.resolve(null) : searchStats(ctx, listSite, keyword, site.place),
      ctx.db.query("serpOverviews").withIndex("by_keyword_place_day", (q) => q.eq("keyword", keyword).eq("locationCode", site.place)).order("desc").take(2),
      ctx.db.query("siteSerpPages").withIndex("by_keyword_place_day", (q) => q.eq("keyword", keyword).eq("locationCode", site.place)).order("desc").first(),
      ctx.db.query("siteKeywordRanks").withIndex("by_site_keyword", (q) => q.eq("websiteId", listSite).eq("locationCode", site.place).eq("keyword", keyword)).first(),
      myRivals(ctx, site),
    ]);
    const stats = listSite === site.website._id ? own : asOfListCheck(own, list);
    const cites = (row: { domains: string[] } | undefined) =>
      [...new Set((row?.domains ?? []).map(bareHost))].sort((left, right) => Number(isYou(right)) - Number(isYou(left)));
    const [newest, before] = overviews;
    const volume = rank?.volumeKnown ? rank.volume : (await searchVolumeOf(ctx, keyword, site.place))?.volume ?? null;
    const rivalHosts = rivals.map((rival) => bareHost(rival.website.host));
    return {
      keyword,
      found: true,
      place: stats?.lastPosition ?? null,
      checked: stats?.lastCheckedDay ?? null,
      placeBefore: stats?.previousPosition ?? null,
      checkedBefore: stats?.previousCheckedDay ?? null,
      volume,
      overview: newest?.overview ?? false,
      cites: cites(newest),
      citedBefore: cites(before),
      rivals: rivalHosts,
      results: (serp?.results ?? []).slice(0, MOST_RESULTS).map((result) => ({ position: result.position, domain: bareHost(result.domain), url: result.url ?? null, isYou: isYou(result.domain) })),
    };
  },
});
