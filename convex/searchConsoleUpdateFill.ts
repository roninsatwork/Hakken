import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, internalMutation, internalQuery } from "./_generated/server";
import { LISTS_OF } from "./searchConsoleApi";
import { searchesOf } from "./searchConsoleChartRefill";
import { countriesKeptReady } from "./searchConsoleCountries";
import { dayRowOf, standingsOf } from "./searchConsoleDayRefill";
import { historyLimitDay, shiftDay } from "./searchConsoleDays";
import { chartFillOf } from "./searchConsoleHistoryDays";
import { askGoogle } from "./searchConsoleLiveAsks";
import { dayLineOf, kindsHeld } from "./searchConsoleRollups";
import { searchTypeValidator, type SearchType } from "./searchConsoleSchema";
import { chartParts, savedSpan } from "./searchConsoleUpdateChanges";
import { savePageSpan } from "./searchConsoleUpdatePages";
import { spanKeyOf, spansToAsk } from "./updateChanges";
import type { Days, Parts } from "./utils/updateChanges";
import type { ChartPeriod } from "./utils/searchConsoleChartDays";
import { firstDayRowKept } from "./utils/searchConsolePacks";

/**
 * The Google updates from before a website's days were held, asked of Search Console in the overnight run
 * (google-update-lengths-plan-2026-12-19.md, step 5b; Anthony, 19 December 2026: "Yes, add it"). Once the night's charts are
 * built, two updates a night, the newest first, as far back as Google keeps (16 months):
 *
 * - every page's clicks, impressions and position over each of its two spans, every country, for Insights and the SEO Report:
 *   one ask a span;
 * - the keywords by place, brand clicks and volatility of each day in them, for each home country and kind of result kept, worked
 *   out from Google's own searches for the day as the 90 days' refill does (`searchConsoleDayRefill.ts`): one ask a day, and
 *   one for the day before, two at a time. Far inside Google's 1,200 a minute.
 *
 * Each total is written once its span is whole, so a night Google won't answer, or that runs out of time, starts after the
 * last one written. An update saved is never asked for again.
 */

/** Days after an update's last before Google's lists for it are finished, as the nightly saves have it. */
const SETTLE_DAYS = 4;
const ASKS_AT_ONCE = 2;
/** How long one run asks Google before it hands the rest to the next: well inside an action's ten minutes. */
const RUN_BUDGET_MS = 6 * 60_000;

const spanValidator = v.object({ from: v.string(), to: v.string() });
const scopeValidator = v.object({ country: v.optional(v.string()), searchType: searchTypeValidator, brandWords: v.array(v.string()), spans: v.array(spanValidator) });

/** Tonight's past updates for a website: the spans whose pages are missing, and each chart's. */
export const pastUpdatesDue = internalQuery({
  args: { connectionId: v.id("searchConsoleConnections") },
  returns: v.union(v.null(), v.object({ companyWebsiteId: v.id("companyWebsites"), property: v.string(), pages: v.array(spanValidator), charts: v.array(scopeValidator) })),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.status !== "CONNECTED" || !connection.property || connection.clearing || !connection.newestDay) return null;
    const hold = await ctx.db.get(connection.companyWebsiteId);
    if (!hold) return null;
    const holdId = connection.companyWebsiteId;
    const limit = historyLimitDay(Date.now());
    const line = await dayLineOf(ctx.db, holdId, undefined, connection.newestDay);
    const from = connection.daysFrom ?? connection.oldestDay ?? connection.newestDay;
    const pages = await spansToAsk(ctx, connection.newestDay, SETTLE_DAYS, async (days) => {
      if (days.from >= line || await ctx.db.query("searchConsoleUpdatePages").withIndex("by_hold_span", (q) => q.eq("companyWebsiteId", holdId).eq("span", spanKeyOf(days))).first()) return "held";
      return days.from < limit || days.from < from ? "gone" : "ask";
    });
    const charts: Array<{ country?: string; searchType: SearchType; brandWords: string[]; spans: Days[] }> = [];
    for (const country of [undefined, ...await countriesKeptReady(ctx, hold)]) {
      const chart = await chartFillOf(ctx, connection, country);
      const held = country === undefined ? connection : connection.countriesHeld?.find((one) => one.country === country);
      const first = held?.daysFrom ?? held?.oldestDay;
      if (!chart || !first) continue;
      const rowsFrom = firstDayRowKept(chart.newest);
      for (const searchType of await kindsHeld(ctx, holdId, country)) {
        if (!LISTS_OF[searchType].includes("query")) continue;
        const scope = { companyWebsiteId: holdId, country, searchType };
        // Only days Google holds: none before the property's first day.
        const spans = await spansToAsk(ctx, chart.newest, SETTLE_DAYS, async (days) => {
          if (days.from >= rowsFrom || await savedSpan(ctx, scope, days)) return "held";
          return days.from < limit || days.from < first ? "gone" : "ask";
        });
        if (spans.length > 0) charts.push({ ...(country === undefined ? {} : { country }), searchType, brandWords: chart.brandWords, spans });
      }
    }
    return { companyWebsiteId: holdId, property: connection.property, pages, charts };
  },
});

/** One chart's totals over a span, once. */
export const writeChartSpan = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), country: v.optional(v.string()), searchType: searchTypeValidator, span: spanValidator, parts: v.record(v.string(), v.number()) },
  returns: v.null(),
  handler: async (ctx, { span, parts, ...scope }) => {
    if (await savedSpan(ctx, scope, span)) return null;
    await ctx.db.insert("searchConsoleUpdateSpans", { ...scope, span: spanKeyOf(span), to: span.to, parts });
    return null;
  },
});

const resultValidator = v.object({ spans: v.number(), asks: v.number(), done: v.boolean() });

/**
 * Tonight's past updates for one website, booked by the nightly build (`searchConsoleReportWeeks.keepReportWeeks`). `left` is
 * what a run out of time handed on: the night's share is chosen once, so a long one never reaches a third update.
 */
export const fillPastUpdates = internalAction({
  args: { connectionId: v.id("searchConsoleConnections"), left: v.optional(v.object({ pages: v.array(spanValidator), charts: v.array(scopeValidator) })) },
  returns: resultValidator,
  handler: async (ctx, args): Promise<{ spans: number; asks: number; done: boolean }> => {
    const due: { companyWebsiteId: Id<"companyWebsites">; property: string; pages: Days[]; charts: Array<{ country?: string; searchType: SearchType; brandWords: string[]; spans: Days[] }> } | null = await ctx.runQuery(internal.searchConsoleUpdateFill.pastUpdatesDue, { connectionId: args.connectionId });
    if (!due) return { spans: 0, asks: 0, done: true };
    const { companyWebsiteId } = due;
    const google = { connectionId: args.connectionId, property: due.property };
    const pages = [...(args.left?.pages ?? due.pages)];
    const charts = (args.left?.charts ?? due.charts).map((chart) => ({ ...chart, spans: [...chart.spans] }));
    const stopAt = Date.now() + RUN_BUDGET_MS;
    let spans = 0;
    let asks = 0;
    const stopped = (what: string) => {
      console.log(`Past Google updates for ${companyWebsiteId}: Google didn't answer for ${what}, so the rest waits for the next run.`);
      return { spans, asks, done: true };
    };
    const handOn = async () => {
      await ctx.scheduler.runAfter(0, internal.searchConsoleUpdateFill.fillPastUpdates, { connectionId: args.connectionId, left: { pages, charts: charts.filter((chart) => chart.spans.length > 0) } });
      return { spans, asks, done: false };
    };
    while (pages.length > 0) {
      if (Date.now() > stopAt) return await handOn();
      const answer = await askGoogle(ctx, google, "web", "page", pages[0].from, pages[0].to, [], { everyCountry: true });
      asks += 1;
      if (!answer.ok) return stopped(`its pages, ${spanKeyOf(pages[0])}`);
      await savePageSpan(ctx, companyWebsiteId, pages[0], answer.rows);
      pages.shift();
      spans += 1;
    }
    for (const chart of charts) {
      while (chart.spans.length > 0) {
        if (Date.now() > stopAt) return await handOn();
        const [span] = chart.spans;
        const days: string[] = [];
        // The day before the first too: a day's volatility is that day against the one before.
        for (let day = shiftDay(span.from, -1); day <= span.to; day = shiftDay(day, 1)) days.push(day);
        const rows: ChartPeriod[] = [];
        let before: ReturnType<typeof standingsOf> | null = null;
        for (let at = 0; at < days.length; at += ASKS_AT_ONCE) {
          const answers = await Promise.all(days.slice(at, at + ASKS_AT_ONCE).map(async (day) => ({ day, answer: await searchesOf(ctx, google, chart.searchType, { from: day, to: day }, chart.country) })));
          for (const { day, answer } of answers) {
            if (!answer) return stopped(`${chart.country ?? "the main country"}, ${chart.searchType}, ${day}`);
            asks += answer.asks;
            if (day >= span.from) rows.push(dayRowOf(day, answer.rows, before, chart.brandWords));
            before = standingsOf(answer.rows);
          }
        }
        // Every day is months old, so Google has finished each one.
        const parts: Parts = chartParts(rows, new Set(rows.map((row) => row.week)));
        await ctx.runMutation(internal.searchConsoleUpdateFill.writeChartSpan, { companyWebsiteId, ...(chart.country === undefined ? {} : { country: chart.country }), searchType: chart.searchType, span, parts });
        chart.spans.shift();
        spans += 1;
      }
    }
    return { spans, asks, done: true };
  },
});
