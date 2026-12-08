import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";

import schema from "./schema";
import {
  collectionTimetable,
  isWebsiteDue,
  nextCollection,
  resolveWebsiteSchedule,
  soonestPull,
  type CollectionTimetable,
} from "./seoScheduleService";

/**
 * When a company's work is next sent to DataForSEO.
 *
 * Since 2026-09-25 a company's own schedule wakes nothing: it says when the
 * company falls due, the Planner's next run queues its work, and the
 * Collector's run after that sends it. The Manage Companies table and each
 * company's Collection runs screen both show this time, so both read it here.
 */

const at = (iso: string) => Date.parse(iso);
const daily = (time: string) => JSON.stringify({ version: 2, kind: "recurring", cadence: "daily", timeLocal: time, timezone: "UTC" });
const MONTHLY = JSON.stringify({ version: 2, kind: "recurring", cadence: "monthly", dayOfMonth: 1, timeLocal: "02:10", timezone: "UTC" });

// Friday 25 September 2026, mid-afternoon.
const NOW = new Date("2026-09-25T15:00:00Z");

/** The Planner at 03:00 and the Collector at 04:00 each day, as set up on 2026-09-25. */
const timetable = (overrides: Partial<CollectionTimetable> = {}): CollectionTimetable => ({
  planner: [{ intervalStr: daily("03:00"), nextRunAt: at("2026-09-26T03:00:00Z") }],
  collector: [{ intervalStr: daily("04:00"), nextRunAt: at("2026-09-26T04:00:00Z") }],
  ...overrides,
});

describe("when a company's work is next sent", () => {
  test("a company due now is sent after the Planner's next run, by the Collector's run after it", () => {
    // Daily at 01:00, last collected two days ago: due since this morning.
    const next = nextCollection(timetable(), { intervalStr: daily("01:00"), isActive: true }, at("2026-09-23T12:58:00Z"), NOW);

    expect(next).toEqual({ at: at("2026-09-26T04:00:00Z") });
  });

  test("a company not yet due waits for its own time, then the Planner, then the Collector", () => {
    // Monthly on the 1st at 02:10, collected today: due on 1 October.
    const next = nextCollection(timetable(), { intervalStr: MONTHLY, isActive: true }, at("2026-09-25T12:28:00Z"), NOW);

    expect(next).toEqual({ at: at("2026-10-01T04:00:00Z") });
  });

  test("a Collector run in the same minute as the Planner's is too early, so the one after it counts", () => {
    const sameMinute = timetable({ collector: [{ intervalStr: daily("03:00"), nextRunAt: at("2026-09-26T03:00:00Z") }] });

    const next = nextCollection(sameMinute, { intervalStr: daily("01:00"), isActive: true }, undefined, NOW);

    expect(next).toEqual({ at: at("2026-09-27T03:00:00Z") });
  });

  test("nothing is due while collection is off, and nothing is sent while either agent has no schedule", () => {
    const on = { intervalStr: daily("01:00"), isActive: true };

    expect(nextCollection(timetable(), { ...on, isActive: false }, undefined, NOW)).toEqual({ at: null, why: "OFF" });
    expect(nextCollection(timetable(), null, undefined, NOW)).toEqual({ at: null, why: "OFF" });
    expect(nextCollection(timetable({ planner: [] }), on, undefined, NOW)).toEqual({ at: null, why: "NOT_SCHEDULED" });
    expect(nextCollection(timetable({ collector: [] }), on, undefined, NOW)).toEqual({ at: null, why: "NOT_SCHEDULED" });
  });
});

describe("the two agents' timetable", () => {
  test("is read from their own schedules: switched-on rows only, never a company's setting, none for an agent that is off", async () => {
    const t = convexTest(schema, import.meta.glob("./**/*.*s"));
    const read = await t.run(async (ctx) => {
      const agent = (systemKey: string, isActive: boolean) => ctx.db.insert("agents", {
        name: systemKey, modelId: "none", thinkingMode: false, isActive, systemKey, createdAt: Date.now(), updatedAt: Date.now(),
      });
      const planner = await agent("DATAFORSEO_PLANNER", true);
      const collector = await agent("DATAFORSEO_COLLECTOR", false);
      const companyId = await ctx.db.insert("companies", { name: "Korda", createdAt: Date.now() });
      const schedule = (fields: Record<string, unknown>) => ctx.db.insert("schedules", {
        name: "Schedule", intervalStr: daily("03:00"), isActive: true, createdAt: Date.now(), ...fields,
      } as never);
      await schedule({ agentId: planner, nextRunAt: 1 });
      await schedule({ agentId: planner, isActive: false });
      // A company's setting left over naming the Planner is not the Planner's schedule.
      await schedule({ agentId: planner, companyId });
      await schedule({ agentId: collector });
      return await collectionTimetable(ctx);
    });

    expect(read.planner).toHaveLength(1);
    expect(read.planner[0]).toMatchObject({ nextRunAt: 1 });
    // The Collector is switched off, so the dispatcher runs none of its schedules.
    expect(read.collector).toEqual([]);
  });
});

describe("what one website runs at", () => {
  const company = (isActive: boolean) => ({ intervalStr: MONTHLY, isActive });
  const ownDaily = { refreshIntervalStr: daily("01:00"), collectionEnabled: true };

  test("the company's switch is the master: a website switched on under a company switched off collects nothing", () => {
    // Korda on 2026-10-15: the company off, kordatacle.com on with its own
    // schedule. The Planner plans only companies switched on.
    expect(resolveWebsiteSchedule(company(false), ownDaily, NOW))
      .toEqual({ active: false, intervalStr: daily("01:00"), source: "WEBSITE", nextRunAt: null });
    expect(isWebsiteDue(company(false), ownDaily, undefined, NOW)).toBe(false);
  });

  test("under a company switched on, a website collects unless its own switch is off", () => {
    expect(resolveWebsiteSchedule(company(true), undefined, NOW)).toMatchObject({ active: true, source: "COMPANY" });
    expect(resolveWebsiteSchedule(company(true), ownDaily, NOW)).toMatchObject({ active: true, source: "WEBSITE" });
    expect(resolveWebsiteSchedule(company(true), { collectionEnabled: false }, NOW)).toMatchObject({ active: false, nextRunAt: null });
  });

  test("a day moved later in a month already collected waits for next month", () => {
    // Collected on 5 December; the day moved to the 20th. On the 20th it was due again and bought a second collection.
    const day = (dayOfMonth: number) => JSON.stringify({ version: 2, kind: "recurring", cadence: "monthly", dayOfMonth, timeLocal: "00:00", timezone: "Europe/London" });
    const fifth = at("2026-12-05T00:20:00Z");
    expect(isWebsiteDue(company(true), { refreshIntervalStr: day(20) }, fifth, new Date("2026-12-20T09:00:00Z"))).toBe(false);
    expect(isWebsiteDue(company(true), { refreshIntervalStr: day(20) }, fifth, new Date("2027-01-20T09:00:00Z"))).toBe(true);
    // Moved earlier, it waits for its day next month, as before.
    expect(isWebsiteDue(company(true), { refreshIntervalStr: day(2) }, fifth, new Date("2026-12-28T09:00:00Z"))).toBe(false);
    expect(isWebsiteDue(company(true), { refreshIntervalStr: day(2) }, fifth, new Date("2027-01-02T09:00:00Z"))).toBe(true);
    // Never collected: due on its day.
    expect(isWebsiteDue(company(true), { refreshIntervalStr: day(20) }, undefined, new Date("2026-12-20T09:00:00Z"))).toBe(true);
  });

  test("the month is the UK's: just before midnight UK time on 31 December is still December", () => {
    const first = JSON.stringify({ version: 2, kind: "recurring", cadence: "monthly", dayOfMonth: 1, timeLocal: "00:00", timezone: "Europe/London" });
    // Collected 1 December; on 1 January at 00:30 UK time it's a new month.
    expect(isWebsiteDue(company(true), { refreshIntervalStr: first }, at("2026-12-01T00:20:00Z"), new Date("2027-01-01T00:30:00Z"))).toBe(true);
  });

  test("no company schedule at all means nothing is pulled, whatever the website says", () => {
    expect(resolveWebsiteSchedule(null, ownDaily, NOW).active).toBe(false);
  });

  test("a shared host's pace leaves out a watcher whose company is switched off", () => {
    const off = resolveWebsiteSchedule(company(false), ownDaily, NOW);
    const on = resolveWebsiteSchedule(company(true), undefined, NOW);

    expect(soonestPull([{ resolved: off, watcher: "Korda" }, { resolved: on, watcher: "Ronins" }]))
      .toEqual({ nextRunAt: on.nextRunAt, driver: "Ronins" });
  });
});
