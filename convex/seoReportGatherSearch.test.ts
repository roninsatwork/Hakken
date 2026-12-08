import { convexTest } from "convex-test";
import { getFunctionName, type FunctionReference } from "convex/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import schema from "./schema";
import { gatherSearch } from "./seoReportGatherSearch";
import { appError } from "./utils/appError";
import { reportDates, reportWeeks, shiftDay, type GatherInput } from "./utils/seoReportShape";
import { useFixedDay } from "@/src/test/realTime";

/**
 * The SEO Report's Search Console reads (R14: never Google): the connection's newest day, the day totals, Volatility
 * day by day as its screen reads the charts' days, and the pages tracked. Each held to the company's own website.
 */

const NEWEST = "2026-09-26";
const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));

beforeEach(() => {
  useFixedDay();
});

afterEach(() => {
  vi.useRealTimers();
});

async function setup() {
  const t = harness();
  return { t, ...await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const otherCompanyId = await ctx.db.insert("companies", { name: "Other", createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    await ctx.db.insert("searchConsoleConnections", {
      companyId, companyWebsiteId: siteId, websiteId, status: "CONNECTED", property: "sc-domain:acme-shop.test", dataProperty: "sc-domain:acme-shop.test",
      newestDay: NEWEST, oldestDay: "2026-06-29", createdAt: 1, updatedAt: 1,
    });
    for (const day of ["2026-09-25", NEWEST]) {
      await ctx.db.insert("searchConsoleDays", { companyWebsiteId: siteId, searchType: "web", day, clicks: 12, impressions: 400, ctr: 0.03, position: 6.5, fetchedAt: 1 });
    }
    await ctx.db.insert("searchConsoleWeeks", {
      companyWebsiteId: siteId, searchType: "web", grain: "DAY", week: "2026-09-25", days: 1, top3: 1, top10: 0, top20: 0, rest: 0, brandClicks: 0, otherClicks: 0,
      volatility: 4, volatilityUp: 3, volatilityDown: 1, volatilityKeywords: 40, builtAt: 1,
    });
    await ctx.db.insert("searchConsoleTracked", { companyWebsiteId: siteId, kind: "page", key: "https://acme-shop.test/boots", createdAt: 1 });
    await ctx.db.insert("searchConsoleTracked", { companyWebsiteId: siteId, kind: "query", key: "boots", createdAt: 1 });
    return { companyId, otherCompanyId, siteId, websiteId };
  }) };
}

describe("the SEO Report's Search Console reads", () => {
  test("the newest day, the day totals and the pages tracked", async () => {
    const { t, siteId } = await setup();
    expect(await t.query(internal.seoReportGatherSearch.searchTarget, { companyWebsiteId: siteId })).toEqual({ newestDay: NEWEST, oldestDay: "2026-06-29" });
    expect(await t.query(internal.seoReportGatherSearch.searchDays, { companyWebsiteId: siteId, from: "2026-09-01", to: NEWEST })).toEqual([
      { day: "2026-09-25", clicks: 12, impressions: 400, position: 6.5 },
      { day: NEWEST, clicks: 12, impressions: 400, position: 6.5 },
    ]);
    expect(await t.query(internal.seoReportGatherSearch.trackedPages, { companyWebsiteId: siteId })).toEqual(["https://acme-shop.test/boots"]);
  });

  test("Volatility day by day, as its screen reads it; another company's read of the website throws", async () => {
    const { t, companyId, otherCompanyId, siteId } = await setup();
    const days = await t.query(internal.seoReportGatherSearch.volatilityDays, { companyId, companyWebsiteId: siteId, from: "2026-09-24", to: NEWEST });
    expect(days).toEqual([
      { day: "2026-09-24", score: null, up: null, down: null },
      { day: "2026-09-25", score: 4, up: 3, down: 1 },
      { day: NEWEST, score: null, up: null, down: null },
    ]);
    await expect(t.query(internal.seoReportGatherSearch.volatilityDays, { companyId: otherCompanyId, companyWebsiteId: siteId, from: "2026-09-24", to: NEWEST })).rejects.toThrow();
  });
});

// ── The gathering itself, its reads answered by the test database, New and lost's and the kept lines' by the test ──────

type Answers = Record<string, (args: Record<string, unknown>) => unknown>;

/** An action's reads, each answered by the test database unless the test answers it. */
function actionCtx(t: ReturnType<typeof harness>, answers: Answers): ActionCtx {
  const runQuery = async (ref: FunctionReference<"query", "internal">, args: Record<string, unknown>) => {
    const answer = answers[getFunctionName(ref)];
    return answer ? answer(args) : await t.query(ref, args);
  };
  return { runQuery } as unknown as ActionCtx;
}

/** The report's dates: Search Console's 30 days end on its newest day, 26 September, the 30 before them from 29 July. */
const SC_FROM = shiftDay(NEWEST, -29);
const BEFORE_FROM = shiftDay(SC_FROM, -30);

const NEW_LOST = { won: 3, lost: 1, pages: 1, periods: [{ start: "2026-09-21", lastDay: "2026-09-27", gained: 3, lost: 1 }], rows: [{ key: "boots", won: true, position: 4, shown: 10 }], cut: false };

/** Kept lines for a day: one page, or one search, with its clicks. */
const keptDay = (start: string, key: string, clicks: number) => ({ start, keys: [key], clicks: [clicks], impressions: [clicks * 10], positionSums: [clicks * 10 * 6] });

/** The page and search lines kept: a day in the 30 before and a day in the 30. */
function keptLines(args: Record<string, unknown>) {
  const list = args.list as string;
  const key = list === "page" ? "https://acme-shop.test/boots" : "boots";
  const days = [keptDay(shiftDay(BEFORE_FROM, 25), key, 4), keptDay(shiftDay(SC_FROM, 3), key, 6)];
  return { records: days.filter((day) => day.start >= (args.from as string) && day.start <= (args.to as string)), continueCursor: "", isDone: true };
}

async function gathering(oldestDay: string, answers: Answers = {}) {
  const { t, companyId, siteId, websiteId } = await setup();
  await t.run(async (ctx) => {
    const connection = (await ctx.db.query("searchConsoleConnections").first())!;
    await ctx.db.patch(connection._id, { oldestDay });
    // Ten days of the 30 before, and a day in the 30.
    for (let at = 20; at < 30; at += 1) {
      await ctx.db.insert("searchConsoleDays", { companyWebsiteId: siteId, searchType: "web", day: shiftDay(BEFORE_FROM, at), clicks: 5, impressions: 100, ctr: 0.05, position: 8, fetchedAt: 1 });
    }
  });
  const dates = reportDates("2026-09-28");
  const input: GatherInput = { companyId, companyWebsiteId: siteId as Id<"companyWebsites">, websiteId, host: "acme-shop.test", dates, weeks: reportWeeks(dates.to) };
  return await gatherSearch(actionCtx(t, { "searchConsoleRollups:keptBetween": keptLines, "seoReportGatherSearch:newLost": () => NEW_LOST, ...answers }), input);
}

describe("the SEO Report's Search Console gathering", () => {
  test("a Before is known when Search Console holds the whole 30 days before", async () => {
    const slice = await gathering("2026-06-29");
    expect(slice.clicks).toEqual({ now: 24, before: 50 });
    expect(slice.trackedPages.clicks).toEqual({ now: 6, before: 4 });
    expect(slice.quickWins.count).toEqual({ now: 1, before: 1 });
    expect(slice.keywordsMoved).toEqual({ won: 3, lost: 1, steps: [{ from: "2026-09-21", to: "2026-09-27", won: 3, lost: 1 }] });
    expect(slice.notes).toEqual([]);
  });

  test("a Before from part of the 30 days is no Before: never ten days against thirty", async () => {
    // Held from 18 August: ten of the 30 days before, 29 July to 27 August.
    const slice = await gathering(shiftDay(BEFORE_FROM, 20));
    expect(slice.clicks).toEqual({ now: 24, before: null });
    expect(slice.trackedPages.clicks.before).toBeNull();
    expect(slice.quickWins.count.before).toBeNull();
  });

  test("New and lost refusing the dates leaves searches won and lost not known, said in the run log but not as a fault", async () => {
    const slice = await gathering("2026-06-29", {
      "seoReportGatherSearch:newLost": () => {
        throw appError("INVALID_INPUT", "Choose at most 30 days at once: that is this website's longest date range, set on its Limits page.");
      },
    });
    expect(slice.keywordsMoved).toEqual({ won: 0, lost: 0, steps: [], unavailable: true });
    expect(slice.rows.filter((row) => row.part === "keywords")).toEqual([]);
    expect(slice.notes).toEqual([{ heading: "Keywords won and lost not known", detail: expect.stringContaining("longest date range"), failed: false }]);
  });

  test("any other failure of New and lost is not known too, and logged as a fault, its part-read rows dropped", async () => {
    let asked = 0;
    const slice = await gathering("2026-06-29", {
      "seoReportGatherSearch:newLost": () => {
        asked += 1;
        if (asked > 1) throw new Error("Too many documents read");
        return NEW_LOST;
      },
    });
    expect(slice.keywordsMoved.unavailable).toBe(true);
    expect(slice.rows.filter((row) => row.part === "keywords")).toEqual([]);
    expect(slice.notes).toEqual([{ heading: "Keywords won and lost not known", detail: expect.stringContaining("Too many documents read"), failed: true }]);
  });
});
