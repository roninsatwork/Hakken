/**
 * What Local's screens hand the eye (visibility-16-eyes, 22 November 2026; redone in local-redo-plan-2026-12-01.md):
 * Google Business Profile, Local rankings, a search's own page, Local competitors and one business. Built here once, so
 * each screen, a chat app's question (`chatAppEyes/visibility.ts`) and the every-period test
 * (`convex/utils/sees/visibilityRestPeriods.test.ts`) hand the rules (`own/visibilityLocal.ts`) the same figures. Every
 * name is the reader's own: a business's, a search's, or words from the screen's translations (English from
 * `messages/en.json` on the server). Each screen shows the newest check and a 12-month chart, whatever the dates, so its
 * figures are yours beside your competitors', never a span against the one before.
 */

type Said = { code: string; a?: number; b?: number; c?: number; text?: string };
type Box = { says?: ReadonlyArray<Said> } | null | undefined;
type Span = { from: string; to: string };

const said = (box: Box, code: string) => box?.says?.find((one) => one.code === code);
const inSpan = (day: string, span: Span) => day >= span.from && day <= span.to;
const DAY_MS = 86_400_000;
/** What a business posts on its Google profile: a post, an offer, an event. */
const POSTED = new Set(["POST", "OFFER", "EVENT"]);

/** One business's line on a Local page's 12-month chart (local-redo-plan-2026-12-01.md): a figure a month, oldest first. */
type ChartLine = { name: string; you: boolean; months: ReadonlyArray<Record<string, unknown> & { month: string }> };
/**
 * A 12-month chart's lines as the eye reads them: each business's figure in the last full month, the month before, and
 * its sum over the year where summing means something (posts). The current month is part of one, so it's left out.
 */
function chartSaid(lines: readonly ChartLine[] | undefined, field: string, sum = false) {
  return (lines ?? []).map((line) => {
    const full = line.months.slice(0, -1);
    const value = (at: number) => {
      const figure = full[full.length - at]?.[field];
      return typeof figure === "number" ? figure : null;
    };
    const figures = full.map((month) => month[field]).filter((figure): figure is number => typeof figure === "number");
    return {
      name: line.name, you: line.you ? 1 : 0,
      lastMonth: value(1), monthBefore: value(2),
      ...(sum ? { year: figures.length > 0 ? figures.reduce((total, figure) => total + figure, 0) : null } : {}),
    };
  });
}

// --- Business profile (`local`) ---

type ProfileDetail = { detail: string; verdict: string; count: number | null; of: number | null; average: number | null };
type ProfileAnswer = {
  office: {
    row: { name: string; rating: number | null; reviews: number | null; photos: number | null };
    details: readonly ProfileDetail[];
    figures: { mapBox: { inBox: number; of: number } | null; reviewsGained: number | null; rivalsPhotos: number | null; rivalsRating: number | null };
    alsoLookAt: ReadonlyArray<{ name: string; you: boolean; rating: number | null; reviews: number | null; photos: number | null; mapBox: number | null }>;
  } | null;
  lines?: readonly ChartLine[];
};

/**
 * Google Business Profile (local-redo-plan-2026-12-01.md): your office's rating, reviews and photos beside your
 * competitors' averages, the local pack searches, the reviews answered, the details to put right by name, the businesses
 * people also look at, and the chart's local pack month by month. What reviews talk about is on Reviews, not here.
 */
export function profileSees(answer: ProfileAnswer | null | undefined, detailName: (detail: string) => string, names: { searchesChecked: string; rivalsAverage: string; reviewsAnswered: string; detailsToFix: string }) {
  const office = answer?.office;
  if (!office) return undefined;
  const replies = office.details.find((one) => one.detail === "REPLIES");
  const toFix = office.details.filter((one) => one.verdict === "FIX");
  return {
    office: {
      name: office.row.name,
      rating: office.row.rating, reviews: office.row.reviews, photos: office.row.photos,
      inMapBox: office.figures.mapBox?.inBox ?? null, searchesChecked: office.figures.mapBox?.of ?? null,
      rivalsRating: office.figures.rivalsRating, rivalsPhotos: office.figures.rivalsPhotos,
      answered: replies?.count ?? null, answerable: replies?.of ?? null,
      toFix: toFix.length, details: office.details.length,
      newReviews: office.figures.reviewsGained,
    },
    toFix: toFix.map((one) => ({ name: detailName(one.detail) })),
    alsoLookAt: office.alsoLookAt.filter((one) => !one.you).map((one) => ({ name: one.name, rating: one.rating, reviews: one.reviews, photos: one.photos, inMapBox: one.mapBox ?? 0 })),
    // The 12-month chart: how many of the office's searches each business is in the local pack for, last month and before.
    localPack: chartSaid(answer.lines, "inPack"),
    names,
  };
}

// --- Google Maps (`local/maps`) ---

type MapsAnswer = {
  depth: number;
  figures: { inBox: number; inBoxChange: number | null; notOnMap: number; of: number; onMap: number; averagePlace: number | null; topMost: { first: number; name: string; you: boolean } | null } | null;
  office: { name: string } | null;
  rows: ReadonlyArray<{ keyword: string; volume: number | null; place: number | null; googlePosition: number | null; top: string | null; topIsYou: boolean; change: number | null }>;
  lines?: readonly ChartLine[];
};

/**
 * Local rankings (Map rankings until 1 December 2026): your office in the local pack, below it or off the map for the
 * searches checked, each search with its local rank, how that moved since the check before and its place on Google's
 * results, and the chart's local pack month by month. Who tops the map is on each search's own page, not here.
 */
export function mapsSees(answer: MapsAnswer | null | undefined, names: { searchesChecked: string }) {
  if (!answer?.figures || !answer.office) return undefined;
  return {
    map: {
      office: answer.office.name,
      inMapBox: answer.figures.inBox, onMapBelow: answer.figures.onMap, offMap: answer.figures.notOnMap, searchesChecked: answer.figures.of,
      depth: answer.depth, inMapBoxChange: answer.figures.inBoxChange, averagePlace: answer.figures.averagePlace,
    },
    searches: [...answer.rows]
      .sort((left, right) => (right.volume ?? 0) - (left.volume ?? 0))
      .map((row) => ({ name: row.keyword, volume: row.volume, placeOnMap: row.place && row.place > 0 ? row.place : null, localRankChange: row.change, placeOnGoogle: row.googlePosition, youTop: row.topIsYou ? 1 : 0 })),
    // The 12-month chart: how many of the office's searches each business is in the local pack for, last month and before.
    localPack: chartSaid(answer.lines, "inPack"),
    names,
  };
}

// --- Every office side by side (`local/offices`) ---

type OfficesAnswer = {
  offices: ReadonlyArray<{ name: string; town?: string | null; rating: number | null; reviews: number | null; photos: number | null; answered: number | null; mapBox: { inBox: number; of: number }; toFix: number; reviewsGained: number | null }>;
  searches: ReadonlyArray<{ keyword: string; volume: number | null; places: ReadonlyArray<number | null>; top: readonly string[] }>;
};

/**
 * Every office side by side (local-redo-plan-2026-12-01.md, L7: the page left as it is, its eye wired in): each office's
 * rating, reviews, replies, photos, local pack searches and details to fix, as its table shows them, the offices
 * together as the boxes add them up, and each search with each office's local rank and who tops the map, as the second
 * table shows them. An office goes by its town, as the page names it.
 */
export function officesSees(answer: OfficesAnswer | null | undefined, names: { yourOffices: string }) {
  if (!answer?.offices || answer.offices.length === 0) return undefined;
  const offices = answer.offices.map((office) => ({
    name: office.town ?? office.name,
    rating: office.rating, reviews: office.reviews, photos: office.photos,
    repliedPercent: office.answered === null ? null : Math.round(office.answered * 100),
    inMapBox: office.mapBox.inBox, searchesChecked: office.mapBox.of,
    toFix: office.toFix, newReviews: office.reviewsGained,
  }));
  const sum = (field: "reviews" | "inMapBox" | "searchesChecked" | "toFix") => offices.reduce((total, office) => total + (office[field] ?? 0), 0);
  return {
    together: { name: names.yourOffices, offices: offices.length, reviews: sum("reviews"), inMapBox: sum("inMapBox"), searchesChecked: sum("searchesChecked"), toFix: sum("toFix") },
    offices,
    searches: (answer.searches ?? []).map((search) => ({
      name: search.keyword, volume: search.volume,
      inPack: search.places.filter((place) => place !== null && place > 0 && place <= 3).length,
      checkedFrom: search.places.filter((place) => place !== null).length,
      topOfMap: search.top.join(", ") || null,
    })),
    names,
  };
}

// --- A search's own page (`local/maps/search`) ---

type MapSearchAnswer = {
  office: { name: string };
  day: string;
  volume: number | null;
  place: number;
  change: number | null;
  googlePosition: number | null;
  boxRating: number | null;
  boxReviews: number | null;
  you: { rating: number | null; reviews: number | null } | null;
  businesses: ReadonlyArray<{ name: string; rating: number | null; reviews: number | null; place: number; before: number | null; you: boolean; watched: boolean }>;
  lines?: readonly ChartLine[];
};

/**
 * A search's own page (local-redo-plan-2026-12-01.md): your local rank for the search beside the business Google Maps
 * puts first, how it moved since the check before, your rating and reviews beside the local pack's averages, your place
 * on Google's results, and every business on the map with its rank before. Its chart is your rank and the local pack's,
 * month by month.
 */
export function mapSearchSees(answer: MapSearchAnswer | null | undefined, keyword: string, names: { localPackAverage: string }) {
  if (!answer) return undefined;
  return {
    search: {
      name: keyword, office: answer.office.name, day: answer.day, volume: answer.volume,
      localRank: answer.place > 0 ? answer.place : null, localRankChange: answer.change, placeOnGoogle: answer.googlePosition,
      businessesRead: answer.businesses.length,
      rating: answer.you?.rating ?? null, reviews: answer.you?.reviews ?? null,
      packRating: answer.boxRating, packReviews: answer.boxReviews,
    },
    businesses: answer.businesses
      .filter((row) => !row.you)
      .map((row) => ({ name: row.name, localRank: row.place, localRankBefore: row.before, rating: row.rating, reviews: row.reviews, tracked: row.watched ? 1 : 0 })),
    localRanks: chartSaid(answer.lines, "rank"),
    names,
  };
}

// --- Local competitors (`local/market`) ---

type MarketRow = { name: string; you: boolean; watched: boolean; mapBox: number | null; metres: number | null; rating: number | null; reviews: number | null; photos: number | null };

/**
 * Local market: the businesses of your kind nearby and how many have more reviews than you (the box's counts, over them
 * all), your own figures, those in the map box, those with the most reviews, and the nearest few.
 */
export function nearbySees(answer: { km: number; total: number | null; rows: readonly MarketRow[]; lines?: readonly ChartLine[]; seen?: Box } | null | undefined, names: { moreReviewsNearby: string }) {
  if (!answer) return undefined;
  const you = answer.rows.find((row) => row.you);
  if (!you) return undefined;
  const others = answer.rows.filter((row) => !row.you);
  const row = (one: MarketRow) => ({ name: one.name, metres: one.metres, reviews: one.reviews, rating: one.rating, photos: one.photos, inMapBox: one.mapBox && one.mapBox > 0 ? 1 : 0, watched: one.watched ? 1 : 0 });
  return {
    market: {
      businessesNearby: said(answer.seen, "businesses")?.a ?? answer.total ?? answer.rows.length, km: answer.km,
      moreReviews: said(answer.seen, "outReview")?.a ?? others.filter((one) => (one.reviews ?? 0) > (you.reviews ?? 0)).length,
    },
    you: { name: you.name, reviews: you.reviews, rating: you.rating, photos: you.photos, inMapBox: you.mapBox && you.mapBox > 0 ? 1 : 0 },
    inMapBox: others.filter((one) => (one.mapBox ?? 0) > 0).sort((left, right) => (left.metres ?? Infinity) - (right.metres ?? Infinity)).map(row),
    mostReviewed: [...others].sort((left, right) => (right.reviews ?? 0) - (left.reviews ?? 0)).slice(0, 5).map(row),
    nearest: others.slice(0, 10).map(row),
    // The 12-month chart: each tracked competitor's posts, and yours, last month, the month before and over the year.
    posts: chartSaid(answer.lines, "posts", true),
    names,
  };
}

// --- One business (`local/market/business`) ---

type BusinessAnswer = {
  found: boolean; name: string; km: number | null;
  figures: {
    reviews: number | null; reviewsYou: number | null; rating: number | null; ratingYou: number | null; named: number | null; namedYou: number | null; daysToAnswer: number | null; daysToAnswerYou: number | null;
    /** Its new reviews in the last 12 months and the share of its reviews replied to, each beside yours (reviews-redo-plan-2026-12-01.md). */
    newIn?: number | null; newInYou?: number | null; replied?: number | null; repliedYou?: number | null;
  };
  map: ReadonlyArray<{ search: string; volume: number | null; it: number | null; you: number | null }>;
  posts: ReadonlyArray<{ day: string; kind: string; from: number | null; to: number | null }>;
  lines?: readonly ChartLine[];
};

/** Days a business's posts are counted over, to today, and the same span before: its screen has no date menu. */
const POSTS_SPAN_DAYS = 30;
const dayBefore = (day: string, days: number) => new Date(Date.parse(`${day}T00:00:00Z`) - days * DAY_MS).toISOString().slice(0, 10);

/**
 * One business: its reviews, rating, AI answers and days to answer beside yours, the map searches with its place and
 * yours, its posts in the last 30 days to `today`, the 30 before and in all, and its newest change of photos or rating.
 * Its screen has no date menu, so its posts are counted to today, never over dates chosen elsewhere.
 */
export function businessSees(answer: BusinessAnswer | null | undefined, today: string, names: { you: string }) {
  if (!answer?.found) return undefined;
  const dates = { from: dayBefore(today, POSTS_SPAN_DAYS - 1), to: today, before: { from: dayBefore(today, 2 * POSTS_SPAN_DAYS - 1), to: dayBefore(today, POSTS_SPAN_DAYS) } };
  const posted = answer.posts.filter((post) => POSTED.has(post.kind));
  const newest = (kind: string) => answer.posts.filter((post) => post.kind === kind && post.from !== null && post.to !== null).sort((left, right) => right.day.localeCompare(left.day))[0];
  const photos = newest("PHOTOS_ADDED");
  const rating = newest("RATING_CHANGE");
  return {
    business: {
      name: answer.name, you: names.you, km: answer.km,
      reviews: answer.figures.reviews, reviewsYou: answer.figures.reviewsYou,
      rating: answer.figures.rating, ratingYou: answer.figures.ratingYou,
      named: answer.figures.named, namedYou: answer.figures.namedYou,
      daysToAnswer: answer.figures.daysToAnswer, daysToAnswerYou: answer.figures.daysToAnswerYou,
      newReviews: answer.figures.newIn ?? null, newReviewsYou: answer.figures.newInYou ?? null,
      repliedPercent: answer.figures.replied === null || answer.figures.replied === undefined ? null : Math.round(answer.figures.replied * 100),
      repliedPercentYou: answer.figures.repliedYou === null || answer.figures.repliedYou === undefined ? null : Math.round(answer.figures.repliedYou * 100),
    },
    map: [...answer.map].sort((left, right) => (right.volume ?? 0) - (left.volume ?? 0)).map((row) => ({ name: row.search, volume: row.volume, itsPlace: row.it, yourPlace: row.you })),
    posts: {
      inDates: posted.filter((post) => inSpan(post.day, dates)).length,
      before: posted.filter((post) => inSpan(post.day, dates.before)).length,
      held: posted.length,
      from: dates.from, to: dates.to,
      ...(posted[0] ? { first: posted.reduce((first, post) => (post.day < first ? post.day : first), posted[0].day) } : {}),
    },
    ...(photos ? { photos: { day: photos.day, photos: photos.to, photosBefore: photos.from } } : {}),
    ...(rating ? { ratingChange: { day: rating.day, rating: rating.to, ratingBefore: rating.from } } : {}),
    // The 12-month chart: its posts and yours over the year, when it's a competitor you track.
    year: chartSaid(answer.lines, "posts", true),
  };
}
