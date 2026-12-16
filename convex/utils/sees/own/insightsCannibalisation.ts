import { isNumber, isRow, partWithFacts, round1, rowsOf, type OwnFound, type Row } from "./shared";
import { against } from "./searchConsoleShared";

/**
 * Insights → Cannibalisation → a pair's own page (insights-cannibalisation-plan-2026-12-16.md): two pages of the website
 * Google showed for the same keywords, joined with what every section saved about each. The eye's findings: which page
 * Google showed most across the keywords they share, the days it swapped them, the busy keyword it split closest, how
 * each page's own figures differ, the keywords a tracked website is above both for, and the keywords on page one. Each
 * reads the short figures the page hands its eye (`pairEyeData` in the Cannibalisation screens). No database here.
 *
 * Nothing is said of a figure too small to trust: a pair with few keywords, or two pages with a handful of visits each,
 * finds less rather than reading a few visits as a story.
 */

/** Keywords a pair must share before which page Google showed most is worth saying. */
const PAIR_KEYWORDS_LEAST = 3;
/** Days the chart must hold before the days Google swapped the two pages are worth counting. */
const SWAP_DAYS_HELD_LEAST = 5;
/** Impressions a shared keyword must have before its split between the two pages is worth naming. */
const SPLIT_IMPRESSIONS_LEAST = 50;
/** The busiest shared keywords looked through for the closest split, the most impressions first. */
const SPLIT_LOOKED_AT = 10;
/** The least each page's own figure must reach, on one page or the other, before their gap is worth saying. */
const FIGURE_LEAST: Readonly<Record<string, number>> = { clicks: 10, visits: 10, conversions: 5, citedQuestions: 1 };
/** How many times the smaller a page's figure must be for the gap to count: 1.5 is half as much again. */
const FIGURE_GAP_LEAST = 1.5;
/** Points apart two pages' scroll depths must be: a point or two is a tie. */
const SCROLL_GAP_LEAST = 3;

const num = (value: unknown): number | null => (isNumber(value) ? value : null);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Which page Google showed most across the keywords the two share: the page showed most for more of them. */
function shownMostOf(data: Row, a: string, b: string): OwnFound | null {
  const most = isRow(data.shownMost) ? data.shownMost : null;
  const keywords = num(data.keywords);
  const first = num(most?.a) ?? 0;
  const second = num(most?.b) ?? 0;
  if (keywords === null || keywords < PAIR_KEYWORDS_LEAST || first + second === 0) return null;
  const [page, count] = first >= second ? [a, first] : [b, second];
  return partWithFacts("google", `Keywords Google showed ${page} for more than the other page`, "pairKeywords", count, keywords, 2 + Math.min(0.5, Math.abs(first - second) / keywords), { of: `the ${keywords} keywords the two pages share` });
}

/**
 * The other page's keywords: those Google showed the page that leads less for more. With the first line, the table's
 * Shown most filter in two figures.
 */
function shownLessOf(data: Row, a: string, b: string): OwnFound | null {
  const most = isRow(data.shownMost) ? data.shownMost : null;
  const keywords = num(data.keywords);
  const first = num(most?.a) ?? 0;
  const second = num(most?.b) ?? 0;
  if (keywords === null || keywords < PAIR_KEYWORDS_LEAST) return null;
  const [page, count] = first >= second ? [b, second] : [a, first];
  if (count === 0) return null;
  return partWithFacts("google", `Keywords Google showed ${page} for more than the other page`, "pairKeywords", count, keywords, 1.5 + Math.min(0.3, count / keywords / 2), { of: `the ${keywords} keywords the two pages share` });
}

/** The busiest keyword they share, the table's first row: its share of the impressions for every keyword they share. */
function busiestOf(data: Row): OwnFound | null {
  const total = num(data.impressions);
  const top = rowsOf(data.topKeywords).sort((left, right) => (num(right.impressions) ?? 0) - (num(left.impressions) ?? 0))[0];
  const name = top ? text(top.name) : null;
  const value = top ? num(top.impressions) : null;
  if (!name || value === null || total === null || total === 0 || value === 0) return null;
  return partWithFacts("keywords", `${name}, the busiest keyword they share`, "impressions", value, total, 1.2 + Math.min(0.3, value / total), { of: "the two pages' impressions for every keyword they share" });
}

/** The days in the dates Google swapped which page it showed most, every keyword they share added together. */
function swapDaysOf(data: Row): OwnFound | null {
  const swaps = num(data.swapDays);
  const days = num(data.daysHeld);
  if (swaps === null || days === null || days < SWAP_DAYS_HELD_LEAST || swaps === 0) return null;
  return partWithFacts("google", "Days the two pages' lines crossed on the chart", "swapDays", swaps, days, 1.6 + Math.min(0.4, swaps / days), { of: `the ${days} days drawn` });
}

/** Of the busiest keywords they share, the one Google split nearest half and half between the two pages. */
function closestSplitOf(data: Row, a: string, b: string): OwnFound | null {
  const busy = rowsOf(data.topKeywords)
    .filter((row) => (num(row.impressions) ?? 0) >= SPLIT_IMPRESSIONS_LEAST && text(row.name))
    .sort((left, right) => (num(right.impressions) ?? 0) - (num(left.impressions) ?? 0))
    .slice(0, SPLIT_LOOKED_AT);
  let best: { name: string; share: number; page: string; other: string } | null = null;
  for (const row of busy) {
    const first = num(row.aPercent);
    if (first === null) continue;
    const top = Math.max(first, 100 - first);
    if (!best || top < best.share) best = { name: text(row.name)!, share: top, page: first >= 50 ? a : b, other: first >= 50 ? b : a };
  }
  if (!best) return null;
  return {
    ...against("keywords", `${best.name}, on ${best.page}`, "pairSharePercent", round1(best.share), round1(100 - best.share), 0, best.other),
    score: 1.4 + (100 - best.share) / 200,
  };
}

/** How each page's own figures differ: clicks, visits, conversions and the questions AI cited it for, then scroll depth. */
function figuresOf(data: Row, a: string, b: string): OwnFound[] {
  const figures = isRow(data.figures) ? data.figures : {};
  const found: OwnFound[] = [];
  for (const [measure, least] of Object.entries(FIGURE_LEAST)) {
    const pair = isRow(figures[measure]) ? figures[measure] : null;
    const first = num(pair?.a);
    const second = num(pair?.b);
    if (first === null || second === null || Math.max(first, second) < least) continue;
    const [high, low, page, other] = first >= second ? [first, second, a, b] : [second, first, b, a];
    if (low > 0 && high / low < FIGURE_GAP_LEAST) continue;
    const lead = measure === "conversions" ? 0.3 : measure === "clicks" ? 0.2 : 0;
    found.push({ ...against("figures", page, measure, high, low, 0, other), score: 1.1 + lead + Math.min(0.4, (high - low) / Math.max(high, 1) / 2) });
  }
  const scroll = isRow(figures.scroll) ? figures.scroll : null;
  const first = num(scroll?.a);
  const second = num(scroll?.b);
  if (first !== null && second !== null && Math.abs(first - second) >= SCROLL_GAP_LEAST) {
    const [page, other, high, low] = first >= second ? [a, b, first, second] : [b, a, second, first];
    found.push({ ...against("figures", page, "scroll", round1(high), round1(low), 0, other), score: 1 + (high - low) / 100 });
  }
  return found;
}

/** The keywords tracked in Visibility that one of the company's tracked websites ranks above your website for. */
function trackedAboveOf(data: Row): OwnFound | null {
  const checked = num(data.trackedChecked);
  const above = num(data.trackedAbove);
  if (checked === null || above === null || checked === 0 || above === 0) return null;
  return partWithFacts("keywords", "Keywords where a tracked website ranks above you", "pairKeywords", above, checked, 1.3 + above / checked / 4, { of: `the ${checked} of them tracked in Visibility` });
}

/** The keywords they share that your website is on Google's first page for: its own average, any page. */
function pageOneOf(data: Row): OwnFound | null {
  const keywords = num(data.keywords);
  const pageOne = num(data.pageOne);
  if (keywords === null || pageOne === null || keywords < PAIR_KEYWORDS_LEAST) return null;
  return partWithFacts("keywords", "Keywords your website is on Google's first page for", "pairKeywords", pageOne, keywords, 0.9 + pageOne / keywords / 4, { of: `the ${keywords} keywords the two pages share` });
}

export function insightsCannibalisationPairFindings(data: Row): OwnFound[] {
  const a = text(data.a);
  const b = text(data.b);
  if (!a || !b) return [];
  const found = [
    shownMostOf(data, a, b),
    shownLessOf(data, a, b),
    busiestOf(data),
    swapDaysOf(data),
    closestSplitOf(data, a, b),
    ...figuresOf(data, a, b),
    trackedAboveOf(data),
    pageOneOf(data),
  ].filter((one): one is OwnFound => one !== null);
  return found.sort((left, right) => right.score - left.score);
}
