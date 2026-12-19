import { apartFrom, isNumber, isRow, partOf, partWithFacts, rowsOf, type OwnFound, type Row } from "./shared";
import { changeOf, wholeFrom, yearFrom } from "./wholeMoved";
import { pageCentralityFindings } from "./insightsCentrality";
import { linksAndKeywords } from "./visibilityLinks";

/**
 * Insights → Pages → one page's own findings (insights-pages-plan-2026-12-15.md; Anthony, 15 December 2026: "it needs an
 * eye for Ask Hakken to work"). Everything each section saved about one page, on one page, so the eye joins them: how
 * its clicks, visits, conversions and the questions AI cited it for moved against the dates it's compared with, how its
 * last whole month moved against the same month a year back (its bars, 16 December 2026), how far down people
 * scroll it beside the whole website, the search that brings most of its clicks, a search shown often and clicked
 * little, the assistant that cites it most, and where people get stuck more than on the rest of the website. Each
 * reads the short figures the page hands its eye (`pageEyeData` in the Pages screens). No database here.
 *
 * A figure must be big enough to trust (`LEAST`), and a move or a gap big enough to mean something, never because the
 * dates were quiet. A page with little held for the dates, as a week's first day, finds little, and says so by finding
 * nothing rather than reading a handful of visits as a story.
 */

/**
 * The least a figure must reach, now or before, for its move to be worth saying. A question AI cited the page for stands
 * for every answer to it, so one is enough: last week /ai-agency/ went from 1 to none (16 December 2026).
 */
const LEAST: Readonly<Record<string, number>> = { clicks: 10, impressions: 500, visits: 10, conversions: 2, citedQuestions: 1 };
/** How many times its least a figure must be before its move counts in full when ranked. */
const SIZE_FULL = 3;
/** The least a move is, as a fraction: under it the figure held. */
const PAGE_MOVE_LEAST = 0.05;
/** Microsoft Clarity's visits to the page before its scrolling and where people got stuck are worth setting beside the website's. */
const CLARITY_VISITS_LEAST = 20;
/** Points apart the page's scroll and the website's must be: a point or two is a tie. */
const SCROLL_GAP_LEAST = 3;
/** Points a share of visits that got stuck must be above the website's, and the page's visits it must count at least. */
const STUCK_GAP_LEAST = 1;
const STUCK_VISITS_LEAST = 2;
/** Clicks the page's keywords must bring before one keyword's share of them is worth saying, and the share it must hold. */
const KEYWORD_CLICKS_LEAST = 5;
const KEYWORD_SHARE_LEAST = 20;
/** Times a keyword must be shown, in places 4 to 20, before it's clicked so little is worth saying. */
const SHOWN_LEAST = 100;
/**
 * Clicks a search must be short of what the page's share clicked would give it, and how far under that share it must
 * sit: 0% beside 0.1% is no gap.
 */
const SHORT_LEAST = 3;
const RATE_UNDER = 0.6;
/** AI answers citing the page before the assistant citing it most is worth naming. */
const CITED_LEAST = 3;

/** The list a month's moves are said under: its own, so they never crowd out the dates chosen's. */
const MONTHS_LIST = "months";

const num = (value: unknown): number | null => (isNumber(value) ? value : null);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** Each section's headline figure, by the list it's said under, in the order of the page's boxes. */
const HEADLINES = [
  { list: "searchConsole", measure: "clicks" },
  { list: "searchConsole", measure: "impressions" },
  { list: "analytics", measure: "visits" },
  { list: "analytics", measure: "conversions" },
  { list: "answers", measure: "citedQuestions" },
] as const;

/**
 * The last whole month against the same month a year back, as the page's bars set them (16 December 2026): each figure
 * that moved, worded with both months. Ranked a little under the dates chosen's moves, as the bars sit under the boxes.
 */
function yearMovesOf(data: Row): OwnFound[] {
  const months = isRow(data.months) ? data.months : null;
  const month = text(months?.month);
  const yearBack = text(months?.yearBack);
  const figures = months && isRow(months.figures) ? months.figures : null;
  if (!month || !yearBack || !figures) return [];
  const found: OwnFound[] = [];
  for (const { measure } of HEADLINES) {
    const figure = isRow(figures[measure]) ? figures[measure] : null;
    const now = num(figure?.now);
    const before = num(figure?.before);
    if (now === null || before === null || before <= 0) continue;
    if (Math.max(now, before) < (LEAST[measure] ?? 0)) continue;
    const change = changeOf(now, before);
    if (Math.abs(change) < PAGE_MOVE_LEAST) continue;
    const size = Math.min(1, Math.max(now, before) / ((LEAST[measure] ?? 1) * SIZE_FULL));
    found.push(yearFrom(MONTHS_LIST, measure, now, before, 1.8 + Math.min(1.5, Math.abs(change)) * size, { month, yearBack }));
  }
  return found;
}

/** The headline figures that moved, against the dates compared with, the biggest move first. */
function movesOf(data: Row, span: string): OwnFound[] {
  const figures = isRow(data.figures) ? data.figures : {};
  const found: OwnFound[] = [];
  for (const { list, measure } of HEADLINES) {
    const figure = isRow(figures[measure]) ? figures[measure] : null;
    const now = num(figure?.now);
    const before = num(figure?.before);
    if (now === null || before === null || before <= 0) continue;
    if (Math.max(now, before) < (LEAST[measure] ?? 0)) continue;
    const change = changeOf(now, before);
    if (Math.abs(change) < PAGE_MOVE_LEAST) continue;
    // Moves lead the page's findings, weighed by how far they moved and how big the figure is: a figure under three times
    // its least counts for that much less. Clicks and conversions go a little ahead of the rest at the same size.
    const lead = measure === "clicks" || measure === "conversions" ? 0.2 : 0;
    const size = Math.min(1, Math.max(now, before) / ((LEAST[measure] ?? 1) * SIZE_FULL));
    found.push(wholeFrom(list, measure, now, before, 2 + lead + Math.min(1.5, Math.abs(change)) * size, span, text(data.dates) ?? undefined));
  }
  return found;
}

/** How far down people scroll the page, beside the whole website, when Clarity saw enough visits. */
function scrollOf(data: Row): OwnFound | null {
  const scroll = isRow(data.scroll) ? data.scroll : null;
  const page = num(scroll?.pagePercent);
  const website = num(scroll?.websitePercent);
  const visits = num(scroll?.visits);
  const name = text(data.page);
  if (page === null || website === null || visits === null || visits < CLARITY_VISITS_LEAST || !name) return null;
  const gap = Math.abs(page - website);
  if (gap < SCROLL_GAP_LEAST) return null;
  return apartFrom("clarity", name, "scroll", page, website, 1 + gap / 100, null);
}

/**
 * Where people get stuck on the page more than on the whole website: the biggest gap, of at least a couple of the
 * page's visits. Less than the website's says nothing worth knowing on a page of a few visits.
 */
function stuckOf(data: Row): OwnFound | null {
  const scroll = isRow(data.scroll) ? data.scroll : null;
  const visits = num(scroll?.visits);
  if (visits === null || visits < CLARITY_VISITS_LEAST) return null;
  let best: { row: Row; measure: string; gap: number } | null = null;
  for (const row of rowsOf(data.stuck)) {
    const measure = text(row.measure);
    const page = num(row.pagePercent);
    const website = num(row.websitePercent);
    if (!measure || page === null || website === null) continue;
    const gap = page - website;
    if (gap >= STUCK_GAP_LEAST && (page / 100) * visits >= STUCK_VISITS_LEAST && (!best || gap > best.gap)) best = { row, measure, gap };
  }
  if (!best) return null;
  return apartFrom("stuck", text(best.row.name) ?? "", best.measure, num(best.row.pagePercent) ?? 0, num(best.row.websitePercent) ?? 0, 1 + best.gap / 100, null);
}

/** Every search's clicks and impressions, as the page hands them, else the sum of the searches handed. */
function totalsOf(data: Row, keywords: readonly Row[]): { clicks: number; impressions: number } {
  const totals = isRow(data.keywordTotals) ? data.keywordTotals : null;
  const sum = (field: string) => keywords.reduce((all, row) => all + (num(row[field]) ?? 0), 0);
  return { clicks: num(totals?.clicks) ?? sum("clicks"), impressions: num(totals?.impressions) ?? sum("impressions") };
}

/** The search that brings the page most of its clicks, when one brings a big share. */
function topKeywordOf(keywords: readonly Row[], total: number): OwnFound | null {
  if (total < KEYWORD_CLICKS_LEAST) return null;
  const top = [...keywords].sort((a, b) => (num(b.clicks) ?? 0) - (num(a.clicks) ?? 0))[0];
  const clicks = num(top?.clicks) ?? 0;
  const name = text(top?.name);
  if (!top || !name || (clicks / total) * 100 < KEYWORD_SHARE_LEAST) return null;
  return partOf("keywords", name, "clicks", clicks, total, 1 + clicks / total);
}

/**
 * The search shown most often in places 4 to 20 that's clicked less than the page's searches are on the whole: close to
 * the top, and the one most worth moving up.
 */
function shownNotClickedOf(keywords: readonly Row[], { clicks, impressions: shown }: { clicks: number; impressions: number }): OwnFound | null {
  if (shown <= 0) return null;
  const pageRate = (clicks / shown) * 100;
  const near = keywords
    .filter((row) => {
      const place = num(row.position);
      const times = num(row.impressions) ?? 0;
      const rate = num(row.ctrPercent);
      const short = (times * pageRate) / 100 - (num(row.clicks) ?? 0);
      return place !== null && place > 3 && place <= 20 && times >= SHOWN_LEAST && rate !== null && rate <= pageRate * RATE_UNDER && short >= SHORT_LEAST;
    })
    .sort((a, b) => (num(b.impressions) ?? 0) - (num(a.impressions) ?? 0))[0];
  const name = text(near?.name);
  if (!near || !name) return null;
  return apartFrom("keywords", name, "ctrPercent", num(near.ctrPercent) ?? 0, Math.round(pageRate * 10) / 10, 1 + (num(near.impressions) ?? 0) / shown, "all the page's keywords");
}

/** The assistant that cites the page most, of the AI answers citing it in the dates. */
function citedMostOf(data: Row): OwnFound | null {
  const rows = rowsOf(data.answers);
  const total = rows.reduce((sum, row) => sum + (num(row.cited) ?? 0), 0);
  if (total < CITED_LEAST || rows.length < 2) return null;
  const top = [...rows].sort((a, b) => (num(b.cited) ?? 0) - (num(a.cited) ?? 0))[0];
  const name = text(top?.name);
  if (!top || !name) return null;
  return partOf("answers", name, "cited", num(top.cited) ?? 0, total, 1 + (num(top.cited) ?? 0) / total / 2);
}

/**
 * Part 07: the page's keywords where a tracked website is above it on Google at Visibility's newest check, as a share of
 * all it ranks for. Said whenever there's one: a tracked website above the page is always worth knowing.
 */
function outrankedOf(data: Row): OwnFound | null {
  const tracked = isRow(data.tracked) ? data.tracked : null;
  const outranked = num(tracked?.outranked);
  const all = num(tracked?.keywords);
  if (!outranked || !all) return null;
  // "17 of the keywords this page ranks for, 85%": said out of the page's keywords, never of a list (the audit, 18 December).
  return partWithFacts("tracked", "Keywords where a tracked website is above this page", "keywords", outranked, all, 1 + outranked / all, { of: "the keywords this page ranks for" });
}

export function insightsPageFindings(data: Row): OwnFound[] {
  const keywords = rowsOf(data.keywords);
  const span = text(data.comparedWith) ?? "the dates before";
  const found = [
    ...movesOf(data, span),
    ...yearMovesOf(data),
    scrollOf(data),
    stuckOf(data),
    topKeywordOf(keywords, totalsOf(data, keywords).clicks),
    shownNotClickedOf(keywords, totalsOf(data, keywords)),
    citedMostOf(data),
    outrankedOf(data),
    ...pageCentralityFindings(data),
  ].filter((one): one is OwnFound => one !== null);
  return found.sort((a, b) => b.score - a.score);
}

/**
 * Insights → Pages → a page → a keyword's own findings (insights-page-tracked-ranks-plan-2026-12-18.md): Visibility's
 * keyword screen's own rules (`visibility.keywordRecord`), read from the same shape at Visibility's newest check, so the
 * two screens never say different things about one keyword: the website's position against the best tracked website's
 * and a typical one's, how many tracked websites are above it, and how many Google didn't show. No database here.
 */
export function insightsPageKeywordFindings(data: Row): OwnFound[] {
  return linksAndKeywords()["visibility.keywordRecord"].find(data);
}
