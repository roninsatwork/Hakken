import { auditPageFindings, pageLinkersFindings } from "./insightsCentrality";
import type { FindingFact as VsFact } from "../findings";
import { MEASURES as VS_MEASURES } from "../measures";
import * as vsShared from "./shared";
import type { OwnFound, Row } from "./shared";

// ===========================================================================
// Visibility's second half (ask-hakken-every-chart-page-plan-2026-11-03.md, section 10): Google results (Above you,
// Search features, Wins and losses, Your searches), Competitors (Side by side, Market map, A rival), AI answers (AI
// demand, Mentions, Share of voice), Brand radar, Reviews (Your reviews,
// Against rivals), the Overview and Site audit. Its own block, built beside the first half's (Backlinks,
// Keywords, Keyword research): only these rules, and the keys they are registered under in `VISIBILITY_OWN`, are its.
//
// Visibility's figures come from checks on set days, a month apart for a website and its rivals: a period of the date
// menu holds one check, two or none. So each rule compares what the page shows with the check before the dates (the
// panels' own "before"), with the rivals at the same check, or with the rest of the list, and says nothing where
// neither is held. Every name is the reader's own: the page hands it, in its own words. Never money: what adverts
// would cost, a click's price or what visits would be worth are our data supplier's guesses (decision 4; Anthony,
// 2026-11-03: "Take it off", then "Yes, all of it").
// ===========================================================================

const vsNum = (value: unknown): number | null => (typeof value === "number" && Number.isFinite(value) ? value : null);
const vsText = (value: unknown, fallback: string): string => (typeof value === "string" && value.trim() ? value.trim() : fallback);
const vsRows = (value: unknown): Row[] => vsShared.rowsOf(value);
const vsPart = (data: Row, name: string): Row | null => (vsShared.isRow(data[name]) ? (data[name] as Row) : null);
/** A figure's unit, as the panel formats it: a place or a score keeps its tenth, a count is whole. */
function vsUnit(measure: string): VsFact["unit"] {
  const kind = VS_MEASURES[measure]?.kind;
  return kind === "percent" ? "percent" : kind === "place" || kind === "score" ? "score" : "count";
}
const vsShown = (measure: string, value: number) => (vsUnit(measure) === "count" ? Math.round(value) : vsShared.round1(value));
const vsWords = (measure: string) => VS_MEASURES[measure]?.words ?? measure;
/** The middle value of a list: the rival in the middle of the group, the website in the middle of the market. */
function vsMiddle(values: readonly number[]): number | null {
  const sorted = [...values].sort((left, right) => left - right);
  if (sorted.length === 0) return null;
  const at = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[at] : (sorted[at - 1] + sorted[at]) / 2;
}
/** How far two figures are apart, as a share of the larger: 0 the same, 1 one of them nothing. */
const vsGap = (value: number, other: number) => (Math.max(value, other) > 0 ? Math.abs(value - other) / Math.max(value, other) : 0);

/**
 * One figure set beside another's at the same check, said with both names: a rival's, the group's middle, the searches
 * checked, the span before. The first name is the subject: yours, or a rival's beside its reference.
 */
export function vsBeside(list: string, name: string, measure: string, value: number, mean: number, other: string, score: number): OwnFound {
  const kind = value >= mean ? "rowAbove" : "rowBelow";
  const shown = vsShown(measure, value);
  const reference = vsShown(measure, mean);
  return {
    id: `${kind}:${list}:${measure}:${name}:${other}`, kind, list, score,
    params: { name, measure, value: shown, mean: reference, against: "other", other, ...(VS_MEASURES[measure]?.lessIsBetter ? { lessIsBetter: 1 } : {}) },
    facts: [
      { key: "value", value: shown, unit: vsUnit(measure), label: `${name}: ${vsWords(measure)}` },
      { key: "mean", value: reference, unit: vsUnit(measure), label: `${other}: ${vsWords(measure)}` },
    ],
  };
}

/** A figure against the check before, with another's change beside it where it matters (a rival, the other group). */
export function vsMoved(list: string, name: string, measure: string, now: number, before: number, score: number, other?: { name: string; change: number }): OwnFound {
  const change = (now - before) / before;
  const kind = change >= 0 ? "movedUp" : "movedDown";
  const size = vsShared.round1(Math.abs(change) * 100);
  return {
    id: `${kind}:${list}:${measure}:${name}`, kind, list, score,
    params: {
      name, measure, now: vsShown(measure, now), before: vsShown(measure, before), change: size,
      ...(other ? { other: other.name, otherChange: vsShared.round1(Math.abs(other.change) * 100), otherWay: other.change >= 0 ? "up" : "down" } : {}),
    },
    facts: [
      { key: "now", value: vsShown(measure, now), unit: vsUnit(measure), label: `${name}: ${vsWords(measure)}, now` },
      { key: "before", value: vsShown(measure, before), unit: vsUnit(measure), label: `${name}: ${vsWords(measure)}, before` },
      { key: "change", value: size, unit: "percent", label: `${name}: how much ${vsWords(measure)} ${change >= 0 ? "rose" : "fell"}` },
    ],
  };
}

/** A rival's figure moving beside yours: "handles4u.co.uk: up to 45 mentions, from 30. You: 28, from 40". */
function vsRival(list: string, rival: string, measure: string, now: number, before: number, you: number, youBefore: number, score: number): OwnFound {
  const kind = now >= before ? "rivalUp" : "rivalDown";
  const unit = vsUnit(measure);
  const shown = (value: number) => vsShown(measure, value);
  return {
    id: `${kind}:${list}:${measure}:${rival}`, kind, list, score,
    params: { name: rival, measure, now: shown(now), before: shown(before), you: shown(you), youBefore: shown(youBefore) },
    facts: [
      { key: "now", value: shown(now), unit, label: `${rival}: ${vsWords(measure)}, now` },
      { key: "before", value: shown(before), unit, label: `${rival}: ${vsWords(measure)}, before` },
      { key: "you", value: shown(you), unit, label: `this website: ${vsWords(measure)}, now` },
      { key: "youBefore", value: shown(youBefore), unit, label: `this website: ${vsWords(measure)}, before` },
    ],
  };
}


/** A search's place that moved: "door handles: place 4, from 12", weighed by how many make the search. */
export function vsPlace(list: string, name: string, now: number, before: number, score: number): OwnFound {
  const kind = now < before ? "placeUp" : "placeDown";
  return {
    id: `${kind}:${list}:position:${name}`, kind, list, score,
    params: { name, measure: "position", now: vsShared.round1(now), before: vsShared.round1(before), moved: vsShared.round1(Math.abs(before - now)) },
    facts: [
      { key: "now", value: vsShared.round1(now), unit: "score", label: `${name}: place on Google, now` },
      { key: "before", value: vsShared.round1(before), unit: "score", label: `${name}: place on Google, before` },
    ],
  };
}

/** A change worth saying between two checks: this share of the figure before, and this many. */
const VS_LEAST_CHANGE = 0.05;
const VS_LEAST_COUNT = 3;
const vsMovedEnough = (now: number, before: number, least = VS_LEAST_COUNT) => before > 0 && Math.abs(now - before) >= least && Math.abs(now - before) / before >= VS_LEAST_CHANGE;
/** A gap to a rival worth saying: a fifth of the larger figure. */
const VS_LEAST_GAP = 0.2;
/** A part of a whole worth saying, and a whole too small to trust. */
const VS_LEAST_SHARE = 0.1;
const VS_LEAST_WHOLE = 5;

/** The newest check's figures and the check before's, as the dated Visibility pages hand them (`{ now, before, names }`). */
type VsFigures = { now: Row; before: Row | null; names: Row };
function vsFiguresOf(part: Row | null): VsFigures | null {
  if (!part || !vsShared.isRow(part.now)) return null;
  return { now: part.now as Row, before: vsShared.isRow(part.before) ? (part.before as Row) : null, names: vsShared.isRow(part.names) ? (part.names as Row) : {} };
}

/**
 * Each figure of a check against the check before, the biggest moves first: `fields` maps a figure to the measure it is
 * said as and the name the page shows it under.
 */
function vsChecksMoved(list: string, figures: VsFigures, fields: ReadonlyArray<{ field: string; measure: string; name: string; weight: number }>): OwnFound[] {
  if (!figures.before) return [];
  return fields.flatMap(({ field, measure, name, weight }) => {
    const now = vsNum(figures.now[field]);
    const before = vsNum(figures.before![field]);
    if (now === null || before === null || !vsMovedEnough(now, before)) return [];
    // A figure's weight says most what ranks first (visitors before AI Overviews); its size only a little: from 9 to 31
    // pages is no bigger news than visitors down a tenth.
    return [vsMoved(list, name, measure, now, before, weight * (0.9 + Math.min(0.4, Math.abs(now - before) / before)))];
  });
}

/** A rival as the dated pages hand them: its name and its figures now and at the check before the dates. */
type VsRival = { name: string; now: Row; before: Row | null };
const vsRivalsOf = (value: unknown): VsRival[] => vsRows(value).flatMap((row) => {
  const name = vsShared.named(row);
  return name && vsShared.isRow(row.now) ? [{ name, now: row.now as Row, before: vsShared.isRow(row.before) ? (row.before as Row) : null }] : [];
});

/**
 * Yours beside your rivals' on one figure at the same check: against the rival in the middle of the group where there
 * are three or more, else the one rival; worth saying from a fifth apart. Ranked by how far apart.
 */
function vsAgainstGroup(list: string, you: { name: string; figures: Row }, rivals: readonly VsRival[], field: string, measure: string, middleName: string, weight: number): OwnFound | null {
  const mine = vsNum(you.figures[field]);
  const theirs = rivals.map((rival) => ({ name: rival.name, value: vsNum(rival.now[field]) })).filter((one): one is { name: string; value: number } => one.value !== null);
  if (mine === null || theirs.length === 0) return null;
  const middle = theirs.length >= 3 ? vsMiddle(theirs.map((one) => one.value))! : theirs[0].value;
  const other = theirs.length >= 3 ? middleName : theirs[0].name;
  if (vsGap(mine, middle) < VS_LEAST_GAP) return null;
  return vsBeside(list, you.name, measure, mine, middle, other, weight * (0.8 + Math.min(0.7, vsGap(mine, middle))));
}

/**
 * The rival whose figure moved most between the check before the dates and the newest, beside your own move: worth
 * saying where it moved a twentieth or more and differently from yours.
 */
function vsRivalMoved(list: string, you: { figures: Row; before: Row | null }, rivals: readonly VsRival[], field: string, measure: string, weight: number): OwnFound | null {
  const mine = vsNum(you.figures[field]);
  const mineBefore = you.before ? vsNum(you.before[field]) : null;
  if (mine === null || mineBefore === null || mineBefore <= 0) return null;
  const yours = (mine - mineBefore) / mineBefore;
  const moves = rivals.flatMap((rival) => {
    const now = vsNum(rival.now[field]);
    const before = rival.before ? vsNum(rival.before[field]) : null;
    if (now === null || before === null || !vsMovedEnough(now, before)) return [];
    const change = (now - before) / before;
    return Math.abs(change - yours) >= VS_LEAST_CHANGE ? [{ rival, now, before, change, apart: Math.abs(change - yours) }] : [];
  }).sort((left, right) => right.apart - left.apart);
  const top = moves[0];
  return top ? vsRival(list, top.rival.name, measure, top.now, top.before, mine, mineBefore, weight * (0.9 + Math.min(0.8, top.apart))) : null;
}

// Google results' four pages left Visibility on 30 November 2026, with their rules (google-results-removal-2026-11-30.md).

// --- Competitors → Side by side (`competitors`). ---

/**
 * Your estimated visitors, searches ranked for, searches in the top 3 and linking websites beside the rival in the
 * middle of the group, the furthest apart first; the rival whose visitors moved most against yours over the dates; the
 * rival above you on most of the searches compared; and the rival that gained most new searches lately.
 */
function sideBySideFindings(data: Row): OwnFound[] {
  const part = vsPart(data, "group");
  if (!part || !vsShared.isRow(part.you)) return [];
  const you = part.you as Row;
  const youName = vsText(you.name, "This website");
  const names = vsShared.isRow(part.names) ? (part.names as Row) : {};
  const rivals = vsRivalsOf(part.rivals);
  const youFigures = { name: youName, figures: vsShared.isRow(you.now) ? (you.now as Row) : {} };
  const found: OwnFound[] = [];
  const middleName = vsText(names.middle, "The tracked website in the middle");
  const against = [
    { field: "estimatedTraffic", weight: 1.3 }, { field: "keywords", weight: 1 }, { field: "top3", weight: 1 }, { field: "referringDomains", weight: 0.9 },
  ].flatMap(({ field, weight }) => {
    const one = vsAgainstGroup("group", youFigures, rivals, field, field, middleName, weight);
    return one ? [one] : [];
  }).sort((left, right) => right.score - left.score);
  found.push(...against.slice(0, 3));
  // Over the dates: each line of the chart, its newest check against the check before the dates (or its first in them).
  const lines = vsPart(part, "lines");
  const lineOfYou = lines ? vsPart(lines, "you") : null;
  const move = lineOfYou && vsShared.isRow(lineOfYou.now)
    ? vsRivalMoved("moved", { figures: lineOfYou.now as Row, before: vsShared.isRow(lineOfYou.before) ? (lineOfYou.before as Row) : null }, vsRivalsOf(lines!.rivals), "estimatedTraffic", "estimatedTraffic", 1.2)
    : null;
  if (move) found.push(move);
  // Searches compared: the rival above you on most, against the searches you are above it on.
  const beats = vsRows(part.compared).filter((row) => vsShared.named(row) && (vsNum(row.comparedOn) ?? 0) >= VS_LEAST_WHOLE)
    .sort((left, right) => ((right.beatsYouOn as number) - (right.youBeatOn as number)) - ((left.beatsYouOn as number) - (left.youBeatOn as number)))[0];
  if (beats && (beats.beatsYouOn as number) > (beats.youBeatOn as number)) {
    found.push(vsBeside("compared", vsShared.named(beats)!, "aboveYou", beats.beatsYouOn as number, beats.youBeatOn as number, vsText(names.youAbove, "You above it"), 1 + Math.min(0.5, (beats.beatsYouOn as number) / (beats.comparedOn as number))));
  }
  // What the rivals did lately: the one with the most new searches, against the rival in the middle.
  const lately = vsRows(part.lately).filter((row) => vsShared.named(row) && vsNum(row.newSearches) !== null).sort((left, right) => (right.newSearches as number) - (left.newSearches as number));
  if (lately.length >= 2 && (lately[0].newSearches as number) >= VS_LEAST_WHOLE * 2) {
    const middle = vsMiddle(lately.map((row) => row.newSearches as number)) ?? 0;
    if (vsGap(lately[0].newSearches as number, middle) >= VS_LEAST_GAP) found.push(vsBeside("lately", vsShared.named(lately[0])!, "newSearches", lately[0].newSearches as number, middle, middleName, 0.9));
  }
  return found;
}

// --- Competitors → Market map (`competitors/map`): the newest check, no dates. ---

/**
 * A website you don't watch sharing more of your searches than any rival you do; your visitors for each search ranked
 * for against the market's middle; your estimated visitors against the market's middle; and the websites in your
 * market getting more visitors than you.
 */
function marketMapFindings(data: Row): OwnFound[] {
  const part = vsPart(data, "market");
  if (!part) return [];
  const names = vsShared.isRow(part.names) ? (part.names as Row) : {};
  const you = vsPart(part, "you");
  if (!you) return [];
  const youName = vsText(you.name, "This website");
  const found: OwnFound[] = [];
  // The page hands the rival and the website it doesn't watch sharing most with you, and the market's middle, worked
  // out over every website in its market: a long market's list reaches the eye cut short.
  const outsider = vsPart(part, "outsider");
  const rival = vsPart(part, "rival");
  const outsiderShared = outsider && vsShared.named(outsider) ? vsNum(outsider.sharedKeywords) : null;
  const rivalShared = rival && vsShared.named(rival) ? vsNum(rival.sharedKeywords) : null;
  if (outsiderShared !== null && outsiderShared > 0 && (rivalShared === null || outsiderShared > rivalShared)) {
    found.push(rivalShared !== null
      ? vsBeside("shared", vsShared.named(outsider!)!, "sharedKeywords", outsiderShared, rivalShared, vsShared.named(rival!)!, 1.3)
      : vsBeside("shared", vsShared.named(outsider!)!, "sharedKeywords", outsiderShared, vsNum(you.keywords) ?? 0, youName, 1.2));
  }
  const middleName = vsText(names.middle, "The website in the middle of your market");
  const middle = vsPart(part, "middle");
  const measured = middle ? vsNum(middle.websites) ?? 0 : 0;
  const mineKeywords = vsNum(you.keywords);
  const mineTraffic = vsNum(you.traffic);
  if (middle && measured >= 3 && mineKeywords && mineTraffic !== null) {
    const perSearch = vsNum(middle.perSearch);
    const mine = mineTraffic / mineKeywords;
    if (perSearch !== null && vsGap(mine, perSearch) >= VS_LEAST_GAP) found.push(vsBeside("perSearch", youName, "visitsPerSearch", mine, perSearch, middleName, 1.1 + Math.min(0.5, vsGap(mine, perSearch))));
    const traffic = vsNum(middle.traffic);
    if (traffic !== null && vsGap(mineTraffic, traffic) >= VS_LEAST_GAP) found.push(vsBeside("traffic", youName, "estimatedTraffic", mineTraffic, traffic, middleName, 1 + Math.min(0.5, vsGap(mineTraffic, traffic))));
    const more = vsNum(middle.more);
    if (more !== null && more > 0) found.push(vsShared.partOf("more", vsText(names.more, "Websites in your market with more visitors than you"), "websites", more, measured, 0.8 + more / measured / 2));
    // Your organic keywords against the market's middle (competitor-overview-plan-2026-12-01.md: a real press on Ronins'
    // market found three things, where the eye must find four).
    const keywords = vsNum(middle.keywords);
    if (keywords !== null && vsGap(mineKeywords, keywords) >= VS_LEAST_GAP) found.push(vsBeside("keywords", youName, "keywords", mineKeywords, keywords, middleName, 1 + Math.min(0.5, vsGap(mineKeywords, keywords))));
  }
  // How much of your list the competitor you track sharing most ranks for too.
  if (rivalShared !== null && rivalShared > 0 && mineKeywords && mineKeywords >= VS_LEAST_WHOLE) {
    found.push(vsShared.partOf("rivalShared", vsShared.named(rival!)!, "keywords", Math.min(rivalShared, mineKeywords), mineKeywords, 0.85 + Math.min(rivalShared, mineKeywords) / mineKeywords / 2));
  }
  return found;
}

// --- Competitors → an organic competitor's own page (`competitors/map/website`): the newest check, no dates. ---

/**
 * Its keywords and visits against yours, its visits for each keyword against yours, the keywords it shares with you
 * against the competitor you track sharing most, how much of your list it ranks for too, and how many of the websites
 * beside it get more visits (competitor-overview-plan-2026-12-01.md).
 */
function organicCompetitorFindings(data: Row): OwnFound[] {
  const part = vsPart(data, "organicCompetitor");
  if (!part) return [];
  const name = vsText(part.name, "");
  const you = vsPart(part, "you");
  if (!name || !you) return [];
  const names = vsShared.isRow(part.names) ? (part.names as Row) : {};
  const youName = vsText(you.name, "Your website");
  const found: OwnFound[] = [];
  const [theirKeywords, theirTraffic, shared] = [vsNum(part.keywords), vsNum(part.traffic), vsNum(part.sharedKeywords)];
  const [yourKeywords, yourTraffic] = [vsNum(you.keywords), vsNum(you.traffic)];
  for (const [measure, theirs, yours, weight] of [["estimatedTraffic", theirTraffic, yourTraffic, 1.3], ["keywords", theirKeywords, yourKeywords, 1.2]] as const) {
    if (theirs !== null && yours !== null && vsGap(theirs, yours) >= VS_LEAST_GAP) found.push(vsBeside("figures", name, measure, theirs, yours, youName, weight * (0.8 + vsGap(theirs, yours))));
  }
  if (theirKeywords && theirTraffic !== null && yourKeywords && yourTraffic !== null) {
    const [theirs, yours] = [theirTraffic / theirKeywords, yourTraffic / yourKeywords];
    if (vsGap(theirs, yours) >= VS_LEAST_GAP) found.push(vsBeside("perSearch", name, "visitsPerSearch", theirs, yours, youName, 1 + Math.min(0.5, vsGap(theirs, yours))));
  }
  const competitors = vsRows(part.competitors).filter((row) => vsShared.named(row));
  const closest = competitors.filter((row) => vsNum(row.sharedKeywords) !== null).sort((left, right) => (right.sharedKeywords as number) - (left.sharedKeywords as number))[0];
  if (shared !== null && closest && vsGap(shared, closest.sharedKeywords as number) >= VS_LEAST_GAP) {
    found.push(vsBeside("shared", name, "sharedKeywords", shared, closest.sharedKeywords as number, vsShared.named(closest)!, 1.1));
  }
  if (shared !== null && yourKeywords !== null && yourKeywords >= VS_LEAST_WHOLE && shared > 0) {
    found.push(vsShared.partOf("inCommon", vsText(names.keywordsInCommon, "Your keywords it ranks for too"), "keywords", Math.min(shared, yourKeywords), yourKeywords, 0.9 + Math.min(shared, yourKeywords) / yourKeywords / 2));
  }
  const beside = [yourTraffic, ...competitors.map((row) => vsNum(row.traffic))].filter((value): value is number => value !== null);
  if (theirTraffic !== null && beside.length >= VS_LEAST_COUNT) {
    const more = beside.filter((value) => value > theirTraffic).length;
    if (more > 0) found.push(vsShared.partOf("more", vsText(names.moreVisitsBeside, "You and your tracked websites with more visits from Google"), "websites", more, beside.length, 0.8 + more / beside.length / 2));
  }
  return found;
}

// --- Competitors → A rival (`competitors/rival`). ---

/**
 * The figure where the rival is furthest from you; its visitors over the dates against yours; the searches it ranks
 * above you on, of all you share; and the shared search it leads on by most places, among those most searched.
 */
function rivalFindings(data: Row): OwnFound[] {
  const part = vsPart(data, "rival");
  if (!part) return [];
  const rival = vsText(part.name, "");
  const names = vsShared.isRow(part.names) ? (part.names as Row) : {};
  const youName = vsText(names.you, "This website");
  if (!rival || !vsShared.isRow(part.theirs) || !vsShared.isRow(part.yours)) return [];
  const theirs = part.theirs as Row;
  const yours = part.yours as Row;
  const found: OwnFound[] = [];
  const gaps = ["estimatedTraffic", "keywords", "referringDomains", "domainRank"].flatMap((field) => {
    const them = vsNum(theirs[field]);
    const me = vsNum(yours[field]);
    return them !== null && me !== null && vsGap(me, them) >= VS_LEAST_GAP ? [vsBeside("figures", youName, field, me, them, rival, (field === "estimatedTraffic" ? 1.3 : 1) * (0.8 + vsGap(me, them)))] : [];
  }).sort((left, right) => right.score - left.score);
  found.push(...gaps.slice(0, 2));
  // Visitors over the dates: the first and the newest point of each line.
  const line = (value: unknown) => vsRows(value).filter((row) => vsNum(row.estimatedTraffic) !== null);
  const mine = line(part.yourLine);
  const their = line(part.theirLine);
  if (mine.length >= 2 && their.length >= 2) {
    const [mineFirst, mineLast, theirFirst, theirLast] = [mine[0], mine[mine.length - 1], their[0], their[their.length - 1]].map((row) => row.estimatedTraffic as number);
    if (theirFirst > 0 && mineFirst > 0 && vsMovedEnough(theirLast, theirFirst) && Math.abs((theirLast - theirFirst) / theirFirst - (mineLast - mineFirst) / mineFirst) >= VS_LEAST_CHANGE) {
      found.push(vsRival("lines", rival, "estimatedTraffic", theirLast, theirFirst, mineLast, mineFirst, 1.25));
    }
  }
  const sharedAll = vsNum(part.sharedAll);
  const ahead = vsNum(part.theyLead);
  // Only where the table holds the searches it leads on: a shared list not held yet is no "none".
  if (sharedAll !== null && ahead !== null && ahead > 0 && sharedAll >= VS_LEAST_WHOLE) found.push(vsShared.partOf("shared", vsText(names.theyLead, `Searches where ${rival} ranks above you`), "sharedKeywords", ahead, sharedAll, 1 + ahead / sharedAll / 2));
  const lead = vsRows(part.shared).filter((row) => typeof row.keyword === "string" && vsNum(row.theirPosition) !== null)
    .map((row) => ({ row, apart: (vsNum(row.yourPosition) ?? 101) - (row.theirPosition as number), volume: vsNum(row.volume) ?? 0 }))
    .filter((one) => one.apart >= VS_LEAST_COUNT)
    .sort((left, right) => Math.min(20, right.apart) * Math.sqrt(right.volume + 1) - Math.min(20, left.apart) * Math.sqrt(left.volume + 1))[0];
  if (lead && vsNum(lead.row.yourPosition) !== null) found.push(vsBeside("lead", lead.row.keyword as string, "placeOnGoogle", lead.row.yourPosition as number, lead.row.theirPosition as number, rival, 0.9));
  // What it did last month against your competitors' average (competitor-comparison-plan-2026-12-01.md): the biggest gap.
  const lately = vsPart(part, "lately");
  const average = lately ? vsPart(lately, "average") : null;
  if (lately && average) {
    const competitors = vsText(names.competitorsAverage, "Your tracked websites on average");
    const moved = ["newSearches", "climbed", "fell"].flatMap((field) => {
      const theirs = vsNum(lately[field]);
      const middle = vsNum(average[field]);
      return theirs !== null && middle !== null && vsGap(theirs, middle) >= VS_LEAST_GAP ? [{ field, theirs, middle, gap: vsGap(theirs, middle) }] : [];
    }).sort((left, right) => right.gap - left.gap)[0];
    if (moved) found.push(vsBeside("lately", rival, moved.field === "newSearches" ? "newSearches" : moved.field === "climbed" ? "rankedUp" : "rankedDown", moved.theirs, moved.middle, competitors, 0.85 + Math.min(0.4, moved.gap)));
  }
  return found;
}

// --- AI answers → Mentions (`ai/mentions`). ---

/**
 * The assistant naming you most against the one naming you least; each assistant's answers naming you over the dates,
 * the biggest move first, beside the one that moved most the other way; the questions no assistant names you on; and
 * the answers warning against you.
 */
function aiMentionsFindings(data: Row): OwnFound[] {
  const part = vsPart(data, "mentions");
  if (!part) return [];
  const names = vsShared.isRow(part.names) ? (part.names as Row) : {};
  const engines = vsRows(part.engines).filter((row) => vsShared.named(row) && (vsNum(row.asked) ?? 0) >= VS_LEAST_WHOLE);
  const found: OwnFound[] = [];
  const rate = (row: Row) => (100 * (row.named as number)) / (row.asked as number);
  if (engines.length >= 2) {
    const sorted = [...engines].sort((left, right) => rate(right) - rate(left));
    const [most, least] = [sorted[0], sorted[sorted.length - 1]];
    if (rate(most) - rate(least) >= 10) found.push(vsBeside("engines", vsShared.named(least)!, "namedSharePercent", rate(least), rate(most), vsShared.named(most)!, 1.2 + Math.min(0.5, (rate(most) - rate(least)) / 100)));
  }
  // Over the dates: each assistant's answers naming you at the first check in them (or before them) and the newest.
  const moves = vsRows(part.moved).filter((row) => vsShared.named(row) && vsNum(row.named) !== null && vsNum(row.namedBefore) !== null && (row.namedBefore as number) > 0)
    .map((row) => ({ row, change: ((row.named as number) - (row.namedBefore as number)) / (row.namedBefore as number) }))
    .filter((one) => Math.abs((one.row.named as number) - (one.row.namedBefore as number)) >= 2)
    .sort((left, right) => Math.abs(right.change) - Math.abs(left.change));
  const top = moves[0];
  if (top) {
    const other = moves.find((one) => Math.sign(one.change) !== Math.sign(top.change));
    found.push(vsMoved("moved", vsShared.named(top.row)!, "named", top.row.named as number, top.row.namedBefore as number, 1.3, other ? { name: vsShared.named(other.row)!, change: other.change } : undefined));
  }
  // An assistant that named you in none of its answers at the check before and names you now: no share of nought to say.
  const fresh = vsRows(part.moved).filter((row) => vsShared.named(row) && (vsNum(row.named) ?? 0) >= 2 && vsNum(row.namedBefore) === 0)
    .sort((left, right) => (right.named as number) - (left.named as number))[0];
  if (fresh) found.push(vsBeside("fresh", vsShared.named(fresh)!, "named", fresh.named as number, 0, vsText(names.before, "The check before"), 1.25));
  const questions = vsNum(part.questions) ?? 0;
  const never = vsNum(part.neverNamed);
  if (never !== null && questions >= VS_LEAST_WHOLE && never / questions >= VS_LEAST_SHARE) found.push(vsShared.partOf("questions", vsText(names.never, "Questions no assistant names you on"), "questions", never, questions, 1 + never / questions / 2));
  const warned = vsNum(part.warned) ?? 0;
  const asked = engines.reduce((sum, row) => sum + (row.asked as number), 0);
  if (warned > 0 && asked > 0) found.push(vsShared.partOf("warned", vsText(names.warned, "Answers warning against you"), "aiAnswers", warned, asked, 1.4));
  return found;
}

// --- AI answers → Share of voice (`ai/share-of-voice`): the newest answers, no dates. ---

/**
 * Your share of the mentions across every assistant against the rival with the most; the assistant where a rival beats
 * you by most; and the assistant where you lead by most.
 */
function shareOfVoiceFindings(data: Row): OwnFound[] {
  const part = vsPart(data, "voice");
  if (!part) return [];
  const engines = vsRows(part.engines).filter((row) => vsShared.named(row));
  const sitesOf = (engine: Row) => vsRows(engine.websites).filter((row) => vsShared.named(row) && vsNum(row.named) !== null);
  const totals = new Map<string, { you: boolean; named: number }>();
  let all = 0;
  for (const engine of engines) for (const site of sitesOf(engine)) {
    const held = totals.get(vsShared.named(site)!) ?? { you: site.you === 1, named: 0 };
    held.named += site.named as number;
    totals.set(vsShared.named(site)!, held);
    all += site.named as number;
  }
  const found: OwnFound[] = [];
  const you = [...totals.entries()].find(([, entry]) => entry.you);
  if (!you || all < VS_LEAST_WHOLE * 2) return [];
  const [youName, mine] = you;
  const leader = [...totals.entries()].filter(([, entry]) => !entry.you).sort((left, right) => right[1].named - left[1].named)[0];
  if (leader) found.push(vsBeside("all", youName, "voiceSharePercent", (100 * mine.named) / all, (100 * leader[1].named) / all, leader[0], 1.3));
  // Each assistant: your share against the rival with the most there.
  const apart = engines.flatMap((engine) => {
    const sites = sitesOf(engine);
    const total = sites.reduce((sum, site) => sum + (site.named as number), 0);
    const me = sites.find((site) => site.you === 1);
    const best = sites.filter((site) => site.you !== 1).sort((left, right) => (right.named as number) - (left.named as number))[0];
    if (!me || !best || total < VS_LEAST_WHOLE) return [];
    const share = (100 * (me.named as number)) / total;
    const theirs = (100 * (best.named as number)) / total;
    return [{ engine: vsShared.named(engine)!, share, theirs, rival: vsShared.named(best)!, gap: share - theirs, total }];
  });
  const behind = apart.filter((one) => one.gap < 0).sort((left, right) => left.gap - right.gap)[0];
  const ahead = apart.filter((one) => one.gap > 0).sort((left, right) => right.gap - left.gap)[0];
  if (behind) found.push(vsBeside("engines", `${youName} · ${behind.engine}`, "voiceSharePercent", behind.share, behind.theirs, behind.rival, 1.2 + Math.min(0.5, -behind.gap / 100)));
  if (ahead && ahead.gap >= 10) found.push(vsBeside("engines", `${youName} · ${ahead.engine}`, "voiceSharePercent", ahead.share, ahead.theirs, ahead.rival, 0.9 + Math.min(0.3, ahead.gap / 100)));
  // An assistant that never names you while it names rivals.
  const silent = apart.find((one) => one.share === 0 && one.theirs > 0);
  if (silent && silent !== behind) found.push(vsBeside("silent", `${youName} · ${silent.engine}`, "voiceSharePercent", 0, silent.theirs, silent.rival, 1.1));
  return found;
}

// --- Brand radar (`radar`): monthly, the last 12 months; no dates. ---

/**
 * Your mentions against the month before, beside the rival that moved most the other way; your share against the
 * leader's; the questions naming rivals and not you; and the pages cited, yours against the rival's most.
 */
function brandRadarFindings(data: Row): OwnFound[] {
  const part = vsPart(data, "radar");
  if (!part) return [];
  const names = vsShared.isRow(part.names) ? (part.names as Row) : {};
  const businesses = vsRows(part.businesses).filter((row) => vsShared.named(row) && vsNum(row.mentions) !== null);
  const you = businesses.find((row) => row.you === 1);
  if (!you) return [];
  const youName = vsShared.named(you)!;
  const rivals = businesses.filter((row) => row.you !== 1);
  const found: OwnFound[] = [];
  const mine = you.mentions as number;
  const mineBefore = vsNum(you.before);
  if (mineBefore !== null && mineBefore > 0) {
    const yours = (mine - mineBefore) / mineBefore;
    const rival = rivals.filter((row) => (vsNum(row.before) ?? 0) > 0 && vsMovedEnough(row.mentions as number, row.before as number))
      .map((row) => ({ row, change: ((row.mentions as number) - (row.before as number)) / (row.before as number) }))
      .sort((left, right) => Math.abs(right.change - yours) - Math.abs(left.change - yours))[0];
    if (rival && Math.abs(rival.change - yours) >= VS_LEAST_CHANGE * 2) found.push(vsRival("moved", vsShared.named(rival.row)!, "aiMentions", rival.row.mentions as number, rival.row.before as number, mine, mineBefore, 1.4));
    else if (vsMovedEnough(mine, mineBefore)) found.push(vsMoved("moved", youName, "aiMentions", mine, mineBefore, 1.3));
  }
  const total = businesses.reduce((sum, row) => sum + (row.mentions as number), 0);
  const leader = [...rivals].sort((left, right) => (right.mentions as number) - (left.mentions as number))[0];
  if (leader && total >= VS_LEAST_WHOLE * 2) found.push(vsBeside("share", youName, "voiceSharePercent", (100 * mine) / total, (100 * (leader.mentions as number)) / total, vsShared.named(leader)!, 1.2));
  const questions = vsRows(part.questions).filter((row) => typeof row.question === "string");
  const allQuestions = vsNum(part.questionsAll) ?? questions.length;
  const without = vsNum(part.rivalsNotYou);
  if (without !== null && allQuestions >= VS_LEAST_WHOLE && without / allQuestions >= VS_LEAST_SHARE) found.push(vsShared.partOf("questions", vsText(names.rivalsNotYou, "Questions naming tracked websites and not you"), "questions", without, allQuestions, 1.1 + without / allQuestions / 2));
  const cited = rivals.filter((row) => vsNum(row.pagesCited) !== null).sort((left, right) => (right.pagesCited as number) - (left.pagesCited as number))[0];
  const mineCited = vsNum(you.pagesCited) ?? 0;
  if (cited && (cited.pagesCited as number) >= VS_LEAST_COUNT && vsGap(mineCited, cited.pagesCited as number) >= VS_LEAST_GAP) found.push(vsBeside("cited", youName, "overviewCitedPages", mineCited, cited.pagesCited as number, vsShared.named(cited)!, 1));
  return found;
}

// Web mentions came off Visibility on 30 November 2026, with its rules (web-mentions-removal-2026-11-30.md).

// --- Reviews (`reviews`), redone on 1 December 2026 (reviews-redo-plan-2026-12-01.md): the last 12 months, whatever the dates. ---

/**
 * New reviews in the last 12 months against the competitors'; the rating, the replies and the 5-star share each against
 * the competitors'; the reviews still waiting for a reply, of all held; the low ones, of all held; and the reviews at the
 * end of the 12 months against the start.
 */
function yourReviewsFindings(data: Row): OwnFound[] {
  const part = vsPart(data, "reviews");
  if (!part) return [];
  const names = vsShared.isRow(part.names) ? (part.names as Row) : {};
  const business = vsText(names.business, "This business");
  const theirs = vsShared.isRow(part.competitors) ? (part.competitors as Row) : {};
  const found: OwnFound[] = [];
  const fresh = vsNum(part.new12Months) ?? 0;
  const theirsNew = vsNum(theirs.new12Months);
  const count = vsNum(theirs.count) ?? 0;
  if (count > 0 && theirsNew !== null && (fresh > 0 || theirsNew > 0)) found.push(vsBeside("new", business, "newReviews", fresh, theirsNew, "Your competitors together", 1.4));
  const rating = vsNum(part.rating);
  const high = vsNum(theirs.ratingHigh);
  if (rating !== null && high !== null && Math.abs(rating - high) >= 0.1) found.push(vsBeside("rating", business, "rating", rating, high, "Your best-rated competitor", 1.2));
  const held = vsNum(part.held) ?? 0;
  const replied = vsNum(part.replied) ?? 0;
  const mostReplied = vsShared.isRow(theirs.mostReplied) ? (theirs.mostReplied as Row) : null;
  if (held >= VS_LEAST_COUNT && mostReplied && vsNum(mostReplied.percent) !== null) {
    const mine = (100 * replied) / held;
    if (Math.abs(mine - (mostReplied.percent as number)) >= 20) found.push(vsBeside("replied", business, "repliedSharePercent", mine, mostReplied.percent as number, vsText(mostReplied.name, "The competitor replying most"), 1.3));
  }
  const waiting = vsNum(part.waiting) ?? 0;
  if (waiting >= 2 && held >= VS_LEAST_WHOLE && waiting / held >= VS_LEAST_SHARE) found.push(vsShared.partOf("waiting", "Waiting for a reply", "reviews", waiting, held, 1.1 + waiting / held / 2));
  const five = vsNum(part.fiveStarPercent);
  const theirsFive = vsNum(theirs.fiveStarPercent);
  if (five !== null && theirsFive !== null && Math.abs(five - theirsFive) >= 5) found.push(vsBeside("fiveStar", business, "fiveStarSharePercent", five, theirsFive, "Your competitors together", 1));
  const low = vsNum(part.oneToThreeStars) ?? 0;
  if (low >= 2 && held >= VS_LEAST_WHOLE) found.push(vsShared.partOf("low", "Reviews of 1 to 3 stars", "reviews", low, held, 0.9 + low / held));
  const months = vsRows(data.months).filter((row) => vsNum(row.total) !== null);
  const first = months[0];
  const last = months[months.length - 1];
  if (first && last && first !== last && vsMovedEnough(last.total as number, first.total as number)) found.push(vsMoved("months", business, "reviews", last.total as number, first.total as number, 1));
  return found;
}

// --- Reviews → Review sentiment (`reviews/say`), redone on 1 December 2026. ---

/**
 * The topics your reviews praise most, of all your reviews; the complaints; the topic your competitors' reviews mention
 * most beside your praise of it; and the reviews with words, of all held. Competitors' figures are Google's count of the
 * reviews that mention a topic: their words aren't kept, so they never count as praise.
 */
function reviewSentimentFindings(data: Row): OwnFound[] {
  const topics = vsRows(data.topics).filter((row) => typeof row.topic === "string");
  const reviews = vsNum(data.reviews) ?? 0;
  if (topics.length === 0 || reviews === 0) return [];
  const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
  const found: OwnFound[] = [];
  const praised = topics.filter((row) => (vsNum(row.praise) ?? 0) > 0).sort((left, right) => (right.praise as number) - (left.praise as number));
  for (const [at, row] of praised.slice(0, 3).entries()) {
    found.push(vsShared.partOf("praise", `Praise for ${row.topic as string}`, "reviews", row.praise as number, reviews, 1.4 - at * 0.15 + (row.praise as number) / reviews / 2));
  }
  const complaints = topics.reduce((sum, row) => sum + (vsNum(row.complaints) ?? 0), 0);
  const worst = topics.filter((row) => (vsNum(row.complaints) ?? 0) > 0).sort((left, right) => (right.complaints as number) - (left.complaints as number))[0];
  if (worst) found.push(vsShared.partOf("complaints", `Complaints about ${worst.topic as string}`, "reviews", worst.complaints as number, reviews, 1.5));
  const theirs = topics.filter((row) => (vsNum(row.competitors) ?? 0) > (vsNum(row.praise) ?? 0)).sort((left, right) => ((right.competitors as number) - (right.praise as number)) - ((left.competitors as number) - (left.praise as number)))[0];
  if (theirs && (theirs.competitors as number) >= VS_LEAST_COUNT) found.push(vsBeside("theirs", capital(theirs.topic as string), "reviews", theirs.praise as number, theirs.competitors as number, "Your competitors' reviews mentioning it", 1.2));
  const words = vsNum(data.withWords);
  if (words !== null && complaints === 0 && reviews >= VS_LEAST_COUNT) found.push(vsShared.partOf("read", "Reviews with words", "reviews", words, reviews, 0.8));
  return found;
}

// --- Reviews → Competitor reviews (`reviews/rivals`), redone on 1 December 2026. ---

/** Your reviews in all, rating, new reviews in the last 12 months, 5-star share and replies, each against the competitor best at it. */
function reviewsRivalsFindings(data: Row): OwnFound[] {
  const rows = vsRows(vsPart(data, "group")?.businesses).filter((row) => vsShared.named(row));
  const you = rows.find((row) => row.you === 1 && row.google === 1) ?? rows.find((row) => row.you === 1);
  if (!you) return [];
  const youName = vsShared.named(you)!;
  // Like with like: your Google profile against the competitors' Google profiles, a page elsewhere against its kind.
  const rivals = rows.filter((row) => row.you !== 1 && (you.google !== 1 || row.google === 1));
  const found: OwnFound[] = [];
  const best = (field: string) => rivals.filter((row) => vsNum(row[field]) !== null).sort((left, right) => (right[field] as number) - (left[field] as number))[0];
  const reviews = vsNum(you.reviews);
  const most = best("reviews");
  if (reviews !== null && most && vsGap(reviews, most.reviews as number) >= VS_LEAST_GAP) found.push(vsBeside("reviews", youName, "reviews", reviews, most.reviews as number, vsShared.named(most)!, 1.3));
  const rating = vsNum(you.rating);
  const topRating = best("rating");
  if (rating !== null && topRating && Math.abs(rating - (topRating.rating as number)) >= 0.1) found.push(vsBeside("rating", youName, "rating", rating, topRating.rating as number, vsShared.named(topRating)!, 1.2 + Math.min(0.5, Math.abs(rating - (topRating.rating as number)))));
  const fresh = vsNum(you.new12Months);
  const busiest = best("new12Months");
  if (fresh !== null && busiest && (busiest.new12Months as number) > fresh) found.push(vsBeside("new", youName, "newReviews", fresh, busiest.new12Months as number, vsShared.named(busiest)!, 1.25));
  const replied = vsNum(you.repliedPercent);
  const replier = best("repliedPercent");
  if (replied !== null && replier && (replier.repliedPercent as number) - replied >= 20) found.push(vsBeside("replied", youName, "repliedSharePercent", replied, replier.repliedPercent as number, vsShared.named(replier)!, 1.15));
  const fiveOf = (row: Row) => (vsNum(row.fiveStars) !== null && (vsNum(row.reviews) ?? 0) > 0 ? (100 * (row.fiveStars as number)) / (row.reviews as number) : null);
  const mine = fiveOf(you);
  const theirs = rivals.map((row) => ({ row, share: fiveOf(row) })).filter((entry): entry is { row: Row; share: number } => entry.share !== null).sort((left, right) => right.share - left.share)[0];
  if (mine !== null && theirs && Math.abs(theirs.share - mine) >= 5) found.push(vsBeside("fiveStar", youName, "fiveStarSharePercent", mine, theirs.share, vsShared.named(theirs.row)!, 1));
  return found;
}

// --- The Overview (``). ---

/**
 * The headline figures against the check before the dates — estimated visitors, searches ranked for, the top 3,
 * linking websites, answers naming you — the biggest moves first; your visitors and searches beside the rival in the
 * middle of the group; and the rival sharing most of the searches bringing you visitors.
 */
function overviewFindings(data: Row): OwnFound[] {
  // The panels' figures, where the dates hold a check; the top competitors section shows whatever the dates.
  const figures = vsFiguresOf(vsPart(data, "headline"));
  const found: OwnFound[] = [];
  if (figures) {
    const host = vsText(figures.names.host, "This website");
    found.push(...vsChecksMoved("headline", figures, [
      { field: "estimatedTraffic", measure: "estimatedTraffic", name: host, weight: 1.4 },
      { field: "keywords", measure: "keywords", name: host, weight: 1.1 },
      { field: "top3", measure: "top3", name: host, weight: 1.1 },
      { field: "referringDomains", measure: "referringDomains", name: host, weight: 0.9 },
      { field: "aiOverviewRefs", measure: "aiOverviews", name: host, weight: 0.9 },
    ]).sort((left, right) => right.score - left.score).slice(0, 3));
  }
  // The assistants: the one whose answers naming you moved most against the check before.
  const engines = vsRows(vsPart(data, "assistants")?.engines).filter((row) => vsShared.named(row) && vsNum(row.named) !== null && (vsNum(row.namedBefore) ?? 0) > 0)
    .filter((row) => Math.abs((row.named as number) - (row.namedBefore as number)) >= 2)
    .sort((left, right) => Math.abs((right.named as number) - (right.namedBefore as number)) - Math.abs((left.named as number) - (left.namedBefore as number)));
  if (engines[0]) found.push(vsMoved("assistants", vsShared.named(engines[0])!, "named", engines[0].named as number, engines[0].namedBefore as number, 1));
  // Beside the rivals, at their newest checks.
  const group = vsPart(data, "rivals");
  if (group) {
    const you = { name: vsText(group.youName, "This website"), figures: vsShared.isRow(group.you) ? (group.you as Row) : {} };
    const rivals = vsRows(group.rivals).flatMap((row) => (vsShared.named(row) ? [{ name: vsShared.named(row)!, now: row, before: null }] : []));
    const middle = vsText(group.middleName, "The tracked website in the middle");
    for (const [field, weight] of [["visits", 1.3], ["keywords", 1]] as const) {
      const one = vsAgainstGroup("rivals", you, rivals, field, field === "visits" ? "estimatedTraffic" : "keywords", middle, weight);
      if (one) found.push(one);
    }
    // The rival whose shared searches bring the most of your own visitors.
    const visits = vsNum(you.figures.visits);
    const sharing = vsRows(group.rivals).filter((row) => vsShared.named(row) && (vsNum(row.sharedVisits) ?? 0) > 0).sort((left, right) => (right.sharedVisits as number) - (left.sharedVisits as number))[0];
    if (sharing && visits && (sharing.sharedVisits as number) / visits >= 0.25) {
      found.push(vsShared.partOf("sharing", `${vsShared.named(sharing)!} · ${vsText(group.sharedName, "searches you share")}`, "estimatedTraffic", Math.round(sharing.sharedVisits as number), visits, 0.9 + (sharing.sharedVisits as number) / visits / 2));
    }
  }
  return found;
}

// Paid search left Visibility on 30 November 2026, with its rules (paid-search-removal-2026-11-30.md).

// --- Site audit (`audit`). ---

/**
 * Broken pages and the technical score against the crawl before; the problem on most pages, of the pages crawled; and
 * errors against warnings. Nothing from a crawl the website turned away, which read too little to judge.
 */
function auditFindings(data: Row): OwnFound[] {
  const part = vsPart(data, "crawl");
  if (!part || part.turnedAway === 1) return [];
  const crawled = vsNum(part.pagesCrawled) ?? 0;
  const names = vsShared.isRow(part.names) ? (part.names as Row) : {};
  const found: OwnFound[] = [];
  const checks = vsFiguresOf(vsPart(data, "crawls"));
  if (checks) {
    found.push(...vsChecksMoved("crawls", checks, [
      { field: "brokenPages", measure: "brokenPages", name: vsText(checks.names.host, "This website"), weight: 1.4 },
      { field: "onPageScore", measure: "onPageScore", name: vsText(checks.names.host, "This website"), weight: 1.2 },
      { field: "crawledPages", measure: "pagesCrawled", name: vsText(checks.names.host, "This website"), weight: 0.6 },
    ]));
  }
  if (crawled < VS_LEAST_WHOLE * 2) return found;
  const severity = { ERROR: 3, WARNING: 2, NOTICE: 1 } as Record<string, number>;
  const issues = vsRows(part.issues).filter((row) => vsShared.named(row) && (vsNum(row.pages) ?? 0) > 0);
  const worst = [...issues].sort((left, right) => (severity[String(right.severity)] ?? 0) * Math.sqrt(right.pages as number) - (severity[String(left.severity)] ?? 0) * Math.sqrt(left.pages as number))[0];
  if (worst && (worst.pages as number) / crawled >= 0.05) found.push(vsShared.partOf("issues", vsShared.named(worst)!, "pagesCrawled", worst.pages as number, crawled, 0.9 + (severity[String(worst.severity)] ?? 0) / 10 + Math.min(0.4, (worst.pages as number) / crawled)));
  const widest = [...issues].sort((left, right) => (right.pages as number) - (left.pages as number))[0];
  if (widest && widest !== worst && (widest.pages as number) / crawled >= 0.25) found.push(vsShared.partOf("issues", vsShared.named(widest)!, "pagesCrawled", widest.pages as number, crawled, 0.8));
  const errors = issues.filter((row) => row.severity === "ERROR").reduce((sum, row) => sum + (row.pages as number), 0);
  // Every page with an error, where more than the worst problem's: said once, never the same pages twice.
  if (errors > 0 && errors > ((worst?.severity === "ERROR" ? (worst.pages as number) : 0))) found.push(vsShared.partOf("errors", vsText(names.errors, "Pages with errors"), "pagesCrawled", Math.min(errors, crawled), crawled, 0.85));
  return found;
}

/** Visibility's second half's pages, by the eye's key for them: each says only its own. Joined into `VISIBILITY_OWN`. */
export const VISIBILITY_MARKET_OWN: Readonly<Record<string, { general: boolean; find: (data: Row) => OwnFound[] }>> = {
  "visibility.competitors": { general: false, find: sideBySideFindings },
  "visibility.competitorsMap": { general: false, find: marketMapFindings },
  "visibility.competitorsRival": { general: false, find: rivalFindings },
  "visibility.competitorsWebsite": { general: false, find: organicCompetitorFindings },
  "visibility.aiMentions": { general: false, find: aiMentionsFindings },
  // Generative Search's Mentions hands the eye the same figures (generative-search-mentions-plan-2026-11-24.md, G6).
  "generativeSearch.mentions": { general: false, find: aiMentionsFindings },
  "visibility.aiShare": { general: false, find: shareOfVoiceFindings },
  // Generative Search's Share of voice hands its eye the same figures, over the dates chosen (generative-search-share-of-voice-plan-2026-11-24.md, S4).
  "generativeSearch.share": { general: false, find: shareOfVoiceFindings },
  // A question's own page hands its eye the same shape, for its one question (generative-search-question-plan-2026-11-25.md, Q4).
  "generativeSearch.question": { general: false, find: shareOfVoiceFindings },
  "visibility.radarOverview": { general: false, find: brandRadarFindings },
  "visibility.reviews": { general: false, find: yourReviewsFindings },
  "visibility.reviewsSay": { general: false, find: reviewSentimentFindings },
  "visibility.reviewsRivals": { general: false, find: reviewsRivalsFindings },
  "visibility.overview": { general: false, find: overviewFindings },
  "visibility.audit": { general: false, find: auditFindings },
  // A page's own site audit and the pages that link to it (19 December 2026).
  "visibility.auditPage": { general: false, find: auditPageFindings },
  "visibility.auditLinkers": { general: false, find: pageLinkersFindings },
};
