import { MEASURES, measureWords } from "../measures";
import type { FindingFact } from "../findings";
import { round1, type OwnFound } from "./shared";

/**
 * A whole figure that moved, as a page's own rules say it: the client Dashboard's (`dashboard.ts`). Kept from Insights'
 * own rules when its pages went on 4 December 2026 (insights-removal-2026-12-04.md).
 */

export const changeOf = (now: number, then: number) => (now - then) / then;
export const unitOf = (measure: string): FindingFact["unit"] => (MEASURES[measure]?.kind === "percent" ? "percent" : MEASURES[measure]?.kind === "score" || MEASURES[measure]?.kind === "place" ? "score" : "count");
/** A figure as the panel shows it: a count whole, a rate or a score to its tenth. */
export const shown = (measure: string, value: number) => (unitOf(measure) === "count" ? Math.round(value) : round1(value));

/**
 * A whole figure in one month against the same month a year back, both named ("Up to 385 clicks in November 2026, from
 * 296 in November 2025"): Insights → Pages → a page's bars (16 December 2026).
 */
export function yearFrom(list: string, measure: string, now: number, then: number, score: number, months: { month: string; yearBack: string }): OwnFound {
  const found = wholeFrom(list, measure, now, then, score, months.yearBack);
  const words = measureWords(measure);
  return {
    ...found,
    params: { ...found.params, month: months.month, yearBack: months.yearBack },
    facts: [
      { key: "now", value: shown(measure, now), unit: unitOf(measure), label: `${words}, ${months.month}` },
      { key: "before", value: shown(measure, then), unit: unitOf(measure), label: `${words}, ${months.yearBack}` },
    ],
  };
}

/** A whole figure that moved, said by its own words ("Up to 38,666 visits from Google, from 37,830 before"). `span` and `nowSpan` name the two sets of dates to the writer: with only the first named, a press
 * said a rise was "in 1 to 18 November" that was December's (19 December 2026). */
export function wholeFrom(list: string, measure: string, now: number, then: number, score: number, span: string, nowSpan = "this span"): OwnFound {
  const kind = now >= then ? "wholeUp" : "wholeDown";
  const words = measureWords(measure);
  const unit = unitOf(measure);
  return {
    id: `${kind}:${list}:${measure}`, kind, list, score,
    params: { measure, now: shown(measure, now), before: shown(measure, then), change: round1(changeOf(now, then) * 100) },
    facts: [
      { key: "now", value: shown(measure, now), unit, label: `${words}, ${nowSpan}` },
      { key: "before", value: shown(measure, then), unit, label: `${words}, ${span}` },
    ],
  };
}
