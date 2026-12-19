import { v } from "convex/values";
import type { ChartPeriod } from "./utils/searchConsoleChartDays";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "./_generated/server";
import { moduleAction, moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { appError } from "./utils/appError";
import { getActiveCompanyId } from "./authz";
import { requireMySite, type SiteReader } from "./siteAccess";
import { isTrackedHold } from "./utils/websitePairing";
import { searchTypeValidator, type SearchType } from "./searchConsoleSchema";
import { checkedCountry, countryScope } from "./searchConsoleCountries";
import { daysIn, historyLimitDay, shiftDay, spanCovered } from "./searchConsoleDays";
import { askLive, checkedRange, countryFilters, daysOf } from "./searchConsoleReads";
import { googleHasSpan } from "./searchConsolePeriodReads";
import { seenDaysBetween } from "./searchConsoleSeenDays";
import { consoleLimitsOf } from "./searchConsoleLimits";
import { completeDays } from "./utils/searchConsoleVolatility";
import { changesIn, spanKeyOf, spansToSave } from "./updateChanges";
import { partsValidator, updateChangeValidator, updateSpans, type Days, type Parts, type UpdateChange } from "./utils/updateChanges";
import { HISTORY_REACH_DAYS } from "./utils/analyticsHistory";
import { updatesRunning } from "./googleUpdates";

/**
 * Search Console's charts while a Google update ran, and on the days each is set against
 * (google-update-lengths-plan-2026-12-19.md):
 *
 * - **The whole website**: from its day totals, kept for good.
 * - **Keywords by place, brand and volatility**: from their day rows, kept 90 days. Each finished update's two totals are
 *   saved as the charts are written (`saveChartSpans`), so they outlast the days.
 * - **New and lost**: from the register's day counts, kept for good.
 * - **A keyword, a page or a country**: asked of Google, as their lines are. It keeps sixteen months, so nothing is saved.
 */

const chartArgs = {
  siteId: v.id("companyWebsites"),
  searchType: searchTypeValidator,
  country: v.optional(v.string()),
  /** The chart's own dates. */
  from: v.string(),
  to: v.string(),
};
type ChartArgs = { siteId: Id<"companyWebsites">; searchType: SearchType; country?: string; from: string; to: string };

/** Days after an update's last before Google's lists for it are finished, so its totals are saved whole. */
const SETTLE_DAYS = 4;

/** The caller's own website, the country's figures it reads and the newest day held; null while that country isn't held. */
async function scopeOf(ctx: SiteReader, args: ChartArgs) {
  checkedRange(args.from, args.to);
  const site = await requireMySite(ctx, args.siteId);
  const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", site.hold._id)).first();
  const scope = await countryScope(ctx, site.hold, connection, args.country);
  if (scope.read === "LIVE") return null;
  const newest = scope.read === "KEPT" ? scope.newestDay : connection?.newestDay;
  return newest ? { hold: site.hold, country: scope.read === "KEPT" ? scope.country : undefined, newest } : null;
}

/** A website's day totals over a span; null where Google has no figures for it. Position as its sum weighed by impressions. */
export async function siteSpan(ctx: { db: QueryCtx["db"] }, holdId: Id<"companyWebsites">, searchType: SearchType, country: string | undefined, days: Days): Promise<Parts | null> {
  const rows = await daysOf(ctx, holdId, searchType, days.from, days.to, country);
  if (rows.length === 0 || !spanCovered(rows.map((row) => row.day), days.from, days.to)) return null;
  const first = await ctx.db
    .query("searchConsoleDays")
    .withIndex("by_hold_country_type_day", (q) => q.eq("companyWebsiteId", holdId).eq("country", country).eq("searchType", searchType))
    .first();
  // Days before the first Google holds for it aren't days of nothing.
  if (!first || first.day > days.from) return null;
  const sum = (of: (row: (typeof rows)[number]) => number) => rows.reduce((total, row) => total + of(row), 0);
  return { clicks: sum((row) => row.clicks), impressions: sum((row) => row.impressions), placed: sum((row) => row.position * row.impressions) };
}

/** The whole website's clicks, impressions and positions: Performance, Google updates and the client Dashboard. */
export const searchConsoleSiteUpdates = moduleQuery({
  module: MENU_FEATURES.searchConsole,
  args: chartArgs,
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args) => {
    const scope = await scopeOf(ctx, args);
    return scope ? await changesIn(ctx, args, scope.newest, async (days) => await siteSpan(ctx, scope.hold._id, args.searchType, scope.country, days)) : [];
  },
});

// ---------------------------------------------------------------------------
// Keywords by place, brand and volatility
// ---------------------------------------------------------------------------

type Scope = { companyWebsiteId: Id<"companyWebsites">; country?: string; searchType: SearchType };

/** The chart table's day rows over a span added up; null unless a row is held for every day of it. */
async function chartDays(ctx: { db: QueryCtx["db"] }, scope: Scope, days: Days): Promise<Parts | null> {
  // A fortnight more than the span, by which each day is judged whole or half filled in (`completeDays`).
  const from = shiftDay(days.from, -JUDGED_BY_DAYS);
  // A week's and a month's rows sit beside the days', so a few more are read than there are days.
  const rows = (await ctx.db
    .query("searchConsoleWeeks")
    .withIndex("by_hold_country_type_week", (q) => q
      .eq("companyWebsiteId", scope.companyWebsiteId).eq("country", scope.country).eq("searchType", scope.searchType).gte("week", from).lte("week", days.to))
    .take(2 * daysIn(from, days.to)))
    .filter((row) => row.grain === "DAY");
  const own = rows.filter((row) => row.week >= days.from);
  return own.length === daysIn(days.from, days.to) ? chartParts(own, completeDays(rows)) : null;
}

/** Days before a day that say whether Google had filled it in, as `completeDays` reads them. */
const JUDGED_BY_DAYS = 14;

/** Day rows added up as the charts' totals: those held, or worked out again from Google (`searchConsoleUpdateFill.ts`). */
export function chartParts(rows: ReadonlyArray<Omit<ChartPeriod, "grain" | "days">>, complete: ReadonlySet<string>): Parts {
  const parts: Parts = { top3: 0, top10: 0, top20: 0, rest: 0, brandClicks: 0, otherClicks: 0, volatility: 0, volatilityUp: 0, volatilityDown: 0, scored: 0 };
  for (const row of rows) {
    for (const key of ["top3", "top10", "top20", "rest", "brandClicks", "otherClicks"] as const) parts[key] += row[key];
    // A day Google had only half filled in isn't judged, as the chart leaves it out.
    if (row.volatility === undefined || !complete.has(row.week)) continue;
    parts.volatility += row.volatility;
    parts.volatilityUp += row.volatilityUp ?? 0;
    parts.volatilityDown += row.volatilityDown ?? 0;
    parts.scored += 1;
  }
  return parts;
}

export async function savedSpan(ctx: { db: QueryCtx["db"] }, scope: Scope, days: Days) {
  return await ctx.db
    .query("searchConsoleUpdateSpans")
    .withIndex("by_hold_country_type_span", (q) => q.eq("companyWebsiteId", scope.companyWebsiteId).eq("country", scope.country).eq("searchType", scope.searchType).eq("span", spanKeyOf(days)))
    .first();
}

/**
 * Each finished update's two totals saved from the charts' day rows, before the night's are written: `writeWeeks` clears the days
 * past 90, so a day never goes before the totals that need it are in. A span with a day missing is left out.
 */
export const saveChartSpans = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), country: v.optional(v.string()), searchType: searchTypeValidator },
  returns: v.null(),
  handler: async (ctx, scope) => {
    const last = await ctx.db
      .query("searchConsoleWeeks")
      .withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", scope.companyWebsiteId).eq("country", scope.country).eq("searchType", scope.searchType))
      .order("desc")
      .filter((q) => q.eq(q.field("grain"), "DAY"))
      .first();
    if (!last) return null;
    const newest = last.week;
    for (const days of await spansToSave(ctx, newest, SETTLE_DAYS)) {
      if (await savedSpan(ctx, scope, days)) continue;
      const parts = await chartDays(ctx, scope, days);
      if (!parts) continue;
      await ctx.db.insert("searchConsoleUpdateSpans", {
        companyWebsiteId: scope.companyWebsiteId,
        ...(scope.country === undefined ? {} : { country: scope.country }),
        searchType: scope.searchType,
        span: spanKeyOf(days),
        to: days.to,
        parts,
      });
    }
    const old = await ctx.db
      .query("searchConsoleUpdateSpans")
      .withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", scope.companyWebsiteId).lt("to", shiftDay(newest, -HISTORY_REACH_DAYS)))
      .take(OLD_CLEARED);
    for (const row of old) await ctx.db.delete(row._id);
    return null;
  },
});

/** Totals past the two years cleared on one write: two an update a country, so a few a year. */
const OLD_CLEARED = 50;

/** The chart table's figures over a span: from its days, or the total saved before they went. */
async function chartSpan(ctx: { db: QueryCtx["db"] }, scope: Scope, days: Days): Promise<Parts | null> {
  return (await chartDays(ctx, scope, days)) ?? (await savedSpan(ctx, scope, days))?.parts ?? null;
}

/** Position bands, Brand and non-brand and Volatility: their own day rows, and every click beside them for brand's share. */
export const searchConsoleChartUpdates = moduleQuery({
  module: MENU_FEATURES.searchConsole,
  args: chartArgs,
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args) => {
    const scope = await scopeOf(ctx, args);
    if (!scope) return [];
    const of = { companyWebsiteId: scope.hold._id, country: scope.country, searchType: args.searchType };
    return await changesIn(ctx, args, scope.newest, async (days) => {
      const own = await chartSpan(ctx, of, days);
      const site = own && await siteSpan(ctx, scope.hold._id, args.searchType, scope.country, days);
      return own && { ...own, ...(site ?? {}) };
    });
  },
});

/** New and lost: keywords first seen, and keywords counted lost, on each day. Web search alone, as its page is. */
export const searchConsoleNewLostUpdates = moduleQuery({
  module: MENU_FEATURES.searchConsole,
  args: chartArgs,
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args) => {
    const scope = args.searchType === "web" ? await scopeOf(ctx, args) : null;
    return scope ? await changesIn(ctx, args, scope.newest, async (days) => await newLostSpan(ctx, scope.hold, scope.country, days)) : [];
  },
});

/** Keywords won and lost over a span, by the day each counts on; null before the website had been watched long enough to tell. */
async function newLostSpan(ctx: { db: QueryCtx["db"] }, hold: Doc<"companyWebsites">, country: string | undefined, days: Days): Promise<Parts | null> {
  const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", hold._id)).first();
  const { lostAfterDays, newAfterDays } = await consoleLimitsOf(ctx, hold);
  if (!connection?.oldestDay || days.from < shiftDay(connection.oldestDay, newAfterDays)) return null;
  const lost = { from: shiftDay(days.from, -lostAfterDays), to: shiftDay(days.to, -lostAfterDays) };
  const counted = await seenDaysBetween(ctx, { companyWebsiteId: hold._id, country, searchType: "web" }, "query", lost.from, days.to);
  if (!counted) return null;
  const parts = { gained: 0, lost: 0 };
  for (const [day, counts] of counted) {
    if (day >= days.from && day <= days.to) parts.gained += counts.first;
    if (day >= lost.from && day <= lost.to) parts.lost += counts.last;
  }
  return parts;
}

/** The website's web figures in its main home country over a span, for a report already allowed to read them. */
export const reportSpan = internalQuery({
  args: { holdId: v.id("companyWebsites"), chart: v.union(v.literal("site"), v.literal("volatility"), v.literal("newLost")), days: v.object({ from: v.string(), to: v.string() }) },
  returns: v.union(v.null(), partsValidator),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.holdId);
    if (!hold) return null;
    if (args.chart === "site") return await siteSpan(ctx, hold._id, "web", undefined, args.days);
    if (args.chart === "volatility") return await chartSpan(ctx, { companyWebsiteId: hold._id, searchType: "web" }, args.days);
    return await newLostSpan(ctx, hold, undefined, args.days);
  },
});

// ---------------------------------------------------------------------------
// Keywords, pages and countries, asked of Google
// ---------------------------------------------------------------------------

/** What an ask for an update's days goes through: the connection, the updates' spans, and which of them Google has figures for. */
export const askedTarget = internalQuery({
  args: { companyId: v.id("companies"), siteId: v.id("companyWebsites"), from: v.string(), to: v.string() },
  returns: v.union(v.null(), v.object({ connectionId: v.id("searchConsoleConnections"), property: v.string(), changes: v.array(updateChangeValidator), held: v.array(v.string()) })),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.siteId);
    if (!hold || hold.companyId !== args.companyId || isTrackedHold(hold)) return null;
    const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", hold._id)).first();
    if (!connection || connection.status !== "CONNECTED" || !connection.property || !connection.newestDay) return null;
    const limit = historyLimitDay(Date.now());
    const changes: UpdateChange[] = [];
    const held = new Set<string>();
    for (const update of await updatesRunning(ctx, args)) {
      const spans = updateSpans({ startedOn: update.startedOn, finishedOn: update.finishedOn ?? null }, connection.newestDay);
      if (!spans) continue;
      changes.push({ updateId: update._id, duringDays: spans.during, beforeDays: spans.before, soFar: spans.soFar, during: null, before: null });
      for (const days of [spans.during, spans.before]) if (days.from >= limit && await googleHasSpan(ctx, hold._id, days.from, days.to)) held.add(spanKeyOf(days));
    }
    return { connectionId: connection._id, property: connection.property, changes, held: [...held] };
  },
});

/** Rows one chart draws at most: the most its table lets be ticked. */
const MOST_ASKED = 10;

/**
 * Keywords', pages' or countries' figures during each update and before it: one ask of Google for each row, over every span
 * at once, the same ask its line makes. Each row's parts are named by its place in `rows`: "0:clicks". With `keyword`, the
 * rows are pages and the figures are that keyword's alone, as Keyword cannibalisation draws them.
 */
export const searchConsoleAskedUpdates = moduleAction({
  module: MENU_FEATURES.searchConsole,
  args: {
    ...chartArgs,
    dimension: v.union(v.literal("query"), v.literal("page"), v.literal("country")),
    rows: v.array(v.string()),
    keyword: v.optional(v.string()),
  },
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args): Promise<UpdateChange[]> => {
    checkedRange(args.from, args.to);
    checkedCountry(args.country);
    const companyId = getActiveCompanyId(ctx.user);
    if (!companyId) throw appError("NOT_FOUND", "That website is not one your company holds.");
    const target: { connectionId: Id<"searchConsoleConnections">; property: string; changes: UpdateChange[]; held: string[] } | null =
      await ctx.runQuery(internal.searchConsoleUpdateChanges.askedTarget, { companyId, siteId: args.siteId, from: args.from, to: args.to });
    if (!target) return [];
    const spans = target.changes.flatMap((change) => [change.duringDays, change.beforeDays]).filter((days) => target.held.includes(spanKeyOf(days)));
    if (spans.length === 0 || args.rows.length === 0) return target.changes;
    const [from, to] = [spans.map((days) => days.from).sort()[0], spans.map((days) => days.to).sort().at(-1)!];
    const answers = await Promise.all(args.rows.slice(0, MOST_ASKED).map(async (key) => await askLive(ctx, target, {
      startDate: from,
      endDate: to,
      type: args.searchType,
      dimensions: ["date"],
      dimensionFilterGroups: [{ filters: [
        { dimension: args.dimension, operator: "equals", expression: key },
        ...(args.keyword === undefined ? [] : [{ dimension: "query", operator: "equals", expression: args.keyword }]),
        ...(args.dimension === "country" ? [] : countryFilters(args.country)),
      ] }],
    })));
    // One row Google didn't answer for would leave the rest reading as the whole.
    if (answers.some((answer) => !answer.ok)) return target.changes;
    const sum = (days: Days): Parts | null => {
      if (!target.held.includes(spanKeyOf(days))) return null;
      const parts: Parts = {};
      for (const [at, answer] of answers.entries()) {
        const rows = answer.ok ? answer.rows.filter((row) => (row.keys[0] ?? "") >= days.from && (row.keys[0] ?? "") <= days.to) : [];
        const total = (of: (row: (typeof rows)[number]) => number) => rows.reduce((all, row) => all + of(row), 0);
        Object.assign(parts, { [`${at}:clicks`]: total((row) => row.clicks), [`${at}:impressions`]: total((row) => row.impressions), [`${at}:placed`]: total((row) => row.position * row.impressions) });
      }
      return parts;
    };
    return target.changes.map((change) => ({ ...change, during: sum(change.duringDays), before: sum(change.beforeDays) }));
  },
});
