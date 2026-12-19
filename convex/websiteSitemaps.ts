import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { getActiveCompanyId } from "./authz";
import { readFanOutLimits } from "./fanOutLimits";
import { findMySite } from "./siteAccess";
import { claimSchedule } from "./siteRankings";
import { REBUILD_TURN_MS } from "./siteSummaries";
import { sitemapFound, sitemapReadKey, sitemapReadingOf } from "./sitemaps";
import { adminAction, adminMutation, tenantQuery } from "./tenantFunctions";
import type { Site } from "./websiteSiteRows";
import { appError } from "./utils/appError";
import { fileNameOf, sitemapAddress } from "./utils/sitemapReading";
import { isTrackedHold } from "./utils/websitePairing";

/**
 * Settings → Your websites → a website → Sitemap (docs/plans/active/sitemap-and-freshness-plan-2026-12-18.md, steps 1
 * and 2; Anthony: "i tnink we need to ask fo rit if we canot find it"): the file that lists the website's pages, as the
 * last reading left it, and the two things a company's admin does about it: check an address, or say there isn't one.
 *
 * Everyone in the company sees it and only its admin changes it, as the rest of a website's settings
 * (`websiteSettings.ts`). Only the company's own websites. A sitemap is the website's own public file, so one reading is
 * shared by every company whose own website it is, and the address given is too.
 */

/**
 * Where the page stands: not looked for yet, read, looked for and not there, the website not reached, or a person said
 * there's none.
 */
const stateValidator = v.union(v.literal("NOT_READ"), v.literal("FOUND"), v.literal("NOT_FOUND"), v.literal("UNREACHABLE"), v.literal("NONE"));

const fileValidator = v.object({
  name: v.string(),
  url: v.string(),
  pages: v.number(),
  /** Why it wasn't read, as a code (`SitemapProblem`); null when it was. */
  problem: v.union(v.string(), v.null()),
  /** The pages read stopped here, at this website's limit. */
  cut: v.boolean(),
});

/** One of the company's own websites, or null. */
async function ownSite(ctx: Parameters<typeof findMySite>[0], siteId: Id<"companyWebsites">): Promise<Site | null> {
  const site = await findMySite(ctx, siteId);
  return site && !isTrackedHold(site.hold) ? site : null;
}

/** Whether the website's sitemap is being read now, or is about to be. */
async function readingNow(ctx: { db: QueryCtx["db"] }, websiteId: Id<"websites">): Promise<boolean> {
  const turn = await ctx.db.query("siteSummaryRequests").withIndex("by_key", (q) => q.eq("key", sitemapReadKey(websiteId))).unique();
  return turn?.pending === true || (turn?.runningSince !== undefined && Date.now() - turn.runningSince < REBUILD_TURN_MS);
}

export const mySitemap = tenantQuery({
  args: { siteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({
    host: v.string(),
    state: stateValidator,
    /** Where it was found, or the address given for it; null on a reading from before addresses were kept. */
    address: v.union(v.string(), v.null()),
    pages: v.number(),
    readDay: v.union(v.string(), v.null()),
    files: v.array(fileValidator),
    /** The day a later try reached nothing, when the pages shown are from before it. */
    failedDay: v.union(v.string(), v.null()),
    reading: v.boolean(),
    /** The website's collection is on, so its next one looks again. */
    collecting: v.boolean(),
  })),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    if (!site) return null;
    const [held, limits, reading] = await Promise.all([
      sitemapReadingOf(ctx, site.website._id),
      readFanOutLimits(ctx, site.hold.companyId, site.hold._id),
      readingNow(ctx, site.website._id),
    ]);
    const found = held !== null && sitemapFound(held);
    const lastRead = held?.files.filter((file) => !file.problem).at(-1);
    return {
      host: site.website.displayHost,
      state: held === null ? "NOT_READ" as const
        : found ? "FOUND" as const
          : held.none ? "NONE" as const
            : held.problem === "UNREACHABLE" ? "UNREACHABLE" as const : "NOT_FOUND" as const,
      // An address just given shows while it's read, and if it couldn't be, rather than the one before it.
      // A reading from before addresses were kept says it only where the sitemap is one file.
      address: (reading || held?.failed ? held?.given : null) ?? held?.address ?? held?.given ?? (found && held.files.length === 1 ? held.files[0].url : null),
      // The reading is shared: a company with a smaller limit holds the first of its pages.
      pages: Math.min(held?.pages ?? 0, limits.sitemapPagesRead),
      readDay: held ? held.day : null,
      files: (held?.files ?? []).map((file) => ({ name: fileNameOf(file.url), url: file.url, pages: file.pages, problem: file.problem ?? null, cut: held!.cut && file === lastRead })),
      failedDay: found && held?.failed ? new Date(held.failed.at).toISOString().slice(0, 10) : null,
      reading,
      collecting: site.schedule.active && site.hold.collectionEnabled !== false,
    };
  },
});

/** The website an address is checked for, when the caller's company owns it; null otherwise. */
export const checkTarget = internalQuery({
  args: { companyId: v.id("companies"), siteId: v.id("companyWebsites") },
  returns: v.union(v.null(), v.object({ host: v.string() })),
  handler: async (ctx, args) => {
    const site = await ownSite({ db: ctx.db, companyId: args.companyId }, args.siteId);
    return site ? { host: site.website.host } : null;
  },
});

/** An address checked and good: the website's sitemap read from it now, and audited as from Settings. */
export const readGivenAddress = internalMutation({
  args: { companyId: v.id("companies"), siteId: v.id("companyWebsites"), userId: v.id("users"), address: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const site = await ownSite({ db: ctx.db, companyId: args.companyId }, args.siteId);
    if (!site) return null;
    const websiteId = site.website._id;
    const held = await sitemapReadingOf(ctx, websiteId);
    // Kept at once, so a reading already waiting takes it too.
    if (held) await ctx.db.patch(held._id, { given: args.address, none: undefined });
    await ctx.db.insert("auditLogs", {
      actorId: args.userId,
      actionType: "SITEMAP_ADDRESS_GIVEN",
      entityId: site.hold._id,
      entityType: "companyWebsites",
      companyId: args.companyId,
      metadata: JSON.stringify({ website: site.website.host, before: held?.given ?? held?.address ?? null, after: args.address, from: "SETTINGS" }),
      timestamp: Date.now(),
    });
    if (await claimSchedule(ctx, sitemapReadKey(websiteId))) {
      await ctx.scheduler.runAfter(0, internal.sitemapRead.readWebsiteSitemap, { websiteId, given: args.address });
    }
    return null;
  },
});

/**
 * Check this address: fetched once, on the website itself only (`sitemapFetch.ts`'s guard), and when there's a sitemap
 * there its pages are read straight away, whether or not the website's collection is on: a person asked for it. Nothing is
 * bought, as it's the website's own public file. Answers what was wrong otherwise, and changes nothing.
 */
export const checkMySitemap = adminAction({
  args: { siteId: v.id("companyWebsites"), address: v.string() },
  returns: v.union(v.literal("FOUND"), v.literal("OTHER_WEBSITE"), v.literal("NOT_A_SITEMAP"), v.literal("NOT_OPENED"), v.literal("TOO_LARGE")),
  handler: async (ctx, args): Promise<"FOUND" | "OTHER_WEBSITE" | "NOT_A_SITEMAP" | "NOT_OPENED" | "TOO_LARGE"> => {
    const companyId = getActiveCompanyId(ctx.user) as Id<"companies"> | null | undefined;
    const target: { host: string } | null = companyId ? await ctx.runQuery(internal.websiteSitemaps.checkTarget, { companyId, siteId: args.siteId }) : null;
    if (!companyId || !target) throw appError("NOT_FOUND", "That website isn't one your company owns.");
    const typed = args.address.trim();
    // "example.com/sitemap.xml" is an address as people type one.
    const address = sitemapAddress(/^[a-z][a-z\d+.-]*:/i.test(typed) || typed.startsWith("/") ? typed : `https://${typed}`, target.host);
    if (!address) return "OTHER_WEBSITE";
    const problem: string | null = await ctx.runAction(internal.sitemapRead.trySitemapAddress, { host: target.host, address });
    if (problem === null) {
      await ctx.runMutation(internal.websiteSitemaps.readGivenAddress, { companyId, siteId: args.siteId, userId: ctx.userId, address });
      return "FOUND";
    }
    if (problem === "OTHER_WEBSITE" || problem === "NOT_A_SITEMAP" || problem === "TOO_LARGE") return problem;
    return problem.startsWith("MISSING:") ? "NOT_A_SITEMAP" : "NOT_OPENED";
  },
});

/** We don't have one: the page stops asking, and the next collection still looks (`switchSitemap` takes it off when it finds one). */
export const sayNoSitemap = adminMutation({
  args: { siteId: v.id("companyWebsites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    if (!site) throw appError("NOT_FOUND", "That website isn't one your company owns.");
    const held = await sitemapReadingOf(ctx, site.website._id);
    if (!held || sitemapFound(held)) throw appError("CONFLICT", "This website's sitemap has been found, or hasn't been looked for yet.");
    if (held.none) return null;
    await ctx.db.patch(held._id, { none: true, given: undefined });
    await ctx.db.insert("auditLogs", {
      actorId: ctx.userId,
      actionType: "SITEMAP_NONE",
      entityId: site.hold._id,
      entityType: "companyWebsites",
      companyId: site.hold.companyId,
      metadata: JSON.stringify({ website: site.website.host, from: "SETTINGS" }),
      timestamp: Date.now(),
    });
    return null;
  },
});
