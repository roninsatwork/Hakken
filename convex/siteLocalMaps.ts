import { v, type ObjectType } from "convex/values";
import { mapRankingsSees, mapSearchSees } from "./utils/sees/local";
import { seeing, seenValidator } from "./utils/hakkenSees";
import type { Doc, Id } from "./_generated/dataModel";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite, type SiteReader } from "./siteAccess";
import { listingRowOf, listingRowValidator, readListingWeeks, type ListingWeek } from "./localListings";
import { mapMonths, searchRankMonths } from "./localMonths";
import { monthsEnding } from "./siteReviews";
import { ukDay } from "./utils/calendarPeriods";
import { DEFAULT_LOCATION_CODE } from "./utils/seoLocations";
import {
  MAP_BOX,
  averageOf,
  latestChecks,
  listingsById,
  localSetup,
  officeChecks,
  officeSearches,
  openOffice,
  rivalsOf,
  searchVolumesOf,
} from "./localReads";
import { unpackColumn } from "./utils/packedColumns";

/**
 * Visibility → Local → Map rankings, and one search on the map
 * (docs/plans/active/discovery-local-reputation-ai-plan.md, §7; drawn as
 * "Local · Map rankings" and "Local · One search on the map"): where an office
 * sits on Google Maps for each tracked search, checked from its own address
 * (D6), and everyone on the map for one search in Google's order with
 * Google's own reason for showing each.
 */

const officeOptionValidator = v.object({ listingId: v.id("listings"), name: v.string(), town: v.union(v.string(), v.null()) });

/**
 * Where the website itself ranks on Google for a search, as Organic search has it: one source for every search Local
 * rankings checks, tracked or not (local-redo-plan-2026-12-01.md). Null where it doesn't rank, or no longer does.
 */
async function googlePositions(ctx: Parameters<typeof searchVolumesOf>[0], websiteId: Id<"websites">, place: number | undefined, keywords: readonly string[]) {
  const positions = new Map<string, number | null>();
  for (const keyword of keywords) {
    const rank = await ctx.db
      .query("siteKeywordRanks")
      .withIndex("by_site_keyword", (q) => q.eq("websiteId", websiteId).eq("locationCode", place ?? DEFAULT_LOCATION_CODE).eq("keyword", keyword))
      .first();
    positions.set(keyword, rank && rank.status !== "LOST" ? rank.position ?? null : null);
  }
  return positions;
}

const monthLineValidator = (month: Record<string, ReturnType<typeof v.union>>) => v.object({
  key: v.string(),
  name: v.string(),
  you: v.boolean(),
  months: v.array(v.object({ month: v.string(), ...month })),
});
const nullableNumber = v.union(v.number(), v.null());

const mapRankingsArgs = { siteId: v.id("companyWebsites"), officeId: v.optional(v.id("listings")) };

export const mapRankings = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: mapRankingsArgs,
  returns: v.object({
    offices: v.array(officeOptionValidator),
    office: v.union(v.null(), v.object({ listingId: v.id("listings"), name: v.string(), town: v.union(v.string(), v.null()) })),
    depth: v.number(),
    figures: v.object({
      inBox: v.number(),
      of: v.number(),
      /** In the map box now against the check before, across the searches checked twice. */
      inBoxChange: v.union(v.number(), v.null()),
      averagePlace: v.union(v.number(), v.null()),
      onMap: v.number(),
      notOnMap: v.number(),
      topMost: v.union(v.null(), v.object({ name: v.string(), first: v.number(), you: v.boolean() })),
    }),
    rows: v.array(v.object({
      keyword: v.string(),
      volume: v.union(v.number(), v.null()),
      /** Its place on Maps on the newest check: 0 not among those read, null not checked yet. */
      place: v.union(v.number(), v.null()),
      /** Places moved up since the check before: up is more than 0. */
      change: v.union(v.number(), v.null()),
      googlePosition: v.union(v.number(), v.null()),
      top: v.union(v.string(), v.null()),
      topIsYou: v.boolean(),
      checkedDay: v.union(v.string(), v.null()),
    })),
    seen: seenValidator,
  }),
  handler: async (ctx, args) => await readMapRankings(ctx, args),
});

/** mapRankings's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export const readMapRankings = seeing(async (ctx: SiteReader, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) => {
  const site = await requireMySite(ctx, args.siteId);
  const { offices, limits } = await localSetup(ctx, site);
  const office = openOffice(offices, args.officeId);
  const options = offices.map((entry) => ({ listingId: entry._id, name: entry.name, town: entry.town ?? null }));
  const depth = limits?.localMapDepth ?? 20;
  const empty = { inBox: 0, of: 0, inBoxChange: null, averagePlace: null, onMap: 0, notOnMap: 0, topMost: null };
  if (!office) return { offices: options, office: null, depth, figures: empty, rows: [] };

  const searches = await officeSearches(ctx, site, office, offices);
  const checks = await officeChecks(ctx, office, searches, true);
  const tops = await listingsById(ctx, [...checks.values()].flatMap((check) => check.latest.listingIds.slice(0, 1)));
  const [volumes, positions] = await Promise.all([
    searchVolumesOf(ctx, site, searches),
    googlePositions(ctx, site.website._id, site.place, searches),
  ]);

  const rows = searches.map((keyword) => {
    const check = checks.get(keyword);
    const first = check?.latest.listingIds[0];
    return {
      keyword,
      volume: volumes.get(keyword) ?? null,
      place: check ? check.place : null,
      change: check && check.previousPlace !== null && check.place > 0 && check.previousPlace > 0 ? check.previousPlace - check.place : null,
      googlePosition: positions.get(keyword) ?? null,
      top: first ? tops.get(first)?.name ?? null : null,
      topIsYou: first === office._id,
      checkedDay: check?.latest.day ?? null,
    };
  });
  const checked = rows.filter((row) => row.place !== null);
  const boxed = (place: number | null) => place !== null && place > 0 && place <= MAP_BOX;
  const twice = [...checks.values()].filter((check) => check.previousPlace !== null);
  const firstCounts = new Map<Id<"listings">, number>();
  for (const check of checks.values()) {
    const first = check.latest.listingIds[0];
    if (first) firstCounts.set(first, (firstCounts.get(first) ?? 0) + 1);
  }
  const [topId, topCount] = [...firstCounts.entries()].sort((left, right) => right[1] - left[1])[0] ?? [];
  return {
    offices: options,
    office: { listingId: office._id, name: office.name, town: office.town ?? null },
    depth,
    figures: {
      inBox: checked.filter((row) => boxed(row.place)).length,
      of: checked.length,
      // Only when every search checked now was checked the time before too: once new searches join (the 20 most searched,
      // local-redo-plan-2026-12-01.md, L1), a move counted over some of them reads as a move over all.
      inBoxChange: twice.length > 0 && twice.length === checked.length
        ? twice.filter((check) => boxed(check.place)).length - twice.filter((check) => boxed(check.previousPlace)).length
        : null,
      averagePlace: averageOf(checked.filter((row) => row.place! > 0).map((row) => row.place)),
      onMap: checked.filter((row) => row.place! > 0).length,
      notOnMap: checked.filter((row) => row.place === 0).length,
      topMost: topId ? { name: tops.get(topId)?.name ?? "", first: topCount!, you: topId === office._id } : null,
    },
    rows,
  };
}, mapRankingsSees);

/**
 * Local rankings' 12-month chart, a read of its own so the page reads within its budget (local-redo-plan-2026-12-01.md):
 * the office and the competitors tracked against it, month by month over its searches.
 */
export const rankingMonths = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: mapRankingsArgs,
  returns: v.object({ lines: v.array(monthLineValidator({ inPack: nullableNumber, average: nullableNumber })) }),
  handler: async (ctx, args) => await readRankingMonths(ctx, args),
});

/** rankingMonths's answer: the screen's chart, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readRankingMonths(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) {
  const site = await requireMySite(ctx, args.siteId);
  const { offices, rivals, rivalOffice } = await localSetup(ctx, site, true);
  const office = openOffice(offices, args.officeId);
  if (!office) return { lines: [] };
  return { lines: await officeLines(ctx, office, rivalsOf(office, rivals, rivalOffice), await officeSearches(ctx, site, office, offices)) };
}

/** The office and its competitors, month by month over its searches, for Local rankings' 12-month chart. */
async function officeLines(ctx: SiteReader, office: Doc<"listings">, competitors: readonly Doc<"listings">[], searches: readonly string[]) {
  if (!office.point) return [];
  const months = monthsEnding(ukDay(), 12);
  const businesses = [office, ...competitors];
  const byListing = await mapMonths(ctx, office.point, searches, businesses.map((business) => business._id), months);
  return businesses.map((business) => ({
    key: business._id as string,
    name: business.name,
    you: business._id === office._id,
    months: byListing.get(business._id) ?? [],
  }));
}

const mapSearchArgs = { siteId: v.id("companyWebsites"), officeId: v.optional(v.id("listings")), keyword: v.string() };

export const mapSearch = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: mapSearchArgs,
  returns: v.union(v.null(), v.object({
    office: v.object({ listingId: v.id("listings"), name: v.string(), town: v.union(v.string(), v.null()) }),
    keyword: v.string(),
    day: v.string(),
    volume: v.union(v.number(), v.null()),
    place: v.number(),
    change: v.union(v.number(), v.null()),
    googlePosition: v.union(v.number(), v.null()),
    boxRating: v.union(v.number(), v.null()),
    boxReviews: v.union(v.number(), v.null()),
    you: v.union(v.null(), listingRowValidator),
    businesses: v.array(v.object({
      ...listingRowValidator.fields,
      place: v.number(),
      reason: v.union(v.string(), v.null()),
      you: v.boolean(),
      watched: v.boolean(),
      /** Its local rank on the check before, for Up or down: null when it wasn't among those read, or no check came before. */
      before: v.union(v.number(), v.null()),
    })),
    /** You, the local pack and the competitors you track that show, month by month: the search's 12-month chart. */
    lines: v.array(monthLineValidator({ rank: nullableNumber })),
    seen: seenValidator,
  })),
  handler: async (ctx, args) => await readMapSearch(ctx, args),
});

/** mapSearch's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readMapSearch(ctx: SiteReader, args: ObjectType<typeof mapSearchArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const { offices, rivals } = await localSetup(ctx, site);
  const office = openOffice(offices, args.officeId);
  if (!office?.point) return null;
  const [latest, before] = await latestChecks(ctx, office.point, args.keyword);
  if (!latest) return null;
  const listings = await listingsById(ctx, latest.listingIds);
  const reasonOf = unpackColumn(latest.reasonOf);
  const watched = new Set(rivals.map((rival) => rival._id as string));
  const businesses = latest.listingIds.flatMap((id, at) => {
    const listing = listings.get(id);
    if (!listing) return [];
    const reason = reasonOf[at];
    return [{
      ...listingRowOf(listing),
      place: at + 1,
      reason: reason === undefined ? null : latest.reasons[reason] ?? null,
      you: id === office._id,
      watched: watched.has(id),
      before: before && before.listingIds.includes(id) ? before.listingIds.indexOf(id) + 1 : null,
    }];
  });
  const place = latest.listingIds.indexOf(office._id) + 1;
  const previous = before ? before.listingIds.indexOf(office._id) + 1 : null;
  const box = businesses.slice(0, 3);
  const [volumes, positions] = await Promise.all([
    searchVolumesOf(ctx, site, [args.keyword]),
    googlePositions(ctx, site.website._id, site.place, [args.keyword]),
  ]);
  const search = {
    office: { listingId: office._id, name: office.name, town: office.town ?? null },
    keyword: args.keyword,
    day: latest.day,
    volume: volumes.get(args.keyword) ?? null,
    place,
    change: previous !== null && previous > 0 && place > 0 ? previous - place : null,
    googlePosition: positions.get(args.keyword) ?? null,
    boxRating: averageOf(box.map((business) => business.rating)),
    boxReviews: averageOf(box.map((business) => business.reviews)),
    you: listingRowOf(office as Doc<"listings">),
    businesses,
  };
  const charted = chartedOf(office._id, latest.listingIds, watched);
  const ranks = await searchRankMonths(ctx, office.point, args.keyword, charted, monthsEnding(ukDay(), 12));
  const lines = charted.map((id) => ({
    key: id as string,
    name: id === office._id ? office.name : listings.get(id)?.name ?? "",
    you: id === office._id,
    months: ranks.get(id) ?? [],
  }));
  return { ...search, lines, seen: mapSearchSees(search) };
}

/** A search's chart lines: you, then the local pack, then any competitor you track further down. */
function chartedOf(officeId: Id<"listings">, listingIds: readonly Id<"listings">[], watched: ReadonlySet<string>): Id<"listings">[] {
  return [officeId, ...listingIds.slice(0, 3), ...listingIds.filter((id) => watched.has(id))].filter((id, at, all) => all.indexOf(id) === at);
}

export const mapSearchProfileMonths = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: mapSearchArgs,
  /**
   * The same businesses as `mapSearch`'s lines, each one's star rating and the reviews it held at each month's end: the
   * search's chart when its Show menu picks Rating or Reviews (Seven tables made lean, 17 December 2026). Read apart, and
   * only once picked, so the search's own page reads no more than before. Null where Hakken holds no reading that month.
   */
  returns: v.array(monthLineValidator({ rating: nullableNumber, reviews: nullableNumber })),
  handler: async (ctx, args) => await readMapSearchProfileMonths(ctx, args),
});

/** mapSearchProfileMonths's answer: each charted business's last weekly reading in each month (`listingWeeks`). */
export async function readMapSearchProfileMonths(ctx: SiteReader, args: ObjectType<typeof mapSearchArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const { offices, rivals } = await localSetup(ctx, site);
  const office = openOffice(offices, args.officeId);
  if (!office?.point) return [];
  const [latest] = await latestChecks(ctx, office.point, args.keyword);
  if (!latest) return [];
  const charted = chartedOf(office._id, latest.listingIds, new Set(rivals.map((rival) => rival._id as string)));
  const listings = await listingsById(ctx, charted);
  const months = monthsEnding(ukDay(), 12);
  return await Promise.all(charted.map(async (id) => {
    const last = new Map<string, { rating?: number | null; reviews?: number | null }>();
    for (const week of await readListingWeeks(ctx, id)) last.set(week.day.slice(0, 7), week satisfies ListingWeek);
    // The month a business was last seen holds what the table beside the chart shows: its listing's own rating and
    // reviews, which any map check files. A business only ever seen on the map, never read whole, has no weeks, so it
    // still draws its latest month (the page audit, 17 December 2026: the top 3's lines were empty).
    const listing = id === office._id ? null : listings.get(id);
    const seen = listing ?? office;
    if (seen.rating !== undefined || seen.reviews !== undefined) {
      const month = ukDay(seen.seenAt).slice(0, 7);
      last.set(month, { rating: seen.rating ?? last.get(month)?.rating ?? null, reviews: seen.reviews ?? last.get(month)?.reviews ?? null });
    }
    return {
      key: id as string,
      name: id === office._id ? office.name : listing?.name ?? "",
      you: id === office._id,
      months: months.map((month) => ({ month, rating: last.get(month)?.rating ?? null, reviews: last.get(month)?.reviews ?? null })),
    };
  }));
}
