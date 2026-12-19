import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { useFixedDay } from "@/src/test/realTime";
import { finishScheduled } from "@/src/test/finishScheduled";
import { NEWEST as ANALYTICS_NEWEST, dayOf } from "@/src/test/googleAnalyticsFake";
import { FINISHED_ON_9_OCTOBER, collectedWebsite } from "@/src/test/googleAnalyticsCollected";
import { seedGoogleSignIn } from "@/src/test/googleGrant";
import { encryptConnectorToken } from "./connectorTokenCrypto";
import type { AnalyticsUpdateLines } from "./googleAnalyticsUpdateChanges";
import { packedColumns } from "./utils/searchConsolePacks";
import { shiftDay } from "./utils/insightFacts";
import { emptyTotals } from "./utils/clarityRows";

/**
 * What each section's charts did while a Google update ran (google-update-lengths-plan-2026-12-19.md): the same two totals
 * from the days and, once those days have gone, from what was saved before they went. A section never reads a total for days it
 * doesn't hold.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;

/** A 7-day update, Monday 14 to Sunday 20 September 2026, set against the seven days before. */
const UPDATE = { startedOn: "2026-09-14", finishedOn: "2026-09-20" };
const BEFORE = { from: "2026-09-07", to: "2026-09-13" };
const CHART = { from: "2026-09-01", to: "2026-09-30" };
const spanOf = (from: string, to: string) => {
  const days: string[] = [];
  for (let day = from; day <= to; day = shiftDay(day, 1)) days.push(day);
  return days;
};

beforeEach(() => {
  useFixedDay();
  vi.stubEnv("CONNECTOR_TOKEN_ENCRYPTION_KEY", Buffer.from(new Uint8Array(32).fill(7)).toString("base64"));
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_ID", "sc-client.apps.googleusercontent.com");
  vi.stubEnv("SEARCH_CONSOLE_GOOGLE_CLIENT_SECRET", "sc-secret");
});

afterEach(() => {
  vi.useRealTimers();
});

const fileUpdate = (t: Harness, over: { startedOn: string; finishedOn?: string } = UPDATE) => t.run(async (ctx) => await ctx.db.insert("googleUpdates", {
  titleEn: "September 2026 core update", descriptionEn: "Released.", url: "https://status.search.google.com/incidents/1", ...over, createdAt: 1, updatedAt: 1,
}));

describe("Google Analytics", () => {
  test("the whole website, channels, a page and its channels say the same after their days have gone, and a page with no visits says none", async () => {
    vi.setSystemTime(Date.parse("2026-10-09T09:30:00Z"));
    const t = harness();
    // Twice the visits while the update ran.
    const visits = spanOf(shiftDay(ANALYTICS_NEWEST, -59), ANALYTICS_NEWEST).flatMap((day) => dayOf(day, day >= UPDATE.startedOn && day <= UPDATE.finishedOn ? 2 : 1));
    const { siteId, connectionId, user } = await collectedWebsite(t, visits, encryptConnectorToken, { connection: FINISHED_ON_9_OCTOBER });
    await fileUpdate(t);
    const page = await t.run(async (ctx) => (await ctx.db.query("googleAnalyticsPageSeries").withIndex("by_hold_list_page_device", (q) => q.eq("companyWebsiteId", siteId).eq("list", "page")).first())!.page);
    const ask = async (lines: AnalyticsUpdateLines, device = "") => (await user.query(api.googleAnalyticsUpdateChanges.analyticsUpdates, { siteId, device, lines, events: ["generate_lead"], ...CHART }))[0];
    const everything = async () => ({
      site: await ask({ of: "site" }),
      phones: await ask({ of: "site" }, "mobile"),
      channels: await ask({ of: "channels", lines: ["Organic Search"], rest: true }),
      page: await ask({ of: "pages", list: "page", lines: [[page]] }),
      pageChannels: await ask({ of: "pageChannels", lines: [[page]], channels: ["Organic Search", "AI assistants", "Direct"] }),
      nobody: await ask({ of: "pages", list: "page", lines: [["~none"]] }),
    });

    const fromDays = await everything();
    // 16 visits a day across the website, 10 of them from Google, over 7 days: twice as many while the update ran.
    expect(fromDays.site).toMatchObject({ duringDays: { from: "2026-09-14", to: "2026-09-20" }, beforeDays: BEFORE, soFar: false, during: { "0:visits": 224, "0:e0c": 14 }, before: { "0:visits": 112 } });
    expect(fromDays.phones).toMatchObject({ during: { "0:visits": 140 }, before: { "0:visits": 70 } });
    expect(fromDays.channels).toMatchObject({ during: { "0:visits": 140, "1:visits": 84 }, before: { "0:visits": 70, "1:visits": 42 } });

    await t.action(internal.googleAnalyticsUpdateSpans.saveUpdateSpans, { companyWebsiteId: siteId, newest: ANALYTICS_NEWEST });
    await finishScheduled(t);
    const saved = () => t.run(async (ctx) => (await ctx.db.query("googleAnalyticsUpdateSpans").withIndex("by_hold_to", (q) => q.eq("companyWebsiteId", siteId)).collect()).length);
    const held = await saved();
    expect(held).toBeGreaterThan(0);
    // Each is saved once: the next night adds nothing.
    await t.action(internal.googleAnalyticsUpdateSpans.saveUpdateSpans, { companyWebsiteId: siteId, newest: ANALYTICS_NEWEST });
    await finishScheduled(t);
    expect(await saved()).toBe(held);

    // A year on, the days have gone: the newest day held is past them by more than any list keeps.
    const later = shiftDay(ANALYTICS_NEWEST, 300);
    await t.run(async (ctx) => {
      for (const day of await ctx.db.query("googleAnalyticsDays").withIndex("by_hold_list_day_device", (q) => q.eq("companyWebsiteId", siteId)).collect()) await ctx.db.delete(day._id);
      for (const one of await ctx.db.query("googleAnalyticsPageSeries").withIndex("by_hold_last", (q) => q.eq("companyWebsiteId", siteId)).collect()) await ctx.db.delete(one._id);
      await ctx.db.patch(connectionId, { newestDay: later });
    });
    expect(await everything()).toEqual(fromDays);

    // An update nothing was saved for: its dates alone, never a nought.
    await fileUpdate(t, { startedOn: "2026-08-10", finishedOn: "2026-08-12" });
    const [missed] = await user.query(api.googleAnalyticsUpdateChanges.analyticsUpdates, { siteId, device: "", lines: { of: "site" }, from: "2026-08-01", to: "2026-08-31" });
    expect(missed).toMatchObject({ during: null, before: null });
  });

  test("after a long gap in collecting, an old update's days still held are saved before they're cleared", async () => {
    vi.setSystemTime(Date.parse("2026-10-09T09:30:00Z"));
    const t = harness();
    const days = spanOf(shiftDay(ANALYTICS_NEWEST, -59), ANALYTICS_NEWEST).flatMap((day) => dayOf(day));
    const { siteId, connectionId, user } = await collectedWebsite(t, days, encryptConnectorToken, { connection: FINISHED_ON_9_OCTOBER });
    await fileUpdate(t);
    const later = shiftDay(ANALYTICS_NEWEST, 120);
    await t.run(async (ctx) => {
      await ctx.db.patch(connectionId, { newestDay: later });
    });
    await t.action(internal.googleAnalyticsUpdateSpans.saveUpdateSpans, { companyWebsiteId: siteId, newest: later });
    await finishScheduled(t);
    const left = await t.run(async (ctx) => (await ctx.db.query("googleAnalyticsDays").withIndex("by_hold_list_day_device", (q) => q.eq("companyWebsiteId", siteId).eq("list", "channel")).collect()).length);
    expect(left).toBe(0);
    const ask = (lines: AnalyticsUpdateLines, device = "") => user.query(api.googleAnalyticsUpdateChanges.analyticsUpdates, { siteId, device, lines, ...CHART });
    expect((await ask({ of: "channels", lines: ["Organic Search"], rest: false }))[0]).toMatchObject({ during: { "0:visits": 70 }, before: { "0:visits": 70 } });
  });

  test("a page's saved total is every device's: one device says it isn't held, never none", async () => {
    vi.setSystemTime(Date.parse("2026-10-09T09:30:00Z"));
    const t = harness();
    const { siteId, connectionId, user } = await collectedWebsite(t, spanOf(shiftDay(ANALYTICS_NEWEST, -59), ANALYTICS_NEWEST).flatMap((day) => dayOf(day)), encryptConnectorToken, { connection: FINISHED_ON_9_OCTOBER });
    await fileUpdate(t);
    const page = await t.run(async (ctx) => (await ctx.db.query("googleAnalyticsPageSeries").withIndex("by_hold_list_page_device", (q) => q.eq("companyWebsiteId", siteId).eq("list", "page")).first())!.page);
    await t.action(internal.googleAnalyticsUpdateSpans.saveUpdateSpans, { companyWebsiteId: siteId, newest: ANALYTICS_NEWEST });
    await finishScheduled(t);
    await t.run(async (ctx) => {
      for (const one of await ctx.db.query("googleAnalyticsPageSeries").withIndex("by_hold_last", (q) => q.eq("companyWebsiteId", siteId)).collect()) await ctx.db.delete(one._id);
      await ctx.db.patch(connectionId, { newestDay: shiftDay(ANALYTICS_NEWEST, 300) });
    });
    const ask = async (device: string) => (await user.query(api.googleAnalyticsUpdateChanges.analyticsUpdates, { siteId, device, lines: { of: "pages", list: "page", lines: [[page]] }, ...CHART }))[0];
    expect((await ask("")).during).not.toBeNull();
    expect(await ask("mobile")).toMatchObject({ during: null, before: null });
  });

  test("a save that fails never stops the past being rolled on", async () => {
    vi.setSystemTime(Date.parse("2026-10-09T09:30:00Z"));
    const t = harness();
    const { siteId } = await collectedWebsite(t, spanOf(shiftDay(ANALYTICS_NEWEST, -59), ANALYTICS_NEWEST).flatMap((day) => dayOf(day)), encryptConnectorToken, { connection: FINISHED_ON_9_OCTOBER });
    const later = shiftDay(ANALYTICS_NEWEST, 120);
    const said = vi.spyOn(console, "error").mockImplementation(() => undefined);
    // A pass whose place in the pages can't be read: the step throws.
    await t.action(internal.googleAnalyticsUpdateSpans.saveUpdateSpans, { companyWebsiteId: siteId, newest: later, pages: { spans: [BEFORE], list: 0, cursor: "nowhere", clearing: false } });
    await finishScheduled(t);
    expect(said).toHaveBeenCalledWith(expect.stringContaining("the next run tries again"), expect.anything());
    const left = await t.run(async (ctx) => (await ctx.db.query("googleAnalyticsDays").withIndex("by_hold_list_day_device", (q) => q.eq("companyWebsiteId", siteId).eq("list", "channel")).collect()).length);
    expect(left).toBe(0);
    said.mockRestore();
  });
});

describe("Search Console", () => {
  const NEWEST = "2026-09-26";
  async function setup() {
    vi.setSystemTime(Date.parse("2026-09-28T09:00:00Z"));
    const t = harness();
    const ids = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
      const userId = await ctx.db.insert("users", { name: "Reader", email: "reader@acme-shop.test", role: "USER", companyId, createdAt: 1 });
      const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
      const siteId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
      const connectionId = await ctx.db.insert("searchConsoleConnections", {
        companyId, companyWebsiteId: siteId, websiteId, status: "CONNECTED", property: "sc-domain:acme-shop.test", dataProperty: "sc-domain:acme-shop.test",
        newestDay: NEWEST, oldestDay: "2026-06-29", createdAt: 1, updatedAt: 1,
      });
      await seedGoogleSignIn(ctx, encryptConnectorToken, { companyWebsiteId: siteId, connectionId });
      for (const day of spanOf("2026-08-01", NEWEST)) {
        const lit = day >= UPDATE.startedOn && day <= UPDATE.finishedOn;
        // Further up Google while it ran, on fewer impressions: a plain average of days would say otherwise.
        await ctx.db.insert("searchConsoleDays", { companyWebsiteId: siteId, searchType: "web", day, clicks: lit ? 12 : 10, impressions: lit ? 100 : 200, ctr: 0, position: lit ? 4 : 6, fetchedAt: 1 } as never);
      }
      return { userId, siteId };
    });
    await fileUpdate(t);
    return { t, siteId: ids.siteId as Id<"companyWebsites">, reader: t.withIdentity({ subject: ids.userId }) };
  }

  test("the whole website from its days, its position weighed by impressions, and nothing before the first day Google holds", async () => {
    const { siteId, reader } = await setup();
    const ask = { siteId, searchType: "web" as const, ...CHART };
    expect(await reader.query(api.searchConsoleUpdateChanges.searchConsoleSiteUpdates, ask)).toEqual([expect.objectContaining({
      duringDays: { from: "2026-09-14", to: "2026-09-20" }, beforeDays: BEFORE, soFar: false,
      during: { clicks: 84, impressions: 700, placed: 2800 }, before: { clicks: 70, impressions: 1400, placed: 8400 },
    })]);
  });

  test("an update running when the chart starts is there; one that finished before it isn't", async () => {
    const { t, siteId, reader } = await setup();
    await fileUpdate(t, { startedOn: "2026-08-03", finishedOn: "2026-08-05" });
    const found = await reader.query(api.searchConsoleUpdateChanges.searchConsoleSiteUpdates, { siteId, searchType: "web", from: "2026-09-18", to: NEWEST });
    expect(found.map((one) => one.duringDays.from)).toEqual(["2026-09-14"]);
    // The 3 to 5 August one has its days, and none before 1 August to set them against.
    const august = await reader.query(api.searchConsoleUpdateChanges.searchConsoleSiteUpdates, { siteId, searchType: "web", from: "2026-08-01", to: "2026-08-10" });
    expect(august).toEqual([expect.objectContaining({ during: expect.objectContaining({ clicks: 30 }), before: null })]);
  });

  test("position bands, brand and volatility are saved before the write that clears their days, and read the same after", async () => {
    const { t, siteId, reader } = await setup();
    const row = (week: string, lit: boolean) => ({
      grain: "DAY" as const, week, days: 1, top3: lit ? 5 : 3, top10: 10, top20: 20, rest: 40, brandClicks: lit ? 6 : 4, otherClicks: 5,
      volatility: lit ? 3 : 1, volatilityUp: 1, volatilityDown: 1, volatilityKeywords: 50,
    });
    const days = spanOf("2026-08-01", NEWEST).map((day) => row(day, day >= UPDATE.startedOn && day <= UPDATE.finishedOn));
    const write = (weeks: typeof days, line: string) => t.mutation(internal.searchConsolePeriods.writeWeeks, { companyWebsiteId: siteId, searchType: "web", weeks, dayLine: line, dayRowsFrom: line, reach: "2025-09-01", builtAt: 1 });
    await write(days, "2026-08-01");
    const ask = () => reader.query(api.searchConsoleUpdateChanges.searchConsoleChartUpdates, { siteId, searchType: "web", ...CHART });
    const fromDays = await ask();
    expect(fromDays).toEqual([expect.objectContaining({
      during: expect.objectContaining({ top3: 35, brandClicks: 42, volatility: 21, scored: 7, clicks: 84 }),
      before: expect.objectContaining({ top3: 21, brandClicks: 28, volatility: 7, scored: 7, clicks: 70 }),
    })]);
    // Three months on, the night saves them first, then those days are cleared.
    await t.mutation(internal.searchConsoleUpdateChanges.saveChartSpans, { companyWebsiteId: siteId, searchType: "web" });
    await write([row("2026-12-20", false)], "2026-09-22");
    expect(await t.run(async (ctx) => (await ctx.db.query("searchConsoleWeeks").withIndex("by_hold_country_type_week", (q) => q.eq("companyWebsiteId", siteId)).collect()).filter((one) => one.week <= "2026-09-20").length)).toBe(0);
    expect(await ask()).toEqual(fromDays);
  });

  test("every page is added up once from the lines, and a page not shown then reads as none", async () => {
    const { t, siteId } = await setup();
    const due = () => t.query(internal.searchConsoleUpdatePages.pageSpansDue, { companyWebsiteId: siteId, newest: NEWEST, dayLine: "2026-08-01" });
    expect(await due()).toEqual([{ from: "2026-09-14", to: "2026-09-20" }, BEFORE]);
    const part = { pages: ["https://acme-shop.test/a"], ...packedColumns({ clicks: [7], impressions: [70], positionSums: [350] }) };
    await t.mutation(internal.searchConsoleUpdatePages.writePageSpan, { companyWebsiteId: siteId, span: BEFORE, fromPart: 0, parts: [part] });
    expect(await due()).toEqual([{ from: "2026-09-14", to: "2026-09-20" }]);
    const read = (span: typeof BEFORE) => t.query(internal.searchConsoleUpdatePages.pageSpanRows, { companyWebsiteId: siteId, span, pages: ["https://acme-shop.test/a", "https://acme-shop.test/b"] });
    expect(await read(BEFORE)).toEqual([{ page: "https://acme-shop.test/a", clicks: 7, impressions: 70 }]);
    expect(await read({ from: "2026-09-14", to: "2026-09-20" })).toBeNull();
  });
});

describe("Microsoft Clarity", () => {
  test("how far down people read, weighed by visits, the same from its days and from the total saved; nothing where a morning is missing", async () => {
    vi.setSystemTime(Date.parse("2026-09-28T09:00:00Z"));
    const t = harness();
    const { holdId, userId } = await t.run(async (ctx) => {
      const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 });
      const userId = await ctx.db.insert("users", { name: "Reader", email: "reader@acme-shop.test", role: "USER", companyId, createdAt: 1 });
      const websiteId = await ctx.db.insert("websites", { host: "acme-shop.test", displayHost: "acme-shop.test", firstSeenAt: 1 });
      const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", createdAt: 1 });
      await ctx.db.insert("clarityConnections", { companyId, companyWebsiteId: holdId, status: "CONNECTED", tokenCiphertext: "x", createdAt: 1, updatedAt: 1 });
      return { holdId, userId };
    });
    const row = (page: string | null, visits: number, scroll: number) => ({ ...emptyTotals(), page, device: "PC", visits, users: visits, scrollSum: scroll * 10 * visits });
    const keep = async (day: string) => {
      const lit = day >= UPDATE.startedOn && day <= UPDATE.finishedOn;
      await t.mutation(internal.clarity.saveDay, { holdId, day, pages: [row("/a", lit ? 4 : 2, lit ? 80 : 40)], site: [row(null, 10, 50)], problem: null, refused: false });
    };
    for (const day of spanOf(BEFORE.from, "2026-09-21")) await keep(day);
    await finishScheduled(t);
    const reader = t.withIdentity({ subject: userId });
    const ask = () => reader.query(api.clarityUpdateChanges.clarityUpdates, { siteId: holdId, pages: ["/a"], ...CHART });
    await fileUpdate(t);
    const fromDays = await ask();
    expect(fromDays).toEqual([expect.objectContaining({
      during: expect.objectContaining({ "0:visits": 28, "0:read": 28 * 80, "website:visits": 70 }), before: expect.objectContaining({ "0:visits": 14, "0:read": 14 * 40 }),
    })]);
    // The next morning's build saves both totals; then the days go.
    await keep("2026-09-22");
    await finishScheduled(t);
    await t.run(async (ctx) => {
      for (const record of await ctx.db.query("clarityFigures").withIndex("by_hold_span_part", (q) => q.eq("companyWebsiteId", holdId).eq("span", "DAY")).collect()) await ctx.db.delete(record._id);
    });
    expect(await ask()).toEqual(fromDays);
    // 1 to 3 September: the website's first morning was the 7th.
    await fileUpdate(t, { startedOn: "2026-09-08", finishedOn: "2026-09-09" });
    expect((await ask()).find((one) => one.duringDays.from === "2026-09-08")).toMatchObject({ during: null, before: null });
  });
});
