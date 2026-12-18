import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalQuery, type ActionCtx } from "./_generated/server";
import { readDayPoints } from "./googleAnalyticsHistory";
import { displayOf } from "./googleAnalyticsChannelReads";
import { blank, connectionOf, conversionsOf, countedOf, addInto, eventUnits } from "./googleAnalyticsRows";
import { EVERY_DEVICE, unpackPart, type ListRow, type PackedPart } from "./googleAnalyticsLists";
import { DEVICES, addRow, conversionColumnsValidator, mapFromSums, sums, type ConversionColumns, type Sums } from "./googleAnalyticsConversionsMap";
import { readPageSeries } from "./googleAnalyticsPageSeries";
import type { DayFactList } from "./googleAnalyticsSchema";
import { addressesOf, refIn, type PageList } from "./holdPageRefs";
import { readPageKinds } from "./pageKinds";
import { countriesKeptReady, mainConsoleCountry } from "./searchConsoleCountries";
import { isShop } from "./utils/conversionSteps";
import { EMPTY_ANALYTICS, MOST_PART_ROWS, conversionsGridValidator, shiftDay, weekStart, type AnalyticsSlice, type ConversionsGrid, type GatherInput, type ReportRow } from "./utils/seoReportShape";

/**
 * The SEO Report's Google Analytics parts (insights-seo-report-plan-2026-12-07.md, phase 5), read from what Google
 * Analytics keeps and never asked of Google (R14). One read, of the company's own website: the run passes the website
 * it resolved for the company.
 *
 * - Organic visits: the "Organic Search" channel's visits, as the Channels screen counts them (its channel days).
 * - Conversions and Leads: every channel's conversions, the events the website counts, as Conversions counts them
 *   (`conversionsOf`).
 * - Performance: the website's day totals, kept 183 days since 7 December 2026 (`TOTAL_DAYS_KEPT`). A website held
 *   before then has its days back to the 92 and fills forward: the report draws the days held.
 * - Conversions (8 December 2026): the Conversions map's four ways of splitting, each added up from the days kept, as the
 *   map's lines by kind read them. The map's own read takes a period's ready-made lists, and the report's 30 days are no
 *   period: Google would have to be asked for them, which the report never does.
 * - Tracked pages' visits and conversions (8 December 2026): each page as a landing page, a week at a time, from the
 *   page's own days and weeks (`googleAnalyticsPageSeries`).
 */

/** The statuses whose saved figures the report reads: connected, or saved before Google asked to sign in again. */
const READABLE = new Set(["CONNECTED", "COUNTING", "GOOGLE_BUSY", "NEEDS_RECONNECT"]);

const nowBefore = v.object({ now: v.number(), before: v.union(v.number(), v.null()) });

export const analyticsFigures = internalQuery({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    from: v.string(),
    to: v.string(),
    beforeFrom: v.string(),
    beforeTo: v.string(),
    weeks: v.array(v.string()),
  },
  returns: v.union(v.null(), v.object({
    organicVisits: nowBefore,
    conversions: nowBefore,
    visits: v.number(),
    shop: v.boolean(),
    performance: v.array(v.object({ day: v.string(), visits: v.number(), views: v.number(), engaged: v.number(), seconds: v.number(), events: v.number(), conversions: v.number() })),
    channels: v.array(v.object({ name: v.string(), conversions: v.number(), before: v.number(), visits: v.number(), weeks: v.array(v.union(v.number(), v.null())) })),
  })),
  handler: async (ctx, args) => {
    const connection = await connectionOf(ctx, args.companyWebsiteId);
    if (!connection?.newestDay || !READABLE.has(connection.status)) return null;
    const counted = countedOf(connection);
    const converted = (row: ListRow) => conversionsOf(row, counted).conversions;

    // The day totals: 180 days to the report's last day, the days held only, one record a day for every device.
    const days = await ctx.db.query("googleAnalyticsDays")
      .withIndex("by_hold_list_device_day", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("list", "total").eq("device", "")
        .gte("day", shiftDay(args.to, -179)).lte("day", args.to))
      .take(200);
    const totals = new Map<string, ListRow>();
    for (const day of days) {
      const row = totals.get(day.day) ?? blank("");
      for (const part of unpackPart(day as PackedPart)) addInto(row, part);
      totals.set(day.day, row);
    }
    const performance = [...totals.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([day, row]) => ({
      day, visits: row.visits, views: row.views, engaged: row.engaged, seconds: row.seconds,
      events: [...row.counts.values()].reduce((all, count) => all + count, 0),
      conversions: converted(row),
    }));
    const sumOf = (from: string, to: string, read: (row: ListRow) => number) =>
      [...totals.entries()].filter(([day]) => day >= from && day <= to).reduce((all, [, row]) => all + read(row), 0);
    // The 30 before are known only when Google Analytics holds every one of them: a website first collected partway
    // through them counted ten days against thirty, "up 200%" (8 December 2026). Otherwise Before is null.
    const beforeWhole = connection.oldestDay !== undefined && connection.oldestDay <= args.beforeFrom;
    const beforeHeld = beforeWhole && [...totals.keys()].some((day) => day >= args.beforeFrom && day <= args.beforeTo);

    // Each channel's figures over the 30 days, the 30 before and the 13 weeks, from the channel days the Channels screen reads.
    const byChannel = async (from: string, to: string) => {
      const points = await readDayPoints(ctx, connection, "channel", "", from, to);
      if (!points) return null;
      // Each row named as the Channels screen names it: a source and its channel, AI assistants apart (`displayOf`).
      return points.flatMap((point) => point.rows.map((row) => ({ start: point.start, name: displayOf(row.key), row })));
    };
    const now = await byChannel(args.from, args.to) ?? [];
    const before = await byChannel(args.beforeFrom, args.beforeTo);
    // The 13 weeks from the first one Google Analytics holds: a website on its first 92 days doesn't hold the first
    // whole week, and a read that starts before its oldest day reads nothing at all. A week before the read, or past
    // the newest day, is null rather than 0 (8 December 2026).
    let weekly: Awaited<ReturnType<typeof byChannel>> = null;
    let weeklyFrom: string | null = null;
    for (const week of args.weeks) {
      weekly = await byChannel(week, args.to);
      if (weekly) {
        weeklyFrom = week;
        break;
      }
    }
    const newest = connection.newestDay;
    const weekHeld = (week: string) => weeklyFrom !== null && week >= weeklyFrom && shiftDay(week, 6) <= newest;
    const names = new Set([...now, ...(before ?? [])].map((one) => one.name));
    const channels = [...names].map((name) => {
      const mine = (list: typeof now) => list.filter((one) => one.name === name);
      return {
        name,
        conversions: mine(now).reduce((all, one) => all + converted(one.row), 0),
        before: mine(before ?? []).reduce((all, one) => all + converted(one.row), 0),
        visits: mine(now).reduce((all, one) => all + one.row.visits, 0),
        weeks: args.weeks.map((week) => (weekHeld(week) ? mine(weekly ?? []).filter((one) => weekStart(one.start) === week).reduce((all, one) => all + converted(one.row), 0) : null)),
      };
    }).sort((a, b) => b.conversions - a.conversions || b.visits - a.visits || a.name.localeCompare(b.name));
    const organic = channels.find((channel) => channel.name === "Organic Search");
    const organicBefore = before ? before.filter((one) => one.name === "Organic Search").reduce((all, one) => all + one.row.visits, 0) : null;

    return {
      organicVisits: { now: organic?.visits ?? 0, before: organicBefore },
      conversions: { now: sumOf(args.from, args.to, converted), before: beforeHeld ? sumOf(args.beforeFrom, args.beforeTo, converted) : null },
      visits: sumOf(args.from, args.to, (row) => row.visits),
      // A shop as Google Analytics' Overview decides: the connection says so, or something was bought in either span.
      shop: isShop(connection.shop, sumOf(args.from, args.to, (row) => row.purchases), sumOf(args.beforeFrom, args.beforeTo, (row) => row.purchases)),
      performance,
      channels,
    };
  },
});

/** The Conversions map's ways of splitting, as its Columns menu offers them. */
const MAP_COLUMNS = ["kind", "channel", "device", "country"] as const satisfies readonly ConversionColumns[];

/** A grid with nothing held for its days: drawn as the map's own "nothing" words. */
const NO_GRID: ConversionsGrid = { hasBefore: false, columns: [], rows: [] };

/**
 * One way of splitting the Conversions map over the 30 days and the 30 before, each added up from the days Google
 * Analytics keeps: Classification from the landing pages by kind, channel from the channels, device and country from
 * the day totals. A span whose days aren't held adds nothing: the 30 days' make the grid empty, the 30 before's leave
 * every Before blank.
 */
export const conversionsGridFigures = internalQuery({
  args: {
    companyWebsiteId: v.id("companyWebsites"),
    columns: conversionColumnsValidator,
    from: v.string(),
    to: v.string(),
    beforeFrom: v.string(),
    beforeTo: v.string(),
  },
  returns: v.union(v.null(), v.object({ main: v.string(), grid: conversionsGridValidator })),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.companyWebsiteId);
    const connection = await connectionOf(ctx, args.companyWebsiteId);
    if (!hold || !connection?.newestDay || !READABLE.has(connection.status)) return null;
    const main = mainConsoleCountry(hold);
    const events = (connection.events ?? []).map((event) => event.eventName);
    const unitsOf = eventUnits(connection);
    const sumsOf = async (from: string, to: string): Promise<Map<string, Sums> | null> => {
      const by = new Map<string, Sums>();
      const into = (key: string) => by.get(key) ?? by.set(key, sums()).get(key)!;
      const add = async (list: DayFactList, device: string, country: string, keyOf: (row: ListRow) => string) => {
        const points = await readDayPoints(ctx, connection, list, device, from, to, country);
        if (!points) return false;
        for (const point of points) for (const row of point.rows) addRow(into(keyOf(row)), row, events, unitsOf);
        return true;
      };
      if (args.columns === "kind") return (await add("landingKind", EVERY_DEVICE, "", (row) => row.key)) ? by : null;
      // Each channel named as the Channels screen and Leads name it (`displayOf`), assistants as AI assistants whatever
      // Google filed them under: Google's own channel had put a visit from an assistant under Organic Search, so the map
      // said 152 and the report's box 151 (8 December 2026).
      if (args.columns === "channel") return (await add("channel", EVERY_DEVICE, "", (row) => displayOf(row.key))) ? by : null;
      let held = false;
      if (args.columns === "device") {
        for (const device of DEVICES) held = (await add("total", device, "", () => device)) || held;
      } else {
        for (const code of ["", ...(await countriesKeptReady(ctx, hold))]) held = (await add("total", EVERY_DEVICE, code, () => code)) || held;
      }
      return held ? by : null;
    };
    const now = await sumsOf(args.from, args.to);
    if (!now) return { main, grid: NO_GRID };
    const before = await sumsOf(args.beforeFrom, args.beforeTo);
    // A Classification's own name, saved with the report as the Reading room's names are; the rest are named on screen.
    const kinds = args.columns === "kind" ? await readPageKinds(ctx, hold._id) : null;
    const map = mapFromSums(connection, args.columns, now, before, (key) => kinds?.nameOf(key) ?? null);
    // Each conversion's everyday name, as Auto Setup wrote it (`plainName`), else named on screen as Conversions names it.
    const plain = new Map((connection.events ?? []).flatMap((event) => (event.plainName ? [[event.eventName, event.plainName] as const] : [])));
    return { main, grid: { hasBefore: before !== null, columns: map.columns, rows: map.rows.map((row) => ({ ...row, name: plain.get(row.eventName) ?? null })) } };
  },
});

/** A tracked page and the keys Google Analytics may keep its landing days under: its number, and its twin's. */
const trackedKeysValidator = v.object({ page: v.string(), keys: v.array(v.string()) });

/**
 * Each tracked page's visits that started on it and their conversions, week by week, from its days and weeks as a
 * landing page. Every key it may be kept under is added up, as a day's visits go under one key only. Null for every week
 * when Google Analytics doesn't hold the pages' days back that far, and for a week past its newest day.
 */
export const trackedPageWeeks = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), weeks: v.array(v.string()), to: v.string(), pages: v.array(trackedKeysValidator) },
  returns: v.array(v.object({ page: v.string(), visits: v.array(v.union(v.number(), v.null())), conversions: v.array(v.union(v.number(), v.null())) })),
  handler: async (ctx, args) => {
    const connection = await connectionOf(ctx, args.companyWebsiteId);
    const first = args.weeks[0];
    if (!connection?.newestDay || !READABLE.has(connection.status) || !first) return [];
    const newest = connection.newestDay;
    const counted = countedOf(connection);
    const out: Array<{ page: string; visits: Array<number | null>; conversions: Array<number | null> }> = [];
    for (const one of args.pages) {
      const byWeek = new Map<string, ListRow>();
      let held = false;
      for (const key of one.keys) {
        const points = await readPageSeries(ctx, connection, "landing", key, EVERY_DEVICE, first, args.to);
        if (!points) continue;
        held = true;
        for (const point of points) {
          const week = weekStart(point.start);
          const row = byWeek.get(week) ?? blank(week);
          addInto(row, point.row);
          byWeek.set(week, row);
        }
      }
      // A week Google Analytics holds only part of is left empty, not drawn as a drop.
      const weekly = (read: (row: ListRow) => number) => args.weeks.map((week) => {
        if (!held || shiftDay(week, 6) > newest) return null;
        const row = byWeek.get(week);
        return row ? read(row) : 0;
      });
      out.push({ page: one.page, visits: weekly((row) => row.visits), conversions: weekly((row) => conversionsOf(row, counted).conversions) });
    }
    return out;
  },
});

/** An address with a path that ends in a slash: the home page's own slash is no page's twin (`googleAnalyticsPageNumbers.ts`). */
const SLASHED_PATH = /^https?:\/\/[^/]+\/.+\/$/;
/** The same address without the slash: a path past the home page's that doesn't end in one. */
const UNSLASHED_PATH = /^https?:\/\/[^/]+\/.*[^/]$/;

/**
 * The keys a tracked page's landing days may be kept under. Google Analytics names a landing page without its trailing
 * slash, and the collection gives it the slashed address's number only while the website holds no address without it
 * (`numberPages`), so one page can have days under either number. Its address too, as days kept before page numbers were.
 */
export function trackedKeysIn(list: PageList, page: string): string[] {
  const twin = SLASHED_PATH.test(page) ? page.slice(0, -1) : UNSLASHED_PATH.test(page) ? `${page}/` : null;
  const addresses = twin ? [page, twin] : [page];
  return [...new Set(addresses.flatMap((address) => [address, refIn(list, address)]).filter((key): key is string => key !== null))];
}

async function trackedKeys(ctx: ActionCtx, companyWebsiteId: GatherInput["companyWebsiteId"], pages: readonly string[]) {
  if (pages.length === 0) return [];
  const list = await addressesOf(ctx, companyWebsiteId);
  return pages.map((page) => ({ page, keys: trackedKeysIn(list, page) }));
}

export async function gatherAnalytics(ctx: ActionCtx, input: GatherInput): Promise<AnalyticsSlice> {
  const figures = await ctx.runQuery(internal.seoReportGatherAnalytics.analyticsFigures, { companyWebsiteId: input.companyWebsiteId, ...input.dates, weeks: input.weeks });
  if (!figures) return { connected: false, ...EMPTY_ANALYTICS };
  // The Conversions map, a read for each way of splitting, so no one read holds them all.
  const grids = new Map<ConversionColumns, ConversionsGrid>();
  let main = "";
  for (const columns of MAP_COLUMNS) {
    const read = await ctx.runQuery(internal.seoReportGatherAnalytics.conversionsGridFigures, { companyWebsiteId: input.companyWebsiteId, columns, ...input.dates });
    main = read?.main ?? main;
    grids.set(columns, read?.grid ?? NO_GRID);
  }
  const gridOf = (columns: ConversionColumns) => grids.get(columns) ?? NO_GRID;
  const tracked = await ctx.runQuery(internal.seoReportGatherSearch.trackedPages, { companyWebsiteId: input.companyWebsiteId });
  const trackedWeeks = tracked.length > 0
    ? await ctx.runQuery(internal.seoReportGatherAnalytics.trackedPageWeeks, { companyWebsiteId: input.companyWebsiteId, weeks: input.weeks, to: input.dates.to, pages: await trackedKeys(ctx, input.companyWebsiteId, tracked) })
    : [];
  const top = figures.channels[0];
  // Every channel, the most conversions first: Google Analytics has about 20, far under what a table holds.
  const rows: ReportRow[] = figures.channels.slice(0, MOST_PART_ROWS)
    .map((channel) => ({ part: "channels", channel: channel.name, conversions: channel.conversions, before: channel.before, visits: channel.visits }));
  return {
    connected: true,
    organicVisits: figures.organicVisits,
    conversions: figures.conversions,
    performance: figures.performance,
    shop: figures.shop,
    leads: {
      conversions: figures.conversions,
      rate: figures.visits > 0 ? Math.round((10_000 * figures.conversions.now) / figures.visits) / 100 : null,
      topChannel: top && top.conversions > 0 ? { name: top.name, conversions: top.conversions } : null,
      weeks: input.weeks,
      channels: figures.channels.filter((channel) => channel.weeks.some((count) => (count ?? 0) > 0)).map((channel) => ({ name: channel.name, conversions: channel.weeks })),
    },
    conversionsMap: { main, kind: gridOf("kind"), channel: gridOf("channel"), device: gridOf("device"), country: gridOf("country") },
    trackedWeeks,
    rows,
  };
}
