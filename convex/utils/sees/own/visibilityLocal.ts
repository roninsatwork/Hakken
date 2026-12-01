import type { FindingFact } from "../findings";
import { isNumber, isRow, named, partWithFacts, rowsOf, withRowNames, type OwnFound, type Row } from "./shared";
import { vsBeside, vsMoved } from "./visibilityMarket";

/** Google's top three on the map: the local pack (`localMonths.ts`). */
const LOCAL_PACK = 3;

// ===========================================================================================================================
// Local (visibility-16-eyes, 22 November 2026; Anthony: "Yes, build them"; redone in local-redo-plan-2026-12-01.md):
// Google Business Profile, Local rankings, a search's own page, Local competitors and one business. Every screen shows
// the newest check and a 12-month chart whatever the dates, so its rules set your office beside your competitors and
// parts against their whole. Rival activity folded into Local competitors and Citations has no eye (1 December 2026).
// What each screen hands its eye is built in `eyeData/visibilityLocal.ts`; every rule runs on every period in
// `visibilityRestPeriods.test.ts`.
// ===========================================================================================================================

const partOf = (data: Row, name: string): Row => (isRow(data[name]) ? (data[name] as Row) : {});
const numberIn = (row: Row | undefined, field: string): number | null => (row && isNumber(row[field]) ? (row[field] as number) : null);
function nameIn(data: Row, key: string, fallback: string): string {
  const names = partOf(data, "names");
  return typeof names[key] === "string" && (names[key] as string).trim() ? (names[key] as string).trim() : fallback;
}
const mostFirst = (rows: readonly Row[], field: string) => rows.filter((row) => named(row) && isNumber(row[field])).sort((left, right) => (right[field] as number) - (left[field] as number));
const fewestFirst = (rows: readonly Row[], field: string) => [...mostFirst(rows, field)].reverse();
/** One figure beside another's, with more facts the writer needs beside it: how far away, which search. */
function besideWith(list: string, name: string, measure: string, value: number, mean: number, other: string, score: number, extra: FindingFact[] = []): OwnFound {
  const one = vsBeside(list, name, measure, value, mean, other, score);
  return { ...one, facts: [...one.facts, ...extra] };
}
/** Two figures far enough apart to say: a fifth of the larger. */
const farApart = (value: number, other: number) => Math.max(value, other) > 0 && Math.abs(value - other) / Math.max(value, other) >= 0.2;
const gapScore = (base: number, value: number, other: number) => base + Math.min(0.5, Math.max(value, other) > 0 ? Math.abs(value - other) / Math.max(value, other) / 2 : 0);
/**
 * A profile's photos or rating that changed on a day, beside what it was before that day: "Air Social: photos 103, against
 * 95 before 2026-11-02". Said with its own day, never "the span before", as a change is one day's, in the dates or not.
 */
function changedOn(list: string, name: string, measure: "photos" | "rating", now: number, before: number, day: string | null, score: number): OwnFound {
  const earlier = day ? `${name}, before ${day}` : `${name}, before`;
  return besideWith(list, name, measure, now, before, earlier, score);
}
/** A local rank that moved: "ai agency: local rank on Google Maps 4, from 9", lower the better. */
function rankMoved(list: string, name: string, now: number, before: number, score: number): OwnFound {
  const kind = now < before ? "placeUp" : "placeDown";
  return {
    id: `${kind}:${list}:localRank:${name}`, kind, list, score,
    params: { name, measure: "localRank", now, before, moved: Math.abs(before - now) },
    facts: [
      { key: "now", value: now, unit: "score", label: `${name}: local rank on Google Maps, now` },
      { key: "before", value: before, unit: "score", label: `${name}: local rank on Google Maps, before` },
    ],
  };
}
const metresFact = (row: Row): FindingFact[] => (isNumber(row.metres) ? [{ key: "metres", value: row.metres as number, unit: "count", label: `${named(row)}: metres from your office` }] : []);

/**
 * A 12-month chart's local pack (local-redo-plan-2026-12-01.md): the competitor in the local pack for most of the office's
 * searches last month, beside the office, when it holds more of them. Google Business Profile and Local rankings both
 * draw it.
 */
function packLead(data: Row, office: string): OwnFound | null {
  const pack = rowsOf(data.localPack).filter((row) => named(row) && isNumber(row.lastMonth));
  const yours = pack.find((row) => row.you === 1);
  const leading = mostFirst(pack.filter((row) => row.you !== 1), "lastMonth")[0];
  if (!yours || !leading || (leading.lastMonth as number) <= (yours.lastMonth as number)) return null;
  return vsBeside("packLead", named(leading)!, "searchesInLocalPackLastMonth", leading.lastMonth as number, yours.lastMonth as number, office, 1.55);
}

// ---------------------------------------------------------------------------------------------------------------------------
// Google Business Profile (`local`; Business profile until 1 December 2026).
// ---------------------------------------------------------------------------------------------------------------------------

/**
 * Your office in the local pack for the searches checked (the headline); its photos and rating beside your competitors'
 * averages; the reviews answered; the details to put right, by name; a business people also look at with far more
 * reviews; and the competitor in the local pack for most searches last month. What reviews talk about is on Reviews.
 */
function profileFindings(data: Row): OwnFound[] {
  const office = partOf(data, "office");
  const name = named(office);
  if (!name) return [];
  const found: OwnFound[] = [];
  const inBox = numberIn(office, "inMapBox");
  const checked = numberIn(office, "searchesChecked");
  if (inBox !== null && checked !== null && checked > 0) found.push(vsBeside("mapBox", name, "localPacks", inBox, checked, nameIn(data, "searchesChecked", "The searches checked"), 2));
  const average = nameIn(data, "rivalsAverage", "Your competitors, on average");
  const photos = numberIn(office, "photos");
  const rivalsPhotos = numberIn(office, "rivalsPhotos");
  if (photos !== null && rivalsPhotos !== null && farApart(photos, rivalsPhotos)) found.push(vsBeside("photos", name, "photos", photos, rivalsPhotos, average, gapScore(1.2, photos, rivalsPhotos)));
  const answered = numberIn(office, "answered");
  const answerable = numberIn(office, "answerable");
  if (answered !== null && answerable !== null && answerable >= 3) found.push(partWithFacts("answered", nameIn(data, "reviewsAnswered", "Reviews you answered"), "reviews", answered, answerable, 1.1 + Math.min(0.5, 1 - answered / answerable)));
  const rating = numberIn(office, "rating");
  const rivalsRating = numberIn(office, "rivalsRating");
  if (rating !== null && rivalsRating !== null && Math.abs(rating - rivalsRating) >= 0.05) found.push(vsBeside("rating", name, "rating", rating, rivalsRating, average, 1 + Math.min(0.5, Math.abs(rating - rivalsRating))));
  const toFix = rowsOf(data.toFix).filter((row) => named(row));
  const details = numberIn(office, "details");
  // Named "Details to fix", with the details themselves beside it, so the panel says they need fixing (the fresh reader).
  if (toFix.length > 0 && details !== null && details > 0) found.push(withRowNames(partWithFacts("toFix", nameIn(data, "detailsToFix", "Details to fix"), "profileDetails", toFix.length, details, 1.2, { of: `the ${details} details on the profile` }), toFix.map((row) => named(row)!)));
  const reviews = numberIn(office, "reviews");
  const looked = mostFirst(rowsOf(data.alsoLookAt), "reviews")[0];
  if (looked && reviews !== null && farApart(looked.reviews as number, reviews)) found.push(vsBeside("alsoLookAt", named(looked)!, "reviews", looked.reviews as number, reviews, name, gapScore(1, looked.reviews as number, reviews)));
  const lead = packLead(data, name);
  if (lead) found.push(lead);
  return found;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Google Maps (`local/maps`).
// ---------------------------------------------------------------------------------------------------------------------------

/**
 * Your office in the map box for the searches checked (the headline), and how that moved since the check before; the
 * most searched searches where you aren't in the box, each with your place on Google's own results; and the businesses
 * topping the map, by the searches each tops.
 */
function mapsFindings(data: Row): OwnFound[] {
  const map = partOf(data, "map");
  const office = typeof map.office === "string" ? map.office : null;
  if (!office) return [];
  const found: OwnFound[] = [];
  const inBox = numberIn(map, "inMapBox");
  const checked = numberIn(map, "searchesChecked");
  if (inBox !== null && checked !== null && checked > 0) found.push(vsBeside("mapBox", office, "localPacks", inBox, checked, nameIn(data, "searchesChecked", "The searches checked"), 2));
  const change = numberIn(map, "inMapBoxChange");
  if (inBox !== null && change !== null && change !== 0 && inBox - change > 0) found.push(vsMoved("moved", office, "localPacks", inBox, inBox - change, 1.6));
  const searches = rowsOf(data.searches).filter((row) => named(row));
  const volume = searches.reduce((sum, row) => sum + (numberIn(row, "volume") ?? 0), 0);
  const depth = numberIn(map, "depth");
  // Not in the box: off the map, or on it below the top three.
  const outside = mostFirst(searches.filter((row) => row.youTop !== 1 && (numberIn(row, "placeOnMap") ?? Infinity) > 3), "volume");
  outside.slice(0, 2).forEach((row, at) => {
    const extra: FindingFact[] = [
      ...(isNumber(row.placeOnMap) ? [{ key: "placeOnMap", value: row.placeOnMap as number, unit: "score" as const, label: `${office}: place on Google Maps for ${named(row)}` }] : depth !== null ? [{ key: "depth", value: depth, unit: "count" as const, label: `${office}: not in the first places on Google Maps for ${named(row)}, as far as the map is read` }] : []),
      ...(isNumber(row.placeOnGoogle) ? [{ key: "placeOnGoogle", value: row.placeOnGoogle as number, unit: "score" as const, label: `${office}: place on Google's results for ${named(row)}` }] : []),
    ];
    if (volume > 0) found.push(partWithFacts(`outside:${at}`, named(row)!, "checkedVolume", row.volume as number, volume, 1.5 - at * 0.3, { of: `the monthly searches of the ${searches.length} searches checked on Google Maps`, extra }));
  });
  // The searches whose local rank rose and fell most since the check before, as the Up or down column shows them.
  const moved = searches.filter((row) => isNumber(row.placeOnMap) && isNumber(row.localRankChange) && row.localRankChange !== 0);
  const rise = mostFirst(moved, "localRankChange")[0];
  if (rise && (rise.localRankChange as number) > 0) found.push(rankMoved("rise", named(rise)!, rise.placeOnMap as number, (rise.placeOnMap as number) + (rise.localRankChange as number), 1.3));
  const fall = fewestFirst(moved, "localRankChange")[0];
  if (fall && (fall.localRankChange as number) < 0) found.push(rankMoved("fall", named(fall)!, fall.placeOnMap as number, (fall.placeOnMap as number) + (fall.localRankChange as number), 1.3));
  const lead = packLead(data, office);
  if (lead) found.push(lead);
  return found;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Every office side by side (`local/offices`).
// ---------------------------------------------------------------------------------------------------------------------------

/**
 * Your offices together in the local pack for the searches checked (the headline); the office furthest behind there
 * beside the one furthest ahead; the lowest and highest rated, the fewest and most reviews, the fewest and most photos
 * and the most details to fix, office beside office; and the most searched search no office is in the local pack for.
 */
function officesFindings(data: Row): OwnFound[] {
  const together = partOf(data, "together");
  const yours = named(together) ?? nameIn(data, "yourOffices", "Your offices");
  const offices = rowsOf(data.offices).filter((row) => named(row));
  if (offices.length === 0) return [];
  const found: OwnFound[] = [];
  const inBox = numberIn(together, "inMapBox");
  const checked = numberIn(together, "searchesChecked");
  if (inBox !== null && checked !== null && checked > 0) found.push(vsBeside("mapBox", yours, "localPacks", inBox, checked, nameIn(data, "searchesChecked", "The searches checked"), 2));
  // Office beside office, the weaker first, where there are two to set side by side.
  const apart = (list: string, measure: string, field: string, base: number) => {
    const low = fewestFirst(offices, field)[0];
    const high = mostFirst(offices, field)[0];
    if (!low || !high || named(low) === named(high)) return;
    const [weak, strong] = [low[field] as number, high[field] as number];
    if (measure === "rating" ? strong - weak >= 0.05 : farApart(weak, strong)) found.push(vsBeside(list, named(low)!, measure, weak, strong, named(high)!, measure === "rating" ? base + Math.min(0.5, strong - weak) : gapScore(base, weak, strong)));
  };
  apart("packGap", "localPacks", "inMapBox", 1.5);
  apart("rating", "rating", "rating", 1.2);
  apart("reviews", "reviews", "reviews", 1.3);
  apart("photos", "photos", "photos", 1.1);
  const mostToFix = mostFirst(offices.filter((row) => (row.toFix as number) > 0), "toFix")[0];
  const fewestToFix = fewestFirst(offices, "toFix")[0];
  if (mostToFix && fewestToFix && named(mostToFix) !== named(fewestToFix)) found.push(vsBeside("toFix", named(mostToFix)!, "detailsToFix", mostToFix.toFix as number, fewestToFix.toFix as number, named(fewestToFix)!, 1.15));
  const searches = rowsOf(data.searches).filter((row) => named(row));
  const volume = searches.reduce((total, row) => total + (numberIn(row, "volume") ?? 0), 0);
  const outside = mostFirst(searches.filter((row) => row.inPack === 0 && (numberIn(row, "checkedFrom") ?? 0) > 0), "volume")[0];
  if (outside && volume > 0) {
    found.push(partWithFacts("outside", named(outside)!, "checkedVolume", outside.volume as number, volume, 1.4, { of: `the monthly searches of the ${searches.length} searches checked on Google Maps from your offices` }));
  }
  return found;
}

// ---------------------------------------------------------------------------------------------------------------------------
// A search's own page (`local/maps/search`).
// ---------------------------------------------------------------------------------------------------------------------------

/**
 * Your local rank beside the business Google Maps puts first (the headline), or, off the map, your reviews beside the
 * local pack's average; how your rank moved since the check before; your rating and reviews beside the local pack's
 * averages; your place on Google's results beside your local rank; the business with the most reviews in the local pack; and the businesses
 * that rose and fell most since the check before.
 */
function searchFindings(data: Row): OwnFound[] {
  const search = partOf(data, "search");
  const office = typeof search.office === "string" ? search.office : null;
  if (!office) return [];
  const found: OwnFound[] = [];
  const businesses = rowsOf(data.businesses).filter((row) => named(row) && isNumber(row.localRank));
  const first = fewestFirst(businesses.filter((row) => (row.localRank as number) > 0), "localRank")[0];
  const rank = numberIn(search, "localRank");
  const pack = nameIn(data, "localPackAverage", "The local pack, on average");
  const reviews = numberIn(search, "reviews");
  const packReviews = numberIn(search, "packReviews");
  if (rank !== null && first && rank > (first.localRank as number)) found.push(vsBeside("rank", office, "localRank", rank, first.localRank as number, named(first)!, 2));
  // Off the map, the headline is your reviews beside the local pack's, with how far the map was read and your place on
  // Google's results beside it, as the boxes say them ("You're not in the first 10 businesses").
  const read = numberIn(search, "businessesRead");
  const keyword = named(search) ?? "this search";
  const google = numberIn(search, "placeOnGoogle");
  const offMap: FindingFact[] = rank !== null ? [] : [
    ...(read !== null ? [{ key: "businessesRead", value: read, unit: "count" as const, label: `${office}: not in the first ${read} businesses on Google Maps for ${keyword}` }] : []),
    ...(google !== null ? [{ key: "placeOnGoogle", value: google, unit: "score" as const, label: `${office}: place on Google's results for ${keyword}` }] : []),
  ];
  if (reviews !== null && packReviews !== null && farApart(reviews, packReviews)) found.push(besideWith("reviews", office, "reviews", reviews, Math.round(packReviews), pack, rank === null ? 2 : gapScore(1.2, reviews, packReviews), offMap));
  const change = numberIn(search, "localRankChange");
  if (rank !== null && change !== null && change !== 0) found.push(rankMoved("you", office, rank, rank + change, 1.6));
  const rating = numberIn(search, "rating");
  const packRating = numberIn(search, "packRating");
  if (rating !== null && packRating !== null && Math.abs(rating - packRating) >= 0.05) found.push(vsBeside("rating", office, "rating", rating, Math.round(packRating * 10) / 10, pack, 1 + Math.min(0.5, Math.abs(rating - packRating))));
  // Your place on Google's results beside your own local rank, where the two differ.
  if (google !== null && rank !== null && google !== rank) found.push(vsBeside("google", office, "placeOnGoogle", google, rank, `${office} on Google Maps`, 1.1));
  const inPack = businesses.filter((row) => (row.localRank as number) > 0 && (row.localRank as number) <= LOCAL_PACK);
  const mostReviewed = mostFirst(inPack, "reviews")[0];
  if (mostReviewed && reviews !== null && farApart(mostReviewed.reviews as number, reviews)) found.push(vsBeside("mostReviews", named(mostReviewed)!, "reviews", mostReviewed.reviews as number, reviews, office, gapScore(1, mostReviewed.reviews as number, reviews)));
  const moved = businesses.filter((row) => (row.localRank as number) > 0 && isNumber(row.localRankBefore) && (row.localRankBefore as number) > 0 && row.localRankBefore !== row.localRank)
    .map((row) => ({ ...row, climb: (row.localRankBefore as number) - (row.localRank as number) }));
  const rise = mostFirst(moved, "climb")[0];
  if (rise && (rise.climb as number) > 0) found.push(rankMoved("rise", named(rise)!, rise.localRank as number, rise.localRankBefore as number, 1.15));
  const fall = fewestFirst(moved, "climb")[0];
  if (fall && (fall.climb as number) < 0) found.push(rankMoved("fall", named(fall)!, fall.localRank as number, fall.localRankBefore as number, 1.1));
  return found;
}

// ---------------------------------------------------------------------------------------------------------------------------
// Local competitors (`local/market`; Local market until 1 December 2026).
// ---------------------------------------------------------------------------------------------------------------------------

/**
 * The businesses nearby with more reviews than you, of every business of your kind nearby (the headline); the nearest
 * business in the map box beside you; the business with the most reviews nearby beside you; and the business in the
 * map box with the most photos beside you.
 */
function nearbyFindings(data: Row): OwnFound[] {
  const market = partOf(data, "market");
  const you = partOf(data, "you");
  const yourName = named(you);
  if (!yourName) return [];
  const found: OwnFound[] = [];
  const nearby = numberIn(market, "businessesNearby");
  const more = numberIn(market, "moreReviews");
  const km = numberIn(market, "km");
  if (nearby !== null && more !== null && nearby > 0) found.push(partWithFacts("moreReviews", nameIn(data, "moreReviewsNearby", "Businesses near you with more reviews"), "businessesNearby", more, nearby, 2, { extra: km !== null ? [{ key: "km", value: km, unit: "count", label: "kilometres the market is read across" }] : [] }));
  const reviews = numberIn(you, "reviews") ?? 0;
  const photos = numberIn(you, "photos") ?? 0;
  const inBox = rowsOf(data.inMapBox).filter((row) => named(row));
  const closest = inBox[0];
  if (closest && isNumber(closest.reviews)) found.push(besideWith("closestInBox", named(closest)!, "reviews", closest.reviews as number, reviews, yourName, 1.5, metresFact(closest)));
  const most = mostFirst(rowsOf(data.mostReviewed), "reviews")[0];
  if (most && named(most) !== (closest ? named(closest) : null) && farApart(most.reviews as number, reviews)) found.push(besideWith("mostReviews", named(most)!, "reviews", most.reviews as number, reviews, yourName, gapScore(1.1, most.reviews as number, reviews), metresFact(most)));
  const photoed = mostFirst(inBox, "photos")[0];
  if (photoed && farApart(photoed.photos as number, photos)) found.push(besideWith("photosInBox", named(photoed)!, "photos", photoed.photos as number, photos, yourName, gapScore(1, photoed.photos as number, photos)));
  // The 12-month chart (local-redo-plan-2026-12-01.md): the competitor that posted most over the year, beside you.
  const posting = rowsOf(data.posts).filter((row) => named(row) && isNumber(row.year));
  const yourPosts = posting.find((row) => row.you === 1);
  const busiest = mostFirst(posting.filter((row) => row.you !== 1), "year")[0];
  if (yourPosts && busiest && farApart(busiest.year as number, yourPosts.year as number)) {
    found.push(vsBeside("postsYear", named(busiest)!, "postsLast12Months", busiest.year as number, yourPosts.year as number, yourName, gapScore(1.3, busiest.year as number, yourPosts.year as number)));
  }
  return found;
}

// ---------------------------------------------------------------------------------------------------------------------------
// One business (`local/market/business`).
// ---------------------------------------------------------------------------------------------------------------------------

/**
 * Its reviews beside yours (the headline); the most searched map search where it places above you, with both places;
 * its rating, AI answers naming it and days to answer a review beside yours; its posts in the dates against the span
 * before; and its newest change of photos or rating.
 */
function businessFindings(data: Row): OwnFound[] {
  const business = partOf(data, "business");
  const name = named(business);
  if (!name) return [];
  const you = typeof business.you === "string" && business.you.trim() ? business.you.trim() : "You";
  const found: OwnFound[] = [];
  const pair = (field: string): [number, number] | null => {
    const its = numberIn(business, field);
    const yours = numberIn(business, `${field}You`);
    return its !== null && yours !== null ? [its, yours] : null;
  };
  const reviews = pair("reviews");
  if (reviews) found.push(vsBeside("reviews", name, "reviews", reviews[0], reviews[1], you, 2));
  // Out of every search checked on the map, as its words say ("every search checked on Google Maps"), not only those it shows for.
  const tracked = rowsOf(data.map).filter((row) => named(row));
  const volume = tracked.reduce((sum, row) => sum + (numberIn(row, "volume") ?? 0), 0);
  const placed = tracked.filter((row) => isNumber(row.itsPlace));
  const ahead = mostFirst(placed.filter((row) => !isNumber(row.yourPlace) || (row.yourPlace as number) > (row.itsPlace as number)), "volume")[0];
  if (ahead && volume > 0) {
    found.push(partWithFacts("mapLead", named(ahead)!, "checkedVolume", ahead.volume as number, volume, 1.5, {
      of: `the monthly searches of the ${tracked.length} searches checked on Google Maps`,
      extra: [
        { key: "itsPlace", value: ahead.itsPlace as number, unit: "score", label: `${name}: place on Google Maps for ${named(ahead)}` },
        ...(isNumber(ahead.yourPlace) ? [{ key: "yourPlace", value: ahead.yourPlace as number, unit: "score" as const, label: `${you}: place on Google Maps for ${named(ahead)}` }] : []),
      ],
    }));
  }
  const rating = pair("rating");
  if (rating && Math.abs(rating[0] - rating[1]) >= 0.05) found.push(vsBeside("rating", name, "rating", rating[0], rating[1], you, 1.1 + Math.min(0.5, Math.abs(rating[0] - rating[1]))));
  const inAi = pair("named");
  if (inAi && farApart(inAi[0], inAi[1])) found.push(vsBeside("named", name, "named", inAi[0], inAi[1], you, gapScore(1.3, inAi[0], inAi[1])));
  const days = pair("daysToAnswer");
  if (days && Math.abs(days[0] - days[1]) >= 2) found.push(vsBeside("reply", name, "daysToAnswer", days[0], days[1], you, 1.1));
  // Its new reviews in the last 12 months and the share it replied to, beside yours (reviews-redo-plan-2026-12-01.md).
  const fresh = pair("newReviews");
  if (fresh && fresh[0] !== fresh[1]) found.push(vsBeside("new", name, "newReviews", fresh[0], fresh[1], you, 1.4));
  const replied = pair("repliedPercent");
  if (replied && Math.abs(replied[0] - replied[1]) >= 20) found.push(vsBeside("replied", name, "repliedSharePercent", replied[0], replied[1], you, 1.2));
  const posts = partOf(data, "posts");
  const inDates = numberIn(posts, "inDates") ?? 0;
  const before = numberIn(posts, "before") ?? 0;
  // Its posts in the last 30 days against the 30 before, said in a measure that names the 30 days.
  if (before > 0 && Math.abs(inDates - before) >= 2) found.push(vsMoved("posts", name, "postsLast30Days", inDates, before, 1.2));
  const photos = partOf(data, "photos");
  if (isNumber(photos.photos) && isNumber(photos.photosBefore)) found.push(changedOn("photos", name, "photos", photos.photos as number, photos.photosBefore as number, typeof photos.day === "string" ? photos.day : null, 1));
  const changed = partOf(data, "ratingChange");
  if (isNumber(changed.rating) && isNumber(changed.ratingBefore)) found.push(changedOn("ratingChange", name, "rating", changed.rating as number, changed.ratingBefore as number, typeof changed.day === "string" ? changed.day : null, 1.05));
  // The 12-month chart (local-redo-plan-2026-12-01.md): its posts over the year beside yours, for a competitor you track.
  const year = rowsOf(data.year).filter((row) => isNumber(row.year));
  const itsYear = year.find((row) => row.you !== 1);
  const yourYear = year.find((row) => row.you === 1);
  if (itsYear && yourYear && farApart(itsYear.year as number, yourYear.year as number)) {
    found.push(vsBeside("postsYear", name, "postsLast12Months", itsYear.year as number, yourYear.year as number, you, 1.25));
  }
  return found;
}

/** Joined into `VISIBILITY_OWN` (`own/visibility.ts`). */
export const VISIBILITY_LOCAL_OWN: Readonly<Record<string, { general: boolean; find: (data: Row) => OwnFound[] }>> = {
  "visibility.localProfile": { general: false, find: profileFindings },
  "visibility.localMaps": { general: false, find: mapsFindings },
  "visibility.localMapSearch": { general: false, find: searchFindings },
  "visibility.localOffices": { general: false, find: officesFindings },
  "visibility.localMarket": { general: false, find: nearbyFindings },
  "visibility.business": { general: false, find: businessFindings },
};
