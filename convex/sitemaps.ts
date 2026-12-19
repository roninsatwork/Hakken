import { v, type Infer } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { readFanOutLimits } from "./fanOutLimits";
import { claimSchedule } from "./siteRankings";
import { isTrackedHold } from "./utils/websitePairing";
import { SITEMAP_PART_PAGES, sitemapPagesPage, writeSitemapPart } from "./sitemapParts";
import { sitemapSourceValidator } from "./pagesSchema";
import { writeRunLine } from "./roleRuns";
import { companyCollectionSchedule } from "./seoScheduleService";
import { sitemapLine } from "./utils/sitemapLines";

/**
 * A website's sitemap, kept (docs/plans/active/page-groups-plan.md): the
 * newest reading (`siteSitemaps`) and the pages it listed
 * (`siteSitemapParts`, a thousand a record), by website — a sitemap is public, so one reading
 * serves every company whose own website it is, like the crawl.
 *
 * Read at each collection: when a company's collection finishes, each of its
 * own websites is read (`readCycleSitemaps`), once however many companies'
 * collections end that day (`SITEMAP_FRESH_MS`). Only while the company's
 * collection is on (Anthony, 19 December 2026: "Only when it's on"). Or when a
 * person presses Check this address in Settings (`websiteSitemaps.ts`). The
 * reading itself is a Node action (`sitemapRead.ts`); this keeps what it found
 * and asks for every owner's Your pages to be rebuilt. The run that opened the
 * collection says what came of each website's sitemap in its log.
 *
 * **A website that can't be reached is tried again by itself**
 * (`SITEMAP_RETRIES`), then left to the next collection.
 *
 * **Written beside, switched in one step.** A new reading's pages go in under
 * its own stamp, the website's reading is pointed at that stamp in one
 * mutation, and only then are the last reading's pages removed — so the
 * rebuild never reads half of one and half of the other.
 */

/** Sitemap pages written per mutation: one packed record (`sitemapParts.ts`). */
export const SITEMAP_PAGES_PER_WRITE = SITEMAP_PART_PAGES;

/** An older reading's records removed per mutation: each up to a thousand pages. */
const SITEMAP_PARTS_CLEARED = 10;

/** A website's holds read to find its owners: more companies than this holding one website is not a real case. */
const OWNERS_READ = 200;

/**
 * A website read this recently is not read again by another collection: two
 * companies whose own website it is, collecting the same day, read it once.
 * An on-demand reading (`readWebsiteSitemap`) always reads.
 */
export const SITEMAP_FRESH_MS = 6 * 60 * 60 * 1000;

/**
 * How long after a collection's reading reached nothing it is tried again: an hour, six hours, then a day
 * (sitemap-and-freshness-plan-2026-12-18.md, step 1). After the last, the next monthly collection looks.
 */
export const SITEMAP_RETRIES = [60 * 60 * 1000, 6 * 60 * 60 * 1000, 24 * 60 * 60 * 1000] as const;

/** The key a website's reading is asked for and takes its turn under. */
export const sitemapReadKey = (websiteId: Id<"websites">) => `sitemap:${websiteId}`;

type Reader = { db: QueryCtx["db"] };

/** The companies whose own website this is: its owned holds, never a competitor's. */
export async function ownedHoldsOf(ctx: Reader, websiteId: Id<"websites">): Promise<Doc<"companyWebsites">[]> {
  const holds = await ctx.db
    .query("companyWebsites")
    .withIndex("by_website", (q) => q.eq("websiteId", websiteId))
    .take(OWNERS_READ);
  return holds.filter((hold) => !isTrackedHold(hold));
}

/** A website's newest sitemap reading, or null before the first. */
export async function sitemapReadingOf(ctx: Reader, websiteId: Id<"websites">): Promise<Doc<"siteSitemaps"> | null> {
  return await ctx.db.query("siteSitemaps").withIndex("by_website", (q) => q.eq("websiteId", websiteId)).first();
}

/** Whether a reading found a sitemap: a file it read, or one too big to read. */
export function sitemapFound(reading: Pick<Doc<"siteSitemaps">, "files">): boolean {
  return reading.files.some((file) => !file.problem || file.problem === "TOO_LARGE");
}

/** The stamp a reading's pages carry: its own, or the reading before's when it found the same pages and kept them. */
export function pagesStampOf(reading: Pick<Doc<"siteSitemaps">, "readAt" | "pagesReadAt">): number {
  return reading.pagesReadAt ?? reading.readAt;
}

/**
 * What a reading needs: the website's host, and how many pages to read — the
 * largest `sitemapPagesRead` of the companies whose own website it is, since
 * the reading is shared; each company's Your pages holds to its own
 * (`holdPages.ts`) — and when it was last read, if it was. Null when nobody
 * owns it any more, or it is gone.
 */
export const sitemapTarget = internalQuery({
  args: { websiteId: v.id("websites") },
  returns: v.union(v.null(), v.object({
    host: v.string(),
    limit: v.number(),
    readAt: v.union(v.number(), v.null()),
    /** The stamp the held reading's pages carry (`pagesStampOf`), or null before the first. */
    pagesReadAt: v.union(v.number(), v.null()),
    /** The address a person gave for it, or null. */
    given: v.union(v.string(), v.null()),
    /** The last try reached nothing, and none since has: only then is it tried again by itself. */
    failed: v.boolean(),
    /** A company that owns it has its collection on: only then is it tried again by itself. */
    collecting: v.boolean(),
  })),
  handler: async (ctx, args) => {
    const website = await ctx.db.get(args.websiteId);
    if (!website) return null;
    const owners = await ownedHoldsOf(ctx, args.websiteId);
    if (owners.length === 0) return null;
    let limit = 0;
    for (const hold of owners) limit = Math.max(limit, (await readFanOutLimits(ctx, hold.companyId, hold._id)).sitemapPagesRead);
    const reading = await sitemapReadingOf(ctx, args.websiteId);
    let collecting = false;
    for (const hold of owners) collecting ||= hold.collectionEnabled !== false && (await companyCollectionSchedule(ctx, hold.companyId))?.isActive === true;
    return {
      host: website.host,
      limit,
      readAt: reading?.readAt ?? null,
      pagesReadAt: reading ? pagesStampOf(reading) : null,
      given: reading?.given ?? null,
      failed: reading?.failed !== undefined,
      collecting,
    };
  },
});

/** The collection a reading is for, so the run that opened it can say what came of it, and the retry it is of the three. */
export const forCollectionValidator = v.object({ runId: v.optional(v.id("agentRuns")), companyId: v.id("companies"), tries: v.number() });
export type ForCollection = Infer<typeof forCollectionValidator>;

/** Ask for a website's sitemap to be read, once, unless it was read in the last `SITEMAP_FRESH_MS`. */
export async function requestSitemapRead(ctx: MutationCtx, websiteId: Id<"websites">, forCollection?: ForCollection): Promise<"ASKED" | "FRESH" | "WAITING"> {
  const reading = await sitemapReadingOf(ctx, websiteId);
  if (reading && !reading.failed && Date.now() - reading.readAt < SITEMAP_FRESH_MS) return "FRESH";
  if (!(await claimSchedule(ctx, sitemapReadKey(websiteId)))) return "WAITING";
  await ctx.scheduler.runAfter(0, internal.sitemapRead.readWebsiteSitemap, { websiteId, ...(forCollection ? { forCollection } : {}) });
  return "ASKED";
}

/**
 * A company's collection has finished (`finishSeoCycle`): read the sitemap of
 * each of its own websites still being collected. A competitor's sitemap is
 * not read — Your pages is for a company's own websites. Nor is any while the
 * company's collection is off.
 */
export const readCycleSitemaps = internalMutation({
  args: { cycleId: v.id("seoCollectionCycles") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const cycle = await ctx.db.get(args.cycleId);
    if (!cycle) return null;
    if ((await companyCollectionSchedule(ctx, cycle.companyId))?.isActive !== true) return null;
    const holds = await ctx.db
      .query("companyWebsites")
      .withIndex("by_company", (q) => q.eq("companyId", cycle.companyId))
      .take(OWNERS_READ);
    const websites = new Set<Id<"websites">>();
    for (const hold of holds) {
      if (isTrackedHold(hold) || hold.collectionEnabled === false) continue;
      websites.add(hold.websiteId);
    }
    const forCollection = { ...(cycle.agentRunId ? { runId: cycle.agentRunId } : {}), companyId: cycle.companyId, tries: 0 };
    for (const websiteId of websites) {
      if ((await requestSitemapRead(ctx, websiteId, forCollection)) === "FRESH") await sayInRun(ctx, websiteId, forCollection, { kind: "ALREADY" });
    }
    return null;
  },
});

/** What came of a website's sitemap, on the run that opened the collection it was read for. */
async function sayInRun(ctx: MutationCtx, websiteId: Id<"websites">, forCollection: ForCollection, came: Parameters<typeof sitemapLine>[0]): Promise<void> {
  if (!forCollection.runId) return;
  const host = (await ctx.db.get(websiteId))?.displayHost ?? "";
  const line = sitemapLine(came);
  await writeRunLine(ctx, { runId: forCollection.runId, companyId: forCollection.companyId, heading: `Sitemap: ${host}`, detail: line.text, failed: line.failed });
}

/**
 * A try that reached nothing: noted on the website's reading, and tried again by itself while a collection asked for it
 * and tries are left (`SITEMAP_RETRIES`). The run that opened the collection says so.
 */
export const noteSitemapFailed = internalMutation({
  args: { websiteId: v.id("websites"), at: v.number(), why: v.optional(v.string()), forCollection: v.optional(forCollectionValidator) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const reading = await sitemapReadingOf(ctx, args.websiteId);
    if (reading) await ctx.db.patch(reading._id, { failed: { at: args.at, ...(args.why ? { why: args.why } : {}) } });
    const forCollection = args.forCollection;
    if (!forCollection) return null;
    const wait: number | undefined = SITEMAP_RETRIES[forCollection.tries];
    if (wait !== undefined) {
      await ctx.scheduler.runAfter(wait, internal.sitemapRead.readWebsiteSitemap, { websiteId: args.websiteId, forCollection: { ...forCollection, tries: forCollection.tries + 1 } });
    }
    await sayInRun(ctx, args.websiteId, forCollection, { kind: "FAILED", why: args.why ?? null, againMs: wait ?? null });
    return null;
  },
});

const pageRow = v.object({ page: v.string(), file: v.string(), lastmod: v.optional(v.string()) });

/** One batch of the pages a held reading lists, in the order read: to find whether a new reading lists the same. */
export const heldSitemapPages = internalQuery({
  args: { websiteId: v.id("websites"), readAt: v.number(), cursor: v.union(v.string(), v.null()) },
  returns: v.object({ rows: v.array(pageRow), cursor: v.string(), isDone: v.boolean() }),
  handler: async (ctx, args) => await sitemapPagesPage(ctx, args),
});

/** One batch of a new reading's pages, under its stamp, beside the reading before. */
export const writeSitemapPages = internalMutation({
  args: { websiteId: v.id("websites"), readAt: v.number(), rows: v.array(pageRow) },
  returns: v.null(),
  handler: async (ctx, args) => {
    // A batch is one packed record (`sitemapParts.ts`).
    await writeSitemapPart(ctx, { websiteId: args.websiteId, readAt: args.readAt }, args.rows);
    return null;
  },
});

/** Point the website at its new reading, in one step. */
export const switchSitemap = internalMutation({
  args: {
    websiteId: v.id("websites"),
    readAt: v.number(),
    day: v.string(),
    source: sitemapSourceValidator,
    address: v.optional(v.string()),
    /** The address a person gave: kept from the reading before when this one wasn't handed one. */
    given: v.optional(v.string()),
    files: v.array(v.object({ url: v.string(), pages: v.number(), problem: v.optional(v.string()) })),
    pages: v.number(),
    cut: v.boolean(),
    problem: v.optional(v.string()),
    /** The stamp of the pages it kept, when it found the reading before's again (`pagesStampOf`). */
    pagesReadAt: v.optional(v.number()),
    forCollection: v.optional(forCollectionValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db.query("siteSitemaps").withIndex("by_website", (q) => q.eq("websiteId", args.websiteId)).take(5);
    const given = args.given ?? existing[0]?.given;
    const fields = {
      websiteId: args.websiteId,
      source: args.source,
      ...(args.address ? { address: args.address } : {}),
      ...(given ? { given } : {}),
      // Still none, as a person said: one found takes it off.
      ...(existing[0]?.none && !sitemapFound(args) ? { none: true } : {}),
      files: args.files,
      pages: args.pages,
      cut: args.cut,
      ...(args.problem ? { problem: args.problem } : {}),
      day: args.day,
      readAt: args.readAt,
      ...(args.pagesReadAt !== undefined ? { pagesReadAt: args.pagesReadAt } : {}),
    };
    if (existing[0]) await ctx.db.replace(existing[0]._id, fields);
    else await ctx.db.insert("siteSitemaps", fields);
    for (const extra of existing.slice(1)) await ctx.db.delete(extra._id);
    // One that reached nothing says so itself (`noteSitemapFailed`).
    if (args.forCollection && args.problem !== "UNREACHABLE") {
      await sayInRun(ctx, args.websiteId, args.forCollection, { kind: "READ", pages: args.pages, cut: args.cut, files: args.files });
    }
    return null;
  },
});

/**
 * A batch of the pages of any reading but the one kept — the last reading's,
 * or a reading that died before it switched — answering how many went.
 */
export const dropOldSitemapPages = internalMutation({
  args: { websiteId: v.id("websites"), keepReadAt: v.number() },
  returns: v.number(),
  handler: async (ctx, args) => {
    const before = await ctx.db
      .query("siteSitemapParts")
      .withIndex("by_website_read", (q) => q.eq("websiteId", args.websiteId).lt("readAt", args.keepReadAt))
      .take(SITEMAP_PARTS_CLEARED);
    const parts = before.length > 0
      ? before
      : await ctx.db
        .query("siteSitemapParts")
        .withIndex("by_website_read", (q) => q.eq("websiteId", args.websiteId).gt("readAt", args.keepReadAt))
        .take(SITEMAP_PARTS_CLEARED);
    for (const part of parts) await ctx.db.delete(part._id);
    return parts.length;
  },
});
