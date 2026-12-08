import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import { internalMutation, internalQuery, type MutationCtx, type QueryCtx } from "./_generated/server";
import { memberValidator, teamMember } from "./insightsTeam";
import { lastMoved, ROLE_RUN_LIVE_MS } from "./roleRuns";
import { insightsOn } from "./topicResults";
import { isTrackedHold } from "./utils/websitePairing";
import { reportDates, reportRowValidator, SEO_REPORT_ROLE, seoReportBodyValidator } from "./utils/seoReportShape";

/**
 * The SEO Report's records (docs/plans/active/insights-seo-report-plan-2026-12-07.md, phases 3 and 4): which websites
 * are due a report, each website's run, saving what was gathered, and clearing reports past two years (I7).
 *
 * One report a month for each website a company owns (R18), while Insights is on for the company. The Insights: SEO
 * Report Agent's row on Admin's Schedules starts it (R17), and the run goes over every such website: a website already
 * written for the month is skipped, so a second run never writes it twice. Each website's report is a run of its own,
 * in two steps that hand on to each other (`seoReportRun.ts`): gathering, then the summary. Nothing waits on a person.
 */

export { SEO_REPORT_ROLE };

/** The gap between websites' reports starting, so a company with many websites doesn't ask the model all at once. */
export const STAGGER_MS = 20_000;
/** Companies read in one go when finding who is due. */
const COMPANIES_READ = 500;
/** Websites a company holds, read at most. */
const HOLDS_READ = 200;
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

/** The website's name as the screens show it. */
async function hostOf(ctx: { db: QueryCtx["db"] }, hold: Doc<"companyWebsites">): Promise<string> {
  const website = await ctx.db.get(hold.websiteId);
  return website?.displayHost ?? website?.host ?? "this website";
}

/** Whether a report is being gathered now: its run moved within the live window. */
async function stillGathering(ctx: { db: QueryCtx["db"] }, report: Doc<"reports">, now: number): Promise<boolean> {
  if (report.status !== "GATHERING") return false;
  const run = report.runId ? await ctx.db.get(report.runId) : null;
  return run !== null && (run.status === "QUEUED" || run.status === "RUNNING") && now - lastMoved(run) < ROLE_RUN_LIVE_MS;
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
 * Every website due its report this month: each website owned by a company with Insights on, with no report written
 * for the month and none being gathered (R1, R18).
 */
export const dueWebsites = internalQuery({
  args: { month: v.string() },
  returns: v.array(dueValidator),
  handler: async (ctx, args) => {
    const now = Date.now();
    const due: Array<typeof dueValidator.type> = [];
    const companies = await ctx.db.query("companies").take(COMPANIES_READ);
    for (const company of companies) {
      if (!(await insightsOn(ctx, company._id))) continue;
      const holds = await ctx.db.query("companyWebsites").withIndex("by_company", (q) => q.eq("companyId", company._id)).take(HOLDS_READ);
      for (const hold of holds) {
        if (isTrackedHold(hold)) continue;
        if (!(await isDue(ctx, hold._id, args.month, now))) continue;
        due.push({ companyId: company._id, companyWebsiteId: hold._id, host: await hostOf(ctx, hold) });
      }
    }
    return due;
  },
});

/** One website's report run, its report record and its first step; null when the agent is off or it isn't due. */
async function beginReport(ctx: MutationCtx, args: { companyWebsiteId: Id<"companyWebsites">; runDay: string; delayMs: number; force?: boolean }): Promise<Id<"agentRuns"> | null> {
  const agent = await ctx.db.query("agents").withIndex("by_system_key", (q) => q.eq("systemKey", SEO_REPORT_ROLE)).first();
  if (!agent || agent.isActive === false) return null;
  const hold = await ctx.db.get(args.companyWebsiteId);
  if (!hold || isTrackedHold(hold)) return null;
  const month = args.runDay.slice(0, 7);
  const now = Date.now();
  if (!args.force && !(await isDue(ctx, hold._id, month, now))) return null;
  const host = await hostOf(ctx, hold);
  const dates = reportDates(args.runDay);
  const runId = await ctx.db.insert("agentRuns", {
    agentId: agent._id,
    triggerType: "EVENT",
    objective: `Write ${host}'s SEO Report for ${dates.from} to ${dates.to}: gather each part from the sections' saved figures, then write the summary from them.`,
    title: `SEO Report: ${host}`,
    status: "QUEUED",
    companyId: hold.companyId,
    startedAt: now,
    updatedAt: now,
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
    createdAt: now,
  });
  await ctx.scheduler.runAfter(args.delayMs, internal.seoReportRun.gatherStep, { reportId, runId, workflowExecutionId });
  return runId;
}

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

/** The agent, as the summary step uses it: its model, its instructions and its limit; null while it isn't made. */
export const agentMember = internalQuery({
  args: {},
  returns: v.union(v.null(), memberValidator),
  handler: async (ctx) => await teamMember(ctx, SEO_REPORT_ROLE),
});

/** What a step reads: the report, its website and its company. */
export const reportForStep = internalQuery({
  args: { reportId: v.id("reports") },
  returns: v.union(v.null(), v.object({
    report: v.object({ _id: v.id("reports"), companyId: v.id("companies"), companyWebsiteId: v.id("companyWebsites"), websiteId: v.id("websites"), runDay: v.string(), status: v.string(), body: v.optional(seoReportBodyValidator) }),
    host: v.string(),
  })),
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report) return null;
    const hold = await ctx.db.get(report.companyWebsiteId);
    if (!hold) return null;
    return {
      report: { _id: report._id, companyId: report.companyId, companyWebsiteId: report.companyWebsiteId, websiteId: hold.websiteId, runDay: report.runDay, status: report.status, ...(report.body ? { body: report.body } : {}) },
      host: await hostOf(ctx, hold),
    };
  },
});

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

/** A report that couldn't be written, with why: never shown on Reports, kept a month for its run log. */
export const markFailed = internalMutation({
  args: { reportId: v.id("reports"), problem: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const report = await ctx.db.get(args.reportId);
    if (!report || report.status !== "GATHERING") return null;
    await ctx.db.patch(args.reportId, { status: "FAILED", problem: args.problem.slice(0, 600) });
    return null;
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
