import { PART_ROWS } from "./utils/searchConsolePacks";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type ActionCtx, type MutationCtx, type QueryCtx } from "./_generated/server";
import { PAGE_SERIES_LISTS, analyticsPackedRows, pageSeriesListValidator, type PageSeriesList } from "./googleAnalyticsSchema";
import { EVERY_DEVICE, channelKey, groupKeys, packList, slotKey, splitChannelKey, unpackPart, type Lead, type ListRow, type PackedPart } from "./googleAnalyticsLists";
import { addInto, blank } from "./googleAnalyticsRows";
import { askList, conversionTargetOf, countryIdOf, failed, openSession, type CollectTarget, type Session, type StepResult } from "./googleAnalyticsCollect";
import { beginFillStep, fillStops, type FillArgs, type FillOutcome } from "./googleAnalyticsHistory";
import { fillReachedOf, withoutReached } from "./googleAnalyticsFillAfter";
import { numberPages } from "./googleAnalyticsPageNumbers";
import { coverageOf, withCoverage } from "./googleAnalyticsCoverage";
import { shiftDay } from "./searchConsoleDays";
import { trackedKeys } from "./searchConsoleTracking";
import { HISTORY_REACH_DAYS, countryOfDayDevice, dayDevice, daysIn, grainEnd, historyFloors, homeOf, monthOfWeek, pointsBetween, trackedDayFloor, type Grain } from "./utils/analyticsHistory";
import { normalisePage } from "./utils/pageClassification";
import { monthStart, weekStart } from "./utils/searchConsolePacks";
import { decodePages } from "./holdPageRefs";

/**
 * Each page over time (docs/plans/active/ga-stored-figures-plan.md SF5):
 * as a landing page and as a page viewed, every device and each, a day for 90
 * days, a week to 12 months, a month to two years — one record a page, list
 * and device, so a page's own chart reads only its own. Each run adds its new
 * days once the page store is filled (`fillPageHistory`, on Anthony's go,
 * SF9), and reshapes the record as it writes; a page quiet for two years goes.
 */

type Reader = { db: QueryCtx["db"] };
export type SeriesList = "landing" | "page";
export const SERIES_LISTS: readonly SeriesList[] = ["landing", "page"];
/**
 * Each page as a landing page by channel, every device (page-conversion-explorer-plan.md): Google's channel, and the
 * AI assistants' visits by their source beside it, so a page's chart can draw each channel over time.
 */
export type ChannelSeriesList = "landingChannel" | "landingAssistant";
export const CHANNEL_SERIES_LISTS: readonly ChannelSeriesList[] = ["landingChannel", "landingAssistant"];

/** Records written by one call, at most. */
const RECORDS_PER_WRITE = 100;
/**
 * Packed figures written by one call, at most, in characters (collection-reliability-plan.md, RR3): a page's
 * record holds every event a website counts, for each point, so a record's size grows with the website's
 * events, and 100 of a big shop's were several megabytes a call — read once and written once.
 */
const CHARACTERS_PER_WRITE = 1_000_000;
/** Records cleared by one call of the sweep. */
const SWEPT_PER_CALL = 200;

/** A point's key in a page's record: a day as itself, a week or a month marked. */
export function pointKey(grain: Grain, start: string): string {
  return grain === "day" ? start : `${grain === "week" ? "w" : "m"}:${start}`;
}

export function pointOf(key: string): { grain: Grain; start: string } {
  if (key.startsWith("w:")) return { grain: "week", start: key.slice(2) };
  if (key.startsWith("m:")) return { grain: "month", start: key.slice(2) };
  return { grain: "day", start: key };
}

/**
 * A page's points reshaped to the rule as of `newest`: a day past 90 into its
 * week, a week past a year into the month it starts in, anything past two
 * years gone; points that land on one key added up. A point keyed with more
 * beside it — a channel, by channel (`CHANNEL_SERIES_LISTS`) — keeps it.
 * `daysFrom`, the first day kept as a day: a tracked page's (`trackedDayFloor`),
 * whose older days go to their months.
 */
export function reshaped(rows: readonly ListRow[], newest: string, daysFrom?: string): ListRow[] {
  const floors = historyFloors(newest);
  const by = new Map<string, ListRow>();
  for (const row of rows) {
    const key = homeKeyOf(row.key, newest, floors, daysFrom);
    if (key === null) continue;
    const into = by.get(key) ?? blank(key);
    addInto(into, row);
    by.set(key, into);
  }
  return [...by.values()];
}

/** The key a point's figures are kept under as of `newest` (`reshaped`), what's beside it kept; null past two years. */
function homeKeyOf(key: string, newest: string, floors: ReturnType<typeof historyFloors>, daysFrom?: string): string | null {
  const { channel: when, source: beside } = splitChannelKey(key);
  const point = pointOf(when);
  let home: { grain: Grain; start: string } | null;
  if (point.grain === "day") home = homeOf(point.start, newest, daysFrom);
  else if (point.grain === "week") home = point.start >= floors.week ? point : monthOfWeek(point.start) >= floors.month ? { grain: "month", start: monthOfWeek(point.start) } : null;
  else home = point.start >= floors.month ? point : null;
  if (!home) return null;
  return beside ? channelKey(pointKey(home.grain, home.start), beside) : pointKey(home.grain, home.start);
}

/**
 * A page's held points less those its fresh points stand for: the same keys, and, for a fresh week or month (a
 * fill's), every held point the 92 days' rule puts in it, a day kept as a day included (15 December 2026). Without it a
 * tracked page's days kept past the 92 and a fill's week over them were both counted. `dropped` says whether a day
 * kept past the 92 went: the page's days are then no longer held a year back.
 */
export function heldLessFresh(held: readonly ListRow[], fresh: readonly ListRow[], newest: string): { kept: ListRow[]; dropped: boolean } {
  const floors = historyFloors(newest);
  const freshKeys = new Set(fresh.map((row) => row.key));
  const coarse = new Set(fresh.filter((row) => pointOf(splitChannelKey(row.key).channel).grain !== "day").map((row) => row.key));
  const kept: ListRow[] = [];
  let dropped = false;
  for (const row of held) {
    if (freshKeys.has(row.key)) continue;
    if (coarse.size > 0) {
      const home = homeKeyOf(row.key, newest, floors);
      if (home !== null && coarse.has(home)) {
        if (pointOf(splitChannelKey(row.key).channel).grain === "day") dropped = true;
        continue;
      }
    }
    kept.push(row);
  }
  return { kept, dropped };
}

/** The last day a point stands for, to say when a page was last seen. */
function lastDayOf(key: string): string {
  const point = pointOf(splitChannelKey(key).channel);
  if (point.grain === "day") return point.start;
  if (point.grain === "week") return shiftDay(point.start, 6);
  return shiftDay(`${shiftDay(point.start, 32).slice(0, 7)}-01`, -1);
}

const recordValidator = v.object({
  list: pageSeriesListValidator,
  page: v.string(),
  device: v.string(),
  part: v.object(analyticsPackedRows),
});

/**
 * Pages' points written: each page's record unpacked, the fresh points put in
 * place of what they stand for (`heldLessFresh`: the same keys, and the days a
 * fill's week or month holds) or added beside them, reshaped to the rule, and
 * written back whole. A page tracked in Search Console whose days the catch-up
 * filled (`trackedDays`) keeps its days as days for 550
 * (`TRACKED_PAGE_DAYS_KEPT`), the main home country's only; every other page,
 * and one no longer tracked or filled, by the 92 days' rule.
 */
export const writePageSeries = internalMutation({
  args: { connectionId: v.id("googleAnalyticsConnections"), property: v.string(), newest: v.string(), records: v.array(recordValidator), whole: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    // Disconnected, or another property chosen, while the step ran: what it fetched is not this connection's.
    if (!connection || connection.status !== "CONNECTED" || connection.property !== args.property || connection.clearing) return null;
    const holdId = connection.companyWebsiteId;
    const now = Date.now();
    // The pages the catch-up filled, and of them those still tracked in Search Console, by the addresses their numbers
    // stand for: with none filled, nothing more is read and every page is kept by the 92 days' rule.
    const filled = filledPages(connection);
    const tracked = filled.size > 0 ? await trackedPageKeys(ctx, holdId) : new Set<string>();
    const addresses = tracked.size > 0 ? await decodePages(ctx, holdId, args.records.map((record) => record.page)) : [];
    const rolled = new Set<string>();
    for (const [at, record] of args.records.entries()) {
      const key = tracked.size > 0 ? trackedPageKey(addresses[at]) : null;
      // Another home country's records are never filled: kept by the 92 days' rule.
      const isTracked = key !== null && tracked.has(key) && filled.has(key) && countryOfDayDevice(record.device) === "";
      // A month asked whole (`wholeMonthsDue`) never goes over a tracked page's days: they already add up to the month.
      if (args.whole && isTracked) continue;
      const held = await ctx.db
        .query("googleAnalyticsPageSeries")
        .withIndex("by_hold_list_page_device", (q) => q.eq("companyWebsiteId", holdId).eq("list", record.list).eq("page", record.page).eq("device", record.device))
        .first();
      const fresh = unpackPart(record.part as PackedPart);
      const { kept, dropped } = heldLessFresh(held ? unpackPart(held as PackedPart) : [], fresh, args.newest);
      const events = [...new Set([...(held?.events ?? []), ...record.part.events])];
      // A fill's week or month over a filled page's days: the page rolls as any page's, to be filled again.
      const { rows, part, tracked: keptTracked } = keptRecord([...kept, ...fresh], events, args.newest, isTracked && !dropped);
      if (isTracked && !keptTracked && key !== null) rolled.add(key);
      const lastDay = rows.reduce((most, row) => (lastDayOf(row.key) > most ? lastDayOf(row.key) : most), "");
      if (rows.length === 0) {
        if (held) await ctx.db.delete(held._id);
      } else if (held) {
        await ctx.db.patch(held._id, { ...part, lastDay, fetchedAt: now });
      } else {
        await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: record.list, page: record.page, device: record.device, ...part, lastDay, fetchedAt: now });
      }
    }
    if (filled.size > 0) await forgetFilled(ctx, connection, tracked, rolled);
    return null;
  },
});

/**
 * Points a page's record holds at most (15 December 2026): Convex holds an array to 8,192, and a tracked page's 550
 * days by channel, a row a channel a day, can come near it. Past it the page's days roll as any page's (`keptRecord`).
 */
export const MOST_RECORD_ROWS = 8_000;
/**
 * Characters a page's record holds at most, its figures packed: Convex holds a document to 1 MB, and a big shop's
 * record carries every event it counts on each row. Past it the page's days roll as any page's (`keptRecord`).
 */
export const MOST_RECORD_CHARACTERS = 900_000;

/**
 * A page's record as kept, its points reshaped to the rule as of `newest` and packed as one part (`onePart`): a page
 * tracked in Search Console keeps its days as days for 550 (`TRACKED_PAGE_DAYS_KEPT`), unless they would pass what a
 * record holds (`MOST_RECORD_ROWS`, `MOST_RECORD_CHARACTERS`), when they roll as any page's do and `tracked` comes back
 * false, so the page is no longer counted as held a year back.
 */
export function keptRecord(rows: readonly ListRow[], events: readonly string[], newest: string, tracked: boolean): { rows: ListRow[]; part: PackedPart; tracked: boolean } {
  if (tracked) {
    const kept = reshaped(rows, newest, trackedDayFloor(newest));
    const part = onePart(packList("series", kept, events));
    if (kept.length <= MOST_RECORD_ROWS && JSON.stringify(part).length <= MOST_RECORD_CHARACTERS) return { rows: kept, part, tracked: true };
  }
  const kept = reshaped(rows, newest);
  return { rows: kept, part: onePart(packList("series", kept, events)), tracked: false };
}

/** The packed columns every part carries, and those only some lists' parts carry, the same on each part of a list. */
const PACKED_COLUMNS = ["visits", "engaged", "seconds", "views", "purchases", "revenue"] as const;
const SOME_PACKED_COLUMNS = ["people", "newPeople", "length", "times", "basket", "converting"] as const;
const EVENT_COLUMNS = ["counts", "values"] as const;
const SOME_EVENT_COLUMNS = ["eventVisits", "eventTimes"] as const;

/**
 * A record's parts as one (15 December 2026). `packList` cuts a list into parts of 2,000 rows and a page's record is
 * one part, so a tracked page's 550 days by channel would have been cut to its first 2,000. A packed column ends each
 * number (`packNumbers`), so each part's column runs straight on from the last's.
 */
export function onePart(parts: readonly PackedPart[]): PackedPart {
  if (parts.length === 1) return parts[0];
  const [first] = parts;
  const out = { keys: parts.flatMap((part) => part.keys), events: first.events } as PackedPart;
  for (const column of PACKED_COLUMNS) out[column] = parts.map((part) => part[column]).join("");
  for (const column of SOME_PACKED_COLUMNS) if (first[column] !== undefined) out[column] = parts.map((part) => part[column] ?? "").join("");
  for (const column of EVENT_COLUMNS) out[column] = first.events.map((_, at) => parts.map((part) => part[column][at] ?? "").join(""));
  for (const column of SOME_EVENT_COLUMNS) if (first[column] !== undefined) out[column] = first.events.map((_, at) => parts.map((part) => part[column]?.[at] ?? "").join(""));
  return out;
}

/** Only some pages asked of Google, by the path Google names them by: a tracked page's catch-up (`googleAnalyticsTrackedDays.ts`). */
export type OnlyPages = { landingPage?: string[]; pagePath?: string[] };

/**
 * Each page's points from one list asked of Google, led by `lead`: rows keyed
 * page then point, every device among them — for another home country (SF7)
 * asked for it alone and kept beside the main one's (`dayDevice`). `only`:
 * these pages alone.
 */
export async function askPages(ctx: ActionCtx, session: Session, target: CollectTarget, list: SeriesList, lead: Lead, range: { from: string; to: string }, country?: string, only: OnlyPages = {}) {
  const asked = await askList(session, country ? { ...target, country: countryIdOf(country) } : target, list, [lead, "deviceCategory"], range, only);
  if (!asked.ok) return asked;
  // Every page and point numbered at once, each row keyed page, then the point and the device.
  const rows: ListRow[] = [];
  for (const [group, groupRows] of asked.groups) {
    const [when, device] = groupKeys(group);
    const grain: Grain = lead === "isoYearIsoWeek" ? "week" : lead === "yearMonth" ? "month" : "day";
    for (const row of groupRows) rows.push({ ...row, key: channelKey(row.key, channelKey(pointKey(grain, when), dayDevice(device ?? EVERY_DEVICE, country))) });
  }
  const numbered = await numberPages(ctx, target, rows, list, true);
  const records = new Map<string, { list: SeriesList; page: string; device: string; rows: ListRow[] }>();
  for (const row of numbered) {
    const { channel: page, source: rest } = splitChannelKey(row.key);
    if (page === "(not set)") continue;
    const { channel: point, source: device } = splitChannelKey(rest);
    const key = `${page}|${device}`;
    const record = records.get(key) ?? { list, page, device, rows: [] };
    record.rows.push({ ...row, key: point });
    records.set(key, record);
  }
  return { ok: true as const, records: [...records.values()] };
}

/**
 * Each page's points by channel from one list asked of Google, led by `lead`: rows keyed page, then the point and
 * the channel (`landingAssistant`'s, Google's channel and the assistant's source), every device only — a page's
 * records by device times its channels would be the store's biggest (page-conversion-explorer-plan.md).
 */
export async function askPageChannels(ctx: ActionCtx, session: Session, target: CollectTarget, list: ChannelSeriesList, lead: Lead, range: { from: string; to: string }, country?: string, only: OnlyPages = {}) {
  const asked = await askList(session, country ? { ...target, country: countryIdOf(country) } : target, list, [lead], range, only);
  if (!asked.ok) return asked;
  const grain: Grain = lead === "isoYearIsoWeek" ? "week" : lead === "yearMonth" ? "month" : "day";
  const rows: ListRow[] = [];
  for (const [group, groupRows] of asked.groups) {
    const [when] = groupKeys(group);
    for (const row of groupRows) {
      const { channel: page, source: channel } = splitChannelKey(row.key);
      rows.push({ ...row, key: channelKey(page, channelKey(pointKey(grain, when), channel)) });
    }
  }
  const numbered = await numberPages(ctx, target, rows, list, true);
  const device = dayDevice(EVERY_DEVICE, country);
  const records = new Map<string, { list: PageSeriesList; page: string; device: string; rows: ListRow[] }>();
  for (const row of numbered) {
    const { channel: page, source: rest } = splitChannelKey(row.key);
    if (page === "(not set)") continue;
    const record = records.get(page) ?? { list, page, device, rows: [] };
    record.rows.push({ ...row, key: rest });
    records.set(page, record);
  }
  return { ok: true as const, records: [...records.values()] };
}

async function writeRecords(ctx: ActionCtx, target: CollectTarget, connectionId: Doc<"googleAnalyticsConnections">["_id"], newest: string, records: ReadonlyArray<{ list: PageSeriesList; page: string; device: string; rows: ListRow[] }>, whole = false) {
  for (const batch of writeBatches(records.map((record) => ({ list: record.list, page: record.page, device: record.device, part: packList("series", record.rows, target.events)[0] })))) {
    await ctx.runMutation(internal.googleAnalyticsPageSeries.writePageSeries, { connectionId, property: target.property!, newest, records: batch, ...(whole ? { whole } : {}) });
  }
}

/** Records in writes of a fixed size (RR3): at most `RECORDS_PER_WRITE` records, and `CHARACTERS_PER_WRITE` of packed figures. */
export function writeBatches<Record extends { part: object }>(records: readonly Record[], most = RECORDS_PER_WRITE, characters = CHARACTERS_PER_WRITE): Record[][] {
  const batches: Record[][] = [];
  let batch: Record[] = [];
  let size = 0;
  for (const record of records) {
    const length = JSON.stringify(record.part).length;
    if (batch.length > 0 && (batch.length >= most || size + length > characters)) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(record);
    size += length;
  }
  if (batch.length > 0) batches.push(batch);
  return batches;
}

/**
 * A run's days added to each page (SF5): both lists by day and device for the
 * days the run fetched, once the page store is filled.
 */
export async function collectPageDays(ctx: ActionCtx, session: Session, connectionId: Doc<"googleAnalyticsConnections">["_id"], target: CollectTarget, range: { from: string; to: string }, country?: string): Promise<StepResult> {
  let rows = 0;
  const newestDay = country ? target.countryHistory.find((one) => one.country === country)?.newestDay : target.newestDay;
  // As many days an ask as keep the answer small: a big website's a day at a time (ga-big-site-reliability-plan.md BR5).
  const pages = await ctx.runQuery(internal.googleAnalyticsPageSeries.pagesSeenOf, { companyWebsiteId: target.companyWebsiteId, ...(country ? { country } : {}) });
  const newest = range.to > (newestDay ?? "") ? range.to : newestDay!;
  for (const piece of spans(range.from, shiftDay(range.to, 1), nextDay, unitsPerAsk(pages))) {
    for (const list of SERIES_LISTS) {
      const asked = await askPages(ctx, session, target, list, "date", piece, country);
      if (!asked.ok) return failed(session, asked);
      rows += asked.records.reduce((sum, record) => sum + record.rows.length, 0);
      await writeRecords(ctx, target, connectionId, newest, asked.records);
    }
    // Each page by channel too, every device (page-conversion-explorer-plan.md): from the first night it is kept.
    for (const list of CHANNEL_SERIES_LISTS) {
      const asked = await askPageChannels(ctx, session, target, list, "date", piece, country);
      if (!asked.ok) return failed(session, asked);
      rows += asked.records.reduce((sum, record) => sum + record.rows.length, 0);
      await writeRecords(ctx, target, connectionId, newest, asked.records);
    }
  }
  await ctx.runMutation(internal.googleAnalyticsPageSeries.notePageChannelsFrom, { connectionId, property: target.property!, from: range.from, ...(country ? { country } : {}) });
  // The months whose weeks have all rolled in since, asked whole (`wholeMonthsDue`): once a website's months are noted.
  const reached = fillReachedOf(target, country ?? "", WHOLE_MONTHS_FILL);
  if (reached !== null) {
    const whole = await askWholeMonths(ctx, session, connectionId, target, newest, wholeMonthsDue(newest, reached), country);
    if (!whole.ok) return whole;
    rows += whole.rows;
  }
  return { ok: true, rows, requests: session.requests };
}

/**
 * Rows one ask of each page over time is kept near (ga-big-site-reliability-plan.md BR5): a page's points a unit —
 * a month, a week or a day — for each device, every device added up beside them.
 */
export const PAGE_ROWS_PER_ASK = 30_000;
const DEVICES_SPLIT = 3;

/**
 * Units of time (months, weeks or days) one ask covers for a website with
 * `pages` pages viewed in 90 days, so its answer stays near
 * `PAGE_ROWS_PER_ASK`: a 95-page website a whole span at once, a
 * 15,000-page website a unit at a time. Unknown, one at a time.
 */
export function unitsPerAsk(pages: number | null): number {
  if (!pages || pages <= 0) return 1;
  return Math.max(1, Math.floor(PAGE_ROWS_PER_ASK / (pages * DEVICES_SPLIT)));
}

/** From `from` to the day before `before`, `units` units an ask, each unit's next start given by `next`. */
function spans(from: string, before: string, next: (start: string) => string, units: number): Array<{ from: string; to: string }> {
  const out: Array<{ from: string; to: string }> = [];
  for (let start = from; start < before;) {
    let end = start;
    for (let unit = 0; unit < units && end < before; unit += 1) end = next(end);
    const stop = end < before ? end : before;
    out.push({ from: start, to: shiftDay(stop, -1) });
    start = stop;
  }
  return out;
}

const nextMonth = (day: string) => monthStart(shiftDay(monthStart(day), 32));
const nextWeek = (day: string) => shiftDay(weekStart(day), 7);
const nextDay = (day: string) => shiftDay(day, 1);

/**
 * The pieces of a page fill, oldest first (BR5, BR6): the months before the
 * year's weeks, the weeks to the 90 days, the week the 90 days begin in, and
 * the 90 days — `units` months, weeks or days an ask, so no month or week is
 * split between two asks and a big website's answer stays small.
 */
export function pageFillPieces(newest: string, units: number): Array<{ lead: Lead; from: string; to: string }> {
  const floors = historyFloors(newest);
  return [
    // The month before the year's weeks begin ends where the weeks begin, so no day is asked twice.
    ...spans(floors.month, floors.week, nextMonth, units).map((span) => ({ lead: "yearMonth" as Lead, ...span })),
    ...spans(floors.week, weekStart(floors.day), nextWeek, units).map((span) => ({ lead: "isoYearIsoWeek" as Lead, ...span })),
    // The week the 90 days begin in, its days before them as that week.
    ...(weekStart(floors.day) < floors.day ? [{ lead: "isoYearIsoWeek" as Lead, from: weekStart(floors.day), to: shiftDay(floors.day, -1) }] : []),
    ...spans(floors.day, shiftDay(newest, 1), nextDay, units).map((span) => ({ lead: "date" as Lead, ...span })),
  ];
}

/** The place of each page's months asked whole (`wholeMonthsDue`) among the fills' places: the last day of the last one. */
export const WHOLE_MONTHS_FILL = "wholeMonths";

/**
 * Each page's months asked of Google again as calendar months once every week that starts in them has rolled in (Anthony,
 * 16 December 2026: "Fix them"). A week rolls into the month it starts in (`monthOfWeek`), so a month made of weeks
 * misses its first days when it starts mid-week and holds the next month's first days when it ends mid-week: on
 * one website Google Analytics' November 2025 was 3 to 30 November, set against all of November 2026 on Insights →
 * Pages. A month asked whole takes the place of what its weeks made (`heldLessFresh`). The months after `reached`, the
 * last day of the last month asked whole, to the last that ends before the year's weeks begin: one on a night a month.
 */
export function wholeMonthsDue(newest: string, reached: string): Array<{ lead: Lead; from: string; to: string }> {
  const floors = historyFloors(newest);
  const due: Array<{ lead: Lead; from: string; to: string }> = [];
  const after = monthStart(shiftDay(reached, 1));
  for (let month = after > floors.month ? after : floors.month; ; month = nextMonth(month)) {
    const end = shiftDay(nextMonth(month), -1);
    if (end >= floors.week) break;
    due.push({ lead: "yearMonth", from: month, to: end });
  }
  return due;
}

/**
 * Each page's due months asked whole, both lists and each by channel, as the fill asks its months; each month noted once
 * written, so a step stopped part-way starts after it. `whole`: never over a tracked page's days (`writePageSeries`).
 */
export async function askWholeMonths(ctx: ActionCtx, session: Session, connectionId: Doc<"googleAnalyticsConnections">["_id"], target: CollectTarget, newest: string, due: ReadonlyArray<{ lead: Lead; from: string; to: string }>, country?: string): Promise<StepResult> {
  let rows = 0;
  for (const month of due) {
    for (const list of SERIES_LISTS) {
      const asked = await askPages(ctx, session, target, list, month.lead, month, country);
      if (!asked.ok) return failed(session, asked);
      rows += asked.records.reduce((sum, record) => sum + record.rows.length, 0);
      await writeRecords(ctx, target, connectionId, newest, asked.records, true);
    }
    for (const list of CHANNEL_SERIES_LISTS) {
      const asked = await askPageChannels(ctx, session, target, list, month.lead, month, country);
      if (!asked.ok) return failed(session, asked);
      rows += asked.records.reduce((sum, record) => sum + record.rows.length, 0);
      await writeRecords(ctx, target, connectionId, newest, asked.records, true);
    }
    await ctx.runMutation(internal.googleAnalyticsFillAfter.noteFillReached, { connectionId, property: target.property!, country: country ?? "", fill: WHOLE_MONTHS_FILL, to: month.to });
  }
  return { ok: true, rows, requests: session.requests };
}

/** Asks of Google a month asked whole takes: both lists and each by channel. */
export const WHOLE_MONTH_ASKS = SERIES_LISTS.length + CHANNEL_SERIES_LISTS.length;

/**
 * Pages viewed in a quarter, as the website's own lists hold them (BR5): last quarter's or this quarter's, the more —
 * either may be the one held (a finished period is asked again after a website becomes a shop). Null before either is.
 */
export const pagesSeenOf = internalQuery({
  args: { companyWebsiteId: v.id("companyWebsites"), country: v.optional(v.string()) },
  returns: v.union(v.number(), v.null()),
  handler: async (ctx, args) => {
    const counts: number[] = [];
    for (const period of ["last3Months"] as const) {
      const key = slotKey("page", period, "NOW", EVERY_DEVICE, args.country ?? "");
      const slot = await ctx.db.query("googleAnalyticsPeriodSlots").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("key", key)).first();
      if (!slot) continue;
      // Every part but the last is full (`packList`): only the last is read (collection-reliability-plan.md, RR3),
      // where a big website's whole list passed a query's 16 MB.
      const last = slot.parts === 0 ? null : await ctx.db
        .query("googleAnalyticsPeriods")
        .withIndex("by_hold_key_slot_part", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).eq("key", key).eq("slot", slot.slot).eq("part", slot.parts - 1))
        .first();
      counts.push(slot.parts === 0 ? 0 : (slot.parts - 1) * PART_ROWS + (last?.keys.length ?? 0));
    }
    return counts.length > 0 ? Math.max(...counts) : null;
  },
});

/**
 * A page fill's arguments: the fill's own, and `channelsOnly` for a website whose pages were filled before they were
 * kept by channel (page-conversion-explorer-plan.md) — only the lists by channel, from their own place. The validator
 * is built where the step is (`googleAnalyticsSteps.ts`): built here, it would spread the fill's before that module
 * has loaded.
 */
export type PageFillArgs = FillArgs & { channelsOnly?: boolean };

/**
 * Each page's two years asked of Google once (SF5, SF9): months, weeks and
 * days, as many an ask as keep the answer small (BR5). A step of the fill
 * (`googleAnalyticsSteps.fillPageHistory`): each piece's place is noted once
 * both lists are written, so a fill stopped part-way starts after it (BR6).
 * Run by hand only when Anthony says:
 * `npx convex run googleAnalyticsSteps:fillPageHistory '{"connectionId": "…"}'`; a website filled before its pages
 * were kept by channel takes `"channelsOnly": true`, which asks only the lists by channel.
 */
export async function fillPageHistoryStep(ctx: ActionCtx, args: PageFillArgs): Promise<FillOutcome> {
  const begun = await beginFillStep(ctx, "GA_FILL_PAGES", args);
  if (!begun.go) return begun.outcome;
  const close = async (outcome: FillOutcome) => {
    await ctx.runMutation(internal.collectionSteps.closeChain, { key: begun.watched.key, ...(begun.watched.booking !== undefined ? { booking: begun.watched.booking } : {}) });
    return outcome;
  };
  const target = await ctx.runQuery(internal.googleAnalyticsCollect.collectTarget, { connectionId: args.connectionId });
  const newestDay = args.country ? target?.countryHistory.find((one) => one.country === args.country)?.newestDay : target?.newestDay;
  if (!target?.property || !newestDay) return await close({ ok: false, pieces: 0, rows: 0, requests: 0, problem: "Not connected, or no days collected yet." });
  if (args.country && !target.others.includes(args.country)) return await close({ ok: false, pieces: 0, rows: 0, requests: 0, problem: "Not one of the website's home countries." });
  const opened = await openSession(ctx, args.connectionId);
  if (!opened.ok) return await close({ ok: false, pieces: 0, rows: 0, requests: 0, problem: opened.problem });
  const country = args.country ?? "";
  const newest = newestDay;
  const floors = historyFloors(newest);
  const pages = await ctx.runQuery(internal.googleAnalyticsPageSeries.pagesSeenOf, { companyWebsiteId: target.companyWebsiteId, ...(args.country ? { country: args.country } : {}) });
  // The second try after the platform stopped a step: a unit an ask, the smallest piece (RR1).
  const pieces = pageFillPieces(newest, begun.watched.careful ? 1 : unitsPerAsk(pages));
  let rows = 0;
  const step = fillStops(
    ctx,
    begun.again,
    args.nightFrom,
    () => ({ pieces: pieces.length, rows, requests: opened.session.requests }),
    begun.watched,
  );
  // A page fill asks both lists and each by channel; a channels-only fill, the lists by channel from its own place.
  const fill = args.channelsOnly ? PAGE_CHANNELS_FILL : PAGES_FILL;
  const reached = fillReachedOf(target, country, fill);
  for (const piece of pieces) {
    if (piece.from > piece.to || (reached && piece.to <= reached)) continue;
    if (step.timeUp()) return await step.handOn();
    for (const list of args.channelsOnly ? [] : SERIES_LISTS) {
      const asked = await askPages(ctx, opened.session, target, list, piece.lead, piece, args.country);
      if (!asked.ok) return await step.stopped(failed(opened.session, asked));
      rows += asked.records.reduce((sum, record) => sum + record.rows.length, 0);
      await writeRecords(ctx, target, args.connectionId, newest, asked.records);
    }
    for (const list of CHANNEL_SERIES_LISTS) {
      const asked = await askPageChannels(ctx, opened.session, target, list, piece.lead, piece, args.country);
      if (!asked.ok) return await step.stopped(failed(opened.session, asked));
      rows += asked.records.reduce((sum, record) => sum + record.rows.length, 0);
      await writeRecords(ctx, target, args.connectionId, newest, asked.records);
    }
    await ctx.runMutation(internal.googleAnalyticsFillAfter.noteFillReached, { connectionId: args.connectionId, property: target.property, country, fill, to: piece.to });
    await step.piece(`each page${args.channelsOnly ? " by channel" : ""}, to ${piece.to}`, args);
  }
  const held = { connectionId: args.connectionId, property: target.property, from: floors.month, ...(args.country ? { country: args.country } : {}) };
  // Its months are whole up to the one its weeks begin in, which the nightly asks whole once its weeks have rolled in.
  if (!args.channelsOnly) await ctx.runMutation(internal.googleAnalyticsFillAfter.noteFillReached, { connectionId: args.connectionId, property: target.property, country, fill: WHOLE_MONTHS_FILL, to: shiftDay(monthStart(floors.week), -1) });
  if (!args.channelsOnly) await ctx.runMutation(internal.googleAnalyticsPageSeries.notePagesHeld, held);
  await ctx.runMutation(internal.googleAnalyticsPageSeries.notePageChannelsFrom, { ...held, filled: true });
  return await step.done({ ok: true, pieces: pieces.length, rows, requests: opened.session.requests });
}

/** The page fill's name among the fills' places (BR6), and the channels-only fill's. */
export const PAGES_FILL = "pages";
export const PAGE_CHANNELS_FILL = "pageChannels";

/**
 * The first day each page is held from by channel (page-conversion-explorer-plan.md): the earliest a night's
 * collection kept, or the start of the two years once a fill has run (`filled`), when its place is no longer needed.
 */
export const notePageChannelsFrom = internalMutation({
  args: { connectionId: v.id("googleAnalyticsConnections"), property: v.string(), from: v.string(), country: v.optional(v.string()), filled: v.optional(v.boolean()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.property !== args.property) return null;
    const held = coverageOf(connection, args.country ?? "").pageChannelsFrom;
    const from = held && held < args.from ? held : args.from;
    if (from === held && !args.filled) return null;
    const fillsReached = args.filled ? withoutReached(connection, args.country ?? "", [PAGE_CHANNELS_FILL]) : connection.fillsReached;
    await ctx.db.patch(connection._id, args.country
      ? { countryHistory: withCoverage(connection, args.country, { pageChannelsFrom: from }), fillsReached, updatedAt: Date.now() }
      : { pageChannelsFrom: from, fillsReached, updatedAt: Date.now() });
    return null;
  },
});

export const notePagesHeld = internalMutation({
  args: { connectionId: v.id("googleAnalyticsConnections"), property: v.string(), from: v.string(), country: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.property !== args.property) return null;
    // Filled: its place is no longer needed (BR6).
    const fillsReached = withoutReached(connection, args.country ?? "", [PAGES_FILL]);
    await ctx.db.patch(connection._id, args.country
      ? { countryHistory: withCoverage(connection, args.country, { pageHistoryFrom: args.from }), fillsReached, updatedAt: Date.now() }
      : { pageHistoryFrom: args.from, fillsReached, updatedAt: Date.now() });
    return null;
  },
});

/** Pages with nothing in two years, a batch at a time: their records go (the keep rule). */
export const dropOldPageSeries = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), newest: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const oldest = shiftDay(args.newest, -(HISTORY_REACH_DAYS - 1));
    const stale = await ctx.db
      .query("googleAnalyticsPageSeries")
      .withIndex("by_hold_last", (q) => q.eq("companyWebsiteId", args.companyWebsiteId).lt("lastDay", oldest))
      .take(SWEPT_PER_CALL);
    for (const row of stale) await ctx.db.delete(row._id);
    if (stale.length === SWEPT_PER_CALL) await ctx.scheduler.runAfter(0, internal.googleAnalyticsPageSeries.dropOldPageSeries, args);
    return null;
  },
});

/**
 * A page's rows kept under two numbers, its address with and without the closing slash, each day counted once
 * (15 December 2026). Once Google's landing rows name the address without the slash, `numberPages` files them under
 * that number, and the first number keeps the days it held. Both were added, so a recount that wrote 14 September to
 * 14 November under the newer number counted those days twice on /ai-agency/'s chart (55 visits in November, where
 * Google Analytics says 35). Every row of the record begun last counts; an older record's rows count only for days
 * before it begins, and only where no newer record holds the same dates.
 *
 * A record begins at its first day or week: a month asked whole (`wholeMonthsDue`, 16 December 2026) is written under
 * the number Google's rows name now, long before that number's days begin. Counted from that month, the newer number
 * cut the first's weeks from December 2025 to September 2026, and /ai-agency/ read no visits for nine months. A month
 * both numbers hold counts once, the newer's. `pointOfRow` gives a row's point: its grain and first day.
 */
export function onceEachDay(records: ReadonlyArray<readonly ListRow[]>, pointOfRow: (row: ListRow) => { grain: Grain; start: string }): ListRow[] {
  const begins = (rows: readonly ListRow[]) => {
    const finer = rows.map(pointOfRow).filter((point) => point.grain !== "month");
    return (finer.length > 0 ? finer : rows.map(pointOfRow)).reduce((first, point) => (point.start < first ? point.start : first), "9999-12-31");
  };
  const ordered = records.filter((rows) => rows.length > 0).map((rows) => ({ rows, from: begins(rows) })).sort((a, b) => b.from.localeCompare(a.from));
  const out: ListRow[] = [];
  let cut = "9999-12-31";
  // Every day a newer record holds, a week or month as each of its days.
  const held = new Set<string>();
  const daysOf = (point: { grain: Grain; start: string }) => {
    const days = [point.start];
    for (let day = point.start, end = grainEnd(point.grain, point.start); day < end; days.push(day)) day = shiftDay(day, 1);
    return days;
  };
  for (const record of ordered) {
    for (const row of record.rows) {
      const point = pointOfRow(row);
      if (point.start < cut && !daysOf(point).some((day) => held.has(day))) out.push(row);
    }
    for (const row of record.rows) for (const day of daysOf(pointOfRow(row))) held.add(day);
    if (record.from < cut) cut = record.from;
  }
  return out;
}

/** Page numbers grouped by page: the numbers of an address with and without its closing slash together. */
export async function twinGroups(ctx: Reader, holdId: Doc<"googleAnalyticsConnections">["companyWebsiteId"], refs: readonly string[]): Promise<string[][]> {
  const unique = [...new Set(refs)];
  return groupTwins(unique, await decodePages(ctx, holdId, unique));
}

/** Numbers grouped by their addresses (`addresses[i]` is `refs[i]`'s) with and without the closing slash. */
export function groupTwins(refs: readonly string[], addresses: readonly string[]): string[][] {
  const groups = new Map<string, string[]>();
  refs.forEach((ref, index) => {
    const address = addresses[index] ?? ref;
    const key = address.length > 1 && address.endsWith("/") ? address.slice(0, -1) : address;
    groups.set(key, [...(groups.get(key) ?? []), ref]);
  });
  return [...groups.values()];
}

/** A page's point over a chart's dates. */
export type PagePoint = { grain: Grain; start: string; end: string; row: ListRow };

/**
 * One page over `from` to `to`, a point at the finest grain held for each
 * date (SF2b) — every point the record holds within a point's days added into
 * it, however old the record — or null before the page store is filled.
 * `daysFrom`, the first day drawn as a day: the 92 days' first unless given; a
 * chart that draws a tracked page's year back gives `analyticsDaysFrom`'s.
 */
export async function readPageSeries(ctx: Reader, connection: Doc<"googleAnalyticsConnections">, list: SeriesList, page: string | readonly string[], device: string, from: string, to: string, country = "", daysFrom?: string): Promise<PagePoint[] | null> {
  const { newestDay: newest, pageHistoryFrom } = coverageOf(connection, country);
  if (!newest || !pageHistoryFrom) return null;
  const heldFrom = pageHistoryFrom > historyFloors(newest).month ? pageHistoryFrom : historyFloors(newest).month;
  if (from < heldFrom) return null;
  // One page's numbers (with and without its closing slash) read together, each day once (`onceEachDay`).
  const records: ListRow[][] = [];
  for (const one of typeof page === "string" ? [page] : [...new Set(page)]) {
    const record = await ctx.db
      .query("googleAnalyticsPageSeries")
      .withIndex("by_hold_list_page_device", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("list", list).eq("page", one).eq("device", dayDevice(device, country)))
      .first();
    records.push(record ? unpackPart(record as PackedPart) : []);
  }
  const held = onceEachDay(records, (row) => pointOf(row.key));
  const points = pointsBetween(from, to, newest, daysFrom).map((point) => ({ ...point, row: blank(point.start) }));
  for (const row of held) {
    const day = pointOf(row.key).start;
    const point = points.find((one) => day >= one.start && day <= one.end);
    if (point) addInto(point.row, row);
  }
  return points;
}

// ---------------------------------------------------------------------------------------------------------------------
// A tracked page's days a year back (Anthony, 15 December 2026: every chart with Compare with offers the same dates
// last year, and "it will be every page but today its tracked pages only")
// ---------------------------------------------------------------------------------------------------------------------

/**
 * A page's key among the pages tracked in Search Console: its path, lower case, with no host, query or `#`, and its
 * closing slash off ("/" stays), as Insights → Pages marks a page tracked (`insightsPagesRead.pageKey`), so the page
 * Analytics names `/ai-agency` is the tracked `https://www.example.com/ai-agency/`.
 */
export function trackedPageKey(address: string): string {
  const path = normalisePage(address);
  return path.length > 1 ? path.replace(/\/+$/, "") || "/" : path;
}

/** The pages the company tracks in Search Console on the website (`trackedKeys`), by `trackedPageKey`. */
export async function trackedPageKeys(ctx: Reader, holdId: Id<"companyWebsites">): Promise<Set<string>> {
  return new Set((await trackedKeys(ctx, holdId, "page")).map(trackedPageKey));
}

/**
 * The tracked pages whose days the catch-up filled, by key, and the first day it filled: none filled before the
 * figures were last cleared, as a new property's or home country's figures are collected afresh (`backfilledAt`).
 */
function filledPages(connection: Doc<"googleAnalyticsConnections">): Map<string, string> {
  const since = connection.backfilledAt;
  if (since === undefined) return new Map();
  return new Map((connection.trackedDays ?? []).filter((entry) => entry.at >= since).map((entry) => [trackedPageKey(entry.page), entry.from]));
}

/** Tracked pages no longer held a year back, taken off: no longer tracked, or rolled as any page's (`keptRecord`). */
async function forgetFilled(ctx: MutationCtx, connection: Doc<"googleAnalyticsConnections">, tracked: ReadonlySet<string>, rolled: ReadonlySet<string>) {
  const entries = connection.trackedDays ?? [];
  const kept = entries.filter((entry) => tracked.has(trackedPageKey(entry.page)) && !rolled.has(trackedPageKey(entry.page)));
  if (kept.length < entries.length) await ctx.db.patch(connection._id, { trackedDays: kept.length > 0 ? kept : undefined, updatedAt: Date.now() });
}

/**
 * Why a page's same dates last year aren't held at the step a chart draws them: "coarse" when they're kept, but only as
 * totals coarser than the step (a month's on a chart drawn by the day); else "untracked" when none of its numbers is
 * tracked in Search Console, "notFilled" when one is (its days not filled yet, or the dates before what's kept). The
 * explorer gives one whenever its year isn't held, whatever the reason, and null only when it is, or with no figures
 * for the dates at all (`readPageChannelExplorer`).
 */
export type YearMissing = "untracked" | "notFilled" | "coarse";
export const yearMissingValidator = v.union(v.null(), v.literal("untracked"), v.literal("notFilled"), v.literal("coarse"));

/**
 * How far back these page numbers are held day by day (15 December 2026). `daysFrom` is the first day held as a day:
 * 550 days back for a page tracked in Search Console whose days the catch-up filled (`trackedDays`), or from the day
 * it filled them, and 92 days back for any other page; the latest of them for several pages; null with nothing
 * collected. `tracked` says whether any of them is tracked. The main home country's only: another's are never filled.
 */
export async function analyticsDaysHeld(ctx: Reader, connection: Doc<"googleAnalyticsConnections">, refs: readonly string[], country = ""): Promise<{ daysFrom: string | null; tracked: boolean }> {
  const newest = coverageOf(connection, country).newestDay;
  if (!newest) return { daysFrom: null, tracked: false };
  const normal = historyFloors(newest).day;
  const pages = [...new Set(refs.filter((ref) => ref !== ""))];
  const tracked = pages.length > 0 ? await trackedPageKeys(ctx, connection.companyWebsiteId) : new Set<string>();
  if (tracked.size === 0) return { daysFrom: normal, tracked: false };
  const keys = [...new Set((await decodePages(ctx, connection.companyWebsiteId, pages)).map(trackedPageKey))];
  const filled = country ? new Map<string, string>() : filledPages(connection);
  const floor = trackedDayFloor(newest);
  const fromOf = (key: string) => {
    const at = tracked.has(key) ? filled.get(key) : undefined;
    return at === undefined ? normal : at > floor ? at : floor;
  };
  return { daysFrom: keys.map(fromOf).reduce((latest, day) => (day > latest ? day : latest), floor), tracked: keys.some((key) => tracked.has(key)) };
}

/** The first day these page numbers are held as days (`analyticsDaysHeld`): pass it to `readPageSeries` or `readPageChannelPoints` to draw them so. */
export async function analyticsDaysFrom(ctx: Reader, connection: Doc<"googleAnalyticsConnections">, refs: readonly string[], country = ""): Promise<string | null> {
  return (await analyticsDaysHeld(ctx, connection, refs, country)).daysFrom;
}

/**
 * Why these page numbers aren't held a day at a time from `from`: null when they are, "untracked" when none of them is
 * tracked in Search Console, "notFilled" when one is but the catch-up hasn't filled its days yet — or `from` is past
 * the 550 days a tracked page keeps (`TRACKED_PAGE_DAYS_KEPT`). With nothing collected, one of the two, never null.
 */
export async function analyticsYearMissing(ctx: Reader, connection: Doc<"googleAnalyticsConnections">, refs: readonly string[], from: string, country = ""): Promise<YearMissing | null> {
  const held = await analyticsDaysHeld(ctx, connection, refs, country);
  if (held.daysFrom !== null && from >= held.daysFrom) return null;
  return held.tracked ? "notFilled" : "untracked";
}

/**
 * What a tracked page's catch-up asks of Google, as of `newest`: the two years' months whole up to the month its 550
 * days begin in (`months`), then each day to the day before the 92 kept as days (`days`). The whole of `from` to `to`
 * is written again, so no week or month the page held is half replaced; its days before `daysFrom` roll into their
 * month as they are written.
 */
export function trackedCatchUpSpans(newest: string) {
  const floors = historyFloors(newest);
  const first = monthStart(trackedDayFloor(newest));
  const to = shiftDay(floors.day, -1);
  return {
    from: floors.month,
    to,
    daysFrom: trackedDayFloor(newest),
    months: { lead: "yearMonth" as Lead, from: floors.month, to: shiftDay(first, -1) },
    days: { lead: "date" as Lead, from: first, to },
  };
}

/**
 * Tracked pages one piece of the catch-up asks for, so an ask's answer stays near `PAGE_ROWS_PER_ASK`: each page a
 * row a day on each device (`DEVICES_SPLIT`) at most, over `days` days: 21 pages over the 470 days asked on
 * 15 December 2026. A page with fewer visits gives fewer rows.
 */
export function trackedPagesPerAsk(days: number): number {
  return Math.max(1, Math.floor(PAGE_ROWS_PER_ASK / (Math.max(1, days) * DEVICES_SPLIT)));
}

/** The lists a tracked page's catch-up asks of Google, each for its months and its days (`trackedCatchUpSpans`). */
const TRACKED_SPANS_ASKED = 2;

/** Every page record of one page's number in one list read at most: a record a device, each home country's beside. */
const MOST_DEVICES_READ = 50;

const trackedPlanValidator = v.object({
  /** Why the catch-up can't run yet, in plain words; null when it can. */
  problem: v.union(v.string(), v.null()),
  newest: v.union(v.string(), v.null()),
  /** The dates written again, and the first day each page filled is held as a day. */
  from: v.union(v.string(), v.null()),
  to: v.union(v.string(), v.null()),
  daysFrom: v.union(v.string(), v.null()),
  /** The tracked pages still to fill, by their tracked address, and how many are filled already. */
  pages: v.array(v.string()),
  filled: v.number(),
  /** The pages each piece asks for, a piece a step at most. */
  pieces: v.array(v.array(v.string())),
  /** Lists asked of Google: four page lists, months and days each, a piece. */
  asks: v.number(),
  /** Requests Google answers at least: each list's figures, its key events and, where sales happen elsewhere, its sales. A long answer takes more. */
  requests: v.number(),
  /** No estimate: Google counts tokens by what each ask reads, and nothing here works that out before asking. */
  tokens: v.null(),
});

/**
 * What a catch-up of the tracked pages' days would ask of Google for one connection, worked out without asking: for
 * Anthony to see before he says go. Only after each page's two years and each page by channel are filled
 * (`fillPageHistory`), as it writes over their weeks and months.
 */
export const trackedDaysPlan = internalQuery({
  args: { connectionId: v.id("googleAnalyticsConnections") },
  returns: trackedPlanValidator,
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    const none = { newest: null, from: null, to: null, daysFrom: null, pages: [], filled: 0, pieces: [], asks: 0, requests: 0, tokens: null };
    if (!connection || connection.status !== "CONNECTED" || !connection.property || connection.clearing) return { ...none, problem: "Google Analytics isn't connected." };
    const newest = connection.newestDay;
    if (!newest) return { ...none, problem: "No days are collected yet." };
    const spans = trackedCatchUpSpans(newest);
    if (!connection.pageHistoryFrom) return { ...none, problem: "Each page's two years aren't filled yet (fillPageHistory): the catch-up comes after." };
    if (!connection.pageChannelsFrom || connection.pageChannelsFrom > spans.from) {
      return { ...none, problem: "Each page by channel isn't filled back two years yet (fillPageHistory with channelsOnly): the catch-up comes after." };
    }
    const filled = filledPages(connection);
    const byKey = new Map<string, string>();
    for (const page of await trackedKeys(ctx, connection.companyWebsiteId, "page")) if (!byKey.has(trackedPageKey(page))) byKey.set(trackedPageKey(page), page);
    const pages = [...byKey.entries()].filter(([key]) => !filled.has(key)).map(([, page]) => page);
    // The days' ask is each piece's longest answer: the months' is a row a month.
    const per = trackedPagesPerAsk(daysIn({ start: spans.days.from, end: spans.days.to }));
    const pieces: string[][] = [];
    for (let at = 0; at < pages.length; at += per) pieces.push(pages.slice(at, at + per));
    // Each list's figures, its key events, and its sales asked apart where they happen on another address (`askList`).
    const conversions = conversionTargetOf(connection);
    const events = (connection.events ?? []).length > 0 ? 1 : 0;
    const requestsOf = (list: PageSeriesList) => 1 + events + (list !== "page" && conversions.alsoConverting.length > 0 && conversions.salesElsewhere ? 1 : 0);
    const perPiece = PAGE_SERIES_LISTS.reduce((sum, list) => sum + TRACKED_SPANS_ASKED * requestsOf(list), 0);
    return {
      problem: null,
      newest,
      from: spans.from,
      to: spans.to,
      daysFrom: spans.daysFrom,
      pages,
      filled: byKey.size - pages.length,
      pieces,
      asks: pieces.length * PAGE_SERIES_LISTS.length * TRACKED_SPANS_ASKED,
      requests: pieces.length * perPiece,
      tokens: null,
    };
  },
});

const trackedGroupValidator = v.object({
  /** One page's numbers: its address with and without the closing slash. */
  refs: v.array(v.string()),
  /** What Google said of them over the dates, a record a number and device. */
  records: v.array(v.object({ page: v.string(), device: v.string(), part: v.object(analyticsPackedRows) })),
});

/**
 * A tracked page's points from `from` to `to` written again (the catch-up): in each of the page's records in the list,
 * every device of the main home country, its points in those dates put out and Google's fresh ones put in, reshaped
 * with its days kept as days for 550. The numbers a page is kept under (with and without its closing slash) are
 * written as one record, each day once (`onceEachDay`), under the number written last; the others' records go.
 * Answers the tracked pages whose days rolled as any page's (`keptRecord`).
 */
export const writeTrackedSpan = internalMutation({
  args: {
    connectionId: v.id("googleAnalyticsConnections"),
    property: v.string(),
    newest: v.string(),
    list: pageSeriesListValidator,
    from: v.string(),
    to: v.string(),
    groups: v.array(trackedGroupValidator),
  },
  returns: v.object({ rolled: v.array(v.string()) }),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.status !== "CONNECTED" || connection.property !== args.property || connection.clearing) return { rolled: [] };
    const holdId = connection.companyWebsiteId;
    const tracked = await trackedPageKeys(ctx, holdId);
    const now = Date.now();
    const rolled = new Set<string>();
    const dayOf = (row: ListRow) => pointOf(splitChannelKey(row.key).channel).start;
    const pointOfRow = (row: ListRow) => pointOf(splitChannelKey(row.key).channel);
    for (const group of args.groups) {
      const keys = (await decodePages(ctx, holdId, group.refs)).map(trackedPageKey).filter((key) => tracked.has(key));
      const held: Array<Doc<"googleAnalyticsPageSeries">> = [];
      for (const ref of group.refs) {
        const records = await ctx.db
          .query("googleAnalyticsPageSeries")
          .withIndex("by_hold_list_page_device", (q) => q.eq("companyWebsiteId", holdId).eq("list", args.list).eq("page", ref))
          .take(MOST_DEVICES_READ);
        // Another home country's records aren't asked again: they stand as they are.
        held.push(...records.filter((record) => countryOfDayDevice(record.device) === ""));
      }
      const latest = held.reduce<Doc<"googleAnalyticsPageSeries"> | null>((most, record) => (most === null || record.fetchedAt > most.fetchedAt ? record : most), null);
      const into = latest?.page ?? group.records[0]?.page ?? group.refs[0];
      for (const device of new Set([...held.map((record) => record.device), ...group.records.map((record) => record.device)])) {
        const theirs = held.filter((record) => record.device === device);
        const kept = onceEachDay(group.refs.map((ref) => {
          const record = theirs.find((one) => one.page === ref);
          return record ? unpackPart(record as PackedPart) : [];
        }), pointOfRow).filter((row) => dayOf(row) < args.from || dayOf(row) > args.to);
        const sent = group.records.filter((record) => record.device === device);
        const fresh = onceEachDay(group.refs.map((ref) => sent.filter((record) => record.page === ref).flatMap((record) => unpackPart(record.part as PackedPart))), pointOfRow);
        const events = [...new Set([...theirs.flatMap((record) => record.events), ...sent.flatMap((record) => record.part.events)])];
        const { rows, part, tracked: keptTracked } = keptRecord([...kept, ...fresh], events, args.newest, keys.length > 0);
        if (keys.length > 0 && !keptTracked) for (const key of keys) rolled.add(key);
        const target = theirs.find((record) => record.page === into);
        for (const other of theirs) if (other !== target) await ctx.db.delete(other._id);
        const lastDay = rows.reduce((most, row) => (lastDayOf(row.key) > most ? lastDayOf(row.key) : most), "");
        if (rows.length === 0) {
          if (target) await ctx.db.delete(target._id);
        } else if (target) {
          await ctx.db.patch(target._id, { ...part, lastDay, fetchedAt: now });
        } else {
          await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: args.list, page: into, device, ...part, lastDay, fetchedAt: now });
        }
      }
    }
    await forgetFilled(ctx, connection, tracked, rolled);
    return { rolled: [...rolled] };
  },
});

/** Tracked pages filled by the catch-up, from `from`: noted on the connection (`trackedDays`), if still tracked. */
export const noteTrackedDays = internalMutation({
  args: { connectionId: v.id("googleAnalyticsConnections"), property: v.string(), pages: v.array(v.string()), from: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.property !== args.property || connection.clearing) return null;
    const tracked = await trackedPageKeys(ctx, connection.companyWebsiteId);
    const keys = new Set(args.pages.map(trackedPageKey));
    const now = Date.now();
    const entries = [
      ...(connection.trackedDays ?? []).filter((entry) => !keys.has(trackedPageKey(entry.page))),
      ...args.pages.filter((page) => tracked.has(trackedPageKey(page))).map((page) => ({ page, from: args.from, at: now })),
    ];
    await ctx.db.patch(connection._id, { trackedDays: entries.length > 0 ? entries : undefined, updatedAt: now });
    return null;
  },
});
