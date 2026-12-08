import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";
import { NEWEST, history } from "@/src/test/googleAnalyticsFake";
import { FINISHED_ON_9_OCTOBER, collectedWebsite } from "@/src/test/googleAnalyticsCollected";
import { encryptConnectorToken } from "./connectorTokenCrypto";
import { reportDates, reportWeeks } from "./utils/seoReportShape";
import { emptyRow, packList } from "./googleAnalyticsLists";
import { trackedKeysIn } from "./seoReportGatherAnalytics";

/**
 * The SEO Report's Google Analytics figures, read from what Google Analytics keeps (R14), on a property collected with
 * Google faked: each day 10 visits and a lead from Organic Search, 4 visits and a call from a referral, 2 direct.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

beforeEach(() => {
  useFixedDay();
  vi.setSystemTime(Date.parse("2026-10-09T09:30:00Z"));
  vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", Buffer.from(new Uint8Array(32).fill(7)).toString("base64"));
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the SEO Report's Google Analytics figures", () => {
  test("organic visits, conversions and leads by channel and week, and the day totals held", async () => {
    const t = harness();
    const { siteId } = await collectedWebsite(t, history(120), encryptConnectorToken, { firstNight: false, connection: FINISHED_ON_9_OCTOBER });
    const dates = reportDates("2026-10-09");
    expect(dates.to).toBe(NEWEST);
    const weeks = reportWeeks(dates.to);
    const figures = (await t.query(internal.seoReportGatherAnalytics.analyticsFigures, { companyWebsiteId: siteId, ...dates, weeks }))!;
    expect(figures).toMatchObject({
      organicVisits: { now: 300, before: 300 },
      conversions: { now: 60, before: 60 },
      visits: 480,
      shop: false,
    });
    // The 92 days a first collection holds: the days past them fill forward, to 183.
    expect(figures.performance).toHaveLength(92);
    expect(figures.performance.at(-1)).toMatchObject({ day: NEWEST, visits: 16, conversions: 2 });
    // Named as the Channels screen names them, Perplexity among the AI assistants. Equal conversions: more visits first.
    expect(figures.channels.map((channel) => [channel.name, channel.conversions, channel.before, channel.visits])).toEqual([
      ["Organic Search", 30, 30, 300], ["AI assistants", 30, 30, 120], ["Direct", 0, 0, 60],
    ]);
    // Whole weeks, 6 July to 4 October. The 92 days held start inside the first, so it's empty, not 0: the read
    // starts at the first week held whole. The part week of 5 to 8 October isn't one of them.
    expect(weeks[0]).toBe("2026-07-06");
    expect(weeks.at(-1)).toBe("2026-09-28");
    expect(figures.channels[0].weeks[0]).toBeNull();
    expect(figures.channels[0].weeks[1]).toBe(7);
    expect(figures.channels[0].weeks.at(-1)).toBe(7);
  });

  test("conversions before are known only when Google Analytics holds the whole 30 days before", async () => {
    const t = harness();
    const { siteId } = await collectedWebsite(t, history(120), encryptConnectorToken, { firstNight: false, connection: FINISHED_ON_9_OCTOBER });
    const dates = reportDates("2026-10-09");
    const weeks = reportWeeks(dates.to);
    // Held from ten days before the end of the 30 before: those ten days were 20, never a Before.
    await t.run(async (ctx) => {
      const connection = (await ctx.db.query("googleAnalyticsConnections").first())!;
      await ctx.db.patch(connection._id, { oldestDay: "2026-08-31" });
    });
    const figures = (await t.query(internal.seoReportGatherAnalytics.analyticsFigures, { companyWebsiteId: siteId, ...dates, weeks }))!;
    expect(dates.beforeFrom < "2026-08-31").toBe(true);
    expect(figures.conversions).toEqual({ now: 60, before: null });
    expect(figures.organicVisits.before).toBeNull();
  });

  test("the Conversions map's four grids, added up from the days kept, with the 30 days before beside them", async () => {
    const t = harness();
    const { siteId } = await collectedWebsite(t, history(120), encryptConnectorToken, { firstNight: false, connection: FINISHED_ON_9_OCTOBER });
    const dates = reportDates("2026-10-09");
    const grid = async (columns: "kind" | "channel" | "device" | "country") =>
      (await t.query(internal.seoReportGatherAnalytics.conversionsGridFigures, { companyWebsiteId: siteId, columns, ...dates }))!;
    const channel = await grid("channel");
    expect(channel.main).toBe("gbr");
    expect(channel.grid.hasBefore).toBe(true);
    // Named as the Channels screen and Leads name them, the busiest first: Perplexity among the AI assistants, where
    // Google filed it under Referral. The map had said Referral beside Leads' AI assistants (8 December 2026).
    expect(channel.grid.columns.map((column) => [column.key, column.visits, column.visitsBefore])).toEqual([
      ["Organic Search", 300, 300], ["AI assistants", 120, 120], ["Direct", 60, 60],
    ]);
    expect(channel.grid.rows.map((row) => [row.eventName, row.counted, row.name, row.cells.map((cell) => cell.visits)])).toEqual([
      ["generate_lead", true, null, [30, 0, 0]], ["click_tel", true, null, [0, 30, 0]],
    ]);
    expect((await grid("device")).grid.columns.map((column) => [column.key, column.visits])).toEqual([["desktop", 180], ["mobile", 300]]);
    // The main country is the "" column, named on screen from `main`.
    expect((await grid("country")).grid.columns.map((column) => [column.key, column.visits])).toEqual([["", 480]]);
    // No page classified yet: every landing page is Unclassified.
    expect((await grid("kind")).grid.columns.map((column) => [column.key, column.visits])).toEqual([["NOT_SORTED", 480]]);
  });

  test("each tracked page's visits and conversions a week, from every key its landing days are kept under", async () => {
    const t = harness();
    const { siteId, connectionId } = await collectedWebsite(t, history(120), encryptConnectorToken, { firstNight: false, connection: FINISHED_ON_9_OCTOBER });
    const dates = reportDates("2026-10-09");
    const weeks = reportWeeks(dates.to);
    const day = (key: string, visits: number, leads = 0) => {
      const row = { ...emptyRow(key), visits };
      if (leads > 0) row.counts.set("generate_lead", leads);
      return row;
    };
    await t.run(async (ctx) => {
      await ctx.db.patch(connectionId, { pageHistoryFrom: "2024-10-01" });
      const series = async (page: string, rows: ReturnType<typeof day>[]) => {
        const [part] = packList("series", rows, ["generate_lead"]);
        await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: siteId, list: "landing", page, device: "", ...part, lastDay: "2026-10-08", fetchedAt: 1 });
      };
      // The page's own number, and its address without the slash, which some days were kept under.
      await series("~a", [day("2026-09-29", 5, 1), day("2026-09-30", 3), day("2026-09-08", 4), day("2026-10-06", 6)]);
      await series("https://www.acme-shop.test/services", [day("2026-09-28", 2, 1)]);
    });
    const pages = [{ page: "https://www.acme-shop.test/services/", keys: ["~a", "https://www.acme-shop.test/services"] }, { page: "https://www.acme-shop.test/quiet/", keys: [] }];
    const read = await t.query(internal.seoReportGatherAnalytics.trackedPageWeeks, { companyWebsiteId: siteId, weeks, to: dates.to, pages });
    const weekOf = (week: string) => weeks.indexOf(week);
    expect(read[0].visits[weekOf("2026-09-28")]).toBe(10);
    expect(read[0].visits[weekOf("2026-09-07")]).toBe(4);
    expect(read[0].visits[0]).toBe(0);
    expect(read[0].conversions[weekOf("2026-09-28")]).toBe(2);
    // A week Google Analytics holds only part of, 5 October with the newest day the 8th, is empty, not a drop.
    const later = reportWeeks("2026-10-11");
    expect(later.at(-1)).toBe("2026-10-05");
    const partWeek = await t.query(internal.seoReportGatherAnalytics.trackedPageWeeks, { companyWebsiteId: siteId, weeks: later, to: dates.to, pages });
    expect(partWeek[0].visits.at(-1)).toBeNull();
    expect(partWeek[0].visits.at(-2)).toBe(10);
    // A page with nowhere to look had no landing days: nothing held for it, every week blank.
    expect(read[1].visits.every((value) => value === null)).toBe(true);
  });

  test("before the pages' days are held, every week is blank", async () => {
    const t = harness();
    const { siteId } = await collectedWebsite(t, history(120), encryptConnectorToken, { firstNight: false, connection: FINISHED_ON_9_OCTOBER });
    const dates = reportDates("2026-10-09");
    const read = await t.query(internal.seoReportGatherAnalytics.trackedPageWeeks, {
      companyWebsiteId: siteId, weeks: reportWeeks(dates.to), to: dates.to, pages: [{ page: "https://www.acme-shop.test/", keys: ["https://www.acme-shop.test/"] }],
    });
    expect(read[0].visits.every((value) => value === null)).toBe(true);
    expect(read[0].conversions.every((value) => value === null)).toBe(true);
  });

  test("a tracked page's keys: its address and number, and its twin's without or with the slash", () => {
    const addresses = ["https://x.test/a/", "https://x.test/a", "https://x.test/"];
    const list = { addresses, numbers: new Map(addresses.map((address, number) => [address, number])), readTo: 3 };
    expect(trackedKeysIn(list, "https://x.test/a/")).toEqual(["https://x.test/a/", "~0", "https://x.test/a", "~1"]);
    expect(trackedKeysIn(list, "https://x.test/a")).toEqual(["https://x.test/a", "~1", "https://x.test/a/", "~0"]);
    // The home page's slash is no page's twin.
    expect(trackedKeysIn(list, "https://x.test/")).toEqual(["https://x.test/", "~2"]);
    expect(trackedKeysIn(list, "https://x.test/new/")).toEqual(["https://x.test/new/", "https://x.test/new"]);
  });

  test("a website with no Google Analytics reads nothing", async () => {
    const t = harness();
    const siteId = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
      const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
      return await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    });
    const dates = reportDates("2026-10-09");
    expect(await t.query(internal.seoReportGatherAnalytics.analyticsFigures, { companyWebsiteId: siteId, ...dates, weeks: reportWeeks(dates.to) })).toBeNull();
  });
});
