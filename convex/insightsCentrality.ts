import { v } from "convex/values";
import { ownSite, pageKey, readPages } from "./insightsPagesRead";
import { noLinksValidator } from "./sitePageLinks";
import { everyPageLinks, linkState, linkStateValidator, pageLinkersValidator, pageReachValidator, readPageLinkers, readPageReach, shownRun, shownRunValidator } from "./sitePageReach";
import { tenantQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { menuFeaturesFor } from "./utils/featureSwitchReads";
import { yourPagesList } from "./yourPages";
import type { SiteReader } from "./siteAccess";
import type { Site } from "./websiteSiteRows";

/**
 * Insights → Harmonic Centrality, and part 08 of Insights → Pages → a page (internal-links-build-plan-2026-12-19.md,
 * phases 4 to 6): how easy each page of one of the company's own websites is to get to. The links and places are Site
 * audit's (`sitePageReach.ts`). The Google clicks and classifications are Insights → Pages' own, for the last whole month.
 * Nothing here is kept for Insights alone. Without Visibility, whose Site audit they come from, nothing shows.
 */

const nullableNumber = v.union(v.number(), v.null());
const siteArg = { siteId: v.id("companyWebsites") };
const OFF = "OFF" as const;

async function visibilityOn(ctx: SiteReader, site: Site): Promise<boolean> {
  return (await menuFeaturesFor(ctx, site.hold.companyId)).includes(MENU_FEATURES.visibility);
}

/** Every page with its place, links and clicks from home: the map and the table, sent whole. */
export const centralityPages = tenantQuery({
  args: siteArg,
  returns: v.object({
    state: v.union(linkStateValidator, v.literal(OFF)),
    shown: v.union(v.null(), shownRunValidator),
    /** The day of the newest site audit, and how many pages it opened, for a website with nothing to show yet. */
    audit: v.union(v.null(), v.object({ day: v.string(), pages: v.number() })),
    pages: v.array(v.object({ /** Its key on Insights → Pages (`pageKey`), which its own page opens by. */ key: v.string(), page: v.string(), rank: v.number(), links: v.number(), depth: nullableNumber, noLinks: v.union(noLinksValidator, v.null()), via: v.union(v.string(), v.null()) })),
  }),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    if (!(await visibilityOn(ctx, site))) return { state: OFF, shown: null, audit: null, pages: [] };
    const websiteId = site.website._id;
    const { state, shown } = await linkState(ctx, websiteId);
    const crawl = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", websiteId)).order("desc").first();
    const rows = shown ? await everyPageLinks(ctx, websiteId, shown.builtAt) : [];
    return {
      state,
      shown: shown ? shownRun(shown) : null,
      audit: crawl ? { day: crawl.day, pages: crawl.pagesCrawled } : null,
      pages: rows.map((row) => ({ key: pageKey(row.page), page: row.page, rank: row.rank, links: row.links, depth: row.depth, noLinks: row.noLinks ?? null, via: row.via ?? null })),
    };
  },
});

/** Each page's classification and its Google clicks in the last whole month, by its key: read apart, as they change daily. */
export const centralityFigures = tenantQuery({
  args: siteArg,
  returns: v.union(v.null(), v.object({
    span: v.union(v.null(), v.object({ from: v.string(), to: v.string() })),
    /** False while Search Console isn't connected or is switched off: the clicks column goes. */
    clicksKept: v.boolean(),
    /** Whether the groups are the website's own classifications, or Hakken's page types until it has any. */
    classified: v.boolean(),
    /** The classifications, A to Z; none for page types, which the screen names itself. */
    kinds: v.array(v.object({ value: v.string(), label: v.string() })),
    pages: v.array(v.object({ key: v.string(), kind: v.string(), clicks: nullableNumber })),
  })),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    const copy = await yourPagesList(ctx, site.hold._id);
    if (!copy) return null;
    const read = await readPages(ctx, site, "lastMonth", copy);
    const { shown } = await linkState(ctx, site.website._id);
    const classified = copy.groupBy === "CLASSIFICATION";
    if (!shown) return { span: read.span, clicksKept: read.sections.searchConsole, classified, kinds: read.kinds, pages: [] };
    // Until the website has classifications of its own, each page's type, as its other screens name it.
    const types = new Map(classified ? [] : copy.rows.map((row) => [pageKey(row.page), row.kind]));
    // Only the pages the map has: Insights → Pages also lists those Google or Analytics alone knows.
    const held = new Set((await everyPageLinks(ctx, site.website._id, shown.builtAt)).map((row) => pageKey(row.page)));
    return {
      span: read.span,
      clicksKept: read.sections.searchConsole,
      classified,
      kinds: read.kinds,
      pages: read.pages.filter((page) => held.has(page.key)).map((page) => ({ key: page.key, kind: types.get(page.key) ?? page.kindValue, clicks: page.clicks })),
    };
  },
});

const pageArgs = { ...siteArg, page: v.string() };

/** Part 08: one page's place and the pages round it. Null for a company without Visibility, so the part isn't drawn. */
export const pageCentrality = tenantQuery({
  args: pageArgs,
  returns: v.union(v.null(), pageReachValidator),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    return (await visibilityOn(ctx, site)) ? await readPageReach(ctx, site.website._id, args.page) : null;
  },
});

/** The pages that link to one, for its card on the map: read when a page is picked. */
export const pageCentralityLinkers = tenantQuery({
  args: pageArgs,
  returns: pageLinkersValidator,
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    return (await visibilityOn(ctx, site)) ? await readPageLinkers(ctx, site.website._id, args.page) : [];
  },
});
