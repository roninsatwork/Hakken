import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalQuery, type QueryCtx } from "./_generated/server";
import { getActiveCompanyId } from "./authz";
import { newestOf, ownSite, pageKey, readPageDetail, sectionsOf } from "./insightsPagesRead";
import { forEachKeptPart } from "./searchConsoleKeptSums";
import { homePagePlaces } from "./searchConsoleKeywordList";
import { keywordColumnsOf, pairColumnsOf, type KeywordColumns } from "./searchConsoleKeywordTable";
import { brandWordsOf } from "./searchConsoleListSources";
import { BookNames } from "./searchConsolePeriodBooks";
import { bookOfParts, partsToRead } from "./searchConsolePeriodReads";
import { shiftDay } from "./searchConsoleDays";
import { heldTo } from "./siteListPages";
import { resultValidator, resultsOf, trackedAbove, trackedHostsOf, VISIBILITY_KEYWORDS_READ } from "./insightsCannibalisationReads";
import { tenantAction, tenantQuery, type TenantActionCtx } from "./tenantFunctions";
import { insightsOn } from "./topicResults";
import type { Site } from "./websiteSiteRows";
import { appError } from "./utils/appError";
import { calendarPeriodValidator, periodSpan, ukDay, type CalendarPeriod } from "./utils/calendarPeriods";
import { pagePairsOf, pairTotals, shownMost, type PagePair, PAGE_ONE } from "./utils/cannibalisationPairs";
import { isBrand } from "./utils/searchConsoleViews";
import { termToken } from "./utils/searchConsoleTerms";
import { onWebsite } from "./utils/sitemapReading";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * Insights → Cannibalisation (docs/plans/active/insights-cannibalisation-plan-2026-12-16.md; Anthony, 16 December 2026:
 * "build the cannabalisation"): pairs of a website's pages Google showed for the same keywords. Every figure is read
 * from what Search Console saves, through the reads its own Keyword cannibalisation screen uses: the period's
 * `competing` list (each keyword with each page Google showed for it, and each keyword's swaps) and its `query` list
 * (each keyword's own figures, position and whether it's a search for the website's name). The chart's days are
 * Search Console's kept days of keywords and pages, read a part at a time as Insights → Pages reads a page's keywords.
 * Insights asks Google nothing.
 */

/** The most pairs the list sends. Past it the pairs with the fewest impressions are left off, and the answer says so. */
export const MOST_PAIRS_SENT = 5_000;
/** The most keywords a pair's page sends: inside the 8,192 an answer holds to a list. The fewest impressions go first. */
export const PAIR_KEYWORDS_MOST = 8_000;
/** The most keywords the chart draws at once from the table's ticks, as Insights → Pages' chart draws pages. */
export const MOST_KEYWORDS_TICKED = 5;
/** A keyword whose average position is this or better is on Google's first page (`PAGE_ONE`, with the pure helpers). */
export { PAGE_ONE };

type Reader = { db: QueryCtx["db"] };
type HoldId = Id<"companyWebsites">;

const spanValidator = v.object({ from: v.string(), to: v.string() });
const sectionsValidator = v.object({ searchConsole: v.boolean(), analytics: v.boolean(), clarity: v.boolean(), generative: v.boolean(), indexChecks: v.boolean() });

/** One page of a pair: its key (`pageKey`), its address as Search Console names it, and its path. */
const pageValidator = v.object({ key: v.string(), address: v.string(), path: v.string() });

const pairRowValidator = v.object({
  a: pageValidator,
  b: pageValidator,
  keywords: v.number(),
  /** Days Google changed the page it showed most for a keyword they share, added up; null where not counted. */
  swaps: v.union(v.number(), v.null()),
  impressions: v.number(),
  clicks: v.number(),
  /** Google's average position for the keywords they share, weighted by their impressions. */
  position: v.union(v.number(), v.null()),
  /** How many of those keywords average position 10 or better. */
  pageOne: v.number(),
});
export type PairRow = Infer<typeof pairRowValidator>;

/** Why there's no list: Search Console off, not built for these dates yet, or ready. */
/**
 * WAITING: Google has sent none of the dates' days yet (This week on a Monday), so Search Console empties that period's
 * lists and nothing is coming until it does; its screens say so in the same words (`common.periods.noDaysYet`).
 */
const stateValidator = v.union(v.literal("READY"), v.literal("PREPARING"), v.literal("WAITING"), v.literal("OFF"));

/** Whether Google has sent none of the dates' days yet, as Search Console's screens judge it. */
const waitingFor = (period: CalendarPeriod, newest: string | null) => newest !== null && periodSpan(period, ukDay(), newest) === null;

// ---------------------------------------------------------------------------------------------------------------------
// Reading the competing list
// ---------------------------------------------------------------------------------------------------------------------

type Competing = {
  from: string;
  to: string;
  names: BookNames;
  keywords: KeywordColumns;
  /** A keyword place's row in `keywords`, or -1. */
  rowOf: Int32Array;
  pairs: PagePair[];
  /** Whether the period's keywords were counted day by day, so their swaps are known. */
  swapsCounted: boolean;
};

/**
 * The period's pairs of pages, as Search Console's Keyword cannibalisation lists the keywords behind them: the
 * `competing` and `query` lists of one build, the home page and searches for the website's own name left out. Null
 * while they aren't built for the dates, or two builds are mixed while one is being cleared.
 */
async function competingOf(ctx: Reader, holdId: HoldId, period: CalendarPeriod): Promise<Competing | null> {
  const queryParts = await partsToRead(ctx, holdId, "web", "query", period, "NOW");
  const pairParts = await partsToRead(ctx, holdId, "web", "competing", period, "NOW");
  if (queryParts.length === 0 || pairParts.length === 0 || queryParts[0].builtAt !== pairParts[0].builtAt) return null;
  const book = bookOfParts(queryParts);
  const keywords = keywordColumnsOf(queryParts);
  const columns = pairColumnsOf(pairParts);
  if (!book || !keywords || !columns) return null;
  const names = new BookNames(ctx, book);
  let size = 0;
  for (const place of keywords.key) if (place >= size) size = place + 1;
  for (const place of columns.key) if (place >= size) size = place + 1;
  const rowOf = new Int32Array(size).fill(-1);
  for (let row = 0; row < keywords.length; row += 1) rowOf[keywords.key[row]] = row;
  const home = await homePagePlaces(ctx, holdId, names);
  // A book is sorted A to Z, so two pages' places are in A to Z order too.
  const found = pagePairsOf(columns, {
    home: (page) => home.has(page),
    // Only keywords the period's own list holds, as Search Console's screen lists them, and none judged a brand search.
    keep: (key) => rowOf[key] >= 0 && keywords.brand?.[rowOf[key]] !== 1,
    order: (left, right) => left - right,
  });
  // Keywords never judged for the brand at build are judged here by their words, as Search Console's screen does.
  const unjudged = new Set<number>();
  for (const pair of found) for (const keyword of pair.keywords) if (!keywords.brand || keywords.brand[rowOf[keyword.key]] === 2) unjudged.add(keyword.key);
  const brandSearches = new Set<number>();
  if (unjudged.size > 0) {
    const words = await brandWordsOf(ctx, holdId);
    if (words.length > 0) {
      for (const key of unjudged) if (isBrand(await names.textOf(termToken("query", key)), words)) brandSearches.add(key);
    }
  }
  const pairs = brandSearches.size === 0
    ? found
    : found.map((pair) => ({ ...pair, keywords: pair.keywords.filter((keyword) => !brandSearches.has(keyword.key)) })).filter((pair) => pair.keywords.length > 0);
  return { from: pairParts[0].from, to: pairParts[0].to, names, keywords, rowOf, pairs, swapsCounted: columns.swaps !== null };
}

/** A keyword's average position over the dates, as Search Console's own list gives it; null when not shown. */
function positionOf(competing: Competing, key: number): number | null {
  const row = competing.rowOf[key];
  if (row < 0) return null;
  const impressions = competing.keywords.impressions[row];
  return impressions > 0 ? competing.keywords.positionSum[row] / impressions : null;
}

const roundPosition = (position: number | null) => (position === null ? null : Math.round(position * 10) / 10);

/** A pair's row on the list. */
function rowOf(competing: Competing, pair: PagePair, pages: ReadonlyMap<number, { key: string; address: string; path: string }>): PairRow {
  const totals = pairTotals(pair);
  let positionSum = 0;
  let shown = 0;
  let pageOne = 0;
  for (const keyword of pair.keywords) {
    const row = competing.rowOf[keyword.key];
    if (row < 0) continue;
    positionSum += competing.keywords.positionSum[row];
    shown += competing.keywords.impressions[row];
    const position = positionOf(competing, keyword.key);
    if (position !== null && position <= PAGE_ONE) pageOne += 1;
  }
  return {
    a: pages.get(pair.a)!,
    b: pages.get(pair.b)!,
    keywords: totals.keywords,
    swaps: totals.swaps,
    impressions: totals.impressions,
    clicks: totals.clicks,
    position: roundPosition(shown > 0 ? positionSum / shown : null),
    pageOne,
  };
}

/** Every page any pair names, as Search Console's book names it. */
async function pagesNamed(competing: Competing, pairs: readonly PagePair[]): Promise<Map<number, { key: string; address: string; path: string }>> {
  const pages = new Map<number, { key: string; address: string; path: string }>();
  for (const pair of pairs) {
    for (const place of [pair.a, pair.b]) {
      if (pages.has(place)) continue;
      const address = await competing.names.textOf(termToken("page", place));
      pages.set(place, { key: pageKey(address), address, path: pathOf(address) });
    }
  }
  return pages;
}

/** An address's path, as the screens show it: `/web-design-london/`. */
function pathOf(address: string): string {
  const match = /^https?:\/\/[^/]+(\/[^?#]*)?/i.exec(address.trim());
  return match ? match[1] || "/" : address.trim();
}

/** Whether Search Console is on for the website, and its newest day: the list's dates run to it. */
async function searchConsoleOf(ctx: Reader, site: Site) {
  const sections = await sectionsOf(ctx, site.hold.companyId, site.hold._id);
  const newest = await newestOf(ctx, site.hold._id, sections);
  return { sections, newest: newest.searchConsole };
}

// ---------------------------------------------------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------------------------------------------------

const totalsValidator = v.object({ keywords: v.number(), clicks: v.number(), impressions: v.number(), swaps: v.union(v.number(), v.null()) });

/** Every pair's keywords, clicks and impressions with each keyword's share of each page counted once, and the swaps added up. */
export function totalsOf(pairs: readonly PagePair[], swapsCounted: boolean): Infer<typeof totalsValidator> {
  const keywords = new Set<number>();
  const shares = new Map<string, { clicks: number; impressions: number }>();
  // A keyword's URL changes are the same on every pair it's in, so it's added once (Anthony's fresh reader, 16 December
  // 2026: added once a pair, the box said more than the keywords held, beside "each keyword counted once").
  const swapsOf = new Map<number, number>();
  for (const pair of pairs) {
    for (const keyword of pair.keywords) {
      keywords.add(keyword.key);
      shares.set(`${keyword.key} ${pair.a}`, keyword.a);
      shares.set(`${keyword.key} ${pair.b}`, keyword.b);
      swapsOf.set(keyword.key, keyword.swaps ?? 0);
    }
  }
  let swaps = 0;
  for (const days of swapsOf.values()) swaps += days;
  let clicks = 0;
  let impressions = 0;
  for (const share of shares.values()) {
    clicks += share.clicks;
    impressions += share.impressions;
  }
  return { keywords: keywords.size, clicks, impressions, swaps: swapsCounted ? swaps : null };
}

export const pairsList = tenantQuery({
  args: { siteId: v.id("companyWebsites"), period: calendarPeriodValidator },
  returns: v.object({
    state: stateValidator,
    span: v.union(spanValidator, v.null()),
    newest: v.union(v.string(), v.null()),
    swapsCounted: v.boolean(),
    rows: v.array(pairRowValidator),
    cut: v.union(v.number(), v.null()),
    /**
     * Across every pair, each keyword and each page's share of it counted once: a keyword three pages share is in three
     * pairs but one keyword. Swaps are every pair's added up; null where they aren't counted.
     */
    totals: totalsValidator,
  }),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    const { sections, newest } = await searchConsoleOf(ctx, site);
    const none = { span: null, newest, swapsCounted: false, rows: [], cut: null, totals: { keywords: 0, clicks: 0, impressions: 0, swaps: null } };
    if (!sections.searchConsole) return { state: "OFF" as const, ...none };
    if (waitingFor(args.period, newest)) return { state: "WAITING" as const, ...none };
    const competing = await competingOf(ctx, site.hold._id, args.period);
    if (!competing) return { state: "PREPARING" as const, ...none };
    const pages = await pagesNamed(competing, competing.pairs);
    const rows = competing.pairs.map((pair) => rowOf(competing, pair, pages))
      .sort((left, right) => right.impressions - left.impressions || right.keywords - left.keywords || left.a.path.localeCompare(right.a.path) || left.b.path.localeCompare(right.b.path));
    const held = heldTo(rows, MOST_PAIRS_SENT);
    return {
      state: "READY" as const,
      span: { from: competing.from, to: competing.to },
      newest,
      swapsCounted: competing.swapsCounted,
      rows: held.rows,
      cut: held.cut,
      totals: totalsOf(competing.pairs, competing.swapsCounted),
    };
  },
});

// ---------------------------------------------------------------------------------------------------------------------
// A pair of pages
// ---------------------------------------------------------------------------------------------------------------------

const keywordRowValidator = v.object({
  keyword: v.string(),
  impressions: v.number(),
  clicks: v.number(),
  /** Each page's own share of the keyword's figures. */
  a: v.object({ clicks: v.number(), impressions: v.number() }),
  b: v.object({ clicks: v.number(), impressions: v.number() }),
  swaps: v.union(v.number(), v.null()),
  position: v.union(v.number(), v.null()),
  shownMost: v.union(v.literal("a"), v.literal("b"), v.literal("both")),
  /**
   * Whether one of the company's tracked websites is above both pages on Google's page for it, at Visibility's newest
   * check; null when Visibility holds no page for it (it isn't tracked there, or it's past the keywords looked up).
   */
  above: v.union(v.boolean(), v.null()),
});
export type PairKeyword = Infer<typeof keywordRowValidator>;

/** One page's figures beside the other's, each its own section's for the dates, as Insights → Pages shows a page. */
const pageFiguresValidator = v.object({
  clicks: v.union(v.number(), v.null()),
  visits: v.union(v.number(), v.null()),
  conversions: v.union(v.number(), v.null()),
  scrolled: v.union(v.number(), v.null()),
  cited: v.union(v.number(), v.null()),
  title: v.union(v.string(), v.null()),
  /** The last day each figure covers, its own section's newest; null where the section holds none. */
  lastDays: v.object({ clicks: v.union(v.string(), v.null()), visits: v.union(v.string(), v.null()), scrolled: v.union(v.string(), v.null()) }),
});
export type PairPageFigures = Infer<typeof pageFiguresValidator>;

/** The pair a page asks for by its two pages' keys, in either order; null when they aren't a pair in these dates. */
function pairNamed(pairs: readonly PagePair[], pages: ReadonlyMap<number, { key: string }>, a: string, b: string): PagePair | null {
  for (const pair of pairs) {
    const first = pages.get(pair.a)?.key;
    const second = pages.get(pair.b)?.key;
    if ((first === a && second === b) || (first === b && second === a)) return pair;
  }
  return null;
}

/** The pair's keywords, named, the most shown first. */
async function keywordsOf(competing: Competing, pair: PagePair): Promise<PairKeyword[]> {
  const rows: PairKeyword[] = [];
  for (const keyword of pair.keywords) {
    rows.push({
      keyword: await competing.names.textOf(termToken("query", keyword.key)),
      impressions: keyword.a.impressions + keyword.b.impressions,
      clicks: keyword.a.clicks + keyword.b.clicks,
      a: keyword.a,
      b: keyword.b,
      swaps: keyword.swaps,
      position: roundPosition(positionOf(competing, keyword.key)),
      shownMost: shownMost(keyword),
      above: null,
    });
  }
  return rows.sort((left, right) => right.impressions - left.impressions || right.clicks - left.clicks || left.keyword.localeCompare(right.keyword));
}

/** Whether a site's pair is found for these dates, with its pages and keywords. */
async function pairFor(ctx: Reader, site: Site, period: CalendarPeriod, a: string, b: string) {
  const competing = await competingOf(ctx, site.hold._id, period);
  if (!competing) return { competing: null, pair: null, pages: null };
  // Only the pages of pairs that hold either page are named.
  const wanted = [pageKey(a), pageKey(b)];
  const pages = await pagesNamed(competing, competing.pairs);
  const pair = pairNamed(competing.pairs, pages, wanted[0], wanted[1]);
  return { competing, pair, pages };
}

export const pairDetail = tenantQuery({
  args: { siteId: v.id("companyWebsites"), period: calendarPeriodValidator, a: v.string(), b: v.string() },
  returns: v.object({
    state: stateValidator,
    span: v.union(spanValidator, v.null()),
    newest: v.union(v.string(), v.null()),
    sections: sectionsValidator,
    swapsCounted: v.boolean(),
    /** Null when the two pages weren't a pair in these dates. */
    pair: v.union(v.null(), v.object({
      row: pairRowValidator,
      keywords: v.array(keywordRowValidator),
      cut: v.union(v.number(), v.null()),
      /** Keywords Visibility holds Google's page for, and those where a tracked website is above both pages. */
      visibility: v.object({ checked: v.number(), above: v.number() }),
    })),
    /** Each page's own figures for the dates, as its Insights page shows them; null where it has none. */
    figures: v.object({ a: v.union(pageFiguresValidator, v.null()), b: v.union(pageFiguresValidator, v.null()) }),
  }),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    const { sections, newest } = await searchConsoleOf(ctx, site);
    const figures = {
      a: await pageFiguresOf(ctx, site, args.period, args.a),
      b: await pageFiguresOf(ctx, site, args.period, args.b),
    };
    const off = { span: null, newest, sections, swapsCounted: false, pair: null, figures };
    if (!sections.searchConsole) return { state: "OFF" as const, ...off };
    if (waitingFor(args.period, newest)) return { state: "WAITING" as const, ...off };
    const found = await pairFor(ctx, site, args.period, args.a, args.b);
    if (!found.competing) return { state: "PREPARING" as const, ...off };
    const span = { from: found.competing.from, to: found.competing.to };
    if (!found.pair || !found.pages) return { state: "READY" as const, ...off, span, swapsCounted: found.competing.swapsCounted };
    const keywords = heldTo(await keywordsOf(found.competing, found.pair), PAIR_KEYWORDS_MOST);
    // Google's page for each, from Visibility, for the most shown first.
    const tracked = await trackedHostsOf(ctx, site);
    let checked = 0;
    let above = 0;
    for (const row of keywords.rows.slice(0, VISIBILITY_KEYWORDS_READ)) {
      row.above = trackedAbove(await resultsOf(ctx, site, row.keyword, tracked));
      if (row.above !== null) checked += 1;
      if (row.above) above += 1;
    }
    // The page asked first stays first, as the link that opened it names them.
    const row = rowOf(found.competing, found.pair, found.pages);
    const swapped = row.a.key !== pageKey(args.a);
    return {
      state: "READY" as const,
      span,
      newest,
      sections,
      swapsCounted: found.competing.swapsCounted,
      pair: {
        row: swapped ? { ...row, a: row.b, b: row.a } : row,
        keywords: swapped ? keywords.rows.map(flipped) : keywords.rows,
        cut: keywords.cut,
        visibility: { checked, above },
      },
      figures,
    };
  },
});

/** A keyword's row with its two pages the other way round. */
function flipped(row: PairKeyword): PairKeyword {
  return { ...row, a: row.b, b: row.a, shownMost: row.shownMost === "both" ? "both" : row.shownMost === "a" ? "b" : "a" };
}

/** A page's own figures, as its own Insights page reads them (`readPageDetail`); null for a page the website doesn't have. */
async function pageFiguresOf(ctx: Reader, site: Site, period: CalendarPeriod, key: string): Promise<PairPageFigures | null> {
  const detail = await readPageDetail(ctx, site, period, pageKey(key), "nothing");
  if (!detail) return null;
  return {
    clicks: detail.figures.clicks,
    visits: detail.figures.visits,
    conversions: detail.figures.conversions,
    scrolled: detail.figures.scrolled,
    cited: detail.figures.cited,
    title: detail.title,
    lastDays: { clicks: detail.figureDays.clicks?.to ?? null, visits: detail.figureDays.visits?.to ?? null, scrolled: detail.figureDays.scrolled?.to ?? null },
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// Which page Google showed each day: Search Console's kept days of keywords and pages
// ---------------------------------------------------------------------------------------------------------------------

const dayFiguresValidator = v.object({ clicks: v.number(), impressions: v.number(), positionSum: v.number() });
const daysValidator = v.object({
  /** The days drawn: the dates, from where Search Console's kept days begin. Null with none held. */
  span: v.union(spanValidator, v.null()),
  /** The day Search Console's kept days begin, when that is after the first day of the dates. */
  cutFrom: v.union(v.string(), v.null()),
  days: v.array(v.object({ day: v.string(), a: dayFiguresValidator, b: dayFiguresValidator })),
});
export type PairDays = Infer<typeof daysValidator>;

/** The website an action reads and the pair's keywords, when the caller's company owns it and has Insights. */
export const pairTarget = internalQuery({
  args: { companyId: v.id("companies"), siteId: v.id("companyWebsites"), period: calendarPeriodValidator, a: v.string(), b: v.string() },
  returns: v.object({
    refused: v.union(v.string(), v.null()),
    host: v.string(),
    newest: v.union(v.string(), v.null()),
    keywords: v.array(v.string()),
  }),
  handler: async (ctx, args) => {
    const none = { host: "", newest: null, keywords: [] };
    const hold = await ctx.db.get(args.siteId);
    if (!hold || hold.companyId !== args.companyId) return { refused: "That website is not one your company holds.", ...none };
    if (isTrackedHold(hold)) return { refused: "That website isn't one your company owns.", ...none };
    if (!(await insightsOn(ctx, hold.companyId))) return { refused: "Insights is switched off for this company.", ...none };
    const website = await ctx.db.get(hold.websiteId);
    const sections = await sectionsOf(ctx, hold.companyId, hold._id);
    if (!sections.searchConsole) return { refused: null, ...none, host: website?.host ?? "" };
    const newest = (await newestOf(ctx, hold._id, sections)).searchConsole;
    const competing = await competingOf(ctx, hold._id, args.period);
    if (!competing) return { refused: null, host: website?.host ?? "", newest, keywords: [] };
    const pages = await pagesNamed(competing, competing.pairs);
    const pair = pairNamed(competing.pairs, pages, pageKey(args.a), pageKey(args.b));
    const keywords = pair ? await Promise.all(pair.keywords.map(async (keyword) => await competing.names.textOf(termToken("query", keyword.key)))) : [];
    return { refused: null, host: website?.host ?? "", newest, keywords };
  },
});

export const pairDays = tenantAction({
  args: {
    siteId: v.id("companyWebsites"),
    period: calendarPeriodValidator,
    a: v.string(),
    b: v.string(),
    /** Only these keywords, ticked in the table or the keyword's own page; every keyword the pair shares when none. */
    keywords: v.optional(v.array(v.string())),
  },
  returns: daysValidator,
  handler: async (ctx, args): Promise<PairDays> => {
    if ((args.keywords?.length ?? 0) > MOST_KEYWORDS_TICKED) throw appError("INVALID_INPUT", `The chart draws ${MOST_KEYWORDS_TICKED} keywords at most.`);
    const target = await pairTargetOf(ctx, args);
    return await daysOf(ctx, args.siteId, args.period, target, { a: pageKey(args.a), b: pageKey(args.b) }, args.keywords ?? null);
  },
});

export async function pairTargetOf(ctx: TenantActionCtx, args: { siteId: Id<"companyWebsites">; period: CalendarPeriod; a: string; b: string }) {
  const companyId = getActiveCompanyId(ctx.user);
  if (!companyId) throw appError("NOT_FOUND", "That website is not one your company holds.");
  const found: { refused: string | null; host: string; newest: string | null; keywords: string[] } = await ctx.runQuery(internal.insightsCannibalisation.pairTarget, {
    companyId: companyId as Id<"companies">, siteId: args.siteId, period: args.period, a: args.a, b: args.b,
  });
  if (found.refused) throw appError("NOT_FOUND", found.refused);
  return found;
}

/**
 * Each day's clicks, impressions and positions for the two pages, added up over the keywords asked (each must be one
 * they share in these dates), from Search Console's kept days: the dates from where those days begin (`dayLineHeld`),
 * as Insights → Pages reads a page's keywords. A page and its section links are one page.
 */
async function daysOf(
  ctx: TenantActionCtx,
  holdId: HoldId,
  period: CalendarPeriod,
  target: { host: string; newest: string | null; keywords: string[] },
  pages: { a: string; b: string },
  ticked: readonly string[] | null,
): Promise<PairDays> {
  const empty: PairDays = { span: null, cutFrom: null, days: [] };
  const newest = target.newest;
  if (!newest || target.keywords.length === 0) return empty;
  const dates = periodSpan(period, ukDay(), newest);
  if (!dates) return empty;
  const dayLine: string = await ctx.runQuery(internal.searchConsoleRollups.dayLineHeld, { companyWebsiteId: holdId, newest });
  const from = dates.from < dayLine ? dayLine : dates.from;
  if (from > dates.to) return { ...empty, cutFrom: dayLine };
  const shared = new Set(target.keywords);
  const wanted = ticked ? new Set(ticked.filter((keyword) => shared.has(keyword))) : shared;
  const byDay = new Map<string, { a: { clicks: number; impressions: number; positionSum: number }; b: { clicks: number; impressions: number; positionSum: number } }>();
  for (let day = from; day <= dates.to; day = shiftDay(day, 1)) byDay.set(day, { a: { clicks: 0, impressions: 0, positionSum: 0 }, b: { clicks: 0, impressions: 0, positionSum: 0 } });
  await forEachKeptPart(ctx, holdId, undefined, "web", "pair", newest, ({ start, packed }) => {
    const held = byDay.get(start);
    if (!held) return;
    packed.keys.forEach((keyword, at) => {
      if (!wanted.has(keyword)) return;
      const page = packed.pages?.[at];
      if (!page || !onWebsite(page, target.host)) return;
      const key = pageKey(page);
      const side = key === pages.a ? held.a : key === pages.b ? held.b : null;
      if (!side) return;
      side.clicks += packed.clicks[at] ?? 0;
      side.impressions += packed.impressions[at] ?? 0;
      side.positionSum += packed.positionSums[at] ?? 0;
    });
  }, { from, to: dates.to });
  return {
    span: { from, to: dates.to },
    cutFrom: from > dates.from ? from : null,
    days: [...byDay].map(([day, held]) => ({ day, ...held })),
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// A keyword they share
// ---------------------------------------------------------------------------------------------------------------------

export const keywordDetail = tenantQuery({
  args: { siteId: v.id("companyWebsites"), period: calendarPeriodValidator, a: v.string(), b: v.string(), keyword: v.string() },
  returns: v.object({
    state: stateValidator,
    span: v.union(spanValidator, v.null()),
    newest: v.union(v.string(), v.null()),
    swapsCounted: v.boolean(),
    /** The pair, the page asked first first; null when the two pages weren't a pair in these dates. */
    pair: v.union(v.null(), v.object({ a: pageValidator, b: pageValidator })),
    /** The keyword's figures for the pair; null when it isn't one they share in these dates. */
    row: v.union(keywordRowValidator, v.null()),
    /** Google's page for it at Visibility's newest check, when the company tracks it there. */
    results: v.union(v.null(), v.object({ day: v.string(), results: v.array(resultValidator) })),
  }),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    const { sections, newest } = await searchConsoleOf(ctx, site);
    const results = await resultsOf(ctx, site, args.keyword, await trackedHostsOf(ctx, site));
    const off = { span: null, newest, swapsCounted: false, pair: null, row: null, results };
    if (!sections.searchConsole) return { state: "OFF" as const, ...off };
    if (waitingFor(args.period, newest)) return { state: "WAITING" as const, ...off };
    const found = await pairFor(ctx, site, args.period, args.a, args.b);
    if (!found.competing) return { state: "PREPARING" as const, ...off };
    const span = { from: found.competing.from, to: found.competing.to };
    if (!found.pair || !found.pages) return { state: "READY" as const, ...off, span, swapsCounted: found.competing.swapsCounted };
    const swapped = found.pages.get(found.pair.a)!.key !== pageKey(args.a);
    const pages = { a: found.pages.get(found.pair.a)!, b: found.pages.get(found.pair.b)! };
    const wanted = args.keyword.trim().toLowerCase();
    let row: PairKeyword | null = null;
    for (const keyword of found.pair.keywords) {
      const text = await found.competing.names.textOf(termToken("query", keyword.key));
      if (text.toLowerCase() !== wanted) continue;
      row = {
        keyword: text,
        impressions: keyword.a.impressions + keyword.b.impressions,
        clicks: keyword.a.clicks + keyword.b.clicks,
        a: keyword.a,
        b: keyword.b,
        swaps: keyword.swaps,
        position: roundPosition(positionOf(found.competing, keyword.key)),
        shownMost: shownMost(keyword),
        above: trackedAbove(results),
      };
      break;
    }
    return {
      state: "READY" as const,
      span,
      newest,
      swapsCounted: found.competing.swapsCounted,
      pair: swapped ? { a: pages.b, b: pages.a } : pages,
      row: row && swapped ? flipped(row) : row,
      results,
    };
  },
});
