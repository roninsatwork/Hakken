import type { FindingFact } from "../findings";
import { MEASURES } from "../measures";
import { RESEARCH_EYES } from "../eyeData/keywordResearch";
import { isNumber, isRow, partOf, partWithFacts, round1, rowsOf, type OwnFound, type Row } from "./shared";
import { vsBeside } from "./visibilityMarket";

/**
 * Keyword research's own findings (keyword-research-ask-hakken-plan-2026-12-03.md). Each rule reads the figures its page
 * hands the eye (`eyeData/keywordResearch.ts`) and sets one keyword, competitor or list against the rest: the keyword with
 * most of the searches, the best chance off Google's first page against the list's average keyword difficulty, the
 * website's best position against its average, the website against the competitor above it for a keyword. Lookups and
 * gaps hold no span before, so nothing here says a figure rose or fell.
 *
 * Only finding kinds and measures the panel already has words for (`ui.hakkenSees`): a keyword's monthly searches
 * (`volume`), how hard it is to rank for (`difficulty`), its place in search results (`position`), searches ranked for
 * (`keywords`) and estimated visitors from Google (`traffic`). Never money: no rule reads a cost, and none is handed.
 */

/** Google's first page. */
const PAGE_ONE = 10;
/** The least share of a list's searches one keyword must hold to be worth saying. */
const SHARE_LEAST = 0.2;
/** Rows a rule needs to speak of an average. */
const ROWS_LEAST = 3;

const num = (value: unknown): number | null => (isNumber(value) ? value : null);
const text = (value: unknown): string | null => (typeof value === "string" && value.trim() ? value.trim() : null);

/** A figure's unit, as the panel formats it: a place or a score keeps its tenth, a count is whole. */
function unitOf(measure: string): FindingFact["unit"] {
  const kind = MEASURES[measure]?.kind;
  return kind === "percent" ? "percent" : kind === "place" || kind === "score" ? "score" : "count";
}
const shown = (measure: string, value: number) => (unitOf(measure) === "count" ? Math.round(value) : round1(value));
const words = (measure: string) => MEASURES[measure]?.words ?? measure;

/**
 * One figure set beside the list's average ("rowApart": "ai agency: 26 how hard it is to rank for. The average is 40").
 * Beside another's, named, it is Visibility's `vsBeside` ("acme-agency.test: place 27 in search results. rival.example: place 2").
 */
function apart(list: string, name: string, measure: string, value: number, mean: number, score: number): OwnFound {
  const kind = value >= mean ? "rowAbove" : "rowBelow";
  return {
    id: `${kind}:${list}:${measure}:${name}`, kind, list, score,
    params: { name, measure, value: shown(measure, value), mean: shown(measure, mean), ...(MEASURES[measure]?.lessIsBetter ? { lessIsBetter: 1 } : {}) },
    facts: [
      { key: "value", value: shown(measure, value), unit: unitOf(measure), label: `${name}: ${words(measure)}` },
      { key: "mean", value: shown(measure, mean), unit: unitOf(measure), label: `the average: ${words(measure)}` },
    ],
  };
}

/**
 * The best chance in a list: of the keywords easier to rank for than the list's average, the most searched. Null where
 * none is easier, or none of those is searched.
 */
function bestChance(rows: readonly Row[], meanDifficulty: number): Row | null {
  return rows
    .filter((row) => text(row.name) && num(row.difficulty) !== null && num(row.difficulty)! < meanDifficulty && (num(row.volume) ?? 0) > 0)
    .sort((left, right) => num(right.volume)! - num(left.volume)!)[0] ?? null;
}
const offPageOne = (row: Row) => row.notInTop100 === true || num(row.position) === null || num(row.position)! > PAGE_ONE;

/**
 * A list of keywords (Look up's newest, Past lookups, a research list): the keyword holding most of its searches, the best
 * chance off Google's first page against the list's average difficulty, and the website's best position against its average.
 */
function keywordListFindings(data: Row): OwnFound[] {
  const rows = rowsOf(data);
  const found: OwnFound[] = [];
  const total = num(data.totalVolume) ?? rows.reduce((sum, row) => sum + (num(row.volume) ?? 0), 0);
  const searched = rows.filter((row) => text(row.name) && num(row.volume) !== null).sort((left, right) => num(right.volume)! - num(left.volume)!);
  const top = searched[0];
  if (top && searched.length >= 2 && total > 0 && num(top.volume)! / total >= SHARE_LEAST) {
    found.push(partOf("searches", text(top.name)!, "volume", num(top.volume)!, total, 1 + num(top.volume)! / total));
  }
  // The best chance a website measured isn't on Google's first page for: easier to rank for than the list's average.
  const meanDifficulty = num(data.averageDifficulty);
  const measured = rows.filter((row) => (text(row.website) !== null || data.website !== undefined) && offPageOne(row));
  const chance = meanDifficulty !== null && rows.length >= ROWS_LEAST ? bestChance(measured, meanDifficulty) : null;
  if (chance && meanDifficulty !== null) found.push(apart("chance", text(chance.name)!, "difficulty", num(chance.difficulty)!, meanDifficulty, 1.2));
  // Where the website does best, against its average position over every keyword it has one for.
  const meanPosition = num(data.averagePosition);
  const placed = rows.filter((row) => text(row.name) && num(row.position) !== null).sort((left, right) => num(left.position)! - num(right.position)!);
  if (placed[0] && placed.length >= 2 && meanPosition !== null && num(placed[0].position)! < meanPosition) {
    found.push(apart("position", text(placed[0].name)!, "position", num(placed[0].position)!, meanPosition, 1));
  }
  return found.sort((left, right) => right.score - left.score);
}

/**
 * A keyword's own page: the website against the competitor nearest above it on Google (or the best placed, when the
 * website leads them all), the busiest of its last 12 months against their average, and the top result's share of the
 * estimated visitors Google's top five get.
 */
function keywordFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const website = text(data.website);
  const position = num(data.position);
  const rivals = rowsOf(data.competitors).filter((row) => text(row.name) && text(row.name) !== website && num(row.position) !== null);
  if (website && position !== null && rivals.length > 0) {
    const above = rivals.filter((row) => num(row.position)! < position).sort((left, right) => num(right.position)! - num(left.position)!)[0];
    const best = [...rivals].sort((left, right) => num(left.position)! - num(right.position)!)[0];
    const other = above ?? best;
    found.push(vsBeside("competitors", website, "position", position, num(other.position)!, text(other.name)!, 2));
  }
  const months = rowsOf(data.months).filter((row) => text(row.month) && num(row.volume) !== null);
  if (months.length >= 6) {
    const mean = months.reduce((sum, row) => sum + num(row.volume)!, 0) / months.length;
    const busiest = [...months].sort((left, right) => num(right.volume)! - num(left.volume)!)[0];
    if (mean > 0 && num(busiest.volume)! >= mean * 1.1) found.push(apart("months", text(busiest.month)!, "volume", num(busiest.volume)!, mean, 1 + Math.min(1, num(busiest.volume)! / mean - 1)));
  }
  const top = rowsOf(data.top).filter((row) => text(row.name) && num(row.traffic) !== null);
  const visitors = top.reduce((sum, row) => sum + num(row.traffic)!, 0);
  const first = [...top].sort((left, right) => num(right.traffic)! - num(left.traffic)!)[0];
  if (first && top.length >= ROWS_LEAST && visitors > 0 && num(first.traffic)! > 0) {
    found.push(partWithFacts("top", text(first.name)!, "traffic", num(first.traffic)!, visitors, 0.9, { of: "the estimated visitors from Google that Google's top five get" }));
  }
  return found.sort((left, right) => right.score - left.score);
}

/** Competitors: the competitor ranking for most keywords, and the one ranking for fewest, against the group's average. */
function competitorsFindings(data: Row): OwnFound[] {
  const rows = rowsOf(data).filter((row) => text(row.name) && num(row.keywords) !== null);
  if (rows.length < 2) return [];
  const mean = rows.reduce((sum, row) => sum + num(row.keywords)!, 0) / rows.length;
  const sorted = [...rows].sort((left, right) => num(right.keywords)! - num(left.keywords)!);
  const found: OwnFound[] = [];
  const most = sorted[0];
  const fewest = sorted[sorted.length - 1];
  if (mean > 0 && num(most.keywords)! > mean) found.push(apart("keywords", text(most.name)!, "keywords", num(most.keywords)!, mean, 1.5));
  if (mean > 0 && rows.length >= ROWS_LEAST && num(fewest.keywords)! < mean) found.push(apart("keywords", text(fewest.name)!, "keywords", num(fewest.keywords)!, mean, 1));
  return found;
}

/**
 * A competitor's content gap: the keyword bringing it most of the gap's estimated visitors, the most searched keyword
 * against the gap's average, and the best chance in it against the gap's average keyword difficulty.
 */
function competitorFindings(data: Row): OwnFound[] {
  const rows = rowsOf(data).filter((row) => text(row.name));
  const found: OwnFound[] = [];
  const gapTraffic = num(data.gapTraffic);
  const busiest = rows.filter((row) => num(row.traffic) !== null).sort((left, right) => num(right.traffic)! - num(left.traffic)!)[0];
  if (busiest && gapTraffic !== null && gapTraffic > 0 && num(busiest.traffic)! > 0) {
    found.push(partWithFacts("traffic", text(busiest.name)!, "traffic", num(busiest.traffic)!, gapTraffic, 1.5, { of: "the estimated visitors from Google its content gap brings it" }));
  }
  // Over the rows the table shows: every keyword in the gap, or those left by a search or a filter.
  const counted = num(data.shown) ?? num(data.contentGap);
  const meanVolume = num(data.totalVolume) !== null && counted ? num(data.totalVolume)! / counted : null;
  const searched = rows.filter((row) => num(row.volume) !== null).sort((left, right) => num(right.volume)! - num(left.volume)!)[0];
  if (searched && meanVolume !== null && meanVolume > 0 && num(searched.volume)! > meanVolume * 1.5) {
    found.push(apart("volume", text(searched.name)!, "volume", num(searched.volume)!, meanVolume, 1.2));
  }
  const meanDifficulty = num(data.averageDifficulty);
  const chance = meanDifficulty !== null ? bestChance(rows, meanDifficulty) : null;
  if (chance && meanDifficulty !== null) found.push(apart("chance", text(chance.name)!, "difficulty", num(chance.difficulty)!, meanDifficulty, 1));
  return found.sort((left, right) => right.score - left.score);
}

/** Research lists: the list holding most of every list's searches. */
function listsFindings(data: Row): OwnFound[] {
  const rows = rowsOf(data).filter((row) => text(row.name) && num(row.volume) !== null);
  const total = rows.reduce((sum, row) => sum + num(row.volume)!, 0);
  const top = [...rows].sort((left, right) => num(right.volume)! - num(left.volume)!)[0];
  if (!top || rows.length < 2 || total <= 0 || num(top.volume)! / total < SHARE_LEAST) return [];
  return [partOf("searches", text(top.name)!, "volume", num(top.volume)!, total, 1 + num(top.volume)! / total)];
}

/** Keyword research's pages, by their keys in the eye's screen list: only their own rules speak. */
export const KEYWORD_RESEARCH_OWN: Readonly<Record<string, { general: boolean; find: (data: Row) => OwnFound[] }>> = {
  [RESEARCH_EYES.lookUp]: { general: false, find: (data) => (isRow(data) ? keywordListFindings(data) : []) },
  [RESEARCH_EYES.past]: { general: false, find: (data) => (isRow(data) ? keywordListFindings(data) : []) },
  [RESEARCH_EYES.keyword]: { general: false, find: (data) => (isRow(data) ? keywordFindings(data) : []) },
  [RESEARCH_EYES.competitors]: { general: false, find: (data) => (isRow(data) ? competitorsFindings(data) : []) },
  [RESEARCH_EYES.competitor]: { general: false, find: (data) => (isRow(data) ? competitorFindings(data) : []) },
  [RESEARCH_EYES.lists]: { general: false, find: (data) => (isRow(data) ? listsFindings(data) : []) },
  [RESEARCH_EYES.list]: { general: false, find: (data) => (isRow(data) ? keywordListFindings(data) : []) },
};
