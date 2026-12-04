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

/** A whole figure that moved, said by its own words ("Up to 38,666 visits from Google, from 37,830 before"). */
export function wholeFrom(list: string, measure: string, now: number, then: number, score: number, span: string): OwnFound {
  const kind = now >= then ? "wholeUp" : "wholeDown";
  const words = measureWords(measure);
  const unit = unitOf(measure);
  return {
    id: `${kind}:${list}:${measure}`, kind, list, score,
    params: { measure, now: shown(measure, now), before: shown(measure, then), change: round1(changeOf(now, then) * 100) },
    facts: [
      { key: "now", value: shown(measure, now), unit, label: `${words}, this span` },
      { key: "before", value: shown(measure, then), unit, label: `${words}, ${span}` },
    ],
  };
}
