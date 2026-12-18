import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import type { MutationCtx } from "./_generated/server";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { shiftDay } from "./searchConsoleDays";
import { bareHost } from "./googleAnalyticsApi";
import { slotKey } from "./googleAnalyticsCollect";
import { DAY_JOIN, splitChannelKey, unpackPart, unpackPartOnly, type ListRow, type PackedPart } from "./googleAnalyticsLists";
import { HEALTH_CHECKS, type DayFactList, type HealthCheck } from "./googleAnalyticsSchema";
import { merged, readDayPoints } from "./googleAnalyticsHistory";
import { ANALYTICS_DAYS_KEPT } from "./utils/analyticsHistory";
import type { CalendarPeriod } from "./utils/calendarPeriods";
import { decodePages } from "./holdPageRefs";
import { NEVER_TICKED, readsAsEnquiry } from "./utils/analyticsEvents";
import { OTHER_ROWS } from "./utils/analyticsSharedLists";
import { COUNTED_AGAIN } from "./utils/sees/analytics";
import { channelOf } from "./utils/aiAssistants";
import { NO_PAGE_KIND } from "./utils/sees/analyticsChannel";
import { NO_CHANNEL, NO_FIRST_PAGE } from "./utils/sees/eyeData/googleAnalyticsTrackingHealth";
import { conversionAddressesOf, isCopyAddress, plainHost } from "./utils/analyticsAddresses";

/**
 * Whether Google Analytics is counting a website properly
 * (docs/plans/active/google-analytics-plan.md §6, GA11, GA12): fourteen checks,
 * run when the first collection finishes and with every weekly one, each
 * saying what is wrong, why it matters and how to fix it on the Tracking
 * health page. When a check starts failing the platform's super admins get
 * one alert in the bell — once, never every week it stays failing.
 *
 * Read from what the collection already keeps: the days, the 30 days' channels
 * and landing pages, the addresses' visits asked weekly, and each event's
 * times. Nothing is asked of Google here.
 */

/** A week's visits this far under the four weeks before is a sudden fall (§10, Q5). */
export const FALL_SHARE = 0.4;
/** On a website with at least this many visits a week (§10, Q5). */
export const FALL_FLOOR = 100;
/** Unassigned visits or "(not set)" landing pages above this share of visits (§10, Q13). */
export const UNKNOWN_SHARE = 0.05;
/** The 35 days the checks read, a part each, with room to spare. */
const DAYS_READ = 100;
/** Weeks of steady visits before a day with none reads as tracking stopped. */
const STEADY_DAYS = 14;
/** Days of those that may have had none and still read as steady: one quiet day is no pattern. */
const QUIET_DAYS = 1;
/** Views in 90 days a page needs before its views a visit are judged (check 9): fewer move by chance. */
export const COUNTED_AGAIN_FLOOR = 100;
/**
 * Views a visit nobody coming back explains (`countedAgainAVisit`) for check 9 to name a page: one every other visit.
 * Views a visit alone blamed pages shoppers come back to between products: 55 of a shop's 274 were that (18 December 2026).
 */
export const AGAIN_A_VISIT = COUNTED_AGAIN - 1;
/** Parts of the list of what came before each view that check 9 reads, 2,000 rows each: a shop of 12,600 pages holds 28. */
const BEFORE_PARTS_READ = 40;
/** Pages named by check 9, the most counted first. */
const COUNTED_AGAIN_NAMED = 3;
/** Days in a row a conversion matches an event that is never an enquiry before it reads as that event (check 10). */
export const SOMETHING_ELSE_DAYS = 5;
/** Times in 12 months an event that reads as an enquiry must happen, uncounted, before it is named (check 11). */
export const UNCOUNTED_FLOOR = 10;
/** Visits in 90 days that make a conversion's 90 silent days mean something (check 12); fewer, and 12 months are read. */
export const SILENT_VISITS = 300;

/** Payment pages that take the credit for sales when they come back as referrals (§6, check 6). */
export const PAYMENT_SOURCES: readonly string[] = [
  "paypal.com", "stripe.com", "checkout.stripe.com", "worldpay.com", "opayo.co.uk", "sagepay.com", "klarna.com",
  "clearpay.co.uk", "afterpay.com", "checkout.com", "adyen.com", "squareup.com", "mollie.com", "gocardless.com",
  "3dsecure", "secure5.arcot.com", "pay.google.com", "apple.com",
];

type Result = { check: HealthCheck; passing: boolean; names?: string[]; others?: string[]; count?: number; share?: number };

/**
 * A day fact over the latest `days` days, added up from the days, weeks and months held (calendar-periods-plan.md,
 * rules 10 and 11): no download. Null when not held so far back.
 */
async function heldDays(ctx: MutationCtx, connection: Doc<"googleAnalyticsConnections">, list: DayFactList, days: number): Promise<ListRow[] | null> {
  const newest = connection.newestDay;
  if (!newest) return null;
  const points = await readDayPoints(ctx, connection, list, "", shiftDay(newest, -(days - 1)), newest);
  return points ? merged(points.flatMap((point) => point.rows)) : null;
}

/** Days a period still going must hold before a check reads it rather than the whole period before. */
const LATEST_DAYS = 7;

/** Google's newest answer for a list: the period still going once it holds a week, else the whole one before. */
async function latestList(ctx: MutationCtx, connection: Doc<"googleAnalyticsConnections">, list: "landing" | "page", running: CalendarPeriod, finished: CalendarPeriod): Promise<ListRow[] | null> {
  const key = slotKey(list, running, "NOW", "");
  const slot = await ctx.db.query("googleAnalyticsPeriodSlots").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("key", key)).first();
  const held = slot ? (Date.parse(`${slot.to}T00:00:00Z`) - Date.parse(`${slot.from}T00:00:00Z`)) / 86_400_000 + 1 : 0;
  return await slotRows(ctx, connection, held >= LATEST_DAYS ? key : slotKey(list, finished, "NOW", ""));
}

/** A page's views by what came before them: the page itself, and nothing on the website, which is a visit coming in. */
type ViewsBefore = { itself: number; door: number };

/** Each page's views by what came before them in the latest 3 months, by its number. Null when the list isn't built yet. */
async function viewsBefore(ctx: MutationCtx, connection: Doc<"googleAnalyticsConnections">): Promise<Map<string, ViewsBefore> | null> {
  const key = slotKey("pageReferrer", "last3Months", "NOW", "");
  const slot = await ctx.db.query("googleAnalyticsPeriodSlots").withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("key", key)).first();
  if (!slot) return null;
  const parts = await ctx.db
    .query("googleAnalyticsPeriods")
    .withIndex("by_hold_key_slot_part", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("key", key).eq("slot", slot.slot))
    .take(Math.min(slot.parts, BEFORE_PARTS_READ));
  const pages = new Map<string, ViewsBefore>();
  const kindOf = (rowKey: string) => {
    const { channel: page, source: before } = splitChannelKey(rowKey);
    return { page, kind: before === `page:${page}` ? "itself" as const : before.startsWith("page:") || before === OTHER_ROWS ? null : "door" as const };
  };
  for (const part of parts) {
    for (const row of unpackPartOnly(part as PackedPart, { events: new Set<string>(), keep: (rowKey) => kindOf(rowKey).kind !== null })) {
      const { page, kind } = kindOf(row.key);
      const held = pages.get(page) ?? pages.set(page, { itself: 0, door: 0 }).get(page)!;
      held[kind!] += row.views;
    }
  }
  return pages;
}

/**
 * Views a visit of a page that nobody coming back explains: those straight from the page itself (a filter, a contents
 * link), and those coming in beyond the visits that started there (a tag that fires twice). Someone back from another of
 * the website's pages is counted right. `started` is null where no visit is known to have started on it.
 */
export function countedAgainAVisit(visits: number, before: ViewsBefore, started: number | null): number {
  return visits > 0 ? (before.itself + Math.max(0, before.door - (started ?? visits))) / visits : 0;
}

async function slotRows(ctx: MutationCtx, connection: Doc<"googleAnalyticsConnections">, key: string) {
  const slot = await ctx.db
    .query("googleAnalyticsPeriodSlots")
    .withIndex("by_hold_key", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("key", key))
    .first();
  if (!slot) return null;
  const parts = await ctx.db
    .query("googleAnalyticsPeriods")
    .withIndex("by_hold_key_slot_part", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("key", key).eq("slot", slot.slot))
    .take(Math.min(slot.parts, HEALTH_PARTS_READ));
  return parts.flatMap((part) => unpackPart(part as PackedPart));
}

/**
 * Parts of one list the checks read, 2,000 rows each (collection-reliability-plan.md, RR3): every check reads a list's
 * biggest rows, and three lists read whole passed a call's 16 MB on a website of 50,000 pages. 20,000 rows a list.
 */
const HEALTH_PARTS_READ = 10;

// ---------------------------------------------------------------------------
// What each conversion really is (conversion-checks-plan.md): checks 10 to 12
// ---------------------------------------------------------------------------

type Days = ReadonlyMap<string, number>;
const NO_DAYS: Days = new Map();

/** Days of each event's times read for the checks: Google's settled month. */
const EVENT_DAYS = 30;
/** Day records read for every day kept (`ANALYTICS_DAYS_KEPT`): a part or two a day. */
const EVENT_DAY_RECORDS = 280;

/**
 * Each event's times a day over every day kept, every device, from the
 * events kept a day (ga-stored-figures-plan.md SF12) — each row keyed by its
 * day and event (`day␞event`), as `timesByDay` reads them — or null before a
 * day is kept.
 */
async function eventDays(ctx: MutationCtx, connection: Doc<"googleAnalyticsConnections">): Promise<ListRow[] | null> {
  const newest = connection.newestDay;
  if (!newest) return null;
  const records = await ctx.db
    .query("googleAnalyticsDays")
    .withIndex("by_hold_list_device_day", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("list", "event").eq("device", "").gte("day", shiftDay(newest, -(ANALYTICS_DAYS_KEPT - 1))))
    .take(EVENT_DAY_RECORDS);
  if (records.length === 0) return null;
  return records.flatMap((record) => unpackPart(record as PackedPart).map((row) => ({ ...row, key: `${record.day}${DAY_JOIN}${row.key}` })));
}

/** Each event's times a day, from a list of each event a day. */
export function timesByDay(rows: readonly ListRow[]): Map<string, Map<string, number>> {
  const byEvent = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const at = row.key.indexOf(DAY_JOIN);
    if (at < 0) continue;
    const eventName = row.key.slice(at + DAY_JOIN.length);
    const days = byEvent.get(eventName) ?? new Map<string, number>();
    days.set(row.key.slice(0, at), (days.get(row.key.slice(0, at)) ?? 0) + (row.times ?? 0));
    byEvent.set(eventName, days);
  }
  return byEvent;
}

/** Each event's times over the days from `from` to `to` alone. */
function daysWithin(series: ReadonlyMap<string, Days>, from: string, to: string): Map<string, Days> {
  return new Map([...series].map(([eventName, days]) => [eventName, new Map([...days].filter(([day]) => day >= from && day <= to))]));
}

/** Each event's times over the newest 30 days, which checks 10 and 11 read: a conversion rebuilt since is judged as it is now. */
const latestDays = (series: ReadonlyMap<string, Days>, newest: string) => daysWithin(series, shiftDay(newest, -(EVENT_DAYS - 1)), newest);

/**
 * The days in a row, newest first, on which two events happened the same
 * number of times, back to the last day they differed; days neither happened
 * are passed over. A conversion built from another event matches it on every
 * day; once it is rebuilt, the first day they differ ends the run.
 */
export function daysAlike(first: Days, second: Days): number {
  const days = [...new Set([...first.keys(), ...second.keys()])]
    .filter((day) => (first.get(day) ?? 0) > 0 || (second.get(day) ?? 0) > 0)
    .sort()
    .reverse();
  let alike = 0;
  for (const day of days) {
    if ((first.get(day) ?? 0) !== (second.get(day) ?? 0)) break;
    alike += 1;
  }
  return alike;
}

/**
 * Check 10: each counted conversion that matches, on each of at least
 * `SOMETHING_ELSE_DAYS` days in a row, an event that is never an enquiry — a
 * click on a link away, a scroll, a page view (Ronins' "Form sent" was its
 * link clicks, 2026-10-13). One conversion copying another real enquiry passes.
 */
export function somethingElse(counted: readonly string[], series: ReadonlyMap<string, Days>): Array<{ eventName: string; other: string; days: number }> {
  return counted.flatMap((eventName) => {
    const other = lookalikeOf(eventName, series);
    return other ? [{ eventName, ...other }] : [];
  });
}

/**
 * The event never an enquiry that an event matches, day for day, on at least
 * `SOMETHING_ELSE_DAYS` days in a row — the closest — or null. Check 10 asks
 * it of counted conversions, check 11 and Choose what counts of the rest.
 */
export function lookalikeOf(eventName: string, series: ReadonlyMap<string, Days>): { other: string; days: number } | null {
  if (NEVER_TICKED.has(eventName)) return null;
  const own = series.get(eventName) ?? NO_DAYS;
  const closest = [...NEVER_TICKED]
    .map((other) => ({ other, days: daysAlike(own, series.get(other) ?? NO_DAYS) }))
    .sort((left, right) => right.days - left.days)[0];
  return closest && closest.days >= SOMETHING_ELSE_DAYS ? closest : null;
}

/**
 * Check 11: events that read as a way to enquire, happening `UNCOUNTED_FLOOR`
 * times or more in 12 months, that nothing counts — neither ticked, nor
 * copied by a counted conversion on the newest days either happened (Ronins'
 * "Form sent" rebuilt from "contact"). One that copies an event never an
 * enquiry is no enquiry, however it is named: Ronins' "Form sent", its link
 * clicks until 2026-10-13, was advised as 209 uncounted enquiries. The most first.
 */
export function enquiriesUncounted(
  counted: readonly string[],
  year: ReadonlyArray<{ eventName: string; times: number }>,
  series: ReadonlyMap<string, Days>,
): Array<{ eventName: string; times: number }> {
  const countedNames = new Set(counted);
  return year
    .filter((row) => !countedNames.has(row.eventName) && readsAsEnquiry(row.eventName) && row.times >= UNCOUNTED_FLOOR)
    .filter((row) => !counted.some((eventName) => daysAlike(series.get(eventName) ?? NO_DAYS, series.get(row.eventName) ?? NO_DAYS) > 0))
    .filter((row) => !lookalikeOf(row.eventName, series))
    .sort((left, right) => right.times - left.times);
}

/**
 * Check 12: counted conversions that never happen — none in 90 days on a
 * website with `SILENT_VISITS` visits in them, or none in 12 months on a
 * quieter one, where 90 silent days mean little. The days judged go with them.
 */
export function neverHappening(
  counted: readonly string[],
  quarter: { visits: number; times: ReadonlyMap<string, number> } | null,
  year: ReadonlyMap<string, number> | null,
): { names: string[]; days: 90 | 365 } {
  if (quarter && quarter.visits >= SILENT_VISITS) return { names: counted.filter((eventName) => (quarter.times.get(eventName) ?? 0) === 0), days: 90 };
  return { names: year ? counted.filter((eventName) => (year.get(eventName) ?? 0) === 0) : [], days: 365 };
}

/** An event list's times by event: its rows' own names. */
const timesOf = (rows: readonly ListRow[]) => new Map(rows.map((row) => [row.key, row.times ?? 0]));

/** Days in a row two listed events must count the same before Connection says one is very likely a copy of the other. */
export const COPY_DAYS = 3;

/**
 * Listed events that count the same, day for day, on each of at least
 * `COPY_DAYS` days in a row back from the newest either happened — the first
 * in the list's order named with the one it matches — for Choose what counts
 * to say so when both are ticked (conversions-back-in-time-plan.md BT5).
 */
export function copiesAmong(listed: readonly string[], series: ReadonlyMap<string, Days>): Array<{ eventName: string; of: string }> {
  const copies: Array<{ eventName: string; of: string }> = [];
  for (const [at, eventName] of listed.entries()) {
    for (const of of listed.slice(at + 1)) {
      const first = series.get(eventName) ?? NO_DAYS;
      const second = series.get(of) ?? NO_DAYS;
      if (daysAlike(first, second) >= COPY_DAYS || nearlyAlike(first, second)) copies.push({ eventName, of });
    }
  }
  return copies;
}

/** Days either event happened on, at least, before two are judged nearly alike: fewer could match by chance. */
export const NEAR_DAYS = 10;
/** Times each must happen over those days: a handful could match by chance. */
export const NEAR_FLOOR = 30;
/** Days on which the two must be within a tenth of each other (one, at least). */
export const NEAR_SHARE = 0.8;

/**
 * Two events that count nearly the same every day (fix 7, 21 November 2026): one thing counted twice under two names
 * that a stray tag or a returning visitor now and then sets apart, so the days in a row `daysAlike` reads end at once.
 * More Handles counts each sale as purchase and as checkout_complete: 1,205 and 1,218 in October 2026, a few apart most
 * days, and check 14 never said so. Each must happen `NEAR_FLOOR` times on `NEAR_DAYS` days or more, their totals within
 * a twentieth of each other, and on `NEAR_SHARE` of those days within a tenth of each other, or one.
 */
export function nearlyAlike(first: Days, second: Days): boolean {
  const days = [...new Set([...first.keys(), ...second.keys()])].filter((day) => (first.get(day) ?? 0) > 0 || (second.get(day) ?? 0) > 0);
  if (days.length < NEAR_DAYS) return false;
  let firstTotal = 0;
  let secondTotal = 0;
  let close = 0;
  for (const day of days) {
    const a = first.get(day) ?? 0;
    const b = second.get(day) ?? 0;
    firstTotal += a;
    secondTotal += b;
    if (Math.abs(a - b) <= Math.max(1, Math.round(0.1 * Math.max(a, b)))) close += 1;
  }
  if (firstTotal < NEAR_FLOOR || secondTotal < NEAR_FLOOR) return false;
  return Math.abs(firstTotal - secondTotal) <= 0.05 * Math.max(firstTotal, secondTotal) && close >= NEAR_SHARE * days.length;
}

/** Two events that once matched are still one thing while the smaller is at least half the larger in the newest 30 days. */
export const STILL_NEAR = 0.5;

/**
 * Check 14's question over every day kept: events that count the same thing now (`copiesAmong`), or did for any 30 days
 * kept, read a week apart, and still happen about as often. A shop's `purchase` and `checkout_complete` were one sale
 * under two names, a few apart a day, until one of them missed some orders from 24 November 2026: the check then passed,
 * with every sale still counted twice (18 December 2026).
 */
export function countedTwice(listed: readonly string[], series: ReadonlyMap<string, Days>, newest: string): Array<{ eventName: string; of: string }> {
  const latest = latestDays(series, newest);
  const total = (days: Days | undefined) => [...(days ?? NO_DAYS).values()].reduce((sum, times) => sum + times, 0);
  const now = copiesAmong(listed, latest);
  const said = new Set(now.map((pair) => `${pair.eventName}|${pair.of}`));
  const found = [...now];
  // The end of each 30 days before the newest: 62 days back holds the first of the 92 kept.
  for (let back = 7; back <= ANALYTICS_DAYS_KEPT - EVENT_DAYS; back += 7) {
    const end = shiftDay(newest, -back);
    const then = daysWithin(series, shiftDay(end, -(EVENT_DAYS - 1)), end);
    for (const [at, eventName] of listed.entries()) {
      for (const of of listed.slice(at + 1)) {
        if (said.has(`${eventName}|${of}`)) continue;
        const [first, second] = [total(latest.get(eventName)), total(latest.get(of))];
        if (Math.min(first, second) === 0 || Math.min(first, second) < STILL_NEAR * Math.max(first, second)) continue;
        if (!nearlyAlike(then.get(eventName) ?? NO_DAYS, then.get(of) ?? NO_DAYS)) continue;
        said.add(`${eventName}|${of}`);
        found.push({ eventName, of });
      }
    }
  }
  return found;
}

/**
 * A shop's steps before a sale (fix 7): counted as conversions, a basket filled is counted as if it were a sale or an
 * enquiry. More Handles counted add_to_cart 17,469 times and begin_checkout 5,885 in October 2026, against 1,207 sales,
 * and its home page read a 100% conversion rate. The shop screens show these as steps.
 */
export const SHOP_STEP_EVENTS: ReadonlySet<string> = new Set([
  "view_item", "view_item_list", "select_item", "add_to_cart", "add_to_wishlist", "remove_from_cart", "view_cart",
  "begin_checkout", "add_shipping_info", "add_payment_info",
]);

/** Conversions in 30 days on an address left out before it is named (check 13): one could be a test. */
export const ELSEWHERE_FLOOR = 3;

/**
 * Check 13 (conversion-addresses-plan.md): addresses with listed events or
 * sales in the last 30 days whose conversions don't count — neither the
 * website's own, nor one Hakken or an admin picked, nor a copy of the website
 * — the most first. A shop or a booking page Hakken didn't pick is one.
 */
export function conversionsElsewhere(
  hostConversions: ReadonlyArray<{ host: string; conversions: number }>,
  site: string,
  counting: readonly string[],
): Array<{ host: string; conversions: number }> {
  const read = new Set([plainHost(site), ...counting.map(plainHost)]);
  return hostConversions
    .filter((entry) => entry.conversions >= ELSEWHERE_FLOOR && !read.has(plainHost(entry.host)) && !isCopyAddress(entry.host, site))
    .sort((left, right) => right.conversions - left.conversions);
}

/** The checks (`HEALTH_CHECKS`), worked out from what is kept. */
export async function checksOf(ctx: MutationCtx, connection: Doc<"googleAnalyticsConnections">): Promise<Result[]> {
  const website = await ctx.db.get(connection.websiteId);
  const site = bareHost(website?.host ?? "");
  // The other addresses whose conversions count (conversion-addresses-plan.md): the website's own for checks 5, 8 and 13.
  const counting = conversionAddressesOf(connection.addressesRead);
  const countingHosts = new Set(counting.map(plainHost));
  const events = connection.events ?? [];
  const counted = events.filter((event) => event.counted);
  const results: Result[] = [];

  // 1. Nothing counted: no key events in the property, or none ticked.
  results.push({ check: "NOTHING_COUNTED", passing: counted.length > 0 });

  // The days kept, every device, oldest first: checks 2 to 4 read the newest 35 of them.
  const newest = connection.newestDay;
  const daysSince = async (from: string) => (await ctx.db
    .query("googleAnalyticsDays")
    .withIndex("by_hold_list_device_day", (q) => q.eq("companyWebsiteId", connection.companyWebsiteId).eq("list", "total").eq("device", "").gte("day", from))
    .take(DAYS_READ)).map((part) => ({ day: part.day, row: unpackPart(part as PackedPart)[0] }));
  const days = newest ? await daysSince(shiftDay(newest, -34)) : [];
  const byDay = new Map(days.map((entry) => [entry.day, entry.row]));
  const visitsOn = (day: string) => byDay.get(day)?.visits ?? 0;

  // 2. No value: a ticked event with conversions and no value in Analytics or Hakken.
  const unvalued = counted.filter((event) => event.analyticsValue === null && event.hakkenValue === null && event.eventName !== "purchase");
  const unvaluedCount = unvalued.reduce((sum, event) => sum + days.reduce((inner, entry) => inner + (entry.row?.counts.get(event.eventName) ?? 0), 0), 0);
  results.push({ check: "NO_VALUE", passing: unvalued.length === 0, names: unvalued.map((event) => event.eventName), count: unvaluedCount });

  // 3. Tracking stopped: the newest settled day had no visits after weeks of steady ones, counted back from the last day that
  // had some. Until 18 December 2026 they were counted from the settled day itself, so a second day with none said every day
  // was counted, and one quiet day hid a stop for two weeks.
  if (newest) {
    const settled = shiftDay(newest, -2);
    // Every day kept, where the settled day had none: a stop of three weeks needs the weeks before it.
    const counted = byDay.has(settled) && visitsOn(settled) === 0 ? new Map((await daysSince(shiftDay(newest, -(ANALYTICS_DAYS_KEPT - 1)))).map((entry) => [entry.day, entry.row?.visits ?? 0])) : null;
    let last = settled;
    while (counted?.get(last) === 0) last = shiftDay(last, -1);
    const steady = Array.from({ length: STEADY_DAYS }, (_, index) => shiftDay(last, -index)).filter((day) => !counted?.get(day)).length <= QUIET_DAYS;
    results.push({ check: "TRACKING_STOPPED", passing: last === settled || !steady, names: [settled] });
  } else {
    results.push({ check: "TRACKING_STOPPED", passing: true });
  }

  // 4. A sudden fall: the last week's visits or conversions 40% under the four weeks before, on a website with 100 visits a week.
  if (newest) {
    const week = (from: number) => Array.from({ length: 7 }, (_, index) => shiftDay(newest, -(from + index)));
    const sum = (list: string[], field: "visits" | "conversions") => list.reduce((total, day) => {
      const row = byDay.get(day);
      if (!row) return total;
      return total + (field === "visits" ? row.visits : counted.reduce((inner, event) => inner + (row.counts.get(event.eventName) ?? 0), 0));
    }, 0);
    const recent = week(0);
    const earlier = [week(7), week(14), week(21), week(28)];
    const before = (field: "visits" | "conversions") => earlier.reduce((total, list) => total + sum(list, field), 0) / earlier.length;
    const fell = (["visits", "conversions"] as const).filter((field) => before("visits") >= FALL_FLOOR && before(field) > 0 && sum(recent, field) < before(field) * (1 - FALL_SHARE));
    const share = fell.length > 0 ? 1 - sum(recent, fell[0]) / before(fell[0]) : undefined;
    results.push({ check: "SUDDEN_FALL", passing: fell.length === 0, names: fell, ...(share !== undefined ? { share } : {}) });
  } else {
    results.push({ check: "SUDDEN_FALL", passing: true });
  }

  // 5 to 7, from the latest 30 days' channels, and the visits with no first page in the same days: added up from the days
  // held (calendar-periods-plan.md, rule 11).
  const channels = await heldDays(ctx, connection, "channel", 30) ?? [];
  const referrals = channels.map((row) => ({ ...splitChannelKey(row.key), visits: row.visits })).filter((row) => row.channel === "Referral");
  // A visit started again from the shop is the website's own too: its sale loses where the visitor came from.
  const self = referrals.filter((row) => (site && bareHost(row.source) === site) || countingHosts.has(plainHost(row.source)));
  results.push({ check: "SELF_REFERRAL", passing: self.length === 0, names: self.map((row) => row.source), count: self.reduce((sum, row) => sum + row.visits, 0) });
  const payments = referrals.filter((row) => PAYMENT_SOURCES.some((payment) => row.source.toLowerCase() === payment || row.source.toLowerCase().endsWith(`.${payment}`) || row.source.toLowerCase().includes(payment)));
  results.push({ check: "PAYMENT_REFERRALS", passing: payments.length === 0, names: payments.map((row) => row.source), count: payments.reduce((sum, row) => sum + row.visits, 0) });
  // As Channels shows it: a visit Google left Unassigned whose source is an AI assistant's has a channel there.
  const shownChannel = (row: ListRow) => { const { channel, source } = splitChannelKey(row.key); return channelOf(channel, source); };
  const unassigned = channels.filter((row) => shownChannel(row) === "Unassigned").reduce((sum, row) => sum + row.visits, 0);
  // The visits with no first page, from what is held of the same 30 days; a website that doesn't hold them by the day is
  // read from its newest month. Each count is out of its own dates' visits. Until 18 December 2026 this month's so far
  // were shared out over 30 days' visits: one website read 6 in 100 on 17 December, where Google had 13.
  const firstPages = await heldDays(ctx, connection, "landingKind", 30) ?? [];
  const landed = firstPages.length > 0 ? firstPages : await latestList(ctx, connection, "landing", "thisMonth", "lastMonth") ?? [];
  const shareOf = (count: number, rows: readonly ListRow[]) => {
    const visits = rows.reduce((sum, row) => sum + row.visits, 0);
    return { count, share: visits > 0 ? count / visits : 0 };
  };
  const noPage = landed.filter((row) => row.key === NO_PAGE_KIND || row.key === "(not set)").reduce((sum, row) => sum + row.visits, 0);
  const [channelUnknown, pageUnknown] = [shareOf(unassigned, channels), shareOf(noPage, landed)];
  // Which of the two it is goes with the figure: a visit with no first page still has a channel, nearly always.
  const unknown = pageUnknown.share > channelUnknown.share ? { ...pageUnknown, names: [NO_FIRST_PAGE] } : { ...channelUnknown, names: [NO_CHANNEL] };
  results.push({ check: "TOO_MUCH_UNKNOWN", passing: unknown.share <= UNKNOWN_SHARE, ...unknown });

  // 8. Strangers: visits recorded on other addresses — a staging site, spam — but not a shop whose conversions count.
  const strangers = (connection.hostVisits ?? []).filter((entry) => entry.visits > 0 && bareHost(entry.host) !== site && entry.host !== "(not set)" && !countingHosts.has(plainHost(entry.host)));
  results.push({ check: "STRANGERS", passing: strangers.length === 0, names: strangers.map((entry) => entry.host), count: strangers.reduce((sum, entry) => sum + entry.visits, 0) });

  // 9. Counted again: a page Google counts 1.5 times or more a visit that saw it — its contents links taken as new views —
  // which makes visits look deeper than they are (analytics-page-screen-plan.md, phase 6). Google's newest answer for
  // the pages: the last 3 months, which always hold a quarter's days (the two quarters until 2026-10-29). Views that are
  // only people coming back from another page don't count (18 December 2026).
  const pages = await latestList(ctx, connection, "page", "last3Months", "last3Months") ?? [];
  const before = await viewsBefore(ctx, connection);
  const started = new Map((await latestList(ctx, connection, "landing", "last3Months", "last3Months") ?? []).map((row) => [row.key, row.visits]));
  const timesAgain = (row: ListRow) => (before ? countedAgainAVisit(row.visits, before.get(row.key) ?? { itself: 0, door: 0 }, started.get(row.key) ?? null) : row.views / row.visits - 1);
  const again = pages
    .filter((row) => row.views >= COUNTED_AGAIN_FLOOR && row.visits > 0 && row.views / row.visits >= COUNTED_AGAIN && row.key !== "(not set)" && timesAgain(row) >= AGAIN_A_VISIT)
    .sort((left, right) => timesAgain(right) - timesAgain(left));
  const named = await decodePages(ctx, connection.companyWebsiteId, again.slice(0, COUNTED_AGAIN_NAMED).map((row) => row.key));
  results.push({
    check: "COUNTED_AGAIN",
    passing: again.length === 0,
    names: named.map((address) => address.replace(/^https?:\/\/[^/]+/, "") || "/"),
    count: again.length,
  });

  // 10 to 12: what each conversion really is, from each event's times — a day for 30 days, and in the latest 90 days
  // and 12 months, added up from the days, weeks and months held (rules 10 and 11). A list not held so far back yet
  // (a website's first days, before its two years are filled) passes rather than guesses.
  const countedNames = counted.map((event) => event.eventName);
  const seriesRows = await eventDays(ctx, connection);
  const everyDay = timesByDay(seriesRows ?? []);
  const series = newest ? latestDays(everyDay, newest) : everyDay;
  const copies = seriesRows ? somethingElse(countedNames, series) : [];
  results.push({
    check: "SOMETHING_ELSE",
    passing: copies.length === 0,
    names: copies.map((copy) => copy.eventName),
    others: copies.map((copy) => copy.other),
    ...(copies.length > 0 ? { count: copies[0].days } : {}),
  });
  const yearRows = await heldDays(ctx, connection, "event", 365);
  const uncounted = yearRows && seriesRows
    ? enquiriesUncounted(countedNames, yearRows.map((row) => ({ eventName: row.key, times: row.times ?? 0 })), series)
    : [];
  results.push({
    check: "ENQUIRY_UNCOUNTED",
    passing: uncounted.length === 0,
    names: uncounted.map((row) => row.eventName),
    ...(uncounted.length > 0 ? { count: uncounted[0].times } : {}),
  });
  const quarterRows = await heldDays(ctx, connection, "event", 90);
  const quarterTotal = await heldDays(ctx, connection, "total", 90);
  const silent = neverHappening(
    countedNames,
    quarterRows && quarterTotal ? { visits: quarterTotal.reduce((sum, row) => sum + row.visits, 0), times: timesOf(quarterRows) } : null,
    yearRows ? timesOf(yearRows) : null,
  );
  results.push({ check: "NEVER_HAPPENS", passing: silent.names.length === 0, names: silent.names, count: silent.days });

  // 13. Conversions on an address whose conversions don't count, from the weekly ask of every address.
  const elsewhere = site ? conversionsElsewhere(connection.hostConversions ?? [], site, counting) : [];
  results.push({
    check: "CONVERSIONS_ELSEWHERE",
    passing: elsewhere.length === 0,
    names: elsewhere.map((entry) => entry.host),
    count: elsewhere.reduce((sum, entry) => sum + entry.conversions, 0),
  });

  // 14. Two counted events that match day for day: one thing counted twice, a form under two names (Anthony, 2026-11-06).
  const twice = seriesRows && newest ? countedTwice(countedNames, everyDay, newest) : [];
  results.push({
    check: "COUNTED_TWICE",
    passing: twice.length === 0,
    names: twice.map((pair) => pair.eventName),
    others: twice.map((pair) => pair.of),
  });

  // 15. A shop's steps counted as conversions: a basket filled read as a sale or an enquiry (fix 7, 21 November 2026).
  const steps = counted.map((event) => event.eventName).filter((name) => SHOP_STEP_EVENTS.has(name));
  results.push({ check: "STEP_COUNTED", passing: steps.length === 0, names: steps });

  return HEALTH_CHECKS.map((check) => results.find((result) => result.check === check)!);
}

const BELL: Partial<Record<HealthCheck, (result: Result, host: string) => { title: string; body: string }>> = {
  NOTHING_COUNTED: (_, host) => ({ title: `${host}: nothing counts as a conversion`, body: "Tick the events that are a conversion on its Google Analytics Connection page, and their whole history is counted too." }),
  NO_VALUE: (result, host) => ({ title: `${host}: a conversion has no value`, body: `${(result.names ?? []).join(", ")} has no value in Google Analytics or here, so it adds nothing to Value. Set one from Tracking health.` }),
  TRACKING_STOPPED: (_, host) => ({ title: `${host}: Google Analytics stopped counting`, body: "A day went by with no visits after weeks of steady ones: the tracking tag may have come off the website. Tracking health says how to check." }),
  SUDDEN_FALL: (result, host) => ({ title: `${host}: a sudden fall`, body: `The last week's ${(result.names ?? ["visits"])[0]} were ${Math.round((result.share ?? 0) * 100)}% under the four weeks before. Tracking health says what to check.` }),
  SELF_REFERRAL: (_, host) => ({ title: `${host}: its own address as a referral`, body: "Visits are being split in two by a redirect or a second domain. Tracking health says how to fix it." }),
  PAYMENT_REFERRALS: (result, host) => ({ title: `${host}: payment pages taking the credit`, body: `${(result.names ?? []).join(", ")} show up as referrals, taking the credit for sales. Tracking health says how to fix it.` }),
  TOO_MUCH_UNKNOWN: (result, host) => ({ title: `${host}: too many visits of unknown origin`, body: `${Math.round((result.share ?? 0) * 100)}% of visits have no channel or no landing page. Tracking health says what to check.` }),
  STRANGERS: (result, host) => ({ title: `${host}: visits on another address`, body: `${result.count ?? 0} visits were recorded on ${(result.names ?? []).join(", ")}. They're left out of the figures; Tracking health says how to stop them.` }),
  COUNTED_AGAIN: (result, host) => ({ title: `${host}: pages counted more than once a visit`, body: `Google Analytics counts ${(result.names ?? []).join(", ")} again and again in one visit, so pages a visit and bounce rate read better than they are. Tracking health says how to fix it.` }),
  SOMETHING_ELSE: (result, host) => ({
    title: `${host}: a conversion is really something else`,
    body: `${result.names?.[0] ?? ""} matches ${result.others?.[0] ?? ""} on each of the last ${result.count ?? 0} days either happened, so it isn't counting enquiries. Tracking health says how to fix it.`,
  }),
  ENQUIRY_UNCOUNTED: (result, host) => ({
    title: `${host}: an enquiry isn't counted`,
    body: `${(result.names ?? []).join(", ")} happened ${result.count ?? 0} times in 12 months, but nothing counts it as a conversion. Tracking health says how to fix it.`,
  }),
  CONVERSIONS_ELSEWHERE: (result, host) => ({
    title: `${host}: conversions on another address`,
    body: `${result.count ?? 0} conversions in the last 30 days happened on ${(result.names ?? []).join(", ")}, which isn't counted. If it's part of the website — a shop, a booking page — tick it on the Connection page.`,
  }),
  NEVER_HAPPENS: (result, host) => ({
    title: `${host}: a conversion never happens`,
    body: `${(result.names ?? []).join(", ")} hasn't happened once in ${result.count === 90 ? "the last 90 days" : "12 months"}: the tag that sends it may be missing or broken. Tracking health says how to check.`,
  }),
};

/**
 * Run the checks and keep their results. Each check that starts failing
 * tells the platform's super admins in the bell, once (GA12).
 */
export const runHealthChecks = internalMutation({
  args: { connectionId: v.id("googleAnalyticsConnections") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const connection = await ctx.db.get(args.connectionId);
    if (!connection || connection.status !== "CONNECTED") return null;
    const results = await checksOf(ctx, connection);
    const wasFailing = new Set((connection.health?.checks ?? []).filter((check) => !check.passing).map((check) => check.check));
    // Which listed events count the same day for day, for Choose what counts (BT5), from the same days as check 14, and
    // which copy an event never an enquiry over the newest 30, named with it, so ticking one is warned against.
    const series = await eventDays(ctx, connection);
    const listed = (connection.events ?? []).map((event) => event.eventName);
    const everyDay = series && connection.newestDay ? { days: timesByDay(series), newest: connection.newestDay } : null;
    const days = everyDay ? latestDays(everyDay.days, everyDay.newest) : null;
    const copies = everyDay && days
      ? [...countedTwice(listed, everyDay.days, everyDay.newest), ...listed.flatMap((eventName) => {
        const other = lookalikeOf(eventName, days);
        return other ? [{ eventName, of: other.other }] : [];
      })]
      : [];
    await ctx.db.patch(connection._id, { health: { checkedAt: Date.now(), checks: results }, copies, updatedAt: Date.now() });
    const website = await ctx.db.get(connection.websiteId);
    const host = website?.displayHost ?? website?.host ?? "";
    for (const result of results) {
      if (result.passing || wasFailing.has(result.check)) continue;
      const words = BELL[result.check]?.(result, host);
      if (!words) continue;
      await tellSuperAdmins(ctx, connection, words.title, words.body, `/app/analytics/${connection.companyWebsiteId}/tracking-health`, "GOOGLE_ANALYTICS_HEALTH", { once: true });
    }
    return null;
  },
});

/** The platform's super admins read for a notice: people, few by nature. */
const SUPER_ADMINS_READ = 500;
/** A person's unread notices read to find the same alert already waiting. */
const UNREAD_READ = 200;

/**
 * A system alert in the bell, for the platform's super admins alone — never a
 * company's own admins (Anthony, 2026-10-10: "These are system alerts not
 * company alerts; they need to only go to sys admins").
 *
 * With `once`, a person whose bell already holds the same alert unread is not
 * told again: Ronins' three alerts reached the same super admin at 07:43 and
 * again at 07:58 on 2026-10-10 (plan §16), and GA12 says once. The checks'
 * own "was failing" rule stays the first guard; this one holds even when two
 * runs see the same old results.
 */
export async function tellSuperAdmins(
  ctx: MutationCtx,
  connection: Doc<"googleAnalyticsConnections">,
  title: string,
  body: string,
  href: string,
  kind: string,
  options: { once?: boolean } = {},
) {
  const superAdmins = await ctx.db
    .query("users")
    .withIndex("by_role_lastLogin", (q) => q.eq("role", "SUPER_ADMIN"))
    .take(SUPER_ADMINS_READ);
  for (const person of superAdmins) {
    if (options.once) {
      const unread = await ctx.db
        .query("notifications")
        .withIndex("by_user_unread", (q) => q.eq("userId", person._id).eq("readAt", undefined))
        .take(UNREAD_READ);
      if (unread.some((notice) => notice.kind === kind && notice.href === href && notice.title === title)) continue;
    }
    await ctx.runMutation(internal.notifications.notifyUserInternal, { userId: person._id, companyId: connection.companyId, kind, title, body, href });
  }
}
