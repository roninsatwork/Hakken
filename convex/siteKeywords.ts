import { v, type ObjectType } from "convex/values";
import { seeing, seenValidator } from "./utils/hakkenSees";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { listHold, requireMySite, SITE_PAGE_MAX, type SiteReader } from "./siteAccess";
import { askedQuestions, QUESTIONS_FOR_CITED_PAGES } from "./siteFigures";
import { keywordStanding, readKeywordCopy, type KeywordCopyRow } from "./siteKeywordCopy";
import { pagesCopyKey, readListCopy } from "./siteListCopies";
import { listOrder, listPageArgs, listPageSeenResult, pageOfList, preparingPage, sortDirectionArg, type ListSorts } from "./siteListPages";
import { seen } from "./utils/hakkenSees";
import { movesSees } from "./utils/sees/google";
import { keywordsSees, pagesSees, sectionsSees } from "./utils/sees/organic";
import { readPageKinds } from "./pageKinds";
import { NOT_SORTED_KIND } from "./utils/pageKinds";
import {
  kdBandValidator,
  pageTypeValidator,
  rankBandValidator,
  rankIntentValidator,
  rankStatusValidator,
} from "./utils/siteShapes";
import { wordStartMatcher } from "./utils/wordStarts";
import { pointOnDay } from "./positionHistory";
import { featuresOf, trendOf } from "./utils/rankFacts";
import { addressOf } from "./utils/pageAddresses";

/**
 * What a site ranks for on Google: every keyword, every page, every folder, and
 * what moved — read from the latest-rankings tables (`siteSchema.ts`).
 *
 * **Counted exactly, any page at once.** The keyword and page tables are
 * searched, filtered, sorted and counted from their compact copies
 * (`siteKeywordCopy.ts`, `siteListCopies.ts`; docs/plans/active/
 * sites-table-pages-plan.md §5.2) — a few records however large the site —
 * and only the rows on screen are then read in full. The numbered footer
 * gets the list's true total and can open its last page in one request.
 */

/** Keywords looked up at once for the "compare with" column: a page's worth at the largest page size. */
const COMPARE_LIMIT = SITE_PAGE_MAX;

/**
 * The Top pages copy's layout (`siteListCopyBuilders.ts` writes it). The id
 * leads, so the pages on screen are read by id; a rebuild replaces each
 * page's row in place (`writePages`), so the id holds from one to the next.
 */
// Its top search went on 2026-10-07: nothing sorts, filters or shows it from the copy (keep-less-history-plan.md, 5.6).
export const PAGE_COPY_FIELDS = ["id", "page", "section", "pageType", "keywords", "traffic", "bestPosition", "referringDomains"] as const;

/**
 * One page's citation rows read for its AI columns: a row per form of its
 * address (www or not, http or https) per question, engine and place.
 */
const CITED_ROWS_PER_PAGE = 400;

/** A site's folders. A structure, not a list of pages: past this many, the page says the list is longer (4.4). */
const MAX_SECTIONS = 300;

type Rank = Doc<"siteKeywordRanks">;

const nullableNumber = v.union(v.number(), v.null());
const nullableString = v.union(v.string(), v.null());

/** One keyword as a table shows it. */
const keywordRowValidator = v.object({
  _id: v.id("siteKeywordRanks"),
  keyword: v.string(),
  position: nullableNumber,
  previousPosition: nullableNumber,
  change: v.number(),
  status: rankStatusValidator,
  band: rankBandValidator,
  url: nullableString,
  page: v.string(),
  previousPage: nullableString,
  volume: nullableNumber,
  intent: rankIntentValidator,
  day: v.string(),
  firstSeenDay: v.string(),
  // Phase 2: what DataForSEO says about the search and the traffic it brings.
  cpc: nullableNumber,
  difficulty: nullableNumber,
  trend: v.array(v.number()),
  traffic: nullableNumber,
  trafficValue: nullableNumber,
  serpFeatures: v.array(v.string()),
});

/** One ranking page as Top pages shows it. */
const pageRowValidator = v.object({
  _id: v.id("sitePageRanks"),
  page: v.string(),
  url: v.string(),
  section: v.string(),
  keywords: v.number(),
  bestPosition: v.number(),
  top3: v.number(),
  topKeyword: v.string(),
  topKeywordVolume: v.number(),
  firstSeenDay: v.string(),
  day: v.string(),
  aiEngines: v.array(v.string()),
  aiTimes: v.number(),
  traffic: nullableNumber,
  trafficValue: nullableNumber,
  pageRank: nullableNumber,
  referringDomains: nullableNumber,
  backlinks: nullableNumber,
  pageType: pageTypeValidator,
  /**
   * What the screen shows as the page's kind: its page type — or, once the
   * website has classifications of the company's own, its classification's
   * id, or Not sorted (page-groups-plan.md, decision 2).
   */
  kind: v.string(),
});

function keywordRow(row: Rank, host: string) {
  return {
    _id: row._id,
    keyword: row.keyword,
    position: row.position ?? null,
    previousPosition: row.previousPosition ?? null,
    change: row.change,
    status: row.status,
    band: row.band,
    url: addressOf(row, host) ?? null,
    page: row.page,
    previousPage: row.previousPage ?? null,
    volume: row.volumeKnown ? row.volume : null,
    intent: row.intent,
    day: row.day,
    firstSeenDay: row.firstSeenDay,
    cpc: row.cpc ?? null,
    difficulty: row.difficulty ?? null,
    trend: trendOf(row.trend),
    traffic: row.traffic ?? null,
    trafficValue: row.trafficValue ?? null,
    serpFeatures: featuresOf(row.serpFeatures),
  };
}

/** The rows of one page of a keyword table, read in full: one read by id per row on screen. */
async function fullKeywordRows(ctx: { db: QueryCtx["db"] }, shown: readonly KeywordCopyRow[], host: string) {
  const rows = await Promise.all(shown.map((row) => ctx.db.get(row.id)));
  // A row removed since the copy was built (a purge) is simply not shown.
  return rows.flatMap((row) => (row ? [keywordRow(row, host)] : []));
}

const byKeyword = (row: KeywordCopyRow) => row.keyword;

/**
 * The columns a keyword table sorts by (docs/plans/active/
 * sites-table-sorting-plan.md), each read from the compact copy, so the order
 * is the whole list's: the keyword A to Z, position from the top, the day it
 * was last seen newest first, and every other figure the most first. A
 * heading pressed again reverses it.
 */
const KEYWORD_SORTS: ListSorts<KeywordCopyRow, "keyword" | "position" | "change" | "volume" | "cpc" | "traffic" | "lastSeen"> = {
  keyword: { value: (row) => row.keyword, first: "asc" },
  position: { value: (row) => row.position, first: "asc" },
  change: { value: (row) => row.change, first: "desc" },
  volume: { value: (row) => row.volume, first: "desc" },
  cpc: { value: (row) => row.cpc, first: "desc" },
  traffic: { value: (row) => row.traffic, first: "desc" },
  lastSeen: { value: (row) => row.day, first: "desc" },
};

const listKeywordsArgs = {
  siteId: v.id("companyWebsites"),
  ...listPageArgs,
  search: v.optional(v.string()),
  band: v.optional(rankBandValidator),
  intent: v.optional(rankIntentValidator),
  status: v.optional(rankStatusValidator),
  /** Only the searches still held from a check before the latest (T9). */
  older: v.optional(v.boolean()),
  /** Only the searches one of the site's pages ranks with: its path. (`page` is the page of the table.) */
  path: v.optional(v.string()),
  /** How hard the search is, as a band of DataForSEO's difficulty. */
  kdBand: v.optional(kdBandValidator),
  sort: v.optional(v.union(
    v.literal("keyword"), v.literal("position"), v.literal("change"), v.literal("volume"),
    v.literal("cpc"), v.literal("traffic"), v.literal("lastSeen"),
  )),
  /**
   * Which way: each column's own first — the keyword A to Z, top position,
   * the biggest rise, most searched, dearest clicks, most visits, the newest
   * seen — unless a heading pressed again asks for the other. Always over
   * the whole list, before the page is cut.
   */
  direction: sortDirectionArg,
};

/**
 * Every keyword the site ranks for, best first, most-searched, most visits or
 * dearest clicks first — or those on one page, in one band, of one intent,
 * movement or difficulty, or matching a search (word starts, T8).
 *
 * The searches the latest check found (T9): lost keywords only when asked for
 * by status, and those still held from an older check only with `older` — a
 * list of what a site ranks for should not end in everything it used to.
 */
export const listKeywords = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: listKeywordsArgs,
  returns: listPageSeenResult(keywordRowValidator),
  handler: async (ctx, args) => await readListKeywords(ctx, args),
});

/** listKeywords's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readListKeywords(ctx: SiteReader, args: ObjectType<typeof listKeywordsArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const copy = await readKeywordCopy(ctx, site.website._id, site.place);
  if (!copy) return { ...preparingPage(args.rows), seen: seen([]) };
  const matches = wordStartMatcher(args.search);
  const list = copy.rows.filter((row) => {
    const standing = keywordStanding(row, copy.latestCheckDay);
    if (args.status === "LOST") {
      if (standing !== "lost") return false;
    } else if (args.older) {
      if (standing !== "older" || (args.status && row.status !== args.status)) return false;
    } else if (standing !== "current" || (args.status && row.status !== args.status)) {
      return false;
    }
    return (!args.band || row.band === args.band)
      && (!args.intent || row.intent === args.intent)
      && (args.path === undefined || row.page === args.path)
      && (!args.kdBand || row.kdBand === args.kdBand)
      // The keyword only, never its page (Anthony, 2026-09-30): Top pages searches pages.
      && (!matches || matches(row.keyword));
  }).sort(listOrder(KEYWORD_SORTS, args.sort ?? "position", args.direction, byKeyword));
  const page = pageOfList(list, args.page, args.rows);
  // What Hakken sees is of every search ranked for now, whatever the filters.
  const current = copy.rows.filter((row) => keywordStanding(row, copy.latestCheckDay) === "current");
  return { ...page, rows: await fullKeywordRows(ctx, page.rows, site.website.host), seen: keywordsSees(current) };
}

/**
 * Where these keywords stood on an earlier day: the "compare with" column.
 *
 * Only for the rows on screen — one point read each — so comparing two dates
 * never reads either date in full.
 */
export const keywordsOnDay = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites"), day: v.string(), keywords: v.array(v.string()) },
  returns: v.array(v.object({
    keyword: v.string(),
    position: v.union(v.number(), v.null()),
    url: v.union(v.string(), v.null()),
    /** Whether that day's checks held the search at all: without it, its place that day is not known. */
    checked: v.boolean(),
    /**
     * Counted the same way as today's place, so the two can be compared: a
     * place counted on the whole page is not one among the normal results
     * (sites-data-completeness-plan.md, G2).
     */
    comparable: v.boolean(),
  })),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const found = await Promise.all(args.keywords.slice(0, COMPARE_LIMIT).map(async (keyword) => {
      // Only a search on the site's own keyword list — the rows this column
      // sits beside. Asked of any other, a position could exist only because
      // a company tracks that search (docs/plans/active/
      // private-tracking-lists-plan.md), and would say so.
      const listed = await ctx.db
        .query("siteKeywordRanks")
        .withIndex("by_site_keyword", (q) => q.eq("websiteId", site.website._id).eq("locationCode", site.place).eq("keyword", keyword))
        .first();
      if (!listed) return { keyword, position: null, url: null, checked: false, comparable: false };
      // Past the 90 days kept day by day, the point kept for the day's week — past a year, its month.
      const point = await pointOnDay(ctx, { websiteId: site.website._id, keyword, locationCode: site.place, day: args.day, today: site.today });
      return {
        keyword,
        position: point?.position ?? null,
        url: point?.url ?? null,
        checked: point !== null,
        comparable: point !== null && point.position !== null && (point.pagePosition !== null) === (listed.pagePosition !== undefined),
      };
    }));
    return found;
  },
});

/**
 * Wins and losses' columns that sort: the keyword A to Z; "From → to" by
 * where it stands now, from the top (a lost search stands nowhere, so last);
 * and the change by the size of the move, the biggest first, a rise or a
 * drop alike.
 */
const MOVE_SORTS: ListSorts<KeywordCopyRow, "keyword" | "fromTo" | "change" | "volume"> = {
  keyword: { value: (row) => row.keyword, first: "asc" },
  fromTo: { value: (row) => row.position, first: "asc" },
  change: { value: (row) => Math.abs(row.change), first: "desc" },
  // New and lost keywords lists the moves the most searched first (2026-09-27).
  volume: { value: (row) => row.volume, first: "desc" },
};

const listMovesArgs = {
  siteId: v.id("companyWebsites"),
  ...listPageArgs,
  /** `LEFT`: held at the check before and not at the latest, on a list held in part (§4.C). */
  status: v.union(v.literal("UP"), v.literal("DOWN"), v.literal("NEW"), v.literal("LOST"), v.literal("LEFT")),
  search: v.optional(v.string()),
  sort: v.optional(v.union(v.literal("keyword"), v.literal("fromTo"), v.literal("change"), v.literal("volume"))),
  direction: sortDirectionArg,
};

/**
 * Wins and losses: the searches that moved at the latest check — the same
 * moves the side menu counts (T10), for both are read from the site
 * rebuild's ranking day. A search that last moved at an older check has not
 * moved since, and is not listed as moving now. Wins and losses open on the
 * biggest move first; new and lost searches, which have no move to measure,
 * A to Z, as they always have.
 */
export const listMoves = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: listMovesArgs,
  returns: listPageSeenResult(keywordRowValidator),
  handler: async (ctx, args) => await readListMoves(ctx, args),
});

/** listMoves's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readListMoves(ctx: SiteReader, args: ObjectType<typeof listMovesArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const copy = await readKeywordCopy(ctx, site.website._id, site.place);
  if (!copy) return { ...preparingPage(args.rows), seen: seen([]) };
  const matches = wordStartMatcher(args.search);
  const opening = args.status === "UP" || args.status === "DOWN" ? "change" : "keyword";
  const moved = (row: KeywordCopyRow) => (args.status === "LEFT"
    ? copy.previousCheckDay !== null && row.day >= copy.previousCheckDay && keywordStanding(row, copy.latestCheckDay) === "older"
    : row.status === args.status && row.day === copy.rankingDay);
  const list = copy.rows
    .filter((row) => moved(row) && (!matches || matches(row.keyword, row.page)))
    .sort(listOrder(MOVE_SORTS, args.sort ?? opening, args.direction, byKeyword));
  const page = pageOfList(list, args.page, args.rows);
  // What Hakken sees is of every move at the newest check, whichever tab is open.
  return { ...page, rows: await fullKeywordRows(ctx, page.rows, site.website.host), seen: movesSees(copy.rows, copy.rankingDay ?? "") };
}

/** A page as Top pages' compact copy holds it: every column the table sorts by. */
type PageCopyRow = {
  id: Id<"sitePageRanks">;
  path: string;
  section: string;
  pageType: string;
  keywords: number;
  traffic: number | null;
  bestPosition: number | null;
  referringDomains: number | null;
};

/**
 * Top pages' columns that sort, all held in the copy for every page: the
 * address A to Z, the best position from the top, the rest the most first.
 */
const PAGE_SORTS: ListSorts<PageCopyRow, "page" | "traffic" | "keywords" | "best" | "linking"> = {
  page: { value: (row) => row.path, first: "asc" },
  traffic: { value: (row) => row.traffic, first: "desc" },
  keywords: { value: (row) => row.keywords, first: "desc" },
  best: { value: (row) => row.bestPosition, first: "asc" },
  linking: { value: (row) => row.referringDomains, first: "desc" },
};

const listPagesArgs = {
  siteId: v.id("companyWebsites"),
  ...listPageArgs,
  search: v.optional(v.string()),
  section: v.optional(v.string()),
  /** A page type; or, once the website has classifications, a classification's id or Not sorted. */
  pageType: v.optional(v.string()),
  /**
   * The folders and types ticked in Top pages' tick lists (Anthony, 2026-11-26: "multi select drop downs"): a page in any
   * of them. An empty list ticks nothing, so it matches no page; left out, every page.
   */
  sections: v.optional(v.array(v.string())),
  pageTypes: v.optional(v.array(v.string())),
  sort: v.optional(v.union(v.literal("page"), v.literal("traffic"), v.literal("keywords"), v.literal("best"), v.literal("linking"))),
  direction: sortDirectionArg,
};

/**
 * The pages the site ranks with, most keywords first unless a heading asks
 * otherwise — in one folder, of one type, or matching a search (word starts,
 * T8) — with which AI engines cite each. Counted from Top pages' compact
 * copy, so the total is exact and any page opens at once.
 *
 * Once the website has classifications of the company's own, the type is
 * the page's classification (`pageKinds.ts`): every page is classified in
 * memory, by the caller's own hold, to filter by one.
 */
export const listPages = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: listPagesArgs,
  returns: listPageSeenResult(pageRowValidator),
  handler: async (ctx, args) => await readListPages(ctx, args),
});

/** listPages's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readListPages(ctx: SiteReader, args: ObjectType<typeof listPagesArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const websiteId = site.website._id;
  const place = site.place;
  const [copy, pageKinds] = await Promise.all([
    readListCopy(ctx, "pages", pagesCopyKey(websiteId, place), PAGE_COPY_FIELDS),
    readPageKinds(ctx, site.hold._id),
  ]);
  if (!copy) return { ...preparingPage(args.rows), seen: seen([]) };
  const matches = wordStartMatcher(args.search);
  const kindOf = (row: PageCopyRow) => (pageKinds ? pageKinds.kindOf(row.path) : row.pageType);
  const pagesHeld: PageCopyRow[] = copy.rows.map(([id, path, section, pageType, keywords, traffic, bestPosition, referringDomains]) => ({
    id: id as Id<"sitePageRanks">,
    path: path as string,
    section: section as string,
    pageType: pageType as string,
    keywords: keywords as number,
    traffic: traffic as number | null,
    bestPosition: bestPosition as number | null,
    referringDomains: referringDomains as number | null,
  }));
  const name = (row: PageCopyRow) => row.path;
  const list = pagesHeld
    .filter((row) => (!args.section || row.section === args.section)
      && (!args.pageType || kindOf(row) === args.pageType)
      && (!args.sections || args.sections.includes(row.section))
      && (!args.pageTypes || args.pageTypes.includes(kindOf(row)))
      // The address only, never its keywords (Anthony, 2026-09-30): Keywords searches those.
      && (!matches || matches(row.path)))
    .sort(listOrder(PAGE_SORTS, args.sort ?? "keywords", args.direction, name));
  const shown = pageOfList(list, args.page, args.rows);
  const result = {
    page: (await Promise.all(shown.rows.map((row) => ctx.db.get(row.id)))).flatMap((row) => (row ? [row] : [])),
  };

  // Which engines cite each page on screen, by its path so every form of
  // its address counts: one short read per row, counting only the answers
  // to the questions this site is measured on (D17). Only the company's own
  // questions' rows are read, as `pairsOf` in generativePages.ts: the answers
  // are shared, and until 16 December 2026 another company's rows of a page
  // could use up the rows read and leave this company's uncounted.
  const questions = await askedQuestions(ctx, listHold(site), place, QUESTIONS_FOR_CITED_PAGES);
  const asked = new Set(questions.map((entry) => `${entry.prompt}\u0000${entry.engine}\u0000${entry.locationCode}`));
  const prompts = [...new Set(questions.map((entry) => entry.prompt))];
  const page = await Promise.all(result.page.map(async (row) => {
    const citedRows = prompts.length === 0 ? [] : (await ctx.db
      .query("siteCitedPages")
      .withIndex("by_site_page", (q) => q.eq("websiteId", websiteId).eq("page", row.page))
      .filter((q) => q.or(...prompts.map((prompt) => q.eq(q.field("prompt"), prompt))))
      .take(CITED_ROWS_PER_PAGE))
      .filter((entry) => asked.has(`${entry.prompt}\u0000${entry.engine}\u0000${entry.locationCode}`));
    const cited = citedRows.length === 0 ? null : {
      engines: [...new Set(citedRows.map((entry) => entry.engine))].sort(),
      times: citedRows.reduce((sum, entry) => sum + entry.times, 0),
    };
    return {
      _id: row._id,
      page: row.page,
      url: addressOf(row, site.website.host) ?? row.page,
      section: row.section,
      keywords: row.keywords,
      bestPosition: row.bestPosition,
      top3: row.top3,
      topKeyword: row.topKeyword,
      topKeywordVolume: row.topKeywordVolume,
      firstSeenDay: row.firstSeenDay,
      day: row.day,
      aiEngines: cited?.engines ?? [],
      aiTimes: cited?.times ?? 0,
      traffic: row.traffic ?? null,
      trafficValue: row.trafficValue ?? null,
      pageRank: row.pageRank ?? null,
      referringDomains: row.referringDomains ?? null,
      backlinks: row.backlinks ?? null,
      pageType: row.pageType ?? "UNJUDGED",
      kind: pageKinds ? pageKinds.kindOf(row.page) : (row.pageType ?? "UNJUDGED"),
    };
  }));
  return { ...shown, rows: page, seen: pagesSees(pagesHeld) };
}

const listSectionsArgs = { siteId: v.id("companyWebsites") };

/** The site's folders: pages, keywords and page-one results in each. */
export const listSections = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: listSectionsArgs,
  returns: v.object({
    rows: v.array(v.object({
      section: v.string(),
      pages: v.number(),
      keywords: v.number(),
      top3: v.number(),
      volumeSum: v.number(),
      traffic: v.union(v.number(), v.null()),
      day: v.union(v.string(), v.null()),
    })),
    /** How many folders are shown when the site has more, the most keywords first; null when every folder is here. */
    cut: v.union(v.number(), v.null()),
    seen: seenValidator,
  }),
  handler: async (ctx, args) => await readListSections(ctx, args),
});

/** listSections's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export const readListSections = seeing(async (ctx: SiteReader, args: { siteId: Id<"companyWebsites"> }) => {
  const site = await requireMySite(ctx, args.siteId);
  // One past the limit, to know whether there are more.
  const read = await ctx.db
    .query("siteSections")
    .withIndex("by_site_keywords", (q) => q.eq("websiteId", site.website._id).eq("locationCode", site.place))
    .order("desc")
    .take(MAX_SECTIONS + 1);
  const rows = read.slice(0, MAX_SECTIONS).map((row) => ({
    section: row.section,
    pages: row.pages,
    keywords: row.keywords,
    top3: row.top3,
    volumeSum: row.volumeSum,
    traffic: row.traffic ?? null,
    day: row.day ?? null,
  }));
  return { rows, cut: read.length > MAX_SECTIONS ? rows.length : null };
}, (result) => sectionsSees(result.rows));

/** A search's figures for the eye: where it stood and stands, and what it brings. */
const movedSearch = v.object({ keyword: v.string(), position: v.number(), before: v.number(), volume: v.union(v.number(), v.null()), traffic: v.union(v.number(), v.null()) });
const searchesShape = v.object({ searches: v.number(), traffic: v.number(), volume: v.number() });
/** Places a reader knows, for a move worth weighing: the top hundred. */
const PLACES_KNOWN = 100;

const keywordFiguresArgs = { siteId: v.id("companyWebsites") };

/**
 * Every search the site ranks for now, summed for the eye on Keywords (ask-hakken-every-chart-page-plan-2026-11-03.md,
 * section 10: "Searches that fell carried 1,240 estimated visitors; those that rose 310. Moves out of page one beat moves
 * in 3 to 1"): the table shows one page of thousands, so its rules' sums are worked out here, over the whole list, as
 * the table counts it (the searches the newest check found). Searches and estimated visitors only, never what a click
 * costs (Anthony, 2026-11-03: "Yes, all of it").
 */
export const keywordFigures = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: keywordFiguresArgs,
  returns: v.union(v.null(), v.object({
    day: v.union(v.string(), v.null()),
    searches: v.number(),
    traffic: v.number(),
    /** Monthly searches across them all. */
    volume: v.number(),
    top3: v.number(),
    pageOne: v.number(),
    /** Searches the newest check found new, up, down and the same, with their visits and monthly searches. */
    statuses: v.object({ NEW: searchesShape, UP: searchesShape, DOWN: searchesShape, SAME: searchesShape }),
    /** Searches that moved onto Google's first page at the newest check, and off it. */
    intoPageOne: searchesShape,
    outOfPageOne: searchesShape,
    /** Searches by what the searcher wants, with their visits. */
    intents: v.array(v.object({ intent: v.string(), searches: v.number(), traffic: v.number() })),
    /** The biggest climbs and drops, weighed by how often the search is made: a few each way. */
    climbs: v.array(movedSearch),
    drops: v.array(movedSearch),
    /** The search bringing the most estimated visitors: how much of them all rests on one search. */
    topSearch: v.union(v.null(), v.object({ keyword: v.string(), position: v.number(), volume: v.union(v.number(), v.null()), traffic: v.number() })),
  })),
  handler: async (ctx, args) => await readKeywordFigures(ctx, args),
});

/** keywordFigures's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readKeywordFigures(ctx: SiteReader, args: ObjectType<typeof keywordFiguresArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const copy = await readKeywordCopy(ctx, site.website._id, site.place);
  if (!copy) return null;
  const current = copy.rows.filter((row) => keywordStanding(row, copy.latestCheckDay) === "current" && row.position !== null);
  const sum = (rows: readonly KeywordCopyRow[]) => ({
    searches: rows.length,
    traffic: Math.round(rows.reduce((total, row) => total + (row.traffic ?? 0), 0)),
    volume: rows.reduce((total, row) => total + (row.volume ?? 0), 0),
  });
  const before = (row: KeywordCopyRow) => (row.position ?? 0) + row.change;
  const moved = current.filter((row) => (row.status === "UP" || row.status === "DOWN") && row.change !== 0 && row.position! <= PLACES_KNOWN && before(row) <= PLACES_KNOWN);
  const weight = (row: KeywordCopyRow) => Math.min(10, Math.abs(row.change)) * Math.sqrt(row.volume ?? 0);
  const shape = (row: KeywordCopyRow) => ({ keyword: row.keyword, position: row.position!, before: before(row), volume: row.volume, traffic: row.traffic === null ? null : Math.round(row.traffic) });
  const intents = new Map<string, { intent: string; searches: number; traffic: number }>();
  for (const row of current) {
    const held = intents.get(row.intent) ?? { intent: row.intent, searches: 0, traffic: 0 };
    held.searches += 1;
    held.traffic += row.traffic ?? 0;
    intents.set(row.intent, held);
  }
  return {
    day: copy.latestCheckDay ?? copy.rankingDay,
    ...sum(current),
    top3: current.filter((row) => row.position! <= 3).length,
    pageOne: current.filter((row) => row.position! <= 10).length,
    statuses: {
      NEW: sum(current.filter((row) => row.status === "NEW")),
      UP: sum(current.filter((row) => row.status === "UP")),
      DOWN: sum(current.filter((row) => row.status === "DOWN")),
      SAME: sum(current.filter((row) => row.status === "SAME")),
    },
    intoPageOne: sum(current.filter((row) => row.status === "UP" && row.position! <= 10 && before(row) > 10)),
    outOfPageOne: sum(current.filter((row) => row.status === "DOWN" && row.position! > 10 && before(row) <= 10)),
    intents: [...intents.values()].map((one) => ({ ...one, traffic: Math.round(one.traffic) })).sort((left, right) => right.traffic - left.traffic),
    climbs: moved.filter((row) => row.change > 0).sort((left, right) => weight(right) - weight(left)).slice(0, 3).map(shape),
    drops: moved.filter((row) => row.change < 0).sort((left, right) => weight(right) - weight(left)).slice(0, 3).map(shape),
    topSearch: (() => {
      const top = [...current].sort((left, right) => (right.traffic ?? 0) - (left.traffic ?? 0))[0];
      return top && (top.traffic ?? 0) > 0 ? { keyword: top.keyword, position: top.position!, volume: top.volume, traffic: Math.round(top.traffic ?? 0) } : null;
    })(),
  };
}

const pageFiguresArgs = { siteId: v.id("companyWebsites") };

/**
 * Every page the site ranks with, summed for the eye on Top pages: the page bringing the most estimated visitors and its
 * share of them all, and each kind of page (the company's classifications once it has any, else Hakken's page types)
 * with its pages, searches and visitors, over the whole list rather than the page on screen. Pages not sorted yet are
 * marked so, as housekeeping no finding names (Anthony, 2026-11-03, on the Visits eye).
 */
export const pageFigures = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: pageFiguresArgs,
  returns: v.union(v.null(), v.object({
    pages: v.number(),
    searches: v.number(),
    traffic: v.number(),
    /** Pages ranking for searches that bring next to no one: under one estimated visitor a month. */
    quietPages: v.number(),
    /** The five pages bringing the most visitors, together; and the pages ranking for one search only. */
    topFiveTraffic: v.number(),
    oneSearchPages: v.number(),
    top: v.union(v.null(), v.object({ page: v.string(), traffic: v.number(), searches: v.number() })),
    kinds: v.array(v.object({ kind: v.string(), classified: v.boolean(), sorted: v.boolean(), pages: v.number(), searches: v.number(), traffic: v.number() })),
  })),
  handler: async (ctx, args) => await readPageFigures(ctx, args),
});

/** pageFigures's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readPageFigures(ctx: SiteReader, args: ObjectType<typeof pageFiguresArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const [copy, pageKinds] = await Promise.all([
    readListCopy(ctx, "pages", pagesCopyKey(site.website._id, site.place), PAGE_COPY_FIELDS),
    readPageKinds(ctx, site.hold._id),
  ]);
  if (!copy) return null;
  const rows = copy.rows.map(([, path, , pageType, keywords, traffic]) => ({ path: path as string, pageType: pageType as string, keywords: keywords as number, traffic: (traffic as number | null) ?? 0 }));
  const kinds = new Map<string, { kind: string; classified: boolean; sorted: boolean; pages: number; searches: number; traffic: number }>();
  for (const row of rows) {
    const kind = pageKinds ? pageKinds.kindOf(row.path) : row.pageType;
    const held = kinds.get(kind) ?? { kind, classified: pageKinds !== null, sorted: kind !== NOT_SORTED_KIND, pages: 0, searches: 0, traffic: 0 };
    held.pages += 1;
    held.searches += row.keywords;
    held.traffic += row.traffic;
    kinds.set(kind, held);
  }
  const top = [...rows].sort((left, right) => right.traffic - left.traffic)[0];
  return {
    pages: rows.length,
    searches: rows.reduce((total, row) => total + row.keywords, 0),
    traffic: Math.round(rows.reduce((total, row) => total + row.traffic, 0)),
    quietPages: rows.filter((row) => row.traffic < 1).length,
    topFiveTraffic: Math.round([...rows].sort((left, right) => right.traffic - left.traffic).slice(0, 5).reduce((total, row) => total + row.traffic, 0)),
    oneSearchPages: rows.filter((row) => row.keywords === 1).length,
    top: top ? { page: top.path, traffic: Math.round(top.traffic), searches: top.keywords } : null,
    kinds: [...kinds.values()].map((one) => ({ ...one, traffic: Math.round(one.traffic) })).sort((left, right) => right.traffic - left.traffic),
  };
}
