import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";
import { finishScheduled } from "@/src/test/finishScheduled";
import { NEWEST, dayOf, type Visit } from "@/src/test/googleAnalyticsFake";
import { FINISHED_ON_9_OCTOBER, collectedWebsite } from "@/src/test/googleAnalyticsCollected";
import { shiftDay } from "./searchConsoleDays";
import { encryptConnectorToken } from "./connectorTokenCrypto";
import { readDayPoints } from "./googleAnalyticsHistory";
import { eventUnits } from "./googleAnalyticsRows";
import { historyFloors } from "./utils/analyticsHistory";

/**
 * Each event's visits and times asked again where only Google's one count was kept (`googleAnalyticsUnits.ts`). One shop's
 * chart said half its visits added to their basket until 28 October 2026, where one in nine did (18 December 2026).
 */

const NOW = Date.parse("2026-10-09T09:30:00Z");
/** The last day kept with Google's one count alone. */
const LAST_BEFORE = shiftDay(NEWEST, -20);
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

beforeEach(() => {
  useFixedDay();
  vi.setSystemTime(NOW);
  vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", Buffer.from(new Uint8Array(32).fill(7)).toString("base64"));
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
});

afterEach(() => {
  vi.useRealTimers();
});

/** Two years of days whose 10 visits on a phone each send the lead two or three times: 25 times, 10 visits. */
function oftenAVisit(): Visit[] {
  return Array.from({ length: 730 }, (_, at) => dayOf(shiftDay(NEWEST, -at))).flat()
    .map((visit) => (visit.events?.generate_lead ? { ...visit, events: { generate_lead: [25, 0] as [number, number] } } : visit));
}

const reports = (google: { calls: { url: string; body: string }[] }, from: number) => google.calls.slice(from).filter((call) => call.url.endsWith(":runReport"));

/** Every point of a list for a year, its visits and the lead's visits and times, as every chart reads them. */
async function pointsOf(t: Harness, siteId: Id<"companyWebsites">, list: "total" | "channel") {
  return await t.run(async (ctx) => {
    const connection = (await ctx.db.query("googleAnalyticsConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", siteId)).first())!;
    const unitsOf = eventUnits(connection);
    const points = await readDayPoints(ctx, connection, list, "", shiftDay(connection.newestDay!, -364), connection.newestDay!);
    return points!.map((point) => {
      const units = point.rows.map((row) => unitsOf(row, "generate_lead"));
      const sum = (values: number[]) => values.reduce((all, value) => all + value, 0);
      return [point.grain, point.start, sum(point.rows.map((row) => row.visits)), sum(units.map((one) => one.visits)), sum(units.map((one) => one.times))] as const;
    });
  });
}

/** The figures as they were kept before 29 October 2026: Google's one count of each event, its visits and times not yet kept. */
async function keptBefore(t: Harness) {
  await t.run(async (ctx) => {
    for (const day of await ctx.db.query("googleAnalyticsDays").collect()) if (day.day <= LAST_BEFORE) await ctx.db.patch(day._id, { eventVisits: undefined, eventTimes: undefined });
    for (const record of await ctx.db.query("googleAnalyticsHistory").collect()) await ctx.db.patch(record._id, { eventVisits: undefined, eventTimes: undefined });
  });
}

describe("each event's visits and times, asked again where only one count was kept", () => {
  test("every day, week and month reads as if both were kept from the start, no visit counted twice, and asked again costs nothing", async () => {
    const t = harness();
    const { siteId, connectionId, google } = await collectedWebsite(t, oftenAVisit(), encryptConnectorToken, { firstNight: false, connection: FINISHED_ON_9_OCTOBER });
    const lists = ["total" as const, "channel" as const];
    expect((await t.action(internal.googleAnalyticsSteps.fillHistory, { connectionId, lists })).ok).toBe(true);
    // A week on: the channels' days past the 92 go into their weeks, and the website's totals keep theirs as days.
    const newest = shiftDay(NEWEST, 7);
    await t.mutation(internal.googleAnalyticsHistory.rollHistory, { companyWebsiteId: siteId, newest });
    await finishScheduled(t);
    await t.run(async (ctx) => await ctx.db.patch(connectionId, { newestDay: newest }));
    expect(await t.query(internal.googleAnalyticsHistory.oldestDayOf, { companyWebsiteId: siteId, list: "total", device: "" })).toBe(historyFloors(NEWEST).day);

    const whole = { total: await pointsOf(t, siteId, "total"), channel: await pointsOf(t, siteId, "channel") };
    expect(whole.total.find(([, start]) => start === LAST_BEFORE)).toEqual(["day", LAST_BEFORE, 16, 10, 25]);
    await keptBefore(t);
    // The fault: every time the lead was sent read as a visit of its own.
    expect((await pointsOf(t, siteId, "total")).find(([, start]) => start === LAST_BEFORE)).toEqual(["day", LAST_BEFORE, 16, 25, 25]);

    const held = (await t.run(async (ctx) => await ctx.db.get(connectionId)))!;
    let asked = google.calls.length;
    expect(await t.action(internal.googleAnalyticsSteps.fillHistory, { connectionId, units: true })).toMatchObject({ ok: true });
    expect(await pointsOf(t, siteId, "total")).toEqual(whole.total);
    expect(await pointsOf(t, siteId, "channel")).toEqual(whole.channel);
    // Only the days without both: none after the last of them, and the weeks before the first day held.
    const days = reports(google, asked).map((call) => (JSON.parse(call.body) as { dateRanges: { endDate: string }[] }).dateRanges[0].endDate);
    expect(days.every((day) => day <= LAST_BEFORE)).toBe(true);
    // How far back the website's figures go is as it was, and no place of its own is left behind.
    const done = (await t.run(async (ctx) => await ctx.db.get(connectionId)))!;
    expect([done.historyFrom, done.historyFilled, done.fillsReached]).toEqual([held.historyFrom, held.historyFilled, held.fillsReached]);

    asked = google.calls.length;
    expect(await t.action(internal.googleAnalyticsSteps.fillHistory, { connectionId, units: true })).toMatchObject({ ok: true, rows: 0, requests: 0 });
    expect(reports(google, asked)).toEqual([]);
  });

  test("stopped part-way by Google's allowance, it carries on after the hour and asks no week it has written again", async () => {
    const t = harness();
    const { siteId, connectionId, google } = await collectedWebsite(t, oftenAVisit(), encryptConnectorToken, { firstNight: false, connection: FINISHED_ON_9_OCTOBER });
    expect((await t.action(internal.googleAnalyticsSteps.fillHistory, { connectionId, lists: ["channel"] })).ok).toBe(true);
    const whole = await pointsOf(t, siteId, "channel");
    await keptBefore(t);
    // The year's first weeks refused for the hour: the months before them are written.
    const floors = historyFloors(NEWEST);
    google.refusing = { when: `"startDate":"${floors.week}`, times: 1, status: 429, message: "Exhausted property tokens per hour quota. This quota will refresh in under an hour." };
    const asked = google.calls.length;
    expect(await t.action(internal.googleAnalyticsSteps.fillHistory, { connectionId, lists: ["channel"], units: true, nightFrom: Date.now() })).toMatchObject({ ok: true, handedOn: "HOUR" });
    await finishScheduled(t);
    expect(await pointsOf(t, siteId, "channel")).toEqual(whole);
    const months = reports(google, asked).filter((call) => call.body.includes(`"startDate":"${floors.month}"`));
    expect(new Set(months.map((call) => call.body)).size).toBe(months.length);
    expect((await t.run(async (ctx) => await ctx.db.get(connectionId)))!.fillsReached).toBeUndefined();
  });
});
