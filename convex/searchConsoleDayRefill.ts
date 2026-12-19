import { v } from "convex/values";
import { internalAction, internalMutation, internalQuery, type ActionCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { LISTS_OF } from "./searchConsoleApi";
import { searchTypeValidator, type SearchType } from "./searchConsoleSchema";
import { chartFillOf, periodFigures } from "./searchConsoleHistoryDays";
import { dayLineOf, kindsHeld } from "./searchConsoleRollups";
import { shiftDay } from "./searchConsoleDays";
import { searchesOf } from "./searchConsoleChartRefill";
import { chartPeriodValidator } from "./searchConsolePeriods";
import { firstDayRowKept, type Row } from "./utils/searchConsolePacks";
import type { ChartPeriod } from "./utils/searchConsoleChartDays";
import { dayVolatility, type Standing } from "./utils/searchConsoleVolatility";

/**
 * The charts' days missing inside the 90 a day's row is kept for (`DAY_ROWS_KEPT`), worked out again from Google's own
 * keyword figures (8 December 2026). Until 7 December a day's row went with its 60 days of lines, so every website held
 * then had 60 days of Volatility, and the SEO Report's 90-day chart started a month in: on 7 October for the
 * first website it was written for
 * (Anthony: "i want the report accurate and correct before we move on").
 *
 * Each missing day is asked of Google as the nightly build reads it from the kept lines, each search's own figures for the
 * day (`searchesOf`), and worked out as the build does: its bands and brand clicks (`periodFigures`) and its Volatility
 * against the day before (`dayVolatility`), the day before asked too. A day's row is written only where none is held, so a
 * row the build wrote is never written over. Two asks at a time, far inside Google's 1,200 a minute (AGENTS.md, Google's
 * quotas); a day Google won't answer stops the run and is said, never asked again in a loop.
 *
 * Run by hand: one website (`refillDays`), or every website connected, one after another (`refillDaysEverywhere`).
 */

const ASKS_AT_ONCE = 2;

/** Rows of a kind's chart read: more than its 90 days, 52 weeks and 13 months. */
const ROWS_READ = 200;

/** How long one run asks Google before it hands the rest to the next: well inside an action's ten minutes. */
const RUN_BUDGET_MS = 6 * 60_000;

/** What the refill needs for one scope: the property, Google's first day, its brand words, and each kind's missing days. */
export const dayRefillTarget = internalQuery({
  args: { connectionId: v.id("searchConsoleConnections"), country: v.optional(v.string()) },
  returns: v.union(v.null(), v.object({
    companyWebsiteId: v.id("companyWebsites"),
    property: v.string(),
    from: v.string(),
    brandWords: v.array(v.string()),
    missing: v.array(v.object({ searchType: searchTypeValidator, rowsFrom: v.string(), dayLine: v.string(), days: v.array(v.string()) })),
  })),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.status !== "CONNECTED" || !connection.property || connection.clearing) return null;
    const charts = await chartFillOf(ctx, connection, args.country);
    if (!charts) return null;
    const held = args.country === undefined ? connection : connection.countriesHeld?.find((one) => one.country === args.country);
    const from = held?.daysFrom ?? held?.oldestDay;
    if (!from) return null;
    const rowsFrom = firstDayRowKept(charts.newest);
    const missing: Array<{ searchType: SearchType; rowsFrom: string; dayLine: string; days: string[] }> = [];
    // Where the lines begin (`dayLineOf`): the 90 days kept, or later while a website's older days are fetched again.
    const dayLine = await dayLineOf(ctx.db, connection.companyWebsiteId, args.country, charts.newest);
    for (const searchType of await kindsHeld(ctx, connection.companyWebsiteId, args.country)) {
      if (!LISTS_OF[searchType].includes("query")) continue;
      const rows = await ctx.db.query("searchConsoleWeeks")
        .withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("country", args.country).eq("searchType", searchType))
        .take(ROWS_READ);
      const daysHeld = new Set(rows.filter((row) => row.grain === "DAY").map((row) => row.week));
      const days: string[] = [];
      // Only days Google holds: none before the property's first day.
      for (let day = rowsFrom > from ? rowsFrom : from; day < dayLine; day = shiftDay(day, 1)) if (!daysHeld.has(day)) days.push(day);
      if (days.length > 0) missing.push({ searchType, rowsFrom, dayLine, days });
    }
    return { companyWebsiteId: connection.companyWebsiteId, property: connection.property, from, brandWords: charts.brandWords, missing };
  },
});

/** Days' chart rows, each written where none is held, inside the days a day's row is kept for and before the days of lines. */
export const writeMissingDays = internalMutation({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    country: v.optional(v.string()),
    searchType: searchTypeValidator,
    rowsFrom: v.string(),
    dayLine: v.string(),
    days: v.array(chartPeriodValidator),
  },
  returns: v.number(),
  handler: async (ctx, args) => {
    let written = 0;
    for (const day of args.days) {
      if (day.grain !== "DAY" || day.week < args.rowsFrom || day.week >= args.dayLine) continue;
      const rows = await ctx.db.query("searchConsoleWeeks")
        .withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("country", args.country).eq("searchType", args.searchType).eq("week", day.week))
        .take(3);
      if (rows.some((row) => row.grain === "DAY")) continue;
      await ctx.db.insert("searchConsoleWeeks", {
        companyWebsiteId: args.companyWebsiteId,
        ...(args.country === undefined ? {} : { country: args.country }),
        searchType: args.searchType,
        ...day,
        builtAt: Date.now(),
      });
      written += 1;
    }
    return written;
  },
});

type Asked = { day: string; rows: Row[] | null };

/** A day's chart row from Google's keywords for it, its Volatility against the day before where that was asked. */
export function dayRowOf(day: string, rows: readonly Row[], before: ReadonlyMap<string, Standing> | null, brandWords: readonly string[]): ChartPeriod {
  const figures = periodFigures(rows.map((row) => ({ key: row.key, clicks: row.clicks, impressions: row.impressions, position: row.impressions > 0 ? row.positionSum / row.impressions : 0 })), brandWords);
  return { grain: "DAY", week: day, days: 1, ...figures, ...(before ? dayVolatility(standingsOf(rows), before) : {}) };
}

/** Each search's place on a day, for the next day's volatility. */
export const standingsOf = (rows: readonly Row[]): Map<string, Standing> =>
  new Map(rows.map((row) => [row.key, { impressions: row.impressions, positionSum: row.positionSum }]));

/**
 * Every missing day of one website, for all countries and each country kept, worked out again from Google. `done` is
 * false when the run ran out of time with days left: the next run reads what is still missing and carries on.
 */
export async function refillMissingDays(
  ctx: ActionCtx,
  connectionId: Id<"searchConsoleConnections">,
  countries: readonly string[],
  stopAt: number,
): Promise<{ days: number; asks: number; problems: string[]; done: boolean }> {
  let days = 0;
  let asks = 0;
  const problems: string[] = [];
  for (const country of [undefined, ...countries]) {
    const target = await ctx.runQuery(internal.searchConsoleDayRefill.dayRefillTarget, { connectionId, ...(country ? { country } : {}) });
    if (!target) continue;
    const google = { connectionId, property: target.property };
    for (const kind of target.missing) {
      const wanted = new Set(kind.days);
      // Each missing day and the day before each run of them, oldest first: a day's score is that day against the one before.
      const toAsk = [...new Set(kind.days.flatMap((day) => {
        const before = shiftDay(day, -1);
        return wanted.has(before) || before < target.from ? [day] : [before, day];
      }))].sort();
      let previous: { day: string; standings: Map<string, Standing> } | null = null;
      for (let at = 0; at < toAsk.length; at += ASKS_AT_ONCE) {
        if (Date.now() > stopAt) return { days, asks, problems, done: false };
        const answers: Asked[] = await Promise.all(toAsk.slice(at, at + ASKS_AT_ONCE).map(async (day) => {
          const answer = await searchesOf(ctx, google, kind.searchType, { from: day, to: day }, country);
          if (answer) asks += answer.asks;
          return { day, rows: answer?.rows ?? null };
        }));
        const rows: ChartPeriod[] = [];
        for (const asked of answers) {
          if (asked.rows === null) {
            // Google won't answer: stop, and say which day, rather than write a day without its score.
            problems.push(`${country ?? "main"} ${kind.searchType} ${asked.day}`);
            if (rows.length > 0) days += await ctx.runMutation(internal.searchConsoleDayRefill.writeMissingDays, { companyWebsiteId: target.companyWebsiteId, ...(country ? { country } : {}), searchType: kind.searchType, rowsFrom: kind.rowsFrom, dayLine: kind.dayLine, days: rows });
            return { days, asks, problems, done: true };
          }
          const before = previous && previous.day === shiftDay(asked.day, -1) ? previous.standings : null;
          if (wanted.has(asked.day)) rows.push(dayRowOf(asked.day, asked.rows, before, target.brandWords));
          previous = { day: asked.day, standings: standingsOf(asked.rows) };
        }
        if (rows.length > 0) {
          days += await ctx.runMutation(internal.searchConsoleDayRefill.writeMissingDays, {
            companyWebsiteId: target.companyWebsiteId, ...(country ? { country } : {}), searchType: kind.searchType, rowsFrom: kind.rowsFrom, dayLine: kind.dayLine, days: rows,
          });
        }
      }
    }
  }
  return { days, asks, problems, done: true };
}

const resultValidator = v.object({ days: v.number(), asks: v.number(), problems: v.array(v.string()), done: v.boolean() });

/**
 * One website's missing days, by hand (`npx convex run searchConsoleDayRefill:refillDays '{"connectionId": …}'`). A run
 * that runs out of time books the next to carry on, and a finished one starts the next website in `next`.
 */
export const refillDays = internalAction({
  args: { connectionId: v.id("searchConsoleConnections"), next: v.optional(v.array(v.id("searchConsoleConnections"))) },
  returns: resultValidator,
  handler: async (ctx, args): Promise<{ days: number; asks: number; problems: string[]; done: boolean }> => {
    const state = await ctx.runQuery(internal.searchConsoleSync.stepState, { connectionId: args.connectionId });
    const result = await refillMissingDays(ctx, args.connectionId, state?.countries ?? [], Date.now() + RUN_BUDGET_MS);
    console.log(`Search Console days refilled for ${args.connectionId}: ${result.days} days from ${result.asks} asks${result.problems.length > 0 ? `, Google didn't answer for ${result.problems.join(", ")}` : ""}${result.done ? "" : ", carrying on"}.`);
    if (!result.done) await ctx.scheduler.runAfter(0, internal.searchConsoleDayRefill.refillDays, args);
    else if (args.next && args.next.length > 0) await ctx.scheduler.runAfter(0, internal.searchConsoleDayRefill.refillDays, { connectionId: args.next[0], next: args.next.slice(1) });
    return result;
  },
});

/** Every connected website's missing days, one website after another (`npx convex run searchConsoleDayRefill:refillDaysEverywhere`). */
export const refillDaysEverywhere = internalAction({
  args: {},
  returns: v.number(),
  handler: async (ctx): Promise<number> => {
    // Search Console's own list of connections (`connectionsWithFigures`): one waiting to be connected again is passed
    // over by `refillDays`, which asks Google only for a connected website.
    const ids = (await ctx.runQuery(internal.searchConsoleSync.connectionsWithFigures, {})).map((one) => one.connectionId);
    if (ids.length > 0) await ctx.scheduler.runAfter(0, internal.searchConsoleDayRefill.refillDays, { connectionId: ids[0], next: ids.slice(1) });
    return ids.length;
  },
});
