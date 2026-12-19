import { v, type Infer, type ObjectType } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { turnedAwayOf } from "./siteCrawl";
import { ownedHoldsOf, pagesStampOf, sitemapReadingOf } from "./sitemaps";
import { insightsOn } from "./topicResults";
import { ukDay } from "./utils/calendarPeriods";
import { chargedAgent } from "./modelSpend";
import { monthOfDay } from "./searchConsoleKeywordBooks";
import { MAP_READS_AT_ONCE } from "./topicPages";
import { pageReadCostUsd } from "./utils/autoSetupAgent";
import { NO_LINK_REASONS } from "./utils/harmonicCentrality";
import { bareHost } from "./utils/topicMapBatches";

/**
 * Which page of a website links to which, and how easy each is to get to: the monthly run's state and what it saves
 * (internal-links-build-plan-2026-12-19.md, phase 1). The run itself is `sitePageLinksRun.ts`, as reading a page needs Node.
 *
 * It starts after each site audit, for a company's own websites, where the company has Insights on (Anthony, 19 December
 * 2026). The figures on screen change in one step when a run finishes, so nobody sees half of one.
 */

/** The most pages of one website read for their words in a month, as the sitemap lists them (the plan's "Every limit"). */
export const LINK_PAGES_MOST = 5_000;
/** Rows saved or cleared a change. */
export const LINK_ROWS_PER_WRITE = 100;
/** How long after a step began it's taken for lost: past the ten minutes any step can live. */
export const LINK_WATCH_MS = 12 * 60 * 1000;
/** How long a run waits for a page reader that's turning everything away. */
export const LINK_WAIT_MS = 15 * 60 * 1000;
/** Waits and lost steps a run gets before it finishes with the pages it has. */
export const LINK_WAITS_MOST = 4;
/** Audited pages read a query. */
const CRAWL_PAGES_READ = 500;
/** What an audit reads at most when it doesn't say (`max_crawl_pages`). */
const AUDIT_READS = 1_000;

type Reader = { db: QueryCtx["db"] };

/** The run's row for a website, or null before its first. */
export async function linkRunOf(ctx: Reader, websiteId: Id<"websites">): Promise<Doc<"siteLinkRuns"> | null> {
  return await ctx.db.query("siteLinkRuns").withIndex("by_website", (q) => q.eq("websiteId", websiteId)).first();
}

/** Whether any company owns this website and has Insights on: who its pages are read for. */
async function wanted(ctx: Reader, websiteId: Id<"websites">): Promise<boolean> {
  for (const hold of await ownedHoldsOf(ctx, websiteId)) if (await insightsOn(ctx, hold.companyId)) return true;
  return false;
}

/**
 * Books the next step, and a watch over it: a step can be lost before it begins as well as while it runs. `stepAt` is the
 * run's mark now, which the step moves on as it begins, so a watch that finds it unmoved knows the step never did.
 */
async function book(ctx: MutationCtx, { websiteId, startedAt, stepAt }: { websiteId: Id<"websites">; startedAt: number; stepAt: number }, delay: number) {
  await ctx.scheduler.runAfter(delay, internal.sitePageLinksRun.step, { websiteId, startedAt });
  await ctx.scheduler.runAfter(delay + LINK_WATCH_MS, internal.sitePageLinks.watch, { websiteId, startedAt, stepAt });
}

/**
 * Start a month's reading, after a site audit or by hand. A run still alive is left to finish, and a website nobody has
 * Insights on for isn't read. Says whether it started and why not.
 */
export const start = internalMutation({
  args: { websiteId: v.id("websites") },
  returns: v.object({ started: v.boolean(), why: v.optional(v.string()) }),
  handler: async (ctx, args) => {
    if (!(await wanted(ctx, args.websiteId))) return { started: false, why: "No company that owns this website has Insights on." };
    const held = await linkRunOf(ctx, args.websiteId);
    const now = Date.now();
    if (held?.status === "RUNNING" && now - held.stepAt < LINK_WATCH_MS + LINK_WAIT_MS) return { started: false, why: "A run is already reading this website." };
    const run = { month: monthOfDay(ukDay(now)), startedAt: now, status: "RUNNING" as const, why: undefined, stepAt: now, waits: 0, at: 0, missed: 0, again: false };
    if (held) await ctx.db.patch(held._id, run);
    else await ctx.db.insert("siteLinkRuns", { websiteId: args.websiteId, ...run });
    await book(ctx, { websiteId: args.websiteId, startedAt: now, stepAt: now }, 0);
    return { started: true };
  },
});

const stateValidator = v.union(v.null(), v.object({
  month: v.string(),
  host: v.string(),
  waits: v.number(),
  at: v.number(),
  missed: v.number(),
  again: v.boolean(),
  /** The sitemap reading its pages carry, or null with none. */
  sitemapReadAt: v.union(v.number(), v.null()),
  audit: v.union(v.null(), v.object({ pullId: v.id("seoDataPulls"), day: v.string(), whole: v.boolean() })),
}));

export type LinkRunState = Infer<typeof stateValidator>;

/**
 * A step begins: it marks the run alive, books a watch for after the longest a step can live and says what it works from.
 * Null when the run has ended or another has taken its place.
 */
export const beginStep = internalMutation({
  args: { websiteId: v.id("websites"), startedAt: v.number() },
  returns: stateValidator,
  handler: async (ctx, args) => {
    const run = await linkRunOf(ctx, args.websiteId);
    if (!run || run.status !== "RUNNING" || run.startedAt !== args.startedAt) return null;
    const website = await ctx.db.get(args.websiteId);
    if (!website) return null;
    // The website given up, or Insights switched off, since it started: nothing more is bought.
    if (!(await wanted(ctx, args.websiteId))) {
      await ctx.db.patch(run._id, { status: "FAILED", why: "No company that owns this website has Insights on." });
      return null;
    }
    // Always past the step before, so a watch can tell one step from the next.
    const stepAt = Math.max(Date.now(), run.stepAt + 1);
    await ctx.db.patch(run._id, { stepAt });
    await ctx.scheduler.runAfter(LINK_WATCH_MS, internal.sitePageLinks.watch, { websiteId: args.websiteId, startedAt: args.startedAt, stepAt });
    const sitemap = await sitemapReadingOf(ctx, args.websiteId);
    const crawl = await ctx.db.query("siteCrawls").withIndex("by_site_day", (q) => q.eq("websiteId", args.websiteId)).order("desc").first();
    const readEnough = crawl !== null && turnedAwayOf(crawl) === null;
    return {
      month: run.month,
      host: bareHost(website.host),
      waits: run.waits,
      at: run.at ?? 0,
      missed: run.missed ?? 0,
      again: run.again === true,
      sitemapReadAt: sitemap && sitemap.pages > 0 ? pagesStampOf(sitemap) : null,
      audit: crawl ? { pullId: crawl.pullId, day: crawl.day, whole: readEnough && crawl.detailCut !== true && crawl.pagesCrawled < (crawl.maxPages ?? AUDIT_READS) } : null,
    };
  },
});

/** A step that was lost, or ended in an error. The run carries on from where it had got to, a few times at most. */
async function carryOn(ctx: MutationCtx, run: Doc<"siteLinkRuns">, why: string, delay: number): Promise<null> {
  if (run.waits >= LINK_WAITS_MOST) {
    await ctx.db.patch(run._id, { status: "FAILED", why });
    return null;
  }
  const stepAt = run.stepAt + 1 + delay;
  await ctx.db.patch(run._id, { waits: run.waits + 1, stepAt });
  await book(ctx, { websiteId: run.websiteId, startedAt: run.startedAt, stepAt }, delay);
  return null;
}

export const watch = internalMutation({
  args: { websiteId: v.id("websites"), startedAt: v.number(), stepAt: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const run = await linkRunOf(ctx, args.websiteId);
    if (!run || run.status !== "RUNNING" || run.startedAt !== args.startedAt || run.stepAt !== args.stepAt) return null;
    return await carryOn(ctx, run, "Its steps kept stopping before they finished.", 0);
  },
});

/** A step ended in an error: it's tried again after a wait, as most faults pass. */
export const stumble = internalMutation({
  args: { websiteId: v.id("websites"), startedAt: v.number(), why: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const run = await linkRunOf(ctx, args.websiteId);
    if (!run || run.status !== "RUNNING" || run.startedAt !== args.startedAt) return null;
    return await carryOn(ctx, run, args.why, LINK_WAIT_MS);
  },
});

/**
 * Hand on to the next step: at once with pages left to read, or after a wait for a busy page reader. `at` is how far down
 * the list the run has got, which only ever moves on, so a page that never answers can't hold it up or be bought for ever.
 */
export const handOn = internalMutation({
  args: { websiteId: v.id("websites"), startedAt: v.number(), busy: v.boolean(), at: v.number(), missed: v.number(), again: v.boolean() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const run = await linkRunOf(ctx, args.websiteId);
    if (!run || run.status !== "RUNNING" || run.startedAt !== args.startedAt) return null;
    // Moved on from this step, so its own watch leaves the run alone while it waits.
    const delay = args.busy ? LINK_WAIT_MS : 0;
    const stepAt = run.stepAt + 1 + delay;
    const { at, missed, again } = args;
    // Waits are counted afresh once it gets somewhere: five busy spells in a long run aren't a reader that never answers.
    const moved = at > (run.at ?? 0) || again !== (run.again === true);
    await ctx.db.patch(run._id, { stepAt, at, missed, again, waits: (moved ? 0 : run.waits) + (args.busy ? 1 : 0) });
    await book(ctx, { websiteId: args.websiteId, startedAt: args.startedAt, stepAt }, delay);
    return null;
  },
});

/** What a step's page reads cost, on the books of the agent whose work they are, for the company they were read for. */
export const recordReads = internalMutation({
  args: { websiteId: v.id("websites"), pages: v.number() },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.pages <= 0) return null;
    const website = await ctx.db.get(args.websiteId);
    const holds = await ownedHoldsOf(ctx, args.websiteId);
    const on = await Promise.all(holds.map(async (hold) => ((await insightsOn(ctx, hold.companyId)) ? hold.companyId : null)));
    const companyId = on.find((id) => id !== null);
    await ctx.db.insert("agentTransactions", {
      agentId: await chargedAgent(ctx, { systemKey: "INSIGHTS_TECHNICAL" }), ...(companyId ? { companyId } : {}),
      actionContext: `Read ${args.pages} pages of ${website?.displayHost ?? "a website"} for their links`, modelUsed: "firecrawl", providerKey: "firecrawl",
      inputTokens: 0, outputTokens: 0, costUsd: args.pages * pageReadCostUsd(), status: "SUCCESS", createdAt: Date.now(),
    });
    return null;
  },
});

/**
 * Of some addresses the site audit didn't reach, those this month's read found gone or sent on to another website, and
 * where the rest landed. A page the reader itself couldn't open says nothing, so it stays on the list.
 */
export const landingsOf = internalQuery({
  args: { urls: v.array(v.string()), month: v.string() },
  returns: v.array(v.object({ url: v.string(), gone: v.boolean(), landedUrl: v.string() })),
  handler: async (ctx, args) => {
    const rows = [];
    for (const url of args.urls.slice(0, MAP_READS_AT_ONCE)) {
      const row = await ctx.db.query("topicPageReads").withIndex("by_url_month", (q) => q.eq("url", url).eq("month", args.month)).first();
      if (row) rows.push({ url, landedUrl: row.landedUrl, gone: row.status === "FAILED" && /^(The page answered|It sends people on|It landed)/.test(row.why ?? "") });
    }
    return rows;
  },
});

/** A run that can't go on. The last finished run's figures stay on screen. */
export const fail = internalMutation({
  args: { websiteId: v.id("websites"), startedAt: v.number(), why: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const run = await linkRunOf(ctx, args.websiteId);
    if (run && run.status === "RUNNING" && run.startedAt === args.startedAt) await ctx.db.patch(run._id, { status: "FAILED", why: args.why });
    return null;
  },
});

/** One batch of an audit's pages: what the run needs of each. */
export const auditedPagesPage = internalQuery({
  args: { pullId: v.id("seoDataPulls"), cursor: v.union(v.string(), v.null()) },
  returns: v.object({
    rows: v.array(v.object({ url: v.string(), page: v.string(), statusCode: v.union(v.number(), v.null()), depth: v.union(v.number(), v.null()), inbound: v.number(), redirectTo: v.union(v.string(), v.null()) })),
    cursor: v.string(),
    isDone: v.boolean(),
  }),
  handler: async (ctx, args) => {
    const result = await ctx.db.query("siteCrawlPages").withIndex("by_pull", (q) => q.eq("pullId", args.pullId)).paginate({ cursor: args.cursor, numItems: CRAWL_PAGES_READ });
    return {
      // Never a file it opened, such as a PDF: those aren't pages.
      rows: result.page.filter((row) => row.statusCode !== 200 || !row.resourceType || row.resourceType === "html").map((row) => ({ url: row.url, page: row.page, statusCode: row.statusCode ?? null, depth: row.clickDepth ?? null, inbound: row.inboundLinks ?? 0, redirectTo: row.redirectTo ?? null })),
      cursor: result.continueCursor,
      isDone: result.isDone,
    };
  },
});

export const noLinksValidator = v.union(...NO_LINK_REASONS.map((reason) => v.literal(reason)));
const rowValidator = v.object({
  page: v.string(), read: v.boolean(), depth: v.union(v.number(), v.null()), links: v.number(), rank: v.number(), clicks: v.array(v.number()), menuOnly: v.number(),
  noLinks: v.optional(noLinksValidator), via: v.optional(v.string()), from: v.array(v.object({ page: v.string(), words: v.string() })),
});
const saveArgs = { websiteId: v.id("websites"), startedAt: v.number(), builtAt: v.number(), auditDay: v.union(v.string(), v.null()), rows: v.array(rowValidator) };

/** A batch of a finished run's pages, not on screen until `finish` switches to them. */
export const saveRows = internalMutation({
  args: saveArgs,
  returns: v.null(),
  handler: async (ctx, args) => await saveBatch(ctx, args),
});

async function saveBatch(ctx: MutationCtx, { websiteId, startedAt, builtAt, auditDay, rows }: ObjectType<typeof saveArgs>): Promise<null> {
  const run = await linkRunOf(ctx, websiteId);
  if (!run || run.startedAt !== startedAt) return null;
  for (const { from, ...row } of rows) {
    await ctx.db.insert("sitePageLinks", { websiteId, builtAt, ...row });
    if (from.length > 0) await ctx.db.insert("sitePageLinkers", { websiteId, builtAt, page: row.page, from });
    if (auditDay === null) continue;
    // The audit may have written the page's closing slash the other way.
    const bare = row.page.replace(/\/+$/, "");
    const forms = row.page === "/" ? ["/"] : [row.page, row.page.endsWith("/") ? bare : `${bare}/`];
    const days = await Promise.all(forms.map((page) => ctx.db.query("siteCrawlPageHistory").withIndex("by_site_page_day", (q) => q.eq("websiteId", websiteId).eq("page", page).eq("day", auditDay)).first()));
    const day = days.find((each) => each !== null);
    if (day) await ctx.db.patch(day._id, { centralityRank: row.rank, contentLinks: row.links });
  }
  return null;
}

const shownValidator = v.object({
  builtAt: v.number(), month: v.string(), pages: v.number(), read: v.number(), links: v.number(), fromSitemap: v.boolean(), leftOut: v.number(), auditDay: v.optional(v.string()), auditWhole: v.boolean(),
  typicalLinks: v.union(v.number(), v.null()), typicalDepth: v.union(v.number(), v.null()),
});

/** The run is done: its figures go on screen in one step, and the ones before them are cleared after. */
export const finish = internalMutation({
  args: { websiteId: v.id("websites"), startedAt: v.number(), shown: shownValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const run = await linkRunOf(ctx, args.websiteId);
    if (!run || run.status !== "RUNNING" || run.startedAt !== args.startedAt) return null;
    await ctx.db.patch(run._id, { status: "DONE", why: undefined, shown: { ...args.shown, day: ukDay(args.shown.builtAt) } });
    await ctx.scheduler.runAfter(0, internal.sitePageLinks.clearOlder, { websiteId: args.websiteId });
    return null;
  },
});

/** Rows no screen reads any more: an older run's, and those of a run that never finished. A batch at a time. */
export const clearOlder = internalMutation({
  args: { websiteId: v.id("websites") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const builtAt = (await linkRunOf(ctx, args.websiteId))?.shown?.builtAt;
    if (builtAt === undefined) return null;
    let more = false;
    for (const table of ["sitePageLinks", "sitePageLinkers"] as const) {
      const old = await ctx.db.query(table).withIndex("by_site_built_page", (q) => q.eq("websiteId", args.websiteId).lt("builtAt", builtAt)).take(LINK_ROWS_PER_WRITE);
      for (const row of old) await ctx.db.delete(row._id);
      more ||= old.length === LINK_ROWS_PER_WRITE;
    }
    if (more) await ctx.scheduler.runAfter(0, internal.sitePageLinks.clearOlder, args);
    return null;
  },
});
