import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalAction, internalMutation, type MutationCtx, type QueryCtx } from "./_generated/server";
import { coverageOf } from "./googleAnalyticsCoverage";
import { merged, readDayPoints } from "./googleAnalyticsHistory";
import { EVERY_DEVICE, channelKey, packList, splitChannelKey, unpackPart, type ListRow, type PackedPart } from "./googleAnalyticsLists";
import { pageChannelsOf, readPageChannelPoints } from "./googleAnalyticsPageChannels";
import { analyticsDaysFrom, pointOf, readPageSeries } from "./googleAnalyticsPageSeries";
import { addInto, blank } from "./googleAnalyticsRows";
import { DAY_FACT_LISTS, PAGE_SERIES_LISTS, type DayFactList, type PageSeriesList } from "./googleAnalyticsSchema";
import { spanKeyOf, spansToSave } from "./updateChanges";
import { HISTORY_REACH_DAYS, countryOfDayDevice, dayDevice, historyFloors } from "./utils/analyticsHistory";
import { shiftDay } from "./utils/insightFacts";
import type { Days } from "./utils/updateChanges";

/**
 * What Google Analytics' charts added up to while each finished Google update ran, and on the days it's set against
 * (google-update-lengths-plan-2026-12-19.md). Days go at 92 (the day totals at 183), so each night, before they do, the
 * run saves both totals of every update that has finished and whose days are settled: the whole website, each channel,
 * event, campaign, kind of visitor and kind of page on each device, and every page. Nothing is asked of Google.
 *
 * The save starts the clearing once it's done (`rollHistory`). A finished update is saved the night its days settle, about
 * seven weeks before they go, so a save that fails is tried again every night until then, and never holds the clearing up. A page's days past the 92 go as each night's are written, so only
 * the lists can be caught up after a long gap in collecting.
 *
 * A span is read from its days while they're held, else from its saved total, through one function a kind of list, so a chart
 * says the same before and after its days go.
 */

type Reader = { db: QueryCtx["db"] };
type Connection = Doc<"googleAnalyticsConnections">;
type SpanList = DayFactList | PageSeriesList;

/** Google may change a day's figures for two days after it (`REFETCH_DAYS`): an update's last day is settled then. */
const SETTLE_DAYS = 2;
/** Totals written on one call, each the sum of a few weeks' days for one list and device. */
const SAVED_PER_CALL = 4;
/** Pages read on one call: a tracked page's record holds 550 days, so a few dozen stay inside a call's 16 MB. */
const PAGES_PER_CALL = 25;
/** Records cleared on one call, as a pass of the pages starts over or a total passes its two years. */
const CLEARED_PER_CALL = 20;
/** Parts of one total read at most: 2,000 rows each. */
const MOST_PARTS = 50;
/** Steps one run takes before it hands on to the next, inside an action's ten minutes. */
const STEPS_PER_RUN = 200;
/** A list's day records read for one total at most, a few a day. */
const DAY_PARTS_READ = 400;

// ---------------------------------------------------------------------------
// Read
// ---------------------------------------------------------------------------

async function savedParts(ctx: Reader, holdId: Id<"companyWebsites">, list: SpanList, device: string, days: Days) {
  return await ctx.db
    .query("googleAnalyticsUpdateSpans")
    .withIndex("by_hold_list_device_span", (q) => q.eq("companyWebsiteId", holdId).eq("list", list).eq("device", device).eq("span", spanKeyOf(days)))
    .take(MOST_PARTS);
}

/** The first day a list is held for, whatever the charts draw; every device's, as a quiet device misses days of its own. */
async function firstDayHeld(ctx: Reader, holdId: Id<"companyWebsites">, list: DayFactList, country: string): Promise<string | undefined> {
  const first = await ctx.db
    .query("googleAnalyticsDays")
    .withIndex("by_hold_list_device_day", (q) => q.eq("companyWebsiteId", holdId).eq("list", list).eq("device", dayDevice(EVERY_DEVICE, country)))
    .first();
  return first?.day;
}

/** One day list's rows added up over a span, from its days alone; null unless every day is held. */
async function daysAddedUp(ctx: Reader, connection: Connection, list: DayFactList, device: string, days: Days, country: string): Promise<ListRow[] | null> {
  const points = await readDayPoints(ctx, connection, list, device, days.from, days.to, country);
  if (points?.length && points.every((point) => point.grain === "day")) return merged(points.flatMap((point) => point.rows));
  // Days still held past where the charts draw them as days: the day totals, kept for 183, and any list's after a gap in
  // collecting, whose newest day has moved on before its old days are cleared.
  const { newestDay } = coverageOf(connection, country);
  const first = await firstDayHeld(ctx, connection.companyWebsiteId, list, country);
  if (!newestDay || !first || days.from < first || days.to > newestDay) return null;
  const held = await ctx.db
    .query("googleAnalyticsDays")
    .withIndex("by_hold_list_device_day", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("list", list).eq("device", dayDevice(device, country)).gte("day", days.from).lte("day", days.to))
    .take(DAY_PARTS_READ);
  // More than one call reads: left out, never added up in part.
  if (held.length === DAY_PARTS_READ) return null;
  return merged(held.flatMap((day) => unpackPart(day as PackedPart)));
}

/** One day list's rows added up over a span, from its days or its saved total; null when neither is held. */
export async function listSpan(ctx: Reader, connection: Connection, list: DayFactList, device: string, days: Days, country = ""): Promise<ListRow[] | null> {
  const added = await daysAddedUp(ctx, connection, list, device, days, country);
  if (added) return added;
  const saved = await savedParts(ctx, connection.companyWebsiteId, list, dayDevice(device, country), days);
  return saved.length > 0 ? saved.flatMap((part) => unpackPart(part as PackedPart)) : null;
}

/** A page's saved rows in a span, keyed by what's beside the page (its channel); null when the span's pages weren't saved. */
async function savedPage(ctx: Reader, connection: Connection, list: PageSeriesList, page: string, device: string, days: Days): Promise<ListRow[] | null> {
  // Noted by the nightly save for every home country, or by the fill of past updates for each (`savedMark`).
  const marks = connection.pageSpansSaved ?? [];
  if (!marks.includes(spanKeyOf(days)) && !marks.includes(`${device.slice(1)}|${spanKeyOf(days)}`)) return null;
  // Saved for every device together, in each home country kept ready that night: one device, or a country added since, isn't held.
  if (device !== EVERY_DEVICE && !device.startsWith("|")) return null;
  if (device !== EVERY_DEVICE && (await savedParts(ctx, connection.companyWebsiteId, list, device, days)).length === 0) return null;
  const parts = () => ctx.db
    .query("googleAnalyticsUpdateSpans");
  const at = { hold: connection.companyWebsiteId, span: spanKeyOf(days) };
  // Pages are in order, so a page's rows are in the last part that starts at or before it, and any that start inside it.
  const before = await parts()
    .withIndex("by_hold_list_device_span", (q) => q.eq("companyWebsiteId", at.hold).eq("list", list).eq("device", device).eq("span", at.span).lte("firstKey", page))
    .order("desc")
    .first();
  const after = await parts()
    .withIndex("by_hold_list_device_span", (q) => q.eq("companyWebsiteId", at.hold).eq("list", list).eq("device", device).eq("span", at.span).gt("firstKey", page).lt("firstKey", `${page}\uffff`))
    .take(MOST_PARTS);
  return [...(before ? [before] : []), ...after].flatMap((part) => unpackPart(part as PackedPart)).flatMap((row) => {
    const { channel, source } = splitChannelKey(row.key);
    return channel === page ? [{ ...row, key: source }] : [];
  });
}

/** One page's figures over a span, with and without its closing slash; null when neither its days nor its total is held. */
export async function pageSpan(ctx: Reader, connection: Connection, list: "landing" | "page", refs: readonly string[], device: string, days: Days, country = ""): Promise<ListRow | null> {
  const daysFrom = await analyticsDaysFrom(ctx, connection, refs, country);
  const total = blank("");
  const points = daysFrom !== null && days.from >= daysFrom ? await readPageSeries(ctx, connection, list, refs, device, days.from, days.to, country, daysFrom) : null;
  if (points?.length && points.every((point) => point.grain === "day")) {
    for (const point of points) addInto(total, point.row);
    return total;
  }
  for (const ref of refs) {
    const saved = await savedPage(ctx, connection, list, ref, dayDevice(device, country), days);
    if (!saved) return null;
    for (const row of saved) addInto(total, row);
  }
  return total;
}

/** A page's visits by channel over a span, as its explorer draws them (`readPageChannelPoints`); null when not held. Every device only. */
export async function pageChannelSpan(ctx: Reader, connection: Connection, refs: readonly string[], days: Days, country = ""): Promise<Map<string, ListRow> | null> {
  const daysFrom = await analyticsDaysFrom(ctx, connection, refs, country);
  if (daysFrom !== null && days.from >= daysFrom) {
    const { heldFrom, points } = await readPageChannelPoints(ctx, connection, refs, days.from, days.to, country, daysFrom);
    if (heldFrom !== null && days.from >= heldFrom && points.length > 0 && points.every((point) => point.grain === "day")) {
      const channels = new Map<string, ListRow>();
      for (const point of points) for (const [channel, row] of point.channels) addInto(channels.get(channel) ?? channels.set(channel, blank(channel)).get(channel)!, row);
      return channels;
    }
  }
  // Saved before the pages were kept by channel: nothing to say.
  if ((await savedParts(ctx, connection.companyWebsiteId, "landingChannel", dayDevice(EVERY_DEVICE, country), days)).length === 0) return null;
  const filed = new Map<string, ListRow>();
  const assistants = new Map<string, ListRow>();
  const add = (into: Map<string, ListRow>, key: string, row: ListRow) => addInto(into.get(key) ?? into.set(key, blank(key)).get(key)!, row);
  for (const ref of refs) {
    const [channelRows, assistantRows] = [
      await savedPage(ctx, connection, "landingChannel", ref, dayDevice(EVERY_DEVICE, country), days),
      await savedPage(ctx, connection, "landingAssistant", ref, dayDevice(EVERY_DEVICE, country), days),
    ];
    if (!channelRows || !assistantRows) return null;
    for (const row of channelRows) add(filed, row.key, row);
    for (const row of assistantRows) add(assistants, splitChannelKey(row.key).channel, row);
  }
  return pageChannelsOf(filed, assistants);
}

// ---------------------------------------------------------------------------
// Save
// ---------------------------------------------------------------------------

async function writeTotal(ctx: MutationCtx, holdId: Id<"companyWebsites">, list: SpanList, device: string, days: Days, rows: readonly ListRow[], byPage: boolean) {
  const events = [...new Set(rows.flatMap((row) => [...row.counts.keys()]))];
  // A page list in its keys' order, so a page is found by the part it's in (`savedPage`).
  for (const [part, packed] of packList(byPage ? "series" : list, rows, events).entries()) {
    await ctx.db.insert("googleAnalyticsUpdateSpans", {
      companyWebsiteId: holdId, list, device, span: spanKeyOf(days), to: days.to, firstKey: byPage ? packed.keys[0] ?? "" : String(part).padStart(4, "0"), ...packed,
    });
  }
}

/** Every device and home country a day list is kept for, as its records name them. */
async function devicesOf(ctx: Reader, holdId: Id<"companyWebsites">, list: DayFactList): Promise<string[]> {
  const devices: string[] = [];
  for (;;) {
    const last = devices.at(-1);
    const next = await ctx.db
      .query("googleAnalyticsDays")
      .withIndex("by_hold_list_device_day", (q) => (last === undefined
        ? q.eq("companyWebsiteId", holdId).eq("list", list)
        : q.eq("companyWebsiteId", holdId).eq("list", list).gt("device", last)))
      .first();
    if (!next) return devices;
    devices.push(next.device);
  }
}

/** The pages' pass: which list it's on and where in it; its spans are those it started with. */
const pagesPassValidator = v.object({ spans: v.array(v.object({ from: v.string(), to: v.string() })), list: v.number(), cursor: v.union(v.string(), v.null()), clearing: v.boolean() });

/**
 * The night's save, a step at a time, and then the past rolled on. A step that fails is logged and the past is rolled on all
 * the same: the totals are tried again the next night, about seven weeks before their days go.
 */
export const saveUpdateSpans = internalAction({
  args: { companyWebsiteId: v.id("companyWebsites"), newest: v.string(), pages: v.optional(pagesPassValidator) },
  returns: v.null(),
  handler: async (ctx, args) => {
    let pages = args.pages;
    try {
      for (let step = 0; step < STEPS_PER_RUN; step += 1) {
        const next: { done: boolean; pages?: PagesPass } = await ctx.runMutation(internal.googleAnalyticsUpdateSpans.saveStep, { companyWebsiteId: args.companyWebsiteId, newest: args.newest, ...(pages ? { pages } : {}) });
        if (next.done) {
          await ctx.runMutation(internal.googleAnalyticsHistory.rollHistory, { companyWebsiteId: args.companyWebsiteId, newest: args.newest });
          return null;
        }
        pages = next.pages;
      }
      await ctx.scheduler.runAfter(0, internal.googleAnalyticsUpdateSpans.saveUpdateSpans, { companyWebsiteId: args.companyWebsiteId, newest: args.newest, ...(pages ? { pages } : {}) });
    } catch (error) {
      console.error(`Google update totals not saved for ${args.companyWebsiteId}; the next run tries again.`, error);
      await ctx.runMutation(internal.googleAnalyticsHistory.rollHistory, { companyWebsiteId: args.companyWebsiteId, newest: args.newest });
    }
    return null;
  },
});

/** One step of it: a few totals, or a batch of pages. Done once nothing is left to save. */
export const saveStep = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), newest: v.string(), pages: v.optional(pagesPassValidator) },
  returns: v.object({ done: v.boolean(), pages: v.optional(pagesPassValidator) }),
  handler: async (ctx, args): Promise<{ done: boolean; pages?: PagesPass }> => {
    const holdId = args.companyWebsiteId;
    const connection = await ctx.db.query("googleAnalyticsConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
    if (!connection || connection.clearing) return { done: true };
    if (args.pages) {
      const next = await savePages(ctx, connection, args.pages, args.newest);
      if (next) return { done: false, pages: next };
    } else {
      if (await saveLists(ctx, connection)) return { done: false };
      const floor = historyFloors(args.newest).day;
      const spans = (await spansToSave(ctx, args.newest, SETTLE_DAYS))
        .filter((days) => days.from >= floor && connection.pageHistoryFrom !== undefined && days.from >= connection.pageHistoryFrom && !connection.pageSpansSaved?.includes(spanKeyOf(days)));
      if (spans.length > 0) return { done: false, pages: { spans, list: 0, cursor: null, clearing: true } };
    }
    const old = await ctx.db
      .query("googleAnalyticsUpdateSpans")
      .withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", holdId).lt("to", shiftDay(args.newest, -HISTORY_REACH_DAYS)))
      .take(CLEARED_PER_CALL);
    for (const row of old) await ctx.db.delete(row._id);
    return { done: true };
  },
});

/** A few of the day lists' missing totals; true when it stopped with more to do. */
async function saveLists(ctx: MutationCtx, connection: Connection): Promise<boolean> {
  let saved = 0;
  for (const list of DAY_FACT_LISTS) {
    for (const device of await devicesOf(ctx, connection.companyWebsiteId, list)) {
      const country = countryOfDayDevice(device);
      const { newestDay } = coverageOf(connection, country);
      if (!newestDay) continue;
      for (const days of await spansToSave(ctx, newestDay, SETTLE_DAYS)) {
        if ((await savedParts(ctx, connection.companyWebsiteId, list, device, days)).length > 0) continue;
        const rows = await daysAddedUp(ctx, connection, list, country ? device.slice(0, device.indexOf("|")) : device, days, country);
        if (!rows) continue;
        await writeTotal(ctx, connection.companyWebsiteId, list, device, days, rows, false);
        saved += 1;
        if (saved >= SAVED_PER_CALL) return true;
      }
    }
  }
  return false;
}

type PagesPass = { spans: Days[]; list: number; cursor: string | null; clearing: boolean };

/** A batch of pages' totals for every span of the pass; the next batch, or null once every list is done and noted. */
async function savePages(ctx: MutationCtx, connection: Connection, pass: PagesPass, newest: string): Promise<PagesPass | null> {
  const holdId = connection.companyWebsiteId;
  if (pass.clearing) {
    // What a pass stopped part way left: pages kept in two batches' parts couldn't be found.
    for (const days of pass.spans) {
      const left = await ctx.db
        .query("googleAnalyticsUpdateSpans")
        .withIndex("by_hold_span", (q) => q.eq("companyWebsiteId", holdId).eq("span", spanKeyOf(days)))
        .filter((q) => q.or(...PAGE_SERIES_LISTS.map((list) => q.eq(q.field("list"), list))))
        .take(CLEARED_PER_CALL);
      for (const row of left) await ctx.db.delete(row._id);
      if (left.length === CLEARED_PER_CALL) return pass;
    }
    return { ...pass, clearing: false };
  }
  const list = PAGE_SERIES_LISTS[pass.list];
  const batch = await ctx.db
    .query("googleAnalyticsPageSeries")
    .withIndex("by_hold_list_page_device", (q) => q.eq("companyWebsiteId", holdId).eq("list", list))
    .paginate({ cursor: pass.cursor, numItems: PAGES_PER_CALL });
  // Every device together, for the main home country and each other: a page's one device is kept for the days alone.
  const byDevice = new Map<string, Map<string, ListRow[]>>();
  for (const record of batch.page) {
    if (record.device !== EVERY_DEVICE && !record.device.startsWith("|")) continue;
    for (const row of unpackPart(record as PackedPart)) {
      const { channel: when, source: beside } = splitChannelKey(row.key);
      const point = pointOf(when);
      if (point.grain !== "day") continue;
      for (const days of pass.spans) {
        if (point.start < days.from || point.start > days.to) continue;
        const spans = byDevice.get(record.device) ?? byDevice.set(record.device, new Map()).get(record.device)!;
        spans.set(spanKeyOf(days), [...(spans.get(spanKeyOf(days)) ?? []), { ...row, key: beside ? channelKey(record.page, beside) : record.page }]);
      }
    }
  }
  for (const [device, spans] of byDevice) {
    for (const days of pass.spans) {
      const rows = spans.get(spanKeyOf(days));
      if (rows) await writeTotal(ctx, holdId, list, device, days, merged(rows), true);
    }
  }
  if (!batch.isDone) return { ...pass, cursor: batch.continueCursor };
  if (pass.list + 1 < PAGE_SERIES_LISTS.length) return { ...pass, list: pass.list + 1, cursor: null };
  // Noted only once every page is in, and forgotten with the totals at two years.
  const kept = new Set((await spansToSave(ctx, newest, 0)).map(spanKeyOf));
  await ctx.db.patch(connection._id, { pageSpansSaved: [...new Set([...(connection.pageSpansSaved ?? []), ...pass.spans.map(spanKeyOf)])].filter((span) => kept.has(span.slice(span.lastIndexOf("|") + 1))), updatedAt: Date.now() });
  return null;
}
