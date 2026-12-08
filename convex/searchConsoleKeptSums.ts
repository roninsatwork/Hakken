import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { shiftDay } from "./searchConsoleDays";
import { LISTS_OF } from "./searchConsoleApi";
import type { SearchConsoleList, SearchType } from "./searchConsoleSchema";
import { lineKeywords } from "./searchConsoleKeywordBooks";
import { addressesOf, decodeWith, isPageRef } from "./holdPageRefs";
import { unpackedPart, type Packed, type StoredPacked } from "./utils/searchConsolePacks";
import { KeywordSums, RowSums, Terms, addKeywords, addPart, numbered } from "./utils/searchConsoleSums";
import { LINES_READ_DAYS, chartPeriods, daysBetween, daysFrom, isNearPlace, lastDayOf, type ChartGrain, type ChartPeriod } from "./utils/searchConsoleChartDays";
import { bandOf, isBrand, pageWithoutSection } from "./utils/searchConsoleViews";
import { isHome, pathOfPage } from "./utils/cannibalisationRule";
import { dayVolatility, periodVolatility, type Volatility } from "./utils/searchConsoleVolatility";

/**
 * A website's kept days added up as they are read (search-console-streamed-lists-plan.md,
 * SL1 and SL2): every kept day of a list read a part at a time, oldest first,
 * and added into each period it belongs to — the 7 and 30 days and the spans
 * before, the fan-out's 14 and 28 days, each chart day, week and month, the
 * volatility day — then let go. Until 2026-10-16 the build held every day
 * whole (`readKept`) and added them up again for each period: at ten times
 * kordatackle.com that was 256 MB before a period was worked out, and the web
 * lists were never built.
 *
 * What it gives is what the build gave from the days held whole — the same
 * rows in the same order, the same chart figures — so nothing on screen
 * changes (SL6; `searchConsoleKeptSums.test.ts` holds them side by side).
 */

export type Span = { from: string; to: string };
export const spanKey = (span: Span) => `${span.from}|${span.to}`;
const within = (day: string, span: Span) => day >= span.from && day <= span.to;

/** Days of kept day records read an ask, so no one ask reads too much. */
const DAYS_PER_READ = 15;

/** A kept day's part, decoded: its keywords and pages as text. */
export type KeptPart = { start: string; packed: Packed };

/**
 * Every kept day of one list — all countries', or one country's — oldest
 * first, a part at a time, decoded and handed to `visit`: the 60 days kept, or
 * a first collection's 90 before they are cleared, or the days of `only`.
 * Nothing is held but the part in hand.
 */
export async function forEachKeptPart(
  ctx: ActionCtx,
  companyWebsiteId: Id<"companyWebsites">,
  country: string | undefined,
  searchType: SearchType,
  list: SearchConsoleList,
  newest: string,
  visit: (part: KeptPart) => void,
  only?: Span,
): Promise<void> {
  const from = only?.from ?? shiftDay(newest, 1 - LINES_READ_DAYS);
  const to = only?.to ?? newest;
  const scope = country === undefined ? {} : { country };
  // Page references back to addresses, from the website's page list read once a run (`holdPageRefs.ts`), read again
  // once should a part name a page added since.
  const pageRefs = list === "pair" || list === "page";
  let book = pageRefs ? await addressesOf(ctx, companyWebsiteId) : null;
  let bookFresh = false;
  const addresses = async (values: string[]): Promise<string[]> => {
    let decoded = decodeWith(book!, values);
    if (!bookFresh && decoded.some((value) => isPageRef(value))) {
      book = await addressesOf(ctx, companyWebsiteId, true);
      bookFresh = true;
      decoded = decodeWith(book, values);
    }
    return decoded;
  };
  for (let start = from; start <= to; start = shiftDay(start, DAYS_PER_READ)) {
    const end = shiftDay(start, DAYS_PER_READ - 1);
    for (let cursor: string | null = null; ;) {
      const page: { records: Array<Omit<StoredPacked, "keys"> & { keys: string | string[]; start: string }>; continueCursor: string; isDone: boolean } = await ctx.runQuery(
        internal.searchConsoleRollups.keptBetween,
        { companyWebsiteId, ...scope, searchType, list, grain: "DAY", from: start, to: end < to ? end : to, cursor },
      );
      for (const record of page.records) {
        // A `pair` line's keywords from its month's book, read once a run (`searchConsoleKeywordBooks.ts`).
        const keys = await lineKeywords(ctx, companyWebsiteId, country, record.start, record.keys);
        const packed: Packed = { ...unpackedPart(record), keys };
        if (pageRefs) {
          if (list === "page") packed.keys = await addresses(packed.keys);
          if (packed.pages) packed.pages = await addresses(packed.pages);
        }
        visit({ start: record.start, packed });
      }
      if (page.isDone) break;
      cursor = page.continueCursor;
    }
  }
}

/** What a build of the keyword-and-page pairs needs worked out as the days are read. */
export type PairPlan = {
  newest: string;
  oldest: string;
  /** The periods whose pairs are kept: the 7 and 30 days and the spans before. */
  pairSpans: readonly Span[];
  /** The periods whose keywords alone are kept: the fan-out's 14 and 28 days. */
  keywordSpans: readonly Span[];
  /**
   * The charts' days, weeks and months, when the build writes them. `dayRowsFrom`: the first day the charts keep a day's
   * row for (`DAY_ROWS_KEPT`, 7 December 2026); a day read before `dayLine` from it, as a first collection's 90 days are,
   * is worked out too (`earlyDays`), so its Volatility is held from the start.
   */
  chart: { chartWeeks: number; brandWords: readonly string[]; dayLine: string; dayRowsFrom?: string } | null;
  /**
   * Each day's keywords worked out for the volatility day and the charts: left out (false) when a search's own lines are
   * read for them (fix 1, `searchLinesCover`), so the pairs give only the periods' pairs and swaps, and the work is done
   * once — More Handles' first stage took 440 seconds of its 420 with both (21 November 2026).
   */
  keywords?: boolean;
  /**
   * Keyword cannibalisation's Swaps (20 November 2026): the periods whose every day is kept, in which each keyword's
   * days are counted where Google showed a different page most than on the last day it showed the keyword.
   */
  swapSpans?: readonly Span[];
};

/** Each keyword's page shown most on the day before it was shown, and its swaps, in one period. */
type SwapCount = { last: Map<number, number>; swaps: Map<number, number> };

/** Days whose keywords are kept to the end: the volatility day is the newest complete one, within the last few. */
const RECENT_DAYS = 7;

type OpenPeriod = { grain: ChartGrain; start: string; end: string; sums: KeywordSums | null };

/**
 * The pairs' days, added in as they are read (`add`, oldest first): each
 * period's pairs, the fan-out's keywords, the charts' figures and each day's
 * volatility, and the last days' keywords for the volatility day's lists.
 */
export class PairStream {
  readonly keys = new Terms();
  readonly pages = new Terms();
  readonly pairs = new Map<string, RowSums>();
  readonly keywords = new Map<string, KeywordSums>();
  private readonly chartList: Array<{ grain: ChartGrain; start: string }>;
  private readonly dayPeriods: Set<string>;
  private readonly open: OpenPeriod[];
  private readonly figures = new Map<string, ChartPeriod>();
  /** The days read before the 60 days of lines, from `dayRowsFrom`: a first collection's. */
  private readonly early = new Map<string, ChartPeriod>();
  private readonly volatility = new Map<string, Volatility>();
  private readonly recent = new Map<string, KeywordSums>();
  private day: string | null = null;
  private dayKeywords: KeywordSums | null = null;
  private before: { day: string; standings: ReturnType<KeywordSums["standings"]> } | null = null;
  /** The day's pages for each keyword, a page and its section links one, the home page left out: for the swaps. */
  private dayPages = new Map<number, Map<number, { clicks: number; impressions: number }>>();
  private readonly swapCounts = new Map<string, SwapCount>();
  /** Each page number's own page, its section link folded in, or -1 for the home page: numbered apart from the pairs' pages. */
  private readonly pageOf = new Map<number, number>();
  private readonly ownPages = new Terms();

  constructor(private readonly plan: PairPlan) {
    for (const span of plan.swapSpans ?? []) this.swapCounts.set(spanKey(span), { last: new Map(), swaps: new Map() });
    for (const span of plan.pairSpans) this.pairs.set(spanKey(span), new RowSums(this.keys, this.pages));
    for (const span of plan.keywordSpans) this.keywords.set(spanKey(span), new KeywordSums(this.keys));
    this.chartList = plan.chart ? chartPeriods(plan.newest, plan.oldest, plan.chart.chartWeeks, plan.chart.dayLine) : [];
    this.dayPeriods = new Set(this.chartList.filter((period) => period.grain === "DAY").map((period) => period.start));
    this.open = this.chartList.filter((period) => period.grain !== "DAY").map((period) => ({ ...period, end: lastDayOf(period.grain, period.start), sums: null }));
  }

  /** Each day a part was read for: a build takes a search's own figures (`query`) only where they cover every day of the pairs. */
  readonly daysRead = new Set<string>();

  /** One kept part of `day`, added into every period it belongs to. Days come oldest first, a day's parts together. */
  add(day: string, packed: Packed): void {
    this.daysRead.add(day);
    if (day !== this.day) {
      this.closeDay();
      this.closePeriodsBefore(day);
      this.day = day;
      this.dayKeywords = this.plan.keywords === false ? null : new KeywordSums(this.keys);
    }
    const part = numbered(packed, this.keys, this.pages);
    if (this.swapCounts.size > 0 && part.pages) this.addDayPages(part.keys, part.pages, part.clicks, part.impressions);
    for (const span of this.plan.pairSpans) if (within(day, span)) addPart(this.pairs.get(spanKey(span))!, part);
    for (const span of this.plan.keywordSpans) if (within(day, span)) addKeywords(this.keywords.get(spanKey(span))!, part);
    if (this.dayKeywords) addKeywords(this.dayKeywords, part);
    for (const period of this.open) {
      if (day < period.start || day > period.end) continue;
      period.sums ??= new KeywordSums(this.keys);
      addKeywords(period.sums, part);
    }
  }

  /** Every day read: the last day and the open weeks and months worked out. */
  finish(): void {
    this.closeDay();
    this.closePeriodsBefore(null);
  }

  /** The charts' figures, in the charts' order: what `chartFigures` gives for the same days. */
  weeks(): ChartPeriod[] {
    return this.chartList.map(({ grain, start }) => this.figures.get(`${grain}|${start}`) ?? this.figureOf(grain, start, null));
  }

  /**
   * The days read before the 60 days of lines and on or after `dayRowsFrom`, oldest first: only a first collection's 90
   * days reach there. The first has no Volatility, as no day before it was read.
   */
  earlyDays(): ChartPeriod[] {
    return [...this.early.values()];
  }

  /** One of the last days' keywords; undefined when not among them. */
  recentKeywords(day: string): KeywordSums | undefined {
    return this.recent.get(day);
  }

  /**
   * A keyword's swaps in a period whose every day was read: the days Google showed a different page most than on the
   * last day it showed the keyword. Null for a period not counted, and 0 for a keyword never swapped.
   */
  swapsOf(span: Span, key: string): number | null {
    const counted = this.swapCounts.get(spanKey(span));
    if (!counted) return null;
    const number = this.keys.find(key);
    return number === undefined ? 0 : counted.swaps.get(number) ?? 0;
  }

  /** A period's packed pairs, each beside its keyword's Swaps (`counts`); as they are for a period not counted day by day. */
  withSwaps<Part extends { keys: readonly string[] }>(span: Span, parts: readonly Part[]): Array<Part & { counts?: number[] }> {
    if (!this.swapCounts.has(spanKey(span))) return [...parts];
    return parts.map((part) => ({ ...part, counts: part.keys.map((key) => this.swapsOf(span, key) ?? 0) }));
  }

  /** The page a numbered page is, its section link folded in; -1 for the home page, which never counts. */
  private ownPage(page: number): number {
    let own = this.pageOf.get(page);
    if (own === undefined) {
      const address = pageWithoutSection(this.pages.texts[page] ?? "");
      own = isHome(pathOfPage(address)) ? -1 : this.ownPages.numberOf(address);
      this.pageOf.set(page, own);
    }
    return own;
  }

  private addDayPages(keys: readonly number[], pages: readonly number[], clicks: readonly number[], impressions: readonly number[]): void {
    for (let at = 0; at < keys.length; at += 1) {
      const page = this.ownPage(pages[at]);
      if (page < 0) continue;
      const byPage = this.dayPages.get(keys[at]) ?? new Map<number, { clicks: number; impressions: number }>();
      const held = byPage.get(page) ?? { clicks: 0, impressions: 0 };
      held.clicks += clicks[at] ?? 0;
      held.impressions += impressions[at] ?? 0;
      byPage.set(page, held);
      this.dayPages.set(keys[at], byPage);
    }
  }

  /** The day's page shown most for each keyword (then clicked most, then A to Z), counted against the day before it in each period. */
  private closeSwaps(day: string): void {
    if (this.swapCounts.size === 0) return;
    const counting = (this.plan.swapSpans ?? []).filter((span) => within(day, span)).map((span) => this.swapCounts.get(spanKey(span))!);
    if (counting.length > 0) {
      for (const [key, byPage] of this.dayPages) {
        let top = -1;
        let best = { clicks: -1, impressions: -1 };
        for (const [page, held] of byPage) {
          if (held.impressions > best.impressions || (held.impressions === best.impressions && (held.clicks > best.clicks
            || (held.clicks === best.clicks && (this.ownPages.texts[page] ?? "") < (this.ownPages.texts[top] ?? ""))))) {
            top = page;
            best = held;
          }
        }
        if (top < 0) continue;
        for (const counted of counting) {
          const last = counted.last.get(key);
          if (last !== undefined && last !== top) counted.swaps.set(key, (counted.swaps.get(key) ?? 0) + 1);
          counted.last.set(key, top);
        }
      }
    }
    this.dayPages = new Map();
  }

  private closeDay(): void {
    if (this.day === null) return;
    const day = this.day;
    this.closeSwaps(day);
    if (this.dayKeywords === null) {
      this.day = null;
      return;
    }
    const standings = this.dayKeywords.standings();
    if (this.before && this.before.day === shiftDay(day, -1)) this.volatility.set(day, dayVolatility(standings, this.before.standings));
    this.before = { day, standings };
    if (this.dayPeriods.has(day)) this.figures.set(`DAY|${day}`, this.figureOf("DAY", day, this.dayKeywords));
    else if (this.isEarly(day)) this.early.set(day, this.figureOf("DAY", day, this.dayKeywords));
    this.recent.set(day, this.dayKeywords);
    if (this.recent.size > RECENT_DAYS) this.recent.delete(this.recent.keys().next().value!);
    this.day = null;
    this.dayKeywords = null;
  }

  /** A day read before the 60 days of lines whose row the charts keep (`dayRowsFrom`). */
  private isEarly(day: string): boolean {
    const chart = this.plan.chart;
    return chart?.dayRowsFrom !== undefined && day >= chart.dayRowsFrom && day < chart.dayLine && day >= this.plan.oldest;
  }

  /** Weeks and months ended before `day` (all, when null) worked out, and their sums let go. */
  private closePeriodsBefore(day: string | null): void {
    for (const period of this.open) {
      if (period.sums === null || (day !== null && day <= period.end)) continue;
      this.figures.set(`${period.grain}|${period.start}`, this.figureOf(period.grain, period.start, period.sums));
      period.sums = null;
      period.end = "";
    }
  }

  /** A chart period's figures from its keywords: as `chartFigures` counts them. */
  private figureOf(grain: ChartGrain, start: string, sums: KeywordSums | null): ChartPeriod {
    const { newest, oldest } = this.plan;
    const brandWords = this.plan.chart?.brandWords ?? [];
    const end = lastDayOf(grain, start);
    const held = { from: start > oldest ? start : oldest, to: end < newest ? end : newest };
    const figures: ChartPeriod = { grain, week: start, days: daysBetween(held.from, held.to), top3: 0, top10: 0, top20: 0, rest: 0, brandClicks: 0, otherClicks: 0, near: 0 };
    for (const keyword of sums?.summed() ?? []) {
      if (keyword.impressions > 0) {
        if (isNearPlace(keyword.positionSum / keyword.impressions)) figures.near! += 1;
        const band = bandOf(keyword.positionSum / keyword.impressions);
        if (band === "1-3") figures.top3 += 1;
        else if (band === "4-10") figures.top10 += 1;
        else if (band === "11-20") figures.top20 += 1;
        else figures.rest += 1;
      }
      if (isBrand(keyword.key, brandWords)) figures.brandClicks += keyword.clicks;
      else figures.otherClicks += keyword.clicks;
    }
    const scored = grain === "DAY" ? [this.volatility.get(start)] : daysFrom(held.from, held.to).map((one) => this.volatility.get(one));
    const days = scored.filter((one): one is Volatility => one !== undefined);
    return days.length === 0 ? figures : { ...figures, ...(grain === "DAY" ? days[0] : periodVolatility(days)) };
  }
}

/** A list's days other than the pairs — pages, countries, devices, rich results — added into each period as read. */
export class ListStream {
  readonly keys = new Terms();
  readonly sums = new Map<string, RowSums>();
  /** Each day a part was read for: the SEO Report's page weeks are added up only where every day of a week was. */
  readonly daysRead = new Set<string>();

  constructor(private readonly spans: readonly Span[]) {
    for (const span of spans) this.sums.set(spanKey(span), new RowSums(this.keys, null));
  }

  add(day: string, packed: Packed): void {
    this.daysRead.add(day);
    const part = numbered(packed, this.keys, null);
    for (const span of this.spans) if (within(day, span)) addPart(this.sums.get(spanKey(span))!, part);
  }
}

/**
 * The pairs' kept days read and added up in one pass (SL1). With `list` "query", each search's own kept lines instead
 * (fix 1, 21 November 2026): the same stream, its keyword sums, charts and volatility then Google's own figures for a
 * search, with no pages, so no pairs or swaps are asked of it.
 */
export async function streamPairs(
  ctx: ActionCtx,
  companyWebsiteId: Id<"companyWebsites">,
  country: string | undefined,
  searchType: SearchType,
  plan: PairPlan,
  list: "pair" | "query" = "pair",
): Promise<PairStream> {
  const stream = new PairStream(plan);
  await forEachKeptPart(ctx, companyWebsiteId, country, searchType, list, plan.newest, (part) => stream.add(part.start, part.packed));
  stream.finish();
  return stream;
}

/**
 * Whether a build reads each search's own figures, its charts, the fan-out's days and the volatility day from the
 * search's own kept lines (fix 1, 21 November 2026): only where they are kept for every day the pairs are, so a website
 * still being filled in keeps its pairs' sums whole and no period mixes the two. Asked before either is read, so neither
 * list's keywords are worked out twice.
 */
export async function searchLinesCover(ctx: ActionCtx, companyWebsiteId: Id<"companyWebsites">, country: string | undefined, searchType: SearchType, newest: string): Promise<boolean> {
  if (!LISTS_OF[searchType].includes("query") || !LISTS_OF[searchType].includes("pair")) return false;
  return await ctx.runQuery(internal.searchConsoleRollups.searchLinesCover, {
    companyWebsiteId, ...(country === undefined ? {} : { country }), searchType, from: shiftDay(newest, 1 - LINES_READ_DAYS), to: newest,
  });
}

/** One kept list read and added up into its periods in one pass (SL1). */
export async function streamList(
  ctx: ActionCtx,
  companyWebsiteId: Id<"companyWebsites">,
  country: string | undefined,
  searchType: SearchType,
  list: SearchConsoleList,
  newest: string,
  spans: readonly Span[],
): Promise<ListStream> {
  const stream = new ListStream(spans);
  await forEachKeptPart(ctx, companyWebsiteId, country, searchType, list, newest, (part) => stream.add(part.start, part.packed));
  return stream;
}

/**
 * A day's keywords for the volatility day's lists: from the stream's last
 * days, or that day read again on its own when it is older (a rare day Google
 * left half-filled for a week).
 */
export async function keywordsOnDay(
  ctx: ActionCtx,
  companyWebsiteId: Id<"companyWebsites">,
  country: string | undefined,
  searchType: SearchType,
  stream: PairStream,
  newest: string,
  day: string,
  /** The lines the stream was read from: a search's own (`query`) or its pairs. */
  list: "pair" | "query" = "pair",
): Promise<KeywordSums> {
  const held = stream.recentKeywords(day);
  if (held) return held;
  const sums = new KeywordSums(stream.keys);
  await forEachKeptPart(ctx, companyWebsiteId, country, searchType, list, newest, (part) => addKeywords(sums, numbered(part.packed, stream.keys, stream.pages)), { from: day, to: day });
  return sums;
}
