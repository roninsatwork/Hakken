import { defineTable } from "convex/server";
import { partsValidator } from "./utils/updateChanges";
import { v } from "convex/values";
import { CALENDAR_PERIODS, calendarPeriodValidator, type CalendarPeriod } from "./utils/calendarPeriods";

/**
 * The tables behind Search Console for a company's own websites
 * (docs/plans/active/search-console-plan.md). Every row is one company's
 * alone: a connection belongs to its owned hold, and every figure it brings is
 * filed against that hold and read only through it — never by website, as the
 * shared DataForSEO figures are, since another company holding the same host
 * has no right to them.
 */

/** The kinds of result Search Console reports apart. */
export const SEARCH_TYPES = ["web", "image", "video", "news", "discover", "googleNews"] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

/**
 * The kinds collected and shown: every one but image search, neither stored
 * nor shown since 2026-10-06 (Anthony: "I don't think we need to store or
 * show data for images"; search-console-home-countries-plan.md). `image`
 * stays a kind a read may name, and finds nothing.
 */
export const COLLECTED_SEARCH_TYPES: readonly SearchType[] = SEARCH_TYPES.filter((type) => type !== "image");
export const searchTypeValidator = v.union(
  v.literal("web"),
  v.literal("image"),
  v.literal("video"),
  v.literal("news"),
  v.literal("discover"),
  v.literal("googleNews"),
);

export const connectionStatusValidator = v.union(
  /** Signing in at Google, never connected before. */
  v.literal("CONNECTING"),
  /** Signed in; the property that is this website is still to be chosen. */
  v.literal("CHOOSING"),
  v.literal("CONNECTED"),
  /** Google stopped letting the account read the property: connect again. */
  v.literal("NEEDS_RECONNECT"),
  /** Disconnected by an admin; what was collected stays. */
  v.literal("DISCONNECTED"),
);

/**
 * Why a connection stopped, as a code the screen words in the reader's
 * language: Google took the access back, the account lost the property, the
 * stored keys cannot be read, the deployment lost its Google app, Google was
 * busy or out of reach (tried again next time), or the site is no longer the
 * company's own.
 */
export const connectionProblemValidator = v.union(
  v.literal("REVOKED"),
  v.literal("NO_ACCESS"),
  v.literal("UNREADABLE"),
  v.literal("NOT_CONFIGURED"),
  v.literal("GOOGLE_BUSY"),
  v.literal("NOT_OWNED"),
);

/**
 * How the last sign-in ended when it did not connect: declined at Google,
 * Search Console access left unticked, no property for this site in the
 * account, a property the account is not verified for, or failed on the way.
 */
export const attemptOutcomeValidator = v.union(
  v.literal("DECLINED"),
  v.literal("MISSING_SCOPE"),
  v.literal("NO_PROPERTY"),
  v.literal("UNVERIFIED"),
  v.literal("FAILED"),
);

const figures = {
  clicks: v.number(),
  impressions: v.number(),
  /** Clicks over impressions, 0–1, as Google gives it. */
  ctr: v.number(),
  /** Google's average position: over every time the site was shown, not a ranking check. */
  position: v.number(),
};

/**
 * What a kept list is of (plan §14.3): each search with each page it brought
 * people to (`pair`), each search alone as Google counts it (`query`), each
 * page, each country, each device, each kind of search appearance. A page is
 * kept apart from the pairs because Google folds the rare searches it hides
 * into a page's totals.
 *
 * A search is kept apart from the pairs too since 21 November 2026
 * (search-console-and-analytics-data-plan-2026-11-21.md, fix 1): added up from
 * its pairs, one search Google showed several of the website's pages for was
 * counted once a page — "more handles" in October 2026 read 8,426 times shown
 * where Google gives 1,109. A search's own figures come from `query`; how many
 * pages it brought people to, and its top page, still from the pairs.
 */
export const SEARCH_CONSOLE_LISTS = ["pair", "query", "page", "country", "device", "appearance"] as const;
export type SearchConsoleList = (typeof SEARCH_CONSOLE_LISTS)[number];
export const listValidator = v.union(
  v.literal("pair"),
  v.literal("query"),
  v.literal("page"),
  v.literal("country"),
  v.literal("device"),
  v.literal("appearance"),
);

/** How much time one kept list covers: a day for 90 days, then a week, then after 12 months a month. */
export const grainValidator = v.union(v.literal("DAY"), v.literal("WEEK"), v.literal("MONTH"));
export type SearchConsoleGrain = "DAY" | "WEEK" | "MONTH";

/**
 * What a ready-made period's list is of: the kept lists, and each search
 * added up from the pairs. The pairs are kept twice, in key order, so one
 * keyword's pages (`pair`, by keyword) and one page's keywords (`pairByPage`,
 * by page) are found by index rather than by reading a whole period of pairs;
 * `competing` holds only the pairs of keywords two or more pages were shown
 * for, for Pages competing (drift fixes, 2026-10-03).
 */
export const periodListValidator = v.union(
  v.literal("query"),
  v.literal("pair"),
  v.literal("pairByPage"),
  v.literal("competing"),
  v.literal("page"),
  v.literal("country"),
  v.literal("device"),
  v.literal("appearance"),
  // The main home country's own pages, Google's country filter on, for Demand by Classification (18 November 2026,
  // search-console-demand-by-classification-way-2-plan-2026-11-18.md): `page` is every country's since 17 November.
  v.literal("countryPage"),
  // Click rate by position on mobile and on desktop (20 November 2026, search-console-breakdowns-plan-2026-11-20.md): a row
  // a whole position, its keywords the row's count, asked of Google a period at a time (`searchConsoleBreakdowns.ts`).
  v.literal("mobileCurve"),
  v.literal("desktopCurve"),
);
export type SearchConsolePeriodList = "query" | "pair" | "pairByPage" | "competing" | "page" | "country" | "device" | "appearance" | "countryPage" | "mobileCurve" | "desktopCurve";

/**
 * The ready-made periods (plan §14.3, item 4): the date menu's seven calendar
 * periods, each to Google's newest day held (calendar-periods-plan.md, phase
 * 4). The 7, 30 and 90 days and 12 months they replaced were cleared on
 * Anthony's word (2026-10-21).
 */
export const SEARCH_CONSOLE_PERIODS = CALENDAR_PERIODS;
/**
 * Fan-out's own periods (§15, decision 4): its "Days of Search Console
 * averaged" setting offers 14 and 28 days, so each is kept ready too — the
 * web keyword list for the main home country only, with no period before.
 */
export const FAN_OUT_PERIODS = ["14", "28"] as const;
/**
 * Volatility's day (search-console-volatility-plan.md §2.1, V7): the web
 * keywords counted on the newest day (`NOW`) and on the day before
 * (`BEFORE`) — 10 or more impressions each day (§3) — kept ready for all
 * countries and each country kept, so its table reads a ready-made list as
 * every Search Console table does. Not a period any date range asks for.
 */
export const VOLATILITY_PERIOD = "1" as const;
export type SearchConsolePeriod = CalendarPeriod | (typeof FAN_OUT_PERIODS)[number] | typeof VOLATILITY_PERIOD;
/**
 * The Search Console screens' limits as stored (search-console-plan.md §17.5),
 * one field each, on the platform's row and on a company's or a website's —
 * spread into `platformLimits` and `fanOutLimits` so the two never drift.
 */
export const consoleScreenLimitFields = {
  consoleListRows: v.optional(v.number()),
  consolePairedRows: v.optional(v.number()),
  consoleLiveFactsRows: v.optional(v.number()),
  consoleRichResultKinds: v.optional(v.number()),
  consoleTopCountries: v.optional(v.number()),
  consoleNewLostRows: v.optional(v.number()),
  consoleNewAfterDays: v.optional(v.number()),
  consoleLostAfterDays: v.optional(v.number()),
  consoleMissedKeywords: v.optional(v.number()),
  consoleSearchedALot: v.optional(v.number()),
  consoleBarelyShown: v.optional(v.number()),
  consoleCurvePositions: v.optional(v.number()),
  consoleUpdatesListed: v.optional(v.number()),
  consoleUpdateWindowDays: v.optional(v.number()),
  consoleChartWeeks: v.optional(v.number()),
  consoleLongestRange: v.optional(v.number()),
};

/** The kind of result as the first- and last-seen register files it: web results carry none, as every row held before they all did. */
export const seenType = (type: SearchType): SearchType | undefined => (type === "web" ? undefined : type);

export const periodValidator = v.union(calendarPeriodValidator, v.literal(VOLATILITY_PERIOD), v.literal("14"), v.literal("28"));

/**
 * One list's rows, packed: one record for a whole day (or week, or month)
 * instead of one record per row, split into parts of 2,000 rows. Parallel
 * arrays, row `i` across them all. Position is kept as a sum weighted by
 * impressions (`position × impressions`), so an average over any days,
 * weeks or months is exactly Google's. The number columns are text since
 * 2026-10-08, a few characters a number where Convex keeps nine bytes
 * (`packNumbers`, `utils/searchConsolePacks.ts`): lists until converted.
 */
export const storedNumbersValidator = v.union(v.string(), v.array(v.number()));

export const pagePartValidator = v.object({
  pages: v.array(v.string()),
  clicks: storedNumbersValidator,
  impressions: storedNumbersValidator,
  positionSums: storedNumbersValidator,
});

const packedRows = {
  keys: v.array(v.string()),
  /** A pair's page, row for row with its search in `keys`. Only on `pair` lists. */
  pages: v.optional(v.array(v.string())),
  clicks: storedNumbersValidator,
  impressions: storedNumbersValidator,
  positionSums: storedNumbersValidator,
};

export const searchConsoleTables = {
  searchConsoleConnections: defineTable({
    companyId: v.id("companies"),
    companyWebsiteId: v.id("companyWebsites"),
    websiteId: v.id("websites"),
    status: connectionStatusValidator,
    /** Switched off on the website's Schedules page (docs/plans/active/website-schedules-plan.md, WS4): kept connected with everything held, and not collected until switched on again. */
    switchedOff: v.optional(v.boolean()),
    /** A sign-in under way: its single-use state, when it began and who began it. */
    pendingState: v.optional(v.string()),
    pendingAt: v.optional(v.number()),
    pendingBy: v.optional(v.id("users")),
    /** The shared Google sign-in this connection reads with (`googleSchema.ts`, google-analytics-plan.md §4.6). */
    googleConnectionId: v.optional(v.id("googleConnections")),
    /** The account's properties that are this website, while one is chosen. */
    choices: v.optional(v.array(v.object({ property: v.string(), permission: v.string() }))),
    property: v.optional(v.string()),
    permission: v.optional(v.string()),
    /** The property the figures held came from: choosing another clears them. */
    dataProperty: v.optional(v.string()),
    /** Set while another property's figures are being cleared; nothing is collected meanwhile. */
    clearing: v.optional(v.boolean()),
    connectedBy: v.optional(v.id("users")),
    connectedAt: v.optional(v.number()),
    disconnectedAt: v.optional(v.number()),
    /**
     * The country the figures held without a country are of: the website's
     * main home country (`mainConsoleCountry`, search-console-home-countries-
     * plan.md), every ask to Google filtered to it but the list of every
     * country's totals. Absent on figures collected before 2026-10-06, which
     * were all countries'; a collection finding it differs from the
     * website's main country clears them and collects that country afresh.
     */
    mainCountry: v.optional(v.string()),
    /** The newest and oldest days held, and when sixteen months were first all in. */
    newestDay: v.optional(v.string()),
    oldestDay: v.optional(v.string()),
    /**
     * The same, for each country kept ready (§16): a country new to the list
     * holds nothing, so its first run fetches the same 90 days. Dropped when
     * the country's figures are cleared, so a country put back starts again.
     */
    /**
     * Each country kept ready's days held: from where its collection began to its newest, and — once fetched
     * back to Google's sixteen-month line — where its day totals begin (`daysFrom`, as the main country's below;
     * search-console-first-collection-plan.md, SF3).
     */
    countriesHeld: v.optional(v.array(v.object({ country: v.string(), newestDay: v.string(), oldestDay: v.string(), daysFrom: v.optional(v.string()) }))),
    /**
     * Where the website's day totals begin, once they are fetched back to
     * Google's sixteen-month line (`searchConsoleHistoryDays.ts`;
     * insights-intelligence-plan.md phase 9): the screens charted from the
     * days read back to here. `oldestDay` stays where collection began.
     */
    daysFrom: v.optional(v.string()),
    backfilledAt: v.optional(v.number()),
    /** When the history last took a step: one quiet for an hour has stopped, and the daily job resumes it. */
    historyAt: v.optional(v.number()),
    lastCollectedAt: v.optional(v.number()),
    /**
     * The run collecting it now, and the days it fetches, newest first from
     * `top` back to `from` — for Collection pipeline's progress
     * (docs/plans/active/collection-progress-plan.md).
     */
    collecting: v.optional(v.object({ runId: v.id("agentRuns"), from: v.string(), top: v.string() })),
    /**
     * The ready-made periods being added up, one job per kind of result and
     * country, side by side (cost review 4, 2026-10-05): how many, how many
     * done, and the run the last one finishes. `token` tells this settle's
     * jobs from an older one's.
     */
    /** When a screen last asked for the 90 days and twelve months to be caught up (`searchConsoleCatchUp.ts`). */
    catchUpAt: v.optional(v.number()),
    /**
     * The searches a long period's memory guard let go (`MOST_PAIRS_HELD`), one entry for each settle stage that
     * reached it (`searchConsoleSettle.ts`, a kind of result and country's 3 and 6 months or 12 months): the website's
     * Search Console screens say so until that stage's next build fits (2026-11-18).
     */
    searchesLetGo: v.optional(v.array(v.object({ stage: v.string(), searches: v.number(), at: v.number() }))),
    settling: v.optional(v.object({
      token: v.number(),
      parts: v.number(),
      done: v.number(),
      written: v.number(),
      weekly: v.number(),
      failed: v.optional(v.string()),
      runId: v.optional(v.id("agentRuns")),
      workflowExecutionId: v.optional(v.id("workflowExecutions")),
      companyId: v.optional(v.id("companies")),
      summary: v.optional(v.string()),
      /** Each job counted once, however often it says it is done (collection-reliability-plan.md, RR4). */
      doneParts: v.optional(v.array(v.string())),
    })),
    /**
     * Countries kept ready that are nearly all of the website's searches: they
     * keep no search-and-page lines of their own, and are read as all countries
     * (finish-off plan item 2B, `searchConsoleShrink.ts`).
     */
    countriesAsAll: v.optional(v.array(v.string())),
    /** What stopped the connection or its last collection; cleared when a collection goes right. */
    problem: v.optional(connectionProblemValidator),
    problemAt: v.optional(v.number()),
    /** The last sign-in that did not connect, and the account it was tried with. */
    attempt: v.optional(v.object({ outcome: attemptOutcomeValidator, account: v.optional(v.string()), at: v.number() })),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_hold", ["companyWebsiteId"])
    .index("by_pending_state", ["pendingState"])
    .index("by_status", ["status"]),

  /** A day's totals, rare searches Google hides included. */
  searchConsoleDays: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** One country's figures (Google's `gbr`), kept ready because the website trades there; missing means the website's main home country (the connection's `mainCountry`): every ask but the country list is filtered to it (search-console-home-countries-plan.md; insights-analyst-plan.md §7, S1). */
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    day: v.string(),
    ...figures,
    /**
     * The clicks of the searches Google names that day: the totals less the
     * ones it hides for privacy. Absent when the day's searches were not asked.
     */
    namedClicks: v.optional(v.number()),
    /** The collection that last wrote it: a day fetched again drops what that fetch did not return. */
    fetchedAt: v.number(),
    /**
     * When the day's lists were last fetched whole (data audit, 16 December 2026): fetched before Google finished
     * them (`searchConsoleRunDays.ts:listsDue`), they're fetched again whatever the totals. Missing when not known.
     */
    listsAt: v.optional(v.number()),
  }).index("by_hold_country_type_day", ["companyWebsiteId", "country", "searchType", "day"]),

  /**
   * What was collected, kept as the screens read it (plan §14.3): one record
   * per website, kind of result, list and day — a week once the day is past
   * 90 days, a month once the week is past 12 months — in parts of 2,000 rows.
   * `start` is the first day it covers.
   */
  searchConsoleLists: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** One country's figures (Google's `gbr`), kept ready because the website trades there; missing means the website's main home country (the connection's `mainCountry`): every ask but the country list is filtered to it (search-console-home-countries-plan.md; insights-analyst-plan.md §7, S1). */
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    list: listValidator,
    grain: grainValidator,
    start: v.string(),
    part: v.number(),
    ...packedRows,
    /**
     * A `pair` line's keywords as their places in its month's book, packed as
     * text, since 2026-10-08 (`searchConsoleKeywordBooks.ts`); in full before.
     */
    keys: v.union(v.array(v.string()), v.string()),
    fetchedAt: v.number(),
  }).index("by_hold_country_type_list_grain_start", ["companyWebsiteId", "country", "searchType", "list", "grain", "start", "part"]),

  /**
   * Each build's book (core-data-normalisation-plan.md §5.1,
   * `searchConsolePeriodBooks.ts`): every keyword (`query`) and page address
   * (`page`) the build's ready-made lists hold, once, sorted A to Z, in records
   * of 250; record -1 lists each record's first entry. The lists hold places in it.
   */
  searchConsolePeriodBooks: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    builtAt: v.number(),
    kind: v.union(v.literal("query"), v.literal("page")),
    record: v.number(),
    terms: v.array(v.string()),
  }).index("by_hold_build_kind_record", ["companyWebsiteId", "country", "searchType", "builtAt", "kind", "record"]),

  /**
   * Which build each ready-made list is read from, one row a list
   * (`searchConsolePeriodBooks.ts`): a book goes once no list names its
   * build. Written with each list's first part.
   */
  searchConsolePeriodUses: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    list: periodListValidator,
    period: periodValidator,
    which: v.union(v.literal("NOW"), v.literal("BEFORE")),
    builtAt: v.number(),
  }).index("by_hold_slot", ["companyWebsiteId", "country", "searchType", "list", "period", "which"]),

  /**
   * Each keyword the daily lines hold, once a month (keep-less-history-plan.md,
   * part 8.3; `searchConsoleKeywordBooks.ts`): the main home country's book and
   * each other country kept ready's, in records of 4,000 — a keyword's place is its record
   * times 4,000 plus its place in the record. Cleared with its month's lines.
   */
  searchConsoleKeywordBooks: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    country: v.optional(v.string()),
    month: v.string(),
    chunk: v.number(),
    keywords: v.array(v.string()),
  }).index("by_hold_country_month_chunk", ["companyWebsiteId", "country", "month", "chunk"]),

  /**
   * The ready-made periods the screens read (plan §14.3, item 4): for the last
   * 7, 30 and 90 days and 12 months ending on the newest day held (`NOW`), and
   * the same span before it (`BEFORE`) where it is held, each list added up and
   * rebuilt after every collection. A search's list carries how many of the
   * website's pages it brought people to and the top one; a page's, how many
   * searches and the top one. `kinds` is a page's type or a search's intent
   * (Sites' own judgments), `volumes` a search's searches a month from Sites
   * — each where known. `estimates`, a page's estimated visits from Sites, is
   * no longer written (2026-11-20: Real against estimated taken out, "Yes,
   * remove it") and no longer read; rows built before keep it until their
   * period is built again. Remove the field once no row holds it.
   */
  searchConsolePeriods: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** One country's figures (Google's `gbr`), kept ready because the website trades there; missing means the website's main home country (the connection's `mainCountry`): every ask but the country list is filtered to it (search-console-home-countries-plan.md; insights-analyst-plan.md §7, S1). */
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    list: periodListValidator,
    period: periodValidator,
    which: v.union(v.literal("NOW"), v.literal("BEFORE")),
    part: v.number(),
    from: v.string(),
    to: v.string(),
    ...packedRows,
    /**
     * Each row's keyword or page as its place in the build's book, packed as
     * text, since 2026-10-08 (core-data-normalisation-plan.md §5.1,
     * `searchConsolePeriodBooks.ts`): a keyword list's and Pages competing's in
     * the keyword book, a page list's in the page book. Text before, and for
     * the lists of countries, devices and rich results.
     */
    keys: v.union(v.array(v.string()), v.string()),
    /** A keyword list's rows using the website's brand words, 1 or 0, packed: judged at build (N5). */
    brands: v.optional(v.string()),
    /**
     * A keyword's top page (`tops`, keyword lists) and Pages competing's
     * pages (`pages`) as places in the part's own `pageBook`, packed as text,
     * since 2026-10-08 (`bookPages`, `utils/searchConsolePacks.ts`); lists of
     * addresses before. A page list's `tops` are its top keywords, as they are.
     */
    pages: v.optional(v.union(v.array(v.string()), v.string())),
    pageBook: v.optional(v.array(v.string())),
    counts: v.optional(storedNumbersValidator),
    tops: v.optional(v.union(v.array(v.string()), v.string())),
    /** As places in the part's own `kindBook`, packed, since 2026-10-08 (part 8.4); a list before. */
    kinds: v.optional(v.union(v.array(v.string()), v.string())),
    kindBook: v.optional(v.array(v.string())),
    volumes: v.optional(storedNumbersValidator),
    /**
     * The main home country's own pages (`countryPage`): each page's clicks from searches of five words or more that
     * Google names (`utils/freshness.ts`), added up from the build's own searches (sitemap-and-freshness-plan-2026-12-18.md,
     * step 6). Absent where the span's searches weren't added up, and on a build before 19 December 2026.
     */
    longTail: v.optional(storedNumbersValidator),
    estimates: v.optional(v.array(v.number())),
    /**
     * A list kept in key order (`pair` by keyword, `pairByPage` by page): the
     * first key in this part, so one keyword's or one page's rows are read by
     * index — this part and those after it starting with the same key.
     */
    firstKey: v.optional(v.string()),
    /** Pages competing (`competing`): how many pages Google showed for any keyword in the period. */
    shown: v.optional(v.number()),
    builtAt: v.number(),
  })
    .index("by_hold_country_type_list_period", ["companyWebsiteId", "country", "searchType", "list", "period", "which", "part"])
    // Each build's parts apart: a report is read from its newest complete build, swapped in whole (2026-10-05).
    .index("by_hold_slot_built", ["companyWebsiteId", "country", "searchType", "list", "period", "which", "builtAt", "part"]),

  /**
   * What Position bands, Brand and non-brand and Volatility added up to while a finished Google update ran, and on the days
   * it's set against (google-update-lengths-plan-2026-12-19.md): saved before their day rows go at 90 days
   * (`searchConsoleUpdateChanges.saveChartSpans`). Two small rows an update.
   */
  searchConsoleUpdateSpans: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    /** The days added up, "2026-11-10_2026-11-24", and the last of them, for clearing. */
    span: v.string(),
    to: v.string(),
    parts: partsValidator,
  })
    .index("by_hold_country_type_span", ["companyWebsiteId", "country", "searchType", "span"])
    .index("by_hold_to", ["companyWebsiteId", "to"]),

  /**
   * Each day's, week's and month's keywords by band of Google's average
   * position, and its clicks from searches using the website's brand words
   * and from the rest — the Position bands and Brand and non-brand charts
   * (plan §13.3), in the step and dates chosen. Worked out after each run from
   * the kept lists, as far back as the charts' weeks reach (16 unless Data
   * limits says otherwise); days only for the 90 days kept as days.
   */
  searchConsoleWeeks: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** One country's figures (Google's `gbr`), kept ready because the website trades there; missing means the website's main home country (the connection's `mainCountry`): every ask but the country list is filtered to it (search-console-home-countries-plan.md; insights-analyst-plan.md §7, S1). */
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    /**
     * What the row adds up: a day, a week (Monday to Sunday) or a calendar
     * month, so Position bands and Brand and non-brand draw the step chosen
     * (2026-10-04). Missing on rows built before then, which are weeks.
     */
    grain: v.optional(v.union(v.literal("DAY"), v.literal("WEEK"), v.literal("MONTH"))),
    /**
     * The row's first day: the day itself, a week's Monday or a month's 1st.
     * Named when the table held only weeks.
     */
    week: v.string(),
    /** How many of its days are held — fewer at the edges of the history — so a part-week is drawn as one. */
    days: v.optional(v.number()),
    top3: v.number(),
    top10: v.number(),
    top20: v.number(),
    rest: v.number(),
    brandClicks: v.number(),
    otherClicks: v.number(),
    /**
     * Volatility (search-console-volatility-plan.md §3): the day's score out of
     * 10 where enough keywords counted, a week's or a month's the average of
     * its days'; the keywords counted; those that moved 5 places or more up,
     * and down. Missing on rows built before 2026-10-10. Its Up and Down
     * parts add up to the score (2026-11-20): what the keywords that climbed
     * and those that fell each moved, over every keyword counted. Missing on
     * rows built before 2026-11-20.
     */
    volatility: v.optional(v.number()),
    volatilityUp: v.optional(v.number()),
    volatilityDown: v.optional(v.number()),
    volatilityKeywords: v.optional(v.number()),
    movedUp5: v.optional(v.number()),
    movedDown5: v.optional(v.number()),
    /**
     * Searches Google showed the website 4th to 15th for on average (`isNearPlace`): the SEO Report's quick wins week by
     * week (7 December 2026, "strengthen the pillar it comes from"). Missing on a row built before then, until the fill
     * (`searchConsoleReportWeeks.fillReportWeeks`) asks Google for a week the report draws.
     */
    near: v.optional(v.number()),
    /**
     * A month's rich results (20 November 2026, search-console-breakdowns-plan-2026-11-20.md): each kind's clicks and
     * impressions, for Rich results' last six months. On MONTH rows only, kept as the periods are built
     * (`keepLookMonths`); missing on a month not kept yet.
     */
    looks: v.optional(v.array(v.object({ key: v.string(), clicks: v.number(), impressions: v.number() }))),
    builtAt: v.number(),
  }).index("by_hold_country_type_week", ["companyWebsiteId", "country", "searchType", "week"]),

  /**
   * Each page's web clicks, impressions and place for one week, Monday to Sunday, every country (7 December 2026): the
   * SEO Report draws a page's clicks week by week for 13 weeks, past the 90 days its lines are kept. Added up each night
   * from the page lines for every week inside them, the current week too as its days come in; a week older than the
   * lines stays as it was last written, or is asked of Google once (`fillReportWeeks`). Kept 183 days, 26 weeks.
   * Pages are kept as the website's page references (`holdPageRefs.ts`), a part of up to 2,000 pages a record.
   */
  searchConsolePageWeeks: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** The week's Monday. */
    week: v.string(),
    part: v.number(),
    /** Its days held: fewer for the week still going. */
    days: v.number(),
    pages: v.array(v.string()),
    clicks: storedNumbersValidator,
    impressions: storedNumbersValidator,
    positionSums: storedNumbersValidator,
    builtAt: v.number(),
  }).index("by_hold_week", ["companyWebsiteId", "week", "part"]),

  /**
   * Each page's web clicks, impressions and place while a finished Google update ran, and on the days it's set against, every
   * country (google-update-lengths-plan-2026-12-19.md): added up once by the nightly build before the page lines go at 90 days
   * (`searchConsoleUpdatePages.ts`). Kept two years, pages as the week's are.
   */
  searchConsoleUpdatePages: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** The days added up, "2026-11-10_2026-11-24", and the last of them, for clearing. */
    span: v.string(),
    to: v.string(),
    part: v.number(),
    pages: v.array(v.string()),
    clicks: storedNumbersValidator,
    impressions: storedNumbersValidator,
    positionSums: storedNumbersValidator,
  })
    .index("by_hold_span", ["companyWebsiteId", "span", "part"])
    .index("by_hold_to", ["companyWebsiteId", "to"]),

  /**
   * Each page's web clicks, impressions and place for one whole month, every country (Anthony, 16 December 2026: "we can
   * summarise monthly totals this november vs last november just not day by day"): Insights sets a page's month against
   * the same month a year back. Asked of Google once the month has ended and its days settled, and for every month a
   * website lacks inside the 16 Google holds, by the nightly build (`searchConsolePageMonths.ts`). Kept 16 months.
   * Pages are kept as the website's page references (`holdPageRefs.ts`), a part of up to 2,000 pages a record.
   */
  searchConsolePageMonths: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** The month's first day. */
    month: v.string(),
    part: v.number(),
    pages: v.array(v.string()),
    clicks: storedNumbersValidator,
    impressions: storedNumbersValidator,
    positionSums: storedNumbersValidator,
    builtAt: v.number(),
  }).index("by_hold_month", ["companyWebsiteId", "month", "part"]),

  /** When each search and each page was first and last shown, for New and lost (plan §14.3, item 6), for each kind of result. */
  searchConsoleSeen: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** One country's figures (Google's `gbr`), kept ready because the website trades there; missing means the website's main home country (the connection's `mainCountry`): every ask but the country list is filtered to it (search-console-home-countries-plan.md; insights-analyst-plan.md §7, S1). */
    country: v.optional(v.string()),
    /** The kind of result (`seenType`): missing means web results, as every row held before 2026-10-03 (drift fixes: web had been the only one). */
    searchType: v.optional(searchTypeValidator),
    kind: v.union(v.literal("query"), v.literal("page")),
    key: v.string(),
    firstDay: v.string(),
    lastDay: v.string(),
  })
    .index("by_hold_country_type_kind_key", ["companyWebsiteId", "country", "searchType", "kind", "key"])
    .index("by_hold_country_type_kind_first", ["companyWebsiteId", "country", "searchType", "kind", "firstDay"])
    .index("by_hold_country_type_kind_last", ["companyWebsiteId", "country", "searchType", "kind", "lastDay"]),

  /**
   * How many searches and pages the register above holds as first shown, and
   * as last shown, on each day — counted from it after each collection
   * (`searchConsoleSeenDays.ts`) — so New and lost counts and charts every one
   * in the dates, where its list reads at most `consoleNewLostRows`
   * (2026-10-04: 5,000 of each hid a busy website's July).
   */
  searchConsoleSeenDays: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    /** One country's, as the register's; missing means the website's main home country (`mainCountry`). */
    country: v.optional(v.string()),
    /** As the register's (`seenType`): missing means web results. */
    searchType: v.optional(searchTypeValidator),
    kind: v.union(v.literal("query"), v.literal("page")),
    day: v.string(),
    /** First shown that day. */
    first: v.number(),
    /** Last shown that day, and not since. */
    last: v.number(),
    builtAt: v.number(),
  }).index("by_hold_country_type_kind_day", ["companyWebsiteId", "country", "searchType", "kind", "day"]),

  /**
   * The searches and pages a company tracks on its website's Search Console
   * (plan §13.2): its own, read and changed only through its hold, held to
   * the website's tracking limits.
   */
  searchConsoleTracked: defineTable({
    companyWebsiteId: v.id("companyWebsites"),
    kind: v.union(v.literal("query"), v.literal("page")),
    key: v.string(),
    createdAt: v.number(),
    createdBy: v.optional(v.id("users")),
    /**
     * A tracked page's web clicks, impressions and position sums day by day, every country's, as the page list is
     * (`EVERY_COUNTRY_LISTS`): Compare with's "the same dates last year" needs a year back, past the 90 days the page
     * lines are kept (Anthony, 15 December 2026: "it will be every page but today its tracked pages only"). A number a
     * day from `first`, 0 where Google had no row, packed as the kept lists are (`packNumbers`); position as a sum
     * weighted by impressions, as `searchConsolePageWeeks` keeps it. Written each night for the days the run collected,
     * kept Google's 16 months (`historyLimitDay`), and gone with the record when the page is untracked
     * (`searchConsoleTrackedDays.ts`). Pages only.
     */
    days: v.optional(v.object({
      /** The property they were asked of: another chosen, they are never read or added to. */
      property: v.string(),
      first: v.string(),
      clicks: storedNumbersValidator,
      impressions: storedNumbersValidator,
      positionSums: storedNumbersValidator,
    })),
    /** The first day of `days` held for sure, set by the catch-up (`catchUpTrackedDays`): missing until it has run. */
    daysFrom: v.optional(v.string()),
  }).index("by_hold_kind_key", ["companyWebsiteId", "kind", "key"]),

  /** Each collection: the days asked for, the requests and rows, and what went wrong. */
  searchConsoleRuns: defineTable({
    connectionId: v.id("searchConsoleConnections"),
    companyWebsiteId: v.id("companyWebsites"),
    kind: v.union(v.literal("DAILY"), v.literal("HISTORY")),
    fromDay: v.string(),
    toDay: v.string(),
    requests: v.number(),
    rows: v.number(),
    /** Splits Google refused for a kind of result ("discover/query"): skipped, not failed. */
    refused: v.optional(v.array(v.string())),
    startedAt: v.number(),
    finishedAt: v.optional(v.number()),
    error: v.optional(v.string()),
  }).index("by_hold_started", ["companyWebsiteId", "startedAt"]),
};
