import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { useFixedDay } from "@/src/test/realTime";
import { NEWEST, dayOf, type Visit } from "@/src/test/googleAnalyticsFake";
import { FINISHED_ON_9_OCTOBER, collectedWebsite } from "@/src/test/googleAnalyticsCollected";
import { shiftDay } from "./searchConsoleDays";
import { encryptConnectorToken } from "./connectorTokenCrypto";
import { emptyRow, packList, unpackPart, type PackedPart } from "./googleAnalyticsLists";
import { refOf } from "./holdPageRefs";
import {
  analyticsDaysFrom,
  analyticsYearMissing,
  onePart,
  pointKey,
  readPageSeries,
  reshaped,
  trackedCatchUpSpans,
  trackedPageKey,
  trackedPagesPerAsk,
  wholeMonthsDue,
} from "./googleAnalyticsPageSeries";
import { explorerStep, explorerYearSpan, yearHeldAt } from "./googleAnalyticsPageChannels";
import { TRACKED_PAGE_DAYS_KEPT, dayDevice, historyFloors, pointsBetween, trackedDayFloor } from "./utils/analyticsHistory";
import { weekStart } from "./utils/searchConsolePacks";
import { CALENDAR_PERIODS, periodSpan, type CalendarPeriod } from "./utils/calendarPeriods";

/**
 * A page tracked in Search Console keeps its days a year and a half back (Anthony, 15 December 2026: every chart with
 * Compare with offers "the same dates last year", and "it will be every page but today its tracked pages only"): 550
 * days as days once the catch-up has filled them, where any other page keeps 92, rolled back to 92 once untracked or
 * once a fill's week or month is written over them; read a day at a time a year back only once filled; the explorer's
 * year line says whether it's held at the chart's step, and why not.
 */

/** 15 December 2026: Google Analytics' newest whole day is the 14th. */
const TODAY = "2026-12-15";
const LATEST = "2026-12-14";
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

beforeEach(() => {
  useFixedDay(TODAY);
});

afterEach(() => {
  vi.useRealTimers();
});

const row = (key: string, visits: number) => ({ ...emptyRow(key), visits });
const AGENCY = "https://www.acme-shop.test/ai-agency/";
const BLOG = "https://www.acme-shop.test/blog/";

/** A connected website with two pages numbered, /ai-agency/ (~0) and /blog/ (~1), held to `LATEST`. */
async function website(t: ReturnType<typeof harness>, connection: { trackedDays?: Array<{ page: string; from: string; at: number }> } = {}) {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    await ctx.db.insert("holdPageAddresses", { companyWebsiteId: holdId, record: 0, addresses: [AGENCY, BLOG] });
    const connectionId = await ctx.db.insert("googleAnalyticsConnections", {
      companyId, companyWebsiteId: holdId, websiteId, status: "CONNECTED", property: "properties/1", newestDay: LATEST,
      backfilledAt: 10, pageHistoryFrom: historyFloors(LATEST).month, pageChannelsFrom: historyFloors(LATEST).month, ...connection, createdAt: 1, updatedAt: 1,
    });
    return { holdId, connectionId };
  });
}

async function track(t: ReturnType<typeof harness>, holdId: Id<"companyWebsites">, key: string) {
  await t.run(async (ctx) => {
    await ctx.db.insert("searchConsoleTracked", { companyWebsiteId: holdId, kind: "page", key, createdAt: 1 });
  });
}

/** A day's visits on each of these days back from `LATEST`. */
const daysBack = (...back: number[]) => back.map((at) => row(shiftDay(LATEST, -at), 1));

/** A page's record as held, each point's key and visits in key order: only what's asserted leaves the test database. */
async function heldRows(t: ReturnType<typeof harness>, holdId: Id<"companyWebsites">, list: "landing" | "page", page: string, device = ""): Promise<Array<[string, number]>> {
  return await t.run(async (ctx) => {
    const record = await ctx.db.query("googleAnalyticsPageSeries").withIndex("by_hold_list_page_device", (q) => q.eq("companyWebsiteId", holdId).eq("list", list).eq("page", page).eq("device", device)).first();
    const rows = record ? unpackPart(record as PackedPart).map((one): [string, number] => [one.key, one.visits]) : [];
    return rows.sort(([a], [b]) => (a < b ? -1 : 1));
  });
}

describe("a tracked page's days kept 550 days, any other page's 92", () => {
  test("the rule: 550 is Last 6 months a year back, the newest included, at most", () => {
    expect(TRACKED_PAGE_DAYS_KEPT).toBe(550);
    expect(trackedDayFloor(LATEST)).toBe("2025-06-13");
    // Last 6 months on 15 December 2026 a year back starts on 15 June 2025: inside the 550 days.
    const half = periodSpan("last6Months", TODAY, LATEST)!;
    expect(explorerYearSpan("last6Months", half, LATEST).from >= trackedDayFloor(LATEST)).toBe(true);
    const rows = daysBack(10, 100, 300, 549, 560);
    const tracked = reshaped(rows, LATEST, trackedDayFloor(LATEST)).map((one) => one.key).sort();
    // 560 days back is before the floor: into its month.
    expect(tracked).toEqual(["m:2025-06-01", ...daysBack(549, 300, 100, 10).map((one) => one.key)].sort());
    // Any other page: the 92 days, then weeks, then months.
    const other = reshaped(rows, LATEST).map((one) => one.key);
    expect(other.filter((key) => !key.includes(":"))).toEqual([shiftDay(LATEST, -10)]);
  });

  test("a chart's points: days from the first day held as a day, months before it, no week between", () => {
    const daysFrom = trackedDayFloor(LATEST);
    const points = pointsBetween("2025-05-01", "2025-07-31", LATEST, daysFrom);
    expect(points[0]).toEqual({ grain: "month", start: "2025-05-01", end: "2025-05-31" });
    // June's month cut where the days begin, so no day is drawn twice.
    expect(points[1]).toEqual({ grain: "month", start: "2025-06-01", end: "2025-06-12" });
    expect(points.slice(2).every((point) => point.grain === "day")).toBe(true);
    expect(points[2].start).toBe(daysFrom);
    expect(pointsBetween("2025-06-01", "2025-07-31", LATEST).some((point) => point.grain === "day")).toBe(false);
  });

  test("a record's parts packed as one: a tracked page's 550 days by channel pass the 2,000 rows a part holds", () => {
    const rows = Array.from({ length: 2_300 }, (_, at) => ({ ...row(`${shiftDay(LATEST, -Math.floor(at / 5))}\u001fC${at % 5}`, at), counts: new Map([["lead", at % 3]]) }));
    const parts = packList("series", rows, ["lead"]);
    expect(parts).toHaveLength(2);
    const back = unpackPart(onePart(parts));
    expect(back).toHaveLength(2_300);
    expect(back.reduce((sum, one) => sum + one.visits, 0)).toBe(rows.reduce((sum, one) => sum + one.visits, 0));
    expect(back.reduce((sum, one) => sum + (one.counts.get("lead") ?? 0), 0)).toBe(rows.reduce((sum, one) => sum + (one.counts.get("lead") ?? 0), 0));
  });

  test("written: a tracked page not yet filled rolls its days past 92 into their weeks, as a page nobody tracks does", async () => {
    const t = harness();
    const { holdId, connectionId } = await website(t);
    await track(t, holdId, AGENCY);
    const part = packList("series", daysBack(10, 100, 300, 549), [])[0];
    await t.mutation(internal.googleAnalyticsPageSeries.writePageSeries, {
      connectionId, property: "properties/1", newest: LATEST, records: [refOf(0), refOf(1)].map((page) => ({ list: "landing" as const, page, device: "", part })),
    });
    const [agency, blog] = [await heldRows(t, holdId, "landing", refOf(0)), await heldRows(t, holdId, "landing", refOf(1))];
    expect(agency).toEqual(blog);
    expect(agency.map(([key]) => key).filter((key) => !key.includes(":"))).toEqual([shiftDay(LATEST, -10)]);
    expect(agency.some(([key]) => key === `w:${weekStart(shiftDay(LATEST, -100))}`)).toBe(true);
  });

  test("written: a filled tracked page keeps its 550 days, its other home country's and another page their 92, and one no longer tracked rolls back", async () => {
    const t = harness();
    const { holdId, connectionId } = await website(t, { trackedDays: [{ page: AGENCY, from: trackedDayFloor(LATEST), at: 20 }] });
    await track(t, holdId, "https://www.acme-shop.test/ai-agency");
    const write = async () => {
      const part = packList("series", daysBack(10, 100, 300, 549), [])[0];
      await t.mutation(internal.googleAnalyticsPageSeries.writePageSeries, {
        connectionId, property: "properties/1", newest: LATEST,
        records: [
          ...[refOf(0), refOf(1)].map((page) => ({ list: "landing" as const, page, device: "", part })),
          { list: "landing" as const, page: refOf(0), device: dayDevice("", "IT"), part },
        ],
      });
    };
    const keysOf = async (page: string, device = "") => (await heldRows(t, holdId, "landing", page, device)).map(([key]) => key);
    await write();
    // /ai-agency/ is tracked without its closing slash: the same page.
    expect(await keysOf(refOf(0))).toEqual(daysBack(549, 300, 100, 10).map((one) => one.key).sort());
    expect((await keysOf(refOf(1))).filter((key) => !key.includes(":"))).toEqual([shiftDay(LATEST, -10)]);
    expect((await keysOf(refOf(0), dayDevice("", "IT"))).filter((key) => !key.includes(":"))).toEqual([shiftDay(LATEST, -10)]);
    // Untracked: written again, its days past 92 roll into their weeks and months, and it's no longer held a year back.
    await t.run(async (ctx) => {
      for (const one of await ctx.db.query("searchConsoleTracked").collect()) await ctx.db.delete(one._id);
    });
    await write();
    expect((await keysOf(refOf(0))).filter((key) => !key.includes(":"))).toEqual([shiftDay(LATEST, -10)]);
    expect((await t.run(async (ctx) => await ctx.db.get(connectionId)))?.trackedDays).toBeUndefined();
  });

  test("a fill's week over days held counts the dates once, and leaves the days it doesn't hold", async () => {
    const t = harness();
    const { holdId, connectionId } = await website(t, { trackedDays: [{ page: AGENCY, from: trackedDayFloor(LATEST), at: 20 }] });
    await track(t, holdId, AGENCY);
    const write = async (page: string, rows: ReturnType<typeof row>[], newest = LATEST) => {
      await t.mutation(internal.googleAnalyticsPageSeries.writePageSeries, {
        connectionId, property: "properties/1", newest, records: [{ list: "landing" as const, page, device: "", part: packList("series", rows, [])[0] }],
      });
    };
    const visits = (rows: Array<[string, number]>, from: string, to: string) => rows.filter(([key]) => {
      const day = key.slice(key.indexOf(":") + 1);
      return day >= from && day <= to;
    }).reduce((sum, [, count]) => sum + count, 0);
    // A week 200 days back, a visit a day, kept as days by the filled tracked page; then a fill's week of 10 over it.
    const week = weekStart(shiftDay(LATEST, -200));
    const days = Array.from({ length: 7 }, (_, at) => row(shiftDay(week, at), 1));
    await write(refOf(0), [...days, row(shiftDay(LATEST, -10), 2)]);
    expect(visits(await heldRows(t, holdId, "landing", refOf(0)), week, shiftDay(week, 6))).toBe(7);
    await write(refOf(0), [row(pointKey("week", week), 10)]);
    const agency = await heldRows(t, holdId, "landing", refOf(0));
    expect(agency.filter(([key]) => key === pointKey("week", week) || (key >= week && key <= shiftDay(week, 6)))).toEqual([[pointKey("week", week), 10]]);
    expect(agency).toContainEqual([shiftDay(LATEST, -10), 2]);
    // Its days are no longer all held a year back: to be filled again.
    expect((await t.run(async (ctx) => await ctx.db.get(connectionId)))?.trackedDays).toBeUndefined();
    // A page kept by the 92 days, its record written days ago: a fill's week stands for the days it holds, once. The
    // week the 92 days begin in (16 September, a Wednesday, two days on) is asked to the day before them: the days from
    // the 16th stay days.
    const later = shiftDay(LATEST, 2);
    const floor = historyFloors(later).day;
    await t.run(async (ctx) => {
      const held = [...days, ...Array.from({ length: 7 }, (_, at) => row(shiftDay(weekStart(floor), at), 1))];
      await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: "landing", page: refOf(1), device: "", ...packList("series", held, [])[0], lastDay: LATEST, fetchedAt: 1 });
    });
    await write(refOf(1), [row(pointKey("week", week), 10), row(pointKey("week", weekStart(floor)), 5)], later);
    const blog = await heldRows(t, holdId, "landing", refOf(1));
    expect(visits(blog, week, shiftDay(week, 6))).toBe(10);
    expect(blog.filter(([key]) => key === pointKey("week", weekStart(floor)) || (key >= weekStart(floor) && key <= shiftDay(weekStart(floor), 6)))).toEqual([
      [pointKey("week", weekStart(floor)), 5], ...Array.from({ length: 5 }, (_, at): [string, number] => [shiftDay(floor, at), 1]),
    ].sort(([a], [b]) => (a < b ? -1 : 1)));
  });
});

describe("a tracked page read a day at a time a year back only once filled", () => {
  test("filled, its days from the floor; tracked but not filled, or untracked, the 92 days, and why", async () => {
    const t = harness();
    const { holdId, connectionId } = await website(t, { trackedDays: [{ page: AGENCY, from: trackedDayFloor(LATEST), at: 20 }] });
    await track(t, holdId, AGENCY);
    await track(t, holdId, BLOG);
    // Both pages' records hold a day a year back and its week, as the catch-up and the fill leave them.
    await t.run(async (ctx) => {
      for (const page of [refOf(0), refOf(1)]) {
        const rows = page === refOf(0) ? [row("2025-12-08", 3), row("2025-12-09", 2)] : [row(pointKey("month", "2025-12-01"), 5)];
        await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: "landing", page, device: "", ...packList("series", rows, [])[0], lastDay: "2025-12-31", fetchedAt: 1 });
      }
    });
    const read = await t.run(async (ctx) => {
      const connection = (await ctx.db.get(connectionId))!;
      const agencyFrom = await analyticsDaysFrom(ctx, connection, [refOf(0)]);
      const blogFrom = await analyticsDaysFrom(ctx, connection, [refOf(1)]);
      // Only what's asserted comes out of the test database: a point's grain, first day and visits.
      const shape = (points: Awaited<ReturnType<typeof readPageSeries>>) => points?.map((point) => [point.grain, point.start, point.row.visits]) ?? null;
      const agency = shape(await readPageSeries(ctx, connection, "landing", refOf(0), "", "2025-12-08", "2025-12-14", "", agencyFrom ?? undefined));
      const blog = shape(await readPageSeries(ctx, connection, "landing", refOf(1), "", "2025-12-01", "2025-12-14", "", blogFrom ?? undefined));
      return {
        agencyFrom, blogFrom, agency, blog,
        missing: [
          await analyticsYearMissing(ctx, connection, [refOf(0)], "2025-12-08"),
          await analyticsYearMissing(ctx, connection, [refOf(1)], "2025-12-08"),
          await analyticsYearMissing(ctx, connection, [refOf(0)], shiftDay(LATEST, -20)),
          // Cleared since it was filled: a new property's figures, not believed.
          await analyticsYearMissing(ctx, { ...connection, backfilledAt: 30 }, [refOf(0)], "2025-12-08"),
        ],
      };
    });
    expect(read.agencyFrom).toBe(trackedDayFloor(LATEST));
    expect(read.blogFrom).toBe(historyFloors(LATEST).day);
    expect(read.agency).toEqual([
      ["day", "2025-12-08", 3], ["day", "2025-12-09", 2], ["day", "2025-12-10", 0], ["day", "2025-12-11", 0], ["day", "2025-12-12", 0], ["day", "2025-12-13", 0], ["day", "2025-12-14", 0],
    ]);
    // Not filled: the month, cut where the year's weeks begin.
    expect(read.blog).toEqual([["month", "2025-12-01", 5]]);
    expect(read.missing).toEqual([null, "notFilled", null, "notFilled"]);
    // A page nobody tracks: untracked.
    const untracked = await t.run(async (ctx) => {
      for (const one of await ctx.db.query("searchConsoleTracked").collect()) await ctx.db.delete(one._id);
      return await analyticsYearMissing(ctx, (await ctx.db.get(connectionId))!, [refOf(1)], "2025-12-08");
    });
    expect(untracked).toBe("untracked");
  });
});

describe("the explorer's same dates last year, for every period the menu offers", () => {
  const expected: Record<CalendarPeriod, { from: string; to: string; untracked: boolean }> = {
    thisWeek: { from: "2025-12-15", to: "2025-12-15", untracked: false },
    lastWeek: { from: "2025-12-08", to: "2025-12-14", untracked: false },
    last2Weeks: { from: "2025-12-02", to: "2025-12-15", untracked: false },
    thisMonth: { from: "2025-12-01", to: "2025-12-14", untracked: false },
    lastMonth: { from: "2025-11-01", to: "2025-11-30", untracked: false },
    last3Months: { from: "2025-09-15", to: "2025-12-14", untracked: false },
    last6Months: { from: "2025-06-15", to: "2025-12-14", untracked: false },
    // The 12 months before, by the month: held for any page.
    last12Months: { from: "2024-12-15", to: "2025-12-14", untracked: true },
  };

  test("the dates, and whether they're held at the chart's step for a filled tracked page and for any other", () => {
    const heldFrom = historyFloors(LATEST).month;
    for (const period of CALENDAR_PERIODS) {
      const span = periodSpan(period, TODAY, LATEST)!;
      const year = explorerYearSpan(period, span, LATEST);
      expect([period, year.from, year.to]).toEqual([period, expected[period].from, expected[period].to]);
      const step = explorerStep(period, span);
      const filled = pointsBetween(year.from, year.to, LATEST, trackedDayFloor(LATEST));
      const other = pointsBetween(year.from, year.to, LATEST);
      expect([period, yearHeldAt(step, heldFrom, year.from, filled)]).toEqual([period, true]);
      expect([period, yearHeldAt(step, heldFrom, year.from, other)]).toEqual([period, expected[period].untracked]);
    }
    // Nothing kept by channel that far back: not held, whatever the grain.
    expect(yearHeldAt("month", "2025-01-01", "2024-12-15", [{ grain: "month" }])).toBe(false);
  });
});

describe("the catch-up of the tracked pages' days", () => {
  test("its dates and pieces: the two years' months, then days to the 92, a piece's pages kept to an ask's rows", () => {
    const spans = trackedCatchUpSpans(LATEST);
    expect(spans).toMatchObject({
      from: historyFloors(LATEST).month, to: shiftDay(historyFloors(LATEST).day, -1), daysFrom: "2025-06-13",
      months: { lead: "yearMonth", from: "2024-12-01", to: "2025-05-31" },
      days: { lead: "date", from: "2025-06-01", to: "2026-09-13" },
    });
    expect(trackedPagesPerAsk(470)).toBe(21);
    expect(trackedPagesPerAsk(100_000)).toBe(1);
    expect(trackedPageKey("https://www.ronins.co.uk/AI-Agency/?x=1")).toBe("/ai-agency");
    expect(trackedPageKey("https://www.ronins.co.uk/")).toBe("/");
  });

  test("its plan on a connection: the tracked pages not filled yet, in pieces, the asks they make, and nothing asked", async () => {
    const t = harness();
    const { holdId, connectionId } = await website(t, { trackedDays: [{ page: AGENCY, from: trackedDayFloor(LATEST), at: 20 }] });
    for (let at = 0; at < 25; at += 1) await track(t, holdId, `https://www.acme-shop.test/page-${String(at).padStart(2, "0")}/`);
    await track(t, holdId, AGENCY);
    // The same page as /page-00/ by its key: asked once.
    await track(t, holdId, "https://www.acme-shop.test/PAGE-00");
    await t.run(async (ctx) => {
      await ctx.db.patch(connectionId, { events: [{ eventName: "generate_lead", counted: true, analyticsValue: null, hakkenValue: null, lastThirtyDays: 0 }] });
    });
    const plan = await t.query(internal.googleAnalyticsPageSeries.trackedDaysPlan, { connectionId });
    expect(plan).toMatchObject({ problem: null, newest: LATEST, daysFrom: "2025-06-13", filled: 1 });
    expect(plan.pages).toHaveLength(25);
    expect(plan.pieces.map((piece) => piece.length)).toEqual([21, 4]);
    // Four lists, their months and days, each its figures and key events.
    expect([plan.asks, plan.requests, plan.tokens]).toEqual([16, 32, null]);
    // Not before each page by channel is filled back two years.
    await t.run(async (ctx) => {
      await ctx.db.patch(connectionId, { pageChannelsFrom: LATEST });
    });
    expect((await t.query(internal.googleAnalyticsPageSeries.trackedDaysPlan, { connectionId })).problem).toMatch(/by channel/);
  });
});

describe("the catch-up run, Google faked", () => {
  test("asks a tracked page's days a year back, writes them as days, and the explorer draws the same dates last year a day at a time", async () => {
    // 9 October 2026, as the explorer's own tests: Last month is September, a year back September 2025.
    vi.setSystemTime(Date.parse("2026-10-09T09:30:00Z"));
    vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", Buffer.from(new Uint8Array(32).fill(7)).toString("base64"));
    vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
    vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
    const t = harness();
    const twoYears: Visit[] = Array.from({ length: 730 }, (_, at) => dayOf(shiftDay(NEWEST, -at))).flat();
    const { siteId, connectionId, user, google } = await collectedWebsite(t, twoYears, encryptConnectorToken, {
      connection: { ...FINISHED_ON_9_OCTOBER, periodsFetched: FINISHED_ON_9_OCTOBER.periodsFetched.filter((period) => period.key !== "lastMonth") },
    });
    const list = await user.query(api.googleAnalyticsReads.analyticsListPage, { siteId, list: "landing", period: "lastMonth", device: "", page: 1, rows: 25 });
    const refFor = (address: string) => list.rows.find((one) => one.label === address)!.key;
    const [agency, home] = [refFor(AGENCY), refFor("https://www.acme-shop.test/")];
    await t.run(async (ctx) => {
      await ctx.db.insert("searchConsoleTracked", { companyWebsiteId: siteId, kind: "page", key: AGENCY, createdAt: 1 });
    });
    const before = await user.query(api.googleAnalyticsPageChannels.analyticsPageChannelExplorer, { siteId, page: agency, period: "lastMonth", device: "" });
    // Before the catch-up, September 2025 is kept only as the month's total: the chart says so, as the box compares with it.
    expect(before).toMatchObject({ yearFrom: "2025-09-01", yearTo: "2025-09-30", yearHeld: false, yearMissing: "coarse" });
    const asked = google.calls.length;
    const outcome = await t.action(internal.googleAnalyticsTrackedDays.catchUpTrackedDays, { connectionId });
    expect(outcome).toMatchObject({ ok: true, pieces: 1 });
    // Each list asked for the tracked page alone, but the assistants', asked for their sources.
    const bodies = google.calls.slice(asked).filter((call) => call.url.endsWith(":runReport")).map((call) => call.body);
    expect(bodies.length).toBeGreaterThan(0);
    expect(bodies.filter((body) => body.includes("/ai-agency")).length).toBeGreaterThanOrEqual(6);
    const after = await user.query(api.googleAnalyticsPageChannels.analyticsPageChannelExplorer, { siteId, page: agency, period: "lastMonth", device: "" });
    expect(after).toMatchObject({ yearHeld: true, yearMissing: null });
    expect(after.year).toHaveLength(30);
    expect(after.year.every((point) => point.day === point.lastDay && point.rows.some((one) => one.channel === "AI assistants" && one.visits === 4))).toBe(true);
    // Any other page: the month, as before, and why.
    const other = await user.query(api.googleAnalyticsPageChannels.analyticsPageChannelExplorer, { siteId, page: home, period: "lastMonth", device: "" });
    expect(other).toMatchObject({ yearHeld: false, yearMissing: "coarse" });
    expect(other.year).toHaveLength(1);
    // Nothing left to fill: a second press asks nothing.
    const again = google.calls.length;
    expect(await t.action(internal.googleAnalyticsTrackedDays.catchUpTrackedDays, { connectionId })).toMatchObject({ ok: true, pieces: 0 });
    expect(google.calls.length).toBe(again);
  });
});

/**
 * Each page's months asked of Google again whole, once every week that starts in them has rolled in (Anthony, 16
 * December 2026: "Fix them"). A week rolls into the month it starts in, so ronins.co.uk's November 2025 was 3 to 30
 * November, set against all of November 2026 on Insights → Pages.
 */
describe("each page's months asked whole once their weeks have rolled in (16 December 2026)", () => {
  test("due: the months after the last asked whole that end before the year's weeks begin, none past two years", () => {
    // On 14 December 2026 the year's weeks begin on Monday 15 December 2025: November 2025 is the last month due.
    expect(historyFloors(LATEST).week).toBe("2025-12-15");
    expect(wholeMonthsDue(LATEST, "2025-09-30")).toEqual([
      { lead: "yearMonth", from: "2025-10-01", to: "2025-10-31" },
      { lead: "yearMonth", from: "2025-11-01", to: "2025-11-30" },
    ]);
    expect(wholeMonthsDue(LATEST, "2025-11-30")).toEqual([]);
    // Never past the two years kept: December 2024 to November 2025.
    const all = wholeMonthsDue(LATEST, "2020-01-31").map((month) => month.from);
    expect([all.length, all[0], all.at(-1)]).toEqual([12, "2024-12-01", "2025-11-01"]);
    // December 2025 falls due once its last week, 29 December to 4 January, has rolled in.
    expect(wholeMonthsDue("2027-01-03", "2025-11-30")).toEqual([]);
    expect(wholeMonthsDue("2027-01-04", "2025-11-30")).toEqual([{ lead: "yearMonth", from: "2025-12-01", to: "2025-12-31" }]);
  });

  test("written: the whole month takes the place of what its weeks made, the month before keeps its own", async () => {
    const t = harness();
    const { holdId, connectionId } = await website(t);
    const write = async (rows: ReturnType<typeof row>[], whole?: boolean) => {
      await t.mutation(internal.googleAnalyticsPageSeries.writePageSeries, {
        connectionId, property: "properties/1", newest: LATEST, ...(whole ? { whole } : {}),
        records: [{ list: "landing" as const, page: refOf(1), device: "", part: packList("series", rows, [])[0] }],
      });
    };
    // Weeks from 27 October 2025: the first rolls into October with 1 and 2 November, the rest into November.
    await write(["2025-10-27", "2025-11-03", "2025-11-10", "2025-11-17", "2025-11-24"].map((week) => row(pointKey("week", week), 10)));
    expect(await heldRows(t, holdId, "landing", refOf(1))).toEqual([["m:2025-10-01", 10], ["m:2025-11-01", 40]]);
    await write([row(pointKey("month", "2025-11-01"), 43)], true);
    expect(await heldRows(t, holdId, "landing", refOf(1))).toEqual([["m:2025-10-01", 10], ["m:2025-11-01", 43]]);
  });

  test("written: never over a filled tracked page's days, which already add up to the month", async () => {
    const t = harness();
    const { holdId, connectionId } = await website(t, { trackedDays: [{ page: AGENCY, from: trackedDayFloor(LATEST), at: 20 }] });
    await track(t, holdId, AGENCY);
    const write = async (rows: ReturnType<typeof row>[], whole?: boolean) => {
      await t.mutation(internal.googleAnalyticsPageSeries.writePageSeries, {
        connectionId, property: "properties/1", newest: LATEST, ...(whole ? { whole } : {}),
        records: [refOf(0), refOf(1)].map((page) => ({ list: "landing" as const, page, device: "", part: packList("series", rows, [])[0] })),
      });
    };
    await write([row("2025-11-09", 4)]);
    await write([row(pointKey("month", "2025-11-01"), 50)], true);
    expect(await heldRows(t, holdId, "landing", refOf(0))).toEqual([["2025-11-09", 4]]);
    expect(await heldRows(t, holdId, "landing", refOf(1))).toEqual([["m:2025-11-01", 50]]);
    expect((await t.run(async (ctx) => await ctx.db.get(connectionId)))?.trackedDays).toHaveLength(1);
  });
});
