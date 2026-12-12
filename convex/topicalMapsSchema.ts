import { defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * Topical Maps (topical-maps-build-plan-2026-12-10.md; Anthony, 10 December 2026: "build a topical authority map for the tracked
 * website, lets not use the competitors"). For each of a website's key topics, the pages a whole map has: its main page, the
 * pages under it that sell, and the guides and case studies under those. Each is marked "You have this" or "To write", with
 * Google's searches a month beside it. No tracked website comes into it.
 *
 * Insights reads what the sections saved: the key topics from Settings, Search Console's searches and pages, Visibility's
 * searches a month. A search a month it holds no figure for is bought by Visibility, the section the figure comes from
 * (Anthony, 7 December 2026: "if we need more data we strengthen the pillar it comes from"), and never by Insights itself.
 * Everything here is one company's own, read only through its website (`companyWebsiteId`), and goes with it.
 */

/** Sells, a guide or a case study (agreed 10 December 2026: three levels, guides only where people search for them). */
export const mapKindValidator = v.union(v.literal("SELLS"), v.literal("GUIDE"), v.literal("CASE_STUDY"));
/**
 * You have it and Google shows it on its first page (HAVE), you have it and Google shows it past its first page (IMPROVE),
 * or the website hasn't got it (WRITE). IMPROVE came with the full map (topical-maps-full-map-plan-2026-12-11.md, step 6).
 */
export const mapStatusValidator = v.union(v.literal("HAVE"), v.literal("IMPROVE"), v.literal("WRITE"));
/**
 * The step a map's build is on. The full map, searches first (topical-maps-full-map-plan-2026-12-11.md): IDEAS, a key topic's
 * searches from Visibility; GROUP, the specialist's pages from them; RESULTS, Google's first page for them; CHECK, the groups
 * held to Google's results; MATCH, the website's pages set against the map; READS, its pages' headings and links; BRIEF, a
 * brief for each page to write or improve; FINISH, the links, the plan and how much it covers. PROPOSE and VOLUMES were the
 * first map's, kept so a build made before it still reads.
 */
export const mapStageValidator = v.union(
  v.literal("PROPOSE"), v.literal("MATCH"), v.literal("VOLUMES"),
  v.literal("IDEAS"), v.literal("GROUP"), v.literal("RESULTS"), v.literal("CHECK"), v.literal("READS"), v.literal("BRIEF"), v.literal("FINISH"),
);

/** The two sides of a key topic's map: the pages that sell, and the guides and case studies that send readers to them. */
export const mapSideValidator = v.union(v.literal("SELLS"), v.literal("AROUND"));

/** A page's brief: what a page to write or to improve needs, written by the Topical Authority specialist. */
export const mapBriefValidator = v.object({
  /** Who the page is for, in a sentence. */
  who: v.string(),
  headings: v.array(v.string()),
  /** Google's questions for its searches it should answer, as Google asks them. */
  questions: v.array(v.string()),
  /** Words and searches to use, from its searches and Google's related searches. */
  words: v.array(v.string()),
  /** Proof to add, for a page that sells. */
  proof: v.array(v.string()),
  /** What to change, for a page to improve: what its own headings miss. */
  change: v.array(v.string()),
  /** The searches and the page it was written for, so a later map keeps it while neither changes. */
  writtenFor: v.string(),
});

/** A search a page on the map is for: its searches a month, and where Search Console says Google shows the website for it. */
export const mapSearchValidator = v.object({
  search: v.string(),
  /** Searches a month, or absent where none is held yet. */
  volume: v.optional(v.number()),
  /** The website's average place for it on Google over the last 3 months, and its page there, or absent where it isn't shown. */
  place: v.optional(v.number()),
  page: v.optional(v.string()),
});

/** A key topic in a map's build, as it was read when the build began, and how far the build has got with it. */
export const mapTopicValidator = v.object({
  key: v.string(),
  name: v.string(),
  covers: v.string(),
  /** Its pages are proposed, or carried on from the last map where it hasn't changed. */
  done: v.boolean(),
  /** The full map's steps for it: the searches it started from, its ideas held, and its groups made and checked. */
  seeds: v.optional(v.array(v.string())),
  ideas: v.optional(v.boolean()),
  grouped: v.optional(v.boolean()),
  checked: v.optional(v.boolean()),
  briefed: v.optional(v.boolean()),
  /** Searches its ideas held, and how many went on its map. */
  searchesFound: v.optional(v.number()),
  searchesPlaced: v.optional(v.number()),
  /** The rules its first grouping broke, kept while it's asked again once. */
  groupFaults: v.optional(v.array(v.string())),
  /** Its searches once cleaned, waiting for the specialist to group them; cleared once they're on its map or left out. */
  pool: v.optional(v.array(v.object({ search: v.string(), volume: v.union(v.number(), v.null()) }))),
  /** Times the Topical Authority specialist was asked and couldn't answer, each followed by a wait. */
  tries: v.number(),
  failed: v.optional(v.string()),
  /** Its pages came from the last map unchanged, so nothing was asked. */
  carried: v.optional(v.boolean()),
});

export const topicalMapTables = {
  /** One making of a website's map: monthly after its topic build, and when its key topics change. */
  insightMapBuilds: defineTable({
    companyId: v.id("companies"),
    companyWebsiteId: v.id("companyWebsites"),
    websiteId: v.id("websites"),
    host: v.string(),
    locationCode: v.number(),
    /** The month it was made in, "2026-12". */
    month: v.string(),
    status: v.union(v.literal("RUNNING"), v.literal("DONE"), v.literal("FAILED")),
    runId: v.id("agentRuns"),
    topics: v.array(mapTopicValidator),
    /**
     * The step it's on, when that step last moved and the times it was begun again. A step hands on to the next, as an action
     * stops at ten minutes, and one that stops moving is begun again by `watchMap`, twice at most.
     */
    stage: mapStageValidator,
    stepAt: v.number(),
    restarts: v.number(),
    /** Searches a month asked of Visibility for searches none was held for, and when. Absent where none was needed. */
    volumesAsked: v.optional(v.number()),
    volumesAskedAt: v.optional(v.number()),
    /** Whether Search Console gave the website's figures when its pages were matched. Absent on a map made before 11 December 2026. */
    searchConsole: v.optional(v.boolean()),
    /** Made searches first, the full map (topical-maps-full-map-plan-2026-12-11.md). Absent on a first map. */
    full: v.optional(v.boolean()),
    /** How its searches were chosen (`MAP_METHOD`): absent on a map made before 11 December 2026's change to Topics Compared's sort. */
    method: v.optional(v.number()),
    /** Google's first page asked of Visibility for the map's searches, and when (the full map, step 2). */
    resultsAsked: v.optional(v.number()),
    resultsAskedAt: v.optional(v.number()),
    /**
     * What the map asked Visibility to buy for it, at Visibility's prices: Google's first pages and search figures. Bought on
     * Visibility's own run, as the pillar owns its purchases, and counted here so the map's spend cap counts them too.
     */
    askedUsd: v.optional(v.number()),
    /** The website's own pages on the map read for their headings and links, and how many couldn't be. */
    pagesRead: v.optional(v.number()),
    pagesUnread: v.optional(v.number()),
    /** The share of the map's checked searches a month where Google shows the website on its first page, 0 to 1. */
    cover: v.optional(v.number()),
    /** The pages a month the plan was made at. */
    pace: v.optional(v.number()),
    /** What each step spent, in dollars, as the run counted it. */
    spend: v.optional(v.array(v.object({ stage: v.string(), usd: v.number() }))),
    why: v.optional(v.string()),
    costUsd: v.optional(v.number()),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
  })
    .index("by_hold_started", ["companyWebsiteId", "startedAt"]),

  /** A page on a key topic's map, in one build. */
  insightMapPages: defineTable({
    buildId: v.id("insightMapBuilds"),
    companyWebsiteId: v.id("companyWebsites"),
    /** Its key topic, by the key its name makes. */
    groupKey: v.string(),
    /** Its name made into an address ("iphone-app-development"), one of a kind in its key topic: kept month to month while its name is. */
    key: v.string(),
    /** The page it sits under on the map, by its key: none for a key topic's main page. */
    parentKey: v.optional(v.string()),
    /** 1 for the main page, 2 for a page that sells under it, 3 for a guide or a case study. */
    depth: v.number(),
    kind: mapKindValidator,
    name: v.string(),
    /** Why it's on the map, in the specialist's words, checked for the reading age. */
    why: v.string(),
    searches: v.array(mapSearchValidator),
    /** Searches a month across its searches, or absent where none of them has a figure yet. */
    volume: v.optional(v.number()),
    status: mapStatusValidator,
    /** The website's page for it (HAVE), or its closest page (WRITE), by its address. */
    page: v.optional(v.string()),
    /** The pages it could be, the closest first: what "Is this right?" offers. */
    candidates: v.array(v.string()),
    /** How sure Jev was that `page` is the page for it, 0 to 1, where Jev was asked. */
    sure: v.optional(v.number()),
    /** Decided by Hakken, or by a person on "Is this right?", which every later build keeps. */
    from: v.union(v.literal("HAKKEN"), v.literal("PERSON")),
    /** Its place on its key topic's map, as the specialist ordered it. */
    order: v.number(),
    /** The full map's: its group on the map ("Platforms", "Costs"), its side, and the page a guide sends readers to. */
    group: v.optional(v.string()),
    side: v.optional(mapSideValidator),
    feeds: v.optional(v.string()),
    /** The search it's built round: its most searched. */
    mainSearch: v.optional(v.string()),
    brief: v.optional(mapBriefValidator),
    /** The month it's in the plan, "2027-01", or absent for a page with nothing to do. */
    month: v.optional(v.string()),
  })
    .index("by_build_group", ["buildId", "groupKey", "order"])
    .index("by_build_key", ["buildId", "key"]),

  /** A link a page on a map needs, from one page to another, the words to use and whether the website has it. */
  insightMapLinks: defineTable({
    buildId: v.id("insightMapBuilds"),
    companyWebsiteId: v.id("companyWebsites"),
    groupKey: v.string(),
    /** The pages, by their key on the map. */
    from: v.string(),
    to: v.string(),
    words: v.string(),
    have: v.boolean(),
    /** The rule that asks for it: MAIN (a page that sells and its key topic's main page), FEEDS (a guide to its page), SIBLING, COMPARE or WORK. */
    rule: v.string(),
  })
    .index("by_build_group", ["buildId", "groupKey"]),

  /** A search a key topic's ideas held that isn't on its map, and why. */
  insightMapLeftOut: defineTable({
    buildId: v.id("insightMapBuilds"),
    companyWebsiteId: v.id("companyWebsites"),
    groupKey: v.string(),
    search: v.string(),
    volume: v.optional(v.number()),
    why: v.string(),
    /** Left out when its searches were cleaned (CLEAN), or by the specialist when it grouped them (GROUP). */
    step: v.union(v.literal("CLEAN"), v.literal("GROUP")),
  })
    .index("by_build_group", ["buildId", "groupKey"]),

  /**
   * Jev's word on each search a key topic's map might take: is it for the business's work in that key topic? Asked before the
   * specialist is given its searches, and read again by a later map of the same website, so a search is asked about once
   * while its map is kept. `covers` is what the key topic took in when asked: a change to it asks again.
   */
  insightMapFits: defineTable({
    buildId: v.id("insightMapBuilds"),
    companyWebsiteId: v.id("companyWebsites"),
    groupKey: v.string(),
    covers: v.string(),
    /** The question's words and what the business does, as asked, made short: a change to either asks again. */
    asked: v.string(),
    search: v.string(),
    /** False where Jev was sure enough it isn't, true where it is, absent where it wasn't sure and the search was kept. */
    fits: v.optional(v.boolean()),
    /** How likely a yes was, 0 to 1. */
    likely: v.optional(v.number()),
    at: v.number(),
  })
    .index("by_build_group", ["buildId", "groupKey"])
    .index("by_hold_group_search", ["companyWebsiteId", "groupKey", "search"]),

  /** The pages a month a person chose for a website's plan: 2, 4, 6 or 8. Kept for every later map. */
  insightMapPace: defineTable({
    companyId: v.id("companies"),
    companyWebsiteId: v.id("companyWebsites"),
    pace: v.number(),
    by: v.id("users"),
    at: v.number(),
  })
    .index("by_hold", ["companyWebsiteId"]),

  /**
   * How much of a key topic's searches the website covers, a month at a time: the share of its checked searches a month where
   * Google shows the website on its first page. `groupKey` "" is the whole website. Kept 13 months, for the 12-month chart.
   */
  insightMapCovers: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    month: v.string(),
    groupKey: v.string(),
    share: v.number(),
    /** The searches checked, and their searches a month. */
    searches: v.number(),
    volume: v.number(),
  })
    .index("by_hold_group_month", ["companyWebsiteId", "groupKey", "month"]),

  /**
   * A page's place on Google, a month at a time: Search Console's average place over the 3 months to the map's month, for its
   * searches where Google shows that page, weighted by searches a month. For a page you have. Kept 13 months, for its chart.
   */
  insightMapPlaces: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** The page on the map, as "key topic/page". */
    pageKey: v.string(),
    month: v.string(),
    place: v.number(),
  })
    .index("by_hold_page_month", ["companyWebsiteId", "pageKey", "month"]),

  /** A person's word on a page of the map: the page they have for it, or that it needs writing. Kept for every later build. */
  insightMapChoices: defineTable({
    companyId: v.id("companies"),
    companyWebsiteId: v.id("companyWebsites"),
    /** The page on the map, as "key topic/page": "mobile-apps/iphone-app-development". */
    pageKey: v.string(),
    /** Their page for it, or absent for "It needs writing". */
    page: v.optional(v.string()),
    by: v.id("users"),
    at: v.number(),
  })
    .index("by_hold_key", ["companyWebsiteId", "pageKey"]),
};
