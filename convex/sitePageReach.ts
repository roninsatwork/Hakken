import { v, type Infer } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { requireMySite, type SiteReader } from "./siteAccess";
import { linkRunOf, noLinksValidator } from "./sitePageLinks";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { MAP_PAGES_MOST, pathKey } from "./utils/harmonicCentrality";
import { isTrackedHold } from "./utils/websitePairing";
import { insightsOn } from "./topicResults";

/**
 * How easy a page is to get to, as Site audit shows it (internal-links-build-plan-2026-12-19.md, phase 2): its place, its
 * internal links, the pages 1, 2 and 3 clicks away and the pages that link to it. Insights' part 08 and its Harmonic
 * Centrality page read the same rows through the same functions, so a page has one number wherever it's shown.
 */

type Reader = { db: QueryCtx["db"] };
type Shown = NonNullable<Doc<"siteLinkRuns">["shown"]>;
const nullableNumber = v.union(v.number(), v.null());

/** What a website's links can show: its figures, a first reading under way, one that couldn't be done, or nothing yet. */
export const linkStateValidator = v.union(v.literal("READY"), v.literal("READING"), v.literal("FAILED"), v.literal("NONE"));
export const shownRunValidator = v.object({
  /** The day the figures were worked out, and the pages read out of all there are. */
  day: v.string(), pages: v.number(), read: v.number(), leftOut: v.number(), fromSitemap: v.boolean(), auditWhole: v.boolean(), auditDay: v.union(v.string(), v.null()),
  typicalLinks: nullableNumber, typicalDepth: nullableNumber,
});

export async function linkState(ctx: Reader, websiteId: Id<"websites">): Promise<{ state: Infer<typeof linkStateValidator>; shown: Shown | null }> {
  const run = await linkRunOf(ctx, websiteId);
  if (run?.shown) return { state: "READY", shown: run.shown };
  return { state: !run ? "NONE" : run.status === "RUNNING" ? "READING" : "FAILED", shown: null };
}

export const shownRun = ({ day, pages, read, leftOut, fromSitemap, auditWhole, auditDay, typicalLinks, typicalDepth }: Shown) =>
  ({ day, pages, read, leftOut, fromSitemap, auditWhole, auditDay: auditDay ?? null, typicalLinks, typicalDepth });

/** A page's row, found by its address with its closing slash or without. */
export async function pageLinksOf(ctx: Reader, websiteId: Id<"websites">, builtAt: number, page: string): Promise<Doc<"sitePageLinks"> | null> {
  const key = pathKey(page);
  const plain = page.split(/[?#]/)[0].replace(/\/+$/, "") || "/";
  for (const form of new Set([plain, key].flatMap((each) => (each === "/" ? ["/"] : [`${each}/`, each])))) {
    const row = await ctx.db.query("sitePageLinks").withIndex("by_site_built_page", (q) => q.eq("websiteId", websiteId).eq("builtAt", builtAt).eq("page", form)).first();
    if (row) return row;
  }
  return null;
}

/** Pages' rows read at once. The run keeps `LINK_PAGES_MOST` pages at most, so every row is read. */
const LINK_ROWS_READ = 500;
/** Every page's row, in the order of their addresses. */
export async function everyPageLinks(ctx: Reader, websiteId: Id<"websites">, builtAt: number): Promise<Doc<"sitePageLinks">[]> {
  const rows: Doc<"sitePageLinks">[] = [];
  for (let last = ""; ; ) {
    const after = last;
    const batch = await ctx.db.query("sitePageLinks").withIndex("by_site_built_page", (q) => q.eq("websiteId", websiteId).eq("builtAt", builtAt).gt("page", after)).take(LINK_ROWS_READ);
    rows.push(...batch);
    if (batch.length < LINK_ROWS_READ) return rows;
    last = batch[batch.length - 1].page;
  }
}

/** Every page's internal links by its key, for a list that shows them beside its own figures; null before a first run. */
export async function linkCounts(ctx: Reader, websiteId: Id<"websites">): Promise<Map<string, number> | null> {
  const { shown } = await linkState(ctx, websiteId);
  if (!shown) return null;
  const rows = await everyPageLinks(ctx, websiteId, shown.builtAt);
  return new Map(rows.map((row) => [pathKey(row.page), row.links]));
}

/** One page's internal links, the number every screen shows; null before a first run, or for a page it doesn't hold. */
export async function linkCountOf(ctx: Reader, websiteId: Id<"websites">, page: string): Promise<number | null> {
  const { shown } = await linkState(ctx, websiteId);
  return shown ? (await pageLinksOf(ctx, websiteId, shown.builtAt, page))?.links ?? null : null;
}

const linkerValidator = v.object({ page: v.string(), words: v.string(), rank: v.number(), depth: nullableNumber });
export const pageReachValidator = v.object({
  state: linkStateValidator,
  shown: v.union(v.null(), shownRunValidator),
  /** Null for a page the website's list doesn't hold. */
  page: v.union(v.null(), v.object({
    page: v.string(), read: v.boolean(), rank: v.number(), links: v.number(), depth: nullableNumber, clicks: v.array(v.number()), menuOnly: v.number(), noLinks: v.union(noLinksValidator, v.null()),
  })),
  /** The pages nearest to it, each with its clicks, and the words it links with when it's one click away. */
  near: v.array(v.object({ page: v.string(), clicks: v.number(), words: v.union(v.string(), v.null()) })),
  /** How many pages can get there in all, when more than `near` holds. */
  nearCut: nullableNumber,
});

/** Pages whose links are read at once as the rings are drawn, so it stops soon after it has all it draws. */
const RING_ROWS_READ = 20;

/** One page's place and the pages round it. The clicks are counted here from who links to whom, as the run counted them. */
export async function readPageReach(ctx: Reader, websiteId: Id<"websites">, page: string): Promise<Infer<typeof pageReachValidator>> {
  const { state, shown } = await linkState(ctx, websiteId);
  if (!shown) return { state, shown: null, page: null, near: [], nearCut: null };
  const own = await pageLinksOf(ctx, websiteId, shown.builtAt, page);
  if (!own) return { state, shown: shownRun(shown), page: null, near: [], nearCut: null };
  // Out from the page a ring at a time, reading only the rows of the pages just reached, and no further than the chart
  // draws: every row of a website of 5,000 pages is more than one read may hold.
  const fromOf = async (each: string) =>
    (await ctx.db.query("sitePageLinkers").withIndex("by_site_built_page", (q) => q.eq("websiteId", websiteId).eq("builtAt", shown.builtAt).eq("page", each)).first())?.from ?? [];
  const near: Array<{ page: string; clicks: number; words: string | null }> = [];
  const seen = new Set([own.page]);
  let edge = [own.page];
  for (let clicks = 1; edge.length > 0 && near.length < MAP_PAGES_MOST; clicks += 1) {
    const ring = new Map<string, string>();
    for (let at = 0; at < edge.length && near.length + ring.size < MAP_PAGES_MOST; at += RING_ROWS_READ) {
      for (const link of (await Promise.all(edge.slice(at, at + RING_ROWS_READ).map(fromOf))).flat()) if (!seen.has(link.page)) ring.set(link.page, link.words);
    }
    edge = [...ring.keys()].sort();
    for (const each of edge) {
      seen.add(each);
      near.push({ page: each, clicks, words: clicks === 1 ? ring.get(each) ?? null : null });
    }
  }
  const reaching = own.clicks.reduce((sum, count) => sum + count, 0);
  return {
    state,
    shown: shownRun(shown),
    page: { page: own.page, read: own.read, rank: own.rank, links: own.links, depth: own.depth, clicks: own.clicks, menuOnly: own.menuOnly, noLinks: own.noLinks ?? null },
    near: near.slice(0, MAP_PAGES_MOST),
    nearCut: reaching > MAP_PAGES_MOST ? reaching : null,
  };
}

async function linkersOf(ctx: Reader, websiteId: Id<"websites">, builtAt: number, page: string): Promise<Array<{ page: string; words: string }>> {
  return (await ctx.db.query("sitePageLinkers").withIndex("by_site_built_page", (q) => q.eq("websiteId", websiteId).eq("builtAt", builtAt).eq("page", page)).first())?.from ?? [];
}

/** One page's internal links and the words of each, for a screen that says which words they use most. */
export async function linkWordsOf(ctx: Reader, websiteId: Id<"websites">, page: string): Promise<{ links: number | null; words: string[] }> {
  const { shown } = await linkState(ctx, websiteId);
  const own = shown ? await pageLinksOf(ctx, websiteId, shown.builtAt, page) : null;
  if (!shown || !own) return { links: null, words: [] };
  return { links: own.links, words: (await linkersOf(ctx, websiteId, shown.builtAt, own.page)).map((link) => link.words) };
}

/** Pages linking to a page looked up one by one; past it, every page's row is read instead. */
const LINKERS_LOOKED_UP = 500;

/** The pages that link to one, easiest to get to first, each with the words it links with. */
export async function readPageLinkers(ctx: Reader, websiteId: Id<"websites">, page: string): Promise<Array<Infer<typeof linkerValidator>>> {
  const { shown } = await linkState(ctx, websiteId);
  const own = shown ? await pageLinksOf(ctx, websiteId, shown.builtAt, page) : null;
  if (!shown || !own) return [];
  const from = await linkersOf(ctx, websiteId, shown.builtAt, own.page);
  // Looked up one by one for a short list, and from every page's row for a long one: a query may only look up so many.
  const held = new Map<string, { rank: number; depth: number | null }>();
  if (from.length > LINKERS_LOOKED_UP) for (const each of await everyPageLinks(ctx, websiteId, shown.builtAt)) held.set(each.page, each);
  else {
    await Promise.all(from.map(async (link) => {
      const each = await ctx.db.query("sitePageLinks").withIndex("by_site_built_page", (q) => q.eq("websiteId", websiteId).eq("builtAt", shown.builtAt).eq("page", link.page)).first();
      if (each) held.set(link.page, each);
    }));
  }
  return from.flatMap((link) => { const each = held.get(link.page); return each ? [{ ...link, rank: each.rank, depth: each.depth }] : []; }).sort((left, right) => left.rank - right.rank || left.page.localeCompare(right.page));
}
export const pageLinkersValidator = v.array(linkerValidator);

const pageArgs = { siteId: v.id("companyWebsites"), page: v.string() };

/**
 * Site audit → a page: its Harmonic centrality part, for the company's own websites while it has Insights on, as only their
 * pages are read. Null otherwise: for a website it tracks, even one another company owns here, and without Insights.
 */
export const pageReach = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: pageArgs,
  returns: v.union(v.null(), pageReachValidator),
  handler: async (ctx, args) => {
    const websiteId = await ownWebsiteOf(ctx, args.siteId);
    return websiteId ? await readPageReach(ctx, websiteId, args.page) : null;
  },
});

/** Site audit → a page → Pages linking here. Empty wherever the part above isn't shown. */
export const pageLinkers = moduleQuery({
  module: MENU_FEATURES.visibility,
  args: pageArgs,
  returns: pageLinkersValidator,
  handler: async (ctx, args) => {
    const websiteId = await ownWebsiteOf(ctx, args.siteId);
    return websiteId ? await readPageLinkers(ctx, websiteId, args.page) : [];
  },
});

/** The website behind one of the company's holds, when the company owns it and has Insights on. */
export async function ownWebsiteOf(ctx: SiteReader, siteId: Id<"companyWebsites">): Promise<Id<"websites"> | null> {
  const site = await requireMySite(ctx, siteId);
  return !isTrackedHold(site.hold) && (await insightsOn(ctx, site.hold.companyId)) ? site.website._id : null;
}
