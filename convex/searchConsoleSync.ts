import { v } from "convex/values";
import { clearUpdateTotals } from "./searchConsoleUpdatePages";
import { MENU_FEATURES } from "./utils/coreModules";
import { companyHasFeature } from "./utils/featureSwitchReads";
import { internalMutation, internalQuery, type ActionCtx, type MutationCtx, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { accessTokenFor, siteRunGoing, type ConnectionProblem } from "./searchConsoleConnect";
import { noteHoldPagesChanged } from "./holdPages";
import { EVERY_COUNTRY_LISTS, GOOGLE_DIMENSIONS, LISTS_OF, queryAnalytics, type AnalyticsRow, type GoogleFailure } from "./searchConsoleApi";
import {
  COLLECTED_SEARCH_TYPES,
  listValidator,
  searchTypeValidator,
  type SearchConsoleList,
  type SearchType,
} from "./searchConsoleSchema";
import { daysNewestFirst, shiftDay } from "./searchConsoleDays";
import { isTrackedHold } from "./utils/websitePairing";
import { fromGoogle, pack, packedColumns, type Packed } from "./utils/searchConsolePacks";
import { linesHeldFrom, slotParts } from "./searchConsoleRollups";
import { listsDue, listsSettled, recentWindow, withMissingLines } from "./searchConsoleRunDays";
import { encodePagesFromAction } from "./holdPageRefs";
import { deleteBooks, keywordPlaces } from "./searchConsoleKeywordBooks";
import { deletePeriodBooks } from "./searchConsolePeriodBooks";
import { countriesKeptReady, heldFor, mainConsoleCountry, stillKeptReady, withHeld, type HeldRange } from "./searchConsoleCountries";
import { NOTHING_HELD } from "./searchConsoleMainCountry";
import { noteRegister } from "./searchConsoleSeenDays";
import { clearPageChecks } from "./searchConsolePageChecks";
import { keepTrackedDays } from "./searchConsoleTrackedDays";

/**
 * Collecting a connected site's Search Console figures, and keeping them as
 * the screens read them (docs/plans/active/search-console-plan.md §14).
 *
 * **Started only by the Search Console Collector** (§12): each website's own
 * run (`searchConsoleAgentRun.ts`) runs the steps here — its nightly run, or
 * the first collection started on connecting (search-console-first-
 * collection-plan.md, SF1). Nothing is collected on a hidden job.
 *
 * **What a run fetches**: the days since the newest held and the last four
 * again — Google's figures settle over two to three days — so a day is
 * replaced until it is final. A website with no days held yet gets its last
 * 90 days, a week a step (§14.3, item 7); its day totals before them come
 * from the run's last stage (`searchConsoleHistoryFill.ts`).
 *
 * **Three asks a day for each kind of result** (§14.3, item 1): the totals by
 * date; each search with the page it brought people to (a pair); each page —
 * plus countries, devices and kinds of search appearance. A search's own
 * totals are added up from its pairs, never asked apart. A page is asked
 * apart because Google folds the rare searches it hides into a page's
 * totals — only when no country is named, so the pages are every
 * country's (`EVERY_COUNTRY_LISTS`, 2026-11-17).
 *
 * **Kept packed** (§14.3, item 2): one record per website, kind of result,
 * list and day, in parts of 2,000 rows (`utils/searchConsolePacks.ts`). Days
 * past 90 roll into their week, weeks past 12 months into their month
 * (`searchConsoleRollups.ts`); the website's totals by day stay as days.
 *
 * **Each country kept ready** (§16) is collected the same way after all
 * countries, in the same run: the same asks with Google's country filter,
 * no country list inside a country, filed with `country` set. Its held days
 * are kept on the connection (`countriesHeld`), so a country new to the list
 * gets the same 90 days a newly connected website does.
 *
 * Every write names the connection and the property it was fetched for, and
 * is dropped if either changed while the step ran: two properties' figures
 * are never mixed, and a disconnected site's figures stop where they were.
 */

/** Days in one step of a collection. */
const DAYS_PER_STEP = 7;

/** A step stops starting new days after this, and hands the rest to the next step. */
export const STEP_BUDGET_MS = 4 * 60 * 1000;

/** Asks to Google at once for one site; its limit is 1,200 a minute a site. */
const PARALLEL_ASKS = 4;

/** Waits before asking a busy Google again, within a step. */
const BUSY_WAITS_MS = [2_000, 8_000];

/** Kept or ready-made parts cleared per mutation: each can be most of a megabyte. */
const PURGE_BATCH = 5;
const PURGE_ROWS = 500;

/** Keyword and period book records cleared per mutation: a keyword book's record is up to 4,000 keywords. */
const BOOKS_PER_PURGE = 20;

/** Keys noted as seen per mutation. */
export const SEEN_CHUNK = 100;

const kindValidator = v.union(v.literal("DAILY"), v.literal("HISTORY"));
const figuresValidator = { clicks: v.number(), impressions: v.number(), ctr: v.number(), position: v.number() };

type Figures = { clicks: number; impressions: number; ctr: number; position: number };

/** Whether Google's totals for a day are the ones already held: its lists then need no fetching again. */
export function sameTotals(held: Figures | undefined, now: Figures | undefined): boolean {
  if (!held || !now) return false;
  return held.clicks === now.clicks && held.impressions === now.impressions && Math.abs(held.position - now.position) < 0.005;
}

const figuresOf = (row: AnalyticsRow): Figures => ({
  clicks: row.clicks,
  impressions: row.impressions,
  ctr: row.ctr,
  position: row.position,
});

const laterDay = (left: string, right: string) => (left > right ? left : right);

const packedValidator = {
  // A `pair` line's keywords as places in its month's book, packed (`searchConsoleKeywordBooks.ts`).
  keys: v.union(v.array(v.string()), v.string()),
  pages: v.optional(v.array(v.string())),
  clicks: v.array(v.number()),
  impressions: v.array(v.number()),
  positionSums: v.array(v.number()),
};

// ---------------------------------------------------------------------------
// What a run fetches
// ---------------------------------------------------------------------------

/** Connections read per page when listing every connected website. */
const CONNECTIONS_PER_READ = 500;

/**
 * What the Search Console Collector's run collects (§12): every connected
 * website, with its recent days — the one longest since it was collected
 * first, so one a run did not reach goes first in the next — and each
 * country it keeps ready (§16), from that country's own held days: a country
 * new to the list holds none, so it goes back the whole 90 days.
 */
export const agentCollections = internalQuery({
  args: {},
  returns: v.array(v.object({
    connectionId: v.id("searchConsoleConnections"),
    companyId: v.id("companies"),
    host: v.string(),
    property: v.string(),
    from: v.string(),
    top: v.string(),
    /** The main home country, what is held without a country is of (`mainConsoleCountry`). */
    main: v.string(),
    countries: v.array(v.object({ code: v.string(), from: v.string() })),
  })),
  handler: async (ctx) => {
    // One row per owned website at most: every connected one, a page at a time.
    const connected: Doc<"searchConsoleConnections">[] = [];
    for (let after = 0; ;) {
      const page = await ctx.db
        .query("searchConsoleConnections")
        .withIndex("by_status", (q) => q.eq("status", "CONNECTED").gt("_creationTime", after))
        .take(CONNECTIONS_PER_READ);
      connected.push(...page);
      if (page.length < CONNECTIONS_PER_READ) break;
      after = page[page.length - 1]._creationTime;
    }
    const now = Date.now();
    const out = [];
    for (const connection of connected.sort((left, right) => (left.lastCollectedAt ?? 0) - (right.lastCollectedAt ?? 0))) {
      // A website whose own run is still going — its first collection, started on connecting — is left to it
      // (search-console-first-collection-plan.md, SF1), so nothing is fetched twice.
      if (await siteRunGoing(ctx, connection)) continue;
      const site = await collectionOf(ctx, connection, now);
      if (site) out.push(site);
    }
    return out;
  },
});

/** A website's collection as its run takes it: its recent days, its main country, and each country kept ready from its own held days; null while it can't be collected. */
export async function collectionOf(ctx: { db: QueryCtx["db"] }, connection: Doc<"searchConsoleConnections">, now: number) {
  // Switched off on the website's Schedules page: kept, not collected (website-schedules-plan.md, WS4).
  if (connection.status !== "CONNECTED" || !connection.property || connection.clearing || connection.switchedOff) return null;
  // Search Console switched off for this company, for everyone or for it alone: nothing new is fetched, and the
  // figures so far stay (features-switches-plan-2026-11-21.md, FS8). The daily run and a first collection both ask here.
  if (!(await companyHasFeature(ctx, connection.companyId, MENU_FEATURES.searchConsole))) return null;
  const website = await ctx.db.get(connection.websiteId);
  const hold = await ctx.db.get(connection.companyWebsiteId);
  const kept = hold ? await countriesKeptReady(ctx, hold) : [];
  return {
    connectionId: connection._id,
    companyId: connection.companyId,
    host: website?.displayHost ?? website?.host ?? connection.property,
    property: connection.property,
    ...(await withMissingLines(ctx, connection.companyWebsiteId, undefined, connection.newestDay, recentWindow(connection.newestDay, now, connection.oldestDay), now)),
    main: hold ? mainConsoleCountry(hold) : "gbr",
    countries: await Promise.all(kept.map(async (code) => {
      const held = heldFor(connection, code);
      return { code, from: (await withMissingLines(ctx, connection.companyWebsiteId, code, held?.newestDay, recentWindow(held?.newestDay, now, held?.oldestDay), now)).from };
    })),
  };
}


// ---------------------------------------------------------------------------
// One step
// ---------------------------------------------------------------------------

/**
 * Where a collection stands: the connection, and the days held — all
 * countries', or one country's when one is named. `kept` is false once that
 * country is no longer kept ready; `countries` are the countries kept ready
 * with days held, the ones a settle adds up after all countries.
 */
export const stepState = internalQuery({
  args: { connectionId: v.id("searchConsoleConnections"), country: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection) return null;
    const hold = await ctx.db.get(connection.companyWebsiteId);
    const kept = hold ? await countriesKeptReady(ctx, hold) : [];
    const held = args.country === undefined
      ? { newestDay: connection.newestDay, oldestDay: connection.oldestDay }
      : heldFor(connection, args.country);
    return {
      status: connection.status,
      property: connection.property ?? null,
      clearing: connection.clearing === true,
      /** Switched off on the website's Schedules page: kept, not collected (website-schedules-plan.md, WS4). */
      switchedOff: connection.switchedOff === true,
      companyWebsiteId: connection.companyWebsiteId,
      owned: hold !== null && !isTrackedHold(hold),
      oldestDay: held?.oldestDay ?? null,
      newestDay: held?.newestDay ?? null,
      kept: args.country === undefined || kept.includes(args.country),
      countries: kept.filter((code) => heldFor(connection, code) !== null),
      /** The country the figures held without a country are of (`mainConsoleCountry`); none before the first collection since 2026-10-06. */
      mainCountry: connection.mainCountry ?? null,
      /** Where the day lines begin (`linesHeldFrom`): a day before it has its totals held but not its lists, so they are fetched. */
      linesFrom: await linesHeldFrom(ctx.db, connection.companyWebsiteId, args.country),
    };
  },
});

export type Session = {
  ctx: ActionCtx;
  connectionId: Id<"searchConsoleConnections">;
  accessToken: string;
  /** Set when renewing the token failed; the problem is already noted on the connection. */
  stopped: ConnectionProblem | null;
};

/**
 * Ask Google, renewing the token once if it has just expired and waiting a
 * little when Google is busy, before giving the failure back.
 */
export async function ask<T extends { ok: true }>(
  session: Session,
  call: (accessToken: string) => Promise<T | GoogleFailure>,
): Promise<T | GoogleFailure> {
  let renewed = false;
  for (let wait = 0; ; ) {
    const answer = await call(session.accessToken);
    if (answer.ok) return answer;
    if (answer.reason === "EXPIRED" && !renewed) {
      renewed = true;
      const token = await accessTokenFor(session.ctx, session.connectionId, true);
      if (!token.ok) {
        session.stopped = token.problem;
        return answer;
      }
      session.accessToken = token.accessToken;
      continue;
    }
    if ((answer.reason === "BUSY" || answer.reason === "UNREACHABLE") && wait < BUSY_WAITS_MS.length) {
      await new Promise((resolve) => setTimeout(resolve, BUSY_WAITS_MS[wait]));
      wait += 1;
      continue;
    }
    return answer;
  }
}

/** Run each item, a few at a time. */
async function inTurns<T>(items: readonly T[], width: number, run: (item: T) => Promise<void>) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
    while (next < items.length) {
      const item = items[next];
      next += 1;
      await run(item);
    }
  }));
}

type StepArgs = {
  connectionId: Id<"searchConsoleConnections">;
  property: string;
  /** The oldest day this collection goes back to. */
  from: string;
  /** The newest day of the whole collection: what the held days reach once it is done. */
  top: string;
  /** The newest day of this step. */
  to: string;
  /** One country kept ready (§16), asked with Google's country filter; missing for all countries. */
  country?: string;
};

/**
 * How a step ended. `DONE`: the collection reached its oldest day. `MORE`:
 * days are left, from `nextTo` down — the step covers a week at most, and
 * stops starting days at its time budget. `BUSY`: Google or the sign-in was
 * too busy. `NO_ACCESS`: the account can no longer read the property.
 * `STOPPED`: the sign-in failed, or Google answered with an error. `SKIPPED`:
 * the connection changed before the step began. `NOT_OWNED`: the website is
 * no longer the company's own. `NOT_KEPT`: the country the step was for is
 * no longer kept ready, so the run goes on without it. The connection
 * carries any problem already.
 */
export type StepOutcome = {
  ended: "DONE" | "MORE" | "BUSY" | "NO_ACCESS" | "STOPPED" | "SKIPPED" | "NOT_OWNED" | "NOT_KEPT";
  fromDay: string;
  toDay: string;
  processedFrom: string | null;
  nextTo: string;
  requests: number;
  rows: number;
  refused: string[];
  error: string | null;
};

/**
 * One step: up to a week of days, newest first — each kind of result's
 * totals for the step's days, then, day by day, each list of each kind that
 * had impressions, kept as one record a day. Every ask carries Google's
 * country filter: the main home country's, held without a country, or a
 * country kept ready beside it — but the pages, asked of every country, and
 * the main country's list of every country's totals, asked of Google
 * unfiltered (`EVERY_COUNTRY_LISTS`).
 * Says how it ended; the Collector's run goes on from there
 * (`searchConsoleAgentRun.ts`).
 */
export async function runStep(
  ctx: ActionCtx,
  args: StepArgs,
  budgetMs: number,
  /** The second try after the platform stopped a step (collection-reliability-plan.md, RR1): a day, an ask at a time. */
  how: { days?: number; parallel?: number } = {},
): Promise<StepOutcome> {
  const stepFrom = laterDay(args.from, shiftDay(args.to, -((how.days ?? DAYS_PER_STEP) - 1)));
  const ended = (end: StepOutcome["ended"]): StepOutcome =>
    ({ ended: end, fromDay: stepFrom, toDay: args.to, processedFrom: null, nextTo: args.to, requests: 0, rows: 0, refused: [], error: null });
  const country = args.country === undefined ? {} : { country: args.country };
  const state = await ctx.runQuery(internal.searchConsoleSync.stepState, { connectionId: args.connectionId, ...country });
  if (!state || state.status !== "CONNECTED" || state.property !== args.property || state.clearing) return ended("SKIPPED");
  if (!state.owned) {
    await ctx.runMutation(internal.searchConsoleConnect.noteProblem, { connectionId: args.connectionId, problem: "NOT_OWNED" });
    return ended("NOT_OWNED");
  }
  if (!state.kept) return ended("NOT_KEPT");
  // Every ask is of a home country: the one named, or the main one, held without a country (`mainConsoleCountry`).
  const asked = args.country ?? state.mainCountry;
  if (asked === null) return ended("SKIPPED");

  const startedAt = Date.now();
  const runId = await ctx.runMutation(internal.searchConsoleSync.startRun, {
    connectionId: args.connectionId,
    companyWebsiteId: state.companyWebsiteId,
    kind: "DAILY",
    fromDay: stepFrom,
    toDay: args.to,
    startedAt,
  });
  const finish = async (processedFrom: string | null, error: string | null, counts: { requests: number; rows: number; refused: string[] }) =>
    await ctx.runMutation(internal.searchConsoleSync.finishStep, {
      connectionId: args.connectionId,
      property: args.property,
      ...country,
      runId,
      top: args.top,
      processedFrom,
      reachedFrom: processedFrom === args.from,
      error,
      ...counts,
    });

  const token = await accessTokenFor(ctx, args.connectionId);
  if (!token.ok) {
    await finish(null, token.problem, { requests: 0, rows: 0, refused: [] });
    return { ...ended(token.problem === "GOOGLE_BUSY" ? "BUSY" : "STOPPED"), error: token.problem };
  }
  const session: Session = { ctx, connectionId: args.connectionId, accessToken: token.accessToken, stopped: null };
  const counts = { requests: 0, rows: 0, refused: [] as string[] };
  const where = {
    connectionId: args.connectionId,
    property: args.property,
    companyWebsiteId: state.companyWebsiteId,
    ...country,
  };
  // A day held, lists and all: its totals held, and inside the lines (a day before them had its lists cleared while days
  // were kept 60, and is fetched again in full).
  const held = (day: string) => state.oldestDay !== null && state.newestDay !== null && day >= state.oldestDay && day <= state.newestDay
    && state.linesFrom !== null && day >= state.linesFrom;
  // A home country's figures: every ask filtered to it — but the lists asked of every country
  // (`EVERY_COUNTRY_LISTS`): the main country's list of every country's totals, kept whole so Countries
  // and devices shows where the traffic comes from (search-console-home-countries-plan.md, decision 4),
  // and the pages, as Google leaves the searches it keeps private out of a page's figures in one
  // country (2026-11-17). A country kept beside the main one has no country list; its pages are the same
  // every country's pages.
  const countryFilter = { dimensionFilterGroups: [{ filters: [{ dimension: "country", operator: "equals", expression: asked }] }] };
  const filterFor = (list: SearchConsoleList | "date") => (list !== "date" && EVERY_COUNTRY_LISTS.has(list) ? {} : countryFilter);
  const listsOf = (type: SearchType) => LISTS_OF[type].filter((list) => args.country === undefined || list !== "country");
  let failure: GoogleFailure | null = null;

  // Each kind of result's totals, a row a day: one ask covers the step.
  const totals = new Map<SearchType, Map<string, Figures>>();
  for (const type of COLLECTED_SEARCH_TYPES) {
    const answer = await ask(session, (accessToken) => queryAnalytics(accessToken, args.property, {
      startDate: stepFrom,
      endDate: args.to,
      type,
      dimensions: ["date"],
      ...filterFor("date"),
    }));
    if (!answer.ok) {
      if (answer.reason === "REFUSED") {
        counts.refused.push(`${type}/date`);
        continue;
      }
      failure = answer;
      break;
    }
    counts.requests += answer.requests;
    totals.set(type, new Map(answer.rows.map((row) => [row.keys[0], figuresOf(row)])));
  }

  // Searches and pages seen in the step, for each kind of result: noted once for the step, not once a day.
  type Seen = Record<"query" | "page", Map<string, { first: string; last: string }>>;
  const seen = new Map<SearchType, Seen>();
  const see = (type: SearchType, kind: "query" | "page", key: string, day: string) => {
    // New and lost is kept for web search, in each home country (search-console-home-countries-plan.md).
    if (type !== "web") return;
    const lists = seen.get(type) ?? { query: new Map(), page: new Map() };
    seen.set(type, lists);
    const was = lists[kind].get(key);
    if (!was) lists[kind].set(key, { first: day, last: day });
    else {
      if (day < was.first) was.first = day;
      if (day > was.last) was.last = day;
    }
  };

  // The totals already held for the step's days, to fetch again only the days Google has changed — and the days whose
  // lists were fetched before Google had finished them (`listsDue`, data audit 16 December 2026).
  const heldTotals = new Map<string, Figures & { namedClicks?: number; listsAt?: number }>();
  for (const held of await ctx.runQuery(internal.searchConsoleSync.heldDayTotals, { companyWebsiteId: state.companyWebsiteId, ...country, from: stepFrom, to: args.to })) {
    heldTotals.set(`${held.searchType}|${held.day}`, held);
  }
  let processedFrom: string | null = null;
  for (const day of failure || session.stopped ? [] : daysNewestFirst(stepFrom, args.to)) {
    if (Date.now() - startedAt > budgetMs) break;
    const fetchedAt = Date.now();
    const again = held(day);
    const named = new Map<SearchType, number>();
    const asks: { type: SearchType; list: SearchConsoleList; shown: boolean }[] = [];
    // The kinds whose lists this pass fetches whole (none refused): their day notes the time (`listsAt`).
    const listed = new Set<SearchType>();
    for (const [type, byDay] of totals) {
      const shown = (byDay.get(day)?.impressions ?? 0) > 0;
      // A day fetched again drops what it no longer has, even when the kind now has nothing.
      if (!shown && !again) continue;
      // A day held whose totals Google has not changed keeps its lists: nothing to fetch again (store less round two, 3).
      // Unless they were fetched before Google had finished them and it has now: Google settles a day's totals before its
      // lists, so the totals alone never told (data audit, 16 December 2026).
      const kept = heldTotals.get(`${type}|${day}`);
      if (again && sameTotals(kept, byDay.get(day)) && !listsDue(day, kept?.listsAt, fetchedAt)) {
        if (kept?.namedClicks !== undefined) named.set(type, kept.namedClicks);
        continue;
      }
      listed.add(type);
      for (const list of listsOf(type)) asks.push({ type, list, shown });
    }
    await inTurns(asks, how.parallel ?? PARALLEL_ASKS, async ({ type, list, shown }) => {
      if (failure || session.stopped) return;
      let parts: Packed[] = pack([], list === "pair");
      if (shown) {
        const answer = await ask(session, (accessToken) => queryAnalytics(accessToken, args.property, {
          startDate: day,
          endDate: day,
          type,
          dimensions: [...GOOGLE_DIMENSIONS[list]],
          ...filterFor(list),
        }));
        if (!answer.ok) {
          if (answer.reason === "REFUSED") counts.refused.push(`${type}/${list}`);
          else failure = answer;
          listed.delete(type);
          return;
        }
        counts.requests += answer.requests;
        counts.rows += answer.rows.length;
        // Every search's lines kept, whatever its figures (Anthony, 18 November 2026; `searchConsoleKeep.ts`).
        const rows = fromGoogle(answer.rows, list === "pair");
        if (list === "pair") named.set(type, rows.reduce((sum, row) => sum + row.clicks, 0));
        // New and lost's register from the country's own search-and-page lines, its searches and its pages: never from
        // the page list, which is every country's since 2026-11-17 (`EVERY_COUNTRY_LISTS`), so a page shown only abroad
        // read as new in the United Kingdom (search-console-new-and-lost-audit-2026-11-19.md). Only once Google has
        // finished the day (`listsSettled`, Anthony's "A", 17 December 2026): its first lists hold searches it drops.
        if (list === "pair" && listsSettled(day, fetchedAt)) {
          for (const row of rows) {
            see(type, "query", row.key, day);
            if (row.page) see(type, "page", row.page, day);
          }
        }
        parts = pack(rows, list === "pair");
      }
      for (const [index, part] of parts.entries()) {
        // Page addresses as references, from the website's page list read once a step (`holdPageRefs.ts`).
        // A search alone (`query`) keeps its keyword as a place in the same month's book as the pairs.
        const keys = list === "page" ? await encodePagesFromAction(ctx, state.companyWebsiteId, part.keys)
          : list === "pair" || list === "query" ? await keywordPlaces(ctx, state.companyWebsiteId, args.country, day, part.keys) : part.keys;
        const pages = part.pages ? await encodePagesFromAction(ctx, state.companyWebsiteId, part.pages) : undefined;
        await ctx.runMutation(internal.searchConsoleSync.writeList, {
          ...where,
          searchType: type,
          list,
          day,
          part: index,
          fetchedAt,
          ...part,
          keys,
          ...(pages ? { pages } : {}),
        });
      }
    });
    if (failure || session.stopped) break;
    await ctx.runMutation(internal.searchConsoleSync.writeDayTotals, {
      ...where,
      day,
      fetchedAt,
      types: [...totals.keys()],
      listed: [...listed],
      totals: [...totals].flatMap(([type, byDay]) => {
        const figures = byDay.get(day);
        const namedClicks = named.get(type);
        return figures ? [{ searchType: type, ...figures, ...(namedClicks === undefined ? {} : { namedClicks }) }] : [];
      }),
    });
    processedFrom = day;
  }

  for (const [searchType, lists] of seen) {
    for (const kind of ["query", "page"] as const) {
      const entries = [...lists[kind]].map(([key, days]) => ({ key, ...days }));
      for (let start = 0; start < entries.length; start += SEEN_CHUNK) {
        await ctx.runMutation(internal.searchConsoleSync.noteSeen, {
          ...where,
          searchType,
          kind,
          entries: entries.slice(start, start + SEEN_CHUNK),
        });
      }
    }
  }

  const stoppedBy: GoogleFailure | null = failure;
  const error = session.stopped ?? (stoppedBy ? `${stoppedBy.reason} ${stoppedBy.status}: ${stoppedBy.detail}` : null);
  // The main country's days all in: each tracked page's days for them, on its tracked record (`searchConsoleTrackedDays.ts`).
  if (error === null && args.country === undefined && processedFrom === args.from) await keepTrackedDays(ctx, where, { from: args.from, to: args.top }, counts, { session, ask, atOnce: PARALLEL_ASKS });
  await finish(processedFrom, error, counts);
  const outcome = { fromDay: stepFrom, toDay: args.to, processedFrom, ...counts, error };
  const nextTo = processedFrom === null ? args.to : shiftDay(processedFrom, -1);

  if (stoppedBy?.reason === "ACCESS") {
    await ctx.runMutation(internal.searchConsoleConnect.noteProblem, { connectionId: args.connectionId, problem: "NO_ACCESS" });
    return { ...outcome, ended: "NO_ACCESS", nextTo };
  }
  const busy = session.stopped === "GOOGLE_BUSY" || stoppedBy?.reason === "BUSY" || stoppedBy?.reason === "UNREACHABLE";
  if (busy) {
    await ctx.runMutation(internal.searchConsoleConnect.noteProblem, { connectionId: args.connectionId, problem: "GOOGLE_BUSY" });
    return { ...outcome, ended: "BUSY", nextTo };
  }
  if (session.stopped || stoppedBy) return { ...outcome, ended: "STOPPED", nextTo };
  return { ...outcome, ended: nextTo >= args.from ? "MORE" : "DONE", nextTo };
}

// ---------------------------------------------------------------------------
// Writing
// ---------------------------------------------------------------------------

const whereArgs = {
  connectionId: v.id("searchConsoleConnections"),
  property: v.string(),
  companyWebsiteId: v.id("companyWebsites"),
  /** One country kept ready (§16); missing for all countries. */
  country: v.optional(v.string()),
};

/**
 * Whether a write still belongs: the connection is there, on the property it
 * was fetched for — and, for one country, that country is still kept ready,
 * so a country taken off while a step ran is not filed again behind its
 * clearing.
 */
async function stillCollecting(
  ctx: { db: MutationCtx["db"] },
  connectionId: Id<"searchConsoleConnections">,
  property: string,
  country?: string,
) {
  const connection = await ctx.db.get(connectionId);
  if (connection === null || connection.property !== property || connection.clearing === true || connection.status !== "CONNECTED" || connection.switchedOff) return false;
  return await stillKeptReady(ctx, connection.companyWebsiteId, country);
}

/** A field set only for one country: all countries' records carry none. */
const countryField = (country: string | undefined) => (country === undefined ? {} : { country });

export const startRun = internalMutation({
  args: {
    connectionId: v.id("searchConsoleConnections"),
    companyWebsiteId: v.id("companyWebsites"),
    kind: kindValidator,
    fromDay: v.string(),
    toDay: v.string(),
    startedAt: v.number(),
  },
  returns: v.id("searchConsoleRuns"),
  handler: async (ctx, args) => await ctx.db.insert("searchConsoleRuns", { ...args, requests: 0, rows: 0 }),
});

/**
 * A step's end: its run finished, and the days it brought joined to the days
 * held when they meet them — all countries', or the one country's. A
 * collection works newest first without gaps, so the days it has done so far
 * are always one run of days down from its top.
 */
export const finishStep = internalMutation({
  args: {
    connectionId: v.id("searchConsoleConnections"),
    property: v.string(),
    country: v.optional(v.string()),
    runId: v.id("searchConsoleRuns"),
    top: v.string(),
    processedFrom: v.union(v.string(), v.null()),
    /** The step reached the oldest day its collection goes back to. */
    reachedFrom: v.optional(v.boolean()),
    error: v.union(v.string(), v.null()),
    requests: v.number(),
    rows: v.number(),
    refused: v.array(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const now = Date.now();
    await ctx.db.patch(args.runId, {
      finishedAt: now,
      requests: args.requests,
      rows: args.rows,
      ...(args.refused.length > 0 ? { refused: args.refused } : {}),
      ...(args.error ? { error: args.error } : {}),
    });
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.property !== args.property || connection.clearing) return null;
    const patch: Partial<typeof connection> = { lastCollectedAt: now, updatedAt: now };
    if (!args.error) {
      patch.problem = undefined;
      patch.problemAt = undefined;
    }
    if (args.processedFrom !== null) {
      const was = args.country === undefined ? { newestDay: connection.newestDay, oldestDay: connection.oldestDay } : heldFor(connection, args.country);
      const joined = joinHeld(was, args.processedFrom, args.top);
      if (joined && args.country === undefined) {
        patch.newestDay = joined.newestDay;
        patch.oldestDay = joined.oldestDay;
        // The days before collection began come from the run's last stage, once every country's days are in
        // (search-console-first-collection-plan.md, SF2; `searchConsoleHistoryFill.ts`), not from a step.
      } else if (joined && args.country !== undefined && await stillKeptReady(ctx, connection.companyWebsiteId, args.country)) {
        patch.countriesHeld = withHeld(connection.countriesHeld, args.country, joined);
      }
    }
    await ctx.db.patch(connection._id, patch);
    return null;
  },
});

/** The days held once a step's days from `from` to `top` are in: joined when they meet, else as they were (null). */
function joinHeld(was: { newestDay?: string; oldestDay?: string } | null, from: string, top: string): HeldRange | null {
  if (!was?.newestDay || !was.oldestDay) return { newestDay: top, oldestDay: from };
  if (from > shiftDay(was.newestDay, 1)) return null;
  return { newestDay: top > was.newestDay ? top : was.newestDay, oldestDay: from < was.oldestDay ? from : was.oldestDay };
}

/** A day's totals for the kinds that answered: kept, replaced, or gone when the kind had nothing. */
export const writeDayTotals = internalMutation({
  args: {
    ...whereArgs,
    day: v.string(),
    fetchedAt: v.number(),
    types: v.array(searchTypeValidator),
    /** The kinds whose lists were fetched whole with these totals: their day notes when (`listsAt`). */
    listed: v.optional(v.array(searchTypeValidator)),
    totals: v.array(v.object({ searchType: searchTypeValidator, ...figuresValidator, namedClicks: v.optional(v.number()) })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!(await stillCollecting(ctx, args.connectionId, args.property, args.country))) return null;
    for (const type of args.types) {
      const existing = await ctx.db
        .query("searchConsoleDays")
        .withIndex("by_hold_country_type_day", (q) => q
          .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", type).eq("day", args.day))
        .unique();
      const fresh = args.totals.find((entry) => entry.searchType === type);
      if (!fresh) {
        if (existing) await ctx.db.delete(existing._id);
        continue;
      }
      const row = {
        clicks: fresh.clicks,
        impressions: fresh.impressions,
        ctr: fresh.ctr,
        position: fresh.position,
        namedClicks: fresh.namedClicks,
        fetchedAt: args.fetchedAt,
        // Only when its lists came in with them: a day whose lists were kept keeps the time they were fetched.
        ...(args.listed?.includes(type) ? { listsAt: args.fetchedAt } : {}),
      };
      if (existing) await ctx.db.patch(existing._id, row);
      else await ctx.db.insert("searchConsoleDays", { companyWebsiteId: args.companyWebsiteId, ...countryField(args.country), searchType: type, day: args.day, ...row });
    }
    return null;
  },
});

/**
 * One part of a day's list. The first part replaces whatever the day held
 * for that list — a day fetched again drops what it no longer has — and an
 * empty first part leaves the day with nothing for it.
 */
export const writeList = internalMutation({
  args: {
    ...whereArgs,
    searchType: searchTypeValidator,
    list: listValidator,
    day: v.string(),
    part: v.number(),
    fetchedAt: v.number(),
    ...packedValidator,
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!(await stillCollecting(ctx, args.connectionId, args.property, args.country))) return null;
    if (args.part === 0) {
      for (const old of await slotParts(ctx, args.companyWebsiteId, args.country, args.searchType, args.list, "DAY", args.day)) await ctx.db.delete(old._id);
    }
    if (args.keys.length === 0) return null;
    await ctx.db.insert("searchConsoleLists", {
      companyWebsiteId: args.companyWebsiteId,
      ...countryField(args.country),
      searchType: args.searchType,
      list: args.list,
      grain: "DAY",
      start: args.day,
      part: args.part,
      // Page addresses arrive as references, given by the action (`holdPageRefs.ts`).
      keys: args.keys,
      ...(args.pages ? { pages: args.pages } : {}),
      // Its numbers packed as text, a few characters each where Convex keeps nine bytes (`packNumbers`).
      ...packedColumns(args),
      fetchedAt: args.fetchedAt,
    });
    return null;
  },
});

/** The day totals already held for a step's days, every kind of result, for all countries or one. */
export const heldDayTotals = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), country: v.optional(v.string()), from: v.string(), to: v.string() },
  returns: v.array(v.object({
    searchType: searchTypeValidator,
    day: v.string(),
    clicks: v.number(),
    impressions: v.number(),
    ctr: v.number(),
    position: v.number(),
    namedClicks: v.optional(v.number()),
    listsAt: v.optional(v.number()),
  })),
  handler: async (ctx, args) => {
    const out = [];
    for (const searchType of COLLECTED_SEARCH_TYPES) {
      const days = await ctx.db
        .query("searchConsoleDays")
        .withIndex("by_hold_country_type_day", (q) => q
          .eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", searchType).gte("day", args.from).lte("day", args.to))
        .take(DAYS_PER_STEP);
      for (const day of days) {
        out.push({
          searchType, day: day.day, clicks: day.clicks, impressions: day.impressions, ctr: day.ctr, position: day.position,
          ...(day.namedClicks === undefined ? {} : { namedClicks: day.namedClicks }),
          ...(day.listsAt === undefined ? {} : { listsAt: day.listsAt }),
        });
      }
    }
    return out;
  },
});

/**
 * Every connection whose figures are kept — connected, or waiting to be
 * connected again, which keeps its figures — for the one-off changes to what
 * is kept (`holdPageRefs.ts`, `searchConsoleTidy.ts`).
 */
export const connectionsWithFigures = internalQuery({
  args: {},
  returns: v.array(v.object({ connectionId: v.id("searchConsoleConnections"), holdId: v.id("companyWebsites") })),
  handler: async (ctx) => {
    const found: Array<{ connectionId: Id<"searchConsoleConnections">; holdId: Id<"companyWebsites"> }> = [];
    for (const status of ["CONNECTED", "NEEDS_RECONNECT"] as const) {
      for (let after = 0; ;) {
        const page = await ctx.db
          .query("searchConsoleConnections")
          .withIndex("by_status", (q) => q.eq("status", status).gt("_creationTime", after))
          .take(CONNECTIONS_PER_READ);
        found.push(...page.map((connection) => ({ connectionId: connection._id, holdId: connection.companyWebsiteId })));
        if (page.length < CONNECTIONS_PER_READ) break;
        after = page[page.length - 1]._creationTime;
      }
    }
    return found;
  },
});

/** When each search and page was first and last shown (§14.3, item 6), for one kind of result in all countries or one: widened, never narrowed. */
export const noteSeen = internalMutation({
  args: {
    ...whereArgs,
    searchType: searchTypeValidator,
    kind: v.union(v.literal("query"), v.literal("page")),
    entries: v.array(v.object({ key: v.string(), first: v.string(), last: v.string() })),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!(await stillCollecting(ctx, args.connectionId, args.property, args.country))) return null;
    // New and lost's day counts moved with each entry (`noteRegister`): not counted again from the whole register each night.
    await noteRegister(ctx, { companyWebsiteId: args.companyWebsiteId, country: args.country, searchType: args.searchType }, args.kind, args.entries);
    return null;
  },
});

// ---------------------------------------------------------------------------
// Clearing
// ---------------------------------------------------------------------------

/**
 * Remove a batch of a site's figures and the periods worked out from them —
 * all countries' and every country's, the hold alone leading each index —
 * true once none are left.
 */
async function clearSome(ctx: MutationCtx, companyWebsiteId: Id<"companyWebsites">): Promise<boolean> {
  const lists = await ctx.db
    .query("searchConsoleLists")
    .withIndex("by_hold_country_type_list_grain_start", (q) => q.eq("companyWebsiteId", companyWebsiteId))
    .take(PURGE_BATCH);
  for (const record of lists) await ctx.db.delete(record._id);
  const periods = await ctx.db
    .query("searchConsolePeriods")
    .withIndex("by_hold_country_type_list_period", (q) => q.eq("companyWebsiteId", companyWebsiteId))
    .take(PURGE_BATCH);
  for (const record of periods) await ctx.db.delete(record._id);
  const days = await ctx.db
    .query("searchConsoleDays")
    .withIndex("by_hold_country_type_day", (q) => q.eq("companyWebsiteId", companyWebsiteId))
    .take(PURGE_ROWS);
  for (const row of days) await ctx.db.delete(row._id);
  const seen = await ctx.db
    .query("searchConsoleSeen")
    .withIndex("by_hold_country_type_kind_key", (q) => q.eq("companyWebsiteId", companyWebsiteId))
    .take(PURGE_ROWS);
  for (const row of seen) await ctx.db.delete(row._id);
  const weeks = await ctx.db
    .query("searchConsoleWeeks")
    .withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", companyWebsiteId))
    .take(PURGE_ROWS);
  for (const row of weeks) await ctx.db.delete(row._id);
  const seenDays = await ctx.db
    .query("searchConsoleSeenDays")
    .withIndex("by_hold_country_type_kind_day", (q) => q.eq("companyWebsiteId", companyWebsiteId))
    .take(PURGE_ROWS);
  for (const row of seenDays) await ctx.db.delete(row._id);
  // Its pages week by week, for the SEO Report (7 December 2026): packed records, a batch at a time.
  const pageWeeks = await ctx.db.query("searchConsolePageWeeks").withIndex("by_hold_week", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(PURGE_BATCH);
  for (const record of pageWeeks) await ctx.db.delete(record._id);
  // Its pages month by month, for Insights (16 December 2026): packed records, a batch at a time.
  const pageMonths = await ctx.db.query("searchConsolePageMonths").withIndex("by_hold_month", (q) => q.eq("companyWebsiteId", companyWebsiteId)).take(PURGE_BATCH);
  for (const record of pageMonths) await ctx.db.delete(record._id);
  // Its page checks and their days of counts (search-console-indexing-v1-plan-2026-11-18.md): Google's answers for this property.
  const checksGone = await clearPageChecks(ctx, companyWebsiteId, PURGE_ROWS);
  // Its keyword books go last, once nothing else is left, a few large records a call (collection-reliability-plan.md,
  // RR3): 500 of them, each up to 4,000 keywords, passed a call's 16 MB, and the website stayed "clearing" for good. The
  // page numbers stay: they are the website's, and Google Analytics' lists point to them too (`holdPageRefs.ts`).
  const restGone = lists.length < PURGE_BATCH && periods.length < PURGE_BATCH && days.length < PURGE_ROWS && seen.length < PURGE_ROWS && weeks.length < PURGE_ROWS
    && seenDays.length < PURGE_ROWS && pageWeeks.length < PURGE_BATCH && pageMonths.length < PURGE_BATCH && checksGone;
  return restGone && await clearUpdateTotals(ctx, companyWebsiteId) && await deleteBooks(ctx, companyWebsiteId, "ALL", BOOKS_PER_PURGE) && await deletePeriodBooks(ctx, companyWebsiteId, "ALL", BOOKS_PER_PURGE);
}

/**
 * A site's figures go, a batch at a time — another property chosen, or what
 * was collected cleared (`clearCollected`). Nothing is collected afterwards
 * until the Collector's next run — but for a website switched to its main
 * home country (`collectAfter`), which starts one, so its figures are back in
 * minutes rather than at the next night's (`searchConsoleMainCountry.ts`).
 */
export const clearFigures = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    collectAfter: v.optional(v.boolean()),
    /** Another property was chosen on connecting: once cleared, the website's own first collection starts (SF1). */
    collectFirst: v.optional(v.boolean()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (!(await clearSome(ctx, args.companyWebsiteId))) {
      await ctx.scheduler.runAfter(0, internal.searchConsoleSync.clearFigures, args);
      return null;
    }
    const connection = await ctx.db
      .query("searchConsoleConnections")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .first();
    if (!connection) return null;
    await ctx.db.patch(connection._id, { clearing: undefined, updatedAt: Date.now() });
    if (args.collectAfter) await ctx.scheduler.runAfter(0, internal.searchConsoleMainCountry.collectSwitched, {});
    if (args.collectFirst) await ctx.scheduler.runAfter(0, internal.searchConsoleFirstCollection.startFirstCollection, { connectionId: connection._id });
    return null;
  },
});

/** A page of every connection, whatever its status: for a data migration over them all (`2026-10-06-search-console-home-countries`). */
export async function connectionsPage(ctx: MutationCtx, cursor: string | null, numItems: number) {
  return await ctx.db.query("searchConsoleConnections").withIndex("by_status").paginate({ cursor, numItems });
}

/**
 * Everything collected for a site cleared, its connection kept: the Google
 * sign-in stays, so a later collection needs no new one. Run by hand
 * (`npx convex run searchConsoleSync:clearCollected`), as on 2026-10-02 when
 * the first website's sixteen months were cleared (§12). The run log and the
 * company's tracked lists stay: they are not figures.
 */
export const clearCollected = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await ctx.db
      .query("searchConsoleConnections")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .first();
    if (!connection) return null;
    // Marked as clearing first: a step still running drops what it fetched.
    await ctx.db.patch(connection._id, { clearing: true, ...NOTHING_HELD, updatedAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.searchConsoleSync.clearFigures, args);
    // Your pages' clicks go with them that night (dataforseo-cost-plan.md, A1).
    await noteHoldPagesChanged(ctx, args.companyWebsiteId);
    return null;
  },
});

/**
 * A website the company no longer holds: everything Search Console brought
 * for it, its runs, its tracked lists and its connection, a batch at a time.
 * Its grant has already been given back (`googleConnection.forgetHold`).
 */
export const purgeHold = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await ctx.db
      .query("searchConsoleConnections")
      .withIndex("by_hold", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .first();
    // Stop anything still collecting before the figures go.
    if (connection && connection.status !== "DISCONNECTED") {
      await ctx.db.patch(connection._id, { status: "DISCONNECTED", disconnectedAt: Date.now() });
    }
    const cleared = await clearSome(ctx, args.companyWebsiteId);
    const runs = await ctx.db
      .query("searchConsoleRuns")
      .withIndex("by_hold_started", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .take(PURGE_ROWS);
    for (const run of runs) await ctx.db.delete(run._id);
    const tracked = await ctx.db
      .query("searchConsoleTracked")
      .withIndex("by_hold_kind_key", (q) => q.eq("companyWebsiteId", args.companyWebsiteId))
      .take(PURGE_ROWS);
    for (const row of tracked) await ctx.db.delete(row._id);
    if (!cleared || runs.length === PURGE_ROWS || tracked.length === PURGE_ROWS) {
      await ctx.scheduler.runAfter(0, internal.searchConsoleSync.purgeHold, args);
      return null;
    }
    // Its Google sign-in was given back and forgotten first (`googleConnection.forgetHold`).
    if (connection) await ctx.db.delete(connection._id);
    return null;
  },
});
