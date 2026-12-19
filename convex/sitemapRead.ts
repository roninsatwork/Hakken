"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { REBUILD_WAIT_MS } from "./siteSummaries";
import { SITEMAP_PAGES_PER_WRITE, forCollectionValidator, sitemapReadKey } from "./sitemaps";
import { sitemapFetcher } from "./utils/sitemapFetch";
import { readSitemap } from "./utils/sitemapReading";

/**
 * Read one website's sitemap now, and keep what it lists
 * (docs/plans/active/page-groups-plan.md). Asked for at the end of each
 * collection (`readCycleSitemaps`), and can be run on its own for one website
 * from the dashboard's function runner.
 *
 * Free: the sitemap is the website's own public file. The reading stops at
 * the largest `sitemapPagesRead` of the companies whose own website it is,
 * and says so. One reading of a website at a time, as the site rebuilds take
 * their turn. A reading that reached nothing at all — the website did not
 * answer — leaves the last reading in place rather than wiping it, and a
 * collection's is tried again by itself (`noteSitemapFailed`); one that found
 * no sitemap where the website did answer is kept, and Settings says so.
 */
type SitemapPage = { page: string; file: string; lastmod?: string };

/** Whether a new reading lists exactly the pages a held reading does, in the same order. */
async function listsHeldPages(ctx: ActionCtx, websiteId: Id<"websites">, heldReadAt: number, pages: readonly SitemapPage[]): Promise<boolean> {
  let at = 0;
  for (let cursor: string | null = null; ;) {
    const held: { rows: SitemapPage[]; cursor: string; isDone: boolean } =
      await ctx.runQuery(internal.sitemaps.heldSitemapPages, { websiteId, readAt: heldReadAt, cursor });
    for (const row of held.rows) {
      const page = pages[at];
      if (!page || page.page !== row.page || page.file !== row.file || (page.lastmod ?? null) !== (row.lastmod ?? null)) return false;
      at += 1;
    }
    if (held.isDone) return at === pages.length;
    cursor = held.cursor;
  }
}

export const readWebsiteSitemap = internalAction({
  args: {
    websiteId: v.id("websites"),
    /** The address a person gave in Settings, tried first and kept once it's read. */
    given: v.optional(v.string()),
    /** The collection it's read for: none for an address checked in Settings. */
    forCollection: v.optional(forCollectionValidator),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const key = sitemapReadKey(args.websiteId);
    if (!(await ctx.runMutation(internal.siteSummaries.beginRebuild, { key }))) {
      await ctx.scheduler.runAfter(REBUILD_WAIT_MS, internal.sitemapRead.readWebsiteSitemap, args);
      return null;
    }
    try {
      const target = await ctx.runQuery(internal.sitemaps.sitemapTarget, { websiteId: args.websiteId });
      if (!target) return null;
      // Tried again by itself only while nothing has read it since, and the collection is still on.
      if ((args.forCollection?.tries ?? 0) > 0 && !(target.failed && target.collecting)) return null;
      const reading = await readSitemap({ host: target.host, limit: target.limit, given: args.given ?? target.given, fetchText: sitemapFetcher(target.host) });
      const readAt = Date.now();
      const failure = { websiteId: args.websiteId, at: readAt, ...(reading.why ? { why: reading.why } : {}), ...(args.forCollection ? { forCollection: args.forCollection } : {}) };
      if (reading.problem === "UNREACHABLE" && target.readAt !== null) {
        await ctx.runMutation(internal.sitemaps.noteSitemapFailed, failure);
        return null;
      }

      const day = new Date(readAt).toISOString().slice(0, 10);
      // The same pages as the reading held — most days — are kept, not
      // written again and the old ones removed (dataforseo-cost-plan.md, A3).
      const kept = target.pagesReadAt !== null && await listsHeldPages(ctx, args.websiteId, target.pagesReadAt, reading.pages)
        ? target.pagesReadAt
        : null;
      if (kept === null) {
        for (let start = 0; start < reading.pages.length; start += SITEMAP_PAGES_PER_WRITE) {
          await ctx.runMutation(internal.sitemaps.writeSitemapPages, {
            websiteId: args.websiteId,
            readAt,
            rows: reading.pages.slice(start, start + SITEMAP_PAGES_PER_WRITE),
          });
        }
      }
      await ctx.runMutation(internal.sitemaps.switchSitemap, {
        websiteId: args.websiteId,
        readAt,
        day,
        source: reading.source,
        ...(reading.address ? { address: reading.address } : {}),
        ...(args.given && reading.source === "GIVEN" ? { given: args.given } : {}),
        ...(args.forCollection ? { forCollection: args.forCollection } : {}),
        files: reading.files,
        pages: reading.pages.length,
        cut: reading.cut,
        ...(reading.problem ? { problem: reading.problem } : {}),
        ...(kept !== null ? { pagesReadAt: kept } : {}),
      });
      if (reading.problem === "UNREACHABLE") await ctx.runMutation(internal.sitemaps.noteSitemapFailed, failure);
      // Any other reading's pages go: the last one's, or one that died before it switched.
      while ((await ctx.runMutation(internal.sitemaps.dropOldSitemapPages, { websiteId: args.websiteId, keepReadAt: kept ?? readAt })) > 0) {
        // Each pass removes a batch of the last reading's pages; the next takes the rest.
      }
      // Every owner's Your pages, from the new reading.
      await ctx.runMutation(internal.holdPages.requestWebsiteRebuilds, { websiteId: args.websiteId });
    } finally {
      await ctx.runMutation(internal.siteSummaries.endRebuild, { key });
    }
    return null;
  },
});

/**
 * Whether there's a sitemap at an address a person gave (Settings → Sitemap → Check this address): fetched once, on the
 * website itself only, and stopped at its first page. Why not, as a code, when there isn't one. Nothing is kept.
 */
export const trySitemapAddress = internalAction({
  args: { host: v.string(), address: v.string() },
  returns: v.union(v.null(), v.string()),
  handler: async (_ctx, args): Promise<string | null> => {
    const got = await sitemapFetcher(args.host)(args.address, "sitemap", () => false);
    if (!got.ok) return got.problem;
    return "parsed" in got && got.parsed.kind !== "other" ? null : "NOT_A_SITEMAP";
  },
});
