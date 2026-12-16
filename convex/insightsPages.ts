import { v, type Infer, type ObjectType } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalQuery, type ActionCtx, type QueryCtx } from "./_generated/server";
import { getActiveCompanyId } from "./authz";
import { readPageSeries, twinGroups } from "./googleAnalyticsPageSeries";
import { connectionOf as analyticsConnectionOf, conversionsOf, countedOf } from "./googleAnalyticsRows";
import { addressesOf, refOf } from "./holdPageRefs";
import { newestOf, ownSite, pageKey, readPageDetail, readPages, sectionsOf, spansOf, titlesFor, type ListedPage, trackedPageDays } from "./insightsPagesRead";
import { forEachKeptPart } from "./searchConsoleKeptSums";
import { historyLimitDay, shiftDay } from "./searchConsoleDays";
import { aiEngineValidator } from "./seoAiEngines";
import { heldTo, listOrder, listPageArgs, listPageResult, pageOfList, preparingPage, sortDirectionArg, type ListSorts } from "./siteListPages";
import { tenantAction, tenantQuery, type TenantActionCtx } from "./tenantFunctions";
import { insightsOn } from "./topicResults";
import { yourPagesList } from "./yourPages";
import type { Site } from "./websiteSiteRows";
import { appError } from "./utils/appError";
import { calendarPeriodValidator, periodSpan, stepOf, stepsOf, ukDay, type CalendarPeriod } from "./utils/calendarPeriods";
import type { Grain } from "./utils/analyticsHistory";
import { daysSpanned } from "./utils/stepScale";
import { trackedKeys } from "./searchConsoleTracking";

import { weekStart, type ChartStep } from "./utils/searchConsolePacks";
import { onWebsite } from "./utils/sitemapReading";
import { isTrackedHold } from "./utils/websitePairing";
import { wordStartMatcher } from "./utils/wordStarts";

/**
 * Insights → Pages (docs/plans/active/insights-pages-plan-2026-12-15.md, "What the screens read (the contract)"):
 * every page of one of the company's own websites with each section's figures beside it, a page's chart, a page of
 * its own and the searches it was found by. Every read is for one of the company's own websites, refused for a
 * tracked one, and only while the company has Insights. Nothing here asks Google or writes. The reads behind them are
 * in `insightsPagesRead.ts`.
 */

/** The most pages the list's chart adds up at once (`useTickedRows.ts`): one page's own chart is one. */
export const MOST_TICKED = 5;

/**
 * A page's searches sent at most: a function's answer holds 8,192 to a list. The rest, the fewest clicks and
 * impressions, are left off and the answer says how many were sent (`cut`).
 */
export const PAGE_KEYWORDS_MOST = 8_000;

const nullableNumber = v.union(v.number(), v.null());
const spanValidator = v.object({ from: v.string(), to: v.string() });
const againstValidator = v.union(v.literal("nothing"), v.literal("before"), v.literal("year"));
type Against = "nothing" | "before" | "year";
/** Why last year has no line: the pages aren't tracked in Search Console, or they are and their year isn't in yet. */
/**
 * Why Search Console has no line a year back: the pages aren't all tracked, their year isn't filled yet, or the dates
 * are older than the 16 months Google keeps (`tooOld`, Last 6 and 12 months), which tracking can't bring back.
 */
const yearMissingValidator = v.union(v.null(), v.literal("untracked"), v.literal("notFilled"), v.literal("tooOld"));
type YearMissing = "untracked" | "notFilled" | "tooOld" | null;

const sectionsValidator = v.object({
  searchConsole: v.boolean(),
  analytics: v.boolean(),
  clarity: v.boolean(),
  generative: v.boolean(),
  indexChecks: v.boolean(),
});

// ---------------------------------------------------------------------------------------------------------------------
// The list
// ---------------------------------------------------------------------------------------------------------------------

const rowValidator = v.object({
  key: v.string(),
  address: v.string(),
  title: v.union(v.string(), v.null()),
  kind: v.union(v.string(), v.null()),
  tracked: v.boolean(),
  indexed: v.union(v.boolean(), v.null()),
  clicks: nullableNumber,
  visits: nullableNumber,
  conversions: nullableNumber,
  scrolled: nullableNumber,
  cited: nullableNumber,
});

const SORT_KEYS = ["page", "clicks", "visits", "conversions", "scrolled", "cited"] as const;
type SortKey = (typeof SORT_KEYS)[number];
const sortValidator = v.union(...SORT_KEYS.map((key) => v.literal(key)));

/** The list's headings, each sorting the whole list: the page A to Z, every figure the most first, blanks last. */
const SORTS: ListSorts<ListedPage, SortKey> = {
  page: { value: (row) => row.key, first: "asc" },
  clicks: { value: (row) => row.clicks, first: "desc" },
  visits: { value: (row) => row.visits, first: "desc" },
  conversions: { value: (row) => row.conversions, first: "desc" },
  scrolled: { value: (row) => row.scrolled, first: "desc" },
  cited: { value: (row) => row.cited, first: "desc" },
};

/** Whether a row is kept by a tick list: none given keeps every row, both choices too, an empty list none. */
function ticked<Choice extends string>(choices: readonly Choice[] | undefined, every: number, has: (choice: Choice) => boolean): boolean {
  if (!choices || new Set(choices).size >= every) return true;
  return choices.some(has);
}

/**
 * The list (the contract's `pagesList`): every page of the website once, searched by the starts of its address's
 * words, filtered, sorted over the whole list (the most clicks first) and cut into one page. `kinds` are the Kind
 * filter's choices, the website's classifications A to Z; a page not sorted into any has the value "none".
 */
const pagesListArgs = {
  siteId: v.id("companyWebsites"),
  period: calendarPeriodValidator,
  ...listPageArgs,
  search: v.optional(v.string()),
  tracked: v.optional(v.array(v.union(v.literal("TRACKED"), v.literal("NOT")))),
  kinds: v.optional(v.array(v.string())),
  google: v.optional(v.array(v.union(v.literal("IN"), v.literal("OUT")))),
  sort: v.optional(sortValidator),
  direction: sortDirectionArg,
};

// Declared as Insights' other screens are (`topicScreens.ts`): each read refuses a company with Insights switched off
// itself (`ownSite`, `pagesTarget`), and its pages stay open, drawing each section's part behind that section's switch.
export const pagesList = tenantQuery({
  args: pagesListArgs,
  returns: v.object({
    ...listPageResult(rowValidator).fields,
    sections: sectionsValidator,
    kinds: v.array(v.object({ value: v.string(), label: v.string() })),
    /** The list's dates, the chart's, and the newest day any section holds, for the Dates menu. */
    span: v.union(spanValidator, v.null()),
    newest: v.union(v.string(), v.null()),
  }),
  handler: async (ctx, args) => await listPageOf(ctx, await ownSite(ctx, args.siteId), args),
});

/** The list's page for a website already allowed: `pagesList`'s answer. */
export async function listPageOf(ctx: { db: QueryCtx["db"] }, site: Site, args: ObjectType<typeof pagesListArgs>) {
  const holdId = site.hold._id;
  const copy = await yourPagesList(ctx, holdId);
  if (!copy) return { ...preparingPage(args.rows), sections: await sectionsOf(ctx, site.hold.companyId, holdId), kinds: [], span: null, newest: null };
  const read = await readPages(ctx, site, args.period, copy);
  const matches = wordStartMatcher(args.search);
  const kinds = args.kinds ? new Set(args.kinds) : null;
  const rows = read.pages.filter((row) =>
    (!matches || matches(row.key, row.address))
    && ticked(args.tracked, 2, (choice) => (choice === "TRACKED") === row.tracked)
    && (!kinds || kinds.has(row.kindValue))
    && ticked(args.google, 2, (choice) => row.indexed === (choice === "IN")));
  rows.sort(listOrder(SORTS, args.sort ?? "clicks", args.direction, (row) => row.key));
  const shown = pageOfList(rows, args.page, args.rows);
  const titles = await titlesFor(ctx, holdId, shown.rows);
  return {
    ...shown,
    rows: shown.rows.map((row) => ({
      key: row.key,
      address: row.address,
      title: titles.get(row.key) ?? null,
      kind: row.kind,
      tracked: row.tracked,
      indexed: row.indexed,
      clicks: row.clicks,
      visits: row.visits,
      conversions: row.conversions,
      scrolled: row.scrolled,
      cited: row.cited,
    })),
    sections: read.sections,
    kinds: read.kinds,
    span: read.span,
    newest: read.newest,
  };
}

// ---------------------------------------------------------------------------------------------------------------------
// One page
// ---------------------------------------------------------------------------------------------------------------------

const figuresFields = {
  clicks: nullableNumber,
  impressions: nullableNumber,
  visits: nullableNumber,
  conversions: nullableNumber,
  scrolled: nullableNumber,
  siteScrolled: nullableNumber,
  /** Clarity's visits to the page: what the stuck shares are of ("8 of 655 visits"). */
  clarityVisits: nullableNumber,
};

/** The days one box's figure covers, its own section's. */
const figureSpan = v.object({ from: v.string(), to: v.string() });

const detailValidator = v.object({
  address: v.string(),
  title: v.union(v.string(), v.null()),
  kind: v.union(v.string(), v.null()),
  indexed: v.union(v.boolean(), v.null()),
  checkedDay: v.union(v.string(), v.null()),
  /** The page's dates, the chart's: each box's figure is its own section's for the period. */
  span: v.union(spanValidator, v.null()),
  /** The newest day any section holds, for the Dates menu. */
  newest: v.union(v.string(), v.null()),
  figures: v.object({ ...figuresFields, cited: nullableNumber }),
  then: v.union(v.null(), v.object({ ...figuresFields, cited: nullableNumber, clicksNow: v.optional(nullableNumber), span: v.union(spanValidator, v.null()) })),
  /** The page's number in Google Analytics' list of pages, for its own chart of the page's visits. */
  analyticsPage: v.union(v.string(), v.null()),
  clarityPage: v.union(v.string(), v.null()),
  stuck: v.array(v.object({
    kind: v.union(v.literal("rage"), v.literal("dead"), v.literal("back"), v.literal("excessive"), v.literal("errors")),
    count: v.number(),
    share: nullableNumber,
    siteShare: nullableNumber,
  })),
  /**
   * The AI answers to the company's tracked questions that cited the page in the dates, a row for each assistant's
   * newest to each question, with how many questions cited it then, how many times AI answered them and how many of
   * those answers cited it. A row opens to the answer by its `pullId`.
   */
  citations: v.object({
    questions: v.number(),
    answers: v.number(),
    cited: v.number(),
    rows: v.array(v.object({ question: v.string(), engine: aiEngineValidator, day: v.string(), position: v.number(), pullId: v.id("seoDataPulls") })),
  }),
  sections: sectionsValidator,
  figureDays: v.object({ clicks: v.union(figureSpan, v.null()), visits: v.union(figureSpan, v.null()), scrolled: v.union(figureSpan, v.null()) }),
});

/**
 * One page (the contract's `pageDetail`): its figures for the dates, and for the dates compared with, its number in
 * Google Analytics' list of pages, what stopped people on it and the AI answers that cited it. Null for a page
 * the website doesn't have.
 */
export const pageDetail = tenantQuery({
  args: { siteId: v.id("companyWebsites"), period: calendarPeriodValidator, key: v.string(), against: againstValidator },
  returns: v.union(v.null(), detailValidator),
  handler: async (ctx, args) => {
    const site = await ownSite(ctx, args.siteId);
    return await readPageDetail(ctx, site, args.period, pageKey(args.key), args.against);
  },
});

// ---------------------------------------------------------------------------------------------------------------------
// The chart and a page's searches: actions, as Search Console's kept days are read a part at a time
// ---------------------------------------------------------------------------------------------------------------------

const targetValidator = v.object({
  holdId: v.id("companyWebsites"),
  host: v.string(),
  sections: sectionsValidator,
  /** The newest day the figures reach, and Search Console's own. */
  newest: v.union(v.string(), v.null()),
  searchConsoleNewest: v.union(v.string(), v.null()),
  spans: v.union(v.null(), v.object({ now: spanValidator, before: spanValidator, year: spanValidator })),
  /** The Dates menu's period the spans are for. */
  period: calendarPeriodValidator,
});

/** The website an action reads, when the caller's company owns it and has Insights; why not otherwise. */
export const pagesTarget = internalQuery({
  args: { companyId: v.id("companies"), siteId: v.id("companyWebsites"), period: calendarPeriodValidator },
  returns: v.object({ refused: v.union(v.string(), v.null()), target: v.union(v.null(), targetValidator) }),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.siteId);
    if (!hold || hold.companyId !== args.companyId) return { refused: "That website is not one your company holds.", target: null };
    if (isTrackedHold(hold)) return { refused: "That website isn't one your company owns.", target: null };
    if (!(await insightsOn(ctx, hold.companyId))) return { refused: "Insights is switched off for this company.", target: null };
    const website = await ctx.db.get(hold.websiteId);
    const sections = await sectionsOf(ctx, hold.companyId, hold._id);
    const newest = await newestOf(ctx, hold._id, sections);
    return {
      refused: null,
      target: { holdId: hold._id, host: website?.host ?? "", sections, newest: newest.newest, searchConsoleNewest: newest.searchConsole, spans: spansOf(args.period, newest.newest), period: args.period },
    };
  },
});

/**
 * A page's points from Google Analytics over dates, every device, its forms added up: visits as a landing page
 * (`landing`) or its conversions as a page viewed (`page`), as Google Analytics' own page screen reads them: a day for
 * 90 days, a week to 12 months, a month before. Null when not held.
 */
export const pageSeriesPoints = internalQuery({
  args: { holdId: v.id("companyWebsites"), refs: v.array(v.string()), list: v.union(v.literal("landing"), v.literal("page")), from: v.string(), to: v.string() },
  returns: v.union(v.null(), v.array(v.object({ grain: v.union(v.literal("day"), v.literal("week"), v.literal("month")), start: v.string(), end: v.string(), value: v.number() }))),
  handler: async (ctx, args) => {
    const connection = await analyticsConnectionOf(ctx, args.holdId);
    if (!connection) return null;
    const counted = countedOf(connection);
    const points = new Map<string, { grain: Grain; start: string; end: string; value: number }>();
    // A page with no number on the list has nothing kept: read as a page with no record, so dates not held still say so.
    // A page's numbers with and without its closing slash are read together, each day once (`twinGroups`).
    for (const group of args.refs.length > 0 ? await twinGroups(ctx, args.holdId, args.refs) : [[""]]) {
      const read = await readPageSeries(ctx, connection, args.list, group, "", args.from, args.to, "");
      if (!read) return null;
      for (const point of read) {
        const at = `${point.grain}|${point.start}`;
        const held = points.get(at) ?? { grain: point.grain, start: point.start, end: point.end, value: 0 };
        held.value += args.list === "landing" ? point.row.visits : conversionsOf(point.row, counted).conversions;
        points.set(at, held);
      }
    }
    return [...points.values()];
  },
});

/** Whether every page asked for is tracked in Search Console: last year is kept only for those, for now. */
export const pagesTracked = internalQuery({
  args: { holdId: v.id("companyWebsites"), keys: v.array(v.string()) },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const tracked = new Set((await trackedKeys(ctx, args.holdId, "page")).map(pageKey));
    return args.keys.every((key) => tracked.has(pageKey(key)));
  },
});

/**
 * Search Console's days for the pages asked for, added together, from the days it keeps for each tracked page (every
 * country's web results, 16 months, `searchConsoleTrackedDays.ts`). Null when any page isn't tracked or any day isn't kept.
 */
export const trackedSearchDays = internalQuery({
  args: { holdId: v.id("companyWebsites"), keys: v.array(v.string()), from: v.string(), to: v.string() },
  returns: v.union(v.null(), v.array(v.object({ day: v.string(), clicks: v.number(), impressions: v.number() }))),
  handler: async (ctx, args) => {
    const byDay = new Map<string, { clicks: number; impressions: number }>();
    for (const key of args.keys) {
      const days = await trackedPageDays(ctx, args.holdId, key, args.from, args.to);
      if (!days) return null;
      for (const one of days) {
        const sums = byDay.get(one.day) ?? { clicks: 0, impressions: 0 };
        sums.clicks += one.clicks;
        sums.impressions += one.impressions;
        byDay.set(one.day, sums);
      }
    }
    return [...byDay.entries()].map(([day, sums]) => ({ day, ...sums }));
  },
});

/** The caller's website for an action, refused as the queries refuse it. */
export async function targetOf(ctx: TenantActionCtx, siteId: Id<"companyWebsites">, period: CalendarPeriod): Promise<Target> {
  const companyId = getActiveCompanyId(ctx.user);
  if (!companyId) throw appError("NOT_FOUND", "That website is not one your company holds.");
  const found: { refused: string | null; target: Target | null } = await ctx.runQuery(internal.insightsPages.pagesTarget, { companyId: companyId as Id<"companies">, siteId, period });
  if (!found.target) throw appError("NOT_FOUND", found.refused ?? "That website is not one your company holds.");
  return found.target;
}

/** A step of the chart: a day, or a week or month cut to the dates (`lastDay` its last day in them). */
export type Bucket = { day: string; lastDay?: string; to: string };

/**
 * The steps a span is drawn in, as the sections' own charts step it (`stepOf`, `stepsOf`; Anthony, 15 December 2026,
 * the page "riddled with inconsistencies"): each day, each Monday week or each month, the first and last cut to the
 * dates, so no step reaches outside them.
 */
function stepBuckets(span: { from: string; to: string }, step: ChartStep): Bucket[] {
  return stepsOf(span, step).map((one) => (step === "day" ? { day: one.from, to: one.to } : { day: one.from, lastDay: one.to, to: one.to }));
}

/** The grains Google Analytics' own chart draws at each step (`GRAINS_FOR_STEP` in googleAnalyticsPageChannels.ts). */
const ANALYTICS_GRAINS: Record<ChartStep, readonly Grain[]> = { day: ["day"], week: ["day", "week"], month: ["day", "week", "month"] };

/**
 * Google Analytics' points laid onto the chart's steps, as its own chart lays them (`bucketsOf` in explorerRule.ts): a
 * point counts in each step by the share of its days there, to a whole figure. A step a point coarser than the step
 * reaches has no figure, as Google Analytics' chart draws none (a month a year back on a chart by the day); `coarse`
 * says so. Dates not held have no figure.
 */
export function laidOnto(points: ReadonlyArray<{ grain: Grain; start: string; end: string; value: number }> | null, buckets: readonly Bucket[], step: ChartStep): { values: Array<number | null>; coarse: boolean } {
  let coarse = false;
  const values = buckets.map((bucket) => {
    if (!points) return null;
    let total = 0;
    let seen = false;
    for (const point of points) {
      if (point.end < bucket.day || point.start > bucket.to) continue;
      if (!ANALYTICS_GRAINS[step].includes(point.grain)) {
        coarse = true;
        return null;
      }
      const from = point.start > bucket.day ? point.start : bucket.day;
      const to = point.end < bucket.to ? point.end : bucket.to;
      total += (point.value * daysSpanned(from, to)) / daysSpanned(point.start, point.end);
      seen = true;
    }
    return seen ? Math.round(total) : null;
  });
  return { values, coarse };
}

const pointValidator = v.object({
  day: v.string(),
  lastDay: v.optional(v.string()),
  clicks: nullableNumber,
  impressions: nullableNumber,
  visits: nullableNumber,
  conversions: nullableNumber,
});
type Point = { day: string; lastDay?: string; clicks: number | null; impressions: number | null; visits: number | null; conversions: number | null };

/**
 * The chart (the contract's `pagesDays`), for the pages ticked or one page, added together: Search Console's clicks
 * and impressions (every country's web results, the only page days it keeps), Google Analytics' visits and
 * conversions. It steps as the sections' charts do: by the day to Last month, by the week for 3 and 6 months, by the
 * month for 12. `against` is null with nothing chosen, or nothing kept. `searchFrom` is the first day Search Console's
 * lines can start on, when some of the dates are before the days it keeps. `yearMissing` says why Search Console has
 * no line a year back; `analyticsCoarse` that the visits and conversions saved for those dates are only totals coarser than a step.
 */
export const pagesDays = tenantAction({
  args: { siteId: v.id("companyWebsites"), period: calendarPeriodValidator, keys: v.array(v.string()), against: againstValidator },
  returns: v.object({
    grain: v.union(v.literal("day"), v.literal("week"), v.literal("month")),
    points: v.array(pointValidator),
    against: v.union(v.null(), v.array(pointValidator)),
    searchFrom: v.union(v.string(), v.null()),
    yearMissing: yearMissingValidator,
    analyticsCoarse: v.boolean(),
  }),
  handler: async (ctx, args): Promise<Chart> => {
    if (args.keys.length === 0 || args.keys.length > MOST_TICKED) throw appError("INVALID_INPUT", `Choose between one and ${MOST_TICKED} pages.`);
    return await chartOf(ctx, await targetOf(ctx, args.siteId, args.period), args.keys, args.against);
  },
});

type Chart = { grain: ChartStep; points: Point[]; against: Point[] | null; searchFrom: string | null; yearMissing: YearMissing; analyticsCoarse: boolean };
type Target = Infer<typeof targetValidator>;
type Sums = { clicks: number; impressions: number };

/** The chart for a website already allowed: `pagesDays`' answer. */
export async function chartOf(ctx: ActionCtx, target: Target, pageKeys: readonly string[], chosen: Against): Promise<Chart> {
  const args = { keys: pageKeys, against: chosen };
  const step = stepOf(target.period);
  const none: Chart = { grain: step, points: [], against: null, searchFrom: null, yearMissing: null, analyticsCoarse: false };
  if (!target.spans || !target.newest) return none;
  const { now, before, year } = target.spans;
  const keys = new Set(args.keys.map(pageKey));
  const against: Against = args.against;
  const yearly = against === "year";

  // Every form of the pages on the website's page list: their addresses for the weeks kept, their numbers for Analytics.
  const book = await addressesOf(ctx, target.holdId);
  const addresses: string[] = [];
  const refs: string[] = [];
  book.addresses.forEach((address, number) => {
    if (!address || !onWebsite(address, target.host) || !keys.has(pageKey(address))) return;
    addresses.push(address);
    refs.push(refOf(number));
  });

  const searchNewest = target.searchConsoleNewest;
  // Where Search Console's day lines begin: its 90 days kept, or later while a website's older days are fetched again.
  const dayLine = await ctx.runQuery(internal.searchConsoleRollups.dayLineHeld, { companyWebsiteId: target.holdId, newest: searchNewest ?? target.newest });
  const thenSpan = against === "before" ? before : yearly ? year : null;
  const nowBuckets = stepBuckets(now, step);
  const thenBuckets = thenSpan ? stepBuckets(thenSpan, step) : null;

  /**
   * Search Console over a span, a step at a time: from the days it keeps for tracked pages (16 months) when every page is
   * tracked and every day is in; otherwise from the 90 days it keeps for every page, and past them each whole Monday week
   * kept for the SEO Report (26 weeks). Every country's web results either way. A step not wholly kept has no figure.
   */
  const searchLine = async (span: { from: string; to: string }, buckets: readonly Bucket[]): Promise<Array<Sums | null>> => {
    if (!target.sections.searchConsole || !searchNewest || buckets.length === 0) return buckets.map(() => null);
    const days = new Map<string, Sums>();
    // Read up to Search Console's newest day: past it nothing is kept yet, and the steps there have no figure anyway.
    const readTo = span.to < searchNewest ? span.to : searchNewest;
    const tracked: Array<{ day: string } & Sums> | null = span.from > readTo ? null
      : await ctx.runQuery(internal.insightsPages.trackedSearchDays, { holdId: target.holdId, keys: [...keys], from: span.from, to: readTo });
    if (tracked) {
      for (let day = span.from; day <= readTo; day = shiftDay(day, 1)) days.set(day, { clicks: 0, impressions: 0 });
      for (const one of tracked) days.set(one.day, { clicks: one.clicks, impressions: one.impressions });
    } else {
      const from = span.from < dayLine ? dayLine : span.from;
      const to = span.to < searchNewest ? span.to : searchNewest;
      if (from <= to) {
        for (let day = from; day <= to; day = shiftDay(day, 1)) days.set(day, { clicks: 0, impressions: 0 });
        await forEachKeptPart(ctx, target.holdId, undefined, "web", "page", searchNewest, ({ start, packed }) => {
          const sums = days.get(start);
          if (!sums) return;
          packed.keys.forEach((address, at) => {
            if (!onWebsite(address, target.host) || !keys.has(pageKey(address))) return;
            sums.clicks += packed.clicks[at] ?? 0;
            sums.impressions += packed.impressions[at] ?? 0;
          });
        }, { from, to });
      }
    }
    const out: Array<Sums | null> = [];
    for (const bucket of buckets) {
      // A step still going counts its days up to Search Console's newest, as its own charts draw the month so far; a step
      // wholly past it has nothing yet.
      const last = bucket.to < searchNewest ? bucket.to : searchNewest;
      let sums: Sums | null = bucket.day > searchNewest ? null : { clicks: 0, impressions: 0 };
      for (let day = bucket.day; day <= last && sums; day = shiftDay(day, 1)) {
        const one = days.get(day);
        sums = one ? { clicks: sums.clicks + one.clicks, impressions: sums.impressions + one.impressions } : null;
      }
      if (!sums && !tracked && step === "week" && bucket.day <= searchNewest && bucket.day === weekStart(bucket.day) && bucket.to === shiftDay(bucket.day, 6)) {
        const week: { days: number; rows: Sums[] } | null = await ctx.runQuery(internal.searchConsoleReportWeeks.pageWeek, { companyWebsiteId: target.holdId, week: bucket.day, pages: addresses });
        sums = week ? week.rows.reduce((total, row) => ({ clicks: total.clicks + row.clicks, impressions: total.impressions + row.impressions }), { clicks: 0, impressions: 0 }) : null;
      }
      out.push(sums);
    }
    return out;
  };

  // Google Analytics: visits that began on the pages and the conversions on them, read over the line's dates.
  let analyticsCoarse = false;
  const analyticsLine = async (span: { from: string; to: string }, buckets: readonly Bucket[], list: "landing" | "page") => {
    if (!target.sections.analytics || buckets.length === 0) return buckets.map(() => null);
    const points: Array<{ grain: Grain; start: string; end: string; value: number }> | null = await ctx.runQuery(internal.insightsPages.pageSeriesPoints, { holdId: target.holdId, refs, list, from: span.from, to: span.to });
    const laid = laidOnto(points, buckets, step);
    analyticsCoarse ||= laid.coarse;
    return laid.values;
  };

  const lineOf = async (span: { from: string; to: string }, buckets: readonly Bucket[]) => {
    const [search, visits, conversions] = [await searchLine(span, buckets), await analyticsLine(span, buckets, "landing"), await analyticsLine(span, buckets, "page")];
    const points: Point[] = buckets.map((bucket, at) => ({
      day: bucket.day,
      ...(bucket.lastDay ? { lastDay: bucket.lastDay } : {}),
      clicks: search[at]?.clicks ?? null,
      impressions: search[at]?.impressions ?? null,
      visits: visits[at] ?? null,
      conversions: conversions[at] ?? null,
    }));
    // The last step Search Console has no figure for, of those it could have had one for (up to its newest day).
    const missing = buckets.filter((bucket, at) => !search[at] && searchNewest !== null && bucket.day <= searchNewest).map((bucket) => bucket.to);
    return { points, lastMissing: missing.length > 0 ? missing[missing.length - 1]! : null };
  };

  const shown = await lineOf(now, nowBuckets);
  const then = thenSpan && thenBuckets ? await lineOf(thenSpan, thenBuckets) : null;
  const anything = (line: readonly Point[]) => line.some((point) => point.clicks !== null || point.impressions !== null || point.visits !== null || point.conversions !== null);
  const compared = then && anything(then.points) ? then.points : null;
  const searchOn = target.sections.searchConsole && searchNewest !== null;
  // Search Console's lines start after the last step it has no figure for: a year back is said apart, below.
  const lastMissing = [shown.lastMissing, yearly ? null : then?.lastMissing ?? null].filter((day): day is string => day !== null).sort().pop() ?? null;
  const searchFrom = searchOn && lastMissing ? shiftDay(lastMissing, 1) : null;
  // Last year chosen and Search Console has none of it for these pages: why, so the chart can say.
  const yearSearch = yearly && then ? then.points.some((point) => point.clicks !== null) : true;
  const yearMissing: YearMissing = !searchOn || yearSearch ? null
    : year.from < historyLimitDay(Date.now()) ? "tooOld"
      : await ctx.runQuery(internal.insightsPages.pagesTracked, { holdId: target.holdId, keys: [...keys] }) ? "notFilled" : "untracked";
  return { grain: step, points: shown.points, against: compared, searchFrom, yearMissing, analyticsCoarse: yearly && analyticsCoarse };
}

const keywordValidator = v.object({ keyword: v.string(), clicks: v.number(), impressions: v.number(), position: nullableNumber });

/**
 * A page's searches (the contract's `pageKeywords`): each search it was found by in the period's days kept (the last
 * 60), the main home country's web results, the most clicks first, sent whole for the screen to page. `span` is the
 * days read, or null when none of the period's days are kept; `cut` the searches sent when there were more.
 */
export const pageKeywords = tenantAction({
  args: { siteId: v.id("companyWebsites"), period: calendarPeriodValidator, key: v.string() },
  returns: v.object({ span: v.union(spanValidator, v.null()), rows: v.array(keywordValidator), cut: v.union(v.number(), v.null()) }),
  handler: async (ctx, args): Promise<Keywords> => await keywordsOf(ctx, await targetOf(ctx, args.siteId, args.period), args.period, args.key),
});

type Keywords = { span: { from: string; to: string } | null; rows: Array<Infer<typeof keywordValidator>>; cut: number | null };

/** A page's searches for a website already allowed: `pageKeywords`' answer. */
export async function keywordsOf(ctx: ActionCtx, target: Target, chosen: CalendarPeriod, pageAsked: string): Promise<Keywords> {
  const args = { period: chosen, key: pageAsked };
  const newest = target.searchConsoleNewest;
  if (!target.sections.searchConsole || !newest) return { span: null, rows: [], cut: null };
  const period = periodSpan(args.period, ukDay(), newest);
  const dayLine = await ctx.runQuery(internal.searchConsoleRollups.dayLineHeld, { companyWebsiteId: target.holdId, newest });
  const span = period ? { from: period.from < dayLine ? dayLine : period.from, to: period.to } : null;
  if (!span || span.from > span.to) return { span: null, rows: [], cut: null };
  const key = pageKey(args.key);
  const byKeyword = new Map<string, { keyword: string; clicks: number; impressions: number; positionSum: number }>();
  await forEachKeptPart(ctx, target.holdId, undefined, "web", "pair", newest, ({ packed }) => {
    packed.keys.forEach((keyword, at) => {
      const page = packed.pages?.[at];
      if (!page || !onWebsite(page, target.host) || pageKey(page) !== key) return;
      const held = byKeyword.get(keyword) ?? { keyword, clicks: 0, impressions: 0, positionSum: 0 };
      held.clicks += packed.clicks[at] ?? 0;
      held.impressions += packed.impressions[at] ?? 0;
      held.positionSum += packed.positionSums[at] ?? 0;
      byKeyword.set(keyword, held);
    });
  }, span);
  const rows = [...byKeyword.values()]
    .sort((left, right) => right.clicks - left.clicks || right.impressions - left.impressions || left.keyword.localeCompare(right.keyword))
    .map((row) => ({ keyword: row.keyword, clicks: row.clicks, impressions: row.impressions, position: row.impressions > 0 ? Math.round((row.positionSum / row.impressions) * 10) / 10 : null }));
  const held = heldTo(rows, PAGE_KEYWORDS_MOST);
  return { span, rows: held.rows, cut: held.cut };
}

