import { splitsKeyword } from "./cannibalisationRule";

/**
 * Insights → Cannibalisation's pairs of pages (docs/plans/active/insights-cannibalisation-plan-2026-12-16.md; Anthony,
 * 16 December 2026: "build the cannabalisation"), worked out from the list Search Console's own Keyword cannibalisation
 * reads (`competing`, each keyword with each page Google showed for it). Plain code: no reads, so its tests can hold it.
 *
 * The rule is Search Console's (`cannibalisationRule.ts`): the home page left out, then each keyword's pages that took
 * at least 1 in 10 of its impressions. Two or more, and the keyword is cannibalised. A pair is two of those pages, so a
 * keyword split three ways belongs to three pairs.
 */

/** The competing list as columns (`PairColumns` in searchConsoleKeywordTable.ts): each keyword and page a place in its book. */
export type CompetingColumns = {
  length: number;
  key: Int32Array;
  page: Int32Array;
  clicks: Float64Array;
  impressions: Float64Array;
  /** Each row's keyword's swaps, the same on every row of a keyword; null where its period wasn't counted day by day. */
  swaps: Float64Array | null;
};

/** One page's figures for one keyword. */
export type PageShare = { clicks: number; impressions: number };

/** A keyword two pages share: each page's figures, and the days Google changed the page it showed most for it. */
export type SharedKeyword = { key: number; a: PageShare; b: PageShare; swaps: number | null };

/** Two pages Google showed for the same keywords: `a` the one shown more for them, then A to Z. */
export type PagePair = { a: number; b: number; keywords: SharedKeyword[] };

export type PairRules = {
  /** Whether a page place is the website's home page, left out of every keyword. */
  home: (page: number) => boolean;
  /** Whether a keyword is listed at all: searches for the website's own name are not. */
  keep: (key: number) => boolean;
  /** Two pages' order when they were shown just as often: A to Z by their addresses. */
  order: (left: number, right: number) => number;
};

/** Every pair of pages, each with the keywords they share. */
export function pagePairsOf(columns: CompetingColumns, rules: PairRules): PagePair[] {
  // The rows by keyword, in the order kept.
  const byKey = new Map<number, number[]>();
  for (let row = 0; row < columns.length; row += 1) {
    const rows = byKey.get(columns.key[row]);
    if (rows) rows.push(row);
    else byKey.set(columns.key[row], [row]);
  }
  const pairs = new Map<string, { low: number; high: number; keywords: Array<{ key: number; low: PageShare; high: PageShare; swaps: number | null }> }>();
  for (const [key, rows] of byKey) {
    if (rows.length < 2 || !rules.keep(key)) continue;
    // Each page once, its rows added up; the home page left out.
    const pages = new Map<number, PageShare>();
    for (const row of rows) {
      const page = columns.page[row];
      if (page < 0 || rules.home(page)) continue;
      const held = pages.get(page) ?? { clicks: 0, impressions: 0 };
      held.clicks += columns.clicks[row];
      held.impressions += columns.impressions[row];
      pages.set(page, held);
    }
    if (pages.size < 2) continue;
    let shown = 0;
    for (const held of pages.values()) shown += held.impressions;
    const split = [...pages].filter(([, held]) => splitsKeyword(held.impressions, shown)).map(([page]) => page).sort((left, right) => left - right);
    if (split.length < 2) continue;
    const swaps = columns.swaps ? columns.swaps[rows[0]] : null;
    for (let first = 0; first < split.length; first += 1) {
      for (let second = first + 1; second < split.length; second += 1) {
        const low = split[first];
        const high = split[second];
        const id = `${low} ${high}`;
        const pair = pairs.get(id) ?? { low, high, keywords: [] };
        pair.keywords.push({ key, low: pages.get(low)!, high: pages.get(high)!, swaps });
        pairs.set(id, pair);
      }
    }
  }
  return [...pairs.values()].map((pair) => {
    const lowShown = pair.keywords.reduce((sum, keyword) => sum + keyword.low.impressions, 0);
    const highShown = pair.keywords.reduce((sum, keyword) => sum + keyword.high.impressions, 0);
    const lowFirst = lowShown > highShown || (lowShown === highShown && rules.order(pair.low, pair.high) <= 0);
    return {
      a: lowFirst ? pair.low : pair.high,
      b: lowFirst ? pair.high : pair.low,
      keywords: pair.keywords.map((keyword) => ({ key: keyword.key, a: lowFirst ? keyword.low : keyword.high, b: lowFirst ? keyword.high : keyword.low, swaps: keyword.swaps })),
    };
  });
}

/** A pair's totals over the keywords they share: both pages' clicks and impressions, and their swaps added up. */
export function pairTotals(pair: PagePair): { keywords: number; clicks: number; impressions: number; swaps: number | null } {
  let clicks = 0;
  let impressions = 0;
  let swaps: number | null = 0;
  for (const keyword of pair.keywords) {
    clicks += keyword.a.clicks + keyword.b.clicks;
    impressions += keyword.a.impressions + keyword.b.impressions;
    swaps = keyword.swaps === null || swaps === null ? null : swaps + keyword.swaps;
  }
  return { keywords: pair.keywords.length, clicks, impressions, swaps };
}

/** Which of a pair's pages Google showed a keyword more: "a", "b", or "both" when just as often. */
export function shownMost(keyword: SharedKeyword): "a" | "b" | "both" {
  if (keyword.a.impressions === keyword.b.impressions) return "both";
  return keyword.a.impressions > keyword.b.impressions ? "a" : "b";
}

/**
 * Days Google changed which of two pages it showed most, from each day's figures in order: a day either page was shown,
 * against the last such day. Days neither was shown are passed over. For a chart's lines, so the words beside it
 * count what it draws.
 */
export function daysSwapped(days: ReadonlyArray<{ a: number; b: number }>): number {
  let last: "a" | "b" | null = null;
  let swapped = 0;
  for (const day of days) {
    if (day.a === 0 && day.b === 0) continue;
    if (day.a === day.b) continue;
    const top = day.a > day.b ? "a" : "b";
    if (last !== null && top !== last) swapped += 1;
    last = top;
  }
  return swapped;
}

/**
 * Conversions two pages must have between them before the pair's page sets one page's against the other's: under it,
 * "too few to tell" (insights-cannibalisation-plan-2026-12-16.md, "Every limit").
 */
export const FEW_CONVERSIONS = 5;

/** Google's first page: a keyword your website's average position is at or above counts as on it. */
export const PAGE_ONE = 10;
