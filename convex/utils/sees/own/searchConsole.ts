import type { FindingFact } from "../findings";
import { isNumber, isRow, moved, named, partOf, round1, rowsOf, type OwnFound, type Row } from "./shared";
import { FAIR_BEFORE, LEAST_CHANGE, RATE_UNDER, SHOWN_LEAST, SPLIT_SHARE_LEAST, WEBSITE_PLACES_MOVED, against, apartWhole, changeOf, fairBefore, namesOf, newAgainstLost, placeAgainst, ratesApart, ratesPer100, shareMoved, smallRates, text, wordsOf, type Words } from "./searchConsoleShared";
import { pagesFindings } from "./searchConsolePages";
import { placesFindings } from "./searchConsolePlaces";
import { indexingFindings, reasonFindings } from "./searchConsoleIndexing";
import { demandFindings } from "./searchConsoleDemand";
import { trackedFindings } from "./searchConsoleTracked";
import { lowCtrFindings } from "./searchConsoleLowCtr";
import { cannibalisationFindings } from "./searchConsoleCannibalisation";
import { looksFindings } from "./searchConsoleLooks";
import { NEW_LOST_EYE_NEWEST } from "../../searchConsoleViews";

/**
 * Search Console's pages with rules of their own (ask-hakken-every-chart-page-plan-2026-11-03.md, section 6; Anthony,
 * 2026-11-03: "every page we touch needs its own finding … i have asked this more than once across all pages"). Each
 * rule reads the figures its page hands the eye (`SearchConsoleSees`: the page's own reads, with the names the page
 * says things by in `words` and `names`, in the reader's language) and sets each figure against something: the span
 * before, the rest of the website, another group, another place on Google. They pick the biggest things for whatever
 * dates are chosen; a bar only keeps out what is too small to trust. `searchConsolePeriods.test.ts` holds them to every
 * period the date menu offers on More Handles' own figures.
 *
 * Positions are places, lower the better (`placeOnGoogle`): the panel's arrow follows the number and its colour turns
 * round. A click rate under 2% is said as clicks for every 1,000 times shown, as the panel keeps one decimal and 0.85%
 * against 0.92% would read "0.9% against 0.9%" (morehandles.co.uk's, October 2026).
 *
 * A span before far smaller than the span itself is no span before (`fairBefore`): morehandles.co.uk's connection said
 * its days began on 11 June 2025, while its first day held was 23 April 2026, so Last 6 months set 184 days against 9
 * and every figure read as up 1,800% (checked 2026-11-03). Where the dates have no fair span before, the rules set the
 * newest weeks against the weeks before them inside the dates, or groups against each other.
 */

// ---------------------------------------------------------------------------
// Shared to the section
// ---------------------------------------------------------------------------

/** Figures a day over the newest `days` days of a daily list, against the same number of days before them inside it. */
function newestAgainstEarlier(days: Row[], field: string, span: number): { now: number; before: number } | null {
  const held = days.filter((day) => typeof day.day === "string" && isNumber(day[field])).sort((left, right) => String(left.day).localeCompare(String(right.day)));
  if (held.length < span * 2) return null;
  const sum = (rows: Row[]) => rows.reduce((total, row) => total + (row[field] as number), 0);
  return { now: sum(held.slice(-span)) / span, before: sum(held.slice(-span * 2, -span)) / span };
}

/** A position over some days, weighted by times shown as Google's own. */
function positionOver(days: Row[]): number | null {
  const shown = days.reduce((sum, day) => sum + (isNumber(day.impressions) ? day.impressions : 0), 0);
  if (shown <= 0) return null;
  return days.reduce((sum, day) => sum + (isNumber(day.impressions) && isNumber(day.position) ? day.impressions * day.position : 0), 0) / shown;
}

/** Weekends against weekdays, a day's clicks, where every point is a day: four weekend days and ten weekdays at least. */
function weekendsOf(list: string, days: Row[], words: Words, score: number): OwnFound | null {
  const sums = { weekend: { days: 0, clicks: 0 }, weekday: { days: 0, clicks: 0 } };
  for (const day of days) {
    if (typeof day.day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day.day) || !isNumber(day.clicks)) continue;
    const weekday = new Date(`${day.day}T12:00:00Z`).getUTCDay();
    const part = weekday === 0 || weekday === 6 ? sums.weekend : sums.weekday;
    part.days += 1;
    part.clicks += day.clicks;
  }
  if (sums.weekend.days < 4 || sums.weekday.days < 10) return null;
  const weekend = sums.weekend.clicks / sums.weekend.days;
  const weekday = sums.weekday.clicks / sums.weekday.days;
  if (weekday <= 0 || Math.abs(weekend / weekday - 1) < 0.15 || !apartWhole(weekend, weekday)) return null;
  return against(list, text(words, "weekends", "At weekends"), "clicksADay", Math.round(weekend), Math.round(weekday), score + Math.min(0.4, Math.abs(weekend / weekday - 1)), text(words, "weekdays", "On weekdays"));
}

/**
 * The period's clicks, times shown, click rate and place against the span before — or, without a fair one, the newest
 * 28 days against the 28 before them, inside the dates. The headline (clicks) is always said where a span before is.
 */
function wholeFigures(list: string, totals: Row | null, previous: Row | null, days: Row[], words: Words, previousDays: number | null): OwnFound[] {
  const found: OwnFound[] = [];
  const website = text(words, "website", "The whole website");
  const beforeName = text(words, "before", "The span before");
  // A span before held for far fewer days than the span itself is a part of one (morehandles.co.uk, 2026-11-03).
  const partBefore = previousDays !== null && days.length > 0 && previousDays < days.length * FAIR_BEFORE * 2;
  if (totals && previous && !partBefore && fairBefore(totals.impressions as number, previous.impressions as number) && isNumber(totals.clicks) && isNumber(previous.clicks) && previous.clicks > 0) {
    const clicks = changeOf(totals.clicks, previous.clicks);
    found.push(moved(list, website, "clicks", totals.clicks, previous.clicks, 1.4 + Math.min(0.5, Math.abs(clicks))));
    const shown = changeOf(totals.impressions as number, previous.impressions as number);
    if (Math.abs(shown) >= LEAST_CHANGE || Math.sign(shown) !== Math.sign(clicks)) {
      found.push(moved(`${list}Shown`, website, "impressions", totals.impressions as number, previous.impressions as number, 1.0 + Math.min(0.5, Math.abs(shown - clicks) * 2), { name: text(words, "clicks", "Clicks"), change: clicks }));
    }
    const rate = ratesApart(`${list}Rate`, website, totals.clicks, totals.impressions as number, previous.clicks, previous.impressions as number, 0, beforeName, smallRates(totals.clicks, totals.impressions as number));
    const rateMove = Math.abs((rate.params.value as number) / Math.max(0.01, rate.params.mean as number) - 1);
    if (rateMove >= LEAST_CHANGE) found.push({ ...rate, score: 0.8 + Math.min(0.5, rateMove) });
    const place = placeAgainst(`${list}Place`, website, totals.position as number, previous.position as number, 0.8, beforeName, WEBSITE_PLACES_MOVED);
    if (place) found.push(place);
    // Where the dates are heading: their newest days against the same number before them, inside the dates.
    const span = days.length >= 56 ? 28 : days.length >= 14 ? 7 : 0;
    const heading = span > 0 ? newestAgainstEarlier(days, "clicks", span) : null;
    if (heading && heading.before > 0 && Math.abs(changeOf(heading.now, heading.before)) >= 0.05 && apartWhole(heading.now, heading.before)) {
      const [recent, earlier] = span === 28 ? [text(words, "recent", "The last 28 days"), text(words, "earlier", "The 28 days before")] : [text(words, "recent.7", "The last 7 days"), text(words, "before7", "The 7 days before")];
      found.push(against(`${list}Heading`, recent, "clicksADay", Math.round(heading.now), Math.round(heading.before), 0.7 + Math.min(0.4, Math.abs(changeOf(heading.now, heading.before))), earlier));
    }
    return found;
  }
  // No fair span before: the newest 28 days against the 28 before them, where the dates hold both.
  const recent = text(words, "recent", "The last 28 days");
  const earlier = text(words, "earlier", "The 28 days before");
  const clicks = newestAgainstEarlier(days, "clicks", 28);
  if (clicks && clicks.before > 0 && apartWhole(clicks.now, clicks.before)) found.push(against(`${list}Recent`, recent, "clicksADay", Math.round(clicks.now), Math.round(clicks.before), 1.1 + Math.min(0.5, Math.abs(changeOf(clicks.now, clicks.before))), earlier));
  const shown = newestAgainstEarlier(days, "impressions", 28);
  if (shown && shown.before > 0 && Math.abs(changeOf(shown.now, shown.before)) >= LEAST_CHANGE) {
    found.push(against(`${list}RecentShown`, recent, "impressionsADay", Math.round(shown.now), Math.round(shown.before), 0.9 + Math.min(0.5, Math.abs(changeOf(shown.now, shown.before))), earlier));
  }
  const sorted = days.filter((day) => typeof day.day === "string").sort((left, right) => String(left.day).localeCompare(String(right.day)));
  if (sorted.length >= 56) {
    const place = placeAgainst(`${list}RecentPlace`, recent, positionOver(sorted.slice(-28)), positionOver(sorted.slice(-56, -28)), 0.8, earlier);
    if (place) found.push(place);
  }
  return found;
}

// ---------------------------------------------------------------------------
// Performance (the section's overview)
// ---------------------------------------------------------------------------

function performanceFindings(data: Row): OwnFound[] {
  const words = wordsOf(data);
  const days = rowsOf(data.days);
  const totals = isRow(data.totals) ? data.totals : null;
  const previous = isRow(data.previous) ? data.previous : null;
  const previousDays = isNumber(data.previousDays) ? data.previousDays : null;
  const found = wholeFigures("whole", totals, previous, days, words, previousDays);
  const weekends = weekendsOf("weekends", days, words, 0.8);
  if (weekends) found.push(weekends);
  // Searches for the business's name against every other search, from the chart's days, where the chart holds every
  // day of the dates and of the span before (one built for fewer days, waiting on its rebuild, is never set beside these).
  const brand = isRow(data.brandDays) ? data.brandDays : null;
  const dates = isRow(data.dates) ? data.dates : null;
  const now = brand && isRow(brand.now) ? brand.now : null;
  const before = brand && isRow(brand.before) ? brand.before : null;
  if (now && before && dates && now.days === dates.days && before.days === dates.beforeDays) found.push(...brandMoves("brand", { now, before }, namesOf(data), 0.9));
  if (isRow(data.splits)) found.push(...splitFindings(data.splits, words, namesOf(data)));
  // The whole website's clicks lead the Overview on every date, whatever moved more. On 8 December 2026 Ronins' Last 2
  // weeks opened with times shown up 46.3% and clicks up 4.8% second; Anthony chose clicks at the top ("A").
  const clicks = found.find((one) => one.list === "whole");
  if (clicks) clicks.score = Math.max(clicks.score, ...found.filter((one) => one !== clicks).map((one) => one.score + 0.01));
  return found;
}

/** A Classification's clicks must move this much, and by this share of its clicks before, to be news. */
const CLASS_MOVED_LEAST = 10;
const CLASS_MOVED_SHARE = 0.1;

/**
 * Performance's charts (search-console-performance-way-3-plan-2026-11-17.md), as the page hands them
 * (`performanceSplits`): out of every 100 clicks, how many came from searches Google hides, against the span before; the
 * Classifications whose clicks rose and fell most; the Classification Google shows a lot but people click least, as the
 * bands show it; the device most clicks came on, and one clicked far less than the rest; and how much of the keywords'
 * impressions sit in the dots' group shown a lot but seldom clicked. Each span before only where it's fair: More
 * Handles' Last 6 months holds 23 days before against 184.
 */
function splitFindings(splits: Row, words: Words, names: Words): OwnFound[] {
  const found: OwnFound[] = [];
  const website = text(words, "website", "The whole website");

  const searches = isRow(splits.searches) ? splits.searches : null;
  if (searches && isNumber(searches.hidden) && isNumber(searches.all) && searches.all > 0 && searches.hidden > 0) {
    const name = text(names, "hidden", "Searches Google hides");
    const was = isRow(searches.before) ? searches.before : null;
    const share = (100 * searches.hidden) / searches.all;
    const shareBefore = was && isNumber(was.hidden) && fairBefore(searches.all, was.all as number) ? (100 * was.hidden) / (was.all as number) : null;
    if (shareBefore !== null && Math.abs(share - shareBefore) >= 2) found.push(shareMoved("hidden", name, "clicks", share, shareBefore, 0.9 + Math.min(0.4, Math.abs(share - shareBefore) / 20)));
    else found.push(partOf("hidden", name, "clicks", searches.hidden, searches.all, 0.75));
  }

  const classifications = isRow(splits.classifications) ? splits.classifications : null;
  const all = classifications && isRow(classifications.all) ? classifications.all : null;
  const classes = classifications ? rowsOf(classifications.rows).filter((row) => named(row) && isNumber(row.clicks) && isNumber(row.impressions)) : [];
  if (all && isNumber(all.clicks) && isNumber(all.impressions) && all.impressions > 0) {
    // Its clicks against the span before: the biggest rise and the biggest fall, where the span before is fair.
    if (fairBefore(all.clicks, all.clicksBefore as number)) {
      const moves = classes
        .filter((row) => isNumber(row.clicksBefore) && row.clicksBefore >= CLASS_MOVED_LEAST)
        .map((row) => ({ row, by: (row.clicks as number) - (row.clicksBefore as number) }))
        .filter((move) => Math.abs(move.by) >= Math.max(CLASS_MOVED_LEAST / 2, CLASS_MOVED_SHARE * (move.row.clicksBefore as number)));
      const up = [...moves].sort((left, right) => right.by - left.by)[0];
      const down = [...moves].sort((left, right) => left.by - right.by)[0];
      for (const [move, list, score] of [[up, "classUp", 0.95], [down, "classDown", 1.0]] as const) {
        if (!move || (list === "classUp" ? move.by <= 0 : move.by >= 0)) continue;
        const before = move.row.clicksBefore as number;
        found.push(moved(list, named(move.row)!, "clicks", move.row.clicks as number, before, score + Math.min(0.4, Math.abs(move.by / before))));
      }
    }
    // The bands: the Classification with the most impressions among those clicked far less than all the pages.
    const allShown = all.impressions;
    const allRate = all.clicks / allShown;
    const quiet = classes
      .filter((row) => (row.impressions as number) >= SHOWN_LEAST && (row.impressions as number) / allShown >= SPLIT_SHARE_LEAST && (row.clicks as number) / (row.impressions as number) <= allRate * RATE_UNDER)
      .sort((left, right) => (right.impressions as number) - (left.impressions as number))[0];
    if (quiet && all.clicks > 0) {
      const pages = text(names, "allPages", "All your pages");
      found.push({ ...ratesApart("classRate", named(quiet)!, quiet.clicks as number, quiet.impressions as number, all.clicks, all.impressions, 0, pages, smallRates(all.clicks, all.impressions)), score: 0.85 });
    }
  }

  const devices = rowsOf(splits.devices).filter((row) => named(row) && isNumber(row.clicks) && isNumber(row.impressions));
  const deviceClicks = devices.reduce((sum, row) => sum + (row.clicks as number), 0);
  const deviceShown = devices.reduce((sum, row) => sum + (row.impressions as number), 0);
  if (devices.length > 1 && deviceClicks > 0 && deviceShown > 0) {
    const top = [...devices].sort((left, right) => (right.clicks as number) - (left.clicks as number))[0];
    found.push(partOf("device", named(top)!, "clicks", top.clicks as number, deviceClicks, 0.7));
    // A device Google shows a fair share on, whose click rate is far under the whole website's.
    const allRate = deviceClicks / deviceShown;
    const under = devices
      .filter((row) => (row.impressions as number) / deviceShown >= SPLIT_SHARE_LEAST * 3 && (row.impressions as number) >= SHOWN_LEAST && (row.clicks as number) / (row.impressions as number) <= allRate * RATE_UNDER)
      .sort((left, right) => (left.clicks as number) / (left.impressions as number) - (right.clicks as number) / (right.impressions as number))[0];
    if (under) found.push({ ...ratesApart("deviceRate", named(under)!, under.clicks as number, under.impressions as number, deviceClicks, deviceShown, 0, website, smallRates(deviceClicks, deviceShown)), score: 0.8 });
  }

  const keywords = isRow(splits.keywords) ? splits.keywords : null;
  const quiet = keywords && isRow(keywords.quiet) ? keywords.quiet : null;
  if (keywords && quiet && isNumber(keywords.impressions) && keywords.impressions > 0 && isNumber(quiet.impressions) && quiet.impressions > 0 && named(quiet)) {
    found.push(partOf("quiet", named(quiet)!, "impressions", quiet.impressions, keywords.impressions, 0.8));
  }
  return found;
}

/** Non-brand searches' clicks against the span before, said beside the brand searches' own move. */
function brandMoves(list: string, split: Row, names: Words, score: number): OwnFound[] {
  const now = isRow(split.now) ? split.now : null;
  const before = isRow(split.before) ? split.before : null;
  if (!now || !before) return [];
  const brand = text(names, "brand", "Brand");
  const other = text(names, "other", "Non-brand");
  const [brandNow, brandBefore, otherNow, otherBefore] = [now.brandClicks, before.brandClicks, now.nonBrandClicks, before.nonBrandClicks];
  if (!isNumber(brandNow) || !isNumber(brandBefore) || !isNumber(otherNow) || !isNumber(otherBefore) || otherBefore <= 0) return [];
  // Times shown where the split keeps them (the lists'), else the clicks, for a fair span before.
  const shown = isNumber(now.nonBrandImpressions) && isNumber(before.nonBrandImpressions);
  if (!fairBefore(shown ? (now.nonBrandImpressions as number) : otherNow, shown ? (before.nonBrandImpressions as number) : otherBefore)) return [];
  const otherChange = changeOf(otherNow, otherBefore);
  const brandChange = brandBefore > 0 ? changeOf(brandNow, brandBefore) : null;
  return [moved(list, other, "clicks", otherNow, otherBefore, score + Math.min(0.5, Math.abs(otherChange)), brandChange === null ? undefined : { name: brand, change: brandChange })];
}

// ---------------------------------------------------------------------------
// Brand and non-brand
// ---------------------------------------------------------------------------

/** Brand and non-brand's movers: a search with fewer clicks than this on both sides isn't named. */
const MOVER_CLICKS_LEAST = 20;

/**
 * Whether a search that gained or lost clicks is worth naming, in the eye's findings and as a step's link: 5 clicks moved or
 * more, and 20 clicks one side or the other ("alexander & wilks", 10 to 1, came back as a step through the page's links).
 */
export function moverWorthNaming(row: { clicks: number; previousClicks: number | null } | null | undefined): boolean {
  if (!row || row.previousClicks === null || row.previousClicks <= 0) return false;
  return Math.abs(row.clicks - row.previousClicks) >= 5 && Math.max(row.clicks, row.previousClicks) >= MOVER_CLICKS_LEAST;
}

function brandFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const words = wordsOf(data);
  const names = namesOf(data);
  const summary = isRow(data.summary) ? data.summary : {};
  const split = isRow(summary.brand) ? summary.brand : null;
  const now = split && isRow(split.now) ? split.now : null;
  const before = split && isRow(split.before) ? split.before : null;
  if (!now) return found;
  const brand = text(names, "brand", "Brand");
  const other = text(names, "other", "Non-brand");
  const [brandClicks, otherClicks, brandShown, otherShown] = [now.brandClicks, now.nonBrandClicks, now.brandImpressions, now.nonBrandImpressions].map((value) => (isNumber(value) ? value : 0));
  // A website with no brand words, or no brand search clicked, has no split to speak of.
  if (brandClicks <= 0 || brandShown <= 0 || otherShown <= 0) return found;
  const fair = before !== null && fairBefore(otherShown, before.nonBrandImpressions as number) && isNumber(before.nonBrandClicks) && (before.nonBrandClicks as number) > 0;

  // The headline: non-brand searches' clicks against the span before, beside the brand searches' own move.
  if (fair) found.push(...brandMoves("split", split!, names, 1.4));
  // How much more often a search for the name is clicked than any other: the business's own name against the market.
  found.push({ ...ratesApart("rate", brand, brandClicks, brandShown, otherClicks, otherShown, 0, other, smallRates(brandClicks + otherClicks, brandShown + otherShown)), score: 1.1 });
  // Out of every 100 clicks, every click counted, the hidden searches' too, as the screen's third box (Way 1, 20 November
  // 2026); only the clicks Google names where the page sends no totals.
  const every = isRow(data.every) && isNumber(data.every.clicks) && data.every.clicks > 0 ? data.every : null;
  const all = every ? (every.clicks as number) : brandClicks + otherClicks;
  const allBefore = every ? (isNumber(every.before) && every.before > 0 ? every.before : null) : before ? (before.brandClicks as number) + (before.nonBrandClicks as number) : null;
  const share = (100 * brandClicks) / all;
  // The clicks Google names no search for, as the fourth box.
  if (every && all > brandClicks + otherClicks) found.push(partOf("hidden", text(names, "hidden", "Searches Google hides"), "clicks", all - brandClicks - otherClicks, all, 0.95));
  if (fair && allBefore !== null) {
    const shareBefore = (100 * (before!.brandClicks as number)) / allBefore;
    if (Math.abs(share - shareBefore) >= 0.5) found.push(shareMoved("share", brand, "clicks", share, shareBefore, 0.8 + Math.min(0.5, Math.abs(share - shareBefore) / 10)));
    // Non-brand searches shown more or less, beside their clicks: is it demand, or is it the clicks?
    const shownChange = changeOf(otherShown, before!.nonBrandImpressions as number);
    const clickChange = changeOf(otherClicks, before!.nonBrandClicks as number);
    if (Math.abs(shownChange) >= 0.03) found.push(moved("shown", other, "impressions", otherShown, before!.nonBrandImpressions as number, 0.9 + Math.min(0.5, Math.abs(shownChange - clickChange) * 2), { name: text(words, "clicks", "Clicks"), change: clickChange }));
  } else {
    found.push(partOf("share", brand, "clicks", brandClicks, all, 0.8));
  }
  // The searches that gained and lost most clicks over the whole list, never only the page of it on screen.
  const whole = isRow(summary.wholeList) ? summary.wholeList : {};
  const movers = fair && isRow(whole.movers) ? whole.movers : {};
  for (const [way, score] of [["otherDown", 1.2], ["otherUp", 1.0], ["brandDown", 0.85]] as const) {
    const row = isRow(movers[way]) ? movers[way] : null;
    if (!row || typeof row.key !== "string" || !isNumber(row.clicks) || !isNumber(row.previousClicks) || row.previousClicks <= 0) continue;
    // A search worth naming had at least 20 clicks one side or the other: "alexander & wilks", 10 to 1, was too small to act on
    // (the first press, 20 November 2026).
    if (!moverWorthNaming({ clicks: row.clicks, previousClicks: row.previousClicks })) continue;
    found.push(moved(`mover${way}`, row.key, "clicks", row.clicks, row.previousClicks, score + Math.min(0.3, Math.abs(row.clicks - row.previousClicks) / 100)));
  }
  // Without a fair span before: the newest weeks against the weeks before them, from the chart.
  if (!fair) found.push(...chartTrend("trend", rowsOf(data.chart), [["otherClicks", other], ["brandClicks", brand]], words, 1.0));
  return found;
}

/**
 * The chart's newest periods against those before them inside the dates (by day: the last 7 days; by week: the last 4
 * weeks; by month: the last 3 months), for each field named, the biggest move first. Periods with nothing in them at
 * all are left out: they are days not held, not days nobody searched (morehandles.co.uk's months before 23 April 2026).
 */
function chartTrend(list: string, periods: Row[], fields: ReadonlyArray<readonly [string, string]>, words: Words, score: number): OwnFound[] {
  const held = periods.filter((period) => typeof period.start === "string" && fields.some(([field]) => isNumber(period[field]) && (period[field] as number) > 0));
  const whole = held.filter((period) => !isNumber(period.days) || !isNumber(period.length) || period.days === period.length);
  const step = whole.length >= 2 && whole[1].start && whole[0].start ? (Date.parse(`${whole[1].start}T00:00:00Z`) - Date.parse(`${whole[0].start}T00:00:00Z`)) / 86_400_000 : 1;
  const span = step <= 1 ? 7 : step <= 7 ? 4 : 3;
  if (whole.length < span * 2) return [];
  const recent = whole.slice(-span);
  const earlier = whole.slice(-span * 2, -span);
  const out: OwnFound[] = [];
  for (const [field, name] of fields) {
    const sum = (rows: Row[]) => rows.reduce((total, row) => total + (isNumber(row[field]) ? (row[field] as number) : 0), 0);
    const [now, before] = [sum(recent), sum(earlier)];
    if (before <= 0 || Math.abs(changeOf(now, before)) < 0.05) continue;
    out.push(against(`${list}${field}`, `${name} · ${text(words, `recent.${span}`, "The newest weeks")}`, "clicks", now, before, score + Math.min(0.5, Math.abs(changeOf(now, before))), text(words, `earlier.${span}`, "The weeks before")));
  }
  return out.sort((left, right) => right.score - left.score).slice(0, 1);
}

// ---------------------------------------------------------------------------
// Click rate by position
// ---------------------------------------------------------------------------

function curveFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const words = wordsOf(data);
  const names = namesOf(data);
  const points = rowsOf(data.points).filter((point) => isNumber(point.position) && isNumber(point.clicks) && isNumber(point.impressions));
  const at = (place: number, list = points) => list.find((point) => point.position === place);
  const nameOf = (point: Row) => named(point) ?? `${text(names, "place", "Place")} ${point.position}`;
  const trusted = (point: Row | undefined): point is Row => Boolean(point) && (point!.impressions as number) >= SHOWN_LEAST;
  const sum = (list: Row[], field: string) => list.reduce((total, point) => total + (point[field] as number), 0);

  // The headline: the top place against the next, as the chart's first two bars.
  const [first, second] = [at(1), at(2)];
  if (trusted(first) && trusted(second)) {
    const one = ratesPer100("top", nameOf(first), first.clicks as number, first.impressions as number, second.clicks as number, second.impressions as number, 0, nameOf(second));
    found.push({ ...one, score: 1.4 + Math.min(0.4, Math.abs(Math.log(Math.max(0.01, (one.params.value as number) / Math.max(0.01, one.params.mean as number))))) });
  }
  // A place clicked more often than the one above it, the biggest such gap where both are shown enough to trust.
  const outOfOrder = points
    .filter((point) => (point.position as number) > 2 && (point.position as number) <= 10)
    .map((point) => ({ point, above: at((point.position as number) - 1) }))
    .filter((one): one is { point: Row; above: Row } => trusted(one.point) && trusted(one.above))
    .map((one) => ({ ...one, gap: (one.point.clicks as number) / (one.point.impressions as number) - (one.above.clicks as number) / (one.above.impressions as number) }))
    .filter((one) => one.gap > 0 && one.gap / ((one.above.clicks as number) / Math.max(1, one.above.impressions as number) || 1) >= 0.2)
    .sort((left, right) => right.gap - left.gap)[0];
  if (outOfOrder) found.push({ ...ratesPer100("order", nameOf(outOfOrder.point), outOfOrder.point.clicks as number, outOfOrder.point.impressions as number, outOfOrder.above.clicks as number, outOfOrder.above.impressions as number, 0, nameOf(outOfOrder.above)), score: 1.1 });
  // Google's first page against its second.
  const pageOne = points.filter((point) => (point.position as number) <= 10);
  const pageTwo = points.filter((point) => (point.position as number) > 10 && (point.position as number) <= 20);
  if (sum(pageOne, "impressions") >= SHOWN_LEAST && sum(pageTwo, "impressions") >= SHOWN_LEAST) {
    found.push({ ...ratesPer100("pages", text(names, "firstPage", "Google's first page"), sum(pageOne, "clicks"), sum(pageOne, "impressions"), sum(pageTwo, "clicks"), sum(pageTwo, "impressions"), 0, text(names, "secondPage", "Google's second page")), score: 0.9 });
  }
  // What a climb into the top 3 is worth here: the top three places' click rate against places 4 to 10.
  const fourToTen = points.filter((point) => (point.position as number) >= 4 && (point.position as number) <= 10);
  const topPlaces = points.filter((point) => (point.position as number) <= 3);
  if (sum(topPlaces, "impressions") >= SHOWN_LEAST && sum(fourToTen, "impressions") >= SHOWN_LEAST) {
    found.push({ ...ratesPer100("climb", text(names, "topThree", "Places 1 to 3"), sum(topPlaces, "clicks"), sum(topPlaces, "impressions"), sum(fourToTen, "clicks"), sum(fourToTen, "impressions"), 0, text(names, "fourToTen", "Places 4 to 10")), score: 1.0 });
  }
  // Where the clicks come from: the top three places' share of every click, beside their share of the times shown.
  const top = points.filter((point) => (point.position as number) <= 3);
  const [clicks, shown] = [sum(points, "clicks"), sum(points, "impressions")];
  if (clicks > 0 && shown > 0 && sum(top, "clicks") > 0) {
    const part = partOf("topShare", text(names, "topThree", "Places 1 to 3"), "clicks", sum(top, "clicks"), clicks, 0.85);
    part.facts.push({ key: "shownShare", value: round1((100 * sum(top, "impressions")) / shown), unit: "percent", label: `${text(names, "topThree", "Places 1 to 3")}: share of all the times shown` });
    found.push(part);
  }
  // Against the span before: the top place whose click rate moved most, where both spans show it enough to trust.
  // Only a whole span before: More Handles' Last 6 months held 9 of its 181 days before (`fairBefore`).
  const held = rowsOf(data.before).filter((point) => isNumber(point.position) && isNumber(point.clicks) && isNumber(point.impressions));
  const before = fairBefore(sum(points, "impressions"), sum(held, "impressions")) ? held : [];
  const beforeName = text(words, "before", "The span before");
  const movedMost = points
    .filter((point) => (point.position as number) <= 5)
    .map((point) => ({ point, then: at(point.position as number, before) }))
    .filter((one): one is { point: Row; then: Row } => trusted(one.point) && trusted(one.then) && (one.then.clicks as number) > 0)
    .map((one) => ({ ...one, move: Math.abs(Math.log(Math.max(0.01, ((one.point.clicks as number) / (one.point.impressions as number)) / ((one.then.clicks as number) / (one.then.impressions as number))))) }))
    .filter((one) => one.move >= Math.log(1.2))
    .sort((left, right) => right.move - left.move)[0];
  if (movedMost) found.push({ ...ratesPer100("before", nameOf(movedMost.point), movedMost.point.clicks as number, movedMost.point.impressions as number, movedMost.then.clicks as number, movedMost.then.impressions as number, 0, beforeName), score: 1.0 + Math.min(0.4, movedMost.move) });
  // Mobile against desktop, as the screen's chart sets them side by side (Way 3, 20 November 2026): the top three positions,
  // and Google's first page below them, where both are shown enough to trust.
  const devices = isRow(data.devices) ? data.devices : null;
  if (devices) {
    const mobile = rowsOf(devices.mobile).filter((point) => isNumber(point.position) && isNumber(point.clicks) && isNumber(point.impressions));
    const desktop = rowsOf(devices.desktop).filter((point) => isNumber(point.position) && isNumber(point.clicks) && isNumber(point.impressions));
    const within = (list: Row[], from: number, to: number) => list.filter((point) => (point.position as number) >= from && (point.position as number) <= to);
    for (const [key, from, to, name, score] of [["devicesTop", 1, 3, text(names, "topThree", "Places 1 to 3"), 1.15], ["devicesFirst", 4, 10, text(names, "fourToTen", "Places 4 to 10"), 0.9]] as const) {
      const [m, d] = [within(mobile, from, to), within(desktop, from, to)];
      if (sum(m, "impressions") < SHOWN_LEAST || sum(d, "impressions") < SHOWN_LEAST) continue;
      const one = ratesPer100(key, `${text(names, "mobile", "Mobile")}, ${name}`, sum(m, "clicks"), sum(m, "impressions"), sum(d, "clicks"), sum(d, "impressions"), 0, `${text(names, "desktop", "Desktop")}, ${name}`);
      found.push({ ...one, score });
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Google updates
// ---------------------------------------------------------------------------

function updatesFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const words = wordsOf(data);
  const names = namesOf(data);
  const beforeIt = text(names, "beforeIt", "Before it");
  const updates = rowsOf(data.updates).filter((row) => typeof row.title === "string");
  const done = updates.filter((row) => row.state === "done" && isNumber(row.beforeClicks) && isNumber(row.afterClicks) && (row.beforeClicks as number) > 0);
  // The update that moved clicks most, the 14 days after against the 14 before, beside the one that moved them next most.
  const ranked = [...done].sort((left, right) => Math.abs(changeOf(right.afterClicks as number, right.beforeClicks as number)) - Math.abs(changeOf(left.afterClicks as number, left.beforeClicks as number)));
  const [most, next] = ranked;
  if (most) {
    const change = changeOf(most.afterClicks as number, most.beforeClicks as number);
    found.push(moved("updates", most.title as string, "clicks", most.afterClicks as number, most.beforeClicks as number, 1.4 + Math.min(0.5, Math.abs(change)), next ? { name: next.title as string, change: changeOf(next.afterClicks as number, next.beforeClicks as number) } : undefined));
  }
  // The update after which the website's place moved most, with where it stands now.
  const today = isRow(data.days) && isRow(data.days.totals) ? data.days.totals : null;
  const placed = done
    .filter((row) => isNumber(row.beforePosition) && isNumber(row.afterPosition))
    .sort((left, right) => Math.abs((right.afterPosition as number) - (right.beforePosition as number)) - Math.abs((left.afterPosition as number) - (left.beforePosition as number)))[0];
  const place = placed ? placeAgainst("updatesPlace", placed.title as string, placed.afterPosition as number, placed.beforePosition as number, 0.9, beforeIt) : null;
  if (place) {
    if (today && isNumber(today.position)) place.facts.push({ key: "today", value: round1(today.position), unit: "score", label: "the website's place over the dates chosen" });
    found.push(place);
  }
  // An update during which the website's places moved far more than in the fortnight before it.
  const shaken = updates
    .filter((row) => isNumber(row.volatilityBefore) && isNumber(row.volatilityDuring) && (row.volatilityBefore as number) > 0)
    .map((row) => ({ row, more: (row.volatilityDuring as number) / (row.volatilityBefore as number) - 1 }))
    .filter((one) => one.more >= 0.3)
    .sort((left, right) => right.more - left.more)[0];
  if (shaken) found.push(against("updatesVolatility", shaken.row.title as string, "volatility", shaken.row.volatilityDuring as number, shaken.row.volatilityBefore as number, 1.0 + Math.min(0.4, shaken.more), beforeIt));
  // The dates' own figures, beside how many updates they hold: with none, a move is the website's own.
  const figures = isRow(data.days) ? data.days : {};
  const whole = wholeFigures("dates", isRow(figures.totals) ? figures.totals : null, isRow(figures.previous) ? figures.previous : null, rowsOf(figures.days), words, isNumber(figures.previousDays) ? figures.previousDays : null);
  for (const one of whole) {
    one.facts.push({ key: "updates", value: updates.length, unit: "count", label: "Google updates that began in the dates chosen" });
    found.push({ ...one, score: one.score - (updates.length > 0 ? 0.4 : 0) });
  }
  return found;
}

// ---------------------------------------------------------------------------
// A search's and a page's own screens
// ---------------------------------------------------------------------------

/** A keyword's bands are said once Google showed at least two of the website's pages for it, with ten clicks between them. */
const BANDS_SHOWN_LEAST = 2;
const BANDS_CLICKS_LEAST = 10;

function recordFindings(dimension: "keyword" | "page") {
  return (data: Row): OwnFound[] => {
    const found: OwnFound[] = [];
    const words = wordsOf(data);
    const names = namesOf(data);
    const beforeName = text(words, "before", "The span before");
    const name = text(data, "name", text(data, dimension, dimension === "keyword" ? "This search" : "This page"));
    const figures = isRow(data.figures) ? data.figures : {};
    const totals = isRow(figures.totals) ? figures.totals : null;
    const previous = isRow(figures.previous) ? figures.previous : null;
    if (!totals || !isNumber(totals.clicks) || !isNumber(totals.impressions)) return found;
    const fair = previous !== null && fairBefore(totals.impressions, previous.impressions as number);

    // The headline: its clicks against the span before.
    if (fair && isNumber(previous!.clicks) && (previous!.clicks as number) > 0) {
      found.push(moved("record", name, "clicks", totals.clicks, previous!.clicks as number, 1.4 + Math.min(0.5, Math.abs(changeOf(totals.clicks, previous!.clicks as number)))));
    }
    // Its place against the span before.
    const place = fair ? placeAgainst("recordPlace", name, totals.position as number, previous!.position as number, 1.0, beforeName) : null;
    if (place) found.push(place);
    // How often it was clicked for the times shown, against the span before.
    if (fair && isNumber(previous!.clicks) && (previous!.clicks as number) > 0 && totals.clicks > 0) {
      const rate = ratesApart("recordRateBefore", name, totals.clicks, totals.impressions, previous!.clicks as number, previous!.impressions as number, 0, beforeName, smallRates(totals.clicks, totals.impressions));
      const move = Math.abs(Math.log(Math.max(0.01, (rate.params.value as number) / Math.max(0.01, rate.params.mean as number))));
      if (move >= Math.log(1.1)) found.push({ ...rate, score: 0.9 + Math.min(0.4, move) });
    }
    // Clicked more or less often than the whole website at the same place on Google (its own click curve).
    const website = isRow(data.website) ? data.website : {};
    const curve = rowsOf(website.curve);
    const at = isNumber(totals.position) ? curve.find((point) => point.position === Math.round(totals.position as number)) : undefined;
    if (at && isNumber(at.clicks) && isNumber(at.impressions) && (at.impressions as number) >= SHOWN_LEAST && totals.impressions >= 100) {
      const one = ratesApart("recordRate", name, totals.clicks, totals.impressions, at.clicks as number, at.impressions as number, 0, named(at) ?? `${text(names, "websiteAt", "The whole website at place")} ${at.position}`, smallRates(totals.clicks, totals.impressions));
      const gap = Math.abs(Math.log(Math.max(0.01, (one.params.value as number) / Math.max(0.01, one.params.mean as number))));
      if (gap >= Math.log(1.3)) found.push({ ...one, score: 1.1 + Math.min(0.4, gap / 2) });
    }
    // Which page Google shows for a keyword, and which gets clicked — or, on a page's own screen, which keywords Google shows
    // the page for (their bands, Way 2, search-console-keyword-screen-way-2-plan-2026-11-17.md; a page's since Anthony's "just
    // build it", 17 November 2026): the share of the clicks the top one took, with how many Google showed and how many got a click.
    // A page's screen no longer shows where its clicks came from, so its countries and devices are no longer said.
    const bands = isRow(data.bands) ? data.bands : null;
    if (bands && isNumber(bands.shown) && isNumber(bands.clicked) && isNumber(bands.clicks) && isNumber(bands.impressions) && bands.shown >= BANDS_SHOWN_LEAST && bands.clicks >= BANDS_CLICKS_LEAST) {
      const top = rowsOf(bands.parts).filter((part) => named(part) && part.key !== "rest" && isNumber(part.clicks) && isNumber(part.impressions))
        .sort((left, right) => (right.clicks as number) - (left.clicks as number))[0];
      if (top && (top.clicks as number) > 0) {
        const share = (top.clicks as number) / bands.clicks;
        const keyword = dimension === "keyword";
        const part = partOf(keyword ? "recordTopPage" : "recordTopKeyword", named(top)!, "clicks", top.clicks as number, bands.clicks, 1.1 + Math.min(0.5, Math.abs(share - 0.5)));
        part.facts.push(
          { key: "shown", value: bands.shown, unit: "count", label: keyword ? `${name}: the website's pages Google showed for it` : `${name}: the keywords Google showed it for` },
          { key: "clicked", value: bands.clicked, unit: "count", label: keyword ? `${name}: the website's pages that got a click from it` : `${name}: the keywords that brought it a click` },
          { key: "shownShare", value: round1((100 * (top.impressions as number)) / Math.max(1, bands.impressions)), unit: "percent", label: keyword ? `${named(top)}'s share of the times Google showed the website's pages for it` : `${named(top)}'s share of the times Google showed ${name}` },
        );
        found.push(part);
      }
    }
    // How few of the keywords Google showed a page for brought it a click: said whatever the dates, with a span before or not,
    // as Pages says its own pages that got one.
    if (dimension === "page" && bands && isNumber(bands.shown) && isNumber(bands.clicked) && bands.shown >= BANDS_SHOWN_LEAST && bands.clicked > 0) {
      found.push(partOf("recordClicked", text(names, "clicked", "Keywords that got a click"), "searches", bands.clicked, bands.shown, 0.85 + Math.min(0.3, 1 - bands.clicked / bands.shown)));
    }
    // The other side of the record: a search split between pages, or a page's search that moved most.
    const rows = rowsOf(data.rows).filter((row) => named(row) && isNumber(row.clicks));
    const rowClicks = rows.reduce((sum, row) => sum + (row.clicks as number), 0);
    if (dimension === "keyword" && rows.length >= 2 && rowClicks >= 10) {
      const [, second] = [...rows].sort((left, right) => (right.clicks as number) - (left.clicks as number));
      if (second && (second.clicks as number) / rowClicks >= 0.2) {
        const part = partOf("recordPages", named(second)!, "clicks", second.clicks as number, rowClicks, 1.0 + Math.min(0.3, (second.clicks as number) / rowClicks - 0.2));
        part.facts.push({ key: "pages", value: rows.length, unit: "count", label: `${name}: the website's pages Google showed for it` });
        found.push(part);
      }
    }
    if (dimension === "page" && fair) {
      const lost = isNumber(previous!.clicks) ? (previous!.clicks as number) - totals.clicks : 0;
      const movers = rows
        .filter((row) => isNumber(row.previousClicks) && (row.previousClicks as number) > 0)
        .map((row) => ({ row, by: (row.clicks as number) - (row.previousClicks as number) }))
        .filter((one) => Math.abs(one.by) >= 5)
        .sort((left, right) => Math.abs(right.by) - Math.abs(left.by));
      const most = movers.find((one) => (lost > 0 ? one.by < 0 : one.by > 0)) ?? movers[0];
      if (most) {
        const one = moved("recordSearch", named(most.row)!, "clicks", most.row.clicks as number, most.row.previousClicks as number, 1.0 + Math.min(0.4, Math.abs(most.by) / Math.max(10, Math.abs(lost))));
        if (lost !== 0) one.facts.push({ key: "pageChange", value: Math.abs(lost), unit: "count", label: `${name}: clicks ${lost > 0 ? "lost" : "gained"} in all` });
        found.push(one);
      }
    }
    return found;
  };
}

/** A day moved by whole days. */
const addDays = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);

// ---------------------------------------------------------------------------
// New and lost
// ---------------------------------------------------------------------------

function newLostFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const names = namesOf(data);
  const words = wordsOf(data);
  const counts = isRow(data.counts) ? data.counts : null;
  if (!counts || !isNumber(counts.newKeywords) || !isNumber(counts.lostKeywords)) return found;
  const before = isRow(data.countsBefore) ? data.countsBefore : null;
  const [gained, lost] = [counts.newKeywords, counts.lostKeywords];
  // The headline: searches new and lost, against the span before's.
  const keywordsBefore = before && isNumber(before.newKeywords) && isNumber(before.lostKeywords) ? { gained: before.newKeywords, lost: before.lostKeywords } : null;
  found.push(newAgainstLost("searches", "searches", gained, lost, keywordsBefore, 1.6 + Math.min(0.5, Math.abs(lost - gained) / Math.max(1, gained + lost))));
  if (isNumber(counts.newPages) && isNumber(counts.lostPages) && counts.newPages + counts.lostPages > 0) {
    const pagesBefore = before && isNumber(before.newPages) && isNumber(before.lostPages) ? { gained: before.newPages, lost: before.lostPages } : null;
    found.push(newAgainstLost("pages", "pages", counts.newPages, counts.lostPages, pagesBefore, 0.9 + Math.min(0.4, Math.abs(counts.lostPages - counts.newPages) / Math.max(1, counts.newPages + counts.lostPages))));
  }
  // Where on Google the lost were, and the new are: the first page's share of each.
  const bands = isRow(data.bands) ? data.bands : {};
  const firstPage = (counted: unknown) => (isRow(counted) ? (isNumber(counted["1-3"]) ? counted["1-3"] : 0) + (isNumber(counted["4-10"]) ? counted["4-10"] : 0) : 0);
  const placed = (counted: unknown) => (isRow(counted) ? Object.values(counted).reduce<number>((sum, value) => sum + (isNumber(value) ? value : 0), 0) : 0);
  const lostFirst = firstPage(bands.lost);
  if (lostFirst >= 10 && placed(bands.lost) > 0) {
    const part = partOf("lostFirst", text(names, "lostFirstPage", "Lost from Google's first page"), "newestLost", lostFirst, placed(bands.lost), 1.1 + Math.min(0.3, lostFirst / placed(bands.lost)));
    part.facts.push({ key: "lostAll", value: lost, unit: "count", label: `searches lost in all; the share is of the newest ${NEW_LOST_EYE_NEWEST.toLocaleString("en-GB")} lost whose place Google gave` });
    found.push(part);
  }
  const newFirst = firstPage(bands.new);
  if (newFirst >= 5 && placed(bands.new) > 0) {
    const part = partOf("newFirst", text(names, "newFirstPage", "New on Google's first page"), "newestGained", newFirst, placed(bands.new), 1.0 + Math.min(0.3, newFirst / placed(bands.new)));
    part.facts.push({ key: "newAll", value: gained, unit: "count", label: `new searches in all; the share is of the newest ${NEW_LOST_EYE_NEWEST.toLocaleString("en-GB")} new whose place Google gave` });
    found.push(part);
  }
  // The newest days, weeks or months against those before them inside the dates: searches lost, and new, each a day.
  const periods = rowsOf(data.periods).filter((period) => typeof period.start === "string" && isNumber(period.gained) && isNumber(period.lost));
  const dayOf = (period: Row) => Math.max(1, Math.round((Date.parse(`${period.lastDay ?? period.start}T00:00:00Z`) - Date.parse(`${period.start}T00:00:00Z`)) / 86_400_000) + 1);
  const step = periods.length >= 2 ? dayOf(periods[1]) : 1;
  const span = step <= 1 ? 7 : step <= 7 ? 4 : 3;
  // Whole days, weeks or months only, with something in them: a month of one day is no month, and days before the
  // website was watched count nothing.
  // From when the register counts both (watched, then the lost days passed: before it, every search shown reads new and
  // none lost — More Handles' first week, 20 July 2026, "gained" 4,878).
  const counting = typeof data.watchedFrom === "string" ? addDays(data.watchedFrom, 14) : null;
  const whole = periods.filter((period) => dayOf(period) >= Math.min(step, 28) && (period.gained as number) + (period.lost as number) > 0 && (!counting || String(period.start) >= counting));
  if (whole.length >= span * 2) {
    const recent = whole.slice(-span);
    const earlier = whole.slice(0, -span);
    const aDay = (rows: Row[], field: string) => rows.reduce((sum, row) => sum + (row[field] as number), 0) / rows.reduce((sum, row) => sum + dayOf(row), 0);
    const options = (["lost", "gained"] as const).map((field) => ({ field, now: aDay(recent, field), before: aDay(earlier, field) }))
      .filter((one) => one.before > 0 && Math.abs(changeOf(one.now, one.before)) >= 0.15 && apartWhole(one.now, one.before))
      .sort((left, right) => Math.abs(changeOf(right.now, right.before)) - Math.abs(changeOf(left.now, left.before)));
    const most = options[0];
    if (most) {
      found.push(against("trend", text(words, `recent.${span}`, "The newest days"), most.field === "lost" ? "lostADay" : "newADay", Math.round(most.now), Math.round(most.before), 1.0 + Math.min(0.5, Math.abs(changeOf(most.now, most.before))), text(words, `earlier.${span}`, "The days before")));
    }
  }
  // The day, week or month that lost (or gained) far more searches than the rest: a day Google dropped many at once.
  // By the day only: a week or a month that lost more is the newest weeks' rise, said above.
  const counted = step === 1 ? whole : [];
  if (counted.length >= 5) {
    const peaks = (["lost", "gained"] as const).map((field) => {
      const mean = counted.reduce((sum, row) => sum + (row[field] as number), 0) / counted.length;
      const top = [...counted].sort((left, right) => (right[field] as number) - (left[field] as number))[0];
      return { field, top, mean, over: mean > 0 ? (top[field] as number) / mean - 1 : 0 };
    }).filter((one) => named(one.top) && one.over >= 0.3).sort((left, right) => right.over - left.over);
    const peak = peaks[0];
    if (peak) {
      found.push(against("peak", named(peak.top)!, peak.field === "lost" ? "searchesLost" : "searchesGained", peak.top[peak.field] as number, Math.round(peak.mean), 0.8 + Math.min(0.4, peak.over / 2), text(words, `average.${span}`, "On average")));
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Position bands
// ---------------------------------------------------------------------------

function bandsFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const names = namesOf(data);
  const words = wordsOf(data);
  const summary = isRow(data.summary) ? data.summary : {};
  const bands = isRow(summary.bands) ? summary.bands : null;
  const before = isRow(summary.bandsBefore) ? summary.bandsBefore : null;
  if (!bands) return found;
  const count = (counted: Row | null, band: string) => (counted && isNumber(counted[band]) ? (counted[band] as number) : 0);
  const all = (counted: Row | null) => (counted ? Object.values(counted).reduce<number>((sum, value) => sum + (isNumber(value) ? value : 0), 0) : 0);
  const nameOf = (band: string) => text(names, band, band);
  const fair = before !== null && fairBefore(all(bands), all(before));

  if (fair) {
    // The headline: the top 3 against the span before, beside the next band's move.
    const [top, topBefore, next, nextBefore] = [count(bands, "1-3"), count(before, "1-3"), count(bands, "4-10"), count(before, "4-10")];
    if (topBefore > 0) found.push(moved("bands", nameOf("1-3"), "searches", top, topBefore, 1.4 + Math.min(0.5, Math.abs(changeOf(top, topBefore))), nextBefore > 0 ? { name: nameOf("4-10"), change: changeOf(next, nextBefore) } : undefined));
    // The band that moved most of the rest, by the searches it gained or lost.
    const rest = ["4-10", "11-20", "21-50"]
      .map((band) => ({ band, by: count(bands, band) - count(before, band) }))
      .filter((one) => count(before, one.band) > 0 && Math.abs(one.by / count(before, one.band)) >= 0.05)
      .sort((left, right) => Math.abs(right.by) - Math.abs(left.by))[0];
    if (rest) found.push(moved("bandsMoved", nameOf(rest.band), "searches", count(bands, rest.band), count(before, rest.band), 0.9 + Math.min(0.4, Math.abs(rest.by / count(before, rest.band)))));
  }
  // Searches that came into and left the top 3 and the first page, of those clicked in either span.
  const whole = isRow(summary.wholeList) ? summary.wholeList : {};
  const crossed = fair && isRow(whole.crossed) ? whole.crossed : null;
  if (crossed && isNumber(crossed.top3In) && isNumber(crossed.top3Out) && crossed.top3In + crossed.top3Out >= 10) {
    found.push(newAgainstLost("top3", "top3", crossed.top3In, crossed.top3Out, null, 1.1 + Math.min(0.4, Math.abs(crossed.top3Out - crossed.top3In) / Math.max(1, crossed.top3In + crossed.top3Out))));
  }
  if (crossed && isNumber(crossed.pageOneIn) && isNumber(crossed.pageOneOut) && crossed.pageOneIn + crossed.pageOneOut >= 10) {
    found.push(newAgainstLost("pageOne", "pageOne", crossed.pageOneIn, crossed.pageOneOut, null, 1.0 + Math.min(0.4, Math.abs(crossed.pageOneOut - crossed.pageOneIn) / Math.max(1, crossed.pageOneIn + crossed.pageOneOut))));
  }
  // Each band's share of the clicks: the top 3's against the span before, or, without one, the band holding most.
  const clicks = isRow(whole.bandClicks) ? whole.bandClicks : null;
  const clicksBefore = fair && isRow(whole.bandClicksBefore) ? whole.bandClicksBefore : null;
  if (clicks && all(clicks) > 0) {
    const share = (100 * count(clicks, "1-3")) / all(clicks);
    if (clicksBefore && all(clicksBefore) > 0) {
      const shareBefore = (100 * count(clicksBefore, "1-3")) / all(clicksBefore);
      if (Math.abs(share - shareBefore) >= 1) found.push(shareMoved("bandsClicks", nameOf("1-3"), "clicks", share, shareBefore, 0.9 + Math.min(0.4, Math.abs(share - shareBefore) / 10)));
    } else {
      const most = Object.keys(clicks).sort((left, right) => count(clicks, right) - count(clicks, left))[0];
      if (most) found.push(partOf("bandsClicks", nameOf(most), "clicks", count(clicks, most), all(clicks), 0.9));
    }
  }
  // Searches just off the first page, a push from it: 11 to 20.
  const near = count(bands, "11-20");
  if (near > 0 && all(bands) > 0) found.push(partOf("bandsNear", nameOf("11-20"), "searches", near, all(bands), 0.7 + Math.min(0.3, near / all(bands))));
  // Without a fair span before: the top 3's newest weeks against the weeks before them, from the chart.
  if (!fair) {
    const periods = rowsOf(data.chart).filter((period) => isNumber(period.top3) && (period.top3 as number) > 0 && (!isNumber(period.days) || !isNumber(period.length) || period.days === period.length));
    const gap = periods.length >= 2 ? (Date.parse(`${periods[1].start}T00:00:00Z`) - Date.parse(`${periods[0].start}T00:00:00Z`)) / 86_400_000 : 7;
    const span = gap <= 1 ? 7 : gap <= 7 ? 4 : 3;
    if (periods.length >= span * 2) {
      const average = (rows: Row[]) => rows.reduce((sum, row) => sum + (row.top3 as number), 0) / rows.length;
      const [now, then] = [average(periods.slice(-span)), average(periods.slice(-span * 2, -span))];
      if (then > 0 && Math.abs(changeOf(now, then)) >= 0.03) found.push(against("bandsTrend", `${nameOf("1-3")} · ${text(words, `recent.${span}`, "The newest weeks")}`, "top3", Math.round(now), Math.round(then), 1.0 + Math.min(0.4, Math.abs(changeOf(now, then))), text(words, `earlier.${span}`, "The weeks before")));
    }
  }
  return found;
}

// ---------------------------------------------------------------------------
// Keywords
// ---------------------------------------------------------------------------

/**
 * Keywords (search-console-keywords-way-2-plan-2026-11-17.md): every keyword Google showed the website for, its four
 * boxes and the keywords ticked onto its chart. Out of every click the website had, how many came from searches Google
 * hides, which is why the boxes and the table never add up; the rules Position bands and Brand and non-brand already have,
 * on the same list; and each keyword ticked onto the chart, its clicks against the span before, the one that moved most.
 */
function keywordsFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const names = namesOf(data);
  const summary = isRow(data.summary) ? data.summary : {};
  const website = isRow(data.website) ? data.website : null;
  if (website && isNumber(website.clicks) && isNumber(summary.clicks) && website.clicks > summary.clicks) {
    const hidden = website.clicks - summary.clicks;
    found.push(partOf("hidden", text(names, "hidden", "Searches Google hides"), "clicks", hidden, website.clicks, 1.2 + Math.min(0.3, hidden / website.clicks / 2)));
  }
  found.push(...bandsFindings(data), ...brandFindings(data));
  const ticked = rowsOf(data.ticked)
    .filter((row) => named(row) && isNumber(row.clicks) && isNumber(row.previousClicks) && fairBefore(row.clicks, row.previousClicks) && row.clicks !== row.previousClicks)
    .sort((left, right) => Math.abs(changeOf(right.clicks as number, right.previousClicks as number)) - Math.abs(changeOf(left.clicks as number, left.previousClicks as number)));
  const most = ticked[0];
  // A keyword the reader ticked is the one they asked about: it ranks with the page's headlines.
  if (most) found.push(moved("ticked", named(most)!, "clicks", most.clicks as number, most.previousClicks as number, 1.3 + Math.min(0.3, Math.abs(changeOf(most.clicks as number, most.previousClicks as number)) / 2)));
  return found;
}

// ---------------------------------------------------------------------------
// Volatility
// ---------------------------------------------------------------------------

function volatilityFindings(data: Row): OwnFound[] {
  const found: OwnFound[] = [];
  const words = wordsOf(data);
  const names = namesOf(data);
  const facts = isRow(data.volatility) ? data.volatility : null;
  if (!facts) return found;
  const latest = isRow(facts.latest) ? facts.latest : null;
  const update = isRow(facts.update) ? facts.update : null;
  const running: FindingFact = { key: "update", value: update ? 1 : 0, unit: "count", label: "Google updates rolling out or just finished" };
  // The headline: the newest complete day against the website's own usual.
  if (latest && isNumber(latest.volatility) && isNumber(facts.usual) && facts.usual > 0) {
    const times = latest.volatility / facts.usual;
    const one = against("latest", text(names, "latest", String(latest.day ?? "The newest day")), "volatility", latest.volatility, facts.usual, 1.4 + Math.min(0.5, Math.abs(Math.log(Math.max(0.01, times)))), text(names, "usual", "Your usual"));
    one.facts.push(running);
    found.push(one);
  }
  // The last 7 days against the 7 before.
  const week = isRow(facts.week) ? facts.week : null;
  if (week && isNumber(week.now) && isNumber(week.before) && week.before > 0 && Math.abs(week.now - week.before) >= 0.2) {
    found.push(against("week", text(names, "last7", "The last 7 days"), "volatility", week.now, week.before, 1.1 + Math.min(0.4, Math.abs(Math.log(week.now / week.before))), text(names, "week7Before", "The 7 days before")));
  }
  // Positions declined against Positions improved over the dates chosen (2026-11-20): did the places mostly fall, or mostly climb? The two add up to
  // the score, so a period with them is said only as both. Periods built before them carry neither and are left out.
  const parts = rowsOf(data.chart).filter((row) => isNumber(row.volatilityUp) && isNumber(row.volatilityDown));
  if (parts.length >= 3) {
    const meanOf = (key: "volatilityUp" | "volatilityDown") => parts.reduce((sum, row) => sum + (row[key] as number), 0) / parts.length;
    const [up, down] = [meanOf("volatilityUp"), meanOf("volatilityDown")];
    if (up + down > 0 && Math.abs(down - up) >= 0.2) {
      found.push(against("parts", text(names, "down", "Positions declined"), "volatility", down, up, 1.0 + Math.min(0.4, Math.abs(down - up) / (up + down)), text(names, "up", "Positions improved"), {
        facts: [{ key: "periods", value: parts.length, unit: "count", label: "points on the chart with Positions improved and Positions declined, averaged" }],
      }));
    }
  }
  // Times shown against clicks over the same 7 days: is it demand, or is it the places?
  const clicks = isRow(facts.clicks) ? facts.clicks : null;
  const shown = isRow(facts.impressions) ? facts.impressions : null;
  if (clicks && shown && isNumber(shown.now) && isNumber(shown.before) && shown.before > 0 && isNumber(clicks.now) && isNumber(clicks.before) && clicks.before > 0) {
    const [shownChange, clickChange] = [changeOf(shown.now, shown.before), changeOf(clicks.now, clicks.before)];
    if (Math.abs(shownChange) >= LEAST_CHANGE || Math.abs(clickChange) >= LEAST_CHANGE) {
      found.push(moved("demand", text(names, "last7", "The last 7 days"), "impressions", shown.now, shown.before, 1.0 + Math.min(0.5, Math.max(Math.abs(shownChange), Math.abs(clickChange))), { name: text(words, "clicks", "Clicks"), change: clickChange }));
    }
  }
  // Searches that climbed five places or more on the newest day, against those that fell as far.
  if (latest && isNumber(latest.movedUp5) && isNumber(latest.movedDown5) && latest.movedUp5 + latest.movedDown5 >= 5) {
    const one = against("moved5", text(names, "climbed5", "Climbed 5 places or more"), "searches", latest.movedUp5, latest.movedDown5, 0.9 + Math.min(0.4, Math.abs(latest.movedUp5 - latest.movedDown5) / Math.max(1, latest.movedUp5 + latest.movedDown5)), text(names, "fell5", "Fell 5 places or more"));
    if (isNumber(latest.keywords)) one.facts.push({ key: "counted", value: latest.keywords, unit: "count", label: "searches counted that day" });
    found.push(one);
  }
  // Google's update in play: the website's places during it against the fortnight before.
  if (update && typeof update.title === "string" && isNumber(update.during) && isNumber(update.before) && update.before > 0) {
    found.push(against("update", update.title, "volatility", update.during, update.before, 1.2 + Math.min(0.4, Math.abs(Math.log(update.during / update.before))), text(names, "beforeIt", "Before it")));
  }
  // The search with clicks that moved most on the newest day.
  const rows = rowsOf(data.rows).filter((row) => named(row) && isNumber(row.clicks) && (row.clicks as number) >= 1 && isNumber(row.position) && isNumber(row.previousPosition));
  const most = [...rows].sort((left, right) => Math.abs((right.previousPosition as number) - (right.position as number)) * Math.sqrt(right.clicks as number) - Math.abs((left.previousPosition as number) - (left.position as number)) * Math.sqrt(left.clicks as number))[0];
  const place = most ? placeAgainst("search", named(most)!, most.position as number, most.previousPosition as number, 0.7, text(names, "dayBefore", "The day before")) : null;
  if (place && Math.abs((most!.previousPosition as number) - (most!.position as number)) >= 3) found.push(place);
  return found;
}

/** Search Console's pages with rules of their own (ask-hakken-every-chart-page-plan-2026-11-03.md, section 6), by the eye's key for them. */
export const SEARCH_CONSOLE_OWN: Readonly<Record<string, { general: boolean; find: (data: Row) => OwnFound[] }>> = {
  "searchConsole.performance": { general: false, find: performanceFindings },
  "searchConsole.brand": { general: false, find: brandFindings },
  "searchConsole.ctrCurve": { general: false, find: curveFindings },
  // Demand by Classification since 18 November 2026 (search-console-demand-by-classification-way-2-plan-2026-11-18.md).
  "searchConsole.services": { general: false, find: demandFindings },
  "searchConsole.updates": { general: false, find: updatesFindings },
  "searchConsole.keyword": { general: false, find: recordFindings("keyword") },
  "searchConsole.page": { general: false, find: recordFindings("page") },
  "searchConsole.newLost": { general: false, find: newLostFindings },
  "searchConsole.bands": { general: false, find: bandsFindings },
  "searchConsole.keywords": { general: false, find: keywordsFindings },
  "searchConsole.pages": { general: false, find: pagesFindings },
  "searchConsole.places": { general: false, find: placesFindings },
  // Indexing and a reason's own page since 18 November 2026 (search-console-indexing-v1-plan-2026-11-18.md).
  "searchConsole.indexing": { general: false, find: indexingFindings },
  "searchConsole.indexingReason": { general: false, find: reasonFindings },
  "searchConsole.volatility": { general: false, find: volatilityFindings },
  // Tracked keywords and Tracked pages since 18 November 2026 (search-console-tracked-way-1-plan-2026-11-18.md).
  "searchConsole.trackedKeywords": { general: false, find: trackedFindings("keywords") },
  "searchConsole.trackedPages": { general: false, find: trackedFindings("pages") },
  // Shown but not clicked since 20 November 2026 (search-console-shown-but-not-clicked-way-2-plan-2026-11-20.md).
  "searchConsole.lowCtr": { general: false, find: lowCtrFindings },
  // Keyword cannibalisation (Pages competing until 20 November 2026; search-console-keyword-cannibalisation-way-3-plan-2026-11-20.md).
  "searchConsole.competing": { general: false, find: cannibalisationFindings },
  // Rich results since 20 November 2026 (search-console-breakdowns-plan-2026-11-20.md).
  "searchConsole.appearance": { general: false, find: looksFindings },
};
