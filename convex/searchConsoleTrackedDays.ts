import { v, type Infer } from "convex/values";
import { internalAction, internalMutation, internalQuery, type ActionCtx, type QueryCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { accessTokenFor, siteRunGoing } from "./searchConsoleConnect";
import { GOOGLE_PAGE_ROWS, queryAnalytics, type AnalyticsRow, type GoogleFailure } from "./searchConsoleApi";
import { daysIn, historyLimitDay, newestWholeDay, shiftDay } from "./searchConsoleDays";
import { packNumbers, unpackNumbers, type StoredNumbers } from "./utils/searchConsolePacks";
import { normalisePage } from "./utils/pageClassification";
import type { Session, ask as askOfRun } from "./searchConsoleSync";

/**
 * A tracked page's days, kept a year back and more (Anthony, 15 December 2026: every chart with a Compare with menu
 * offers "the same dates last year", and "it will be every page but today its tracked pages only"). A page's day lines
 * are kept 90 days (`DAYS_KEPT`, 60 from 7 October to 16 December 2026) and its weeks 183 (`searchConsolePageWeeks`), so November 2025 can't be set against
 * November 2026 from them. No table of its own: each tracked page's record (`searchConsoleTracked`, kind "page") carries
 * its web clicks, impressions and position sums a day, every country's, as the page list is (`EVERY_COUNTRY_LISTS`),
 * packed as the kept lists are, and they go with the record when the page is untracked.
 *
 * - **Each night** (`keepTrackedDays`, from the website's run in `searchConsoleSync.ts`), once the main country's days
 *   are in: one ask a tracked page, by day, filtered to the page with Google's `equals`, the only filter the code base
 *   builds. The days the run collected, from the day after the page's newest held when that is older, so a night Google
 *   was busy for leaves no gap. A website tracking no page asks nothing more.
 * - **The catch-up** (`catchUpTrackedDays`), built and never run or scheduled: for one website, every tracked page's
 *   days from Google's 16 months back to the day before its oldest held, then `daysFrom`. `trackedDaysCatchUpPlan` says
 *   what it would ask first, for Anthony's go.
 * - **The read** (`trackedPageDays`, `trackedPagesDays`): every day of a span, or null while any of it isn't held for
 *   sure.
 *
 * Kept Google's 16 months (`historyLimitDay`, `HISTORY_MONTHS` in `searchConsoleDays.ts`) and no further: older days
 * are cut as each night writes. Each page's days name the property they were asked of: another property chosen, they
 * are never read or added to, and its first night starts them again. A change of the main home country keeps them, as
 * they are every country's. Search Console's own section keeps the figures; Insights only reads them here.
 */

type HoldId = Id<"companyWebsites">;
type Reader = { db: QueryCtx["db"] };

/**
 * Tracked pages read for a website at most: past the highest "Tracked pages per website" choice on its Limits page
 * (500, `fanOutLimits.ts`), so every one is read. Each record carries its days, a few kilobytes packed.
 */
export const TRACKED_PAGES_READ = 1_000;

/** Tracked pages' days written per mutation: 16 months of one page is about 490 days a column. */
export const PAGES_PER_WRITE = 50;

/** The catch-up's asks to Google at once, as the page refetch's (`searchConsolePageRefetch.ts`). */
export const CATCH_UP_ASKS_AT_ONCE = 2;

/**
 * The catch-up starts no ask after this, well inside an action's ten minutes. Started again, it asks only for the
 * pages still missing days, as its plan shows.
 */
export const CATCH_UP_BUDGET_MS = 5 * 60 * 1000;

/** How the run's line names the tracked pages Google wouldn't answer for: left out, and asked again the next night. */
export const TRACKED_PAGES_REFUSED = "web/tracked pages";

/** A tracked page's days as kept on its record. */
export type HeldDays = { property: string; first: string; clicks: StoredNumbers; impressions: StoredNumbers; positionSums: StoredNumbers };

/** One span of a tracked page's days as asked of Google: a number a day from `from` to `to`, 0 where it had no row. */
export type TrackedSpan = { key: string; from: string; to: string; clicks: number[]; impressions: number[]; positionSums: number[] };

/** One day of a tracked page, as the read gives it. Position is `positionSum / impressions`. */
export type TrackedDay = { day: string; clicks: number; impressions: number; positionSum: number };

/** Where a write belongs: the connection and the property the days were asked of, and its website. */
export type TrackedWhere = { connectionId: Id<"searchConsoleConnections">; property: string; companyWebsiteId: HoldId };

/** One page's days to ask for. */
type PageAsk = { key: string; from: string; to: string };

type Answer = Awaited<ReturnType<typeof queryAnalytics>>;

// ---------------------------------------------------------------------------
// Asking Google
// ---------------------------------------------------------------------------

/** The ask for one tracked page's days: web results of every country, by day, only that page. */
export function trackedPageAsk(key: string, from: string, to: string) {
  return {
    startDate: from,
    endDate: to,
    type: "web" as const,
    dimensions: ["date", "page"],
    dimensionFilterGroups: [{ filters: [{ dimension: "page", operator: "equals", expression: key }] }],
  };
}

/** Google's requests for one page's days: one ask pages by 25,000 rows, and a page has a row a day at most. */
export function requestsFor(days: number): number {
  return Math.max(1, Math.ceil(days / GOOGLE_PAGE_ROWS));
}

const zeros = (length: number) => new Array<number>(Math.max(0, length)).fill(0);

/** Google's rows for one tracked page's days as a number a day from `from` to `to`, 0 where it had no row. */
export function spanOfRows(key: string, from: string, to: string, rows: readonly AnalyticsRow[]): TrackedSpan {
  const length = from > to ? 0 : daysIn(from, to);
  const span: TrackedSpan = { key, from, to, clicks: zeros(length), impressions: zeros(length), positionSums: zeros(length) };
  for (const row of rows) {
    const day = row.keys[0];
    if (!day || day < from || day > to) continue;
    const at = daysIn(from, day) - 1;
    span.clicks[at] += row.clicks;
    span.impressions[at] += row.impressions;
    span.positionSums[at] += row.position * row.impressions;
  }
  return span;
}

/**
 * Each page's days asked, `atOnce` at a time, each kept as it comes. A refusal leaves that page out; anything else
 * (Google busy, its quota spent, no access) stops every ask not yet made, never asked again: what is missing is asked
 * the next time. `going` stops new asks too (the catch-up's time budget).
 */
async function askSpans(
  pages: readonly PageAsk[],
  atOnce: number,
  askOne: (page: PageAsk) => Promise<Answer>,
  keep: (span: TrackedSpan) => Promise<void>,
  going: () => boolean = () => true,
): Promise<{ asks: number; requests: number; rows: number; refused: number; failure: GoogleFailure | null }> {
  const counts = { asks: 0, requests: 0, rows: 0, refused: 0 };
  // What stopped the asks, set inside them: held in an object, so it is read as set.
  const halt: { failure: GoogleFailure | null } = { failure: null };
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(atOnce, pages.length) }, async () => {
    while (next < pages.length && !halt.failure && going()) {
      const page = pages[next];
      next += 1;
      counts.asks += 1;
      const answer = await askOne(page);
      if (!answer.ok) {
        if (answer.reason === "REFUSED") counts.refused += 1;
        else halt.failure = answer;
        continue;
      }
      counts.requests += answer.requests;
      counts.rows += answer.rows.length;
      await keep(spanOfRows(page.key, page.from, page.to, answer.rows));
    }
  }));
  return { ...counts, failure: halt.failure };
}

/**
 * Each tracked page's days for a night, once the website's run has its main country's days (`runStep`): the run's
 * days, `window`, asked a few at a time with the run's own ask (`ask` in `searchConsoleSync.ts`, `atOnce` as its
 * own), and counted in its run log with its other asks (`counts`). A session of its own, and nothing thrown, so
 * nothing here stops the night, whose days are in: what is missing is named on the run's line and asked the next
 * night. A website tracking no page asks nothing.
 */
export async function keepTrackedDays(
  ctx: ActionCtx,
  where: TrackedWhere,
  window: { from: string; to: string },
  counts: { requests: number; rows: number; refused: string[] },
  run: { session: Session; ask: typeof askOfRun; atOnce: number },
): Promise<void> {
  try {
    const pages: PageAsk[] = await ctx.runQuery(internal.searchConsoleTrackedDays.nightlyTrackedAsks, {
      companyWebsiteId: where.companyWebsiteId, property: where.property, from: window.from, to: window.to,
    });
    if (pages.length === 0) return;
    const own: Session = { ...run.session, stopped: null };
    const spans: TrackedSpan[] = [];
    const asked = await askSpans(
      pages,
      run.atOnce,
      async (page) => await run.ask(own, (accessToken) => queryAnalytics(accessToken, where.property, trackedPageAsk(page.key, page.from, page.to))),
      async (span) => {
        spans.push(span);
      },
      () => own.stopped === null,
    );
    counts.requests += asked.requests;
    counts.rows += asked.rows;
    if (spans.length < pages.length) counts.refused.push(TRACKED_PAGES_REFUSED);
    await writeTrackedSpans(ctx, where, spans, false);
  } catch {
    if (!counts.refused.includes(TRACKED_PAGES_REFUSED)) counts.refused.push(TRACKED_PAGES_REFUSED);
  }
}

// ---------------------------------------------------------------------------
// Keeping
// ---------------------------------------------------------------------------

type Columns = { first: string; clicks: number[]; impressions: number[]; positionSums: number[] };

const lastOf = (columns: { first: string; clicks: readonly number[] }) => shiftDay(columns.first, columns.clicks.length - 1);

/** The last day a tracked page's days reach. */
export function lastHeld(days: HeldDays): string {
  return lastOf({ first: days.first, clicks: unpackNumbers(days.clicks) });
}

/** A page's days as held for a property: none when they were asked of another. */
function heldFor(record: { days?: HeldDays }, property: string | undefined): HeldDays | undefined {
  return record.days !== undefined && record.days.property === property ? record.days : undefined;
}

function into(target: Columns, source: Columns) {
  const at = daysIn(target.first, source.first) - 1;
  source.clicks.forEach((clicks, index) => {
    target.clicks[at + index] = clicks;
    target.impressions[at + index] = source.impressions[index] ?? 0;
    target.positionSums[at + index] = source.positionSums[index] ?? 0;
  });
}

/**
 * A tracked page's days once a span asked of `property` is in: the span's days replace those held, the rest stay, and
 * days older than `oldest` (Google's 16 months) are cut. Days held of another property are dropped, never added to. A
 * span that would leave a gap between it and the days held, which nothing can fill, keeps whichever reaches the later
 * day. `daysFrom`, the first day held for sure, is the first day kept when `markHeldFrom` (the catch-up, whose span
 * reaches the days held) and the span was kept; else it stays as it was, if the days it was set on stay, moved up past
 * any cut.
 */
export function mergedDays(
  held: { days?: HeldDays; daysFrom?: string },
  span: TrackedSpan,
  property: string,
  oldest: string,
  markHeldFrom: boolean,
): { days: HeldDays | undefined; daysFrom: string | undefined } {
  const kept = heldFor(held, property);
  const was: Columns | null = kept
    ? { first: kept.first, clicks: unpackNumbers(kept.clicks), impressions: unpackNumbers(kept.impressions), positionSums: unpackNumbers(kept.positionSums) }
    : null;
  const fresh: Columns | null = span.clicks.length > 0
    ? { first: span.from, clicks: span.clicks, impressions: span.impressions, positionSums: span.positionSums }
    : null;
  let merged: Columns | null;
  let keptHeld = was !== null;
  let keptSpan = true;
  if (!was || !fresh) {
    merged = was ?? fresh;
  } else if (span.to < shiftDay(was.first, -1) || span.from > shiftDay(lastOf(was), 1)) {
    if (span.to > lastOf(was)) {
      merged = fresh;
      keptHeld = false;
    } else {
      merged = was;
      keptSpan = false;
    }
  } else {
    const first = span.from < was.first ? span.from : was.first;
    const last = span.to > lastOf(was) ? span.to : lastOf(was);
    const length = daysIn(first, last);
    merged = { first, clicks: zeros(length), impressions: zeros(length), positionSums: zeros(length) };
    into(merged, was);
    into(merged, fresh);
  }
  if (merged && merged.first < oldest) {
    const cut = daysIn(merged.first, oldest) - 1;
    merged = cut >= merged.clicks.length
      ? null
      : { first: oldest, clicks: merged.clicks.slice(cut), impressions: merged.impressions.slice(cut), positionSums: merged.positionSums.slice(cut) };
  }
  if (!merged) return { days: undefined, daysFrom: undefined };
  const daysFrom = markHeldFrom && keptSpan
    ? merged.first
    : keptHeld && held.daysFrom !== undefined ? (held.daysFrom < merged.first ? merged.first : held.daysFrom) : undefined;
  return {
    days: {
      property,
      first: merged.first,
      clicks: packNumbers(merged.clicks),
      impressions: packNumbers(merged.impressions),
      positionSums: packNumbers(merged.positionSums),
    },
    daysFrom,
  };
}

/** A website's tracked pages, every one (`TRACKED_PAGES_READ`), read by its hold. */
async function trackedPages(ctx: Reader, holdId: HoldId): Promise<Array<Doc<"searchConsoleTracked">>> {
  return await ctx.db
    .query("searchConsoleTracked")
    .withIndex("by_hold_kind_key", (q) => q.eq("companyWebsiteId", holdId).eq("kind", "page"))
    .take(TRACKED_PAGES_READ);
}

/** Whether days asked of Google still belong: the connection is there, on the property they were asked of, and collected. */
function stillReading(connection: Doc<"searchConsoleConnections"> | null, where: { property: string; companyWebsiteId: HoldId }): boolean {
  return connection !== null && connection.companyWebsiteId === where.companyWebsiteId && connection.property === where.property
    && connection.status === "CONNECTED" && connection.clearing !== true && connection.switchedOff !== true;
}

const spanValidator = v.object({
  key: v.string(),
  from: v.string(),
  to: v.string(),
  clicks: v.array(v.number()),
  impressions: v.array(v.number()),
  positionSums: v.array(v.number()),
});

/**
 * Tracked pages' days written onto their records, merged with what each holds (`mergedDays`). A page untracked while
 * it was asked for is left: its days went with it. Dropped when the connection or its property changed meanwhile, so
 * two properties' figures are never mixed. Says how many pages were written.
 */
export const writeTrackedDays = internalMutation({
  args: {
    connectionId: v.id("searchConsoleConnections"),
    property: v.string(),
    companyWebsiteId: v.id("companyWebsites"),
    /** The catch-up's spans, which reach back to Google's 16 months: `daysFrom` set. */
    markHeldFrom: v.boolean(),
    spans: v.array(spanValidator),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    if (!stillReading(await ctx.db.get(args.connectionId), args)) return 0;
    const oldest = historyLimitDay(Date.now());
    let written = 0;
    for (const span of args.spans) {
      const record = await ctx.db
        .query("searchConsoleTracked")
        .withIndex("by_hold_kind_key", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("kind", "page").eq("key", span.key))
        .unique();
      if (!record) continue;
      const next = mergedDays(record, span, args.property, oldest, args.markHeldFrom);
      await ctx.db.patch(record._id, { days: next.days, daysFrom: next.daysFrom });
      written += 1;
    }
    return written;
  },
});

/** Spans written a batch of pages at a time (`PAGES_PER_WRITE`): how many pages were written. */
export async function writeTrackedSpans(ctx: ActionCtx, where: TrackedWhere, spans: readonly TrackedSpan[], markHeldFrom: boolean): Promise<number> {
  let written = 0;
  for (let at = 0; at < spans.length; at += PAGES_PER_WRITE) {
    written += await ctx.runMutation(internal.searchConsoleTrackedDays.writeTrackedDays, {
      connectionId: where.connectionId,
      property: where.property,
      companyWebsiteId: where.companyWebsiteId,
      markHeldFrom,
      spans: spans.slice(at, at + PAGES_PER_WRITE),
    });
  }
  return written;
}

/**
 * What a night asks for each tracked page: the days the run collected (`from` to `to`, its refetch window), from the
 * day after the page's newest held of the property when that is older, never past Google's 16 months. None for a
 * website tracking no page.
 */
export const nightlyTrackedAsks = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), property: v.string(), from: v.string(), to: v.string() },
  returns: v.array(v.object({ key: v.string(), from: v.string(), to: v.string() })),
  handler: async (ctx, args) => {
    const oldest = historyLimitDay(Date.now());
    const asks: PageAsk[] = [];
    for (const record of await trackedPages(ctx, args.companyWebsiteId)) {
      const held = heldFor(record, args.property);
      const after = held ? shiftDay(lastHeld(held), 1) : args.from;
      const earliest = after < args.from ? after : args.from;
      const from = earliest < oldest ? oldest : earliest;
      if (from <= args.to) asks.push({ key: record.key, from, to: args.to });
    }
    return asks;
  },
});

// ---------------------------------------------------------------------------
// The catch-up
// ---------------------------------------------------------------------------

const planPageValidator = v.object({ key: v.string(), from: v.string(), to: v.string(), days: v.number() });

const planValidator = v.object({
  connectionId: v.id("searchConsoleConnections"),
  companyWebsiteId: v.id("companyWebsites"),
  property: v.string(),
  /** The website's own run is going: the catch-up waits for it. */
  runGoing: v.boolean(),
  /** Tracked pages on the website. */
  tracked: v.number(),
  /** Google's 16-month line, the first day asked. */
  oldest: v.string(),
  /** Each tracked page still missing days: from Google's line to the day before its oldest held. `days` 0 needs no ask, only `daysFrom`. */
  pages: v.array(planPageValidator),
  /** Asks to Google: one a page with days to ask. */
  asks: v.number(),
  /** Google's requests: one an ask, a page's 16 months being under its 25,000 rows. */
  requests: v.number(),
  /** Rows Google could give at most: a row a page a day. */
  mostRows: v.number(),
});

/** What the catch-up would ask for one website (`planValidator`). */
export type CatchUpPlan = Infer<typeof planValidator>;

/** What the catch-up did: pages written, its asks, Google's requests and rows, pages still missing days, and what stopped it. */
export type CatchUpDone = { pages: number; asks: number; requests: number; rows: number; left: number; problem: string | null };

/** What the catch-up would ask for a connection, or null while it isn't collected. */
async function catchUpPlanOf(ctx: Reader, connection: Doc<"searchConsoleConnections"> | null, now: number): Promise<CatchUpPlan | null> {
  if (!connection?.property || connection.status !== "CONNECTED" || connection.clearing || connection.switchedOff) return null;
  const oldest = historyLimitDay(now);
  const newest = newestWholeDay(now);
  const records = await trackedPages(ctx, connection.companyWebsiteId);
  const pages: Array<{ key: string; from: string; to: string; days: number }> = [];
  for (const record of records) {
    const held = heldFor(record, connection.property);
    const to = held ? shiftDay(held.first, -1) : newest;
    const days = to < oldest ? 0 : daysIn(oldest, to);
    // Held for sure back to Google's line already: nothing to ask or mark.
    if (days === 0 && held && record.daysFrom !== undefined) continue;
    pages.push({ key: record.key, from: oldest, to, days });
  }
  const asked = pages.filter((page) => page.days > 0);
  return {
    connectionId: connection._id,
    companyWebsiteId: connection.companyWebsiteId,
    property: connection.property,
    runGoing: await siteRunGoing(ctx, connection),
    tracked: records.length,
    oldest,
    pages,
    asks: asked.length,
    requests: asked.reduce((sum, page) => sum + requestsFor(page.days), 0),
    mostRows: asked.reduce((sum, page) => sum + page.days, 0),
  };
}

/**
 * What the catch-up would ask for one website, asking Google nothing: its tracked pages missing days, the asks and
 * Google's requests, for Anthony to see before he says go (`npx convex run searchConsoleTrackedDays:trackedDaysCatchUpPlan`).
 */
export const trackedDaysCatchUpPlan = internalQuery({
  args: { connectionId: v.id("searchConsoleConnections") },
  returns: v.union(v.null(), planValidator),
  handler: async (ctx, args) => await catchUpPlanOf(ctx, await ctx.db.get(args.connectionId), Date.now()),
});

/**
 * One website's tracked pages' days from Google's 16 months back to the day before each page's oldest held (all of
 * them, for a page holding none), written, and `daysFrom` set. Built, never run or scheduled: started by hand, once
 * Anthony has seen the plan (`trackedDaysCatchUpPlan`). Two asks at once, one a page; none after `CATCH_UP_BUDGET_MS`.
 * An expired sign-in is renewed once; a refusal leaves that page out; anything else (Google busy, its quota) stops the
 * asks, never asked again in a loop: started again later, it asks only for what is still missing. Its asks are in the
 * run log (`searchConsoleRuns`), as every collection's are.
 */
export const catchUpTrackedDays = internalAction({
  args: { connectionId: v.id("searchConsoleConnections") },
  returns: v.object({
    pages: v.number(),
    asks: v.number(),
    requests: v.number(),
    rows: v.number(),
    /** Pages still missing days: refused, stopped or past the budget. */
    left: v.number(),
    problem: v.union(v.null(), v.string()),
  }),
  handler: async (ctx, args): Promise<CatchUpDone> => {
    const none = { pages: 0, asks: 0, requests: 0, rows: 0, left: 0 };
    const plan: CatchUpPlan | null = await ctx.runQuery(internal.searchConsoleTrackedDays.trackedDaysCatchUpPlan, { connectionId: args.connectionId });
    if (!plan) return { ...none, problem: "NOT_COLLECTED" };
    if (plan.runGoing) return { ...none, left: plan.pages.length, problem: "RUN_GOING" };
    const where: TrackedWhere = { connectionId: plan.connectionId, property: plan.property, companyWebsiteId: plan.companyWebsiteId };
    const startedAt = Date.now();
    // Pages held back to Google's line already: only their `daysFrom`, asking nothing.
    let written = await writeTrackedSpans(ctx, where, plan.pages.filter((page) => page.days === 0).map((page) => spanOfRows(page.key, page.from, page.to, [])), true);
    const pages = plan.pages.filter((page) => page.days > 0);
    if (pages.length === 0) return { ...none, pages: written, problem: null };

    const token = await accessTokenFor(ctx, args.connectionId);
    if (!token.ok) return { ...none, pages: written, left: pages.length, problem: token.problem };
    let accessToken = token.accessToken;
    let renewed = false;
    const runId = await ctx.runMutation(internal.searchConsoleSync.startRun, {
      connectionId: args.connectionId, companyWebsiteId: plan.companyWebsiteId, kind: "HISTORY", fromDay: plan.oldest,
      toDay: pages.reduce((latest, page) => (page.to > latest ? page.to : latest), plan.oldest), startedAt,
    });
    const askOnce = async (page: PageAsk): Promise<Answer> => {
      const asked = trackedPageAsk(page.key, page.from, page.to);
      const answer = await queryAnalytics(accessToken, plan.property, asked);
      // An expired sign-in is renewed once, and the ask made again: the only ask ever repeated.
      if (answer.ok || answer.reason !== "EXPIRED" || renewed) return answer;
      renewed = true;
      const fresh = await accessTokenFor(ctx, args.connectionId, true);
      if (!fresh.ok) return answer;
      accessToken = fresh.accessToken;
      return await queryAnalytics(accessToken, plan.property, asked);
    };
    let ready: TrackedSpan[] = [];
    const flush = async (all: boolean) => {
      if (ready.length === 0 || (!all && ready.length < PAGES_PER_WRITE)) return;
      const batch = ready;
      ready = [];
      written += await writeTrackedSpans(ctx, where, batch, true);
    };
    const asked = await askSpans(pages, CATCH_UP_ASKS_AT_ONCE, askOnce, async (span) => {
      ready.push(span);
      await flush(false);
    }, () => Date.now() - startedAt < CATCH_UP_BUDGET_MS);
    await flush(true);
    const failure = asked.failure;
    await ctx.runMutation(internal.searchConsolePageRefetch.finishRefetchStep, {
      runId,
      requests: asked.requests,
      rows: asked.rows,
      refused: asked.refused > 0 ? [TRACKED_PAGES_REFUSED] : [],
      error: failure ? `${failure.reason} ${failure.status}: ${failure.detail}` : null,
    });
    return { pages: written, asks: asked.asks, requests: asked.requests, rows: asked.rows, left: plan.pages.length - written, problem: failure ? failure.reason : null };
  },
});

// ---------------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------------

/**
 * A page's key as Insights matches pages (`pageKey` in `insightsPagesRead.ts`, `pageKeyOf` in
 * `googleAnalyticsHeroes.ts`): its path, lower case, with no host, query or `#`, and a closing slash taken off ("/"
 * stays), so `/ai-agency/` and `https://www.acme.test/AI-Agency` are one page.
 */
export function trackedPageKey(address: string): string {
  const path = normalisePage(address);
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}

/**
 * Tracked pages' days from `from` to `to`, for each key asked (a page's address or its path): every day of the span
 * in order, 0 where Google had no row, or null when any day isn't held for sure (before `daysFrom`, past the newest
 * held, asked of a property the website no longer reads, or the page not tracked). A key is matched as Insights
 * matches pages (`trackedPageKey`), with and without its closing slash; Google counts `/a/` and `/a` apart, so every
 * tracked address with the key is added up, and null if any of them doesn't hold the span. One read of the website's
 * tracked pages for all the keys.
 */
export async function trackedPagesDays(
  ctx: Reader,
  holdId: HoldId,
  pageKeys: readonly string[],
  from: string,
  to: string,
): Promise<Map<string, TrackedDay[] | null>> {
  const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
  const byKey = new Map<string, Array<Doc<"searchConsoleTracked">>>();
  for (const record of await trackedPages(ctx, holdId)) {
    const key = trackedPageKey(record.key);
    byKey.set(key, [...(byKey.get(key) ?? []), record]);
  }
  const out = new Map<string, TrackedDay[] | null>();
  const length = from > to ? 0 : daysIn(from, to);
  for (const asked of pageKeys) {
    const records = byKey.get(trackedPageKey(asked)) ?? [];
    const held = records.flatMap((record) => {
      const days = heldFor(record, connection?.property);
      return days && record.daysFrom !== undefined && days.first <= from && record.daysFrom <= from && to <= lastHeld(days) ? [days] : [];
    });
    if (records.length === 0 || held.length < records.length) {
      out.set(asked, null);
      continue;
    }
    const days: TrackedDay[] = Array.from({ length }, (_, index) => ({ day: shiftDay(from, index), clicks: 0, impressions: 0, positionSum: 0 }));
    for (const kept of held) {
      const clicks = unpackNumbers(kept.clicks);
      const impressions = unpackNumbers(kept.impressions);
      const positionSums = unpackNumbers(kept.positionSums);
      const at = daysIn(kept.first, from) - 1;
      days.forEach((day, index) => {
        day.clicks += clicks[at + index] ?? 0;
        day.impressions += impressions[at + index] ?? 0;
        day.positionSum += positionSums[at + index] ?? 0;
      });
    }
    out.set(asked, days);
  }
  return out;
}

/** One tracked page's days from `from` to `to` (`trackedPagesDays`), or null while any day isn't held for sure. */
export async function trackedPageDays(ctx: Reader, holdId: HoldId, pageKey: string, from: string, to: string): Promise<TrackedDay[] | null> {
  return (await trackedPagesDays(ctx, holdId, [pageKey], from, to)).get(pageKey) ?? null;
}
