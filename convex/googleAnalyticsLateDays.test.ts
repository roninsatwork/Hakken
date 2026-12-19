import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";
import { finishScheduled } from "@/src/test/finishScheduled";
import { NEWEST, dayOf, history, type Google } from "@/src/test/googleAnalyticsFake";
import { FINISHED_ON_9_OCTOBER, collectedWebsite } from "@/src/test/googleAnalyticsCollected";
import { shiftDay } from "./searchConsoleDays";
import { encryptConnectorToken } from "./connectorTokenCrypto";
import { fetchedWithout } from "./googleAnalyticsJobs";
import { spansOf } from "./googleAnalyticsLateDays";
import { unpackPart, type PackedPart } from "./googleAnalyticsLists";

/**
 * A day Google sent late (`googleAnalyticsLateDays.ts`). One shop's 12 November 2026 was kept as a day with no visits for good:
 * Google had nothing for it on the three nights it was asked, and 993 visits later (18 December 2026).
 */

const NOW = Date.parse("2026-10-09T09:30:00Z");
const HOUR = 60 * 60_000;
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

/** The asks for which of the blank days have visits: a day each, no device, visits alone. */
const looks = (google: Google, from = 0) => google.calls.slice(from)
  .filter((call) => call.url.endsWith(":runReport"))
  .map((call) => JSON.parse(call.body) as { dimensions: { name: string }[]; metrics: { name: string }[]; dateRanges: { startDate: string; endDate: string }[] })
  .filter((body) => body.dimensions.map((one) => one.name).join() === "date" && body.metrics.map((one) => one.name).join() === "sessions")
  .map((body) => [body.dateRanges[0].startDate, body.dateRanges[0].endDate]);

/** The collector's run for every website, as its schedule starts it. */
async function aNight(t: Harness) {
  const agentId = (await t.run(async (ctx) => await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", "GOOGLE_ANALYTICS_COLLECTOR")).first()))!._id;
  const runId = await t.run(async (ctx) => await ctx.db.insert("agentRuns", {
    agentId, triggerType: "SCHEDULE", objective: "Collect", title: "Google Analytics: Data Collection Scheduler",
    status: "QUEUED", startedAt: Date.now(), updatedAt: Date.now(),
  }));
  await t.action(internal.googleAnalyticsAgentRun.runGoogleAnalyticsCollectorNow, { runId });
  await finishScheduled(t);
}

const visitsOn = (t: Harness, siteId: Id<"companyWebsites">, day: string) => t.run(async (ctx) =>
  (await ctx.db.query("googleAnalyticsDays").withIndex("by_hold_list_device_day", (q) => q.eq("companyWebsiteId", siteId).eq("list", "total").eq("device", "").eq("day", day)).collect())
    .reduce((sum, part) => sum + unpackPart(part as PackedPart).reduce((all, row) => all + row.visits, 0), 0));

describe("days Google sent late", () => {
  test("the night's run asks once for the days held with none, collects the one Google has now, and leaves a quiet day as it is", async () => {
    const t = harness();
    const late = shiftDay(NEWEST, -20);
    const quiet = shiftDay(NEWEST, -15);
    const sent = history(92).filter((visit) => visit.date !== late && visit.date !== quiet);
    const { siteId, connectionId, google } = await collectedWebsite(t, sent, encryptConnectorToken, { firstNight: false, connection: FINISHED_ON_9_OCTOBER });
    expect(await visitsOn(t, siteId, late)).toBe(0);
    expect(await t.query(internal.googleAnalyticsLateDays.blankDays, { companyWebsiteId: siteId, before: NEWEST })).toEqual([late, quiet]);
    // Nothing was held before its first run, so that asked nothing of the kind.
    expect(looks(google)).toEqual([]);

    // By hand, only looking: the one day, for one ask, and nothing collected.
    google.visits.push(...dayOf(late));
    const looked = await t.action(internal.googleAnalyticsLateDaysNow.collectLateDaysNow, { connectionId, look: true });
    expect(looked).toMatchObject({ ok: true, days: [{ from: late, to: late }], rows: 0, requests: 1 });
    expect(await visitsOn(t, siteId, late)).toBe(0);

    // The night's run: one ask across both days, the late one in whole, its month's lists asked again with it.
    const before = google.calls.length;
    vi.setSystemTime(NOW + 15 * HOUR);
    await aNight(t);
    expect(looks(google, before)).toEqual([[late, quiet]]);
    expect(await visitsOn(t, siteId, late)).toBe(16);
    expect(await visitsOn(t, siteId, quiet)).toBe(0);
    const pages = await t.run(async (ctx) => (await ctx.db.query("googleAnalyticsDays").withIndex("by_hold_list_day_device", (q) => q.eq("companyWebsiteId", siteId).eq("list", "channel").eq("day", late)).collect()).length);
    expect(pages).toBeGreaterThan(0);
    const said = await t.run(async (ctx) => (await ctx.db.query("agentRunSteps").collect()).map((step) => JSON.stringify(step)).filter((step) => step.includes("has sent some since")));
    expect(said).toHaveLength(1);
    const connection = (await t.run(async (ctx) => await ctx.db.get(connectionId)))!;
    expect(connection.newestDay! > late).toBe(true);
  });

  test("days in a row are one span, no longer than a step's seven", () => {
    expect(spansOf([])).toEqual([]);
    expect(spansOf(["2026-11-12"])).toEqual([{ from: "2026-11-12", to: "2026-11-12" }]);
    expect(spansOf(["2026-11-30", "2026-12-01", "2026-11-12"])).toEqual([{ from: "2026-11-12", to: "2026-11-12" }, { from: "2026-11-30", to: "2026-12-01" }]);
    const nine = Array.from({ length: 9 }, (_, at) => shiftDay("2026-11-01", at));
    expect(spansOf(nine)).toEqual([{ from: "2026-11-01", to: "2026-11-07" }, { from: "2026-11-08", to: "2026-11-09" }]);
  });

  test("a finished period that holds a late day, or is set against one, is asked again; the rest are not", () => {
    const fetched = [
      { key: "lastWeek", from: "2026-12-07", settled: true, final: true },
      { key: "lastMonth", from: "2026-11-01", settled: true, final: true },
      { key: "lastMonth|fra", from: "2026-11-01", settled: true, final: true },
    ];
    const kept = (day: string) => fetchedWithout(fetched, [{ from: day, to: day }], "2026-12-17").map((entry) => entry.key);
    expect(kept("2026-11-12")).toEqual(["lastWeek"]);
    // October, the month November is set against.
    expect(kept("2026-10-20")).toEqual(["lastWeek"]);
    expect(kept("2026-12-09")).toEqual(["lastMonth", "lastMonth|fra"]);
    expect(fetchedWithout(fetched, [], "2026-12-17")).toEqual(fetched);
  });
});
