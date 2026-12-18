import { isNumber, isRow, partWithFacts, type OwnFound, type Row } from "./shared";
import { beside, nameIn, namesOf, perHundred } from "./googleAnalyticsShared";

/** Fewer visits than this make a rate too small to trust: ten, as on a group of visitors' page. */
const RATE_FROM = 10;

/**
 * One source of a page's visits (18 December 2026), from `pageSourceEyeData`: its share of the visits that started on the page and of
 * the conversions they made, said whatever their size; then its pages a visit, how often people read to the bottom, how many had been
 * before and its conversions for every 100 visits, each beside the page's other sources together. The page holds no dates before,
 * so nothing here is ever said to have moved.
 */
export function pageSourceFindings(data: Row): OwnFound[] {
  const names = namesOf(data);
  const source = isRow(data.source) ? data.source : null;
  const every = isRow(data.everySource) ? data.everySource : null;
  if (!source || !every || !isNumber(source.visits) || !isNumber(every.visits) || source.visits <= 0) return [];
  const name = nameIn(names, "source", "This source");
  const others = nameIn(names, "others", "The page's other sources");
  const found: OwnFound[] = [partWithFacts("visits", name, "visits", source.visits, every.visits, 1.5, { of: nameIn(names, "allVisits", "Every visit that started here") })];
  if (isNumber(source.conversions) && isNumber(every.conversions) && every.conversions > 0) {
    found.push(partWithFacts("conversions", name, "conversions", source.conversions, every.conversions, 1.4, { of: nameIn(names, "allConversions", "Every conversion from visits that started here") }));
  }
  const rest = isRow(data.otherSources) ? data.otherSources : null;
  if (!rest || !isNumber(rest.visits) || source.visits < RATE_FROM || rest.visits < RATE_FROM) return found;
  // The further apart the two are, the higher it's said; two that are the same say nothing.
  const compare = (list: string, measure: string, value: unknown, mean: unknown, score: number) => {
    if (!isNumber(value) || !isNumber(mean) || Math.round(value * 10) === Math.round(mean * 10)) return;
    const apart = Math.abs(value - mean) / Math.max(value, mean);
    found.push(beside(list, name, measure, value, mean, score + apart / 2, others));
  };
  compare("converts", "conversionsPerHundred", isNumber(source.conversions) ? perHundred(source.conversions, source.visits) : null, isNumber(rest.conversions) ? perHundred(rest.conversions, rest.visits) : null, 0.9);
  compare("pages", "pagesAVisit", source.pagesAVisit, rest.pagesAVisit, 0.8);
  compare("back", "cameBackRatePercent", source.cameBackRatePercent, rest.cameBackRatePercent, 0.7);
  // A visit that reads two pages to the end counts twice, held at 100%: at the top there's no telling how far past it went.
  if (source.scrolledToBottomRatePercent !== 100 && rest.scrolledToBottomRatePercent !== 100) compare("read", "scrolledToBottomRatePercent", source.scrolledToBottomRatePercent, rest.scrolledToBottomRatePercent, 0.7);
  return found;
}
