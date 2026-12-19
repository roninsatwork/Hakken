import type { Finding, FindingFact } from "../findings";
import { MEASURES, measureWords } from "../measures";

/**
 * The helpers every section's own rules share (`own/<section>.ts`, registered in `pageOwnFindings.ts`).
 *
 * A page's own findings (Anthony, 2026-11-03: "every page we touch needs its own finding i have asked this more than
 * once across all pages"; visits-redo-plan-2026-11-03.md, step 2): rules written for one screen's figures, as the
 * Conversions screens have theirs (`findings.ts`), because the general rules (`pageFindings.ts`) speak only when a total
 * moves by a sixth or one row holds two-fifths of a list — on Visits in October 2026 they found only that Chrome is the
 * busiest browser. Each rule reads the figures the page hands its eye (`pageData.ts`), compares each figure with
 * something, and is scored against the others. A page listed here with `general: false` says only its own; one with
 * `general: true` keeps the general rules' too (Products' products selling more and less). No database here.
 */

export type OwnFound = Omit<Finding, "facts"> & { facts: FindingFact[]; list: string };
export type Row = Record<string, unknown>;

export const isNumber = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);
export const isRow = (value: unknown): value is Row => Boolean(value) && typeof value === "object" && !Array.isArray(value);
export const rowsOf = (value: unknown): Row[] => (Array.isArray(value) ? value.filter(isRow) : isRow(value) && Array.isArray(value.rows) ? value.rows.filter(isRow) : []);
export const round1 = (value: number) => Math.round(value * 10) / 10;
export const named = (row: Row) => (typeof row.name === "string" && row.name.trim() ? row.name.trim() : null);

/**
 * How a measure's figure is shown: a share with its "%", a rate such as pages a visit with its decimal, the rest as whole
 * numbers. Every move was handed over as a count, so 1.4 pages a visit read "1 pages a visit" (19 December 2026).
 */
const unitOf = (measure: string): FindingFact["unit"] => {
  const kind = MEASURES[measure]?.kind;
  return kind === "percent" ? "percent" : kind === "score" || kind === "place" ? "score" : "count";
};

/**
 * A move between the span before and now: its change as a fraction, and the facts that say it. Hand it a rate as worked out,
 * never rounded: 1.45 pages a visit against 1.06 is up 36.2%, and rounded first it was said as 27.3% (19 December 2026).
 */
export function moved(list: string, name: string, measure: string, now: number, before: number, score: number, other?: { name: string; change: number }): OwnFound {
  const change = (now - before) / before;
  const kind = change >= 0 ? "movedUp" : "movedDown";
  const words = measureWords(measure);
  const unit = unitOf(measure);
  const [nowSaid, beforeSaid] = unit === "count" ? [now, before] : [round1(now), round1(before)];
  return {
    id: `${kind}:${list}:${measure}:${name}`, kind, list, score,
    params: {
      name, measure, now: nowSaid, before: beforeSaid, change: round1(Math.abs(change) * 100),
      ...(other ? { other: other.name, otherChange: round1(Math.abs(other.change) * 100), otherWay: other.change >= 0 ? "up" : "down" } : {}),
    },
    facts: [
      { key: "now", value: nowSaid, unit, label: `${name}: ${words}, this span` },
      { key: "before", value: beforeSaid, unit, label: `${name}: ${words}, the span before` },
      // The size of the change, its way in the words ("fell 7.5%"): a signed figure read "fell -7.5%" (2026-11-03).
      { key: "change", value: round1(Math.abs(change) * 100), unit: "percent", label: `${name}: how much ${words} ${change >= 0 ? "rose" : "fell"}` },
    ],
  };
}

/** A percentage set against another's: another group's (`other`), or the whole website's. */
export function apartFrom(list: string, name: string, measure: string, value: number, mean: number, score: number, other: string | null): OwnFound {
  const kind = value > mean ? "rowAbove" : "rowBelow";
  const words = measureWords(measure);
  return {
    id: `${kind}:${list}:${measure}:${name}`, kind, list, score,
    params: { name, measure, value: round1(value), mean: round1(mean), against: other === null ? "website" : "other", ...(other !== null ? { other } : {}), lessIsBetter: 1 },
    facts: [
      { key: "value", value: round1(value), unit: "percent", label: `${name}: ${words}` },
      { key: "mean", value: round1(mean), unit: "percent", label: `${other ?? "the whole website"}: ${words}` },
    ],
  };
}

/** A part of a whole worth knowing: "products never bought: 37.6% of all the products added". */
export function partOf(list: string, name: string, measure: string, value: number, whole: number, score: number): OwnFound {
  const share = round1((value / whole) * 100);
  return {
    id: `holdsMost:${list}:${measure}:${name}`, kind: "holdsMost", list, score,
    params: { name, measure, share, value },
    facts: [
      { key: "value", value, unit: "count", label: `${name}: ${measureWords(measure)}` },
      { key: "share", value: share, unit: "percent", label: `${name}'s share of all the ${measureWords(measure)}` },
    ],
  };
}

/** The first of each list, in the order given, up to `most`: so one list's groups never fill the page's findings. */
export function firstOfEachList<T extends { list: string }>(ranked: readonly T[], most: number): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const one of ranked) {
    if (seen.has(one.list)) continue;
    seen.add(one.list);
    out.push(one);
    if (out.length >= most) break;
  }
  return out;
}

/**
 * A part of a whole with more facts beside it (visibility-16-eyes, 22 November 2026): "mei.org.uk: 28% of all your links",
 * with its domain rank. `of` says what the whole is where it isn't all of the figure ("the 50 links listed"), so a share of
 * a screen's first page is never read as a share of everything. A share under 1% keeps two decimals: one broken link of
 * 6,972 is 0.01%, never 0%.
 */
export function partWithFacts(list: string, name: string, measure: string, value: number, whole: number, score: number, options: { extra?: FindingFact[]; of?: string } = {}): OwnFound {
  const raw = whole > 0 ? (value / whole) * 100 : 0;
  const share = raw > 0 && raw < 1 ? Math.round(raw * 100) / 100 : round1(raw);
  const words = measureWords(measure);
  return {
    id: `holdsMost:${list}:${measure}:${name}`, kind: "holdsMost", list, score,
    // Out of a part (`of`), the panel says "4 of the 50 links", never "of all the links" (its `holdsMostOf`).
    params: { name, measure, share, value, ...(options.of ? { outOf: whole, of: options.of } : {}) },
    facts: [
      { key: "value", value, unit: "count", label: `${name}: ${words}` },
      { key: "whole", value: whole, unit: "count", label: options.of ? `${options.of}: ${words}` : `all the ${words}` },
      { key: "share", value: share, unit: "percent", label: `${name}'s share of ${options.of ?? `all the ${words}`}` },
      ...(options.extra ?? []),
    ],
  };
}

/** A group's finding naming a few of its rows beside it (`other`, up to three), so the writer's brief keeps them (`findingNames`). */
export function withRowNames(found: OwnFound, names: readonly string[]): OwnFound {
  return names.length > 0 ? { ...found, params: { ...found.params, other: names.slice(0, 3).join(", ") } } : found;
}
