import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { encryptConnectorToken } from "./connectorTokenCrypto";
import { recentWindow } from "./searchConsoleRunDays";
import { daysIn, shiftDay } from "./searchConsoleDays";
import { packNumbers, unpackNumbers } from "./utils/searchConsolePacks";
import { mergedDays, spanOfRows, trackedPageDays, trackedPageKey, type HeldDays } from "./searchConsoleTrackedDays";
import { useFixedDay } from "@/src/test/realTime";
import { seedGoogleSignIn } from "@/src/test/googleGrant";
import { fakeGoogle, row, type Google } from "@/src/test/searchConsoleFake";

/**
 * A tracked page's days kept on its tracked record, a year back and more (Anthony, 15 December 2026: Compare with's
 * "the same dates last year", tracked pages first): each night's ask for the run's days, the catch-up back to Google's
 * 16 months and its plan, the read, and the days cleared with the website's figures. Google faked at the network.
 */

const KEY = Buffer.from(new Uint8Array(32).fill(5)).toString("base64");
const PROPERTY = "sc-domain:acme-shop.test";
const PAGE = "https://acme-shop.test/boots/";
const HOME = "https://acme-shop.test/";
/** 2 December 2026: Google's newest whole day is 1 December, its 16 months reach back to 1 August 2025. */
const TODAY = "2026-12-02";
const NEWEST = "2026-12-01";
const OLDEST = "2025-08-01";
const NEWEST_HELD = "2026-11-28";

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

type Ask = { startDate: string; endDate: string; type: string; dimensions: string[]; startRow: number; dimensionFilterGroups?: Array<{ filters: Array<{ dimension: string; operator: string; expression: string }> }> };

/**
 * The shared fake (`searchConsoleFake.ts`), answering a tracked page's days too: an ask by date and page, filtered to
 * the page, from the page rows its days hold. `busy` answers those asks as Google does when its quota is spent.
 */
function google(figures: Google["figures"], busy = false) {
  const faked = fakeGoogle({ figures });
  const base = globalThis.fetch;
  const asked: Ask[] = [];
  vi.stubGlobal("fetch", vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const ask = /searchAnalytics\/query$/.test(url) ? JSON.parse(String(init?.body)) as Ask : null;
    if (!ask || ask.dimensions.join() !== "date,page") return await base(input, init);
    faked.calls.push({ url, body: String(init?.body) });
    asked.push(ask);
    if (busy) return new Response("Quota exceeded", { status: 429 });
    if (ask.startRow > 0) return Response.json({});
    const page = ask.dimensionFilterGroups?.flatMap((group) => group.filters).find((filter) => filter.dimension === "page")?.expression;
    const days = faked.figures[PROPERTY]?.[ask.type] ?? {};
    return Response.json({
      rows: Object.entries(days)
        .filter(([day]) => day >= ask.startDate && day <= ask.endDate)
        .flatMap(([day, held]) => (held.page ?? []).filter((one) => one.key === page)
          .map((one) => ({ keys: [day, one.key], clicks: one.clicks, impressions: one.impressions, ctr: one.clicks / one.impressions, position: one.position ?? 3.5 }))),
    });
  }));
  return { faked, asked };
}

/** Google's analytics asks, every one: the run counts each as a request. */
const analyticsCalls = (faked: Google) => faked.calls.filter((call) => /searchAnalytics\/query$/.test(call.url)).length;

/** A day of Google's figures: the website's total, and its pages. */
const day = (pages: Array<{ key: string; clicks: number; impressions: number; position?: number }>) => ({
  total: row("total", pages.reduce((sum, one) => sum + one.clicks, 0), pages.reduce((sum, one) => sum + one.impressions, 0)),
  page: pages,
});

async function setup(t: Harness) {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
    const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
    const connectionId = await ctx.db.insert("searchConsoleConnections", {
      companyId, companyWebsiteId: siteId, websiteId, status: "CONNECTED", property: PROPERTY, permission: "siteOwner", dataProperty: PROPERTY,
      newestDay: NEWEST_HELD, oldestDay: OLDEST, mainCountry: "gbr", createdAt: 1, updatedAt: 1,
    });
    await seedGoogleSignIn(ctx, encryptConnectorToken, { companyWebsiteId: siteId, connectionId });
    return { companyId, siteId, connectionId };
  });
}

/** A tracked page, with its days held when given: a number a day from `first`, asked of `property`. */
async function track(t: Harness, siteId: Id<"companyWebsites">, key: string, held?: { first: string; clicks: number[]; daysFrom?: string; property?: string }) {
  await t.run(async (ctx) => {
    const days: HeldDays | undefined = held
      ? { property: held.property ?? PROPERTY, first: held.first, clicks: packNumbers(held.clicks), impressions: packNumbers(held.clicks.map((clicks) => clicks * 10)), positionSums: packNumbers(held.clicks.map((clicks) => clicks * 20)) }
      : undefined;
    await ctx.db.insert("searchConsoleTracked", {
      companyWebsiteId: siteId, kind: "page", key, createdAt: 1,
      ...(days ? { days } : {}), ...(held?.daysFrom ? { daysFrom: held.daysFrom } : {}),
    });
  });
}

/** One night's step of the website's run, for its main country's days (`collectSiteStep`), to its end. */
async function night(t: Harness, ids: { companyId: Id<"companies">; connectionId: Id<"searchConsoleConnections"> }) {
  const { from, top } = recentWindow(NEWEST_HELD, Date.now(), OLDEST);
  const { runId, workflowExecutionId } = await t.run(async (ctx) => {
    const agentId = await ctx.db.insert("agents", {
      name: "Search Console: Collector Agent", modelId: "model-test", thinkingMode: false, isActive: true, systemKey: "SEARCH_CONSOLE_COLLECTOR", createdAt: 1, updatedAt: 1,
    });
    const run = await ctx.db.insert("agentRuns", { agentId, triggerType: "EVENT", objective: "Collect", status: "QUEUED", companyId: ids.companyId, startedAt: Date.now(), updatedAt: Date.now() });
    const execution = await ctx.db.insert("workflowExecutions", { agentId, agentRunId: run, triggerType: "EVENT", status: "RUNNING", startedAt: Date.now() });
    return { runId: run, workflowExecutionId: execution };
  });
  await t.action(internal.searchConsoleSteps.collectSiteStep, {
    runId, workflowExecutionId, connectionId: ids.connectionId, companyId: ids.companyId, host: "acme-shop.test", property: PROPERTY,
    from, top, main: "gbr", countries: [], to: top, rows: 0, requests: 0,
  });
  return { from, top };
}

const recordOf = (t: Harness, key: string) => t.run(async (ctx) => (await ctx.db.query("searchConsoleTracked").collect()).find((one) => one.key === key)!);

const clicksOf = (days: HeldDays | undefined) => (days ? unpackNumbers(days.clicks) : []);

beforeEach(() => {
  useFixedDay(TODAY);
  vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", KEY);
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
});

afterEach(() => {
  vi.useRealTimers();
});

describe("each night", () => {
  test("a tracked page's new days are kept on its record, the run's days asked again, and days past 16 months cut", async () => {
    const t = harness();
    const ids = await setup(t);
    // Held from 25 July 2025, a week past Google's line, to 27 November: a click a day.
    const heldFirst = "2025-07-25";
    await track(t, ids.siteId, PAGE, { first: heldFirst, clicks: new Array<number>(daysIn(heldFirst, "2026-11-27")).fill(1), daysFrom: heldFirst });
    const { faked, asked } = google({ [PROPERTY]: { web: {
      "2026-11-26": day([{ key: PAGE, clicks: 5, impressions: 50, position: 2 }, { key: HOME, clicks: 9, impressions: 90 }]),
      "2026-11-30": day([{ key: PAGE, clicks: 7, impressions: 70, position: 4 }, { key: HOME, clicks: 3, impressions: 30 }]),
    } } });

    const { from, top } = await night(t, ids);

    expect([from, top]).toEqual(["2026-11-25", NEWEST]);
    // One more ask, the tracked page's alone: by day, web results of every country, no country filter.
    expect(asked).toHaveLength(1);
    expect(asked[0]).toMatchObject({ startDate: "2026-11-25", endDate: NEWEST, type: "web", dimensions: ["date", "page"] });
    expect(asked[0].dimensionFilterGroups).toEqual([{ filters: [{ dimension: "page", operator: "equals", expression: PAGE }] }]);
    const record = await recordOf(t, PAGE);
    expect(record.days?.first).toBe(OLDEST);
    expect(record.daysFrom).toBe(OLDEST);
    const clicks = clicksOf(record.days);
    expect(clicks).toHaveLength(daysIn(OLDEST, NEWEST));
    const at = (date: string) => clicks[daysIn(OLDEST, date) - 1];
    // Kept as held before the run's days; each of them as Google answers now, 0 where it had no row.
    expect([at(OLDEST), at("2026-11-24")]).toEqual([1, 1]);
    expect(["2026-11-25", "2026-11-26", "2026-11-27", "2026-11-28", "2026-11-29", "2026-11-30", NEWEST].map(at)).toEqual([0, 5, 0, 0, 0, 7, 0]);
    expect(unpackNumbers(record.days!.positionSums)[daysIn(OLDEST, "2026-11-26") - 1]).toBe(100);
    // Its asks are counted in the run log with the night's.
    const runs = await t.run(async (ctx) => await ctx.db.query("searchConsoleRuns").collect());
    expect(runs).toHaveLength(1);
    expect(runs[0].requests).toBe(analyticsCalls(faked));
    expect(runs[0].refused).toBeUndefined();
  });

  test("a website tracking no page asks nothing more, and a page held to a few nights ago is asked from the day after", async () => {
    const t = harness();
    const ids = await setup(t);
    await t.run(async (ctx) => await ctx.db.insert("searchConsoleTracked", { companyWebsiteId: ids.siteId, kind: "query", key: "boots", createdAt: 1 }));
    const first = google({ [PROPERTY]: { web: { "2026-11-26": day([{ key: PAGE, clicks: 5, impressions: 50 }]) } } });
    await night(t, ids);
    expect(first.asked).toEqual([]);
    const runs = await t.run(async (ctx) => await ctx.db.query("searchConsoleRuns").collect());
    expect(runs[0].requests).toBe(analyticsCalls(first.faked));

    // Held to 10 November: a night Google was busy for leaves no gap.
    await track(t, ids.siteId, PAGE, { first: "2026-11-01", clicks: new Array<number>(10).fill(2) });
    const second = google({ [PROPERTY]: { web: { "2026-11-12": day([{ key: PAGE, clicks: 3, impressions: 30 }]) } } });
    await night(t, ids);
    expect(second.asked.map((ask) => [ask.startDate, ask.endDate])).toEqual([["2026-11-11", NEWEST]]);
    const record = await recordOf(t, PAGE);
    expect(record.days?.first).toBe("2026-11-01");
    expect(clicksOf(record.days).slice(9, 12)).toEqual([2, 0, 3]);
    expect(record.daysFrom).toBeUndefined();
  });
});

describe("the catch-up and the read", () => {
  test("the read gives null before the catch-up, and every day of the span after it, matched by the page's path", async () => {
    const t = harness();
    const ids = await setup(t);
    await track(t, ids.siteId, PAGE);
    const read = (key: string, from: string, to: string) => t.run(async (ctx) => await trackedPageDays(ctx, ids.siteId, key, from, to));
    expect(await read("/boots", "2025-11-01", "2025-11-30")).toBeNull();

    const { asked } = google({ [PROPERTY]: { web: {
      "2025-11-03": day([{ key: PAGE, clicks: 4, impressions: 40, position: 3 }]),
      "2025-11-20": day([{ key: PAGE, clicks: 2, impressions: 25, position: 6 }, { key: HOME, clicks: 8, impressions: 80 }]),
    } } });
    const done = await t.action(internal.searchConsoleTrackedDays.catchUpTrackedDays, { connectionId: ids.connectionId });

    expect(done).toEqual({ pages: 1, asks: 1, requests: 1, rows: 2, left: 0, problem: null });
    expect(asked.map((ask) => [ask.startDate, ask.endDate])).toEqual([[OLDEST, NEWEST]]);
    const november = await read("/boots", "2025-11-01", "2025-11-30");
    expect(november).toHaveLength(30);
    expect(november![2]).toEqual({ day: "2025-11-03", clicks: 4, impressions: 40, positionSum: 120 });
    expect(november![19]).toEqual({ day: "2025-11-20", clicks: 2, impressions: 25, positionSum: 150 });
    expect(november!.reduce((sum, one) => sum + one.clicks, 0)).toBe(6);
    // The same page by its whole address, with or without its closing slash.
    expect(await read("https://acme-shop.test/Boots", "2025-11-01", "2025-11-30")).toEqual(november);
    // Before Google's line, past the newest day held, or a page not tracked: not held.
    expect(await read("/boots", "2025-07-25", "2025-08-10")).toBeNull();
    expect(await read("/boots", "2026-11-25", TODAY)).toBeNull();
    expect(await read("/shoes", "2025-11-01", "2025-11-30")).toBeNull();
    // Nothing left to ask.
    expect((await t.query(internal.searchConsoleTrackedDays.trackedDaysCatchUpPlan, { connectionId: ids.connectionId }))?.asks).toBe(0);
  });

  test("its plan: each tracked page from Google's line to the day before its oldest held, one ask a page, asking Google nothing", async () => {
    const t = harness();
    const ids = await setup(t);
    await track(t, ids.siteId, "https://acme-shop.test/a/", { first: "2026-09-01", clicks: [1, 1, 1] });
    await track(t, ids.siteId, "https://acme-shop.test/b/");
    await track(t, ids.siteId, "https://acme-shop.test/c/", { first: "2025-07-20", clicks: new Array<number>(30).fill(1), daysFrom: "2025-07-20" });
    await track(t, ids.siteId, "https://acme-shop.test/d/", { first: OLDEST, clicks: [1, 1] });
    await t.run(async (ctx) => await ctx.db.insert("searchConsoleTracked", { companyWebsiteId: ids.siteId, kind: "query", key: "boots", createdAt: 1 }));
    vi.stubGlobal("fetch", vi.fn(async () => {
      throw new Error("The plan asks Google nothing.");
    }));

    const plan = await t.query(internal.searchConsoleTrackedDays.trackedDaysCatchUpPlan, { connectionId: ids.connectionId });

    expect(plan).toMatchObject({ property: PROPERTY, runGoing: false, tracked: 4, oldest: OLDEST, asks: 2, requests: 2, mostRows: 396 + 488 });
    expect(plan?.pages).toEqual([
      { key: "https://acme-shop.test/a/", from: OLDEST, to: "2026-08-31", days: 396 },
      { key: "https://acme-shop.test/b/", from: OLDEST, to: NEWEST, days: 488 },
      // Held back to Google's line already, not yet marked: no ask, its first day held for sure set.
      { key: "https://acme-shop.test/d/", from: OLDEST, to: shiftDay(OLDEST, -1), days: 0 },
    ]);

    google({ [PROPERTY]: { web: {} } });
    expect(await t.action(internal.searchConsoleTrackedDays.catchUpTrackedDays, { connectionId: ids.connectionId }))
      .toEqual({ pages: 3, asks: 2, requests: 2, rows: 0, left: 0, problem: null });
    const a = await recordOf(t, "https://acme-shop.test/a/");
    expect([a.days?.first, a.daysFrom, clicksOf(a.days).length]).toEqual([OLDEST, OLDEST, 396 + 3]);
    expect((await recordOf(t, "https://acme-shop.test/d/")).daysFrom).toBe(OLDEST);
  });

  test("Google busy stops the catch-up at once, never asked again in a loop, and says so", async () => {
    const t = harness();
    const ids = await setup(t);
    for (const path of ["a", "b", "c", "d"]) await track(t, ids.siteId, `https://acme-shop.test/${path}/`);
    const { asked } = google({ [PROPERTY]: { web: {} } }, true);

    const done = await t.action(internal.searchConsoleTrackedDays.catchUpTrackedDays, { connectionId: ids.connectionId });

    expect(done).toMatchObject({ pages: 0, requests: 0, left: 4, problem: "BUSY" });
    // The two asked at once, and none after.
    expect(asked.length).toBeLessThanOrEqual(2);
    const runs = await t.run(async (ctx) => await ctx.db.query("searchConsoleRuns").collect());
    expect(runs[0]).toMatchObject({ kind: "HISTORY", requests: 0 });
    expect(runs[0].error).toMatch(/^BUSY 429/);
  });
});

describe("kept with the property they were asked of", () => {
  test("another property chosen: the old one's days are never read, and its first night starts them again", async () => {
    const t = harness();
    const ids = await setup(t);
    const old = "sc-domain:old-shop.test";
    await track(t, ids.siteId, PAGE, { first: OLDEST, clicks: new Array<number>(daysIn(OLDEST, "2026-11-27")).fill(1), daysFrom: OLDEST, property: old });
    expect(await t.run(async (ctx) => await trackedPageDays(ctx, ids.siteId, PAGE, "2025-11-01", "2025-11-30"))).toBeNull();
    // The catch-up asks for the whole 16 months again, as for a page holding none.
    expect((await t.query(internal.searchConsoleTrackedDays.trackedDaysCatchUpPlan, { connectionId: ids.connectionId }))?.pages)
      .toEqual([{ key: PAGE, from: OLDEST, to: NEWEST, days: 488 }]);

    const { asked } = google({ [PROPERTY]: { web: { "2026-11-26": day([{ key: PAGE, clicks: 5, impressions: 50 }]) } } });
    await night(t, ids);
    expect(asked.map((ask) => [ask.startDate, ask.endDate])).toEqual([["2026-11-25", NEWEST]]);
    const record = await recordOf(t, PAGE);
    expect([record.days?.property, record.days?.first, clicksOf(record.days), record.daysFrom]).toEqual([PROPERTY, "2026-11-25", [0, 5, 0, 0, 0, 0, 0], undefined]);
  });

  test("a span leaving a gap keeps the days reaching later, and days held for sure only where they stay", () => {
    const held = { days: { property: PROPERTY, first: "2026-11-01", clicks: packNumbers([1, 1]), impressions: packNumbers([9, 9]), positionSums: packNumbers([9, 9]) }, daysFrom: "2026-11-01" };
    const later = mergedDays(held, spanOfRows(PAGE, "2026-11-05", "2026-11-06", []), PROPERTY, OLDEST, false);
    expect([later.days?.first, unpackNumbers(later.days!.clicks), later.daysFrom]).toEqual(["2026-11-05", [0, 0], undefined]);
    const joined = mergedDays(held, spanOfRows(PAGE, "2026-11-03", "2026-11-03", [{ keys: ["2026-11-03", PAGE], clicks: 4, impressions: 8, ctr: 0.5, position: 2 }]), PROPERTY, OLDEST, false);
    expect([joined.days?.first, unpackNumbers(joined.days!.clicks), joined.daysFrom]).toEqual(["2026-11-01", [1, 1, 4], "2026-11-01"]);
    expect([trackedPageKey("https://acme-shop.test/Boots/"), trackedPageKey("/"), trackedPageKey(HOME)]).toEqual(["/boots", "/", "/"]);
  });
});
