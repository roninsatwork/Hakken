import { v, type ObjectType } from "convex/values";
import { moduleQuery } from "./tenantFunctions";
import { MENU_FEATURES } from "./utils/coreModules";
import { requireMySite, type SiteReader } from "./siteAccess";
import { decodePages } from "./holdPageRefs";
import { slotKey } from "./googleAnalyticsCollect";
import { keptCountry } from "./googleAnalyticsCountries";
import { titlesOf } from "./pageTitles";
import { funnelAsk } from "./googleAnalyticsLive";
import { funnelEvents } from "./googleAnalyticsActionFunnels";
import { splitEventHourKey, splitTotalHourKey, type ListRow } from "./googleAnalyticsLists";
import { analyticsPeriodValidator, type AnalyticsPeriod } from "./googleAnalyticsSchema";
import type { Doc } from "./_generated/dataModel";
import { readDayPoints } from "./googleAnalyticsHistory";
import { readPageRows } from "./googleAnalyticsPageLists";
import { OTHER_ROWS } from "./utils/analyticsPageStory";
import { EVENT_DETAIL, EVENT_KINDS, PURCHASE_EVENT, eventKind } from "./utils/analyticsEvents";
import { seenValidator } from "./utils/hakkenSees";
import { eventSees, eventsSees } from "./utils/sees/analyticsEvents";
import { connectionOf, countedOf, readFor, readLive, readSlot, type Held } from "./googleAnalyticsReads";
import { eventUnits, perVisitOf } from "./googleAnalyticsRows";

/**
 * What Events and an event's own screen read
 * (docs/plans/active/google-analytics-plan.md GA30, §18.2 boards 22 and 23,
 * §18.6.5): every event the website recorded against the span before, each a
 * day, and — asked of Google when an event's screen opens — what it was about
 * and the pages it happened on. Apart from `googleAnalyticsReads.ts` to keep
 * each module inside its size. Only the caller's own website (`requireMySite`).
 */

const kindValidator = v.union(...EVENT_KINDS.map((kind) => v.literal(kind)));

const eventRowValidator = v.object({
  /** Google's own name for it: the screen names it in the reader's words. */
  eventName: v.string(),
  kind: kindValidator,
  counted: v.boolean(),
  /** A key event of the property, listed on the connection, whether it counts or not: Conversions' "Not counted" (CV5). */
  keyEvent: v.boolean(),
  times: v.number(),
  people: v.number(),
  /** Visits it happened in, and in the span before; null when there is none to compare. */
  visits: v.number(),
  visitsBefore: v.union(v.number(), v.null()),
  /** Its times in the span before; null when there is none to compare. */
  timesBefore: v.union(v.number(), v.null()),
  /**
   * How many of them count, as Google Analytics is set to count this conversion and as every conversion figure counts it: once
   * a visit, or every time it happens. Null for an event that doesn't count: its visits are no conversions.
   */
  conversions: v.union(v.number(), v.null()),
  conversionsBefore: v.union(v.number(), v.null()),
});

const flagsValidator = v.object({ folded: v.boolean(), thresholded: v.boolean(), cut: v.boolean() });

/** A list held, or nothing yet: the ready-made one, or one asked of Google for one device. */
const heldOf = (list: Held | "LIVE" | null) => (list && list !== "LIVE" ? list : null);

/**
 * Each event's times a point from the events stored a day, then a week, then
 * a month (ga-stored-figures-plan.md SF12), over the period's dates — or null
 * before the home country's events are filled.
 */
async function storedTimes(ctx: SiteReader, connection: Doc<"googleAnalyticsConnections">, period: AnalyticsPeriod, device: string, country: string, events: readonly string[]) {
  const total = await readSlot(ctx, connection.companyWebsiteId, slotKey("total", period, "NOW", "", country));
  const held = total ? await readDayPoints(ctx, connection, "event", device, total.from, total.to, country) : null;
  return held?.map((point) => ({
    day: point.start,
    ...(point.end !== point.start ? { lastDay: point.end } : {}),
    times: events.map((event) => point.rows.filter((row) => row.key === event).reduce((sum, row) => sum + (row.times ?? 0), 0)),
  })) ?? null;
}

/**
 * How many of an event count, the way the collection counts them for every box and list (`listJoiner`): once a visit where the
 * property's key event is set so, and every time it happens otherwise. Conversions' table counted every time whatever it was
 * set to, so one website's rows added up to 77 under a box that said 71 (18 December 2026). A purchase is counted the same way:
 * said as its orders, a shop's rows added up to 20,212 under a box that said 20,210. Its orders are its Times.
 */
function countingOf(connection: Pick<Doc<"googleAnalyticsConnections">, "events">) {
  const perVisit = new Set(perVisitOf(connection));
  const everyTime = (eventName: string) => !perVisit.has(eventName);
  return { everyTime, count: (eventName: string, row: ListRow | undefined) => (everyTime(eventName) ? row?.times ?? 0 : row?.visits ?? 0) };
}

/**
 * The events list with each key event's visits and times as the website's total holds them, which every conversion's box is
 * read from. Google works out its longest event list from part of a busy website's visits: one shop's Last 12 months said
 * 160,734 baskets in the table and on its own page, under a box that said 163,464 (18 December 2026). The total is whole.
 */
export function asTheBoxes(connection: Pick<Doc<"googleAnalyticsConnections">, "events">, rows: readonly ListRow[], total: ListRow | null | undefined): ListRow[] {
  if (!total) return [...rows];
  const unitsOf = eventUnits(connection);
  const held = new Map((connection.events ?? []).filter((event) => total.counts.has(event.eventName)).map((event) => [event.eventName, unitsOf(total, event.eventName)]));
  return rows.map((row) => ({ ...row, ...held.get(row.key) }));
}

/** The change in times on the span before; null when there is none to compare. */
const changeOf = (now: number, before: number | null | undefined) => (before ? (now - before) / before : null);

const analyticsEventsArgs = { siteId: v.id("companyWebsites"), period: analyticsPeriodValidator, device: v.string(), country: v.optional(v.string()) };

/**
 * Events (§18.2 board 22): every event, by its own name and Google's, its
 * times, people and visits, whether it counts as a conversion — those that
 * count and never happened among them — and the change; scrolls and link
 * clicks a day. Every device's and each device's, kept by each collection.
 */
export const analyticsEvents = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: analyticsEventsArgs,
  returns: v.union(v.null(), v.object({
    /** No event list held yet: it comes in with the next collection. */
    preparing: v.boolean(),
    /** One device's list not built yet: the next collection builds it. */
    live: v.boolean(),
    rows: v.array(eventRowValidator),
    /** A day; past 90 days a week or month to its `lastDay` (ga-stored-figures-plan.md SF2b). */
    points: v.array(v.object({ day: v.string(), lastDay: v.optional(v.string()), scroll: v.number(), click: v.number() })),
    flags: flagsValidator,
    seen: seenValidator,
  })),
  handler: async (ctx, args) => await readEvents(ctx, args),
});

/** Its screen's read, for the screen and Ask Hakken alike (google-analytics-plan.md §18.6.8): the caller's own website only. */
export async function readEvents(ctx: SiteReader, args: ObjectType<typeof analyticsEventsArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = site.hold._id;
  const country = await keptCountry(ctx, site.hold, args.country);
  const connection = await connectionOf(ctx, holdId);
  if (!connection?.newestDay) return null;
  const counted = new Set(countedOf(connection).map((event) => event.eventName));
  const keyEvents = new Set((connection.events ?? []).map((event) => event.eventName));
  const nowList = await readFor(ctx, holdId, "event", args.period, "NOW", args.device, undefined, country);
  const beforeList = await readFor(ctx, holdId, "event", args.period, "BEFORE", args.device, undefined, country);
  const stored = await storedTimes(ctx, connection, args.period, args.device, country, ["scroll", "click"]);
  const now = heldOf(nowList);
  const before = heldOf(beforeList);
  const live = nowList === "LIVE";
  const total = await readSlot(ctx, holdId, slotKey("total", args.period, "NOW", args.device, country));
  const totalBefore = await readSlot(ctx, holdId, slotKey("total", args.period, "BEFORE", args.device, country));
  const byName = new Map(asTheBoxes(connection, now?.rows ?? [], total?.rows[0]).map((row) => [row.key, row]));
  const was = new Map(asTheBoxes(connection, before?.rows ?? [], totalBefore?.rows[0]).map((row) => [row.key, row]));
  const counting = countingOf(connection);
  // What counts is listed even when it never happened: that is what the screen most wants said.
  const names = now ? [...new Set([...byName.keys(), ...counted])] : [];
  const rows = names.map((eventName) => {
    const row = byName.get(eventName);
    return {
      eventName,
      kind: eventKind(eventName, counted.has(eventName)),
      counted: counted.has(eventName),
      keyEvent: keyEvents.has(eventName),
      times: row?.times ?? 0,
      people: row?.people ?? 0,
      visits: row?.visits ?? 0,
      visitsBefore: before ? was.get(eventName)?.visits ?? 0 : null,
      timesBefore: before ? was.get(eventName)?.times ?? 0 : null,
      conversions: counted.has(eventName) ? counting.count(eventName, row) : null,
      conversionsBefore: before && counted.has(eventName) ? counting.count(eventName, was.get(eventName)) : null,
    };
  }).sort((left, right) => right.times - left.times || left.eventName.localeCompare(right.eventName));
  const visits = total?.rows[0]?.visits ?? 0;
  return {
    preparing: nowList === null,
    live,
    rows,
    points: (stored ?? []).map(({ times: [scroll, click], ...when }) => ({ ...when, scroll, click })),
    flags: { folded: now?.folded ?? false, thresholded: now?.thresholded ?? false, cut: now?.cut ?? false },
    seen: now && !live ? eventsSees(rows, visits) : { says: [], steps: [] },
  };
}

const aboutRowValidator = v.object({
/** The link, file, words, depth or video; a page's number on the pages it happened on. */
key: v.string(),
/** As shown: the page's address on the pages it happened on. */
label: v.string(),
title: v.optional(v.string()),
times: v.number(),
people: v.number(),
change: v.union(v.number(), v.null()),
});

/** A detail or page list held, against its span before, as the screen shows it. */
function aboutRows(now: Held | null, before: Held | null): Array<{ key: string; label: string; times: number; people: number; change: number | null }> {
  const was = new Map((before?.rows ?? []).map((row: ListRow) => [row.key, row.times ?? 0]));
  return (now?.rows ?? [])
    .filter((row) => (row.times ?? 0) > 0)
    .map((row) => ({ key: row.key, label: row.key, times: row.times ?? 0, people: row.people, change: before ? changeOf(row.times ?? 0, was.get(row.key) ?? 0) : null }))
    .sort((left, right) => right.times - left.times);
}

const analyticsEventArgs = { siteId: v.id("companyWebsites"), event: v.string(), period: analyticsPeriodValidator, device: v.string(), country: v.optional(v.string()) };

/**
 * An event's own screen (§18.2 board 23): its times, people and visits
 * against the span before and the website's, its times a day, and what it
 * was about by its kind and the pages it happened on, from the shared lists
 * each collection keeps (ga-stored-figures-plan.md SF13), `live` until they
 * are held; and who converted after it, the funnel the night's run asks of
 * Google (`collectEventFunnels`), `afterLive` until it has.
 */
export const analyticsEvent = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: analyticsEventArgs,
  returns: v.union(v.null(), v.object({
    eventName: v.string(),
    kind: kindValidator,
    counted: v.boolean(),
    /** What it was about, by Google's dimension; null for an event with only its pages. */
    detail: v.union(v.null(), v.literal("linkUrl"), v.literal("fileName"), v.literal("searchTerm"), v.literal("percentScrolled"), v.literal("videoTitle")),
    figures: v.object({
      times: v.number(),
      timesBefore: v.union(v.number(), v.null()),
      people: v.number(),
      /** Its people over the website's, and its visits over the website's: null without any. */
      peopleShare: v.union(v.number(), v.null()),
      visits: v.number(),
      visitsBefore: v.union(v.number(), v.null()),
      visitsShare: v.union(v.number(), v.null()),
      /** How many of them count, as its row on Conversions says, null when it doesn't; `everyTime`: each time it happens, not once a visit. */
      conversions: v.union(v.number(), v.null()),
      conversionsBefore: v.union(v.number(), v.null()),
      everyTime: v.boolean(),
      /** The website's visits in the dates and the span before: a conversion's rate is its conversions in every hundred of them. */
      siteVisits: v.number(),
      siteVisitsBefore: v.union(v.number(), v.null()),
    }),
    /** Its times a day; past 90 days a week or month to its `lastDay` (ga-stored-figures-plan.md SF2b). */
    points: v.array(v.object({ day: v.string(), lastDay: v.optional(v.string()), times: v.number() })),
    /** What it was about or its pages not held yet: the next collection builds them. */
    live: v.boolean(),
    /** Its funnel not held yet: the next collection brings it. */
    afterLive: v.boolean(),
    about: v.array(aboutRowValidator),
    pages: v.array(aboutRowValidator),
    /** Whether anything else counts as a conversion: without, no one can convert after it. */
    counting: v.boolean(),
    /** The people who did it, and of them who converted after it (Anthony, 2026-10-11); null until asked, or when Google could not say. */
    after: v.union(v.null(), v.object({ did: v.number(), converted: v.number() })),
    seen: seenValidator,
  })),
  handler: async (ctx, args) => await readEvent(ctx, args),
});

/** Its screen's read, for the screen and Ask Hakken alike (google-analytics-plan.md §18.6.8): the caller's own website only. */
export async function readEvent(ctx: SiteReader, args: ObjectType<typeof analyticsEventArgs>) {
  const site = await requireMySite(ctx, args.siteId);
  const holdId = site.hold._id;
  const country = await keptCountry(ctx, site.hold, args.country);
  const connection = await connectionOf(ctx, holdId);
  if (!connection?.newestDay) return null;
  const counts = countedOf(connection).map((event) => event.eventName);
  const counted = counts.includes(args.event);
  const counting = counts.some((name) => name !== args.event);
  const now = heldOf(await readFor(ctx, holdId, "event", args.period, "NOW", args.device, undefined, country));
  const before = heldOf(await readFor(ctx, holdId, "event", args.period, "BEFORE", args.device, undefined, country));
  const stored = await storedTimes(ctx, connection, args.period, args.device, country, [args.event]);
  const total = await readSlot(ctx, holdId, slotKey("total", args.period, "NOW", args.device, country));
  const whole = total?.rows[0] ?? null;
  const wholeBefore = (await readSlot(ctx, holdId, slotKey("total", args.period, "BEFORE", args.device, country)))?.rows[0] ?? null;
  const ownOf = (rows: readonly ListRow[] | undefined, from: ListRow | null) => asTheBoxes(connection, (rows ?? []).filter((one) => one.key === args.event), from)[0] ?? null;
  const row = ownOf(now?.rows, whole);
  const detail = EVENT_DETAIL[args.event] ?? null;
  // What it was about and the pages it happened on, kept by each collection for every event and home country
  // (ga-stored-figures-plan.md SF7, SF13, SF15): `live` until the next run has built them.
  const kept = async (list: "eventPage" | "eventDetail", which: "NOW" | "BEFORE"): Promise<Held | null> => {
    const rows = await readPageRows(ctx, holdId, list, args.period, args.device, args.event, which, country);
    return rows ? { rows: rows.rows, from: "", to: "", folded: false, thresholded: rows.thresholded, cut: false } : null;
  };
  const detailNow = detail ? await kept("eventDetail", "NOW") : null;
  const detailBefore = detail ? await kept("eventDetail", "BEFORE") : null;
  const pagesNow = await kept("eventPage", "NOW");
  const pagesBefore = await kept("eventPage", "BEFORE");
  // Its funnel, asked of Google by the night's run (googleAnalyticsActionFunnels.ts): nothing here asks. With nobody doing the
  // event in these dates there's none to ask for, and one held from before is another week's.
  const did = row?.people ?? 0;
  const funnel = counting && did > 0 ? await readLive(ctx, holdId, funnelAsk(args.event, args.period, args.device, country)) : null;
  const live = !pagesNow || !pagesBefore || (detail !== null && (!detailNow || !detailBefore));
  const afterLive = counting && did > 0 && !funnel && !counted && funnelEvents(now?.rows ?? [], counts).includes(args.event);
  // A link as people read it — `linkedin.com/company/ronins` — its whole address kept as its key, for the link itself.
  const reached = (key: string) => funnel?.rows.find((one) => one.key === key)?.people ?? 0;
  // Google refusing its funnel report is held as `refused`: the figure unsaid, the rest of the screen shown.
  const after = counting && did === 0 ? { did: 0, converted: 0 }
    : funnel && !funnel.rows.some((one) => one.key === "refused") ? { did: reached("did"), converted: reached("then") } : null;
  const about = aboutRows(detailNow, detailBefore).map((one) => (detail === "linkUrl" ? { ...one, label: one.key.replace(/^https?:\/\//i, "").replace(/^www\./i, "") } : one));
  const listed = aboutRows(pagesNow, pagesBefore);
  // An event's pages past its 20 busiest are one row, "(other)" (SF14): never a page of the website.
  const refs = listed.filter((one) => one.key !== OTHER_ROWS).map((one) => one.key);
  const decoded = refs.length > 0 ? await decodePages(ctx, holdId, refs) : [];
  const addressOf = new Map(refs.map((ref, at) => [ref, decoded[at]]));
  const titles = await titlesOf(ctx, holdId, decoded);
  const pages = listed.map((one) => {
    const address = addressOf.get(one.key);
    const title = address ? titles.get(address) : undefined;
    return { ...one, label: address ?? one.key, ...(title ? { title } : {}) };
  });
  const rowBefore = ownOf(before?.rows, wholeBefore) ?? undefined;
  const how = countingOf(connection);
  const times = row?.times ?? 0;
  const timesBefore = before ? rowBefore?.times ?? 0 : null;
  return {
    eventName: args.event,
    kind: eventKind(args.event, counted),
    counted,
    detail,
    figures: {
      times,
      timesBefore,
      people: row?.people ?? 0,
      peopleShare: whole && whole.people > 0 ? (row?.people ?? 0) / whole.people : null,
      visits: row?.visits ?? 0,
      visitsBefore: before ? rowBefore?.visits ?? 0 : null,
      visitsShare: whole && whole.visits > 0 ? (row?.visits ?? 0) / whole.visits : null,
      conversions: counted ? how.count(args.event, row ?? undefined) : null,
      conversionsBefore: counted && before ? how.count(args.event, rowBefore) : null,
      everyTime: how.everyTime(args.event),
      siteVisits: whole?.visits ?? 0,
      siteVisitsBefore: wholeBefore ? wholeBefore.visits : null,
    },
    points: (stored ?? []).map(({ times: [count], ...when }) => ({ ...when, times: count })),
    live,
    afterLive,
    about,
    pages,
    counting,
    after,
    seen: live ? { says: [], steps: [] } : eventSees({
      eventName: args.event, detail, times, timesBefore, people: row?.people ?? 0, about: about.filter((one) => one.key !== OTHER_ROWS), pageViews: whole?.views ?? 0, after,
    }),
  };
}

// ---------------------------------------------------------------------------
// When people convert: a conversion by the day of the week and the hour
// ---------------------------------------------------------------------------

const analyticsEventHoursArgs = { siteId: v.id("companyWebsites"), event: v.string(), period: analyticsPeriodValidator, device: v.string(), country: v.optional(v.string()) };

/** Seven days of twenty-four hours, Sunday first as Google counts them (`dayOfWeek` 0), each cell the times it happened and the visits that did. */
export const hourGrid = (rows: readonly ListRow[], event: string): { times: number[][]; visits: number[][] } => {
  const times = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  const visits = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const row of rows) {
    const { eventName, dayOfWeek, hour } = splitEventHourKey(row.key);
    if (eventName !== event || dayOfWeek < 0 || dayOfWeek > 6 || hour < 0 || hour > 23) continue;
    times[dayOfWeek][hour] += row.times ?? 0;
    visits[dayOfWeek][hour] += row.visits;
  }
  return { times, visits };
};

/** Every visit by the day of the week and the hour (`totalHour`), Sunday first, midnight first. */
export const visitHourGrid = (rows: readonly ListRow[]): number[][] => {
  const visits = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => 0));
  for (const row of rows) {
    const { dayOfWeek, hour } = splitTotalHourKey(row.key);
    if (dayOfWeek < 0 || dayOfWeek > 6 || hour < 0 || hour > 23) continue;
    visits[dayOfWeek][hour] += row.visits;
  }
  return visits;
};

/**
 * When people convert (conversions-and-agents-build-plan-2026-10-30.md, phase
 * 3; the canvas "Conversions page, three ways", board "Conversion"): one
 * conversion at each hour of each day of the week, counted as its box counts it
 * (18 December 2026) and added up over the dates shown, from the `eventHour` list each collection keeps for the
 * counted events — and the same for the span before, for the Compare menu.
 * `held` false until the first collection since the list was added has run;
 * `live` while this device's list is not built yet.
 */
export const analyticsEventHours = moduleQuery({
  module: MENU_FEATURES.googleAnalytics,
  args: analyticsEventHoursArgs,
  returns: v.union(v.null(), v.object({
    held: v.boolean(),
    live: v.boolean(),
    /** `cells[dayOfWeek][hour]`, Sunday first as Google counts (0), midnight first: its conversions, counted as its box counts them. */
    cells: v.array(v.array(v.number())),
    /**
     * Every visit at each hour, for the Count menu's Visits (Anthony, 2026-11-01: "visits is just visits"), from the
     * website's own hours (`totalHour`, the list Live's usual reads); null until it is collected.
     */
    visitCells: v.union(v.null(), v.array(v.array(v.number()))),
    before: v.union(v.null(), v.array(v.array(v.number()))),
    visitsBefore: v.union(v.null(), v.array(v.array(v.number()))),
  })),
  handler: async (ctx, args) => {
    const site = await requireMySite(ctx, args.siteId);
    const holdId = site.hold._id;
    const country = await keptCountry(ctx, site.hold, args.country);
    const connection = await connectionOf(ctx, holdId);
    if (!connection?.newestDay) return null;
    const now = await readFor(ctx, holdId, "eventHour", args.period, "NOW", args.device, undefined, country);
    const before = await readFor(ctx, holdId, "eventHour", args.period, "BEFORE", args.device, undefined, country);
    const rows = now && now !== "LIVE" ? now.rows : null;
    const beforeRows = before && before !== "LIVE" ? before.rows : null;
    const grid = hourGrid(rows ?? [], args.event);
    const gridBefore = beforeRows ? hourGrid(beforeRows, args.event) : null;
    const visitsNow = await readFor(ctx, holdId, "totalHour", args.period, "NOW", args.device, undefined, country);
    const visitsThen = await readFor(ctx, holdId, "totalHour", args.period, "BEFORE", args.device, undefined, country);
    // A purchase's own screen says its orders, so its hours do too.
    const unit = args.event === PURCHASE_EVENT || countingOf(connection).everyTime(args.event) ? "times" : "visits";
    return {
      held: rows !== null,
      live: now === "LIVE",
      cells: grid[unit],
      visitCells: visitsNow && visitsNow !== "LIVE" ? visitHourGrid(visitsNow.rows) : null,
      before: gridBefore?.[unit] ?? null,
      visitsBefore: visitsThen && visitsThen !== "LIVE" ? visitHourGrid(visitsThen.rows) : null,
    };
  },
});
