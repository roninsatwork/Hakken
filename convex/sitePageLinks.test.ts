import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { LINK_WAITS_MOST } from "./sitePageLinks";
import { readPage } from "./topicAdviceRun";
import { finishScheduledInOrder } from "../src/test/finishScheduled";
import { useFixedDay } from "../src/test/realTime";

/**
 * A website's pages read for the links in their words, and what's kept of them (internal-links-build-plan-2026-12-19.md,
 * phase 1). The page reader is stubbed: it saves what WORDS says a page links to, so nothing here is bought.
 */
const insights = vi.hoisted(() => ({ on: true }));
vi.mock("./topicResults", async (original) => ({ ...(await original<typeof import("./topicResults")>()), insightsOn: async () => insights.on }));
vi.mock("./topicAdviceRun", async (original) => ({ ...(await original<typeof import("./topicAdviceRun")>()), readPage: vi.fn() }));
const reader = vi.mocked(readPage);

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const HOST = "www.ronins.example";
const WORDS: Record<string, Array<[string, string]>> = {
  "/": [["/services/", "What we do"], ["/blog/", "Read more"]],
  "/services/": [["/apps/", "mobile apps"]],
  "/blog/": [["/apps/", "apps"], ["/old-services/", "our services"]],
  "/apps/": [["/", "Home"]],
  "/contact/": [],
};
const readOf = (url: string, month: string) => {
  const path = new URL(url).pathname;
  return { url, landedUrl: url, host: "ronins.example", month, status: "READ" as const, words: 400, headings: [], links: (WORDS[path] ?? []).map(([to, words]) => ({ to: `https://${HOST}${to}`, words })), figures: 0, author: false, dates: [], updated: [], faq: false, text: "words" };
};

beforeEach(() => {
  useFixedDay("2026-12-19");
  vi.stubEnv("FIRECRAWL_API_KEY", "test");
  insights.on = true;
  reader.mockReset();
  reader.mockImplementation(async (ctx, url, month) => {
    await ctx.runMutation(internal.topicPages.savePageReadInternal, { read: readOf(url, month) });
    return "READ";
  });
});
afterEach(() => void vi.useRealTimers());

type Audit = { depth?: number; inbound?: number; statusCode?: number; redirectTo?: string };
const AUDIT: Record<string, Audit> = {
  "/": { depth: 0, inbound: 5 }, "/services/": { depth: 1, inbound: 6 }, "/blog/": { depth: 1, inbound: 6 }, "/apps/": { depth: 2, inbound: 2 }, "/contact/": { depth: 1, inbound: 6 },
  "/old-services/": { statusCode: 301, redirectTo: `https://${HOST}/services/` },
};

async function website(t: Harness, { sitemap = ["/", "/services/", "/blog/", "/apps/", "/contact/", "/lost/", "/old-services/"], maxPages = 1_000, relationship = "OWNED" as "OWNED" | "TRACKED" } = {}) {
  return await t.run(async (ctx) => {
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: Date.now() });
    const websiteId = await ctx.db.insert("websites", { host: HOST, displayHost: HOST, firstSeenAt: Date.now() });
    await ctx.db.insert("companyWebsites", { companyId, websiteId, relationship, locationCode: 2826, createdAt: Date.now() });
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: "site_crawl", family: "On-Page", mode: "QUEUED", websiteId, companyId, taskArgsJson: "{}", status: "READY",
      tag: "crawl", attempts: 0, costUsd: 0.15, sandbox: false, submittedAt: Date.now(), taskId: "task-1",
    } as never);
    await ctx.db.insert("siteCrawls", { websiteId, pullId, day: "2026-12-02", pagesCrawled: 6, maxPages, issues: [], createdAt: Date.now() });
    for (const [page, row] of Object.entries(AUDIT)) {
      await ctx.db.insert("siteCrawlPages", { websiteId, pullId, day: "2026-12-02", url: `https://${HOST}${page}`, page, problems: [], statusCode: row.statusCode ?? 200, ...(row.depth === undefined ? {} : { clickDepth: row.depth }), inboundLinks: row.inbound ?? 1, ...(row.redirectTo ? { redirectTo: row.redirectTo } : {}) });
    }
    await ctx.db.insert("siteCrawlPageHistory", { websiteId, pullId, day: "2026-12-02", page: "/apps/", errors: 0, warnings: 1, notices: 0 });
    if (sitemap.length > 0) {
      await ctx.db.insert("siteSitemaps", { websiteId, source: "ROBOTS", files: [{ url: "sitemap.xml", pages: sitemap.length }], pages: sitemap.length, cut: false, day: "2026-12-01", readAt: 7 });
      await ctx.db.insert("siteSitemapParts", { websiteId, readAt: 7, pages: sitemap, files: ["sitemap.xml"], fileOf: sitemap.map(() => 0), lastmods: sitemap.map(() => null) });
    }
    return websiteId;
  });
}
const kept = async (t: Harness, websiteId: Id<"websites">) => {
  const held = await t.run(async (ctx) => {
    const run = await ctx.db.query("siteLinkRuns").withIndex("by_website", (q) => q.eq("websiteId", websiteId)).first();
    const every = await ctx.db.query("sitePageLinks").collect();
    const onScreen = (row: { websiteId: Id<"websites">; builtAt: number }) => row.websiteId === websiteId && row.builtAt === run?.shown?.builtAt;
    return { run, rows: every.filter(onScreen), every: every.length, linkers: (await ctx.db.query("sitePageLinkers").collect()).filter(onScreen) };
  });
  return { ...held, rows: new Map(held.rows.map((row) => [row.page, row])) };
};

describe("a website's links read and kept", () => {
  test("the sitemap's working pages are read once, and each page's links, place and way from home are kept", async () => {
    const t = harness();
    const websiteId = await website(t);
    // Read already this month for a topic, without the www: not read again.
    await t.mutation(internal.topicPages.savePageReadInternal, { read: { ...readOf(`https://${HOST}/blog/`, "2026-12"), url: "https://ronins.example/blog/" } });
    expect(await t.mutation(internal.sitePageLinks.start, { websiteId })).toEqual({ started: true });
    await finishScheduledInOrder(t);

    const { run, rows, linkers } = await kept(t, websiteId);
    expect(reader.mock.calls.map(([, url]) => new URL(url).pathname).sort()).toEqual(["/", "/apps/", "/contact/", "/lost/", "/services/"]);
    expect(run).toMatchObject({ status: "DONE", month: "2026-12", shown: { day: "2026-12-19", pages: 6, read: 6, fromSitemap: true, auditDay: "2026-12-02", auditWhole: true, leftOut: 0, typicalDepth: 1 } });
    // An address that moved isn't a page, but a link to it counts for where it lands.
    expect([...rows.keys()].sort()).toEqual(["/", "/apps/", "/blog/", "/contact/", "/lost/", "/services/"]);
    expect(rows.get("/apps/")).toMatchObject({ links: 2, rank: 1, depth: 2, clicks: [2, 1, 0, 0], via: "/services/" });
    expect(linkers.find((row) => row.page === "/services/")?.from).toEqual([{ page: "/", words: "What we do" }, { page: "/blog/", words: "our services" }]);
    expect(rows.get("/contact/")).toMatchObject({ links: 0, noLinks: "MENU" });
    expect(rows.get("/lost/")).toMatchObject({ links: 0, noLinks: "NONE", depth: null });
    expect(rows.get("/lost/")?.via).toBeUndefined();
    // That audit's line for the page has its place too, for a chart over time.
    expect(await t.run(async (ctx) => (await ctx.db.query("siteCrawlPageHistory").first())!)).toMatchObject({ page: "/apps/", centralityRank: 1, contentLinks: 2, warnings: 1 });
  });

  test("a second run takes the first's place in one step, and the first is cleared", async () => {
    const t = harness();
    const websiteId = await website(t);
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    await finishScheduledInOrder(t);
    const first = (await kept(t, websiteId)).run!.shown!.builtAt;
    vi.setSystemTime(Date.now() + 60_000);
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    expect((await kept(t, websiteId)).run).toMatchObject({ status: "RUNNING", shown: { builtAt: first } });
    await finishScheduledInOrder(t);
    const after = await kept(t, websiteId);
    expect(after.run!.shown!.builtAt).toBeGreaterThan(first);
    expect(after.every).toBe(6);
    // Every page was held from the first run, so none was bought twice in a month.
    expect(reader).toHaveBeenCalledTimes(6);
  });

  test("nobody's competitor is read, nor a website whose company has Insights off", async () => {
    const t = harness();
    expect((await t.mutation(internal.sitePageLinks.start, { websiteId: await website(t, { relationship: "TRACKED" }) })).started).toBe(false);
    insights.on = false;
    expect((await t.mutation(internal.sitePageLinks.start, { websiteId: await website(t) })).started).toBe(false);
    expect(reader).not.toHaveBeenCalled();
  });

  test("a run already reading a website is left to finish", async () => {
    const t = harness();
    const websiteId = await website(t);
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    expect((await t.mutation(internal.sitePageLinks.start, { websiteId })).started).toBe(false);
    await finishScheduledInOrder(t);
  });

  test("a page reader that stays busy is waited for, then the pages read are what's shown", async () => {
    const t = harness();
    const websiteId = await website(t);
    reader.mockImplementation(async (ctx, url, month) => {
      if (url.endsWith("/apps/")) return "STOPPED";
      await ctx.runMutation(internal.topicPages.savePageReadInternal, { read: readOf(url, month) });
      return "READ";
    });
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    await finishScheduledInOrder(t);
    const { run, rows } = await kept(t, websiteId);
    expect(reader.mock.calls.filter(([, url]) => url.endsWith("/apps/"))).toHaveLength(LINK_WAITS_MOST + 1);
    expect(run).toMatchObject({ status: "DONE" });
    expect(run!.shown!.read).toBeLessThan(run!.shown!.pages);
    // Pages not read may hold the link, so nothing is called unlinked.
    expect([...rows.values()].filter((row) => row.noLinks === "MENU")).toEqual([]);
  });

  test("a step that stops without a word is picked up again by its watch", async () => {
    const t = harness();
    const websiteId = await website(t);
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    const startedAt = (await kept(t, websiteId)).run!.startedAt;
    // The step began, and nothing after it ever ran.
    const state = await t.mutation(internal.sitePageLinks.beginStep, { websiteId, startedAt });
    expect(state).toMatchObject({ host: "ronins.example", sitemapReadAt: 7, audit: { whole: true } });
    await finishScheduledInOrder(t);
    expect((await kept(t, websiteId)).run).toMatchObject({ status: "DONE" });
  });

  test("with no sitemap the audit's working pages are read, and an audit that stopped early calls nothing unlinked", async () => {
    const t = harness();
    const websiteId = await website(t, { sitemap: [] });
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    await finishScheduledInOrder(t);
    const none = await kept(t, websiteId);
    expect(none.run!.shown).toMatchObject({ fromSitemap: false, pages: 5 });

    const cut = await website(t, { maxPages: 6 });
    await t.mutation(internal.sitePageLinks.start, { websiteId: cut });
    await finishScheduledInOrder(t);
    const stopped = await kept(t, cut);
    expect(stopped.run!.shown).toMatchObject({ auditWhole: false });
    expect(stopped.rows.get("/lost/")).toMatchObject({ noLinks: "UNKNOWN" });
  });

  test("pages that never answer are asked for twice and then left, however slow they are, and what's read is on the books", async () => {
    const t = harness();
    const websiteId = await website(t);
    // Each takes most of a step to give up, so a step never gets far past it: the list still moves on.
    reader.mockImplementation(async (ctx, url, month) => {
      if (url.endsWith("/services/") || url.endsWith("/blog/")) {
        // The timers move with the clock: moving the clock alone left the run's own to catch up a millisecond at a time.
        vi.advanceTimersByTime(7 * 60_000);
        return "NOT_YET";
      }
      await ctx.runMutation(internal.topicPages.savePageReadInternal, { read: readOf(url, month) });
      return "READ";
    });
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    await finishScheduledInOrder(t);
    const { run } = await kept(t, websiteId);
    expect(run).toMatchObject({ status: "DONE", shown: { pages: 6, read: 4 } });
    for (const page of ["/services/", "/blog/"]) expect(reader.mock.calls.filter(([, url]) => url.endsWith(page))).toHaveLength(2);
    const spent = await t.run(async (ctx) => await ctx.db.query("agentTransactions").collect());
    expect(spent.every((row) => row.providerKey === "firecrawl")).toBe(true);
    expect(spent.reduce((sum, row) => sum + row.costUsd, 0)).toBeCloseTo(4 * 0.001);
  });

  test("a page the audit never reached that's gone isn't counted, and one that moved counts where it lands", async () => {
    const t = harness();
    const websiteId = await website(t, { sitemap: ["/", "/services/", "/blog/", "/apps/", "/contact/", "/gone/", "/moved/"], maxPages: 6 });
    reader.mockImplementation(async (ctx, url, month) => {
      const path = new URL(url).pathname;
      const read = readOf(url, month);
      await ctx.runMutation(internal.topicPages.savePageReadInternal, {
        read: path === "/gone/" ? { ...read, status: "FAILED" as const, why: "The page answered 404.", links: [] }
          : path === "/moved/" ? { ...read, landedUrl: `https://${HOST}/contact/` }
            : path === "/apps/" ? { ...read, links: [{ to: `https://${HOST}/moved/`, words: "Talk to us" }] } : read,
      });
      return path === "/gone/" ? "FAILED" : "READ";
    });
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    await finishScheduledInOrder(t);
    const { run, rows } = await kept(t, websiteId);
    expect([...rows.keys()].sort()).toEqual(["/", "/apps/", "/blog/", "/contact/", "/services/"]);
    expect(run!.shown).toMatchObject({ pages: 5, read: 5, leftOut: 0 });
    expect(rows.get("/contact/")).toMatchObject({ links: 1 });
  });

  test("an error is tried again after a wait, and nothing more is bought once Insights is switched off", async () => {
    const t = harness();
    const websiteId = await website(t);
    let broken = true;
    reader.mockImplementation(async (ctx, url, month) => {
      if (broken) {
        broken = false;
        throw new Error("The line dropped.");
      }
      await ctx.runMutation(internal.topicPages.savePageReadInternal, { read: readOf(url, month) });
      return "READ";
    });
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    await finishScheduledInOrder(t);
    expect((await kept(t, websiteId)).run).toMatchObject({ status: "DONE", shown: { read: 6 } });

    const later = await website(t);
    await t.mutation(internal.sitePageLinks.start, { websiteId: later });
    insights.on = false;
    reader.mockClear();
    await finishScheduledInOrder(t);
    expect(reader).not.toHaveBeenCalled();
    expect((await kept(t, later)).run).toMatchObject({ status: "FAILED" });
  });

  test("a website with no pages that can be read says why, and shows nothing", async () => {
    const t = harness();
    const websiteId = await website(t);
    reader.mockResolvedValue("NOT_YET");
    await t.mutation(internal.sitePageLinks.start, { websiteId });
    await finishScheduledInOrder(t);
    expect((await kept(t, websiteId)).run).toMatchObject({ status: "FAILED", why: "None of its pages could be read." });
  });
});
