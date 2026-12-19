import type { FindingFact } from "../findings";
import { ratesPer100 } from "./searchConsoleShared";
import { isNumber, isRow, moved, named, partWithFacts, rowsOf, type OwnFound, type Row } from "./shared";
import { changeOf, wholeFrom } from "./wholeMoved";

/**
 * Insights → Freshness's own findings (sitemap-and-freshness-plan-2026-12-18.md, step 8), read from what the page hands its
 * eye (`eyeData/freshness.ts`): how much of the website nobody has changed in a year, what share of Google's impressions and
 * clicks still lands there, whether those clicks went up or down, the old pages shown most, the one that lost most, how
 * often old pages are clicked beside the rest, and the dates that can't be trusted. No database here.
 */

/** Old pages named one by one: as many as the eye reads the words of. */
const OLD_NAMED = 3;
/** Clicks old pages must have, now or before, before their move is worth saying. */
const OLD_CLICKS_LEAST = 5;
/** The least a move is, as a fraction: under it the figure held. */
const OLD_MOVE_LEAST = 0.05;
/** Impressions on each side before how often old pages are clicked is set beside the rest. */
const RATE_SHOWN_LEAST = 500;
/** A click rate this far from the rest's is worth saying. */
const RATE_APART = 0.2;
/** Clicks one old page must lose to be named for it. */
const LOST_LEAST = 3;

const OLD = "Pages over a year old";
const num = (value: unknown): number | null => (isNumber(value) ? value : null);
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const share = (part: number, whole: number) => (whole > 0 ? part / whole : 0);

export function freshnessFindings(data: Row): OwnFound[] {
  const dated = num(data.pagesWithADate);
  const old = num(data.oldPages);
  if (dated === null || dated === 0 || old === null) return [];
  const found: Array<OwnFound | null> = [];
  const part = (list: string, name: string, measure: string, value: number | null, whole: number | null, score: number, of: string, extra: FindingFact[] = []) =>
    (value !== null && whole !== null && value > 0 && whole > 0 ? partWithFacts(list, name, measure, value, whole, score, { of, extra }) : null);
  const ofDated = `the ${dated} pages with a date`;
  // The page's headline: how much of the website nobody has touched in a year.
  found.push(part("ages", OLD, "pageCount", old, dated, 2 + share(old, dated), ofDated));
  found.push(part("lately", "Pages changed in the last 3 months", "pageCount", num(data.changedLately), dated, 0.9, ofDated));

  const google = isRow(data.google) ? data.google : null;
  if (google) {
    const [clicks, shown, oldClicks, oldShown, before] = [num(google.clicks), num(google.impressions), num(google.oldClicks), num(google.oldImpressions), num(google.oldClicksBefore)];
    const dates = text(data.dates);
    found.push(part("shown", OLD, "impressions", oldShown, shown, 1.8 + share(oldShown ?? 0, shown ?? 0), `the times Google showed your pages in ${dates}`));
    found.push(part("clicked", OLD, "clicks", oldClicks, clicks, 1.5 + share(oldClicks ?? 0, clicks ?? 0), `your clicks from Google in ${dates}`));
    if (oldClicks !== null && before !== null && before > 0 && Math.max(oldClicks, before) >= OLD_CLICKS_LEAST && Math.abs(changeOf(oldClicks, before)) >= OLD_MOVE_LEAST) {
      const change = changeOf(oldClicks, before);
      // A fall leads: it's what the page is for. A rise is news too, a little behind.
      found.push(wholeFrom("oldClicks", "oldPageClicks", oldClicks, before, (change < 0 ? 2.4 : 1.9) + Math.min(0.5, Math.abs(change) / 2), text(data.datesBefore) || "the dates before", dates));
    }
    const [oldLong, longBefore, long] = [num(google.oldLongTail), num(google.oldLongTailBefore), num(google.longTail)];
    if (oldLong !== null && longBefore !== null && longBefore > 0 && Math.max(oldLong, longBefore) >= OLD_CLICKS_LEAST && Math.abs(changeOf(oldLong, longBefore)) >= OLD_MOVE_LEAST) {
      found.push(wholeFrom("oldLongTail", "oldLongTailClicks", oldLong, longBefore, (oldLong < longBefore ? 2 : 1.5) + Math.min(0.5, Math.abs(changeOf(oldLong, longBefore)) / 2), text(data.datesBefore) || "the dates before", dates));
    } else {
      found.push(part("oldLongTail", OLD, "longTailClicks", oldLong, long, 1.2 + share(oldLong ?? 0, long ?? 0), "your clicks from searches of 5 words or more"));
    }
    // How often an old page is clicked when Google shows it, beside every other page.
    if (clicks !== null && shown !== null && oldClicks !== null && oldShown !== null) {
      const [restClicks, restShown] = [clicks - oldClicks, shown - oldShown];
      if (oldShown >= RATE_SHOWN_LEAST && restShown >= RATE_SHOWN_LEAST && restClicks > 0) {
        const apart = Math.abs(oldClicks / oldShown - restClicks / restShown) / (restClicks / restShown);
        if (apart >= RATE_APART) found.push(ratesPer100("rates", OLD, oldClicks, oldShown, restClicks, restShown, 1.6 + Math.min(0.4, apart / 4), "Your other pages"));
      }
    }
    // The old pages people still see most: what each has had, and how long since anyone changed it.
    rowsOf(data.oldPagesShownMost).slice(0, OLD_NAMED).forEach((row, at) => {
      const name = named(row);
      if (!name) return;
      const months = num(row.monthsUnchanged);
      found.push(part("oldPages", name, "impressions", num(row.impressions), oldShown, 2.2 - at * 0.35, "the times Google showed your pages over a year old", [
        { key: "clicks", value: num(row.clicks) ?? 0, unit: "count", label: `${name}: clicks in ${dates}` },
        ...(months !== null ? [{ key: "monthsUnchanged", value: months, unit: "count" as const, label: `${name}: whole months since it last changed` }] : []),
      ]));
    });
    const lost = rowsOf(data.oldPagesThatLostClicks)[0];
    const [lostNow, lostBefore] = [num(lost?.clicks), num(lost?.clicksBefore)];
    if (lost && named(lost) && lostNow !== null && lostBefore !== null && lostBefore - lostNow >= LOST_LEAST) {
      found.push(moved("oldPagesLost", named(lost)!, "clicks", lostNow, lostBefore, 1.9));
    }
  }

  const shared = isRow(data.sharedDates) ? data.sharedDates : null;
  if (shared) found.push(part("shared", `Pages that share just ${num(shared.days) === 1 ? "one date" : "a few dates"}, so theirs says little`, "pageCount", num(shared.pageCount), dated, 1.4 + share(num(shared.pageCount) ?? 0, dated) / 2, ofDated));
  const none = isRow(data.noDate) ? data.noDate : null;
  if (none) {
    const clicked = num(none.clicks);
    const all = google ? num(google.clicks) : null;
    if (clicked && all) found.push(part("noDate", "Pages with no date", "clicks", clicked, all, 1.1 + share(clicked, all), `your clicks from Google in ${text(data.dates)}`));
    else found.push(part("noDate", "Pages with no date", "pageCount", num(none.pageCount), dated + (num(none.pageCount) ?? 0), 0.8, "all your pages"));
  }
  return found.filter((one): one is OwnFound => one !== null).sort((left, right) => right.score - left.score);
}
