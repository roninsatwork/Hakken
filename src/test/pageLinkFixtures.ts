import { middle, reachOfPages, type LinkPageIn } from "../../convex/utils/harmonicCentrality";
import type { Id } from "../../convex/_generated/dataModel";
import type { MutationCtx } from "../../convex/_generated/server";

/**
 * A website's links as Site audit keeps them (`siteLinkRuns`, `sitePageLinks`, `sitePageLinkers`), worked out by the run's
 * own maths from which page links to which: for a test of any screen that shows internal links or harmonic centrality.
 */
export async function keepPageLinks(ctx: { db: MutationCtx["db"] }, websiteId: Id<"websites">, pages: Array<{ page: string; depth: number | null; to?: Record<string, string>; inbound?: number; read?: boolean }>): Promise<void> {
  const given: LinkPageIn[] = pages.map(({ page, depth, to = {}, inbound = pages.length, read = true }) => ({ page, depth, inbound, read, links: Object.entries(to).map(([path, words]) => ({ to: path, words })) }));
  const reach = reachOfPages(given, new Map(), { opened: pages.length, whole: true });
  const builtAt = Date.now();
  for (const row of reach) {
    const { from, noLinks, via, score, ...kept } = row;
    void score;
    await ctx.db.insert("sitePageLinks", { websiteId, builtAt, ...kept, ...(noLinks ? { noLinks } : {}), ...(via ? { via } : {}) });
    if (from.length > 0) await ctx.db.insert("sitePageLinkers", { websiteId, builtAt, page: row.page, from });
  }
  await ctx.db.insert("siteLinkRuns", {
    websiteId, month: "2026-12", startedAt: builtAt, status: "DONE", stepAt: builtAt, waits: 0,
    shown: {
      builtAt, day: "2026-12-19", month: "2026-12", pages: pages.length, read: given.filter((page) => page.read).length, links: reach.reduce((sum, row) => sum + row.links, 0), fromSitemap: true, leftOut: 0,
      auditDay: "2026-12-02", auditWhole: true, typicalLinks: middle(reach.map((row) => row.links)), typicalDepth: middle(reach.flatMap((row) => (row.depth === null ? [] : [row.depth]))),
    },
  });
}
