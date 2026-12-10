import { v, type Infer, type Validator } from "convex/values";
import type { Id } from "../_generated/dataModel";

/**
 * The SEO Report's saved shape (docs/plans/active/insights-seo-report-plan-2026-12-07.md): one report a month for
 * each website a company owns, gathered by the Insights: SEO Report Agent from Hakken's own saved figures and kept as
 * written (R5). The report never asks Google (R14), and a screen draws only what was saved, so an old report never
 * changes. Each part's chart figures sit on the report; each part's table rows sit in `reportRows`, so a busy
 * website's long lists never pass what one record can hold. No database here: the validators and the dates.
 */

/** The Insights: SEO Report Agent's role: its own run writes the reports (R17). */
export const SEO_REPORT_ROLE = "INSIGHTS_SEO_REPORT" as const;

/**
 * Search Console runs two or three days behind Google Analytics. Its parts end on Google's newest day, with the 30
 * days before it, so a report never shows days Google hasn't filled as a drop (open question 1, decided in the build
 * on 7 December 2026 pending Anthony's word). Set false to end them on the report's own last day.
 */
export const SEARCH_CONSOLE_ENDS_ON_NEWEST = true;

/** The kinds of report there are. The SEO Report is the first; the list has room for more (R9). */
export const REPORT_TYPES = ["SEO"] as const;
export type ReportType = (typeof REPORT_TYPES)[number];
export const reportTypeValidator = v.union(...REPORT_TYPES.map((type) => v.literal(type)));

/** A figure for the report's 30 days and the 30 days before; `before` is null where nothing was kept then. */
export const nowBeforeValidator = v.object({ now: v.number(), before: v.union(v.number(), v.null()) });
export type NowBefore = Infer<typeof nowBeforeValidator>;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- any value a validator holds, as Convex types it.
const maybe = <T extends Validator<any, "required", any>>(validator: T) => v.union(validator, v.null());

/** A run of weeks: each week's first day (a Monday), oldest first, the last 13 weeks of the 90 days. */
const weeksValidator = v.array(v.string());

/**
 * One way of splitting the Conversions map, as `mapFromSums` builds it (`googleAnalyticsConversionsMap.ts`): its columns
 * and a row for each conversion that happened, each with its everyday name where Auto Setup wrote one. Empty when Google
 * Analytics doesn't hold the days; `hasBefore` when it holds the 30 before too.
 */
export const conversionsGridValidator = v.object({
  hasBefore: v.boolean(),
  columns: v.array(v.object({ key: v.string(), name: maybe(v.string()), visits: v.number(), visitsBefore: maybe(v.number()) })),
  rows: v.array(v.object({
    eventName: v.string(),
    name: maybe(v.string()),
    counted: v.boolean(),
    cells: v.array(v.object({ visits: v.number(), times: v.number(), visitsBefore: maybe(v.number()), timesBefore: maybe(v.number()) })),
  })),
});
export type ConversionsGrid = Infer<typeof conversionsGridValidator>;

/** Each part's table rows, saved apart from the report (`reportRows`), in the order the table opens in. */
export const reportRowValidator = v.union(
  v.object({ part: v.literal("pages"), page: v.string(), clicks: v.number(), before: v.number() }),
  v.object({ part: v.literal("keywords"), keyword: v.string(), won: v.boolean(), position: maybe(v.number()), shown: v.number() }),
  v.object({ part: v.literal("quickWins"), keyword: v.string(), position: v.number(), shown: v.number(), clicks: v.number() }),
  v.object({ part: v.literal("channels"), channel: v.string(), conversions: v.number(), before: v.number(), visits: v.number() }),
  v.object({ part: v.literal("questions"), question: v.string(), named: v.number(), asked: v.number(), namedBefore: maybe(v.number()), askedBefore: maybe(v.number()) }),
  v.object({ part: v.literal("problems"), problem: v.string(), pages: v.number(), before: maybe(v.number()) }),
  v.object({ part: v.literal("notIndexed"), page: v.string(), reason: v.string(), checked: maybe(v.string()) }),
  v.object({ part: v.literal("trackedPages"), page: v.string(), clicks: v.number(), before: v.number(), shown: v.number() }),
  v.object({ part: v.literal("readPages"), page: v.string(), visits: v.number(), scroll: v.number(), before: maybe(v.number()) }),
);
export type ReportRow = Infer<typeof reportRowValidator>;
export type ReportRowPart = ReportRow["part"];
export const REPORT_ROW_PARTS = ["pages", "keywords", "quickWins", "channels", "questions", "problems", "notIndexed", "trackedPages", "readPages"] as const satisfies readonly ReportRowPart[];
export const reportRowPartValidator = v.union(...REPORT_ROW_PARTS.map((part) => v.literal(part)));

/**
 * Rows one part's table keeps and sends at most: Convex sends a list of 8,192 at most, so 8,000 leaves room. Every table
 * a report has had so far is far shorter. A part whose list is longer keeps its biggest 8,000, the body names it
 * (`cutParts`) and its table says the full list is longer, as the Sites tables do.
 */
export const MOST_PART_ROWS = 8_000;

/** A Google update as the report saw it when it was written: an old report never changes as the Reading room does (R5). */
export const updateFactValidator = v.object({
  id: v.id("googleUpdates"),
  startedOn: v.string(),
  finishedOn: maybe(v.string()),
  expectedDays: v.number(),
  /** The month Google named while it had only announced it, or "" for none; null once it started. */
  comingIn: maybe(v.string()),
});
export type UpdateFact = Infer<typeof updateFactValidator>;

export const seoReportBodyValidator = v.object({
  /** The 30 days it covers (to the day before it was written, R4), the 30 before, and Search Console's own last day. */
  dates: v.object({
    from: v.string(),
    to: v.string(),
    beforeFrom: v.string(),
    beforeTo: v.string(),
    /** Search Console runs two or three days behind: its parts end on Google's newest day (open question 1). */
    searchConsoleTo: maybe(v.string()),
  }),
  /** Which sources the website had connected when the report was written. A part whose source wasn't says so. */
  connected: v.object({
    analytics: v.boolean(),
    searchConsole: v.boolean(),
    clarity: v.boolean(),
    aiSearches: v.boolean(),
  }),
  /** Ask Hakken's words, written last from the gathered figures alone (R12), and the four boxes beside them (R20). */
  summary: v.object({
    paragraphs: v.array(v.string()),
    organicVisits: maybe(nowBeforeValidator),
    conversions: maybe(nowBeforeValidator),
    clicks: maybe(nowBeforeValidator),
    namedInAi: maybe(nowBeforeValidator),
  }),
  /** The Google core updates in the report's dates (R19), read with their Reading room story when shown. */
  coreUpdates: v.array(v.id("googleUpdates")),
  /**
   * Each of those updates' dates and state as they stood when the report was written, so the part shows them as then.
   * Missing on reports written before 8 December 2026, which show the Reading room's as they are now.
   */
  updateFacts: v.optional(v.array(updateFactValidator)),
  /** Search Console's Volatility for the last 90 days, day by day: the score and its two parts, out of 10. */
  volatility: v.array(v.object({ day: v.string(), score: maybe(v.number()), up: maybe(v.number()), down: maybe(v.number()) })),
  /** This website and every website it tracks, on the four Leaderboards' figures, at the newest monthly check. */
  leaderboards: v.array(v.object({
    host: v.string(),
    isYou: v.boolean(),
    domainRank: maybe(v.number()),
    traffic: maybe(v.number()),
    top3: maybe(v.number()),
    aiOverview: maybe(v.number()),
  })),
  /** Performance: each day of the last 180 days, so the last 90 can be drawn over the 90 before. */
  performance: v.object({
    analytics: v.array(v.object({
      day: v.string(),
      visits: v.number(),
      views: v.number(),
      engaged: v.number(),
      seconds: v.number(),
      events: v.number(),
      conversions: v.number(),
    })),
    searchConsole: v.array(v.object({
      day: v.string(),
      clicks: v.number(),
      impressions: v.number(),
      position: maybe(v.number()),
    })),
    /** A shop's Overview shows sales, not events, in its menu; the report's Show menu follows it. */
    shop: v.boolean(),
  }),
  /** Pages up and down: the boxes, and the five pages that rose and the five that fell most, week by week. */
  pagesMoved: v.object({
    up: v.number(),
    down: v.number(),
    biggestRise: maybe(v.object({ page: v.string(), by: v.number() })),
    weeks: weeksValidator,
    lines: v.array(v.object({ page: v.string(), way: v.union(v.literal("up"), v.literal("down")), clicks: v.array(maybe(v.number())) })),
  }),
  /** Keywords won and lost, in the 30 days and for each week of the 90. */
  keywordsMoved: v.object({
    won: v.number(),
    lost: v.number(),
    steps: v.array(v.object({ from: v.string(), to: v.string(), won: v.number(), lost: v.number() })),
    /**
     * True when New and lost couldn't be read for the report (its dates past the website's longest range, or any other
     * error): won and lost are then 0 only as placeholders, never figures, and the summary leaves them out. Missing on
     * reports written before 8 December 2026, and on every report whose part was read.
     */
    unavailable: v.optional(v.boolean()),
  }),
  /** Quick wins: searches Search Console has the website 4th to 15th for, against those in the top 3, each week. */
  quickWins: v.object({
    count: nowBeforeValidator,
    weeks: v.array(v.object({ week: v.string(), near: maybe(v.number()), top3: maybe(v.number()) })),
  }),
  /** Leads: Google Analytics' conversions, from every channel, by its own channel names. */
  leads: v.object({
    conversions: nowBeforeValidator,
    rate: maybe(v.number()),
    topChannel: maybe(v.object({ name: v.string(), conversions: v.number() })),
    weeks: weeksValidator,
    /** Each channel's conversions a week: null for a week Google Analytics doesn't hold whole (8 December 2026). */
    channels: v.array(v.object({ name: v.string(), conversions: v.array(maybe(v.number())) })),
  }),
  /** AI answers: the questions on Tracked AI searches, at the last 3 monthly checks. */
  aiAnswers: v.object({
    questions: v.number(),
    /** Questions any assistant named the website for, at the newest check and before it: never more than `questions`. */
    named: nowBeforeValidator,
    mostNamed: maybe(v.object({ engine: v.string(), questions: v.number() })),
    /**
     * The assistants' answers `named` was counted from, now and before: a question not asked before adds none to
     * before. Missing on reports written before 10 December 2026, as is each check's `asked`.
     */
    answers: v.optional(nowBeforeValidator),
    checks: v.array(v.object({ day: v.string(), engines: v.array(v.object({ engine: v.string(), named: v.number(), asked: v.optional(v.number()) })) })),
  }),
  /** Site health: the newest site audit's score and problems, the pages not indexed, and the last 3 audits' scores. */
  siteHealth: v.object({
    score: maybe(nowBeforeValidator),
    problems: v.number(),
    /**
     * Pages the newest audit read. More Handles' website's read 2 of its 3,000, and its score and problems spoke for
     * neither (9 December 2026). Missing on reports written before then.
     */
    pagesRead: v.optional(v.number()),
    /** Pages Google gave a reason for not indexing, at Search Console's newest check; null when none has run yet. */
    notIndexed: maybe(v.number()),
    audits: v.array(v.object({ day: v.string(), score: v.number(), pagesRead: v.optional(v.number()) })),
    /** The day of the newest audit, scored or not. Missing on reports written before 9 December 2026. */
    newestDay: v.optional(v.string()),
    /** Pages the audit at `beforeDay` read. Missing on reports written before 9 December 2026. */
    beforePagesRead: v.optional(v.number()),
    /**
     * The day of the audit the Before figures come from, the one just before the newest, scored or not: `audits` keeps
     * only scored ones, so its second-newest can be an older audit. Missing on reports written before 7 December 2026.
     */
    beforeDay: v.optional(v.string()),
  }),
  /**
   * Tracked pages: Search Console's Tracked pages and each one's clicks, week by week; and from Google Analytics (8 December
   * 2026, Anthony: "so we can see clicks and we can also see visits and conversions") the visits that started on each page
   * and their conversions, week by week. Those two are missing on reports written before then and with no Google Analytics,
   * and null for a week it doesn't hold.
   */
  trackedPages: v.object({
    pages: v.number(),
    clicks: nowBeforeValidator,
    weeks: weeksValidator,
    lines: v.array(v.object({
      page: v.string(),
      clicks: v.array(maybe(v.number())),
      visits: v.optional(v.array(maybe(v.number()))),
      conversions: v.optional(v.array(maybe(v.number()))),
    })),
  }),
  /**
   * Conversions, as Google Analytics' Conversions map draws them (8 December 2026, under Performance): each conversion by
   * Classification, channel, device and country, over the 30 days and the 30 before, added up from the days it keeps.
   * Missing on reports written before then; null with no Google Analytics.
   */
  conversionsMap: v.optional(maybe(v.object({
    /** The main country's code, which the country grid's "" column stands for. */
    main: v.string(),
    kind: conversionsGridValidator,
    channel: conversionsGridValidator,
    device: conversionsGridValidator,
    country: conversionsGridValidator,
  }))),
  /** How people read your pages, from Microsoft Clarity, as its Overview draws it; null with no Clarity connected. */
  reading: maybe(v.object({
    visits: nowBeforeValidator,
    scroll: v.object({ now: maybe(v.number()), before: maybe(v.number()) }),
    broke: nowBeforeValidator,
    byDay: v.array(v.object({ day: v.string(), visits: v.number(), scroll: maybe(v.number()), broke: v.number() })),
    busiest: v.array(v.object({ page: v.string(), visits: v.number(), scroll: v.number(), kind: maybe(v.string()) })),
  })),
  /** The parts whose table holds less than the whole list (`MOST_PART_ROWS`, or the source's own cut). Missing before 8 December 2026. */
  cutParts: v.optional(v.array(reportRowPartValidator)),
});
export type SeoReportBody = Infer<typeof seoReportBodyValidator>;


/** The status of a report: gathering while the agent works, never shown on Reports; written once it passes (I6). */
export const reportStatusValidator = v.union(v.literal("GATHERING"), v.literal("WRITTEN"), v.literal("FAILED"));

const DAY_MS = 86_400_000;
const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
const timeOf = (day: string) => Date.parse(`${day}T00:00:00Z`);
export const shiftDay = (day: string, days: number) => dayOf(timeOf(day) + days * DAY_MS);

/**
 * The days a report covers when written on `runDay` (R4): the 30 days up to the day before, and the 30 before those.
 * A run on 4 December covers 4 November to 3 December, against 5 October to 3 November.
 */
export function reportDates(runDay: string): { from: string; to: string; beforeFrom: string; beforeTo: string } {
  const to = shiftDay(runDay, -1);
  const from = shiftDay(to, -29);
  const beforeTo = shiftDay(from, -1);
  return { from, to, beforeFrom: shiftDay(beforeTo, -29), beforeTo };
}

/**
 * The days Search Console's parts cover: 30 days ending on its newest day held (`SEARCH_CONSOLE_ENDS_ON_NEWEST`), and
 * the 30 before. Google runs two or three days behind, so these sit a day or two before the report's own dates. The
 * screens and the summary both name Search Console's figures by these.
 */
export function searchConsoleDates(dates: { to: string; searchConsoleTo?: string | null }): { from: string; to: string; beforeFrom: string; beforeTo: string } {
  const to = dates.searchConsoleTo ?? dates.to;
  const from = shiftDay(to, -29);
  const beforeTo = shiftDay(from, -1);
  return { from, to, beforeFrom: shiftDay(beforeTo, -29), beforeTo };
}

/** The Monday a day's week starts on, as Search Console's weeks do. */
export function weekStart(day: string): string {
  const weekday = new Date(timeOf(day)).getUTCDay();
  return shiftDay(day, -((weekday + 6) % 7));
}

/**
 * The 13 weeks the report's 90-day charts draw, oldest first: whole weeks, Monday to Sunday, the last one ending on or
 * before `to`. Until 8 December 2026 the last was the week holding `to`, which on a Monday report was a week Google
 * held a day of at most: every weekly chart ended on an empty week (Search Console) or a one-day drop (Google
 * Analytics), and the 90 days' first week was left off.
 */
export function reportWeeks(to: string): string[] {
  const last = shiftDay(weekStart(shiftDay(to, 1)), -7);
  return Array.from({ length: 13 }, (_, at) => shiftDay(last, (at - 12) * 7));
}

/** Every day from `from` to `to`, inclusive. */
export function daysBetween(from: string, to: string): string[] {
  const days: string[] = [];
  for (let at = timeOf(from); at <= timeOf(to); at += DAY_MS) days.push(dayOf(at));
  return days;
}

// ── What each part's gathering hands back (`seoReportRun.gatherStep`) ─────────────────────────────────────────────

type Body = SeoReportBody;

/** What every gathering reads: the website, its company and the report's dates and weeks. */
export type GatherInput = {
  companyId: Id<"companies">;
  companyWebsiteId: Id<"companyWebsites">;
  websiteId: Id<"websites">;
  host: string;
  dates: ReturnType<typeof reportDates>;
  /** The 13 weeks of the 90-day charts, oldest first (`reportWeeks`). */
  weeks: string[];
};

/** Search Console's parts (`seoReportGatherSearch.ts`). */
export type SearchSlice = {
  connected: boolean;
  searchConsoleTo: string | null;
  clicks: NowBefore | null;
  volatility: Body["volatility"];
  performance: Body["performance"]["searchConsole"];
  pagesMoved: Body["pagesMoved"];
  keywordsMoved: Body["keywordsMoved"];
  quickWins: Body["quickWins"];
  trackedPages: Body["trackedPages"];
  rows: ReportRow[];
  /** Its tables that hold less than the whole list. */
  cut?: ReportRowPart[];
  /** Lines for the run's log: a part that couldn't be read, and why. Never saved on the report. */
  notes?: Array<{ heading: string; detail: string; failed: boolean }>;
};

/** Google Analytics' parts (`seoReportGatherAnalytics.ts`). */
export type AnalyticsSlice = {
  connected: boolean;
  organicVisits: NowBefore | null;
  conversions: NowBefore | null;
  performance: Body["performance"]["analytics"];
  shop: boolean;
  leads: Body["leads"];
  conversionsMap: NonNullable<Body["conversionsMap"]> | null;
  /** Each tracked page's visits and conversions, week by week, joined to Search Console's Tracked pages by page. */
  trackedWeeks: Array<{ page: string; visits: Array<number | null>; conversions: Array<number | null> }>;
  rows: ReportRow[];
  cut?: ReportRowPart[];
};

/** Visibility's and Generative Search's parts (`seoReportGatherMarket.ts`). */
export type MarketSlice = {
  aiSearches: boolean;
  namedInAi: NowBefore | null;
  leaderboards: Body["leaderboards"];
  aiAnswers: Body["aiAnswers"];
  rows: ReportRow[];
};

/** The site audit's, Microsoft Clarity's and the Reading room's parts (`seoReportGatherHealth.ts`). */
export type HealthSlice = {
  clarity: boolean;
  siteHealth: Body["siteHealth"];
  reading: Body["reading"];
  coreUpdates: Body["coreUpdates"];
  updateFacts?: UpdateFact[];
  rows: ReportRow[];
  cut?: ReportRowPart[];
};

export const EMPTY_SEARCH: Omit<SearchSlice, "connected"> = {
  searchConsoleTo: null,
  clicks: null,
  volatility: [],
  performance: [],
  pagesMoved: { up: 0, down: 0, biggestRise: null, weeks: [], lines: [] },
  keywordsMoved: { won: 0, lost: 0, steps: [] },
  quickWins: { count: { now: 0, before: null }, weeks: [] },
  trackedPages: { pages: 0, clicks: { now: 0, before: null }, weeks: [], lines: [] },
  rows: [],
};

export const EMPTY_ANALYTICS: Omit<AnalyticsSlice, "connected"> = {
  organicVisits: null,
  conversions: null,
  performance: [],
  shop: false,
  leads: { conversions: { now: 0, before: null }, rate: null, topChannel: null, weeks: [], channels: [] },
  conversionsMap: null,
  trackedWeeks: [],
  rows: [],
};

/** A tracked page's line with Google Analytics' weeks beside its clicks, where Google Analytics has them. */
function withAnalytics(line: Body["trackedPages"]["lines"][number], weeks: AnalyticsSlice["trackedWeeks"]) {
  const mine = weeks.find((one) => one.page === line.page);
  return mine ? { ...line, visits: mine.visits, conversions: mine.conversions } : line;
}

/** The report's body from its gathered parts, the summary's words still to come. */
export function assembleBody(input: GatherInput, search: SearchSlice, analytics: AnalyticsSlice, market: MarketSlice, health: HealthSlice): SeoReportBody {
  return {
    dates: { ...input.dates, searchConsoleTo: search.searchConsoleTo },
    connected: { analytics: analytics.connected, searchConsole: search.connected, clarity: health.clarity, aiSearches: market.aiSearches },
    summary: { paragraphs: [], organicVisits: analytics.organicVisits, conversions: analytics.conversions, clicks: search.clicks, namedInAi: market.namedInAi },
    coreUpdates: health.coreUpdates,
    ...(health.updateFacts ? { updateFacts: health.updateFacts } : {}),
    volatility: search.volatility,
    leaderboards: market.leaderboards,
    performance: { analytics: analytics.performance, searchConsole: search.performance, shop: analytics.shop },
    pagesMoved: search.pagesMoved,
    keywordsMoved: search.keywordsMoved,
    quickWins: search.quickWins,
    leads: analytics.leads,
    aiAnswers: market.aiAnswers,
    siteHealth: health.siteHealth,
    trackedPages: { ...search.trackedPages, lines: search.trackedPages.lines.map((line) => withAnalytics(line, analytics.trackedWeeks)) },
    conversionsMap: analytics.conversionsMap,
    reading: health.reading,
    cutParts: [...(search.cut ?? []), ...(analytics.cut ?? []), ...(health.cut ?? [])],
  };
}
