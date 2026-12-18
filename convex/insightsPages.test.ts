import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { emptyRow, packList, slotKey, type ListRow } from "./googleAnalyticsLists";
import { YOUR_PAGES_COPY, YOUR_PAGES_FIELDS } from "./holdPages";
import { answerPlace } from "./seoAiEngines";
import { encodeCopyRows } from "./utils/copyColumns";
import { packNumbers } from "./utils/searchConsolePacks";
import { searchUpTo } from "./insightsPagesRead";
import { emptyTotals, type ClarityTotalsRow } from "./utils/clarityRows";
import { finishScheduled } from "@/src/test/finishScheduled";
import { useFixedDay } from "@/src/test/realTime";

/**
 * Insights → Pages' reads (docs/plans/active/insights-pages-plan-2026-12-15.md, "What the screens read"): every page
 * of a company's own website once, each section's figures joined by the page's key, filtered, searched and sorted over
 * the whole list; a page of its own against the dates before; its chart and its searches. Google Analytics' figures
 * are read from the lists its own screens read: visits from Landing pages' (`landing`), conversions from All pages'
 * (`page`).
 * On the fixed 1 October 2026, so Last month is September.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
type HoldId = Id<"companyWebsites">;

const HOST = "ronins.test";
const at = (path: string) => `https://${HOST}${path}`;
const UK = 2826;
const QUESTION = "best ai agency london";
const MONTHS = { NOW: { from: "2026-09-01", to: "2026-09-30" }, BEFORE: { from: "2026-08-01", to: "2026-08-31" } } as const;
type Span = { from: string; to: string };

beforeEach(() => useFixedDay());
afterEach(() => vi.useRealTimers());

/** The event Ronins counts as a conversion, and one it keeps but doesn't count. */
const LEAD = "generate_lead";
const CLICK = "click";
const gaRow = (key: string, visits: number, counts: Record<string, number> = {}, views = 0): ListRow => ({ ...emptyRow(key), visits, views, counts: new Map(Object.entries(counts)) });

/** One of Google Analytics' ready-made lists for Last month, every device, as the collection files it. */
async function analyticsList(t: Harness, holdId: HoldId, list: "landing" | "page", which: "NOW" | "BEFORE", rows: ListRow[], period: "lastMonth" | "lastWeek" | "last12Months" = "lastMonth", span: Span = MONTHS[which]) {
  await t.run(async (ctx) => {
    const key = slotKey(list, period, which, "");
    const parts = packList(list, rows, [LEAD, CLICK]);
    await ctx.db.insert("googleAnalyticsPeriodSlots", { companyWebsiteId: holdId, key, slot: 0, parts: parts.length, ...span, hash: "x", builtAt: 1 });
    for (const [part, packed] of parts.entries()) {
      await ctx.db.insert("googleAnalyticsPeriods", { companyWebsiteId: holdId, key, slot: 0, part, ...packed, ...(list === "page" ? { firstKey: packed.keys[0] } : {}) });
    }
  });
}

/**
 * Search Console's ready-made Last month of pages in the main home country, as its own Pages screen reads them
 * (`countryPage`): address, clicks, impressions.
 */
async function consolePages(t: Harness, holdId: HoldId, which: "NOW" | "BEFORE", rows: Array<[string, number, number]>, period: "lastMonth" | "lastWeek" | "last6Months" | "last12Months" = "lastMonth", span: Span = MONTHS[which]) {
  await t.run(async (ctx) => {
    await ctx.db.insert("searchConsolePeriods", {
      companyWebsiteId: holdId, searchType: "web", list: "countryPage", period, which, part: 0, ...span,
      keys: rows.map(([key]) => key), clicks: rows.map(([, clicks]) => clicks), impressions: rows.map(([, , shown]) => shown),
      positionSums: rows.map(([, , shown]) => shown * 4), counts: rows.map(() => 1), tops: rows.map(([key]) => key), builtAt: 1,
    });
  });
}

const clarityRow = (page: string | null, visits: number, scroll: number, extra: Partial<ClarityTotalsRow> = {}): ClarityTotalsRow => ({
  ...emptyTotals(), page, device: "PC", visits, users: visits, pagesSum: visits * 150, scrollSum: Math.round(scroll * 10 * visits), activeSum: visits * 40, ...extra,
});

async function clarityDay(t: Harness, holdId: HoldId, day: string, pages: ClarityTotalsRow[], site: ClarityTotalsRow) {
  await t.mutation(internal.clarity.saveDay, { holdId, day, pages, site: [site], problem: null, refused: false });
  await finishScheduled(t);
}

type Seeded = { holdId: HoldId; companyId: Id<"companies">; userId: Id<"users">; servicesId: string; strangerId: Id<"users">; trackedId: HoldId };

/**
 * ronins.test, owned by Ronins, with every section: its own list of three pages, Search Console, Google Analytics,
 * Clarity, the AI questions and Google's page checks. `/ai-agency/` is kept with and without its slash.
 */
async function seed(t: Harness, options: { clarity?: boolean } = {}): Promise<Seeded> {
  const ids = await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: 1 });
    const userId = await ctx.db.insert("users", { name: "Admin", email: "admin@ronins.test", role: "ADMIN", companyId, createdAt: 1 });
    const websiteId = await ctx.db.insert("websites", { host: HOST, displayHost: HOST, firstSeenAt: 1 });
    const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship: "OWNED", locationCode: UK, createdAt: 1 });
    // A rival Ronins tracks, and a stranger with a website of its own.
    const rivalId = await ctx.db.insert("websites", { host: "rival.test", displayHost: "rival.test", firstSeenAt: 1 });
    const trackedId = await ctx.db.insert("companyWebsites", { companyId, websiteId: rivalId, relationship: "TRACKED", createdAt: 1 });
    const strangerCompany = await ctx.db.insert("companies", { name: "Stranger", createdAt: 1 });
    const strangerId = await ctx.db.insert("users", { name: "Stranger", email: "x@stranger.test", role: "ADMIN", companyId: strangerCompany, createdAt: 1 });

    // Its own list of pages, and the classification /ai-agency/ is sorted into.
    // /ai-agency/ is listed twice, as its sitemap names it and as Google found it, each sorted apart: one page, as its sitemap's.
    const rows = [["/", null, 1, 1, 40, 1, "HOME"], ["/ai-agency", null, 0, 1, 0, 1, "SERVICE"], ["/ai-agency/", "page-sitemap.xml", 1, 1, 15, 1, "SERVICE"], ["/about/", null, 1, 0, 0, 0, "BRAND"]];
    await ctx.db.insert("siteListCopies", { kind: YOUR_PAGES_COPY, key: `${holdId}`, buildId: "b1", fields: [...YOUR_PAGES_FIELDS], rows: rows.length, parts: 1, cut: null, meta: {}, builtAt: 1 });
    await ctx.db.insert("siteListCopyParts", { kind: YOUR_PAGES_COPY, key: `${holdId}`, buildId: "b1", part: 0, data: encodeCopyRows(rows, YOUR_PAGES_FIELDS.length) });
    await ctx.db.insert("holdPages", { companyWebsiteId: holdId, page: "/ai-agency/", crawled: true, shown: true, clicks: 15, ranks: true, title: "AI Agency | London" });
    const servicesId = await ctx.db.insert("pageClassifications", { companyWebsiteId: holdId, name: "Services", type: "SERVICE", createdAt: 1, updatedAt: 1 });
    await ctx.db.insert("pageClassificationLines", { companyWebsiteId: holdId, classificationId: servicesId, kind: "STARTS_WITH", value: "/ai-agency/", createdAt: 1 });
    const oldId = await ctx.db.insert("pageClassifications", { companyWebsiteId: holdId, name: "Old pages", type: "OTHER", createdAt: 1, updatedAt: 1 });
    await ctx.db.insert("pageClassificationLines", { companyWebsiteId: holdId, classificationId: oldId, kind: "EXACT", value: "/ai-agency", createdAt: 1 });

    // The website's page numbers, as Analytics and the weeks kept name pages: /ai-agency/ is ~1 and ~2.
    await ctx.db.insert("holdPageAddresses", { companyWebsiteId: holdId, record: 0, addresses: [at("/"), at("/ai-agency/"), at("/ai-agency"), at("/about/"), at("/contact/")] });

    await ctx.db.insert("searchConsoleConnections", { companyId, companyWebsiteId: holdId, websiteId, status: "CONNECTED", newestDay: "2026-09-30", createdAt: 1, updatedAt: 1 });
    await ctx.db.insert("googleAnalyticsConnections", {
      companyId, companyWebsiteId: holdId, websiteId, status: "CONNECTED", property: "properties/1", addresses: [HOST],
      currency: "GBP", newestDay: "2026-09-30", oldestDay: "2024-10-01", eventsReadAt: 1, listedWith: "EVENT_COUNT_ADDRESSES",
      events: [{ eventName: LEAD, counted: true, hakkenValue: 250, analyticsValue: null, lastThirtyDays: 20 }, { eventName: CLICK, counted: false, hakkenValue: null, analyticsValue: null, lastThirtyDays: 90 }], pageHistoryFrom: "2024-10-01", createdAt: 1, updatedAt: 1,
    });
    if (options.clarity !== false) {
      await ctx.db.insert("clarityConnections", { companyId, companyWebsiteId: holdId, status: "CONNECTED", tokenCiphertext: "x", createdAt: 1, updatedAt: 1 });
    }

    // The questions the company asks the assistants, and the answers citing /ai-agency/ under both its forms.
    await ctx.db.insert("websiteQuestions", { websiteId, companyWebsiteId: holdId, prompt: QUESTION, engines: ["chatgpt", "perplexity"], isActive: true, createdAt: 1 });
    // Each row keeps the day of every answer that cited it, as the recount files them below.
    const cited = (engine: "chatgpt" | "perplexity", page: string, days: string[]) => ctx.db.insert("siteCitedPages", {
      websiteId, url: at(page), page, prompt: QUESTION, engine, locationCode: answerPlace(engine, UK), times: days.length, firstDay: days[0], lastDay: days[days.length - 1], days, updatedAt: 1,
    });
    await cited("chatgpt", "/ai-agency/", ["2026-08-15", "2026-09-12", "2026-09-20"]);
    await cited("perplexity", "/ai-agency", ["2026-08-25", "2026-09-10"]);
    // Their answers, as Generative Search files them: three in September cite /ai-agency/, two of them ChatGPT's, and
    // one doesn't. Two cite it in August, before the dates, both answers to the one question.
    const answered = async (engine: "chatgpt" | "perplexity", day: string, links: string[]) => {
      const locationCode = answerPlace(engine, UK);
      const pullId = await ctx.db.insert("seoDataPulls", {
        operationId: "ai_llm_responses", family: "AI Optimization", mode: "LIVE", websiteId, taskArgsJson: "{}",
        status: "READY", tag: `t-${engine}-${day}`, attempts: 0, costUsd: 0.01, sandbox: false, submittedAt: 1,
      } as never);
      await ctx.db.insert("aiAnswers", { prompt: QUESTION, engine, locationCode, day, pullId, named: [], recommended: [], warnedAgainst: [], createdAt: 1 } as never);
      for (const [place, url] of links.entries()) {
        await ctx.db.insert("aiCitations", { prompt: QUESTION, engine, locationCode, day, pullId, kind: "SOURCE", mentionedText: url, url, position: place + 1, createdAt: 1 } as never);
      }
    };
    await answered("chatgpt", "2026-09-20", ["https://elsewhere.example/ai", at("/ai-agency/")]);
    await answered("chatgpt", "2026-09-12", [at("/ai-agency/")]);
    await answered("perplexity", "2026-09-10", [at("/ai-agency")]);
    await answered("perplexity", "2026-09-05", ["https://elsewhere.example/ai"]);
    await answered("chatgpt", "2026-08-15", [at("/ai-agency/")]);
    await answered("perplexity", "2026-08-25", [at("/ai-agency")]);

    // Google's page checks: /ai-agency/ in Google, /about/ not, the home page's ask failed.
    await ctx.db.insert("pageIndexDays", { companyWebsiteId: holdId, day: "2026-09-30", reasons: [{ reason: "Crawled - currently not indexed", pages: 1 }], indexed: 1, known: 3, asked: 3, failed: 1, updatedAt: 1 });
    const checked = (page: string, indexed: boolean, problem?: "GOOGLE_ERROR") => ctx.db.insert("pageIndexChecks", {
      companyWebsiteId: holdId, page, address: at(page), reason: indexed ? "Submitted and indexed" : "Crawled - currently not indexed", verdict: indexed ? "PASS" : "NEUTRAL",
      indexed, crawled: null, googleCanonical: null, userCanonical: null, inSitemap: true, linkedOwn: true, ...(problem ? { problem } : {}), checkedAt: Date.parse("2026-09-28T09:00:00Z"),
    });
    await checked("/ai-agency/", true);
    await checked("/about/", false);
    await checked("/", false, "GOOGLE_ERROR");

    await ctx.db.insert("searchConsoleTracked", { companyWebsiteId: holdId, kind: "page", key: at("/ai-agency/"), createdAt: 1 });
    return { holdId, companyId, userId, servicesId: servicesId as string, strangerId, trackedId };
  });

  // Search Console: /ai-agency/ with and without its slash; a new blog post with clicks; a page shown but never
  // clicked, and another website's page, both left out.
  await consolePages(t, ids.holdId, "NOW", [[at("/"), 40, 900], [at("/ai-agency"), 12, 300], [at("/ai-agency/"), 3, 100], [at("/blog/new-post/"), 5, 60], [at("/old-page/"), 0, 50], ["https://other.test/x/", 9, 90]]);
  await consolePages(t, ids.holdId, "BEFORE", [[at("/ai-agency/"), 10, 200]]);
  // Google Analytics: visits that began on each page, and each page's views and events as All pages keeps them. Only
  // the counted event is a conversion; /ai-agency/ is viewed most as ~1, its form with the slash.
  await analyticsList(t, ids.holdId, "landing", "NOW", [gaRow("~0", 100), gaRow("~1", 30), gaRow("~2", 5), gaRow("~4", 7)]);
  await analyticsList(t, ids.holdId, "landing", "BEFORE", [gaRow("~1", 20)]);
  await analyticsList(t, ids.holdId, "page", "NOW", [
    gaRow("~0", 120, { [LEAD]: 4, [CLICK]: 50 }, 300), gaRow("~1", 40, { [LEAD]: 9, [CLICK]: 8 }, 60), gaRow("~2", 6, { [LEAD]: 2, [CLICK]: 1 }, 9),
  ]);
  await analyticsList(t, ids.holdId, "page", "BEFORE", [gaRow("~1", 20, { [LEAD]: 4, [CLICK]: 3 }, 30)]);

  if (options.clarity !== false) {
    // Clarity: two days in August and two in September; /ai-agency/ read to 20% and 40%, /careers/ only in Clarity.
    for (const day of ["2026-08-20", "2026-08-21"]) await clarityDay(t, ids.holdId, day, [clarityRow("/ai-agency/", 5, 10)], clarityRow(null, 10, 50));
    await clarityDay(t, ids.holdId, "2026-09-29", [clarityRow("/ai-agency/", 10, 20, { rage: 2 }), clarityRow("/careers/", 4, 60)], clarityRow(null, 40, 50, { rage: 2 }));
    await clarityDay(t, ids.holdId, "2026-09-30", [clarityRow("/ai-agency", 10, 40, { quickBack: 1 })], clarityRow(null, 10, 40, { quickBack: 1 }));
    await t.run(async (ctx) => {
      const recording = (kind: "RAGE" | "LONGEST" | "ERRORS", link: string, page: string, visited: string[]) => ctx.db.insert("clarityRecordings", {
        companyWebsiteId: ids.holdId, day: "2026-09-29", kind, link, startedAt: 1, activeSeconds: 30, totalSeconds: 60, pages: visited.length, clicks: 3, page, visited, referrer: null, createdAt: 1,
      });
      await recording("RAGE", "https://clarity.test/a", "/ai-agency/", ["/ai-agency/"]);
      await recording("LONGEST", "https://clarity.test/b", "/", ["/", "/ai-agency"]);
      await recording("ERRORS", "https://clarity.test/c", "/about/", ["/about/"]);
    });
  }
  return ids;
}

const listArgs = (holdId: HoldId, extra: Record<string, unknown> = {}) => ({ siteId: holdId, period: "lastMonth" as const, page: 1, rows: 100, ...extra });

describe("who may read a website's pages", () => {
  test("a stranger's company, a tracked website and a company without Insights are refused", async () => {
    const t = harness();
    const { holdId, userId, strangerId, trackedId, companyId } = await seed(t, { clarity: false });
    const stranger = t.withIdentity({ subject: strangerId });
    const user = t.withIdentity({ subject: userId });
    await expect(stranger.query(api.insightsPages.pagesList, listArgs(holdId))).rejects.toThrow("not one your company holds");
    await expect(stranger.query(api.insightsPages.pageDetail, { siteId: holdId, period: "lastMonth", key: "/", against: "nothing" })).rejects.toThrow("not one your company holds");
    await expect(stranger.action(api.insightsPages.pagesDays, { siteId: holdId, period: "lastWeek", keys: ["/"], against: "nothing" })).rejects.toThrow("not one your company holds");
    await expect(stranger.action(api.insightsPages.pageKeywords, { siteId: holdId, period: "lastWeek", key: "/" })).rejects.toThrow("not one your company holds");
    await expect(user.query(api.insightsPages.pagesList, listArgs(trackedId))).rejects.toThrow("isn't one your company owns");
    await expect(user.action(api.insightsPages.pageKeywords, { siteId: trackedId, period: "lastWeek", key: "/" })).rejects.toThrow("isn't one your company owns");

    // Insights switched off for Ronins: its admin is refused by the section's own check, a super admin by Insights'.
    const superId = await t.run(async (ctx) => {
      await ctx.db.insert("featureSwitches", { companyId, featuresOff: ["insights"], updatedAt: 1 });
      return await ctx.db.insert("users", { name: "Super", email: "super@hakken.test", role: "SUPER_ADMIN", companyId, createdAt: 1 });
    });
    await expect(user.query(api.insightsPages.pagesList, listArgs(holdId))).rejects.toThrow("switched off");
    await expect(user.action(api.insightsPages.pagesDays, { siteId: holdId, period: "lastWeek", keys: ["/"], against: "nothing" })).rejects.toThrow("switched off");
    const superAdmin = t.withIdentity({ subject: superId });
    await expect(superAdmin.query(api.insightsPages.pageDetail, { siteId: holdId, period: "lastMonth", key: "/", against: "nothing" })).rejects.toThrow("Insights is switched off");
    await expect(superAdmin.action(api.insightsPages.pageKeywords, { siteId: holdId, period: "lastWeek", key: "/" })).rejects.toThrow("Insights is switched off");
  });
});

describe("the list of pages", () => {
  test("joins one page's figures from every section on one row, its two forms one page", async () => {
    const t = harness();
    const { holdId, userId, servicesId } = await seed(t);
    const read = await t.withIdentity({ subject: userId }).query(api.insightsPages.pagesList, listArgs(holdId));
    expect(read.sections).toEqual({ searchConsole: true, analytics: true, clarity: true, generative: true, indexChecks: true });
    expect(read.span).toEqual(MONTHS.NOW);
    expect(read.kinds.map((kind) => kind.label)).toEqual(["Old pages", "Services"]);
    expect(read.kinds[1]).toEqual({ value: servicesId, label: "Services" });
    // Its own three pages, a post with clicks, a page with visits and a page only Clarity saw; nothing from another website.
    expect(read.total).toBe(6);
    const row = read.rows.find((one) => one.key === "/ai-agency")!;
    expect(row).toEqual({
      key: "/ai-agency", address: at("/ai-agency"), title: "AI Agency | London", kind: "Services", tracked: true, indexed: true,
      // Cited counts the questions whose answers cited it in September, as the page's own box does: one question, though
      // two of its answers cited the page (16 December 2026). August's answer isn't counted.
      clicks: 15, visits: 35, conversions: 11, scrolled: 30, cited: 1,
    });
    expect(read.rows.find((one) => one.key === "/")).toMatchObject({ clicks: 40, visits: 100, conversions: 4, scrolled: null, cited: 0, indexed: null, tracked: false, kind: null });
    expect(read.rows.find((one) => one.key === "/about")).toMatchObject({ clicks: 0, visits: 0, indexed: false });
    expect(read.rows.find((one) => one.key === "/blog/new-post")).toMatchObject({ address: at("/blog/new-post/"), clicks: 5, visits: 0 });
    expect(read.rows.find((one) => one.key === "/contact")).toMatchObject({ clicks: 0, visits: 7 });
    expect(read.rows.find((one) => one.key === "/careers")).toMatchObject({ address: at("/careers/"), scrolled: 60 });
    expect(read.rows.map((one) => one.key)).not.toContain("/old-page");
  });

  test("filters, searches and every sort run over the whole list, a page at a time", async () => {
    const t = harness();
    const { holdId, userId, servicesId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    const keys = async (extra: Record<string, unknown>) => (await user.query(api.insightsPages.pagesList, listArgs(holdId, extra))).rows.map((row) => row.key).sort();

    expect(await keys({ tracked: ["TRACKED"] })).toEqual(["/ai-agency"]);
    expect(await keys({ tracked: ["NOT"] })).toHaveLength(5);
    expect(await keys({ tracked: [] })).toEqual([]);
    expect(await keys({ kinds: [servicesId] })).toEqual(["/ai-agency"]);
    expect(await keys({ kinds: ["none"] })).toEqual(["/", "/about", "/blog/new-post", "/careers", "/contact"]);
    expect(await keys({ google: ["IN"] })).toEqual(["/ai-agency"]);
    expect(await keys({ google: ["OUT"] })).toEqual(["/about"]);
    expect(await keys({ google: ["IN", "OUT"] })).toHaveLength(6);
    expect(await keys({ search: "agency" })).toEqual(["/ai-agency"]);
    expect(await keys({ search: "blog post" })).toEqual(["/blog/new-post"]);

    // Most clicks first by default, the first page of two the whole list's top two.
    const first = await user.query(api.insightsPages.pagesList, listArgs(holdId, { rows: 2 }));
    expect(first).toMatchObject({ total: 6, pages: 3, size: 2 });
    expect(first.rows.map((row) => row.key)).toEqual(["/", "/ai-agency"]);

    // Every heading, both ways, read two rows a page: the whole list in order, blanks last.
    type Sort = "page" | "clicks" | "visits" | "conversions" | "scrolled" | "cited";
    for (const sort of ["page", "clicks", "visits", "conversions", "scrolled", "cited"] as Sort[]) {
      for (const direction of ["asc", "desc"] as const) {
        const all = [];
        for (let page = 1; page <= 3; page += 1) all.push(...(await user.query(api.insightsPages.pagesList, listArgs(holdId, { rows: 2, page, sort, direction }))).rows);
        expect(all).toHaveLength(6);
        const values = all.map((row) => (sort === "page" ? row.key : row[sort]));
        const held = values.filter((value) => value !== null);
        expect(values.slice(held.length).every((value) => value === null)).toBe(true);
        const ordered = [...held].sort((left, right) => (left! < right! ? -1 : left! > right! ? 1 : 0));
        expect(held).toEqual(direction === "asc" ? ordered : ordered.reverse());
      }
    }
  });

  test("a section the company switched off, or not connected, gives null, and the list waits for its pages", async () => {
    const t = harness();
    const { holdId, userId, companyId } = await seed(t, { clarity: false });
    await t.run(async (ctx) => await ctx.db.insert("featureSwitches", { companyId, featuresOff: ["googleAnalytics", "generativeSearch"], updatedAt: 1 }));
    const user = t.withIdentity({ subject: userId });
    const read = await user.query(api.insightsPages.pagesList, listArgs(holdId));
    expect(read.sections).toEqual({ searchConsole: true, analytics: false, clarity: false, generative: false, indexChecks: true });
    expect(read.rows.find((row) => row.key === "/ai-agency")).toMatchObject({ clicks: 15, visits: null, conversions: null, scrolled: null, cited: null });
    // The pages only Analytics or Clarity saw aren't listed while they're off.
    expect(read.rows.map((row) => row.key).sort()).toEqual(["/", "/about", "/ai-agency", "/blog/new-post"]);
    const detail = await user.query(api.insightsPages.pageDetail, { siteId: holdId, period: "lastMonth", key: "/ai-agency", against: "before" });
    expect(detail?.figures).toMatchObject({ clicks: 15, visits: null, conversions: null, scrolled: null, cited: null });
    expect(detail?.analyticsPage).toBeNull();
    expect(detail?.then).toMatchObject({ clicks: 10, visits: null, scrolled: null });

    // Before the website's own list of pages is built, the list says it's being prepared.
    await t.run(async (ctx) => {
      for (const copy of await ctx.db.query("siteListCopies").collect()) await ctx.db.delete(copy._id);
    });
    expect(await user.query(api.insightsPages.pagesList, listArgs(holdId))).toMatchObject({ rows: [], total: 0, preparing: true, span: null });
  });
});

describe("one page", () => {
  test("its figures, set against the dates before, its page in Google Analytics, what stopped people and the AI answers that cited it", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    // Asked by either form of its address.
    const detail = await user.query(api.insightsPages.pageDetail, { siteId: holdId, period: "lastMonth", key: "/AI-Agency/", against: "before" });
    expect(detail).toMatchObject({
      address: at("/ai-agency/"), title: "AI Agency | London", kind: "Services", indexed: true, checkedDay: "2026-09-28", span: MONTHS.NOW,
      // Cited by AI counts each question once, however often AI answered it: one question, whose two answers the table
      // under it lists (16 December 2026).
      figures: { clicks: 15, impressions: 400, visits: 35, conversions: 11, scrolled: 30, siteScrolled: 48, clarityVisits: 20, cited: 1 },
      // In August two answers to the same question cited it: one question, counted as the box counts these dates.
      then: { clicks: 10, impressions: 200, visits: 20, conversions: 4, scrolled: 10, siteScrolled: 50, clarityVisits: 10, cited: 1, span: MONTHS.BEFORE },
      // The form Google Analytics shows the page by, for its own chart: the one viewed most.
      analyticsPage: "~1",
      // One question cited it in September. AI answered it four times then, and three of those answers cited it. A row
      // is each assistant's newest (16 December 2026: "latest each"), so ChatGPT's of 12 September is counted, not
      // listed: newest first, with where the page came in each answer's sources.
      citations: {
        questions: 1,
        answers: 4,
        cited: 3,
        rows: [
          { question: QUESTION, engine: "chatgpt", day: "2026-09-20", position: 2 },
          { question: QUESTION, engine: "perplexity", day: "2026-09-10", position: 1 },
        ],
      },
    });
    expect(detail?.stuck).toEqual([
      { kind: "rage", count: 2, share: 10, siteShare: 4 },
      { kind: "dead", count: 0, share: 0, siteShare: 0 },
      { kind: "back", count: 1, share: 5, siteShare: 2 },
      { kind: "excessive", count: 0, share: 0, siteShare: 0 },
      { kind: "errors", count: 0, share: 0, siteShare: 0 },
    ]);
    // Nothing compared with: no figures beside its own.
    expect((await user.query(api.insightsPages.pageDetail, { siteId: holdId, period: "lastMonth", key: "/ai-agency", against: "nothing" }))?.then).toBeNull();
    // A page the website doesn't have.
    expect(await user.query(api.insightsPages.pageDetail, { siteId: holdId, period: "lastMonth", key: "/nowhere", against: "nothing" })).toBeNull();
  });

  test("the same dates last year from a tracked page's days, read only up to Search Console's newest day", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t);
    // Search Console's newest day is two days behind Google Analytics' 30 September, as it usually is.
    await t.run(async (ctx) => {
      const connection = (await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first())!;
      await ctx.db.patch(connection._id, { newestDay: "2026-09-28", property: "sc-domain:ronins.test" });
      const tracked = (await ctx.db.query("searchConsoleTracked").collect()).find((row) => row.key === at("/ai-agency/"))!;
      // A click a day in September 2025, two a day in September 2026, kept up to 28 September.
      const days: number[] = [];
      for (let day = new Date("2025-09-01T00:00:00Z"); day <= new Date("2026-09-28T00:00:00Z"); day.setUTCDate(day.getUTCDate() + 1)) {
        const iso = day.toISOString().slice(0, 10);
        days.push(iso.startsWith("2025-09") ? 1 : iso.startsWith("2026-09") ? 2 : 0);
      }
      await ctx.db.patch(tracked._id, {
        days: { property: "sc-domain:ronins.test", first: "2025-09-01", clicks: packNumbers(days), impressions: packNumbers(days.map((one) => one * 10)), positionSums: packNumbers(days.map((one) => one * 30)) },
        daysFrom: "2025-09-01",
      });
    });
    const user = t.withIdentity({ subject: userId });
    const detail = await user.query(api.insightsPages.pageDetail, { siteId: holdId, period: "lastMonth", key: "/ai-agency", against: "year" });
    // 1 to 28 September each year: 28 clicks then, 56 now, every country's, as the line says.
    expect(detail?.then).toMatchObject({ clicks: 28, clicksNow: 56 });
    // The chart draws the tracked days too, day by day to the 28th, and the same days a year back under them.
    const chart = await user.action(api.insightsPages.pagesDays, { siteId: holdId, period: "lastMonth", keys: ["/ai-agency"], against: "year" });
    expect(chart.searchFrom).toBeNull();
    expect(chart.points[0]).toMatchObject({ day: "2026-09-01", clicks: 2 });
    expect(chart.points[27]).toMatchObject({ day: "2026-09-28", clicks: 2 });
    expect(chart.points[29]).toMatchObject({ day: "2026-09-30", clicks: null });
    expect(chart.against?.[0]).toMatchObject({ day: "2025-09-01", clicks: 1 });
    expect(searchUpTo({ from: "2026-09-01", to: "2026-09-30" }, { from: "2025-09-01", to: "2025-09-30" }, "2026-09-28"))
      .toEqual({ now: { from: "2026-09-01", to: "2026-09-28" }, year: { from: "2025-09-01", to: "2025-09-28" } });
    expect(searchUpTo({ from: "2026-09-01", to: "2026-09-30" }, { from: "2025-09-01", to: "2025-09-30" }, "2026-08-31")).toBeNull();
  });

  test("the same dates last year: visits and conversions only from points wholly inside the dates", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t);
    // September 2025 kept as one month for /ai-agency/, as Google Analytics' history keeps a month past a year.
    await t.run(async (ctx) => {
      const [part] = packList("series", [gaRow("m:2025-09-01", 9)], []);
      await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: "landing", page: "~1", device: "", ...part, lastDay: "2026-09-30", fetchedAt: 1 });
      const [pagePart] = packList("series", [gaRow("m:2025-09-01", 9, { [LEAD]: 3, [CLICK]: 5 })], [LEAD, CLICK]);
      await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: "page", page: "~1", device: "", ...pagePart, lastDay: "2026-09-30", fetchedAt: 1 });
    });
    const user = t.withIdentity({ subject: userId });
    const ask = (period: "lastMonth" | "lastWeek") => user.query(api.insightsPages.pageDetail, { siteId: holdId, period, key: "/ai-agency", against: "year" });
    // With Google Analytics' newest day 30 September 2026, its weeks reach back to 29 September 2025, so September
    // 2025 ends in a week reaching into October. A part of the dates is never shared out: nothing to compare.
    expect((await ask("lastMonth"))?.then).toMatchObject({ visits: null, conversions: null });
    // A week a year back sits inside the month, with no point of its own: nothing to compare, never 0.
    expect((await ask("lastWeek"))?.then).toMatchObject({ visits: null, conversions: null });
    // Two weeks on, the whole of September 2025 is one month kept, and it counts whole.
    await t.run(async (ctx) => {
      const connection = (await ctx.db.query("googleAnalyticsConnections").collect())[0]!;
      await ctx.db.patch(connection._id, { newestDay: "2026-10-12" });
    });
    expect((await ask("lastMonth"))?.then).toMatchObject({ visits: 9, conversions: 3, span: { from: "2025-09-01", to: "2025-09-30" } });
  });

  test("the same dates last year: Cited has nothing to compare with when its questions weren't asked then", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t);
    const user = t.withIdentity({ subject: userId });
    const detail = await user.query(api.insightsPages.pageDetail, { siteId: holdId, period: "lastMonth", key: "/ai-agency", against: "year" });
    expect(detail?.figures.cited).toBe(1);
    // No answer to the questions that cite it was saved in September 2025, so the box says there's nothing to compare.
    expect(detail?.then).toMatchObject({ cited: null, scrolled: null, span: { from: "2025-09-01", to: "2025-09-30" } });
  });

});

describe("a page's chart and searches", () => {
  /** Search Console's kept days of pages and searches, as the collection files them. */
  async function keptDays(t: Harness, holdId: HoldId) {
    await t.run(async (ctx) => {
      const day = (list: "page" | "pair", start: string, keys: string[], clicks: number[], pages?: string[]) => ctx.db.insert("searchConsoleLists", {
        companyWebsiteId: holdId, searchType: "web", list, grain: "DAY", start, part: 0, keys, ...(pages ? { pages } : {}),
        clicks, impressions: clicks.map((one) => one * 10), positionSums: clicks.map((one) => one * 10 * 3), fetchedAt: 1,
      });
      await day("page", "2026-09-21", [at("/ai-agency/"), at("/ai-agency"), at("/")], [2, 1, 5]);
      await day("page", "2026-09-15", ["~1"], [4]);
      await day("pair", "2026-09-21", ["ai agency", "ai agency london", "ronins"], [3, 1, 9], [at("/ai-agency/"), at("/ai-agency"), at("/")]);
      await day("pair", "2026-09-22", ["ai agency"], [2], ["~2"]);
      const [part] = packList("series", [gaRow("2026-09-21", 4), gaRow("2026-09-16", 2)], []);
      await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: "landing", page: "~1", device: "", ...part, lastDay: "2026-09-30", fetchedAt: 1 });
      const [pagePart] = packList("series", [gaRow("2026-09-21", 4, { [LEAD]: 2, [CLICK]: 7 }), gaRow("2026-09-15", 1, { [LEAD]: 1 })], [LEAD, CLICK]);
      await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: "page", page: "~1", device: "", ...pagePart, lastDay: "2026-09-30", fetchedAt: 1 });
      await ctx.db.insert("searchConsolePageWeeks", { companyWebsiteId: holdId, week: "2026-09-21", part: 0, days: 7, pages: ["~1"], clicks: [3], impressions: [30], positionSums: [90], builtAt: 1 });
    });
  }

  test("a day at a time inside the days kept, set against the days before", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t, { clarity: false });
    await keptDays(t, holdId);
    const user = t.withIdentity({ subject: userId });
    const chart = await user.action(api.insightsPages.pagesDays, { siteId: holdId, period: "lastWeek", keys: ["/ai-agency/"], against: "before" });
    expect(chart.grain).toBe("day");
    expect(chart.points.map((point) => point.day)).toEqual(["2026-09-21", "2026-09-22", "2026-09-23", "2026-09-24", "2026-09-25", "2026-09-26", "2026-09-27"]);
    // Conversions are the counted event alone, from the page's series as its own page screen reads it.
    expect(chart.points[0]).toEqual({ day: "2026-09-21", clicks: 3, impressions: 30, visits: 4, conversions: 2 });
    expect(chart.points[1]).toEqual({ day: "2026-09-22", clicks: 0, impressions: 0, visits: 0, conversions: 0 });
    expect(chart.against?.map((point) => point.day)[0]).toBe("2026-09-14");
    expect(chart.against?.[1]).toEqual({ day: "2026-09-15", clicks: 4, impressions: 40, visits: 0, conversions: 1 });
    expect(chart.against?.[2]).toMatchObject({ day: "2026-09-16", visits: 2 });

    // Nothing to compare with.
    expect((await user.action(api.insightsPages.pagesDays, { siteId: holdId, period: "lastWeek", keys: ["/ai-agency"], against: "nothing" })).against).toBeNull();
    // More pages than the chart adds up.
    await expect(user.action(api.insightsPages.pagesDays, { siteId: holdId, period: "lastWeek", keys: ["/a", "/b", "/c", "/d", "/e", "/f"], against: "nothing" })).rejects.toThrow("between one and 5");
  });

  test("this week reaches the newest day any section holds, Search Console's days past its own left blank", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t, { clarity: false });
    await keptDays(t, holdId);
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.patch(connection!._id, { newestDay: "2026-09-28" });
    });
    const chart = await t.withIdentity({ subject: userId }).action(api.insightsPages.pagesDays, { siteId: holdId, period: "thisWeek", keys: ["/ai-agency"], against: "nothing" });
    expect(chart.points.map((point) => [point.day, point.clicks])).toEqual([["2026-09-28", 0], ["2026-09-29", null], ["2026-09-30", null]]);
    expect(chart.points.every((point) => point.visits !== null)).toBe(true);
    // The list and the page name the chart's own days, and hand the Dates menu the same newest day.
    const user = t.withIdentity({ subject: userId });
    const week = { from: "2026-09-28", to: "2026-09-30" };
    expect(await user.query(api.insightsPages.pagesList, listArgs(holdId, { period: "thisWeek" }))).toMatchObject({ span: week, newest: "2026-09-30" });
    expect(await user.query(api.insightsPages.pageDetail, { siteId: holdId, period: "thisWeek", key: "/ai-agency", against: "nothing" })).toMatchObject({ span: week, newest: "2026-09-30" });
  });

  test("last month by the day against August, Search Console's lines from the first day it keeps", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t, { clarity: false });
    await keptDays(t, holdId);
    const chart = await t.withIdentity({ subject: userId }).action(api.insightsPages.pagesDays, { siteId: holdId, period: "lastMonth", keys: ["/ai-agency"], against: "before" });
    // By the day, as Search Console's and Google Analytics' own charts draw Last month, whatever it's compared with.
    expect(chart.grain).toBe("day");
    expect(chart.points).toHaveLength(30);
    expect(chart.against).toHaveLength(31);
    // The 90 days kept begin on 3 July (Anthony, 16 December 2026): every day of August is held, so no hint is needed.
    expect(chart.against?.[0]).toMatchObject({ day: "2026-08-01", clicks: 0 });
    expect(chart.searchFrom).toBeNull();
  });

  test("3 months by the week: past the days kept, a whole week from the weeks Search Console keeps", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t, { clarity: false });
    await keptDays(t, holdId);
    await t.run(async (ctx) => {
      await ctx.db.insert("searchConsolePageWeeks", { companyWebsiteId: holdId, week: "2026-07-20", part: 0, days: 7, pages: ["~1"], clicks: [6], impressions: [60], positionSums: [180], builtAt: 1 });
      // A website held while days were kept 60, its older days not yet fetched again: Google showed it on 27 July, whose
      // lines are gone, so its lines are read from 28 July (`dayLineOf`).
      await ctx.db.insert("searchConsoleDays", { companyWebsiteId: holdId, searchType: "web", day: "2026-07-27", clicks: 1, impressions: 10, ctr: 0.1, position: 3, fetchedAt: 1 });
    });
    const chart = await t.withIdentity({ subject: userId }).action(api.insightsPages.pagesDays, { siteId: holdId, period: "last3Months", keys: ["/ai-agency"], against: "nothing" });
    expect(chart.grain).toBe("week");
    // Monday weeks, the first and last cut to the dates.
    expect(chart.points[0]).toMatchObject({ day: "2026-07-01", lastDay: "2026-07-05" });
    expect(chart.points.at(-1)).toMatchObject({ day: "2026-09-28", lastDay: "2026-09-30" });
    expect(chart.points.find((point) => point.day === "2026-07-20")).toMatchObject({ lastDay: "2026-07-26", clicks: 6, impressions: 60 });
    // A week with days before the lines and no week kept has no clicks; one inside them adds its days.
    expect(chart.points.find((point) => point.day === "2026-07-27")).toMatchObject({ clicks: null });
    expect(chart.points.find((point) => point.day === "2026-09-21")).toMatchObject({ lastDay: "2026-09-27", clicks: 3, visits: 4 });
    expect(chart.points.find((point) => point.day === "2026-09-14")).toMatchObject({ clicks: 4, visits: 2, conversions: 1 });
  });

  test("12 months by the month, Google Analytics' weeks shared by their days", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t, { clarity: false });
    await keptDays(t, holdId);
    const chart = await t.withIdentity({ subject: userId }).action(api.insightsPages.pagesDays, { siteId: holdId, period: "last12Months", keys: ["/ai-agency"], against: "nothing" });
    expect(chart.grain).toBe("month");
    expect(chart.points.map((point) => point.day)).toHaveLength(12);
    expect(chart.points.at(-1)).toMatchObject({ day: "2026-09-01", lastDay: "2026-09-30", clicks: 7, visits: 6, conversions: 3 });
    // July has days before the 90 kept: no clicks for it, rather than a part of the month. August is whole.
    expect(chart.points.at(-3)).toMatchObject({ day: "2026-07-01", clicks: null });
    expect(chart.points.at(-2)).toMatchObject({ day: "2026-08-01", clicks: 0 });
    expect(chart.searchFrom).toBe("2026-08-01");

    // A month still going counts its days to Search Console's newest, and isn't one it lacks.
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.patch(connection!._id, { newestDay: "2026-09-28" });
    });
    const going = await t.withIdentity({ subject: userId }).action(api.insightsPages.pagesDays, { siteId: holdId, period: "last12Months", keys: ["/ai-agency"], against: "nothing" });
    expect(going.points.at(-1)).toMatchObject({ day: "2026-09-01", clicks: 7 });
    // Its 90 days kept now reach back to 1 July, so July is whole.
    expect(going.points.at(-3)).toMatchObject({ day: "2026-07-01", clicks: 0 });
    expect(going.searchFrom).toBe("2026-07-01");
  });

  test("a page's searches over the period's days kept, the most clicks first", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t, { clarity: false });
    await keptDays(t, holdId);
    const user = t.withIdentity({ subject: userId });
    const week = await user.action(api.insightsPages.pageKeywords, { siteId: holdId, period: "lastWeek", key: "/ai-agency" });
    expect(week).toEqual({
      span: { from: "2026-09-21", to: "2026-09-27" },
      rows: [{ keyword: "ai agency", clicks: 5, impressions: 50, position: 3 }, { keyword: "ai agency london", clicks: 1, impressions: 10, position: 3 }],
      cut: null,
    });
    // Six months reach past the 90 days kept: only those are read.
    expect((await user.action(api.insightsPages.pageKeywords, { siteId: holdId, period: "last6Months", key: "/ai-agency" })).span).toEqual({ from: "2026-07-03", to: "2026-09-30" });
  });
});

describe("a page's months (insightsPageMonths.ts)", () => {
  /** Search Console's month of pages and Google Analytics' series for /ai-agency/, as the nightly build files them. */
  async function keptMonths(t: Harness, holdId: HoldId) {
    await t.run(async (ctx) => {
      // Its two forms in September 2026 and its form with the slash in September 2025; the home page beside them.
      const month = (start: string, pages: string[], clicks: number[]) => ctx.db.insert("searchConsolePageMonths", {
        companyWebsiteId: holdId, month: start, part: 0, pages, clicks, impressions: clicks.map((one) => one * 20), positionSums: clicks.map((one) => one * 20 * 4), builtAt: 1,
      });
      await month("2026-09-01", ["~0", "~1", "~2"], [40, 12, 3]);
      await month("2025-09-01", ["~1"], [5]);
      // Google Analytics keeps a year back as months, and the newest days as days.
      const [landing] = packList("series", [gaRow("2026-09-21", 4), gaRow("2026-09-16", 2), gaRow("m:2025-09-01", 41)], []);
      await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: "landing", page: "~1", device: "", ...landing, lastDay: "2026-09-30", fetchedAt: 1 });
      const [viewed] = packList("series", [gaRow("2026-09-21", 4, { [LEAD]: 2, [CLICK]: 7 }), gaRow("m:2025-09-01", 30, { [LEAD]: 2 })], [LEAD, CLICK]);
      await ctx.db.insert("googleAnalyticsPageSeries", { companyWebsiteId: holdId, list: "page", page: "~1", device: "", ...viewed, lastDay: "2026-09-30", fetchedAt: 1 });
    });
  }

  test("16 whole months to the last, both forms of the page added up, a month not kept left empty", async () => {
    const t = harness();
    const { holdId, userId } = await seed(t, { clarity: false });
    await keptMonths(t, holdId);
    const months = await t.withIdentity({ subject: userId }).action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency" });
    // On 1 October every section's newest day is 30 September: September is whole, so it's the last bar.
    expect(months.now).toBe("2026-09");
    expect(months.year).toBe("2025-09");
    // September's last day is the newest held, so no month is still going.
    expect(months.soFar).toBeNull();
    expect(months.months.map((one) => one.month)).toEqual([
      "2025-06", "2025-07", "2025-08", "2025-09", "2025-10", "2025-11", "2025-12", "2026-01",
      "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09",
    ]);
    const of = (month: string) => months.months.find((one) => one.month === month);
    expect(of("2026-09")).toEqual({ month: "2026-09", clicks: 15, impressions: 300, visits: 6, conversions: 2, searchMissing: null, analyticsMissing: null });
    expect(of("2025-09")).toEqual({ month: "2025-09", clicks: 5, impressions: 100, visits: 41, conversions: 2, searchMissing: null, analyticsMissing: null });
    // August 2026: Search Console hasn't kept it, so no clicks rather than none. Google Analytics holds those days and
    // the page had no visits then.
    expect(of("2026-08")).toEqual({ month: "2026-08", clicks: null, impressions: null, visits: 0, conversions: 0, searchMissing: "notKept", analyticsMissing: null });

    // Google Analytics' nightly short of September's last day (Search Console's reaching it): September isn't whole in
    // Google Analytics, so no visits are drawn for it rather than part of a month as the whole.
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("googleAnalyticsConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.patch(connection!._id, { newestDay: "2026-09-28" });
    });
    const short = await t.withIdentity({ subject: userId }).action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency" });
    expect(short.months.at(-1)).toMatchObject({ month: "2026-09", clicks: 15, visits: null, conversions: null, analyticsMissing: "notIn" });
    expect(short.months.at(-2)).toMatchObject({ month: "2026-08", visits: 0, analyticsMissing: null });
    // Needing connecting again, nothing more comes in: the month says so rather than "yet".
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("googleAnalyticsConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.patch(connection!._id, { status: "NEEDS_RECONNECT" });
    });
    const stopped = await t.withIdentity({ subject: userId }).action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency" });
    expect(stopped.months.at(-1)).toMatchObject({ month: "2026-09", visits: null, analyticsMissing: "connectAgain" });
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("googleAnalyticsConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.patch(connection!._id, { newestDay: "2026-09-30", status: "CONNECTED" });
    });

    // Before Search Console's newest day is four days past September, September isn't asked of Google yet: it's settling.
    await t.run(async (ctx) => {
      const september = await ctx.db.query("searchConsolePageMonths").withIndex("by_hold_month", (q) => q.eq("companyWebsiteId", holdId).eq("month", "2026-09-01")).first();
      await ctx.db.delete(september!._id);
    });
    const settling = await t.withIdentity({ subject: userId }).action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency" });
    expect(settling.months.at(-1)).toMatchObject({ month: "2026-09", clicks: null, visits: 6, searchMissing: "settling" });
    // Only the last whole month is on its way: August, ended long enough ago, simply isn't kept.
    expect(settling.months.at(-2)).toMatchObject({ month: "2026-08", searchMissing: "notKept" });

    // Search Console connected with no day held yet: nothing is on its way, so no month says it is.
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.patch(connection!._id, { newestDay: undefined });
    });
    const empty = await t.withIdentity({ subject: userId }).action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency" });
    expect(empty.months.filter((one) => one.searchMissing === "settling")).toEqual([]);

    // Search Console needing connecting again: the nightly can't ask for any month, so none is said to come in overnight.
    await t.run(async (ctx) => {
      const connection = await ctx.db.query("searchConsoleConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.patch(connection!._id, { newestDay: "2026-10-15", status: "NEEDS_RECONNECT" });
    });
    const again = await t.withIdentity({ subject: userId }).action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency" });
    expect(again.months.at(-1)).toMatchObject({ month: "2026-09", searchMissing: "connectAgain" });
  });

  test("the month still going comes after the whole months, with the page's boxes on This month as its figures", async () => {
    useFixedDay("2026-10-16");
    const t = harness();
    const { holdId, userId } = await seed(t, { clarity: false });
    await keptMonths(t, holdId);
    await t.run(async (ctx) => {
      for (const table of ["searchConsoleConnections", "googleAnalyticsConnections"] as const) {
        const connection = await ctx.db.query(table).withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
        await ctx.db.patch(connection!._id, { newestDay: "2026-10-14" });
      }
    });
    const user = t.withIdentity({ subject: userId });
    const months = await user.action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency" });
    // September is still the last whole month, set against September 2025; October so far comes after it.
    expect(months.now).toBe("2026-09");
    expect(months.months.at(-1)?.month).toBe("2026-09");
    const boxes = await user.query(api.insightsPages.pageDetail, { siteId: holdId, period: "thisMonth", key: "/ai-agency", against: "nothing" });
    const { clicks, impressions, visits, conversions } = boxes!.figures;
    expect(months.soFar).toEqual({ month: "2026-10", to: "2026-10-14", clicks, impressions, visits, conversions });
  });

  test("a month Google doesn't hold all of says so, and a section switched off gives nothing", async () => {
    // Mid-October: Google's 16 months begin in mid-June 2025, so June isn't whole in Search Console.
    useFixedDay("2026-10-16");
    const t = harness();
    const { holdId, userId, strangerId } = await seed(t, { clarity: false });
    await keptMonths(t, holdId);
    const user = t.withIdentity({ subject: userId });
    const months = await user.action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency/" });
    expect(months.months[0]).toMatchObject({ month: "2025-06", clicks: null, searchMissing: "tooOld" });
    expect(months.months[1]).toMatchObject({ month: "2025-07", searchMissing: "notKept" });

    await t.run(async (ctx) => {
      const connection = await ctx.db.query("googleAnalyticsConnections").withIndex("by_hold", (q) => q.eq("companyWebsiteId", holdId)).first();
      await ctx.db.delete(connection!._id);
    });
    const without = await user.action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency" });
    expect(without.months.find((one) => one.month === "2025-09")).toMatchObject({ clicks: 5, visits: null, conversions: null });
    // A stranger's company is refused, as every read of a page is.
    await expect(t.withIdentity({ subject: strangerId }).action(api.insightsPageMonths.pageMonths, { siteId: holdId, key: "/ai-agency" })).rejects.toThrow("not one your company holds");
  });
});
