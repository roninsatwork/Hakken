import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { aboutMs, useFixedDay } from "@/src/test/realTime";
import type { FunctionReturnType } from "convex/server";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { finishScheduled } from "../src/test/finishScheduled";
import { closeStalledRoleRuns, ROLE_RUN_LIVE_MS } from "./roleRuns";
import { COMPANIES_A_PAGE, MOST_TRIES, REPORT_STALLED, RETRY_AFTER_MS, WATCH_AFTER_MS } from "./seoReports";
import { assembleBody, EMPTY_ANALYTICS, EMPTY_SEARCH, reportDates, reportWeeks, SEO_REPORT_ROLE, type SeoReportBody } from "./utils/seoReportShape";

/**
 * The SEO Report's records (insights-seo-report-plan-2026-12-07.md, phases 3 and 4): which websites are due a report,
 * starting one, saving what was gathered and clearing old ones. Insights isn't one of the menu's features until it's
 * switched on, so it's switched on here. The clock is faked so a started report's first step waits, unless a test runs it.
 */
vi.mock("./topicResults", async (importOriginal) => ({ ...(await importOriginal<typeof import("./topicResults")>()), insightsOn: async () => true }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
const DAY_MS = 86_400_000;

beforeEach(() => {
  // The rows carry fixed days (a report run on 4 December 2026), so the clock starts on a fixed day too.
  useFixedDay("2026-12-07");
});
afterEach(() => {
  vi.useRealTimers();
});

async function seed(t: ReturnType<typeof harness>, { agent = true }: { agent?: boolean } = {}) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const website = async (host: string) => await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: now });
    const ownedId = await website("ronins.co.uk");
    const secondId = await website("ronins.shop");
    const rivalId = await website("rival.co.uk");
    const heldId = await ctx.db.insert("companyWebsites", { companyId, websiteId: ownedId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    const secondHeldId = await ctx.db.insert("companyWebsites", { companyId, websiteId: secondId, relationship: "OWNED", locationCode: 2826, createdAt: now });
    const trackedId = await ctx.db.insert("companyWebsites", { companyId, websiteId: rivalId, relationship: "TRACKED", againstWebsiteId: ownedId, createdAt: now });
    const agentId = agent
      ? await ctx.db.insert("agents", { name: "Insights: SEO Report Agent", systemKey: SEO_REPORT_ROLE, modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now })
      : null;
    return { companyId, heldId, secondHeldId, trackedId, agentId };
  });
}

/** A gathered report's body, its summary still to come. */
function body(runDay: string): SeoReportBody {
  const dates = reportDates(runDay);
  return assembleBody(
    { companyId: "c" as Id<"companies">, companyWebsiteId: "h" as Id<"companyWebsites">, websiteId: "w" as Id<"websites">, host: "ronins.co.uk", dates, weeks: reportWeeks(dates.to) },
    { connected: true, ...EMPTY_SEARCH },
    { connected: true, ...EMPTY_ANALYTICS },
    { aiSearches: false, namedInAi: null, leaderboards: [], aiAnswers: { questions: 0, named: { now: 0, before: null }, mostNamed: null, checks: [] }, rows: [] },
    { clarity: false, siteHealth: { score: null, problems: 0, notIndexed: 0, audits: [] }, reading: null, coreUpdates: [], rows: [] },
  );
}

type DuePage = FunctionReturnType<typeof internal.seoReports.dueWebsitesPage>;

/** Every website due its report for the month, read page by page as the run reads them. */
async function dueOf(t: ReturnType<typeof harness>, month: string) {
  const due: Array<{ companyWebsiteId: Id<"companyWebsites">; host: string }> = [];
  for (let cursor: string | null = null; ;) {
    const page: DuePage = await t.query(internal.seoReports.dueWebsitesPage, { month, cursor });
    due.push(...page.due);
    if (page.isDone) return due;
    cursor = page.continueCursor;
  }
}

const reportsOf = async (t: ReturnType<typeof harness>, heldId: Id<"companyWebsites">) =>
  await t.run(async (ctx) => (await ctx.db.query("reports").withIndex("by_website_month", (q) => q.eq("companyWebsiteId", heldId)).collect())
    .map((report) => ({ status: report.status, runDay: report.runDay, month: report.month, hasRun: Boolean(report.runId) })));

describe("which websites are due their report", () => {
  test("every website the company owns, never one it only tracks", async () => {
    const t = harness();
    const { heldId, secondHeldId } = await seed(t);
    const due = await dueOf(t, "2026-12");
    expect(due.map((one) => one.companyWebsiteId).sort()).toEqual([heldId, secondHeldId].sort());
    expect(due.map((one) => one.host).sort()).toEqual(["ronins.co.uk", "ronins.shop"]);
  });

  test("skips a website written for the month, and one still being gathered", async () => {
    const t = harness();
    const { companyId, heldId, secondHeldId, agentId } = await seed(t);
    await t.run(async (ctx) => {
      const now = Date.now();
      await ctx.db.insert("reports", { companyId, companyWebsiteId: heldId, kind: "SEO", status: "WRITTEN", runDay: "2026-12-04", month: "2026-12", createdAt: now });
      const runId = await ctx.db.insert("agentRuns", { agentId: agentId!, triggerType: "EVENT", objective: "Write", status: "RUNNING", companyId, startedAt: now, updatedAt: now });
      await ctx.db.insert("reports", { companyId, companyWebsiteId: secondHeldId, kind: "SEO", status: "GATHERING", runDay: "2026-12-04", month: "2026-12", runId, createdAt: now });
    });
    expect(await dueOf(t, "2026-12")).toEqual([]);
    // Next month both are due again.
    expect(await dueOf(t, "2027-01")).toHaveLength(2);
  });

  test("takes up again a website whose gathering stopped moving", async () => {
    const t = harness();
    const { companyId, heldId, secondHeldId, agentId } = await seed(t);
    await t.run(async (ctx) => {
      const long = Date.now() - DAY_MS;
      await ctx.db.insert("reports", { companyId, companyWebsiteId: heldId, kind: "SEO", status: "WRITTEN", runDay: "2026-12-04", month: "2026-12", createdAt: long });
      const runId = await ctx.db.insert("agentRuns", { agentId: agentId!, triggerType: "EVENT", objective: "Write", status: "RUNNING", companyId, startedAt: long, updatedAt: long });
      await ctx.db.insert("reports", { companyId, companyWebsiteId: secondHeldId, kind: "SEO", status: "GATHERING", runDay: "2026-12-04", month: "2026-12", runId, createdAt: long });
    });
    expect((await dueOf(t, "2026-12")).map((one) => one.companyWebsiteId)).toEqual([secondHeldId]);
  });
});

describe("starting a website's report", () => {
  test("opens a run in the agent's name and a report being gathered for the run's month", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    const runId = await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" });
    expect(runId).not.toBeNull();
    const run = await t.run(async (ctx) => await ctx.db.get(runId!));
    expect(run?.title).toBe("SEO Report: ronins.co.uk");
    expect(run?.objective).toContain("2026-11-04 to 2026-12-03");
    expect(await reportsOf(t, heldId)).toEqual([{ status: "GATHERING", runDay: "2026-12-04", month: "2026-12", hasRun: true }]);
  });

  test("never starts a second while one is being gathered, unless told to", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" });
    expect(await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" })).toBeNull();
    expect(await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04", force: true })).not.toBeNull();
    expect(await reportsOf(t, heldId)).toHaveLength(2);
  });

  test("starts nothing for a tracked website, or while the agent isn't made", async () => {
    const t = harness();
    const { trackedId } = await seed(t);
    expect(await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: trackedId, runDay: "2026-12-04" })).toBeNull();
    const bare = harness();
    const { heldId } = await seed(bare, { agent: false });
    expect(await bare.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" })).toBeNull();
  });
});

describe("saving a report", () => {
  test("keeps the gathered parts and rows, then the summary, and only then is it written", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" });
    const reportId = await t.run(async (ctx) => (await ctx.db.query("reports").first())!._id);
    await t.mutation(internal.seoReports.saveGathered, { reportId, body: body("2026-12-04") });
    await t.mutation(internal.seoReports.saveRows, { reportId, rows: [{ at: 0, row: { part: "pages", page: "/services", clicks: 40, before: 20 } }, { at: 1, row: { part: "pages", page: "/about", clicks: 10, before: 12 } }] });
    await t.mutation(internal.seoReports.markWritten, { reportId, paragraphs: ["One.", "Two.", "Three.", "Four."] });
    const report = await t.run(async (ctx) => await ctx.db.get(reportId));
    expect(report?.status).toBe("WRITTEN");
    expect(report?.writtenAt).toBeTypeOf("number");
    expect(report?.body?.summary.paragraphs).toEqual(["One.", "Two.", "Three.", "Four."]);
    expect(await t.run(async (ctx) => (await ctx.db.query("reportRows").collect()).length)).toBe(2);

    // A written report never takes another gathering or a failure.
    await t.mutation(internal.seoReports.markFailed, { reportId, problem: "Late" });
    await t.mutation(internal.seoReports.saveRows, { reportId, rows: [{ at: 2, row: { part: "pages", page: "/late", clicks: 1, before: 1 } }] });
    expect((await t.run(async (ctx) => await ctx.db.get(reportId)))?.status).toBe("WRITTEN");
    expect(await t.run(async (ctx) => (await ctx.db.query("reportRows").collect()).length)).toBe(2);
  });

  test("a report written again for the same month takes the place of the one before", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    const write = async (force: boolean) => {
      await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04", ...(force ? { force } : {}) });
      const reportId = await t.run(async (ctx) => (await ctx.db.query("reports").order("desc").first())!._id);
      await t.mutation(internal.seoReports.saveGathered, { reportId, body: body("2026-12-04") });
      await t.mutation(internal.seoReports.markWritten, { reportId, paragraphs: ["One.", "Two.", "Three.", "Four."] });
      return reportId;
    };
    const first = await write(false);
    const second = await write(true);
    const statuses = await t.run(async (ctx) => Object.fromEntries((await ctx.db.query("reports").collect()).map((report) => [report._id, report.status])));
    expect(statuses).toEqual({ [first]: "FAILED", [second]: "WRITTEN" });
    expect((await t.run(async (ctx) => await ctx.db.get(first)))?.problem).toContain("Replaced by the report written again");
  });

  test("a gathering started again clears the rows the last try saved", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" });
    const reportId = await t.run(async (ctx) => (await ctx.db.query("reports").first())!._id);
    await t.mutation(internal.seoReports.saveRows, { reportId, rows: [{ at: 0, row: { part: "problems", problem: "Missing title", pages: 3, before: null } }] });
    expect(await t.mutation(internal.seoReports.clearRows, { reportId })).toBe(true);
    expect(await t.run(async (ctx) => (await ctx.db.query("reportRows").collect()).length)).toBe(0);
  });

  test("a report that couldn't be written says why", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" });
    const reportId = await t.run(async (ctx) => (await ctx.db.query("reports").first())!._id);
    await t.mutation(internal.seoReports.markFailed, { reportId, problem: "The summary broke the rules three times." });
    // And when it is tried again by itself.
    expect(await t.run(async (ctx) => await ctx.db.get(reportId))).toMatchObject({ status: "FAILED", problem: expect.stringMatching(/^The summary broke the rules three times\. Try 2 of 3 starts at 13:00 UTC on 2026-12-07\.$/) });
  });
});

describe("clearing old reports", () => {
  test("clears a failed report after a month and a written one after two years, with their rows", async () => {
    const t = harness();
    const { companyId, heldId } = await seed(t);
    const ids = await t.run(async (ctx) => {
      const now = Date.now();
      const add = async (status: "WRITTEN" | "FAILED", ageDays: number) => {
        const reportId = await ctx.db.insert("reports", { companyId, companyWebsiteId: heldId, kind: "SEO", status, runDay: "2026-01-04", month: `${ageDays}`, createdAt: now - ageDays * DAY_MS });
        await ctx.db.insert("reportRows", { reportId, at: 0, row: { part: "pages", page: "/", clicks: 1, before: 1 } });
        return reportId;
      };
      return { oldFailed: await add("FAILED", 40), newFailed: await add("FAILED", 5), oldWritten: await add("WRITTEN", 800), keptWritten: await add("WRITTEN", 400) };
    });
    await t.mutation(internal.seoReports.clearOldReports, {});
    await finishScheduled(t);
    const left = await t.run(async (ctx) => (await ctx.db.query("reports").collect()).map((report) => report._id));
    expect(left.sort()).toEqual([ids.newFailed, ids.keptWritten].sort());
    expect(await t.run(async (ctx) => (await ctx.db.query("reportRows").collect()).length)).toBe(2);
  });
});

const MINUTE_MS = 60_000;

/** The functions booked, by name, with when each is due and what it was given. */
const booked = async (t: ReturnType<typeof harness>, name: string) =>
  await t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect())
    .filter((job) => job.name === name && job.state.kind === "pending")
    .map((job) => ({ at: job.scheduledTime, args: job.args[0] as Record<string, unknown> })));

const newestReport = async (t: ReturnType<typeof harness>) => (await t.run(async (ctx) => await ctx.db.query("reports").order("desc").first()))!;

/** Move the clock on without running what is booked: each test runs the booked function it means to by hand. */
const clockOn = (ms: number) => vi.setSystemTime(Date.now() + ms);

describe("finding who is due, a page of companies at a time", () => {
  test("reads past the first 500 companies, so a company made late still gets its report", async () => {
    const t = harness();
    await t.run(async (ctx) => {
      for (let at = 0; at < 520; at += 1) await ctx.db.insert("companies", { name: `Company ${at}`, createdAt: at });
    });
    const { heldId, secondHeldId } = await seed(t);
    const pages: number[] = [];
    for (let cursor: string | null = null; ;) {
      const page: DuePage = await t.query(internal.seoReports.dueWebsitesPage, { month: "2026-12", cursor });
      pages.push(page.companies);
      if (page.due.length) expect(page.due.map((one) => one.companyWebsiteId).sort()).toEqual([heldId, secondHeldId].sort());
      if (page.isDone) break;
      cursor = page.continueCursor;
    }
    expect(pages.reduce((all, count) => all + count, 0)).toBe(521);
    expect(Math.max(...pages)).toBeLessThanOrEqual(COMPANIES_A_PAGE);
    expect(await dueOf(t, "2026-12")).toHaveLength(2);
  });
});

describe("a website booked to start later", () => {
  test("counts as being written until its booked start and a live window after, so a second Run never books it twice", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    // The 150th website of a run: booked 50 minutes on.
    const runId = await t.mutation(internal.seoReports.startReport, { companyWebsiteId: heldId, runDay: "2026-12-04", delayMs: 50 * MINUTE_MS });
    expect(runId).not.toBeNull();
    clockOn(30 * MINUTE_MS);
    expect(await t.mutation(internal.seoReports.startReport, { companyWebsiteId: heldId, runDay: "2026-12-04", delayMs: 0 })).toBeNull();
    expect((await dueOf(t, "2026-12")).map((one) => one.companyWebsiteId)).not.toContain(heldId);
    clockOn(30 * MINUTE_MS);
    expect(await t.mutation(internal.seoReports.startReport, { companyWebsiteId: heldId, runDay: "2026-12-04", delayMs: 0 })).toBeNull();
    expect(await reportsOf(t, heldId)).toHaveLength(1);
  });

  test("the hourly sweep of stalled runs never fails a run that hasn't reached its booked start", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    const runId = (await t.mutation(internal.seoReports.startReport, { companyWebsiteId: heldId, runDay: "2026-12-04", delayMs: 70 * MINUTE_MS }))!;
    // An hour on: the run was opened over 20 minutes ago but is booked ten minutes on.
    clockOn(60 * MINUTE_MS);
    await t.run(async (ctx) => await closeStalledRoleRuns(ctx, Date.now()));
    expect((await t.run(async (ctx) => await ctx.db.get(runId)))?.status).toBe("QUEUED");
    // Long past its booked start and never moved: now it has died, and the sweep closes it.
    clockOn(40 * MINUTE_MS);
    await t.run(async (ctx) => await closeStalledRoleRuns(ctx, Date.now()));
    expect((await t.run(async (ctx) => await ctx.db.get(runId)))?.status).toBe("FAILED");
  });
});

describe("trying a report again by itself", () => {
  test("a failed report is tried again an hour on, then two hours on, then left failed saying so", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" });
    for (let attempt = 1; attempt <= MOST_TRIES; attempt += 1) {
      const report = await newestReport(t);
      expect(report).toMatchObject({ status: "GATHERING", attempt });
      await t.mutation(internal.seoReports.markFailed, { reportId: report._id, problem: "The model couldn't be asked." });
      const failed = (await t.run(async (ctx) => await ctx.db.get(report._id)))!;
      const next = await booked(t, "seoReports:retryReport");
      if (attempt < MOST_TRIES) {
        expect(failed.problem).toContain(`The model couldn't be asked. Try ${attempt + 1} of ${MOST_TRIES} starts at`);
        expect(next).toHaveLength(attempt);
        const retry = next.at(-1)!;
        expect(retry.at - Date.now()).toEqual(aboutMs(RETRY_AFTER_MS * attempt));
        expect(retry.args).toEqual({ companyWebsiteId: heldId, runDay: "2026-12-04", attempt: attempt + 1 });
        clockOn(RETRY_AFTER_MS * attempt);
        expect(await t.mutation(internal.seoReports.retryReport, retry.args as { companyWebsiteId: Id<"companyWebsites">; runDay: string; attempt: number })).not.toBeNull();
      } else {
        expect(failed.problem).toBe(`The model couldn't be asked. Tried ${MOST_TRIES} times, so it is left until the next run.`);
        expect(next).toHaveLength(MOST_TRIES - 1);
      }
    }
    expect((await reportsOf(t, heldId)).map((report) => report.status)).toEqual(["FAILED", "FAILED", "FAILED"]);
    // A try's run says which try it is.
    expect((await t.run(async (ctx) => (await ctx.db.query("agentRuns").collect()).map((run) => run.title)))).toEqual(["SEO Report: ronins.co.uk", "SEO Report: ronins.co.uk, try 2", "SEO Report: ronins.co.uk, try 3"]);
  });

  test("a try starts nothing when the month's report was written or is being written meanwhile, and the written one stays", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" });
    const first = await newestReport(t);
    await t.mutation(internal.seoReports.markFailed, { reportId: first._id, problem: "Broke." });
    // Run was pressed meanwhile: its report is being gathered when the try comes round.
    await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" });
    const retry = (await booked(t, "seoReports:retryReport"))[0].args as { companyWebsiteId: Id<"companyWebsites">; runDay: string; attempt: number };
    expect(await t.mutation(internal.seoReports.retryReport, retry)).toBeNull();
    // That one is written; a forced rewrite fails; its try starts nothing, and the written report stays on Reports.
    const second = await newestReport(t);
    await t.mutation(internal.seoReports.saveGathered, { reportId: second._id, body: body("2026-12-04") });
    await t.mutation(internal.seoReports.markWritten, { reportId: second._id, paragraphs: ["One.", "Two.", "Three.", "Four."] });
    await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04", force: true });
    await t.mutation(internal.seoReports.markFailed, { reportId: (await newestReport(t))._id, problem: "Broke again." });
    expect(await t.mutation(internal.seoReports.retryReport, retry)).toBeNull();
    expect((await t.run(async (ctx) => await ctx.db.get(second._id)))?.status).toBe("WRITTEN");
  });

  test("a report whose run went quiet is closed by its watch, its run with it, and tried again", async () => {
    const t = harness();
    const { heldId } = await seed(t);
    const runId = (await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" }))!;
    const report = await newestReport(t);
    const watch = await booked(t, "seoReports:watchReport");
    expect(watch).toEqual([{ at: expect.any(Number), args: { reportId: report._id } }]);
    expect(watch[0].at - Date.now()).toEqual(aboutMs(WATCH_AFTER_MS));

    // Still moving when the watch looks: it looks again a live window on.
    clockOn(WATCH_AFTER_MS);
    await t.run(async (ctx) => await ctx.db.patch(runId, { status: "RUNNING", updatedAt: Date.now() - MINUTE_MS }));
    await t.mutation(internal.seoReports.watchReport, { reportId: report._id });
    expect((await t.run(async (ctx) => await ctx.db.get(report._id)))?.status).toBe("GATHERING");
    expect(((await booked(t, "seoReports:watchReport")).at(-1)?.at ?? 0) - Date.now()).toEqual(aboutMs(ROLE_RUN_LIVE_MS));

    // Stopped at its time limit: quiet past the live window.
    clockOn(ROLE_RUN_LIVE_MS);
    await t.mutation(internal.seoReports.watchReport, { reportId: report._id });
    const state = await t.run(async (ctx) => ({ report: await ctx.db.get(report._id), run: await ctx.db.get(runId) }));
    expect(state.report).toMatchObject({ status: "FAILED", problem: expect.stringContaining(REPORT_STALLED) });
    expect(state.report?.problem).toContain("Try 2 of 3 starts at");
    expect(state.run).toMatchObject({ status: "FAILED", error: expect.stringContaining(REPORT_STALLED) });
    expect(await booked(t, "seoReports:retryReport")).toHaveLength(1);
  });

  test("a report left gathering by a run that died before its watch was there is closed when the next one starts", async () => {
    const t = harness();
    const { companyId, heldId, agentId } = await seed(t);
    const stale = await t.run(async (ctx) => {
      const long = Date.now() - 2 * 60 * MINUTE_MS;
      const runId = await ctx.db.insert("agentRuns", { agentId: agentId!, triggerType: "EVENT", objective: "Write", status: "RUNNING", companyId, startedAt: long, updatedAt: long });
      return await ctx.db.insert("reports", { companyId, companyWebsiteId: heldId, kind: "SEO", status: "GATHERING", runDay: "2026-12-04", month: "2026-12", runId, createdAt: long });
    });
    expect(await t.mutation(internal.seoReports.writeOneNow, { companyWebsiteId: heldId, runDay: "2026-12-04" })).not.toBeNull();
    expect(await t.run(async (ctx) => await ctx.db.get(stale))).toMatchObject({ status: "FAILED", problem: expect.stringContaining("Started again on 2026-12-07") });
  });
});
