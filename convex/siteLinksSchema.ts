import { defineTable } from "convex/server";
import { v } from "convex/values";

/** A website's internal links and harmonic centrality, apart from the other Site tables (`siteSchema.ts`). */
export const siteLinkTables = {
  /**
   * Which page of a website links to which, in the pages' own words, and how easy each is to get to (harmonic centrality;
   * internal-links-build-plan-2026-12-19.md). Site audit reads the pages once a month after its crawl (`sitePageLinksRun.ts`).
   * A row a website: the run under way, and the figures its screens show, which change in one step when a run finishes.
   */
  siteLinkRuns: defineTable({
    websiteId: v.id("websites"),
    /** The month being read, "2026-12", and when this run started, which every step of it carries. */
    month: v.string(),
    startedAt: v.number(),
    status: v.union(v.literal("RUNNING"), v.literal("DONE"), v.literal("FAILED")),
    why: v.optional(v.string()),
    /** When its last step began: a run is judged alive by this, never by its start. */
    stepAt: v.number(),
    /** Times it has waited for a busy page reader, or been woken after a step was lost. */
    waits: v.number(),
    /** How far down its list of pages it has got, how many of them gave no answer yet, and whether it's trying those again. */
    at: v.optional(v.number()),
    missed: v.optional(v.number()),
    again: v.optional(v.boolean()),
    /** The figures on screen: the rows that carry this `builtAt`. Absent until a first run finishes. */
    shown: v.optional(v.object({
      builtAt: v.number(),
      day: v.string(),
      month: v.string(),
      pages: v.number(),
      /** Pages whose words were read; the rest couldn't be, so their links aren't counted. */
      read: v.number(),
      links: v.number(),
      fromSitemap: v.boolean(),
      /** Pages past the most read for one website, left out. */
      leftOut: v.number(),
      auditDay: v.optional(v.string()),
      auditWhole: v.boolean(),
      typicalLinks: v.union(v.number(), v.null()),
      typicalDepth: v.union(v.number(), v.null()),
    })),
  }).index("by_website", ["websiteId"]),

  /** One page of the website in a finished run: its internal links, its place and how far the other pages are from it. */
  sitePageLinks: defineTable({
    websiteId: v.id("websites"),
    builtAt: v.number(),
    page: v.string(),
    read: v.boolean(),
    depth: v.union(v.number(), v.null()),
    links: v.number(),
    rank: v.number(),
    /** Other pages 1, 2, 3 and 4 or more clicks away, and those that get here only through the menu or footer. */
    clicks: v.array(v.number()),
    menuOnly: v.number(),
    noLinks: v.optional(v.union(v.literal("MENU"), v.literal("OTHER"), v.literal("NONE"), v.literal("UNKNOWN"))),
    /** The page that links to it one click nearer home: the map's line. */
    via: v.optional(v.string()),
  }).index("by_site_built_page", ["websiteId", "builtAt", "page"]),

  /** The pages that link to a page, each with the words it links with: kept apart, as a list can be hundreds long. */
  sitePageLinkers: defineTable({
    websiteId: v.id("websites"),
    builtAt: v.number(),
    page: v.string(),
    from: v.array(v.object({ page: v.string(), words: v.string() })),
  }).index("by_site_built_page", ["websiteId", "builtAt", "page"]),
};
