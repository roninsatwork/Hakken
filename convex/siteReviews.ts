import { v } from "convex/values";
import { customersSaySees, reviewsRivalsSees, yourReviewsSees } from "./utils/sees/local";
import { seeing, seenValidator } from "./utils/hakkenSees";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite, type SiteReader } from "./siteAccess";
import { listingSourceValidator } from "./localSchema";
import { listingAddress } from "./localListings";
import { listingsById, localSetup, rivalsOf } from "./localReads";
import { readReviews, type StoredReview } from "./localReviews";
import type { Site } from "./websiteSiteRows";
import { ukDay } from "./utils/calendarPeriods";

/**
 * Visibility → Reviews (docs/plans/active/reviews-redo-plan-2026-12-01.md, redone from discovery-local-reputation-ai-
 * plan.md step 2): a company's own reviews in full and one review's own page, what its reviews praise and complain about
 * beside the topics in its competitors' reviews, and its reviews beside its competitors' — over the last 12 months,
 * whatever the dates say, as every figure is worked out here from the packed reviews (rule 4).
 */

type Reader = { db: QueryCtx["db"] };
const DAY_MS = 86_400_000;
/** How many months the pages' charts and New reviews count: this month and the 11 before, as `YearChart` draws them. */
const MONTHS = 12;
/** A competitor's topic on Google takes a row on Review sentiment once its competitors' reviews mention it this often. */
const COMPETITOR_TOPIC_MENTIONS = 3;
const officeOptionValidator = v.object({ listingId: v.id("listings"), name: v.string(), town: v.union(v.string(), v.null()) });
const dayBefore = (days: number, now = Date.now()) => new Date(now - days * DAY_MS).toISOString().slice(0, 10);
const daysBetween = (from: string, to: string) => Math.max(0, Math.round((Date.parse(to) - Date.parse(from)) / DAY_MS));
const inSpan = (day: string, span: { from: string; to: string }) => day >= span.from && day <= span.to;

/** The `count` months ending with this one, oldest first: `2026-01` … `2026-12`. */
export function monthsEnding(today: string, count: number): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7)) - 1;
  return Array.from({ length: count }, (_, at) => new Date(Date.UTC(year, month - (count - 1) + at, 1)).toISOString().slice(0, 7));
}

/** January of last year to this month: this year against last on a 12-month chart. */
function twoYearsTo(today: string): string[] {
  const year = Number(today.slice(0, 4));
  const month = Number(today.slice(5, 7));
  return monthsEnding(today, 12 + month).filter((entry) => entry >= `${year - 1}-01`);
}

/**
 * A listing's months: its new reviews in each, and its reviews at each month's end. Both are known only back to the
 * oldest review held when fewer are held than Google counts (a competitor's newest few, `localRivalReviews`).
 */
export function monthlyReviews(reviews: readonly StoredReview[], total: number | null, months: readonly string[]) {
  const totals = reviewsAtMonthEnds(reviews, total, months);
  const complete = reviews.length >= (total ?? reviews.length);
  const oldest = reviews.reduce<string | null>((day, review) => (day === null || review.day < day ? review.day : day), null);
  return months.map((month, at) => ({
    month,
    new: complete || (oldest !== null && oldest < `${month}-01`) ? reviews.filter((review) => review.day.startsWith(month)).length : null,
    total: totals[at],
  }));
}

/**
 * A business's reviews in three figures, as Competitor reviews and a competitor's own page count them: new in the last 12
 * months (unknown when its reviews held start inside them), the share of the reviews held that were replied to, and its
 * newest review.
 */
export function reviewFiguresOf(reviews: readonly StoredReview[], total: number | null, today: string = ukDay()) {
  const since = `${monthsEnding(today, MONTHS)[0]}-01`;
  const complete = reviews.length >= (total ?? reviews.length);
  const oldest = reviews.reduce<string | null>((day, review) => (day === null || review.day < day ? review.day : day), null);
  return {
    newIn: reviews.length === 0 && !total ? null : complete || (oldest !== null && oldest < since) ? reviews.filter((review) => review.day >= since).length : null,
    replied: reviews.length > 0 ? reviews.filter((review) => review.replyDay).length / reviews.length : null,
    newest: reviews.reduce<string | null>((day, review) => (day === null || review.day > day ? review.day : day), null),
    daysToAnswer: daysToAnswer(reviews, dayBefore(365)),
  };
}

/** A business's reviews in a span: new, and the share answered with the days a reply took. */
export function reviewFiguresIn(reviews: readonly StoredReview[], span: { from: string; to: string }) {
  const within = reviews.filter((review) => inSpan(review.day, span));
  return {
    newIn: reviews.length > 0 ? within.length : null,
    answered: within.length > 0 ? within.filter((review) => review.replyDay).length / within.length : null,
    daysToAnswer: daysToAnswer(within, span.from),
  };
}

function daysToAnswer(reviews: readonly StoredReview[], since: string): number | null {
  // A reply dated only "a year ago" says it was answered, never how fast.
  const waits = reviews.filter((review) => review.replyDay && !review.replyRough && review.day >= since).map((review) => daysBetween(review.day, review.replyDay!));
  return waits.length > 0 ? waits.reduce((sum, wait) => sum + wait, 0) / waits.length : null;
}

/** The company's own listings in a page's scope: one office's Google profile, or every own listing. */
async function ownListings(ctx: Reader, site: Site, officeId: Id<"listings"> | undefined, withRivalOffice = false) {
  const setup = await localSetup(ctx, site, withRivalOffice);
  const office = officeId ? setup.offices.find((entry) => entry._id === officeId) ?? null : null;
  if (office) return { setup, office, listings: [office] };
  const links = setup.hold ? await ctx.db.query("holdListings").withIndex("by_hold", (q) => q.eq("companyWebsiteId", setup.hold!._id)).take(200) : [];
  const elsewhere = await listingsById(ctx, links.filter((link) => link.role === "OWN").map((link) => link.listingId));
  const listings = [...setup.offices, ...[...elsewhere.values()].filter((listing) => listing.source !== "GOOGLE")];
  return { setup, office: null, listings };
}

/** The competitors a page sets beside the office open: those watched against it and against every office; every one for Every office. */
function competitorsOf(setup: Awaited<ReturnType<typeof localSetup>>, office: Doc<"listings"> | null) {
  return office ? rivalsOf(office, setup.rivals, setup.rivalOffice) : setup.rivals;
}

/** A review's topics as the AI read them: "website design+|speed-" → praised and complained-about topics. */
function marksOf(topics: string | undefined): Array<{ topic: string; praise: boolean }> {
  if (!topics) return [];
  return topics.split("|").filter(Boolean).map((mark) => ({ topic: mark.slice(0, -1), praise: mark.endsWith("+") }));
}

/** The share of Google's reviews that gave five stars, over listings' star splits; null when Google showed none. */
function fiveStarShare(listings: ReadonlyArray<Doc<"listings">>): number | null {
  const counts = listings.map((listing) => listing.profile?.starCounts ?? []).filter((split) => split.length === 5);
  const all = counts.reduce((sum, split) => sum + split.reduce((one, count) => one + count, 0), 0);
  return all > 0 ? counts.reduce((sum, split) => sum + split[4], 0) / all : null;
}

const reviewRowValidator = v.object({
  listingId: v.id("listings"),
  id: v.string(),
  day: v.string(),
  stars: v.number(),
  text: v.union(v.string(), v.null()),
  name: v.union(v.string(), v.null()),
  guide: v.boolean(),
  replyDay: v.union(v.string(), v.null()),
  /** Answered, on a day known only to the month or year. */
  replyRough: v.boolean(),
  /** The topics the AI read in it, praised or complained about: the Topic tick list's. */
  topics: v.array(v.string()),
});
const monthValidator = v.object({ month: v.string(), new: v.union(v.number(), v.null()), total: v.union(v.number(), v.null()) });

const officeArgs = { siteId: v.id("companyWebsites"), officeId: v.optional(v.id("listings")) };

export const yourReviews = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: officeArgs,
  returns: v.object({
    offices: v.array(officeOptionValidator),
    listings: v.array(v.object({ listingId: v.id("listings"), source: listingSourceValidator, town: v.union(v.string(), v.null()), rating: v.union(v.number(), v.null()) })),
    figures: v.object({
      googleRating: v.union(v.number(), v.null()),
      otherRatings: v.array(v.object({ source: listingSourceValidator, rating: v.number() })),
      /** Every review held, and those new in the last 12 months. */
      total: v.number(),
      newIn: v.number(),
      waiting: v.number(),
      oldestWaitingDays: v.union(v.number(), v.null()),
      replied: v.number(),
      /** The share of the reviews held that gave five stars. */
      fiveStar: v.union(v.number(), v.null()),
    }),
    /**
     * The competitors set beside the office open, for the boxes' comparisons, from what each listing keeps: their months
     * are a read of their own (`competitorReviewMonths`), so this read stays within its budget.
     */
    competitors: v.object({
      count: v.number(),
      ratingLow: v.union(v.number(), v.null()),
      ratingHigh: v.union(v.number(), v.null()),
      fiveStar: v.union(v.number(), v.null()),
      mostReplied: v.union(v.null(), v.object({ name: v.string(), share: v.number() })),
    }),
    /** Your Google profiles together: the last 12 months, and January of last year to this month, for the chart. */
    months: v.array(monthValidator),
    years: v.array(monthValidator),
    /** Every topic the AI read in the reviews, for the Topic tick list. */
    topics: v.array(v.string()),
    rows: v.array(reviewRowValidator),
    seen: seenValidator,
  }),
  handler: seeing(async (ctx, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) => await readYourReviews(ctx, args), yourReviewsSees),
});

/** yourReviews's answer for the company the reader carries: the screen's, and Ask Hakken's Visibility read's (`assistantVisibilityReads.ts`). */
export async function readYourReviews(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) {
  const site = await requireMySite(ctx, args.siteId);
  const { setup, office, listings } = await ownListings(ctx, site, args.officeId, true);
  const held = new Map<string, StoredReview[]>();
  const rows: Array<StoredReview & { listingId: Id<"listings"> }> = [];
  for (const listing of listings) {
    const reviews = await readReviews(ctx, listing._id);
    held.set(listing._id, reviews);
    for (const review of reviews) rows.push({ ...review, listingId: listing._id });
  }
  rows.sort((left, right) => right.day.localeCompare(left.day));

  const now = Date.now();
  const today = ukDay(now);
  const months = monthsEnding(today, MONTHS);
  const since = `${months[0]}-01`;
  const google = listings.filter((listing) => listing.source === "GOOGLE");
  const rated = google.filter((listing) => listing.rating !== undefined && (listing.reviews ?? 0) > 0);
  const googleRating = rated.length > 0
    ? rated.reduce((sum, listing) => sum + listing.rating! * (listing.reviews ?? 0), 0) / rated.reduce((sum, listing) => sum + (listing.reviews ?? 0), 0)
    : null;
  const waiting = rows.filter((row) => !row.replyDay);

  // Your Google profiles counted together, month by month, the line the chart draws for you.
  const yourMonths = (span: readonly string[]) => {
    const each = google.map((listing) => monthlyReviews(held.get(listing._id) ?? [], listing.reviews ?? null, span));
    return span.map((month, at) => ({
      month,
      new: each.every((line) => line[at].new !== null) ? each.reduce((sum, line) => sum + line[at].new!, 0) : null,
      total: each.every((line) => line[at].total !== null) ? each.reduce((sum, line) => sum + line[at].total!, 0) : null,
    }));
  };
  const competitors = competitorsOf(setup, office);
  const ratings = competitors.map((rival) => rival.rating).filter((rating): rating is number => rating !== undefined);
  // The share of a competitor's reviews held that were replied to, as each listing keeps it when its reviews are filed.
  const mostReplied = competitors
    .filter((rival) => (rival.reviewsHeld ?? 0) > 0)
    .map((rival) => ({ name: rival.name, share: (rival.reviewsAnswered ?? 0) / rival.reviewsHeld!, held: rival.reviewsHeld! }))
    .sort((left, right) => right.share - left.share || right.held - left.held)[0];
  const topics = new Set<string>();
  for (const row of rows) for (const mark of marksOf(row.topics)) topics.add(mark.topic);

  return {
    offices: setup.offices.map((entry) => ({ listingId: entry._id, name: entry.name, town: entry.town ?? null })),
    listings: listings.map((listing) => ({ listingId: listing._id, source: listing.source, town: listing.town ?? null, rating: listing.rating ?? null })),
    figures: {
      googleRating,
      otherRatings: listings.filter((listing) => listing.source !== "GOOGLE" && listing.rating !== undefined).map((listing) => ({ source: listing.source, rating: listing.rating! })),
      total: rows.length,
      newIn: rows.filter((row) => row.day >= since).length,
      waiting: waiting.length,
      oldestWaitingDays: waiting.length > 0 ? daysBetween(waiting[waiting.length - 1].day, today) : null,
      replied: rows.length - waiting.length,
      fiveStar: rows.length > 0 ? rows.filter((row) => row.stars === 5).length / rows.length : null,
    },
    competitors: {
      count: competitors.length,
      ratingLow: ratings.length > 0 ? Math.min(...ratings) : null,
      ratingHigh: ratings.length > 0 ? Math.max(...ratings) : null,
      fiveStar: fiveStarShare(competitors),
      mostReplied: mostReplied ? { name: mostReplied.name, share: mostReplied.share } : null,
    },
    months: yourMonths(months),
    years: yourMonths(twoYearsTo(today)),
    topics: [...topics].sort(),
    rows: rows.map((row) => ({
      listingId: row.listingId, id: row.id, day: row.day, stars: row.stars,
      text: row.text ?? null, name: row.name ?? null, guide: row.guide === true, replyDay: row.replyDay ?? null, replyRough: row.replyRough === true,
      topics: [...new Set(marksOf(row.topics).map((mark) => mark.topic))],
    })),
  };
}

export const competitorReviewMonths = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: officeArgs,
  returns: v.object({
    /** The competitors' new reviews in the last 12 months together; null when one's reviews held don't reach back that far. */
    newIn: v.union(v.number(), v.null()),
    /** Each competitor's last 12 months, a line each, for Reviews' chart beside you. */
    lines: v.array(v.object({ key: v.string(), name: v.string(), months: v.array(monthValidator) })),
  }),
  handler: async (ctx, args) => await readCompetitorReviewMonths(ctx, args),
});

/** Reviews' competitors, month by month: a read of its own, beside `yourReviews` (reviews-redo-plan-2026-12-01.md). */
export async function readCompetitorReviewMonths(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) {
  const site = await requireMySite(ctx, args.siteId);
  const { setup, office } = await ownListings(ctx, site, args.officeId, true);
  const today = ukDay();
  const months = monthsEnding(today, MONTHS);
  const lines = [];
  const newIns: Array<number | null> = [];
  for (const rival of competitorsOf(setup, office)) {
    const reviews = await readReviews(ctx, rival._id);
    newIns.push(reviewFiguresOf(reviews, rival.reviews ?? null, today).newIn);
    lines.push({ key: rival._id as string, name: rival.name, months: monthlyReviews(reviews, rival.reviews ?? null, months) });
  }
  return { newIn: newIns.length > 0 && newIns.every((count) => count !== null) ? newIns.reduce<number>((sum, count) => sum + count!, 0) : null, lines };
}

/** A review's address key: its listing and its id, `<listingId>:<reviewId>` (`siteRecordLinks`, kind `review`). */
export function reviewKey(listingId: string, reviewId: string): string {
  return `${listingId}:${reviewId}`;
}

export const reviewRecord = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites"), review: v.string() },
  returns: v.object({
    found: v.boolean(),
    office: v.union(v.null(), v.object({ listingId: v.id("listings"), name: v.string(), town: v.union(v.string(), v.null()), source: listingSourceValidator })),
    review: v.union(v.null(), v.object({
      id: v.string(), day: v.string(), stars: v.number(), text: v.union(v.string(), v.null()), name: v.union(v.string(), v.null()),
      guide: v.boolean(), replyDay: v.union(v.string(), v.null()), replyRough: v.boolean(),
      topics: v.array(v.object({ topic: v.string(), praise: v.boolean(), praisedIn: v.number() })),
    })),
    /** Your average stars on that listing, and how many reviews it holds. */
    average: v.union(v.number(), v.null()),
    reviews: v.number(),
    /** The reply drafted in your voice for a review still waiting (`reviewReplyDrafts`). */
    draft: v.union(v.string(), v.null()),
    profileUrl: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const missing = { found: false, office: null, review: null, average: null, reviews: 0, draft: null, profileUrl: null };
    const [listingKey, ...rest] = args.review.split(":");
    const reviewId = rest.join(":");
    const listingId = ctx.db.normalizeId("listings", listingKey);
    if (!listingId || !reviewId) return missing;
    // Only the company's own listings: a review is read through the hold it belongs to, never by its id alone.
    const { listings, setup } = await ownListings(ctx, site, undefined);
    const listing = listings.find((entry) => entry._id === listingId);
    if (!listing) return missing;
    const reviews = await readReviews(ctx, listing._id);
    const review = reviews.find((entry) => entry.id === reviewId);
    if (!review) return missing;
    const praisedIn = new Map<string, number>();
    for (const one of reviews) for (const mark of marksOf(one.topics)) if (mark.praise) praisedIn.set(mark.topic, (praisedIn.get(mark.topic) ?? 0) + 1);
    const draft = setup.hold
      ? await ctx.db.query("reviewReplyDrafts").withIndex("by_hold", (q) => q.eq("companyWebsiteId", setup.hold!._id)).filter((q) => q.and(q.eq(q.field("listingId"), listing._id), q.eq(q.field("reviewId"), review.id))).first()
      : null;
    return {
      found: true,
      office: { listingId: listing._id, name: listing.name, town: listing.town ?? null, source: listing.source },
      review: {
        id: review.id, day: review.day, stars: review.stars, text: review.text ?? null, name: review.name ?? null,
        guide: review.guide === true, replyDay: review.replyDay ?? null, replyRough: review.replyRough === true,
        topics: marksOf(review.topics).map((mark) => ({ topic: mark.topic, praise: mark.praise, praisedIn: praisedIn.get(mark.topic) ?? 0 })),
      },
      average: listing.rating ?? (reviews.length > 0 ? reviews.reduce((sum, one) => sum + one.stars, 0) / reviews.length : null),
      reviews: reviews.length,
      draft: !review.replyDay ? draft?.text ?? null : null,
      profileUrl: listing.source === "GOOGLE" ? listingAddress(listing) : null,
    };
  },
});

const businessRowValidator = v.object({
  listingId: v.id("listings"),
  name: v.string(),
  source: listingSourceValidator,
  you: v.boolean(),
  rating: v.union(v.number(), v.null()),
  reviews: v.union(v.number(), v.null()),
  /** New in the last 12 months, the share of the reviews held that were replied to, and the newest review. */
  newIn: v.union(v.number(), v.null()),
  replied: v.union(v.number(), v.null()),
  newest: v.union(v.string(), v.null()),
  /** Google's split of its reviews by stars, one star first; empty when Google showed none. */
  stars: v.array(v.number()),
});

export const reviewsAgainstRivals = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: officeArgs,
  returns: v.object({
    offices: v.array(officeOptionValidator),
    office: v.union(v.null(), officeOptionValidator),
    rows: v.array(businessRowValidator),
    /** The last 12 months, oldest first. */
    months: v.array(v.string()),
    /** Each Google profile's reviews at each month's end and new in each month, counted from Google's own total. */
    lines: v.array(v.object({ listingId: v.id("listings"), name: v.string(), you: v.boolean(), total: v.array(v.union(v.number(), v.null())), new: v.array(v.union(v.number(), v.null())) })),
    seen: seenValidator,
  }),
  handler: seeing(async (ctx, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) => await readReviewsAgainstRivals(ctx, args), reviewsRivalsSees),
});

/** reviewsAgainstRivals's answer for the company the reader carries: the screen's, and Ask Hakken's Visibility read's (`assistantVisibilityReads.ts`). */
export async function readReviewsAgainstRivals(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) {
  const site = await requireMySite(ctx, args.siteId);
  const setup = await localSetup(ctx, site, true);
  const office = setup.offices.find((entry) => entry._id === args.officeId) ?? setup.offices[0] ?? null;
  const offices = setup.offices.map((entry) => ({ listingId: entry._id, name: entry.name, town: entry.town ?? null }));
  const today = ukDay();
  const months = monthsEnding(today, MONTHS);
  if (!office) return { offices, office: null, rows: [], months, lines: [] };
  const rivals = rivalsOf(office, setup.rivals, setup.rivalOffice);
  const links = setup.hold ? await ctx.db.query("holdListings").withIndex("by_hold", (q) => q.eq("companyWebsiteId", setup.hold!._id)).take(200) : [];
  const elsewhere = [...(await listingsById(ctx, links.map((link) => link.listingId))).values()].filter((listing) => listing.source !== "GOOGLE");
  // A competitor's pages elsewhere are joined to it by the website they name.
  const rivalHosts = new Set(rivals.map((rival) => rival.websiteHost).filter(Boolean));
  const ownLinks = new Set(links.filter((link) => link.role === "OWN").map((link) => link.listingId as string));
  const businesses: Array<{ listing: Doc<"listings">; you: boolean }> = [
    { listing: office, you: true },
    ...rivals.map((listing) => ({ listing, you: false })),
    ...elsewhere.filter((listing) => ownLinks.has(listing._id)).map((listing) => ({ listing, you: true })),
    ...elsewhere.filter((listing) => !ownLinks.has(listing._id) && rivalHosts.has(listing.websiteHost)).map((listing) => ({ listing, you: false })),
  ];
  const rows = [];
  const lines = [];
  for (const { listing, you } of businesses) {
    const reviews = await readReviews(ctx, listing._id);
    const figures = reviewFiguresOf(reviews, listing.reviews ?? null, today);
    rows.push({
      listingId: listing._id, name: listing.name, source: listing.source, you,
      rating: listing.rating ?? null, reviews: listing.reviews ?? null,
      newIn: figures.newIn, replied: figures.replied, newest: figures.newest,
      stars: listing.profile?.starCounts ?? [],
    });
    if (listing.source === "GOOGLE") {
      const monthly = monthlyReviews(reviews, listing.reviews ?? null, months);
      lines.push({ listingId: listing._id, name: listing.name, you, total: monthly.map((entry) => entry.total), new: monthly.map((entry) => entry.new) });
    }
  }
  return { offices, office: { listingId: office._id, name: office.name, town: office.town ?? null }, rows, months, lines };
}

/**
 * A listing's reviews at the end of each month: Google's count now less the reviews held dated after the month — known
 * only back to the oldest review held when fewer are held than Google counts (a competitor's newest few,
 * `localRivalReviews`). Google's own count leads: held reviews beyond it are ones Google no longer shows, so the chart and
 * the table agree (The Website Space, 40 held against Google's 39, reviews-redo-plan-2026-12-01.md).
 */
export function reviewsAtMonthEnds(reviews: readonly StoredReview[], total: number | null, months: readonly string[]): Array<number | null> {
  return reviewsAtEnds(reviews, total, months.map((month) => `${month}-31`));
}

/** A listing's reviews at the end of each day given, as `reviewsAtMonthEnds` counts them. */
export function reviewsAtEnds(reviews: readonly StoredReview[], total: number | null, ends: readonly string[]): Array<number | null> {
  if (total === null && reviews.length === 0) return ends.map(() => null);
  const now = total ?? reviews.length;
  const oldest = reviews.reduce<string | null>((day, review) => (day === null || review.day < day ? review.day : day), null);
  const complete = reviews.length >= now;
  return ends.map((end) => {
    if (!complete && (oldest === null || oldest > end)) return null;
    return Math.max(0, now - reviews.filter((review) => review.day > end).length);
  });
}

const topicValidator = v.object({
  topic: v.string(),
  praise: v.number(),
  complaints: v.number(),
  complaintsThisYear: v.number(),
  /** How many of the competitors' reviews mention it, as Google counts them, and the one that mentions it most. */
  competitors: v.number(),
  topCompetitor: v.union(v.null(), v.object({ name: v.string(), reviews: v.number() })),
  /** Your newest review the AI read it in. */
  newest: v.union(v.string(), v.null()),
});

export const whatCustomersSay = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: officeArgs,
  returns: v.object({
    offices: v.array(officeOptionValidator),
    /** Your reviews held, those with words, and those the AI has read or has still to read; and the competitors tracked. */
    reviews: v.number(),
    competitors: v.number(),
    withWords: v.number(),
    read: v.number(),
    unread: v.number(),
    topics: v.array(topicValidator),
    seen: seenValidator,
  }),
  handler: seeing(async (ctx, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) => await readWhatCustomersSay(ctx, args), customersSaySees),
});

/** whatCustomersSay's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readWhatCustomersSay(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) {
  const site = await requireMySite(ctx, args.siteId);
  const { setup, office, listings } = await ownListings(ctx, site, args.officeId, true);
  const reviews: StoredReview[] = [];
  for (const listing of listings) reviews.push(...(await readReviews(ctx, listing._id)));
  const year = ukDay().slice(0, 4);
  // Praise and complaints are what the AI read in your reviews: Google's own topics can't tell one from the other.
  const byTopic = new Map<string, { praise: number; complaints: number; complaintsThisYear: number; newest: string | null }>();
  for (const review of reviews) {
    for (const mark of marksOf(review.topics)) {
      const held = byTopic.get(mark.topic) ?? { praise: 0, complaints: 0, complaintsThisYear: 0, newest: null };
      if (mark.praise) held.praise += 1;
      else {
        held.complaints += 1;
        if (review.day.startsWith(year)) held.complaintsThisYear += 1;
      }
      if (!held.newest || review.day > held.newest) held.newest = review.day;
      byTopic.set(mark.topic, held);
    }
  }
  // What competitors' reviews talk about, from Google's own topics on their profiles: their words aren't kept.
  const byCompetitors = new Map<string, { total: number; top: { name: string; reviews: number } | null }>();
  const competitors = competitorsOf(setup, office);
  for (const rival of competitors) {
    for (const entry of rival.profile?.topics ?? []) {
      const held = byCompetitors.get(entry.topic) ?? { total: 0, top: null };
      held.total += entry.reviews;
      if (!held.top || entry.reviews > held.top.reviews) held.top = { name: rival.name, reviews: entry.reviews };
      byCompetitors.set(entry.topic, held);
    }
  }
  const names = [...new Set([...byTopic.keys(), ...[...byCompetitors.entries()].filter(([topic, held]) => held.total >= COMPETITOR_TOPIC_MENTIONS || byTopic.has(topic)).map(([topic]) => topic)])];
  return {
    offices: setup.offices.map((entry) => ({ listingId: entry._id, name: entry.name, town: entry.town ?? null })),
    reviews: reviews.length,
    competitors: competitors.length,
    withWords: reviews.filter((review) => review.text).length,
    read: reviews.filter((review) => review.topics !== undefined).length,
    unread: reviews.filter((review) => review.text && review.topics === undefined).length,
    topics: names.map((topic) => ({
      topic,
      ...(byTopic.get(topic) ?? { praise: 0, complaints: 0, complaintsThisYear: 0, newest: null }),
      competitors: byCompetitors.get(topic)?.total ?? 0,
      topCompetitor: byCompetitors.get(topic)?.top ?? null,
    })),
  };
}

/** A topic's average stars across the reviews the AI read it in, for Business profile's "Their stars". */
export function starsByTopic(reviews: readonly StoredReview[]): Map<string, number> {
  const sums = new Map<string, { stars: number; count: number }>();
  for (const review of reviews) {
    for (const mark of marksOf(review.topics)) {
      const held = sums.get(mark.topic) ?? { stars: 0, count: 0 };
      held.stars += review.stars;
      held.count += 1;
      sums.set(mark.topic, held);
    }
  }
  return new Map([...sums.entries()].map(([topic, held]) => [topic, held.stars / held.count]));
}
