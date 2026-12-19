import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalQuery, type ActionCtx } from "./_generated/server";
import { tenantAction } from "./tenantFunctions";
import { appError } from "./utils/appError";
import { calendarPeriodValidator } from "./utils/calendarPeriods";
import { checkedRange } from "./searchConsoleReads";
import { analyticsSpan } from "./googleAnalyticsUpdateChanges";
import { connectionOf as analyticsConnectionOf } from "./googleAnalyticsRows";
import { addressesOf, refOf } from "./holdPageRefs";
import { pageKey } from "./insightsPagesRead";
import { MOST_TICKED, targetOf } from "./insightsPages";
import { MOST_KEYWORDS_TICKED, pairTargetOf } from "./insightsCannibalisation";
import { forEachKeptPart } from "./searchConsoleKeptSums";
import { changesIn } from "./updateChanges";
import { onWebsite } from "./utils/sitemapReading";
import { partsValidator, updateChangeValidator, type Days, type Parts, type UpdateChange } from "./utils/updateChanges";

/**
 * Insights' charts while a Google update ran, and on the days each is set against (google-update-lengths-plan-2026-12-19.md),
 * from what the sections keep, as Insights' charts themselves are. Search Console's page figures from a tracked page's 16
 * months of days, the 90 days every page has, or the totals saved before those days went; Google Analytics' the same way.
 * Nothing is asked of Google.
 */

const daysValidator = v.object({ from: v.string(), to: v.string() });

/** The updates in a chart's dates, with nothing added up yet. `newest` is the newest day the chart's figures reach. */
export const updatesOver = internalQuery({
  args: { from: v.string(), to: v.string(), newest: v.union(v.string(), v.null()) },
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args) => await changesIn(ctx, args, args.newest, async () => null),
});

/** Some pages' visits that started on them and conversions over a span, added together, every device; null when not held. */
export const analyticsPagesSpan = internalQuery({
  args: { holdId: v.id("companyWebsites"), refs: v.array(v.string()), days: daysValidator },
  returns: v.union(v.null(), partsValidator),
  handler: async (ctx, args) => {
    const connection = await analyticsConnectionOf(ctx, args.holdId);
    if (!connection) return null;
    const over = async (list: "landing" | "page") => await analyticsSpan(ctx, { connection, device: "", country: "", events: [] }, { of: "pages", list, lines: [args.refs] }, args.days);
    const [landed, viewed] = [await over("landing"), await over("page")];
    return landed && viewed ? { visits: landed["0:visits"] ?? 0, conversions: viewed["0:conversions"] ?? 0 } : null;
  },
});

/** Every span of some updates added up, each once. */
async function filled(changes: readonly UpdateChange[], sum: (days: Days) => Promise<Parts | null>): Promise<UpdateChange[]> {
  const out: UpdateChange[] = [];
  for (const change of changes) out.push({ ...change, during: await sum(change.duringDays), before: await sum(change.beforeDays) });
  return out;
}

/** Search Console's kept lines over every span not read another way, in one pass: what each adds up to. */
async function linesOver(ctx: ActionCtx, holdId: Id<"companyWebsites">, list: "page" | "pair", newest: string, spans: readonly Days[], read: (start: string, into: Parts[], packed: Parameters<Parameters<typeof forEachKeptPart>[6]>[0]["packed"]) => void): Promise<Map<Days, Parts>> {
  const out = new Map(spans.map((span) => [span, {} as Parts]));
  if (spans.length === 0) return out;
  const only = { from: spans.map((span) => span.from).sort()[0], to: spans.map((span) => span.to).sort().at(-1)! };
  await forEachKeptPart(ctx, holdId, undefined, "web", list, newest, ({ start, packed }) => {
    const into = spans.filter((span) => start >= span.from && start <= span.to).map((span) => out.get(span)!);
    if (into.length > 0) read(start, into, packed);
  }, only);
  return out;
}

const addTo = (into: readonly Parts[], name: string, value: number) => {
  for (const parts of into) parts[name] = (parts[name] ?? 0) + value;
};

type PagesOf = { holdId: Id<"companyWebsites">; host: string; searchOn: boolean; newest: string };

/** Pages by their key, each with every address and number it's on the website's page list under. */
async function pagesNamed(ctx: ActionCtx, of: PagesOf, pages: readonly string[]): Promise<Array<{ key: string; addresses: string[]; refs: string[] }>> {
  const named = pages.map((page) => ({ key: pageKey(page), addresses: [] as string[], refs: [] as string[] }));
  const book = await addressesOf(ctx, of.holdId);
  book.addresses.forEach((address, number) => {
    if (!address || !onWebsite(address, of.host)) return;
    const page = named.find((one) => one.key === pageKey(address));
    page?.addresses.push(address);
    page?.refs.push(refOf(number));
  });
  return named;
}

/** Each page's clicks and impressions over each span, "0:clicks" by its place; null for a span not held. */
async function searchPagesOver(ctx: ActionCtx, of: PagesOf, pages: ReadonlyArray<{ key: string; addresses: string[] }>, spans: readonly Days[]): Promise<Map<Days, Parts | null>> {
  const found = new Map<Days, Parts | null>();
  if (!of.searchOn) return found;
  const dayLine: string = await ctx.runQuery(internal.searchConsoleRollups.dayLineHeld, { companyWebsiteId: of.holdId, newest: of.newest });
  const inLines = spans.filter((span) => span.from >= dayLine);
  const placeOf = new Map(pages.map((page, at) => [page.key, at]));
  for (const [span, parts] of await linesOver(ctx, of.holdId, "page", of.newest, inLines, (_start, into, packed) => {
    packed.keys.forEach((address, at) => {
      const place = onWebsite(address, of.host) ? placeOf.get(pageKey(address)) : undefined;
      if (place === undefined) return;
      addTo(into, `${place}:clicks`, packed.clicks[at] ?? 0);
      addTo(into, `${place}:impressions`, packed.impressions[at] ?? 0);
    });
  })) found.set(span, parts);
  // Before the lines: the totals saved while they were held, else a tracked page's own days, kept 16 months.
  for (const span of spans.filter((one) => one.from < dayLine)) {
    const saved: Array<{ page: string; clicks: number; impressions: number }> | null = await ctx.runQuery(internal.searchConsoleUpdatePages.pageSpanRows, { companyWebsiteId: of.holdId, span, pages: pages.flatMap((page) => page.addresses) });
    const parts: Parts = {};
    let held = true;
    for (const [place, page] of pages.entries()) {
      const rows: Array<{ clicks: number; impressions: number }> | null = saved?.filter((row) => pageKey(row.page) === page.key)
        ?? await ctx.runQuery(internal.insightsPages.trackedSearchDays, { holdId: of.holdId, keys: [page.key], ...span });
      held &&= rows !== null;
      for (const row of rows ?? []) {
        addTo([parts], `${place}:clicks`, row.clicks);
        addTo([parts], `${place}:impressions`, row.impressions);
      }
    }
    found.set(span, held ? parts : null);
  }
  return found;
}

const sumOf = (parts: Parts, name: string) => Object.entries(parts).reduce((sum, [key, value]) => (key.endsWith(`:${name}`) ? sum + value : sum), 0);

/** Pages → its chart, and a page's months: the pages drawn, added together. A section's parts are left out where it holds none. */
export const pagesUpdates = tenantAction({
  args: { siteId: v.id("companyWebsites"), period: calendarPeriodValidator, keys: v.array(v.string()), from: v.string(), to: v.string() },
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args): Promise<UpdateChange[]> => {
    checkedRange(args.from, args.to);
    if (args.keys.length === 0 || args.keys.length > MOST_TICKED) throw appError("INVALID_INPUT", `Choose between one and ${MOST_TICKED} pages.`);
    const target = await targetOf(ctx, args.siteId, args.period);
    const newest = target.searchConsoleNewest ?? target.newest;
    const changes: UpdateChange[] = await ctx.runQuery(internal.insightsUpdateChanges.updatesOver, { from: args.from, to: args.to, newest });
    if (changes.length === 0 || !newest) return changes;
    const of = { holdId: target.holdId, host: target.host, searchOn: target.sections.searchConsole && target.searchConsoleNewest !== null, newest };
    const pages = await pagesNamed(ctx, of, [...new Set(args.keys.map(pageKey))]);
    const found = await searchPagesOver(ctx, of, pages, changes.flatMap((change) => [change.duringDays, change.beforeDays]));
    return await filled(changes, async (days) => {
      const search = found.get(days) ?? null;
      const analytics: Parts | null = target.sections.analytics ? await ctx.runQuery(internal.insightsUpdateChanges.analyticsPagesSpan, { holdId: target.holdId, refs: pages.flatMap((page) => page.refs), days }) : null;
      return search || analytics ? { ...(search ? { clicks: sumOf(search, "clicks"), impressions: sumOf(search, "impressions") } : {}), ...(analytics ?? {}) } : null;
    });
  },
});

// ---------------------------------------------------------------------------------------------------------------------
// The SEO Report
// ---------------------------------------------------------------------------------------------------------------------

/** What one of the report's charts draws: Search Console's website figures, or lines of pages or channels by name. */
const reportChartValidator = v.union(
  v.object({ of: v.literal("site") }),
  v.object({ of: v.literal("volatility") }),
  v.object({ of: v.literal("newLost") }),
  v.object({ of: v.literal("analytics") }),
  v.object({ of: v.literal("channels"), lines: v.array(v.string()) }),
  v.object({ of: v.literal("searchPages"), lines: v.array(v.string()) }),
  v.object({ of: v.literal("landingPages"), lines: v.array(v.string()) }),
);

/** Lines one of the report's charts draws at most: its tracked pages. */
const MOST_REPORT_LINES = 50;

/** Google Analytics' lines over a span, for a report already allowed to read them. */
export const reportAnalyticsSpan = internalQuery({
  args: { holdId: v.id("companyWebsites"), days: daysValidator, channels: v.optional(v.array(v.string())), pages: v.optional(v.array(v.array(v.string()))) },
  returns: v.union(v.null(), partsValidator),
  handler: async (ctx, args) => {
    const connection = await analyticsConnectionOf(ctx, args.holdId);
    if (!connection) return null;
    const lines = args.channels ? { of: "channels" as const, lines: args.channels, rest: false } : args.pages ? { of: "pages" as const, list: "landing" as const, lines: args.pages } : { of: "site" as const };
    return await analyticsSpan(ctx, { connection, device: "", country: "", events: [] }, lines, args.days);
  },
});

/**
 * A report's chart while each Google update in its dates ran. The report itself is kept as it was written, with a week's
 * totals and no days, so this is read from what the sections keep, up to the report's own last day and never past it.
 */
export const reportUpdates = tenantAction({
  args: { siteId: v.id("companyWebsites"), chart: reportChartValidator, from: v.string(), to: v.string() },
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args): Promise<UpdateChange[]> => {
    checkedRange(args.from, args.to);
    const target = await targetOf(ctx, args.siteId, "lastMonth");
    const { chart } = args;
    const search = chart.of === "site" || chart.of === "volatility" || chart.of === "newLost" || chart.of === "searchPages";
    const held = search ? (target.sections.searchConsole ? target.searchConsoleNewest : null) : (target.sections.analytics ? target.newest : null);
    const newest = held && held < args.to ? held : held && args.to;
    const changes: UpdateChange[] = await ctx.runQuery(internal.insightsUpdateChanges.updatesOver, { from: args.from, to: args.to, newest });
    if (changes.length === 0 || !newest) return changes;
    if (chart.of === "site" || chart.of === "volatility" || chart.of === "newLost") {
      return await filled(changes, async (days) => await ctx.runQuery(internal.searchConsoleUpdateChanges.reportSpan, { holdId: target.holdId, chart: chart.of, days }));
    }
    if (chart.of === "analytics" || chart.of === "channels") {
      const channels = chart.of === "channels" ? chart.lines.slice(0, MOST_REPORT_LINES) : undefined;
      return await filled(changes, async (days) => await ctx.runQuery(internal.insightsUpdateChanges.reportAnalyticsSpan, { holdId: target.holdId, days, ...(channels ? { channels } : {}) }));
    }
    const of = { holdId: target.holdId, host: target.host, searchOn: chart.of === "searchPages", newest: held! };
    const pages = await pagesNamed(ctx, of, chart.lines.slice(0, MOST_REPORT_LINES));
    if (chart.of === "searchPages") {
      const found = await searchPagesOver(ctx, of, pages, changes.flatMap((change) => [change.duringDays, change.beforeDays]));
      return await filled(changes, async (days) => found.get(days) ?? null);
    }
    return await filled(changes, async (days) => await ctx.runQuery(internal.insightsUpdateChanges.reportAnalyticsSpan, { holdId: target.holdId, days, pages: pages.map((page) => page.refs) }));
  },
});

/** Cannibalisation's two pages, over the keywords they share or the ones ticked: "a:impressions", "b:placed". From the 90 days kept. */
export const pairUpdates = tenantAction({
  args: { siteId: v.id("companyWebsites"), period: calendarPeriodValidator, a: v.string(), b: v.string(), keywords: v.optional(v.array(v.string())), from: v.string(), to: v.string() },
  returns: v.array(updateChangeValidator),
  handler: async (ctx, args): Promise<UpdateChange[]> => {
    checkedRange(args.from, args.to);
    if ((args.keywords?.length ?? 0) > MOST_KEYWORDS_TICKED) throw appError("INVALID_INPUT", `The chart draws ${MOST_KEYWORDS_TICKED} keywords at most.`);
    const target = await pairTargetOf(ctx, args);
    const changes: UpdateChange[] = await ctx.runQuery(internal.insightsUpdateChanges.updatesOver, { from: args.from, to: args.to, newest: target.newest });
    if (changes.length === 0 || !target.newest || target.keywords.length === 0) return changes;
    const dayLine: string = await ctx.runQuery(internal.searchConsoleRollups.dayLineHeld, { companyWebsiteId: args.siteId, newest: target.newest });
    const shared = new Set(target.keywords);
    const wanted = args.keywords ? new Set(args.keywords.filter((keyword) => shared.has(keyword))) : shared;
    const sides = new Map([[pageKey(args.a), "a"], [pageKey(args.b), "b"]]);
    const lines = await linesOver(ctx, args.siteId, "pair", target.newest, changes.flatMap((change) => [change.duringDays, change.beforeDays]).filter((span) => span.from >= dayLine), (_start, into, packed) => {
      packed.keys.forEach((keyword, at) => {
        const page = packed.pages?.[at];
        if (!wanted.has(keyword) || !page || !onWebsite(page, target.host)) return;
        const side = sides.get(pageKey(page));
        if (!side) return;
        addTo(into, `${side}:clicks`, packed.clicks[at] ?? 0);
        addTo(into, `${side}:impressions`, packed.impressions[at] ?? 0);
        addTo(into, `${side}:placed`, packed.positionSums[at] ?? 0);
      });
    });
    return await filled(changes, async (days) => lines.get(days) ?? null);
  },
});
