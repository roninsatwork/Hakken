import { v, type ObjectType } from "convex/values";
import { siteSpan } from "./searchConsoleUpdateChanges";
import { updateSpans } from "./utils/updateChanges";
import { internalQuery } from "./_generated/server";
import type { QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { moduleAction, moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { getActiveCompanyId } from "./authz";
import { appError } from "./utils/appError";
import { requireMySite, type SiteReader } from "./siteAccess";
import { isTrackedHold } from "./utils/websitePairing";
import { listOrder, listPageArgs, pageOfList, sortDirectionArg, type ListSorts } from "./siteListPages";
import { searchTypeValidator, seenType, type SearchType } from "./searchConsoleSchema";
import { askLive, checkedRange, countryFilters, daysOf } from "./searchConsoleReads";
import { addUp, beforeOf, historyLimitDay, shiftDay, type Figures } from "./searchConsoleDays";
import { checkedCountry, countryScope } from "./searchConsoleCountries";
import { chartStepValidator } from "./searchConsolePeriods";
import { curveRows, keywordFiguresOf } from "./searchConsoleKeywordList";
import { readPeriod } from "./searchConsolePeriodReads";
import { DEVICE_CURVES, DEVICE_PAIRS_CUT, curveOfRows, devicesValidator } from "./searchConsoleBreakdowns";
import { BookNames } from "./searchConsolePeriodBooks";
import { seenDaysBetween } from "./searchConsoleSeenDays";
import { newestFinishedDay } from "./searchConsoleRunDays";
import { checkedLongest, consoleLimitsOf, type ConsoleLimits } from "./searchConsoleLimits";
import { periodOf } from "./searchConsoleLists";
import { holdBrandNames } from "./holdProfiles";
import { updateInLanguage } from "./googleUpdates";
import { BANDS, NEW_LOST_EYE_NEWEST, bandOf, ctrCurve, type Band } from "./utils/searchConsoleViews";
import { stepEnd, stepStart } from "./utils/searchConsolePacks";
import { wordStartMatcher } from "./utils/wordStarts";
import { seenValidator } from "./utils/hakkenSees";
import { newestUpdateFacts, updatesSees } from "./utils/sees/searchConsole";
import { completeDays } from "./utils/searchConsoleVolatility";
import { DAYS_READ, dayRowsOf, updateVolatility } from "./searchConsoleVolatilityDays";
import { calendarPeriodValidator, ukDay } from "./utils/calendarPeriods";

/**
 * Search Console's Changes pages that read more than one list
 * (docs/plans/active/search-console-plan.md §13.3): New and lost, from when
 * each keyword and page was first and last shown; and Google updates, each
 * update's days before against the same after (`consoleUpdateWindowDays`),
 * from the website's day totals. Read by the hold's indexes; searched, sorted and paged here.
 *
 * Each takes one country (§16): one the website keeps ready reads its own
 * register, days and periods. For any other, Google updates and the click
 * rate are asked of Google live; New and lost — a register built up run by
 * run — cannot be, and says the country is not kept ready (`notReady`).
 */

/*
 * The days that make a keyword new or lost, the days read either side of an
 * update, and how many new and lost keywords and updates are read are the
 * website's Search Console limits since the drift fixes of 2026-10-03
 * (`searchConsoleLimits.ts`): 14, 14, 14, 5,000 and 100 to start, as the
 * drawings had them. New and lost's chart draws the dates chosen, so the
 * charts' weeks no longer reach it (2026-10-04).
 */
/** Keywords or pages read per page of the first- and last-seen register. */
const SEEN_PER_READ = 500;

async function connectionOf(ctx: { db: QueryCtx["db"] }, companyWebsiteId: Id<"companyWebsites">) {
  return await ctx.db
    .query("searchConsoleConnections")
    .withIndex("by_hold", (q) => q.eq("companyWebsiteId", companyWebsiteId))
    .first();
}

type Seen = Doc<"searchConsoleSeen">;

/** One page of register entries by when they were first, or last, shown: newest first, in a span of days or within one day. */
async function seenPage(
  ctx: { db: QueryCtx["db"] },
  companyWebsiteId: Id<"companyWebsites">,
  country: string | undefined,
  searchType: SearchType,
  kind: "query" | "page",
  by: "first" | "last",
  span: { from: string; to: string } | { day: string; before: number },
): Promise<Seen[]> {
  const filed = seenType(searchType);
  const query = ctx.db.query("searchConsoleSeen");
  const ordered = by === "first"
    ? query.withIndex("by_hold_country_type_kind_first", (q) => {
      const hold = q.eq("companyWebsiteId", companyWebsiteId).eq("country", country).eq("searchType", filed).eq("kind", kind);
      return "day" in span ? hold.eq("firstDay", span.day).lt("_creationTime", span.before) : hold.gte("firstDay", span.from).lte("firstDay", span.to);
    })
    : query.withIndex("by_hold_country_type_kind_last", (q) => {
      const hold = q.eq("companyWebsiteId", companyWebsiteId).eq("country", country).eq("searchType", filed).eq("kind", kind);
      return "day" in span ? hold.eq("lastDay", span.day).lt("_creationTime", span.before) : hold.gte("lastDay", span.from).lte("lastDay", span.to);
    });
  return await ordered.order("desc").take(SEEN_PER_READ);
}

/**
 * Register entries by when they were first, or last, shown — newest first, a
 * page at a time, up to `most` (`consoleNewLostRows`). A page that ends inside
 * a day carries on within that day by when each entry was made, then with
 * the days before, so a day of more than a page's entries loses none.
 */
async function seenBetween(
  ctx: { db: QueryCtx["db"] },
  companyWebsiteId: Id<"companyWebsites">,
  country: string | undefined,
  searchType: SearchType,
  kind: "query" | "page",
  by: "first" | "last",
  from: string,
  to: string,
  most: number,
): Promise<Seen[]> {
  const out: Seen[] = [];
  let span: { from: string; to: string } | { day: string; before: number } | null = from <= to ? { from, to } : null;
  while (span && out.length < most) {
    const page = await seenPage(ctx, companyWebsiteId, country, searchType, kind, by, span);
    out.push(...page);
    if (page.length === SEEN_PER_READ) {
      const last = page[page.length - 1];
      span = { day: by === "first" ? last.firstDay : last.lastDay, before: last._creationTime };
    } else if ("day" in span) {
      // That day is read: the days before it.
      const earlier = shiftDay(span.day, -1);
      span = earlier >= from ? { from, to: earlier } : null;
    } else {
      span = null;
    }
  }
  return out.slice(0, most);
}

type Change = { key: string; status: "new" | "lost"; when: string; clicks: number; impressions: number; position: number | null; band: Band | null };

const CHANGE_SORTS: ListSorts<Change, "key" | "status" | "when" | "clicks" | "impressions" | "position"> = {
  key: { value: (row) => row.key, first: "asc" },
  status: { value: (row) => row.status, first: "asc" },
  when: { value: (row) => row.when, first: "desc" },
  clicks: { value: (row) => row.clicks, first: "desc" },
  impressions: { value: (row) => row.impressions, first: "desc" },
  position: { value: (row) => row.position, first: "asc" },
};

const changeValidator = v.object({
  key: v.string(),
  status: v.union(v.literal("new"), v.literal("lost")),
  when: v.string(),
  clicks: v.number(),
  impressions: v.number(),
  position: v.union(v.number(), v.null()),
  band: v.union(...BANDS.map((band) => v.literal(band)), v.null()),
});

/**
 * The first day a keyword first shown counts as new: once the website has
 * been watched long enough that it would have been seen before, had it been
 * shown (`consoleNewAfterDays`).
 */
const watchedFrom = (oldestDay: string, limits: ConsoleLimits) => shiftDay(oldestDay, limits.newAfterDays);

/**
 * New and lost (drawn as "6 · New and lost"): the keywords Google started
 * showing the website for in the dates chosen, and those it stopped — lost
 * once the website's lost days have passed without one — with the page's four counts and
 * the chart's days, weeks or months — for the kind of result chosen (drift fixes,
 * 2026-10-03: it had been web results only).
 *
 * In one country kept ready, that country's own register, watched from its
 * own first day held. Any other country is `notReady` — the register is
 * built run by run, so Google cannot be asked for it — and one just added,
 * before its first collection, is `preparing`.
 */
const readNewLostArgs = {
    siteId: v.id("companyWebsites"),
    searchType: searchTypeValidator,
    from: v.string(),
    to: v.string(),
    period: v.optional(calendarPeriodValidator),
    /** The chart's step: its bars are the days, weeks or months of the dates. */
    step: chartStepValidator,
    country: v.optional(v.string()),
    q: v.optional(v.string()),
    what: v.optional(v.union(v.literal("new"), v.literal("lost"))),
    band: v.optional(v.union(...BANDS.map((band) => v.literal(band)))),
    sort: v.optional(v.union(v.literal("key"), v.literal("status"), v.literal("when"), v.literal("clicks"), v.literal("impressions"), v.literal("position"))),
    direction: sortDirectionArg,
    ...listPageArgs,
  };

export const searchConsoleNewLost = moduleQuery({
  module: MENU_FEATURES.searchConsole,
  args: readNewLostArgs,
  returns: v.object({
    rows: v.array(changeValidator),
    preparing: v.boolean(),
    total: v.number(),
    page: v.number(),
    pages: v.number(),
    size: v.number(),
    cut: v.union(v.number(), v.null()),
    counts: v.object({ newKeywords: v.number(), lostKeywords: v.number(), newPages: v.number(), lostPages: v.number() }),
    /** The same counts the span before, where the website was watched for all of it: for What Hakken sees. */
    countsBefore: v.optional(v.union(v.null(), v.object({ newKeywords: v.number(), lostKeywords: v.number(), newPages: v.number(), lostPages: v.number() }))),
    /** How many new and lost keywords sit in each band of Google's places, of those read: for What Hakken sees. */
    bands: v.optional(v.union(v.null(), v.object({ new: v.record(v.string(), v.number()), lost: v.record(v.string(), v.number()) }))),
    /** The chart: keywords gained and lost in each day, week or month of the dates, oldest first — the same keywords the counts and list hold. */
    periods: v.array(v.object({ start: v.string(), lastDay: v.string(), gained: v.number(), lost: v.number() })),
    /** The first day a keyword can count as new: the website watched long enough by then (`consoleNewAfterDays`). */
    watchedFrom: v.union(v.string(), v.null()),
    /** A country not kept ready: the page says to add it on the Market page. */
    notReady: v.boolean(),
    /** Another kind of result than web, or one country: New and lost is kept for web search, all countries (store less round two, F). */
    notKept: v.optional(v.boolean()),
  }),
  handler: async (ctx, args) => await readNewLost(ctx, args),
});

/** New and lost's figures: the one read the screen and Ask Hakken both make (ask-hakken-every-chart-page-plan-2026-11-03.md, section 6). */
export async function readNewLost(ctx: SiteReader, args: ObjectType<typeof readNewLostArgs>) {
  checkedRange(args.from, args.to);
  const site = await requireMySite(ctx, args.siteId);
  const holdId = site.hold._id;
  const limits = await consoleLimitsOf(ctx, site.hold);
  checkedLongest(args.from, args.to, limits);
  const lostAfter = limits.lostAfterDays;
  const most = limits.newLostRows;
  const connection = await connectionOf(ctx, holdId);
  const empty = { counts: { newKeywords: 0, lostKeywords: 0, newPages: 0, lostPages: 0 }, countsBefore: null, bands: null, periods: [], watchedFrom: null, notKept: false };
  const nothing = (preparing: boolean, notReady: boolean) => ({ ...pageOfList([] as Change[], args.page, args.rows, null), preparing, notReady, ...empty });
  // Kept for web search, in each home country (search-console-home-countries-plan.md).
  if (args.searchType !== "web") return { ...nothing(false, false), notKept: true };
  const scope = await countryScope(ctx, site.hold, connection, args.country);
  if (scope.read === "LIVE") return nothing(scope.kept, !scope.kept);
  const country = scope.read === "KEPT" ? scope.country : undefined;
  const held = scope.read === "KEPT" ? scope : connection;
  if (!held?.newestDay || !held.oldestDay) return nothing(false, false);
  const newest = held.newestDay;
  const oldest = held.oldestDay;
  const watched = watchedFrom(oldest, limits);
  // The last day a keyword can have been shown and count as lost by now: counted from the newest day Google has finished,
  // as the register notes only those (Anthony's "A", 17 December 2026), so a search shown again on a day still settling
  // isn't lost for a day.
  const lastLost = shiftDay(await newestFinishedDay(ctx.db, holdId, country, newest), -lostAfter);
  const newFrom = args.from > watched ? args.from : watched;
  const lostFrom = shiftDay(args.from, -lostAfter);
  const lostTo = shiftDay(args.to, -lostAfter) < lastLost ? shiftDay(args.to, -lostAfter) : lastLost;
  // Gained and lost read side by side (2026-11-03: the read took 1.7 to 2.7 seconds on morehandles.co.uk's Last month
  // and longer, reading 15,000 to 21,000 records one list after another).
  const read = async (kind: "query" | "page", most: number) => {
    const [gained, lost] = await Promise.all([
      seenBetween(ctx, holdId, country, args.searchType, kind, "first", newFrom, args.to, most),
      // Lost in the dates: last shown the lost days before a day in them, and not since.
      seenBetween(ctx, holdId, country, args.searchType, kind, "last", lostFrom, lostTo, most),
    ]);
    return { gained, lost };
  };
  const register = { companyWebsiteId: holdId, country, searchType: args.searchType };
  const countsFrom = lostFrom < newFrom ? lostFrom : newFrom;
  // The span before, for What Hakken sees (ask-hakken-every-chart-page-plan-2026-11-03.md, section 6: "the span
  // before's counts"): counted from the register's days alone, where the website was watched for all of it.
  const before = beforeOf(args.from, args.to, args.period);
  const beforeWatched = before.from >= watched;
  const lostBefore = { from: shiftDay(before.from, -lostAfter), to: shiftDay(before.to, -lostAfter) };
  // Read only what the page shows (search-console-new-and-lost-audit-2026-11-19.md, speed): newest first with no search
  // and no place chosen, the table's page and the eye's newest are all it needs, and the total comes from the register's
  // day counts. Ordered by a figure, searched or cut to a place, every keyword read is looked at, as before.
  const order = args.sort ?? "when";
  const newestFirst = order === "when" && (args.direction ?? CHANGE_SORTS.when.first) === "desc" && !args.q?.trim() && !args.band;
  const sample = Math.min(most, NEW_LOST_EYE_NEWEST);
  const enough = newestFirst ? Math.min(most, Math.max(sample, Math.ceil(Math.max(1, args.page)) * Math.max(1, args.rows))) : most;
  // A new keyword's figures are its figures in the dates (other dates read the last 3 months, which hold every keyword
  // shown in them: calendar-periods-plan.md, phase 4). A lost keyword's are what it had before it went: its figures in
  // the website's last 12 months, every one of which came before it went (Anthony, 2026-11-19: it had said 0 and 0).
  const period = periodOf(args.from, args.to, newest, ukDay(), args.period) ?? "last3Months";
  const [keywordsRead, keywordDays, pageDays, nowFigures, lastYear, keywordDaysBefore, pageDaysBefore] = await Promise.all([
    read("query", enough),
    seenDaysBetween(ctx, register, "query", countsFrom, args.to),
    seenDaysBetween(ctx, register, "page", countsFrom, args.to),
    keywordFiguresOf(ctx, holdId, args.searchType, period, country),
    period === "last12Months" ? null : keywordFiguresOf(ctx, holdId, args.searchType, "last12Months", country),
    beforeWatched ? seenDaysBetween(ctx, register, "query", lostBefore.from, before.to) : null,
    beforeWatched ? seenDaysBetween(ctx, register, "page", lostBefore.from, before.to) : null,
  ]);
  // Before the register counted by day (2026-10-04) the lists themselves are counted, so every keyword is read.
  const keywords = keywordDays || enough === most ? keywordsRead : await read("query", most);
  const lostFigures = period === "last12Months" ? nowFigures : (lastYear ?? nowFigures);
  // Pages are only counted on this page: their own lists are read only until the register counts them by day, as it
  // has after each collection since 2026-10-04 (before, every page gained and lost was read to be counted and dropped).
  const pages = pageDays ? { gained: [], lost: [] } : await read("page", most);
  // Looked up: every keyword read when the table is ordered by a figure or cut to a place, else the eye's newest and the
  // table's page. The lists keep each keyword as its token in the build's book (core-data-normalisation-plan.md §5.1):
  // each looked up by its text, the book's records read once however many ask.
  const lookUp = async (figures: typeof nowFigures, keys: string[]) => {
    const names = figures?.book ? new BookNames(ctx, figures.book) : null;
    return new Map<string, string>(names
      ? await Promise.all([...new Set(keys)].map(async (key) => [key, await names.tokenOf("query", key)] as const))
      : []);
  };
  const figuresOf = (figures: typeof nowFigures, tokens: Map<string, string>, key: string) => {
    const at = figures ? figures.rowOf(tokens.get(key) ?? key) : -1;
    return figures && at !== -1 ? { clicks: figures.clicks(at), impressions: figures.impressions(at), positionSum: figures.positionSum(at) } : null;
  };
  // Every one gained and lost in the dates, by the day it was gained or lost, from the register's
  // counts kept after each collection (2026-10-04: the lists above read at most `most` of each).
  // Until the first collection that counts them, the lists themselves.
  const countedBy = (byDay: Map<string, { first: number; last: number }> | null, list: { gained: Seen[]; lost: Seen[] }) => {
    const gained = new Map<string, number>();
    const lost = new Map<string, number>();
    const add = (into: Map<string, number>, day: string, count: number) => into.set(day, (into.get(day) ?? 0) + count);
    if (!byDay) {
      for (const entry of list.gained) add(gained, entry.firstDay, 1);
      for (const entry of list.lost) add(lost, shiftDay(entry.lastDay, lostAfter), 1);
    } else {
      for (const [day, counts] of byDay) {
        if (counts.first > 0 && day >= newFrom && day <= args.to) add(gained, day, counts.first);
        if (counts.last > 0 && day >= lostFrom && day <= lostTo) add(lost, shiftDay(day, lostAfter), counts.last);
      }
    }
    const total = (days: Map<string, number>) => [...days.values()].reduce((sum, count) => sum + count, 0);
    return { gained, lost, newCount: total(gained), lostCount: total(lost) };
  };
  const keywordsBy = countedBy(keywordDays, keywords);

  // A row is found by its day first, and its figures filled in only where it's shown or counted.
  const bare = (entry: Seen, status: "new" | "lost"): Change => ({
    key: entry.key,
    status,
    when: status === "new" ? entry.firstDay : shiftDay(entry.lastDay, lostAfter),
    clicks: 0,
    impressions: 0,
    position: null,
    band: null,
  });
  const sorted = (rows: Change[]) => rows.sort(listOrder(CHANGE_SORTS, order, args.direction, (row) => row.key));
  const wanted = (row: Change) => !args.what || row.status === args.what;
  // Newest first: the page's rows are the newest of what was read, found before a figure is looked up.
  const window = newestFirst && keywordDays
    ? sorted([...keywords.gained.map((entry) => bare(entry, "new")), ...keywords.lost.map((entry) => bare(entry, "lost"))].filter(wanted))
    : null;
  const size = Math.max(1, Math.floor(args.rows) || 1);
  const pageStart = (Math.max(1, Math.floor(args.page) || 1) - 1) * size;
  const onPage = window ? window.slice(pageStart, pageStart + size) : [];
  const keysOf = (entries: Seen[], status: "new" | "lost") => [...entries.map((entry) => entry.key), ...onPage.filter((row) => row.status === status).map((row) => row.key)];
  const [gainedTokens, lostTokens] = await Promise.all([
    lookUp(nowFigures, keysOf(window ? keywords.gained.slice(0, sample) : keywords.gained, "new")),
    lookUp(lostFigures, keysOf(window ? keywords.lost.slice(0, sample) : keywords.lost, "lost")),
  ]);
  const fill = (row: Change): Change => {
    const known = row.status === "new" ? figuresOf(nowFigures, gainedTokens, row.key) : figuresOf(lostFigures, lostTokens, row.key);
    const position = known && known.impressions > 0 ? known.positionSum / known.impressions : null;
    return { ...row, clicks: known?.clicks ?? 0, impressions: known?.impressions ?? 0, position, band: position === null ? null : bandOf(position) };
  };
  const newRow = (entry: Seen) => fill(bare(entry, "new"));
  const lostRow = (entry: Seen) => fill(bare(entry, "lost"));
  const matches = wordStartMatcher(args.q?.trim().toLowerCase());
  // The table lists the newest `most` of each, whichever way it's read.
  const cut = keywordDays
    ? (keywordsBy.newCount > most || keywordsBy.lostCount > most ? most : null)
    : (keywords.gained.length >= most || keywords.lost.length >= most ? most : null);
  const listed: { readonly length: number; slice(start?: number, end?: number): Change[] } = window
    ? {
      length: (args.what === "lost" ? 0 : Math.min(keywordsBy.newCount, most)) + (args.what === "new" ? 0 : Math.min(keywordsBy.lostCount, most)),
      slice: (start, end) => window.slice(start, end).map(fill),
    }
    : sorted([...keywords.gained.map(newRow), ...keywords.lost.map(lostRow)]
      .filter((row) => (!matches || matches(row.key)) && wanted(row) && (!args.band || row.band === args.band)));
  const pagesBy = countedBy(pageDays, pages);
  // The span before's counts, by the same rule from its own days (lost: last shown the lost days before a day in it).
  const countedBefore = (byDay: Map<string, { first: number; last: number }> | null) => {
    if (!byDay) return null;
    let gained = 0;
    let lost = 0;
    for (const [day, counts] of byDay) {
      if (day >= before.from && day <= before.to) gained += counts.first;
      if (day >= lostBefore.from && day <= lostBefore.to) lost += counts.last;
    }
    return { gained, lost };
  };
  const keywordsBefore = countedBefore(keywordDaysBefore);
  const pagesBefore = countedBefore(pageDaysBefore);
  // Where the newest new and lost keywords sit on Google (`NEW_LOST_EYE_NEWEST` of each), for What Hakken sees: the
  // same keywords whatever the table's order, so a click on a heading never changes what the eye is given.
  const bandCounts = (rows: Change[]) => {
    const counts: Record<string, number> = Object.fromEntries(BANDS.map((band) => [band, 0]));
    for (const row of rows) if (row.band) counts[row.band] += 1;
    return counts;
  };

  // The chart: the keywords gained and lost in the dates, in each day, week or month of them
  // (Anthony, 2026-10-04: it had always drawn the last 16 weeks).
  const first = args.from > oldest ? args.from : oldest;
  const periods = new Map<string, { start: string; lastDay: string; gained: number; lost: number }>();
  for (let start = stepStart(first, args.step); start <= args.to; start = shiftDay(stepEnd(start, args.step), 1)) {
    const end = stepEnd(start, args.step);
    periods.set(start, { start, lastDay: end < args.to ? end : args.to, gained: 0, lost: 0 });
  }
  for (const [day, count] of keywordsBy.gained) {
    const period = periods.get(stepStart(day, args.step));
    if (period) period.gained += count;
  }
  for (const [day, count] of keywordsBy.lost) {
    const period = periods.get(stepStart(day, args.step));
    if (period) period.lost += count;
  }

  return {
    ...pageOfList(listed, args.page, args.rows, cut),
    preparing: false,
    notReady: false,
    notKept: false,
    counts: {
      newKeywords: keywordsBy.newCount,
      lostKeywords: keywordsBy.lostCount,
      newPages: pagesBy.newCount,
      lostPages: pagesBy.lostCount,
    },
    countsBefore: keywordsBefore && pagesBefore
      ? { newKeywords: keywordsBefore.gained, lostKeywords: keywordsBefore.lost, newPages: pagesBefore.gained, lostPages: pagesBefore.lost }
      : null,
    bands: { new: bandCounts(keywords.gained.slice(0, sample).map(newRow)), lost: bandCounts(keywords.lost.slice(0, sample).map(lostRow)) },
    periods: [...periods.values()],
    watchedFrom: watched,
  };
}

const spanValidator = v.object({ from: v.string(), to: v.string() });
const figuresValidator = v.union(v.null(), v.object({ clicks: v.number(), impressions: v.number(), ctr: v.number(), position: v.number() }));

const updateValidator = v.object({
  id: v.id("googleUpdates"),
  title: v.string(),
  description: v.string(),
  startedOn: v.string(),
  finishedOn: v.union(v.string(), v.null()),
  url: v.string(),
  /** Still rolling out; or finished, and its days after not all in yet. */
  state: v.union(v.literal("done"), v.literal("rolling"), v.literal("waiting")),
  before: figuresValidator,
  after: figuresValidator,
  /**
   * Volatility (search-console-volatility-plan.md §2.2): the website's score
   * the 14 days before it began → while it rolled out. Missing where those
   * days' scores are not held — older than the 90 days kept as days, or a
   * country asked of Google.
   */
  volatility: v.optional(v.object({ before: v.union(v.number(), v.null()), during: v.union(v.number(), v.null()) })),
  /**
   * The website's figures while it ran, and on the same days of the week before, as the charts' Google updates say them
   * (google-update-lengths-plan-2026-12-19.md): for Ask Hakken and the eye. The page's table keeps its own 14 days either side.
   */
  ran: v.optional(v.union(v.null(), v.object({ days: spanValidator, before: spanValidator, soFar: v.boolean(), during: figuresValidator, sameDaysBefore: figuresValidator }))),
});

export type UpdateWords = { id: Id<"googleUpdates">; title: string; description: string; startedOn: string; finishedOn: string | null; url: string };

/** The dates chosen, cut to the days held: null when they miss them altogether. */
function within(dates: { from: string; to: string }, oldest: string, newest: string): { from: string; to: string } | null {
  const from = dates.from > oldest ? dates.from : oldest;
  const to = dates.to < newest ? dates.to : newest;
  return from <= to ? { from, to } : null;
}

/** Each update kept in Admin → Content → Google updates that began in the days given, in the reader's language: up to `most` (`consoleUpdatesListed`). */
export async function updatesIn(ctx: { db: QueryCtx["db"] }, oldest: string, newest: string, language: string, most: number): Promise<UpdateWords[]> {
  const rows = await ctx.db
    .query("googleUpdates")
    .withIndex("by_started", (q) => q.gte("startedOn", oldest).lte("startedOn", newest))
    // One Google has only announced has not started, so it never answers "is it Google?".
    .filter((q) => q.eq(q.field("comingIn"), undefined))
    .take(most);
  const out: UpdateWords[] = [];
  for (const row of rows) {
    const { title, description } = await updateInLanguage(ctx as unknown as QueryCtx, row, language);
    out.push({ id: row._id, title, description, startedOn: row.startedOn, finishedOn: row.finishedOn ?? null, url: row.url });
  }
  return out;
}

/**
 * Each update's days before it began against the same days after it
 * finished (`consoleUpdateWindowDays`), from the days `between` adds up:
 * before only from `floor`, the first day held; after only once all are in
 * by `newest`.
 */
async function withFigures(
  updates: readonly UpdateWords[],
  floor: string,
  newest: string,
  windowDays: number,
  between: (from: string, to: string) => Promise<Figures | null>,
): Promise<UpdateFigures[]> {
  const out: UpdateFigures[] = [];
  for (const update of updates) {
    const beforeFrom = shiftDay(update.startedOn, -windowDays);
    const before = beforeFrom >= floor ? await between(beforeFrom, shiftDay(update.startedOn, -1)) : null;
    const finished = update.finishedOn;
    const afterTo = finished ? shiftDay(finished, windowDays) : null;
    const state = !finished || !afterTo ? "rolling" as const : afterTo <= newest ? "done" as const : "waiting" as const;
    const after = state === "done" && finished && afterTo ? await between(shiftDay(finished, 1), afterTo) : null;
    out.push({ ...update, state, before, after });
  }
  return out;
}

/**
 * Google updates (drawn as "8 · Google updates"): each update kept in Admin →
 * Content → Google updates that began in the dates chosen and the days held
 * (Anthony, 2026-10-04: the page had shown every update held, whatever the
 * dates), with the website's clicks and average position for the days before
 * it began and the same after it finished (`consoleUpdateWindowDays`) — read
 * from every day held, since those days can fall outside the dates. One still
 * rolling out, or finished less than those days ago, has no after yet.
 *
 * In one country kept ready, from its own days. Any other country is `live`
 * with nothing read: the page asks Google (`searchConsoleLiveUpdates`).
 */
const readUpdatesArgs = { siteId: v.id("companyWebsites"), searchType: searchTypeValidator, language: v.string(), country: v.optional(v.string()), from: v.string(), to: v.string() };

export const searchConsoleUpdates = moduleQuery({
  module: MENU_FEATURES.searchConsole,
  args: readUpdatesArgs,
  returns: v.object({
    from: v.union(v.string(), v.null()),
    to: v.union(v.string(), v.null()),
    updates: v.array(updateValidator),
    /** A country not kept ready: asked of Google instead. */
    live: v.boolean(),
    /** What Hakken sees (search-console-volatility-plan.md §4.2): the newest update in the dates, and what it did. */
    seen: v.optional(seenValidator),
  }),
  handler: async (ctx, args) => await readUpdates(ctx, args),
});

/** Google updates' figures: the one read the screen and Ask Hakken both make (ask-hakken-every-chart-page-plan-2026-11-03.md, section 6). */
export async function readUpdates(ctx: SiteReader, args: ObjectType<typeof readUpdatesArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = site.hold._id;
  const limits = await consoleLimitsOf(ctx, site.hold);
  const connection = await connectionOf(ctx, holdId);
  const scope = await countryScope(ctx, site.hold, connection, args.country);
  if (!connection?.newestDay || !connection.oldestDay) return { from: null, to: null, updates: [], live: false };
  if (scope.read === "LIVE") return { from: null, to: null, updates: [], live: true };
  const country = scope.read === "KEPT" ? scope.country : undefined;
  // The main country's days begin at Google's sixteen-month line once fetched back (phase 9).
  const oldest = scope.read === "KEPT" ? scope.oldestDay : connection.daysFrom ?? connection.oldestDay;
  const newest = scope.read === "KEPT" ? scope.newestDay : connection.newestDay;
  checkedRange(args.from, args.to);
  const shown = within(args, oldest, newest);
  if (!shown) return { from: null, to: null, updates: [], live: false };
  const figured = await withFigures(
    await updatesIn(ctx, shown.from, shown.to, args.language, limits.updatesListed),
    oldest,
    newest,
    limits.updateWindowDays,
    async (from, to) => addUp(await daysOf(ctx, holdId, args.searchType, from, to, country)),
  );
  // Each update's volatility, from the web day scores (search-console-volatility-plan.md §2.2).
  const days = figured.length > 0 ? await dayRowsOf(ctx, holdId, country, shiftDay(newest, 1 - DAYS_READ)) : [];
  const complete = completeDays(days);
  const over = async (span: { from: string; to: string }) => {
    const parts = await siteSpan(ctx, holdId, args.searchType, country, span);
    return parts && parts.impressions > 0 ? { clicks: parts.clicks, impressions: parts.impressions, ctr: parts.clicks / parts.impressions, position: parts.placed / parts.impressions } : null;
  };
  const updates = await Promise.all(figured.map(async (update) => {
    const spans = updateSpans(update, newest);
    const ran = spans && { days: spans.during, before: spans.before, soFar: spans.soFar, during: await over(spans.during), sameDaysBefore: await over(spans.before) };
    return { ...update, volatility: updateVolatility(days, update, newest, complete), ran };
  }));
  return { ...shown, updates, live: false, seen: updatesSees(newestUpdateFacts(updates), newest) };
}

/** What a live Google updates answer needs: the connection, the days held for all countries, and the updates in them. */
export const liveUpdatesTarget = internalQuery({
  args: { companyId: v.id("companies"), siteId: v.id("companyWebsites"), language: v.string(), from: v.string(), to: v.string() },
  returns: v.union(v.null(), v.object({
    connectionId: v.id("searchConsoleConnections"),
    property: v.string(),
    oldest: v.union(v.string(), v.null()),
    newest: v.union(v.string(), v.null()),
    /** The dates chosen, inside the days held: null when none of them are held. */
    shown: v.union(v.null(), v.object({ from: v.string(), to: v.string() })),
    updates: v.array(v.object({
      id: v.id("googleUpdates"), title: v.string(), description: v.string(), startedOn: v.string(), finishedOn: v.union(v.string(), v.null()), url: v.string(),
    })),
    windowDays: v.number(),
  })),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.siteId);
    if (!hold || hold.companyId !== args.companyId || isTrackedHold(hold)) return null;
    const connection = await connectionOf(ctx, hold._id);
    if (!connection || connection.status !== "CONNECTED" || !connection.property) return null;
    // Asked of Google: as far back as Google keeps, once the website is collected (phase 9).
    const oldest = connection.oldestDay ? historyLimitDay(Date.now()) : null;
    const newest = connection.newestDay ?? null;
    const limits = await consoleLimitsOf(ctx, hold);
    const shown = oldest && newest ? within(args, oldest, newest) : null;
    return {
      connectionId: connection._id,
      property: connection.property,
      oldest,
      newest,
      shown,
      updates: shown ? await updatesIn(ctx, shown.from, shown.to, args.language, limits.updatesListed) : [],
      windowDays: limits.updateWindowDays,
    };
  },
});

/** What a live Google updates answer reads, written out: the actions in this file read it through `internal`. */
type LiveUpdatesTarget = {
  connectionId: Id<"searchConsoleConnections">;
  property: string;
  oldest: string | null;
  newest: string | null;
  shown: { from: string; to: string } | null;
  updates: UpdateWords[];
  windowDays: number;
};

type UpdateFigures = UpdateWords & { state: "done" | "rolling" | "waiting"; before: Figures | null; after: Figures | null };


type LiveUpdatesAnswer =
  | { ok: true; from: string | null; to: string | null; updates: UpdateFigures[] }
  | { ok: false; problem: "NOT_CONNECTED" | "GOOGLE_REFUSED" | "GOOGLE_BUSY" };

/**
 * Google updates in one country the website does not keep ready (§16):
 * `searchConsoleUpdates`' answer, the website's days in that country asked of
 * Google in one ask. The updates are those that began in the dates chosen and
 * the days held for all countries; an update's days before are compared only
 * where Google still keeps them, sixteen months.
 */
export const searchConsoleLiveUpdates = moduleAction({
  module: MENU_FEATURES.searchConsole,
  args: { siteId: v.id("companyWebsites"), searchType: searchTypeValidator, language: v.string(), country: v.string(), from: v.string(), to: v.string() },
  returns: v.union(
    v.object({ ok: v.literal(true), from: v.union(v.string(), v.null()), to: v.union(v.string(), v.null()), updates: v.array(updateValidator) }),
    v.object({ ok: v.literal(false), problem: v.union(v.literal("NOT_CONNECTED"), v.literal("GOOGLE_REFUSED"), v.literal("GOOGLE_BUSY")) }),
  ),
  handler: async (ctx, args): Promise<LiveUpdatesAnswer> => {
    checkedCountry(args.country);
    const companyId = getActiveCompanyId(ctx.user);
    if (!companyId) throw appError("NOT_FOUND", "That website is not one your company holds.");
    checkedRange(args.from, args.to);
    const target: LiveUpdatesTarget | null = await ctx.runQuery(internal.searchConsoleChanges.liveUpdatesTarget, {
      companyId,
      siteId: args.siteId,
      language: args.language,
      from: args.from,
      to: args.to,
    });
    if (!target) return { ok: false as const, problem: "NOT_CONNECTED" as const };
    const { oldest, newest, shown } = target;
    if (!oldest || !newest || !shown) return { ok: true as const, from: null, to: null, updates: [] };
    const limit = historyLimitDay(Date.now());
    const floor = oldest > limit ? oldest : limit;
    let days: Array<{ day: string; clicks: number; impressions: number; position: number }> = [];
    if (target.updates.length > 0 && floor <= newest) {
      const answer = await askLive(ctx, target, {
        startDate: floor,
        endDate: newest,
        type: args.searchType,
        dimensions: ["date"],
        dimensionFilterGroups: [{ filters: countryFilters(args.country) }],
      });
      if (!answer.ok) return answer;
      days = answer.rows.map((row) => ({ day: row.keys[0] ?? "", clicks: row.clicks, impressions: row.impressions, position: row.position }));
    }
    const updates = await withFigures(target.updates, floor, newest, target.windowDays, async (from, to) => addUp(days.filter((day) => day.day >= from && day.day <= to)));
    return { ok: true as const, ...shown, updates };
  },
});

/**
 * The website's brand words — the brand names and misspellings in its
 * Profile — for Brand and non-brand, and, for the platform's team, the way
 * to that Profile to change them. A company's own users see the words only
 * (search-console-plan.md §13.3, "Brand words").
 */
export const searchConsoleBrandWords = moduleQuery({
  module: MENU_FEATURES.searchConsole,
  args: { siteId: v.id("companyWebsites") },
  returns: v.object({ names: v.array(v.string()), profileHref: v.union(v.string(), v.null()) }),
  handler: async (ctx, args) => {
    const { site, names } = await readBrandWords(ctx, args);
    const team = ctx.user.role === "SUPER_ADMIN";
    return { names, profileHref: team ? `/admin/companies/${site.hold.companyId}/websites/site/${site.hold._id}/profile` : null };
  },
});

/** The website's brand words: Brand and non-brand's read, and a chat app's (`chatAppEyes/searchConsole.ts`). */
export async function readBrandWords(ctx: SiteReader, args: { siteId: Id<"companyWebsites"> }) {
  const site = await requireMySite(ctx, args.siteId);
  return { site, names: (await holdBrandNames(ctx, site.hold._id)).map((brand) => brand.name) };
}

/**
 * Click rate by position (drawn as "15 · Click rate by position"): how often
 * people clicked the website at each of Google's whole positions, 1 to the website's limit (`consoleCurvePositions`),
 * over a ready-made period's keywords — all countries', or one country's
 * kept ready. Other dates, and any other country, are `live`: worked out on
 * the page from Google's answer (`searchConsoleLiveList`), by the same rule.
 */
const readCurveArgs = { siteId: v.id("companyWebsites"), searchType: searchTypeValidator, from: v.string(), to: v.string(), country: v.optional(v.string()) };

export const searchConsoleCurve = moduleQuery({
  module: MENU_FEATURES.searchConsole,
  args: readCurveArgs,
  returns: v.object({
    live: v.boolean(),
    preparing: v.boolean(),
    points: v.array(v.object({ position: v.number(), keywords: v.number(), impressions: v.number(), clicks: v.number(), ctr: v.number() })),
    /** The same curve over the span before, where it is kept: for What Hakken sees (ask-hakken-every-chart-page-plan-2026-11-03.md, section 6). */
    before: v.optional(v.union(v.null(), v.array(v.object({ position: v.number(), keywords: v.number(), impressions: v.number(), clicks: v.number(), ctr: v.number() })))),
    /**
     * The same on mobile and on desktop, kept as the periods are built (20 November 2026, search-console-breakdowns-plan-
     * 2026-11-20.md): null where they aren't kept yet, and the screen asks Google (`searchConsoleLiveDeviceCurve`).
     */
    devices: v.optional(v.union(v.null(), devicesValidator)),
  }),
  handler: async (ctx, args) => await readCurve(ctx, args),
});

/** Click rate by position's figures: the one read the screen and Ask Hakken both make (ask-hakken-every-chart-page-plan-2026-11-03.md, section 6). */
export async function readCurve(ctx: SiteReader, args: ObjectType<typeof readCurveArgs>) {
  checkedRange(args.from, args.to);
  const site = await requireMySite(ctx, args.siteId);
  const limits = await consoleLimitsOf(ctx, site.hold);
  checkedLongest(args.from, args.to, limits);
  const connection = await connectionOf(ctx, site.hold._id);
  const scope = await countryScope(ctx, site.hold, connection, args.country);
  const period = scope.read === "LIVE" ? null : periodOf(args.from, args.to, scope.read === "KEPT" ? scope.newestDay : connection?.newestDay);
  if (!period) return { live: Boolean(connection?.newestDay), preparing: false, points: [] };
  const kept = scope.read === "KEPT" ? scope.country : undefined;
  const [[keywords, earlier], [mobile, desktop]] = await Promise.all([
    Promise.all([
      keywordFiguresOf(ctx, site.hold._id, args.searchType, period, kept),
      keywordFiguresOf(ctx, site.hold._id, args.searchType, period, kept, "BEFORE"),
    ]),
    Promise.all(DEVICE_CURVES.map(([list]) => readPeriod(ctx, site.hold._id, args.searchType, list, period, "NOW", kept))),
  ]);
  if (!keywords) return { live: false, preparing: true, points: [] };
  // A keyword at a time, never a row object for each (step 4b).
  return {
    live: false,
    preparing: false,
    points: ctrCurve(curveRows(keywords), limits.curvePositions),
    before: earlier ? ctrCurve(curveRows(earlier), limits.curvePositions) : null,
    devices: mobile && desktop && (mobile.rows.length > 0 || desktop.rows.length > 0)
      ? { mobile: curveOfRows(mobile.rows), desktop: curveOfRows(desktop.rows), cut: (mobile.shown ?? 0) >= DEVICE_PAIRS_CUT || (desktop.shown ?? 0) >= DEVICE_PAIRS_CUT ? DEVICE_PAIRS_CUT : null }
      : null,
  };
}
