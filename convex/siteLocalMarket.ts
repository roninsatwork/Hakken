import { v } from "convex/values";
import { localMarketSees } from "./utils/sees/local";
import { seeing, seenValidator } from "./utils/hakkenSees";
import type { Doc, Id } from "./_generated/dataModel";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite, type SiteReader } from "./siteAccess";
import { ACTIVITY_KINDS } from "./localSchema";
import { listingRowOf, listingRowValidator, readListingWeeks } from "./localListings";
import { MAP_BOX, listingsById, localSetup, officeChecks, officeSearches, openOffice, rivalsOf } from "./localReads";
import { activityMonths } from "./localMonths";
import { monthsEnding } from "./siteReviews";
import { unpackColumn } from "./utils/packedColumns";
import { ukDay } from "./utils/calendarPeriods";

/**
 * Visibility → Local → Local market and Rival activity
 * (docs/plans/active/discovery-local-reputation-ai-plan.md, §7; drawn as
 * "More · Local market" and "More · Rival activity"): every business of an
 * office's kind round it, and what the rivals watched do on Google — their
 * posts, offers and questions, and the changes to their profiles, the rating
 * and photo ones worked out from their weeks.
 */

const officeOptionValidator = v.object({ listingId: v.id("listings"), name: v.string(), town: v.union(v.string(), v.null()) });

const localMarketArgs = { siteId: v.id("companyWebsites"), officeId: v.optional(v.id("listings")) };

export const localMarket = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: localMarketArgs,
  returns: v.object({
    offices: v.array(officeOptionValidator),
    km: v.number(),
    day: v.union(v.string(), v.null()),
    total: v.union(v.number(), v.null()),
    rows: v.array(v.object({
      ...listingRowValidator.fields,
      metres: v.union(v.number(), v.null()),
      /** Searches it is in the office's map box for, on their newest checks. */
      mapBox: v.number(),
      you: v.boolean(),
      watched: v.boolean(),
    })),
    seen: seenValidator,
  }),
  handler: async (ctx, args) => await readLocalMarket(ctx, args),
});

/** localMarket's answer for the company the reader carries: the screen's, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export const readLocalMarket = seeing(async (ctx: SiteReader, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) => {
  const site = await requireMySite(ctx, args.siteId);
  const { offices, rivals, limits } = await localSetup(ctx, site);
  const office = openOffice(offices, args.officeId);
  const options = offices.map((entry) => ({ listingId: entry._id, name: entry.name, town: entry.town ?? null }));
  const km = limits?.localMarketKm ?? 10;
  if (!office?.point || !office.categoryIds?.[0]) return { offices: options, km, day: null, total: null, rows: [] };
  const part = await ctx.db
    .query("localMarketParts")
    .withIndex("by_market", (q) => q.eq("category", office.categoryIds![0]).eq("point", office.point!).eq("km", km))
    .unique();
  if (!part) return { offices: options, km, day: null, total: null, rows: [] };

  const checks = await officeChecks(ctx, office, await officeSearches(ctx, site, office, offices), false);
  const boxes = [...checks.values()].map((check) => check.latest.listingIds.slice(0, MAP_BOX));
  const listings = await listingsById(ctx, part.listingIds);
  const metres = unpackColumn(part.metres);
  const watched = new Set(rivals.map((rival) => rival._id as string));
  const rows = part.listingIds.flatMap((id, at) => {
    const listing = listings.get(id);
    if (!listing) return [];
    return [{
      ...listingRowOf(listing),
      metres: id === office._id ? null : metres[at] ?? null,
      mapBox: boxes.filter((box) => box.includes(id)).length,
      you: id === office._id,
      watched: watched.has(id),
    }];
  });
  if (!rows.some((row) => row.you)) rows.unshift({ ...listingRowOf(office), metres: null, mapBox: boxes.filter((box) => box.includes(office._id)).length, you: true, watched: false });
  return { offices: options, km, day: part.day, total: part.total, rows };
}, localMarketSees);

/**
 * Local competitors' 12-month chart, a read of its own so the page reads within its budget (local-redo-plan-2026-12-01.md):
 * the office and the competitors tracked against it, month by month. Posts every month, from Google's own dates;
 * profile changes from the first reading.
 */
export const competitorMonths = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: localMarketArgs,
  returns: v.object({
    lines: v.array(v.object({
      key: v.string(),
      name: v.string(),
      you: v.boolean(),
      months: v.array(v.object({ month: v.string(), posts: v.union(v.number(), v.null()), changes: v.union(v.number(), v.null()) })),
    })),
  }),
  handler: async (ctx, args) => await readCompetitorMonths(ctx, args),
});

/** competitorMonths's answer: the screen's chart, and a chat app's question's (`chatAppEyes/visibility.ts`). */
export async function readCompetitorMonths(ctx: SiteReader, args: { siteId: Id<"companyWebsites">; officeId?: Id<"listings"> }) {
  const site = await requireMySite(ctx, args.siteId);
  const { offices, rivals, rivalOffice } = await localSetup(ctx, site, true);
  const office = openOffice(offices, args.officeId);
  return { lines: office ? await activityLines(ctx, office, rivalsOf(office, rivals, rivalOffice)) : [] };
}

/** The office and its competitors' posts and profile changes, month by month, for Local competitors' chart. */
async function activityLines(ctx: SiteReader, office: Doc<"listings">, competitors: readonly Doc<"listings">[]) {
  const months = monthsEnding(ukDay(), 12);
  return await Promise.all([office, ...competitors].map(async (business) => ({
    key: business._id as string,
    name: business.name,
    you: business._id === office._id,
    months: await activityMonths(ctx, business._id, months),
  })));
}

/** What a rival's activity line says happened: a post, an offer, a change to its profile. */
export const activityKindValidator = v.union(
  ...ACTIVITY_KINDS.filter((kind) => kind !== "QUESTION").map((kind) => v.literal(kind)),
  v.literal("RATING_CHANGE"),
  v.literal("PHOTOS_ADDED"),
);

/** A listing's weekly readings as the changes between them: a rating moving, reviews or photos added. */
export function weekLines(weeks: Awaited<ReturnType<typeof readListingWeeks>>) {
  const lines: Array<{ kind: "RATING_CHANGE" | "PHOTOS_ADDED"; day: string; from: number; to: number }> = [];
  for (let at = 1; at < weeks.length; at += 1) {
    const [was, now] = [weeks[at - 1], weeks[at]];
    if (was.rating !== undefined && now.rating !== undefined && was.rating !== now.rating) {
      lines.push({ kind: "RATING_CHANGE", day: now.day, from: was.rating, to: now.rating });
    }
    if (was.photos !== undefined && now.photos !== undefined && now.photos > was.photos) {
      lines.push({ kind: "PHOTOS_ADDED", day: now.day, from: was.photos, to: now.photos });
    }
  }
  return lines;
}
