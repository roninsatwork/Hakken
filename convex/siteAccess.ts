import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import type { TenantQueryCtx } from "./tenantFunctions";
import { getActiveCompanyId } from "./authz";
import { readFanOutLimits } from "./fanOutLimits";
import { SEO_COMPETITORS_PER_WEBSITE } from "./seoCollectionPolicy";
import { appError } from "./utils/appError";
import { DEFAULT_LOCATION_CODE, findSeoLocation } from "./utils/seoLocations";
import { isTrackedHold, listOwnerHold } from "./utils/websitePairing";
import { loadSite, type Site } from "./websiteSiteRows";

/**
 * Who may read a site on the client's Sites screens, and what sits beside it.
 *
 * See docs/plans/active/user-sites-plan.md, "Only this company's data" and
 * D17. The company is the caller's — `ctx.companyId`, which honours a super
 * admin's impersonation — and **never** anything in the address. The site id
 * in the address is checked against it: a hold that belongs to another
 * company answers exactly as a missing one does, so an address cannot be
 * guessed into somebody else's data.
 *
 * **Every hold is a Site (D17).** The company's own websites and the ones it
 * watches all open the same pages. What sits beside the open site is its
 * **group**: an owned site and the competitors tracked against it. On the
 * owned site's pages the rivals are its competitors; on a competitor's pages
 * they are the owned site and the other competitors. A competitor watched
 * against nothing has no group, so its rivals are every other hold.
 *
 * Every Sites query enters through here and then reads only through the hold.
 * Nothing starts from a shared table and walks outward.
 */

type Reader = { db: QueryCtx["db"] };

/** Holds read for one company. More websites than this is a plan conversation. */
export const MAX_HOLDS = 200;

export type HoldSummary = {
  siteId: Id<"companyWebsites">;
  host: string;
  relationship: "OWNED" | "TRACKED";
  /** The owned site a competitor is watched against, when it is. */
  ofHost: string | null;
  /** That owned site's hold, so a list can hang each competitor under it. */
  ofSiteId: Id<"companyWebsites"> | null;
};

export type CompanyHold = { hold: Doc<"companyWebsites">; website: Doc<"websites">; summary: HoldSummary };

/**
 * What reading a site needs: the database, and the caller's company. A
 * query's or a mutation's — or the Assistant's, whose company is the
 * conversation's (`assistantReads.ts`), never anything a model wrote.
 */
export type SiteReader = Pick<TenantQueryCtx, "companyId"> & Reader;

/** A saved OAuth state is useful only while its starter can still manage this site. */
export async function pendingSiteConnectionAllowed(
  ctx: Pick<QueryCtx, "db">,
  pendingBy: Id<"users"> | undefined,
  companyId: Id<"companies">,
  companyWebsiteId: Id<"companyWebsites">,
) {
  if (!pendingBy) return false;
  const [starter, hold] = await Promise.all([ctx.db.get(pendingBy), ctx.db.get(companyWebsiteId)]);
  return !!starter && !!hold && hold.companyId === companyId && !isTrackedHold(hold) &&
    (starter.role === "SUPER_ADMIN" || (starter.role === "ADMIN" && getActiveCompanyId(starter) === companyId));
}

/** The site, when it is one of the caller's company's holds; otherwise null. */
export async function findMySite(ctx: SiteReader, siteId: Id<"companyWebsites">): Promise<Site | null> {
  if (!ctx.companyId) return null;
  const hold = await ctx.db.get(siteId);
  if (!hold || hold.companyId !== ctx.companyId) return null;
  return await loadSite(ctx, siteId);
}

/** As `findMySite`, for a query that has nothing to show without the site. */
export async function requireMySite(ctx: SiteReader, siteId: Id<"companyWebsites">): Promise<Site> {
  const site = await findMySite(ctx, siteId);
  if (!site) throw appError("NOT_FOUND", "That website is not one your company holds.");
  return site;
}

/** Owned sites first, then by host, so every list reads the same way each time. */
export function byHoldOrder(left: { summary: HoldSummary }, right: { summary: HoldSummary }): number {
  if (left.summary.relationship !== right.summary.relationship) {
    return left.summary.relationship === "OWNED" ? -1 : 1;
  }
  return left.summary.host.localeCompare(right.summary.host);
}

/** Each hold with its website and summary, for holds read together with the websites they name. */
async function holdRows(ctx: Reader, holds: readonly Doc<"companyWebsites">[]): Promise<CompanyHold[]> {
  const websites = new Map<Id<"websites">, Doc<"websites">>();
  for (const website of await Promise.all(holds.map((hold) => ctx.db.get(hold.websiteId)))) {
    if (website) websites.set(website._id, website);
  }
  // A company holds each host once, so a website names at most one owned hold.
  const ownedByWebsite = new Map(holds.filter((hold) => !isTrackedHold(hold)).map((hold) => [hold.websiteId, hold._id]));
  const rows = holds.flatMap((hold) => {
    const website = websites.get(hold.websiteId);
    if (!website) return [];
    const tracked = isTrackedHold(hold);
    const against = tracked && hold.againstWebsiteId ? websites.get(hold.againstWebsiteId) : undefined;
    const ofSiteId = tracked && hold.againstWebsiteId ? ownedByWebsite.get(hold.againstWebsiteId) ?? null : null;
    return [{
      hold,
      website,
      summary: {
        siteId: hold._id,
        host: website.displayHost,
        relationship: tracked ? ("TRACKED" as const) : ("OWNED" as const),
        ofHost: against?.displayHost ?? null,
        ofSiteId,
      },
    }];
  });
  return rows.sort(byHoldOrder);
}

/** Every website a company holds, owned and watched, each with its summary, in list order. */
export async function companyHolds(ctx: Reader, companyId: Id<"companies">): Promise<CompanyHold[]> {
  const holds = await ctx.db
    .query("companyWebsites")
    .withIndex("by_company", (q) => q.eq("companyId", companyId))
    .take(MAX_HOLDS);
  return await holdRows(ctx, holds);
}

/**
 * The websites tracked against one of the company's own, as holds, first tracked first: every one the monthly check
 * collects (`competitorsPerSite`, read as `seoCollection.ts` reads it), never a smaller number of its own. Brand
 * radar, ChatGPT's reading and Web mentions read only the first 4 until 7 December 2026, and every screen's group was
 * cut from the company's first 200 holds (Anthony: "what is the point of tracking a website if we don't track it",
 * then "the cap is the number of tracked websites").
 */
export async function trackedHoldsAgainst(ctx: Reader, hold: Doc<"companyWebsites">): Promise<Doc<"companyWebsites">[]> {
  const { competitorsPerSite } = await readFanOutLimits(ctx, hold.companyId, hold._id);
  const holds = await ctx.db
    .query("companyWebsites")
    .withIndex("by_company_against", (q) => q.eq("companyId", hold.companyId).eq("againstWebsiteId", hold.websiteId))
    .take(Math.min(SEO_COMPETITORS_PER_WEBSITE, competitorsPerSite));
  return holds.filter(isTrackedHold);
}

export type MyRival = { hold: Doc<"companyWebsites">; website: Doc<"websites">; summary: HoldSummary };

/**
 * The owned hold a site's group hangs from: the site itself when it is owned,
 * the owned site it is watched against when it is a competitor, or null for a
 * competitor watched against nothing.
 */
export function groupOwner(site: Site): Doc<"companyWebsites"> | null {
  return listOwnerHold(site.hold, site.pair);
}

/** The holds beside this site on its pages: the rest of its group (see the header). */
export async function myRivals(ctx: Reader, site: Site): Promise<MyRival[]> {
  const owner = groupOwner(site);
  if (!owner) return (await companyHolds(ctx, site.hold.companyId)).filter((entry) => entry.hold._id !== site.hold._id);
  // The group read by its own index: its owned website and every website tracked against it, never a group cut from the
  // company's first holds, which left the websites added last off every screen once a company held 200.
  const group = [owner, ...await trackedHoldsAgainst(ctx, owner)];
  return (await holdRows(ctx, group)).filter((entry) => entry.hold._id !== site.hold._id);
}

/**
 * The hold whose searches and questions a site's pages read
 * (docs/plans/active/private-tracking-lists-plan.md): an owned site's own; a
 * competitor's, the owned site it is watched against, because that is what
 * the company chose to measure it on; none for a competitor watched against
 * nothing (V8). A company's lists are read only through this, with
 * `holdLists.ts`, so no screen can reach another company's.
 */
export function listHold(site: Site): Id<"companyWebsites"> | null {
  return groupOwner(site)?._id ?? null;
}

/**
 * The place the site's questions are asked from, exactly as the collection
 * sends it (`seoCollection.ts`): the list's own website's chosen place, or none
 * when nobody chose one. Fan-out searches are filed under what was sent
 * (`fanOutPlace`), so they are read by it too — never by `site.place`, which
 * falls back to the United Kingdom when none was chosen. Reading by that hid
 * the fan-out searches of every engine that takes a place, on the Sites
 * screens, until 2026-09-26 (Anthony, asking why the page showed only one
 * engine's).
 */
export function askedPlace(site: Site): number | undefined {
  return groupOwner(site)?.locationCode;
}

/**
 * The website the site's questions are about, which keys the answer stats
 * (`websiteQuestionStats`): the list's own website — the owned site's, for a
 * competitor. Facts about answers, shared; which questions a screen walks
 * comes from `listHold`.
 */
export function listWebsiteId(site: Site): Id<"websites"> {
  return groupOwner(site)?.websiteId ?? site.website._id;
}

/** The name of the place a site is read from, for a person. */
export function placeName(site: Site): string {
  return findSeoLocation(site.place)?.label ?? findSeoLocation(DEFAULT_LOCATION_CODE)?.label ?? "";
}

/** Whether that place takes "the" in a sentence, as the United Kingdom does: "from the United Kingdom". */
export function placeTakesThe(site: Site): boolean {
  return (findSeoLocation(site.place) ?? findSeoLocation(DEFAULT_LOCATION_CODE))?.the === true;
}

/**
 * The most rows one page of a Sites table may ask for: the largest of the
 * reader's choices of 25, 50, 75 or 100 (docs/plans/active/
 * sites-table-pages-plan.md, T2).
 */
export const SITE_PAGE_MAX = 100;

/**
 * A page request as the browser sent it, held to `SITE_PAGE_MAX` rows: the
 * page size is the caller's to choose, and a caller asking for fifty thousand
 * rows would read a whole table in one go (D15).
 */
export function sitePage<Options extends { numItems: number }>(options: Options): Options {
  return { ...options, numItems: Math.max(1, Math.min(options.numItems, SITE_PAGE_MAX)) };
}
