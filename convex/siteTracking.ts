import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { readFanOutLimits } from "./fanOutLimits";
import { requireAsker } from "./generativeAsk";
import { holdSearch, holdSearches } from "./holdLists";
import { removeHoldCore } from "./holdRemoval";
import { companyHolds, groupOwner, placeName, placeTakesThe, requireMySite } from "./siteAccess";
import { moduleMutation, moduleQuery, type TenantMutationCtx, type TenantQueryCtx } from "./tenantFunctions";
import { pairTrackedCore, trackCompetitorCore } from "./websiteAttachments";
import { addWebsiteKeywordCore, readSearchPhrase, removeWebsiteKeywordCore, setWebsiteKeywordActiveCore } from "./websiteCanonical";
import { appError } from "./utils/appError";
import { MENU_FEATURES } from "./utils/coreModules";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * A client's own changes to what's tracked for their websites, on Visibility's pages
 * (docs/plans/active/clients-mix-build-plan-2026-12-05.md; Anthony picked the mix on 5 December 2026, then "Go"):
 *
 * - **Tracked searches**, a page of its own under Organic search: add a search, pause it, check it again, stop.
 * - **Tracked websites**: track a website, stop tracking one, and compare one with another of your websites instead.
 *
 * The same rules as Admin's, through the same cores (`addWebsiteKeywordCore`, `setWebsiteKeywordActiveCore`,
 * `removeWebsiteKeywordCore`, `trackCompetitorCore`, `removeHoldCore`, `pairTrackedCore`), audited as from Visibility.
 * Read-only and auditor accounts are refused (`requireAsker`). A limit is refused before anything is saved, in the
 * client's own words.
 */

type QueryCtx = TenantQueryCtx;
type MutationCtx = TenantMutationCtx;

const FROM = "SITES";
const REFUSAL = "Your account can read Visibility, not change what's tracked.";
/** Enough of a website's tracked searches to know whether one more fits: its limit is at most 1,000. */
const SEARCHES_COUNTED = 1_001;

/** One of the company's own websites, or refused: a tracked website's searches are the website's it's compared with. */
async function requireOwnSite(ctx: QueryCtx | MutationCtx, siteId: Id<"companyWebsites">) {
  const site = await requireMySite(ctx, siteId);
  if (isTrackedHold(site.hold)) throw appError("INVALID_INPUT", "Open one of your own websites to change what's tracked for it.");
  return site;
}

/** The websites tracked against one of the company's own. */
async function trackedAgainst(ctx: QueryCtx | MutationCtx, hold: Doc<"companyWebsites">): Promise<Doc<"companyWebsites">[]> {
  const { competitorsPerSite } = await readFanOutLimits(ctx, hold.companyId, hold._id);
  const rows = await ctx.db
    .query("companyWebsites")
    .withIndex("by_company_against", (q) => q.eq("companyId", hold.companyId).eq("againstWebsiteId", hold.websiteId))
    .take(competitorsPerSite + 1);
  return rows.filter(isTrackedHold);
}

/** What Tracked searches and Add a search say: how many are tracked, the most, and where Google is asked from. */
export const trackedSearchRoom = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    own: v.boolean(),
    tracked: v.number(),
    limit: v.number(),
    place: v.string(),
    /** The place takes "the" in a sentence: "from the United Kingdom". */
    placeThe: v.boolean(),
    /**
     * On a tracked website's page, the company's own website whose searches it shows ("the searches you track for
     * example.co.uk"); null on your own website's page, and on a tracked website compared with none.
     */
    listHost: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const own = !isTrackedHold(site.hold);
    const owner = own ? null : groupOwner(site);
    const [searches, limits, ownerWebsite] = await Promise.all([
      own ? holdSearches(ctx, site.hold._id, SEARCHES_COUNTED) : Promise.resolve([]),
      readFanOutLimits(ctx, site.hold.companyId, site.hold._id),
      owner ? ctx.db.get(owner.websiteId) : Promise.resolve(null),
    ]);
    return {
      own,
      tracked: searches.length,
      limit: limits.trackedPerSite,
      place: placeName(site),
      placeThe: placeTakesThe(site),
      listHost: ownerWebsite?.displayHost ?? null,
    };
  },
});

export const addMySearch = moduleMutation({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites"), search: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    requireAsker(ctx, REFUSAL);
    const site = await requireOwnSite(ctx, args.siteId);
    const hold = site.hold;
    const { keyword } = readSearchPhrase(args.search);
    if (await holdSearch(ctx, hold._id, keyword)) throw appError("INVALID_INPUT", "You already track that keyword.");
    const listSize = (await holdSearches(ctx, hold._id, SEARCHES_COUNTED)).length;
    const { trackedPerSite } = await readFanOutLimits(ctx, hold.companyId, hold._id);
    if (listSize >= trackedPerSite) {
      throw appError("INVALID_INPUT", `You're tracking ${trackedPerSite.toLocaleString("en-GB")} keywords, the most for this website. Stop one to add another.`);
    }
    await addWebsiteKeywordCore(ctx, { companyWebsiteId: hold._id, keyword, userId: ctx.userId, addedFrom: "HAND", listSize });
    return null;
  },
});

/** One of the company's own tracked searches, or refused. */
async function requireMySearch(ctx: MutationCtx, siteId: Id<"companyWebsites">, search: string) {
  requireAsker(ctx, REFUSAL);
  const site = await requireOwnSite(ctx, siteId);
  const row = await holdSearch(ctx, site.hold._id, search);
  if (!row) throw appError("NOT_FOUND", "That search isn't tracked for this website.");
  return row;
}

/** Pause a tracked search, or check it again. A paused search isn't checked, and keeps its rankings so far. */
export const pauseMySearch = moduleMutation({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites"), search: v.string(), paused: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await requireMySearch(ctx, args.siteId, args.search);
    if (row.isActive === !args.paused) return null;
    await setWebsiteKeywordActiveCore(ctx, row, !args.paused, ctx.userId, FROM);
    return null;
  },
});

/** Stop checking a search. Its rankings so far are kept, and show again if it's added back. */
export const stopMySearch = moduleMutation({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites"), search: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const row = await requireMySearch(ctx, args.siteId, args.search);
    await removeWebsiteKeywordCore(ctx, row, ctx.userId, FROM);
    return null;
  },
});

/** What Tracked websites, Track a website and the move page say: how many are tracked, the most, and the other websites. */
export const trackedWebsiteRoom = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({
    /** The company's own website the page is for: the website itself, or the one a tracked website is compared with. */
    own: v.union(v.null(), v.object({ siteId: v.id("companyWebsites"), host: v.string() })),
    tracked: v.number(),
    limit: v.number(),
    /** The company's own websites, for the move page. */
    owned: v.array(v.object({ siteId: v.id("companyWebsites"), host: v.string() })),
  }),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const holds = await companyHolds(ctx, site.hold.companyId);
    const owned = holds.filter((entry) => entry.summary.relationship === "OWNED");
    const owner = isTrackedHold(site.hold) ? owned.find((entry) => entry.website._id === site.hold.againstWebsiteId) ?? null : owned.find((entry) => entry.hold._id === site.hold._id) ?? null;
    const [tracked, limits] = owner
      ? await Promise.all([trackedAgainst(ctx, owner.hold), readFanOutLimits(ctx, owner.hold.companyId, owner.hold._id)])
      : [[], await readFanOutLimits(ctx, site.hold.companyId, site.hold._id)];
    return {
      own: owner ? { siteId: owner.hold._id, host: owner.website.displayHost } : null,
      tracked: tracked.length,
      limit: limits.competitorsPerSite,
      owned: owned.map((entry) => ({ siteId: entry.hold._id, host: entry.website.displayHost })),
    };
  },
});

/** Track a website, compared with one of the company's own, up to that website's limit. */
export const trackMyWebsite = moduleMutation({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites"), address: v.string() },
  returns: v.id("companyWebsites"),
  handler: async (ctx, args) => {
    requireAsker(ctx, REFUSAL);
    const site = await requireOwnSite(ctx, args.siteId);
    await refuseAtLimit(ctx, site.hold);
    return await trackCompetitorCore(ctx, { companyWebsiteId: site.hold._id, url: args.address, userId: ctx.userId, via: "added", from: FROM });
  },
});

async function refuseAtLimit(ctx: MutationCtx, owner: Doc<"companyWebsites">) {
  const { competitorsPerSite } = await readFanOutLimits(ctx, owner.companyId, owner._id);
  if ((await trackedAgainst(ctx, owner)).length >= competitorsPerSite) {
    const website = await ctx.db.get(owner.websiteId);
    throw appError("INVALID_INPUT", `You're tracking ${competitorsPerSite} websites for ${website?.displayHost ?? "this website"}, the most it can have. Stop one to track another.`);
  }
}

/** One of the company's tracked websites, or refused. */
async function requireMyTracked(ctx: MutationCtx, siteId: Id<"companyWebsites">) {
  requireAsker(ctx, REFUSAL);
  const site = await requireMySite(ctx, siteId);
  if (!isTrackedHold(site.hold)) throw appError("INVALID_INPUT", "That's one of your own websites, not a tracked one.");
  return site.hold;
}

/** Stop tracking a website. What was collected for it stays with the website, and shows again if it's tracked again. */
export const stopTrackingMine = moduleMutation({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const hold = await requireMyTracked(ctx, args.siteId);
    await removeHoldCore(ctx, hold, ctx.userId, FROM);
    return null;
  },
});

/**
 * Compare a tracked website with another of the company's own instead. It takes that website's searches, questions,
 * day and place, and keeps its own switch. Refused past that website's limit.
 */
export const moveMyTracked = moduleMutation({
  module: MENU_FEATURES.visibility,
  args: { siteId: v.id("companyWebsites"), toSiteId: v.id("companyWebsites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const hold = await requireMyTracked(ctx, args.siteId);
    const to = await requireOwnSite(ctx, args.toSiteId);
    if (to.hold.websiteId === hold.againstWebsiteId) return null;
    await refuseAtLimit(ctx, to.hold);
    await pairTrackedCore(ctx, hold, to.hold._id, ctx.userId, { keepSwitch: true, from: FROM });
    return null;
  },
});
