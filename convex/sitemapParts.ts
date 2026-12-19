import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { packColumn, unpackColumn } from "./utils/packedColumns";

/**
 * A sitemap reading's pages, a thousand a record (core-data-normalisation-
 * plan.md §6.3, 2026-10-08): one row a page was 4,966 rows on dev, each its
 * website, reading, id and time beside its address — and its listing file's
 * name, the same few names over and over. A record keeps each file once.
 */

/** Pages a record holds. */
export const SITEMAP_PART_PAGES = 1_000;

/** A page as a sitemap listed it. */
export type SitemapPageRow = { page: string; file: string; lastmod?: string };

/** A reading's pages as one record. */
export async function writeSitemapPart(ctx: MutationCtx, reading: { websiteId: Id<"websites">; readAt: number }, rows: readonly SitemapPageRow[]): Promise<void> {
  if (rows.length === 0) return;
  const files = [...new Set(rows.map((row) => row.file))];
  const placeOf = new Map(files.map((file, at) => [file, at]));
  await ctx.db.insert("siteSitemapParts", {
    ...reading,
    pages: rows.map((row) => row.page),
    files,
    fileOf: packColumn(rows.map((row) => placeOf.get(row.file))),
    lastmods: rows.map((row) => row.lastmod ?? null),
  });
}

/** A record's pages, as rows, in the order listed. */
export function pagesOfPart(part: Doc<"siteSitemapParts">): SitemapPageRow[] {
  const fileOf = unpackColumn(part.fileOf);
  return part.pages.map((page, at) => {
    const lastmod = part.lastmods[at];
    return { page, file: part.files[fileOf[at] ?? 0], ...(lastmod !== null ? { lastmod } : {}) };
  });
}

/** Records read a request: two thousand pages, as the rows were read. */
const PARTS_A_READ = 2;

/** One batch of a reading's pages, in the order listed. */
export async function sitemapPagesPage(
  ctx: { db: QueryCtx["db"] },
  args: { websiteId: Id<"websites">; readAt: number; cursor: string | null },
): Promise<{ rows: SitemapPageRow[]; cursor: string; isDone: boolean }> {
  const result = await ctx.db
    .query("siteSitemapParts")
    .withIndex("by_website_read", (q) => q.eq("websiteId", args.websiteId).eq("readAt", args.readAt))
    .paginate({ cursor: args.cursor, numItems: PARTS_A_READ });
  return { rows: result.page.flatMap(pagesOfPart), cursor: result.continueCursor, isDone: result.isDone };
}

/**
 * Records of a reading one query reads for its pages' dates, at most: 25,000 pages, the most `sitemapPagesRead` offers.
 */
const DATE_PARTS_READ = 25;

/** Every page a reading listed with the date its sitemap gave it, as written, for Insights → Freshness. */
export async function sitemapDates(ctx: { db: QueryCtx["db"] }, websiteId: Id<"websites">, readAt: number): Promise<Array<{ page: string; lastmod: string | null }>> {
  const parts = await ctx.db
    .query("siteSitemapParts")
    .withIndex("by_website_read", (q) => q.eq("websiteId", websiteId).eq("readAt", readAt))
    .take(DATE_PARTS_READ);
  return parts.flatMap((part) => part.pages.map((page, at) => ({ page, lastmod: part.lastmods[at] ?? null })));
}
