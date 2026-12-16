import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import schema from "./schema";
import { encryptConnectorToken } from "./connectorTokenCrypto";
import { useFixedDay } from "@/src/test/realTime";
import { seedGoogleSignIn } from "@/src/test/googleGrant";

/**
 * The charts' days missing inside the 90 a day's row is kept for, worked out again from Google's own keyword figures
 * (8 December 2026): ronins.co.uk's Volatility started on 7 October, as its days had gone with their 60 days of lines.
 * Google faked at the network.
 */

const KEY = Buffer.from(new Uint8Array(32).fill(4)).toString("base64");
const PROPERTY = "sc-domain:acme-shop.test";
const NEWEST = "2026-12-06";
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

type Ask = { startDate: string; endDate: string; dimensions: string[]; startRow: number };

/**
 * Google, faked: twelve keywords a day, each 100 impressions, two places lower on odd days of the month than on even
 * ones, so every day's score is 2 against the day before. `refuse` is a day Google won't answer.
 */
function fakeGoogle(refuse?: string) {
  const asks: Ask[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "ya29.renewed", expires_in: 3599 });
    if (!/searchAnalytics\/query$/.test(url)) throw new Error(`Unexpected fetch in test: ${url}`);
    const ask = JSON.parse(String(init?.body)) as Ask;
    asks.push(ask);
    if (ask.startDate === refuse) return Response.json({ error: { code: 403, message: "No." } }, { status: 403 });
    if (ask.startRow > 0) return Response.json({});
    const odd = Number(ask.startDate.slice(8)) % 2 === 1;
    const rows = Array.from({ length: 12 }, (_, at) => ({ keys: [at === 0 ? "acme handles" : `handle ${at}`], clicks: 3, impressions: 100, ctr: 0.03, position: 4 + at + (odd ? 2 : 0) }));
    return Response.json({ rows });
  }));
  return asks;
}

async function setup() {
  const t = harness();
  const ids = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    await ctx.db.insert("holdProfiles", { companyWebsiteId: siteId, companyId, websiteId, brandNames: [{ name: "Acme", isPrimary: true }], hasBrandNames: true, updatedAt: 1 } as never);
    const connectionId = await ctx.db.insert("searchConsoleConnections", {
      companyId, companyWebsiteId: siteId, websiteId, status: "CONNECTED", property: PROPERTY, permission: "siteOwner", dataProperty: PROPERTY,
      newestDay: NEWEST, oldestDay: "2026-07-08", daysFrom: "2025-06-11", mainCountry: "gbr", createdAt: 1, updatedAt: 1,
    });
    await seedGoogleSignIn(ctx, encryptConnectorToken, { companyWebsiteId: siteId, connectionId });
    // Its day totals, kept 16 months: Google showed it every day.
    for (let day = "2026-09-01"; day <= NEWEST; day = new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10)) {
      await ctx.db.insert("searchConsoleDays", { companyWebsiteId: siteId, searchType: "web", day, clicks: 36, impressions: 1_200, ctr: 0.03, position: 9, fetchedAt: 1 });
    }
    // Its lines begin on 8 October, as Ronins' did while days were kept 60 (`dayLineOf`).
    for (const list of ["page", "device"] as const) {
      await ctx.db.insert("searchConsoleLists", { companyWebsiteId: siteId, searchType: "web", list, grain: "DAY", start: "2026-10-08", part: 0, keys: ["a"], clicks: [1], impressions: [2], positionSums: [2], fetchedAt: 1 });
    }
    // The days held as Ronins' were: from 7 October, a day before the 60 days of lines, written while they were kept.
    for (const day of ["2026-10-07", "2026-10-08", NEWEST]) {
      await ctx.db.insert("searchConsoleWeeks", {
        companyWebsiteId: siteId, searchType: "web", grain: "DAY", week: day, days: 1, top3: 9, top10: 9, top20: 9, rest: 9, brandClicks: 9, otherClicks: 9, volatility: 4.2, builtAt: 1,
      });
    }
    return { siteId, connectionId };
  });
  return { t, ...ids };
}

const dayRows = (t: ReturnType<typeof harness>, siteId: string) => t.run(async (ctx) =>
  (await ctx.db.query("searchConsoleWeeks").collect())
    .filter((row) => row.companyWebsiteId === siteId && row.grain === "DAY")
    .map((row) => ({ day: row.week, volatility: row.volatility, up: row.volatilityUp, down: row.volatilityDown, keywords: row.volatilityKeywords, top3: row.top3, top10: row.top10, brandClicks: row.brandClicks, otherClicks: row.otherClicks })));

beforeEach(() => {
  useFixedDay("2026-12-08");
  vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", KEY);
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("the charts' missing days worked out again", () => {
  test("every day from the first of the 90 to the day before those held, each with its score against the day before", async () => {
    const { t, siteId, connectionId } = await setup();
    const asks = fakeGoogle();
    const done = await t.action(internal.searchConsoleDayRefill.refillDays, { connectionId });

    // 8 September (6 December's 90th day back) to 6 October: 29 days, and 7 September asked for the first one's score.
    expect(done).toEqual({ days: 29, asks: 30, problems: [], done: true });
    expect(asks.map((ask) => ask.startDate)).toEqual(expect.arrayContaining(["2026-09-07", "2026-09-08", "2026-10-06"]));
    expect(asks.every((ask) => ask.startDate === ask.endDate && ask.dimensions.join() === "query")).toBe(true);
    const rows = await dayRows(t, siteId);
    const byDay = new Map(rows.map((row) => [row.day, row]));
    expect(byDay.has("2026-09-07")).toBe(false);
    // Every keyword two places lower on an odd day: 8 September's 2 is all improved, 9 September's all declined.
    expect(byDay.get("2026-09-08")).toEqual({ day: "2026-09-08", volatility: 2, up: 2, down: 0, keywords: 12, top3: 0, top10: 7, brandClicks: 3, otherClicks: 33 });
    expect(byDay.get("2026-09-09")).toMatchObject({ volatility: 2, up: 0, down: 2 });
    expect(byDay.get("2026-10-06")).toMatchObject({ volatility: 2, up: 2, down: 0 });
    // The days the build wrote stay as they were.
    expect(byDay.get("2026-10-07")).toMatchObject({ volatility: 4.2, top3: 9 });
    expect(rows).toHaveLength(32);
  });

  test("a second run finds nothing missing and asks Google nothing", async () => {
    const { t, connectionId } = await setup();
    fakeGoogle();
    await t.action(internal.searchConsoleDayRefill.refillDays, { connectionId });
    const asks = fakeGoogle();
    expect(await t.action(internal.searchConsoleDayRefill.refillDays, { connectionId })).toEqual({ days: 0, asks: 0, problems: [], done: true });
    expect(asks).toEqual([]);
  });

  test("a day Google won't answer stops the run and is said, with no day written past it", async () => {
    const { t, siteId, connectionId } = await setup();
    const asks = fakeGoogle("2026-09-20");
    const done = await t.action(internal.searchConsoleDayRefill.refillDays, { connectionId });

    expect(done.problems).toEqual(["main web 2026-09-20"]);
    expect(done.done).toBe(true);
    const days = (await dayRows(t, siteId)).map((row) => row.day);
    expect(days.filter((day) => day < "2026-10-07").sort().at(-1)).toBe("2026-09-19");
    expect(asks.some((ask) => ask.startDate > "2026-09-21")).toBe(false);
  });
});
