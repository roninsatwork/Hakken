import type { FindingFact } from "../findings";
import { isNumber, isRow, named, partWithFacts, rowsOf, type OwnFound, type Row } from "./shared";
import { vsBeside, vsPlace } from "./visibilityMarket";

// ===========================================================================================================================
// One square of Position bands' grid (visibility-16-eyes, 22 November 2026; Anthony: "Yes, build them"). It shows the
// newest check whatever the dates, and sets its searches against the band they moved into and each band against every
// search ranked for. Your pages' rules went with the page on 30 November 2026. What the screen hands its eye is built in
// `eyeData/visibilityKeywords.ts`; every rule runs on every period in `visibilityRestPeriods.test.ts`.
// ===========================================================================================================================

const partOf = (data: Row, name: string): Row => (isRow(data[name]) ? (data[name] as Row) : {});
const numberIn = (row: Row | undefined, field: string): number | null => (row && isNumber(row[field]) ? (row[field] as number) : null);
const mostFirst = (rows: readonly Row[], field: string) => rows.filter((row) => named(row) && isNumber(row[field])).sort((left, right) => (right[field] as number) - (left[field] as number));

// ---------------------------------------------------------------------------------------------------------------------------
// One square of Position bands (`keywords/bands/moved`).
// ---------------------------------------------------------------------------------------------------------------------------

/**
 * The searches that made the move, of every search now in the band they moved into, with how often they're searched
 * (the headline); the biggest climb or drop among them; the most searched of them; each new search's place; and how many
 * searches each of the two bands holds now, of every search ranked for.
 */
function bandSquareFindings(data: Row): OwnFound[] {
  const square = partOf(data, "square");
  const name = named(square);
  const moved = numberIn(square, "moved");
  if (!name || moved === null || moved === 0) return [];
  const found: OwnFound[] = [];
  const rows = rowsOf(data.moved).filter((row) => named(row) && isNumber(row.now));
  const bands = partOf(data, "bandsNow");
  const into = partOf(bands, "to");
  const from = partOf(bands, "from");
  const ranked = numberIn(bands, "ranked");
  const volume = numberIn(square, "volume") ?? 0;
  const volumeFact: FindingFact[] = volume > 0 ? [{ key: "volume", value: volume, unit: "count", label: `${name}: monthly searches, together` }] : [];
  const intoNow = numberIn(into, "searches");
  // The square beside the band it moved into: "From 11–20 to 21–50: 2 searches. 21–50: 180", each set named on screen.
  if (intoNow !== null && intoNow > 0 && named(into)) {
    const one = vsBeside("square", name, "searches", moved, intoNow, named(into)!, 2);
    found.push({ ...one, facts: [...one.facts, ...volumeFact] });
  }
  // The biggest move among them by the places it moved: a climb where they climbed, a drop where they dropped.
  const biggest = rows.filter((row) => isNumber(row.was)).sort((left, right) => Math.abs((right.now as number) - (right.was as number)) - Math.abs((left.now as number) - (left.was as number)))[0];
  if (biggest) found.push(vsPlace("move", named(biggest)!, biggest.now as number, biggest.was as number, 1.5 + Math.min(0.3, Math.abs((biggest.now as number) - (biggest.was as number)) / 30)));
  const searched = mostFirst(rows, "volume");
  if (searched.length >= 2 && volume > 0 && named(searched[0]) !== named(biggest ?? {})) {
    const top = searched[0];
    found.push(partWithFacts("busiest", named(top)!, "movedVolume", top.volume as number, volume, 1.3, {
      of: `the monthly searches of the ${rows.length} searches that moved`,
      extra: [{ key: "now", value: top.now as number, unit: "score", label: `${named(top)}: place on Google now` }, ...(isNumber(top.was) ? [{ key: "was", value: top.was as number, unit: "score" as const, label: `${named(top)}: place on Google at the check before` }] : [])],
    }));
  }
  // A search new to the band list has no place before to climb from: its place now and how often it's searched.
  const fresh = mostFirst(rows.filter((row) => !isNumber(row.was)), "volume")[0];
  if (fresh && volume > 0) found.push(partWithFacts("fresh", named(fresh)!, "movedVolume", fresh.volume as number, volume, 1.2, { of: `the monthly searches of the ${rows.length} searches that moved`, extra: [{ key: "now", value: fresh.now as number, unit: "score", label: `${named(fresh)}: place on Google now, new at this check` }] }));
  if (ranked !== null && ranked > 0) {
    const fromNow = numberIn(from, "searches");
    if (fromNow !== null && named(from)) found.push(partWithFacts("fromBand", named(from)!, "keywords", fromNow, ranked, 1.1, { of: "every search ranked for" }));
    if (intoNow !== null && named(into)) found.push(partWithFacts("toBand", named(into)!, "keywords", intoNow, ranked, 1, { of: "every search ranked for" }));
  }
  return found;
}

/** Joined into `VISIBILITY_OWN` (`own/visibility.ts`). */
export const VISIBILITY_BANDS_AND_PAGES_OWN: Readonly<Record<string, { general: boolean; find: (data: Row) => OwnFound[] }>> = {
  "visibility.keywordsBandsMoved": { general: false, find: bandSquareFindings },
};
