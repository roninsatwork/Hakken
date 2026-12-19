import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";
import { finishScheduled } from "@/src/test/finishScheduled";
import { NEWEST, dayOf, type Visit } from "@/src/test/googleAnalyticsFake";
import { FINISHED_ON_9_OCTOBER, collectedWebsite } from "@/src/test/googleAnalyticsCollected";
import { seedGoogleSignIn } from "@/src/test/googleGrant";
import { encryptConnectorToken } from "./connectorTokenCrypto";
import type { AnalyticsUpdateLines } from "./googleAnalyticsUpdateChanges";
import { fillAfterCollection } from "./googleAnalyticsFillAfter";
import { shiftDay } from "./searchConsoleDays";

/**
 * The Google updates from before a website's days were held, asked of Google in the overnight run, two a night
 * (google-update-lengths-plan-2026-12-19.md, step 5b; Anthony, 19 December 2026: "Yes, add it"). Google faked.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

const fileUpdates = (t: Harness, updates: ReadonlyArray<[string, string]>) => t.run(async (ctx) => {
  for (const [startedOn, finishedOn] of updates) {
    await ctx.db.insert("googleUpdates", { titleEn: `Update ${startedOn}`, descriptionEn: "Released.", url: "https://status.search.google.com/incidents/1", startedOn, finishedOn, createdAt: 1, updatedAt: 1 });
  }
});

beforeEach(() => {
  useFixedDay();
  vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", Buffer.from(new Uint8Array(32).fill(7)).toString("base64"));
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("Google Analytics", () => {
  /** A Monday-to-Sunday week in February, April and May 2026, each set against the seven days before. Google has twice the visits while April's ran. */
  const PAST: Array<[string, string]> = [["2026-02-02", "2026-02-08"], ["2026-04-06", "2026-04-12"], ["2026-05-04", "2026-05-10"]];
  const visits = (): Visit[] => {
    const out: Visit[] = [];
    for (let day = "2026-01-20"; day <= NEWEST; day = shiftDay(day, 1)) out.push(...dayOf(day, day >= "2026-04-06" && day <= "2026-04-12" ? 2 : 1));
    return out;
  };

  async function setup() {
    vi.setSystemTime(Date.parse("2026-10-09T09:30:00Z"));
    const t = harness();
    const site = await collectedWebsite(t, visits(), encryptConnectorToken, { connection: FINISHED_ON_9_OCTOBER });
    await fileUpdates(t, PAST);
    /** What the end of a night's run books: the fills, at once. */
    const night = async () => {
      await t.run(async (ctx) => {
        const connection = (await ctx.db.get(site.connectionId))!;
        // The two-year fills are another test's: this website's are done.
        await ctx.db.patch(connection._id, { historyFilled: ["total", "channel", "event", "campaign", "visitorType", "product"], pageHistoryFrom: "2024-10-01" });
        await fillAfterCollection(ctx as never, (await ctx.db.get(site.connectionId))!, Date.now());
      });
      const before = site.google.calls.length;
      await finishScheduled(t);
      return site.google.calls.slice(before).filter((call) => call.url.endsWith(":runReport")).map((call) => JSON.parse(call.body) as { dateRanges: Array<{ startDate: string; endDate: string }> });
    };
    const ask = async (lines: AnalyticsUpdateLines, at: number, device = "") => {
      const [startedOn, finishedOn] = PAST[at];
      return (await site.user.query(api.googleAnalyticsUpdateChanges.analyticsUpdates, { siteId: site.siteId, device, lines, events: ["generate_lead"], from: shiftDay(startedOn, -3), to: finishedOn }))[0];
    };
    return { t, ...site, night, ask };
  }

  test("two a night, the newest first, each once, and nothing asked once they're in", async () => {
    const { night, ask } = await setup();
    expect(await ask({ of: "site" }, 1)).toMatchObject({ during: null, before: null });

    const first = new Set((await night()).map((body) => `${body.dateRanges[0].startDate} ${body.dateRanges[0].endDate}`));
    expect([...first].sort()).toEqual(["2026-03-30 2026-04-05", "2026-04-06 2026-04-12", "2026-04-27 2026-05-03", "2026-05-04 2026-05-10"]);
    expect(await ask({ of: "site" }, 0)).toMatchObject({ during: null });

    const second = new Set((await night()).map((body) => body.dateRanges[0].startDate));
    expect([...second].sort()).toEqual(["2026-01-26", "2026-02-02"]);
    expect((await ask({ of: "site" }, 0)).during).not.toBeNull();

    expect(await night()).toEqual([]);
  });

  test("gives what the days add up to: the whole website, a device, channels, a page and its channels", async () => {
    const { t, siteId, night, ask } = await setup();
    await night();
    // 16 visits a day across the website, 10 from Google, over 7 days: twice as many in April's update.
    expect(await ask({ of: "site" }, 1)).toMatchObject({ during: { "0:visits": 224, "0:e0c": 14 }, before: { "0:visits": 112 } });
    expect(await ask({ of: "site" }, 1, "mobile")).toMatchObject({ during: { "0:visits": 140 }, before: { "0:visits": 70 } });
    expect(await ask({ of: "channels", lines: ["Organic Search"], rest: true }, 1)).toMatchObject({ during: { "0:visits": 140, "1:visits": 84 }, before: { "0:visits": 70, "1:visits": 42 } });
    // A page's, the same in two weeks of the plain day.
    const page = await t.run(async (ctx) => (await ctx.db.query("googleAnalyticsPageSeries").withIndex("by_hold_list_page_device", (q) => q.eq("companyWebsiteId", siteId).eq("list", "landing")).first())!.page);
    const own = await ask({ of: "pages", list: "landing", lines: [[page]] }, 2);
    const split = await ask({ of: "pageChannels", lines: [[page]], channels: ["Organic Search", "Direct"] }, 2);
    expect(own.during!["0:visits"]).toBeGreaterThan(0);
    expect(own.during).toEqual(own.before);
    expect((split.during!["0.0:visits"] ?? 0) + (split.during!["0.1:visits"] ?? 0)).toBeGreaterThan(0);
    expect(split.during).toEqual(split.before);
  });

  test("a night Google refuses part way keeps what it wrote, and the next asks only for the rest", async () => {
    const { t, google, connectionId, siteId, night } = await setup();
    google.refusing = { when: "pagePath", times: 1, status: 400, message: "Invalid argument." };
    await night();
    const held = () => t.run(async (ctx) => (await ctx.db.query("googleAnalyticsUpdateSpans").withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", siteId)).collect()).filter((row) => row.list === "total" && row.device === "").map((row) => row.span).sort());
    const after = await held();
    expect(after.length).toBeGreaterThan(0);
    expect((await t.run(async (ctx) => await ctx.db.get(connectionId)))!.pageSpansSaved ?? []).not.toContain("2026-05-04_2026-05-10");

    await night();
    expect((await t.run(async (ctx) => await ctx.db.get(connectionId)))!.pageSpansSaved).toEqual(expect.arrayContaining(["2026-05-04_2026-05-10", "2026-04-27_2026-05-03"]));
    expect(new Set(await held()).size).toBe((await held()).length);
  });
});

describe("Search Console", () => {
  const PROPERTY = "sc-domain:acme-shop.test";
  const NEWEST_DAY = "2026-12-06";

  /** Twelve keywords a day, 100 impressions and 3 clicks each, two places lower on odd days; two pages. Twice the clicks in June's update. */
  function fakeConsole(refuse?: string) {
    const asks: Array<{ startDate: string; endDate: string; dimensions: string[]; startRow: number }> = [];
    vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "ya29.renewed", expires_in: 3599 });
      if (!/searchAnalytics\/query$/.test(url)) throw new Error(`Unexpected fetch in test: ${url}`);
      const ask = JSON.parse(String(init?.body)) as (typeof asks)[number];
      asks.push(ask);
      if (ask.startDate === refuse) return Response.json({ error: { code: 403, message: "No." } }, { status: 403 });
      if (ask.startRow > 0) return Response.json({});
      if (ask.dimensions.join() === "page") return Response.json({ rows: [{ keys: ["https://acme-shop.test/a"], clicks: 5, impressions: 50, ctr: 0.1, position: 4 }] });
      const odd = Number(ask.startDate.slice(8)) % 2 === 1;
      const clicks = ask.startDate >= "2026-06-01" && ask.startDate <= "2026-06-07" ? 6 : 3;
      return Response.json({ rows: Array.from({ length: 12 }, (_, at) => ({ keys: [at === 0 ? "acme handles" : `handle ${at}`], clicks, impressions: 100, ctr: 0.03, position: 4 + at + (odd ? 2 : 0) })) });
    }));
    return asks;
  }

  async function setup() {
    vi.setSystemTime(Date.parse("2026-12-08T12:00:00Z"));
    const t = harness();
    const ids = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
      const userId = await ctx.db.insert("users", { name: "Reader", email: "reader@acme-shop.test", role: "USER", companyId, createdAt: 1 });
      const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
      const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
      await ctx.db.insert("holdProfiles", { companyWebsiteId: siteId, companyId, websiteId, brandNames: [{ name: "Acme", isPrimary: true }], hasBrandNames: true, updatedAt: 1 } as never);
      const connectionId = await ctx.db.insert("searchConsoleConnections", {
        companyId, companyWebsiteId: siteId, websiteId, status: "CONNECTED", property: PROPERTY, permission: "siteOwner", dataProperty: PROPERTY,
        newestDay: NEWEST_DAY, oldestDay: "2026-09-08", daysFrom: "2025-08-08", mainCountry: "gbr", createdAt: 1, updatedAt: 1,
      });
      await seedGoogleSignIn(ctx, encryptConnectorToken, { companyWebsiteId: siteId, connectionId });
      await ctx.db.insert("searchConsoleDays", { companyWebsiteId: siteId, searchType: "web", day: NEWEST_DAY, clicks: 36, impressions: 1_200, ctr: 0.03, position: 9, fetchedAt: 1 });
      for (const list of ["page", "device"] as const) {
        await ctx.db.insert("searchConsoleLists", { companyWebsiteId: siteId, searchType: "web", list, grain: "DAY", start: "2026-09-08", part: 0, keys: ["a"], clicks: [1], impressions: [2], positionSums: [2], fetchedAt: 1 });
      }
      return { userId, siteId, connectionId };
    });
    // One whose days before are past Google's 16 months, three inside them, and one whose days are held.
    await fileUpdates(t, [["2025-08-11", "2025-08-12"], ["2026-03-02", "2026-03-08"], ["2026-05-04", "2026-05-10"], ["2026-06-01", "2026-06-07"], ["2026-11-10", "2026-11-12"]]);
    const spans = () => t.run(async (ctx) => ({
      charts: (await ctx.db.query("searchConsoleUpdateSpans").withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", ids.siteId as Id<"companyWebsites">)).collect()) as Doc<"searchConsoleUpdateSpans">[],
      pages: (await ctx.db.query("searchConsoleUpdatePages").withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", ids.siteId as Id<"companyWebsites">)).collect()).map((row) => row.span),
    }));
    const fill = () => t.action(internal.searchConsoleUpdateFill.fillPastUpdates, { connectionId: ids.connectionId as Id<"searchConsoleConnections"> });
    return { t, spans, fill, ...ids };
  }

  test("two a night, the newest first, then the rest, then nothing: never one whose days are held or Google no longer has", async () => {
    const { fill, spans } = await setup();
    let asks = fakeConsole();
    // Four spans of pages, and four of 7 days with the day before each.
    expect(await fill()).toEqual({ spans: 8, asks: 4 + 4 * 8, done: true });
    expect(asks).toHaveLength(36);
    const first = await spans();
    expect([...first.pages].sort()).toEqual(["2026-04-27_2026-05-03", "2026-05-04_2026-05-10", "2026-05-25_2026-05-31", "2026-06-01_2026-06-07"]);
    expect(first.charts.map((row) => row.span).sort()).toEqual([...first.pages].sort());
    expect(await fill()).toMatchObject({ spans: 4, done: true });
    asks = fakeConsole();
    expect(await fill()).toEqual({ spans: 0, asks: 0, done: true });
    expect(asks).toEqual([]);
  });

  test("each day's bands, brand clicks and volatility added up, as the charts read them", async () => {
    const { fill, spans } = await setup();
    fakeConsole();
    await fill();
    const june = (await spans()).charts.find((row) => row.span === "2026-06-01_2026-06-07")!;
    // 12 keywords a day: 1 of them the brand's, each with 6 clicks; every place moves by two a day, but from 31 May to 1 June, both odd.
    expect(june.parts).toMatchObject({ brandClicks: 42, otherClicks: 7 * 11 * 6, volatility: 12, scored: 7 });
    expect(june.parts.top3 + june.parts.top10 + june.parts.top20 + june.parts.rest).toBe(7 * 12);
  });

  test("a day Google won't answer stops the night, with no part of that update written; the next carries on", async () => {
    const { fill, spans } = await setup();
    fakeConsole("2026-05-28");
    expect(await fill()).toMatchObject({ done: true });
    expect((await spans()).charts.map((row) => row.span)).toEqual(["2026-06-01_2026-06-07"]);
    fakeConsole();
    await fill();
    expect((await spans()).charts.map((row) => row.span)).toEqual(expect.arrayContaining(["2026-05-25_2026-05-31", "2026-05-04_2026-05-10"]));
  });
});
