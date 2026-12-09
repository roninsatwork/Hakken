import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { memberValidator, teamMember } from "./insightsTeam";
import { closeRoleRun, lastMoved, ROLE_RUN_LIVE_MS } from "./roleRuns";
import { CRAWL_ISSUES } from "./siteCrawl";
import { insightsOn } from "./topicResults";
import { englishWords } from "./utils/sees/serverWords";
import { isTrackedHold } from "./utils/websitePairing";
import { INSIGHTS_LEAD_ROLE } from "./utils/agentRoles";
import { reportDates, reportRowValidator, SEO_REPORT_ROLE, seoReportBodyValidator } from "./utils/seoReportShape";

/**
 * The SEO Report's records (docs/plans/active/insights-seo-report-plan-2026-12-07.md, phases 3 and 4): which websites
 * are due a report, each website's run, saving what was gathered, and clearing reports past two years (I7).
 *
 * One report a month for each website a company owns (R18), while Insights is on for the company. The Insights: SEO
 * Report Agent's row on Admin's Schedules starts it (R17), and the run goes over every such website: a website already
 * written for the month is skipped, so a second run never writes it twice. Each website's report is a run of its own,
 * in two steps that hand on to each other (`seoReportRun.ts`): gathering, then the summary. Nothing waits on a person:
 * a report that fails, or whose run stops without saying so, is tried again by itself (`MOST_TRIES`, 8 December 2026).
 */

export { SEO_REPORT_ROLE };

/** The gap between websites' reports starting, so a company with many websites doesn't ask the model all at once. */
export const STAGGER_MS = 20_000;
/**
 * Companies read a page at a time when finding who is due, every page in turn (`seoReportRun.runSeoReportsNow`): until 8
 * December 2026 one read took the first 500 companies and left every later one without a report, saying nothing.
 */
export const COMPANIES_A_PAGE = 20;
/** Websites a company holds, read at most: far more than any company owns. A company at it is named in the run log. */
const HOLDS_READ = 200;
/** Tries at one month's report, the first included: a failed or stopped report is tried again up to this (8 December 2026). */
export const MOST_TRIES = 3;
/** The wait before the next try, times the tries made so far: an hour after the first, two after the second. */
export const RETRY_AFTER_MS = 60 * 60 * 1000;
/**
 * When a report's watch first looks, after its run's booked start: past the live window, as an action lives ten minutes
 * at most. A run still moving is looked at again a live window on; one gone quiet is closed and its report tried again.
 */
export const WATCH_AFTER_MS = ROLE_RUN_LIVE_MS + 5 * 60 * 1000;
/** What a report whose run went quiet says, on the report and its run. */
export const REPORT_STALLED = "Its run stopped without finishing, at the platform's time limit or a restart, so it never said how it went.";
/** Table rows saved in one write: a busy website's long lists go in parts. */
export const ROWS_A_WRITE = 400;
/** How long a report is kept (I7). */
const KEPT_MS = 2 * 366 * 86_400_000;
/** A report that failed is kept a month, for its run log, then cleared. */
const FAILED_KEPT_MS = 31 * 86_400_000;
/** Rows cleared in one go. */
const CLEAR_A_GO = 500;
/** The most reports of one month a website is read for when one is written again: far more than it ever has. */
const SAME_MONTH_READ = 50;

const dayOf = (time: number) => new Date(time).toISOString().slice(0, 10);
const clockOf = (time: number) => `${new Date(time).toISOString().slice(11, 16)} UTC on ${dayOf(time)}`;

/** The website's name as the screens show it. */
async function hostOf(ctx: { db: QueryCtx["db"] }, hold: Doc<"companyWebsites">): Promise<string> {
  const website = await ctx.db.get(hold.websiteId);
  return website?.displayHost ?? website?.host ?? "this website";
}

/**
 * Whether a run is alive: open, and moved within the live window. A run booked to start later counts from its booked
 * start, which `beginReport` writes as its last move. Until 8 December 2026 a website booked more than a live window
 * ahead, the 46th of a run on, read as dead before it began, so a second press of Run booked it again.
 */
const runLive = (run: Doc<"agentRuns"> | null, now: number) =>
  run !== null && (run.status === "QUEUED" || run.status === "RUNNING") && now - lastMoved(run) < ROLE_RUN_LIVE_MS;

/** Whether a report is being gathered now: its run moved within the live window, or hasn't reached its booked start. */
async function stillGathering(ctx: { db: QueryCtx["db"] }, report: Doc<"reports">, now: number): Promise<boolean> {
  if (report.status !== "GATHERING") return false;
  return runLive(report.runId ? await ctx.db.get(report.runId) : null, now);
}

/** Whether a website is due its report for a month: none written for it, and none being gathered now. */
async function isDue(ctx: { db: QueryCtx["db"] }, holdId: Id<"companyWebsites">, month: string, now: number): Promise<boolean> {
  const reports = await ctx.db.query("reports").withIndex("by_website_month", (q) => q.eq("companyWebsiteId", holdId).eq("kind", "SEO").eq("month", month)).take(20);
  for (const report of reports) {
    if (report.status === "WRITTEN") return false;
    if (await stillGathering(ctx, report, now)) return false;
  }
  return true;
}

const dueValidator = v.object({ companyId: v.id("companies"), companyWebsiteId: v.id("companyWebsites"), host: v.string() });

/**
 * One page of companies, and every website among them due its report this month: each website owned by a company with
 * Insights on, with no report written for the month and none being gathered (R1, R18). The run reads page after page
 * until the last (`seoReportRun.runSeoReportsNow`), so no company is left out however many there are.
 */
export const dueWebsitesPage = internalQuery({
  args: { month: v.string(), cursor: v.union(v.string(), v.null()) },
  returns: v.object({
    due: v.array(dueValidator),
    companies: v.number(),
    /** Companies holding at least `HOLDS_READ` websites, whose first that many only were read. */
    cut: v.array(v.string()),
    isDone: v.boolean(),
    continueCursor: v.string(),
  }),
  handler: async (ctx, args) => {
    const now = Date.now();
    const due: Array<typeof dueValidator.type> = [];
    const cut: string[] = [];
    const page = await ctx.db.query("companies").paginate({ cursor: args.cursor, numItems: COMPANIES_A_PAGE });
    for (const company of page.page) {
      if (!(await insightsOn(ctx, company._id))) continue;
      const holds = await ctx.db.query("companyWebsites").withIndex("by_company", (q) => q.eq("companyId", company._id)).take(HOLDS_READ);
      if (holds.length >= HOLDS_READ) cut.push(company.name);
      for (const hold of holds) {
        if (isTrackedHold(hold)) continue;
        if (!(await isDue(ctx, hold._id, args.month, now))) continue;
        due.push({ companyId: company._id, companyWebsiteId: hold._id, host: await hostOf(ctx, hold) });
      }
    }
    return { due, companies: page.page.length, cut, isDone: page.isDone, continueCursor: page.continueCursor };
  },
});

/**
 * One website's report run, its report record, its first step and its watch; null when the agent is off or it isn't due.
 * `delayMs` books the run to start later, and its booked start is written as its last move, so the run reads as alive
 * until then and a live window after (`runLive`), and the hourly sweep of stalled runs (`roleRuns.closeStalledRoleRuns`)
 * never closes it before it starts. `attempt` is which try at the month's report this is.
 */
async function beginReport(ctx: MutationCtx, args: { companyWebsiteId: Id<"companyWebsites">; runDay: string; delayMs: number; force?: boolean; attempt?: number }): Promise<Id<"agentRuns"> | null> {
  const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", SEO_REPORT_ROLE)).first();
  if (!agent || agent.isActive === false) return null;
  const hold = await ctx.db.get(args.companyWebsiteId);
  if (!hold || isTrackedHold(hold)) return null;
  const month = args.runDay.slice(0, 7);
  const now = Date.now();
  if (!args.force && !(await isDue(ctx, hold._id, month, now))) return null;
  await closeQuietReports(ctx, hold._id, month, now);
  const host = await hostOf(ctx, hold);
  const dates = reportDates(args.runDay);
  const delayMs = Math.max(0, args.delayMs);
  const attempt = args.attempt ?? 1;
  const runId = await ctx.db.insert("agentRuns", {
    agentId: agent._id,
    triggerType: "EVENT",
    objective: `Write ${host}'s SEO Report for ${dates.from} to ${dates.to}: gather each part from the sections' saved figures, then write the summary from them.`,
    title: attempt > 1 ? `SEO Report: ${host}, try ${attempt}` : `SEO Report: ${host}`,
    status: "QUEUED",
    companyId: hold.companyId,
    startedAt: now,
    updatedAt: now + delayMs,
  });
  const workflowExecutionId = await ctx.db.insert("workflowExecutions", { agentId: agent._id, agentRunId: runId, triggerType: "EVENT", status: "RUNNING", startedAt: now });
  const reportId = await ctx.db.insert("reports", {
    companyId: hold.companyId,
    companyWebsiteId: hold._id,
    kind: "SEO",
    status: "GATHERING",
    runDay: args.runDay,
    month,
    runId,
    attempt,
    createdAt: now,
  });
  await ctx.scheduler.runAfter(delayMs, internal.seoReportRun.gatherStep, { reportId, runId, workflowExecutionId });
  await ctx.scheduler.runAfter(delayMs + WATCH_AFTER_MS, internal.seoReports.watchReport, { reportId });
  return runId;
}

/**
 * A month's reports still marked as being gathered whose run went quiet, closed as failed before a new one starts: a
 * report started before its watch was there (8 December 2026) had stayed "gathering" until it was cleared a month on.
 */
async function closeQuietReports(ctx: MutationCtx, holdId: Id<"companyWebsites">, month: string, now: number): Promise<void> {
  const reports = await ctx.db.query("reports").withIndex("by_website_month", (q) => q.eq("companyWebsiteId", holdId).eq("kind", "SEO").eq("month", month)).take(SAME_MONTH_READ);
  for (const report of reports) {
    if (report.status !== "GATHERING" || (await stillGathering(ctx, report, now))) continue;
    await ctx.db.patch(report._id, { status: "FAILED", problem: `${REPORT_STALLED} Started again on ${dayOf(now)}.` });
  }
}

/**
 * A report that couldn't be written, closed as failed with why, and tried again by itself while tries are left: an hour
 * after the first try, two after the second (`RETRY_AFTER_MS`). After the last it stays failed and says so, and the
 * month's next run, or Run, starts it afresh. The month's last written report, if any, stays on Reports throughout: a
 * report only takes its place once written (`markWritten`).
 */
async function closeFailed(ctx: MutationCtx, report: Doc<"reports">, problem: string): Promise<string> {
  const now = Date.now();
  const attempt = report.attempt ?? 1;
  const said = problem.slice(0, 480);
  if (attempt >= MOST_TRIES) {
    const last = `${said} Tried ${MOST_TRIES} times, so it is left until the next run.`;
    await ctx.db.patch(report._id, { status: "FAILED", problem: last });
    return last;
  }
  const delayMs = RETRY_AFTER_MS * attempt;
  const again = `${said} Try ${attempt + 1} of ${MOST_TRIES} starts at ${clockOf(now + delayMs)}.`;
  await ctx.db.patch(report._id, { status: "FAILED", problem: again });
  await ctx.scheduler.runAfter(delayMs, internal.seoReports.retryReport, { companyWebsiteId: report.companyWebsiteId, runDay: report.runDay, attempt: attempt + 1 });
  return again;
}

/**
 * The next try at a report that failed or stopped. Nothing starts if the month's report was written meanwhile or is
 * being gathered by another run (`isDue`), if the website has gone or Insights or the agent was switched off.
 */
export const retryReport = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), runDay: v.string(), attempt: v.number() },
  returns: v.union(v.id("agentRuns"), v.null()),
  handler: async (ctx, args) => {
    const hold = await ctx.db.get(args.companyWebsiteId);
    if (!hold || !(await insightsOn(ctx, hold.companyId))) return null;
    return await beginReport(ctx, { companyWebsiteId: args.companyWebsiteId, runDay: args.runDay, delayMs: 0, attempt: args.attempt });
  },
});

/**
 * A report's watch, booked past the longest its run's step can live. A report still gathering whose run went quiet, an
 * action stopped at its ten minutes or by a restart, never reached its own ending: its run is closed as failed and the
 * report tried again (`closeFailed`). A run still moving is looked at again later. Nothing waits on a person to press Run.
 */
export const watchReport = internalMutation({
  args: { reportId: v.id("reports") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report || report.status !== "GATHERING") return null;
    const now = Date.now();
    const run = report.runId ? await ctx.db.get(report.runId) : null;
    if (runLive(run, now)) {
      await ctx.scheduler.runAfter(ROLE_RUN_LIVE_MS, internal.seoReports.watchReport, args);
      return null;
    }
    if (run && (run.status === "QUEUED" || run.status === "RUNNING")) {
      const hold = await ctx.db.get(report.companyWebsiteId);
      await closeRoleRun(ctx, { runId: run._id, status: "FAILED", summary: `${hold ? await hostOf(ctx, hold) : "This website"}'s SEO Report: ${REPORT_STALLED}` });
    }
    await closeFailed(ctx, report, REPORT_STALLED);
    return null;
  },
});

/** A website's report, started by the agent's run. */
export const startReport = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), runDay: v.string(), delayMs: v.number() },
  returns: v.union(v.id("agentRuns"), v.null()),
  handler: async (ctx, args) => await beginReport(ctx, args),
});

/**
 * One website's report now, for a super admin from the command line (`npx convex run seoReports:writeOneNow`), as the
 * first real report for Ronins' website was written. `force` writes it again even when the month's is written; the newest
 * is the one shown.
 */
export const writeOneNow = internalMutation({
  args: { companyWebsiteId: v.id("companyWebsites"), runDay: v.optional(v.string()), force: v.optional(v.boolean()) },
  returns: v.union(v.id("agentRuns"), v.null()),
  handler: async (ctx, args) => await beginReport(ctx, { companyWebsiteId: args.companyWebsiteId, runDay: args.runDay ?? dayOf(Date.now()), delayMs: 0, ...(args.force ? { force: true } : {}) }),
});

/**
 * Who writes the summary for Ask Hakken: the Head of Strategy, with its model, its instructions and its limit; null while
 * it isn't made (ask-hakken-one-team-plan-2026-12-08.md, A3). Until 8 December 2026 the SEO Report Agent wrote it.
 */
export const summaryWriter = internalQuery({
  args: {},
  returns: v.union(v.null(), memberValidator),
  handler: async (ctx) => await teamMember(ctx, INSIGHTS_LEAD_ROLE),
});

/** The most the summary's steps name of the searches just below Google's top spots, and the most rows read to pick them. */
const SEARCHES_TO_NAME = 3;
const MOST_QUICK_WIN_ROWS = 300;

/**
 * The searches just below Google's top spots that the summary's steps may name, the most shown first: "Work on the
 * searches just below Google's top spots" named none (8 December 2026).
 */
export const searchesJustBelowTop = internalQuery({
  args: { reportId: v.id("reports") },
  returns: v.array(v.string()),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("reportRows").withIndex("by_report_part_at", (q) => q.eq("reportId", args.reportId).eq("row.part", "quickWins")).take(MOST_QUICK_WIN_ROWS);
    return rows
      .flatMap((entry) => (entry.row.part === "quickWins" ? [entry.row] : []))
      .sort((a, b) => b.shown - a.shown)
      .slice(0, SEARCHES_TO_NAME)
      .map((row) => row.keyword);
  },
});

/** The most problems the summary's steps may name, and the most rows read to pick them: one a check. */
const PROBLEMS_TO_NAME = 3;
/** Each is a part of `is_broken`, so naming it as well would name one problem twice. */
const COUNTED_IN_BROKEN = new Set(["is_4xx_code", "is_5xx_code"]);
const SEVERITY_FIRST = ["ERROR", "WARNING", "NOTICE"];

/**
 * The newest audit's worst problems by the names its screen gives them, the most serious first and then those on most
 * pages, so a step says what to fix: "fix the 23 audit problems" named none (9 December 2026). Each comes with what it
 * means: its name alone was copied as it stood, "fix secure pages linking to insecure ones".
 */
export const worstProblems = internalQuery({
  args: { reportId: v.id("reports") },
  returns: v.array(v.object({ problem: v.string(), means: v.string() })),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("reportRows").withIndex("by_report_part_at", (q) => q.eq("reportId", args.reportId).eq("row.part", "problems")).take(Object.keys(CRAWL_ISSUES).length);
    const name = englishWords("sites.audit.checks");
    const means = englishWords("sites.audit.explain");
    const rank = (check: string) => SEVERITY_FIRST.indexOf(CRAWL_ISSUES[check]);
    return rows
      .flatMap((entry) => (entry.row.part === "problems" && CRAWL_ISSUES[entry.row.problem] && !COUNTED_IN_BROKEN.has(entry.row.problem) ? [entry.row] : []))
      .sort((a, b) => rank(a.problem) - rank(b.problem) || b.pages - a.pages)
      .slice(0, PROBLEMS_TO_NAME)
      .map((row) => ({ problem: name(row.problem), means: means(row.problem) }));
  },
});

/** What a step reads: the report, its website and its company. */
export const reportForStep = internalQuery({
  args: { reportId: v.id("reports") },
  returns: v.union(v.null(), v.object({
    report: v.object({ _id: v.id("reports"), companyId: v.id("companies"), companyWebsiteId: v.id("companyWebsites"), websiteId: v.id("websites"), runDay: v.string(), status: v.string(), body: v.optional(seoReportBodyValidator) }),
    host: v.string(),
    /** Whether the report's run is still open: one its watch or the sweep closed is never started again. */
    runOpen: v.optional(v.boolean()),
  })),
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report) return null;
    const hold = await ctx.db.get(report.companyWebsiteId);
    if (!hold) return null;
    return {
      report: { _id: report._id, companyId: report.companyId, companyWebsiteId: report.companyWebsiteId, websiteId: hold.websiteId, runDay: report.runDay, status: report.status, ...(report.body ? { body: report.body } : {}) },
      host: await hostOf(ctx, hold),
      runOpen: await runOpen(ctx, report.runId),
    };
  },
});

async function runOpen(ctx: { db: QueryCtx["db"] }, runId: Id<"agentRuns"> | undefined): Promise<boolean> {
  const run = runId ? await ctx.db.get(runId) : null;
  return run !== null && (run.status === "QUEUED" || run.status === "RUNNING");
}

/** The gathered parts, saved before the summary is written; the table rows go in `saveRows`. */
export const saveGathered = internalMutation({
  args: { reportId: v.id("reports"), body: seoReportBodyValidator },
  returns: v.null(),
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report || report.status !== "GATHERING") return null;
    await ctx.db.patch(args.reportId, { body: args.body });
    return null;
  },
});

/** A part of the report's table rows, in order: `at` is each row's place in its table. */
export const saveRows = internalMutation({
  args: { reportId: v.id("reports"), rows: v.array(v.object({ at: v.number(), row: reportRowValidator })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report || report.status !== "GATHERING") return null;
    for (const { at, row } of args.rows) await ctx.db.insert("reportRows", { reportId: args.reportId, at, row });
    return null;
  },
});

/** A gathering started again clears the rows the last try saved, a part at a time; true once none is left. */
export const clearRows = internalMutation({
  args: { reportId: v.id("reports") },
  returns: v.boolean(),
  handler: async (ctx, args) => {
    const rows = await ctx.db.query("reportRows").withIndex("by_report_part_at", (q) => q.eq("reportId", args.reportId)).take(CLEAR_A_GO);
    for (const row of rows) await ctx.db.delete(row._id);
    return rows.length < CLEAR_A_GO;
  },
});

/**
 * The summary in, and the report written: only now does it show on Reports (I6). A report written again for the same
 * month (`force`) takes the place of the one before, which leaves Reports and is cleared with the failed ones a month
 * on, its run log kept till then: four reruns of Ronins' website's December report on 7 December 2026 had put four
 * Decembers on its list.
 */
export const markWritten = internalMutation({
  args: { reportId: v.id("reports"), paragraphs: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report?.body || report.status !== "GATHERING") return null;
    const now = Date.now();
    await ctx.db.patch(args.reportId, { status: "WRITTEN", writtenAt: now, body: { ...report.body, summary: { ...report.body.summary, paragraphs: args.paragraphs } } });
    // A website has a report or two a month: a written one and any failed tries, never near this many.
    const sameMonth = await ctx.db.query("reports").withIndex("by_website_month", (q) => q.eq("companyWebsiteId", report.companyWebsiteId).eq("kind", report.kind).eq("month", report.month)).take(SAME_MONTH_READ);
    for (const earlier of sameMonth) {
      if (earlier._id === args.reportId || earlier.status !== "WRITTEN") continue;
      await ctx.db.patch(earlier._id, { status: "FAILED", problem: `Replaced by the report written again on ${dayOf(now)}.` });
    }
    return null;
  },
});

/**
 * A report that couldn't be written, with why: never shown on Reports, kept a month for its run log, and tried again by
 * itself while tries are left (`closeFailed`).
 */
export const markFailed = internalMutation({
  args: { reportId: v.id("reports"), problem: v.string() },
  /** The problem as saved, saying when the next try starts; null when the report was no longer being gathered. */
  returns: v.union(v.string(), v.null()),
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report || report.status !== "GATHERING") return null;
    return await closeFailed(ctx, report, args.problem);
  },
});

/**
 * Reports past keeping, cleared with their rows a part at a time (I7): written ones after two years, failed ones after a
 * month. After each report is written, and again by itself while there's more.
 */
export const clearOldReports = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const old = await ctx.db.query("reports").withIndex("by_status_created", (q) => q.eq("status", "FAILED").lt("createdAt", now - FAILED_KEPT_MS)).first()
      ?? await ctx.db.query("reports").withIndex("by_status_created", (q) => q.eq("status", "GATHERING").lt("createdAt", now - FAILED_KEPT_MS)).first()
      ?? await ctx.db.query("reports").withIndex("by_status_created", (q) => q.eq("status", "WRITTEN").lt("createdAt", now - KEPT_MS)).first();
    if (!old) return null;
    const rows = await ctx.db.query("reportRows").withIndex("by_report_part_at", (q) => q.eq("reportId", old._id)).take(CLEAR_A_GO);
    for (const row of rows) await ctx.db.delete(row._id);
    if (rows.length < CLEAR_A_GO) await ctx.db.delete(old._id);
    await ctx.scheduler.runAfter(0, internal.seoReports.clearOldReports, {});
    return null;
  },
});
