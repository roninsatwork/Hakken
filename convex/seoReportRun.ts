"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalAction, type ActionCtx } from "./_generated/server";
import { ask, type AskRun } from "./insightsAsk";
import type { TeamMember } from "./insightsTeam";
import { failureSummary } from "./roleRuns";
import { finishRun } from "./searchConsoleAgentRun";
import { gatherAnalytics } from "./seoReportGatherAnalytics";
import { gatherHealth } from "./seoReportGatherHealth";
import { gatherMarket } from "./seoReportGatherMarket";
import { gatherSearch } from "./seoReportGatherSearch";
import { ROWS_A_WRITE, STAGGER_MS } from "./seoReports";
import { DECISION_JUDGE_NAME, SEES_MODEL_USE_CASE } from "./aiModelService";
import { heldToPoints, prepareReportJudge, scorePoints } from "./seoReportJudge";
import { assembleBody, reportDates, reportWeeks, SEARCH_CONSOLE_ENDS_ON_NEWEST, shiftDay, type GatherInput, type ReportRow, type SeoReportBody } from "./utils/seoReportShape";
import { auditSpeaks } from "./utils/seoReportFair";
import { openingOf, pickPoints, reportPoints, type PointRows, type PointUpdate } from "./utils/seoReportPoints";
import { checkSummary, SEO_REPORT_FIXED, SEO_REPORT_TASK, shownSummary, summaryItems, summaryPrompt, type CheckedSummary } from "./utils/seoReportSummary";
import { appError } from "./utils/appError";

/**
 * The Insights: SEO Report Agent's run (docs/plans/active/insights-seo-report-plan-2026-12-07.md, phases 4 to 6).
 *
 * Its row on Admin's Schedules starts `runSeoReportsNow`, which gives every owned website due its report a run of its
 * own, a few seconds apart. Each website's run has two steps, each booking the next:
 *
 * 1. **Gathering** (`gatherStep`): code reads each part's figures from where its section keeps them. The report never
 *    asks Google (R14). It saves the parts and the table rows.
 * 2. **The summary** (`summaryStep`): Hakken turns the saved report into finished points, Jev picks the few worth the
 *    owner's time, and Ask Hakken's Head of Strategy writes up only those (Anthony, 9 December 2026). Code and Jev hold
 *    each paragraph to the points it is from. One that still fails is shown in its points' own sentences.
 *
 * It runs in Node, as every Insights writer does: the model's library asks for a key in Convex's own runtime, and the
 * first real report failed three times on that (7 December 2026).
 */

/** How many times the summary is asked again for what broke a rule. */
const AGAIN = 2;
const SUMMARY_LIMIT_MS = 3 * 60 * 1000;
const SUMMARY_TOKENS = 6_000;

const today = () => new Date().toISOString().slice(0, 10);
const plural = (count: number, one: string, many: string) => `${count.toLocaleString("en-GB")} ${count === 1 ? one : many}`;

type Due = { companyId: Id<"companies">; companyWebsiteId: Id<"companyWebsites">; host: string };
type DuePage = { due: Due[]; companies: number; cut: string[]; isDone: boolean; continueCursor: string };

/**
 * The run the schedule or Run starts: one report run for each owned website due one this month. It reads the companies a
 * page at a time (`seoReports.dueWebsitesPage`), each page a step that books the next, so no company is left out however
 * many there are and no one step runs long. Each website's run is booked `STAGGER_MS` after the one before, counted
 * from the run's first page. The steps after the first carry what the run has done so far.
 */
export const runSeoReportsNow = internalAction({
  args: {
    runId: v.id("agentRuns"),
    workflowExecutionId: v.optional(v.id("workflowExecutions")),
    runDay: v.optional(v.string()),
    cursor: v.optional(v.string()),
    firstAt: v.optional(v.number()),
    companies: v.optional(v.number()),
    booked: v.optional(v.number()),
    started: v.optional(v.number()),
  },
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    await ctx.runMutation(internal.roleRuns.markRunStarted, { runId: args.runId });
    try {
      const runDay = args.runDay ?? today();
      const month = runDay.slice(0, 7);
      const firstAt = args.firstAt ?? Date.now();
      const page: DuePage = await ctx.runQuery(internal.seoReports.dueWebsitesPage, { month, cursor: args.cursor ?? null });
      const companies = (args.companies ?? 0) + page.companies;
      let booked = args.booked ?? 0;
      let started = args.started ?? 0;
      for (const site of page.due) {
        const delayMs = Math.max(0, firstAt + booked * STAGGER_MS - Date.now());
        const runId: Id<"agentRuns"> | null = await ctx.runMutation(internal.seoReports.startReport, { companyWebsiteId: site.companyWebsiteId, runDay, delayMs });
        booked += 1;
        if (runId) started += 1;
        await ctx.runMutation(internal.roleRuns.logRunLine, {
          runId: args.runId,
          companyId: site.companyId,
          heading: site.host,
          detail: runId ? `Its report's run starts ${delayMs > 0 ? `in ${Math.round(delayMs / 1000)} seconds` : "now"}.` : "Not started: its report was started meanwhile, or the agent was switched off.",
          failed: false,
        });
      }
      for (const name of page.cut) {
        await ctx.runMutation(internal.roleRuns.logRunLine, { runId: args.runId, heading: name, detail: "Holds more websites than a run reads for one company, so only its first ones were looked at.", failed: true });
      }
      if (!page.isDone) {
        await ctx.scheduler.runAfter(0, internal.seoReportRun.runSeoReportsNow, {
          runId: args.runId,
          ...(args.workflowExecutionId ? { workflowExecutionId: args.workflowExecutionId } : {}),
          runDay, cursor: page.continueCursor, firstAt, companies, booked, started,
        });
        return null;
      }
      const read = `Read ${plural(companies, "company", "companies")}.`;
      if (booked === 0) {
        await finishRun(ctx, args.runId, args.workflowExecutionId, "SUCCESS", `${read} No website is due its SEO Report for ${month}: each owned website of a company with Insights on has one written or being written.`);
        return null;
      }
      await finishRun(ctx, args.runId, args.workflowExecutionId, "SUCCESS", `${read} ${plural(booked, "website was", "websites were")} due an SEO Report for ${month}, and ${plural(started, "report's run was", "reports' runs were")} started. Each website is a line of this run's log.`);
    } catch (error: unknown) {
      await finishRun(ctx, args.runId, args.workflowExecutionId, "FAILED", failureSummary(error));
    }
    return null;
  },
});

const stepArgs = { reportId: v.id("reports"), runId: v.id("agentRuns"), workflowExecutionId: v.optional(v.id("workflowExecutions")) };
type StepArgs = { reportId: Id<"reports">; runId: Id<"agentRuns">; workflowExecutionId?: Id<"workflowExecutions"> };
/** What a step reads of its report (`seoReports.reportForStep`). */
type HeldReport = {
  report: { _id: Id<"reports">; companyId: Id<"companies">; companyWebsiteId: Id<"companyWebsites">; websiteId: Id<"websites">; runDay: string; status: string; body?: SeoReportBody };
  host: string;
  runOpen?: boolean;
} | null;

/** Whether a step may go on: its report is still being gathered and its run is still open. */
const stillOpen = (held: NonNullable<HeldReport>) => held.report.status === "GATHERING" && held.runOpen !== false;

/** The report failed, and its run with it, saying when the report is tried again (`seoReports.markFailed`). */
async function fail(ctx: ActionCtx, args: StepArgs, problem: string): Promise<null> {
  const saved: string | null = await ctx.runMutation(internal.seoReports.markFailed, { reportId: args.reportId, problem });
  await finishRun(ctx, args.runId, args.workflowExecutionId, "FAILED", saved ?? problem);
  return null;
}

/** Step 1: every part's figures, read from where each section keeps them. */
export const gatherStep = internalAction({
  args: stepArgs,
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const held: HeldReport = await ctx.runQuery(internal.seoReports.reportForStep, { reportId: args.reportId });
    if (!held) return await fail(ctx, args, "The report or its website is gone, so nothing was gathered.");
    // A report its watch closed, or whose run the sweep closed, is never taken up again: its next try is booked already.
    if (!stillOpen(held)) return null;
    await ctx.runMutation(internal.roleRuns.markRunStarted, { runId: args.runId });
    const { report, host } = held;
    const line = async (heading: string, detail: string, failed = false) => {
      await ctx.runMutation(internal.roleRuns.logRunLine, { runId: args.runId, companyId: report.companyId, heading, detail, failed });
    };
    try {
      // A step started again (a lost action) starts its rows afresh.
      while (!(await ctx.runMutation(internal.seoReports.clearRows, { reportId: args.reportId })));
      const dates = reportDates(report.runDay);
      // One set of whole weeks for every weekly chart, held by both sources: Search Console's newest day is a day or two
      // behind the report's last, and Tracked pages draws its weeks and Google Analytics' side by side (8 December 2026).
      const google = await ctx.runQuery(internal.seoReportGatherSearch.searchTarget, { companyWebsiteId: report.companyWebsiteId });
      const weeksTo = SEARCH_CONSOLE_ENDS_ON_NEWEST && google && google.newestDay < dates.to ? google.newestDay : dates.to;
      const weeks = reportWeeks(weeksTo);
      const input: GatherInput = { companyId: report.companyId, companyWebsiteId: report.companyWebsiteId, websiteId: report.websiteId, host, dates, weeks };
      await line("The report's dates", `${dates.from} to ${dates.to}, against ${dates.beforeFrom} to ${dates.beforeTo}. Its 13 weeks run ${weeks[0]} to ${shiftDay(weeks.at(-1) ?? weeks[0], 6)}.`);

      const part = async <T>(name: string, gather: () => Promise<T>, said: (slice: T) => string): Promise<T> => {
        try {
          const slice = await gather();
          await line(name, said(slice));
          return slice;
        } catch (error) {
          throw appError("UPSTREAM_FAILURE", `${name}: ${failureSummary(error)}`);
        }
      };
      const search = await part("Search Console", () => gatherSearch(ctx, input), (slice) => slice.connected
        ? `Ends on ${slice.searchConsoleTo ?? dates.to}. ${plural(slice.pagesMoved.up, "page", "pages")} up, ${plural(slice.pagesMoved.down, "page", "pages")} down, ${slice.keywordsMoved.unavailable ? "searches won and lost not known" : `${plural(slice.keywordsMoved.won, "search", "searches")} won and ${plural(slice.keywordsMoved.lost, "search", "searches")} lost`}, ${plural(slice.quickWins.count.now, "quick win", "quick wins")}, ${plural(slice.trackedPages.pages, "tracked page", "tracked pages")}.`
        : "Not connected, so its parts say so.");
      for (const note of search.notes ?? []) await line(note.heading, note.detail, note.failed);
      const analytics = await part("Google Analytics", () => gatherAnalytics(ctx, input), (slice) => slice.connected
        ? `${plural(slice.performance.length, "day", "days")} of totals, ${plural(slice.leads.channels.length, "channel", "channels")} with conversions.`
        : "Not connected, so its parts say so.");
      const market = await part("Visibility and Generative Search", () => gatherMarket(ctx, input), (slice) => `${plural(slice.leaderboards.length, "website", "websites")} on the leaderboards. ${slice.aiSearches ? `${plural(slice.aiAnswers.questions, "tracked AI search", "tracked AI searches")}, ${plural(slice.aiAnswers.checks.length, "check", "checks")}.` : "No tracked AI searches."}`);
      const health = await part("Site health, Microsoft Clarity and Google updates", () => gatherHealth(ctx, input), (slice) => `${plural(slice.siteHealth.audits.length, "site audit", "site audits")}, ${slice.siteHealth.notIndexed === null ? "no page checked with Google yet" : `${plural(slice.siteHealth.notIndexed, "page", "pages")} not indexed`}, ${plural(slice.coreUpdates.length, "core update", "core updates")}. ${slice.clarity ? "Microsoft Clarity connected." : "Microsoft Clarity not connected."}`);

      const body = assembleBody(input, search, analytics, market, health);
      await ctx.runMutation(internal.seoReports.saveGathered, { reportId: args.reportId, body });
      const rows: ReportRow[] = [...search.rows, ...analytics.rows, ...market.rows, ...health.rows];
      const placed = placeRows(rows);
      for (let first = 0; first < placed.length; first += ROWS_A_WRITE) {
        await ctx.runMutation(internal.seoReports.saveRows, { reportId: args.reportId, rows: placed.slice(first, first + ROWS_A_WRITE) });
      }
      const cut = body.cutParts ?? [];
      await line("Saved the parts", `${plural(placed.length, "table row", "table rows")} across the report's tables.${cut.length ? ` Kept the biggest of a longer list in: ${cut.join(", ")}.` : ""}`);
      await ctx.scheduler.runAfter(0, internal.seoReportRun.summaryStep, args);
      return null;
    } catch (error) {
      await line("Gathering stopped", failureSummary(error), true);
      return await fail(ctx, args, `${host}'s SEO Report couldn't be gathered: ${failureSummary(error)}`);
    }
  },
});

/** Each table's rows numbered in the order they came, table by table. */
function placeRows(rows: readonly ReportRow[]): Array<{ at: number; row: ReportRow }> {
  const next = new Map<string, number>();
  return rows.map((row) => {
    const at = next.get(row.part) ?? 0;
    next.set(row.part, at + 1);
    return { at, row };
  });
}

/** The prompt for another try: the last answer and what broke the rules, so only the paragraphs at fault are mended. */
const askedAgain = (prompt: string, last: CheckedSummary) => [
  prompt,
  `Your last answer is below. It broke these rules:\n${last.faults.slice(0, 30).join("\n")}`,
  "Mend only those paragraphs. Keep every other paragraph word for word.",
  JSON.stringify({ paragraphs: last.paragraphs.map((paragraph) => ({ from: paragraph.from.map((item) => item.id), text: paragraph.text })) }),
].join("\n\n");

/** Step 2: the executive summary, from the gathered figures alone, then the report is written. */
export const summaryStep = internalAction({
  args: stepArgs,
  returns: v.null(),
  handler: async (ctx, args): Promise<null> => {
    const held: HeldReport = await ctx.runQuery(internal.seoReports.reportForStep, { reportId: args.reportId });
    if (held && !stillOpen(held)) return null;
    if (!held?.report.body) return await fail(ctx, args, "The report's gathered parts are gone, so no summary was written.");
    const { report, host } = held;
    const body: SeoReportBody = held.report.body;
    const line = async (heading: string, detail: string, failed = false) => {
      await ctx.runMutation(internal.roleRuns.logRunLine, { runId: args.runId, companyId: report.companyId, heading, detail, failed });
    };
    try {
      // Ask Hakken's Head of Strategy writes it (A3), on the model Admin sets for the eye's words where one is set, as
      // the eye's writers do; its own model otherwise.
      const lead: TeamMember | null = await ctx.runQuery(internal.seoReports.summaryWriter, {});
      if (!lead?.isActive) return await fail(ctx, args, `The Head of Strategy ${lead ? "is switched off" : "isn't made"}, so no summary was written.`);
      const wordsModelId: string | null = await ctx.runQuery(internal.aiModels.jobModelIdInternal, { useCase: SEES_MODEL_USE_CASE, companyId: report.companyId });
      const member: TeamMember = wordsModelId ? { ...lead, requestedModelId: wordsModelId } : lead;
      await line("The team", `The Head of Strategy writes the summary${wordsModelId ? `, with ${wordsModelId}, the model set for the eye's words` : ""}.`);
      const updates: PointUpdate[] = await ctx.runQuery(internal.seoReportGatherHealth.updatesForSummary, { ids: body.coreUpdates });
      const rows: PointRows = await ctx.runQuery(internal.seoReports.pointRows, { reportId: args.reportId });
      const business: { sector: string | null; description: string | null } | null = await ctx.runQuery(internal.holdProfiles.businessOfInternal, { companyId: report.companyId, websiteId: report.websiteId });
      const opening = openingOf(body);
      const points = reportPoints(body, rows, updates);
      if (!auditSpeaks(body)) await line("The audit left out", `The newest audit read ${plural(body.siteHealth.pagesRead ?? 0, "page", "pages")}, too few to speak for the website.`);

      // Jev picks the few points worth the owner's time. Without its scores, the first of each kind.
      const judgeRun = { companyId: report.companyId, runId: args.runId };
      const prepared = await prepareReportJudge(ctx, judgeRun);
      const scores = await scorePoints(ctx, judgeRun, prepared, { host, does: business?.description ?? business?.sector ?? "", month: opening }, points);
      const picked = pickPoints(points, scores);
      const chosen = new Set(picked.map((point) => point.id));
      await line(scores.size ? `${DECISION_JUDGE_NAME}'s picks` : `Picked without ${DECISION_JUDGE_NAME}`, [...points].sort((a, b) => (scores.get(b.id) ?? 0) - (scores.get(a.id) ?? 0)).map((point) => `${chosen.has(point.id) ? "In" : "Out"}${scores.size ? ` ${(scores.get(point.id) ?? 0).toFixed(1)}` : ""}: ${point.says}`).join("\n"));
      const items = summaryItems(opening, picked);

      // The agent writes up only those. What it can't get right after the last try is shown in the points' own sentences.
      const run: AskRun = { runId: args.runId, companyId: report.companyId, host };
      const system = [SEO_REPORT_TASK, SEO_REPORT_FIXED].join("\n\n");
      const prompt = summaryPrompt(host, items);
      let best: CheckedSummary = checkSummary({ paragraphs: [] }, items);
      for (let attempt = 0; attempt <= AGAIN && best.faults.length > 0; attempt += 1) {
        try {
          const answer = await ask(ctx, run, member, attempt === 0 ? "the SEO Report's summary" : `the SEO Report's summary, try ${attempt + 1}`, system, best.paragraphs.length ? askedAgain(prompt, best) : prompt, SUMMARY_LIMIT_MS, undefined, false, "LOW", SUMMARY_TOKENS);
          const checked = await heldToPoints(ctx, judgeRun, prepared, checkSummary(answer, items), attempt);
          if (checked.faults.length) await line(`Summary, try ${attempt + 1}, sent back`, checked.faults.slice(0, 12).join(" "), true);
          if (shownSummary(checked, items).stoodIn.length <= shownSummary(best, items).stoodIn.length) best = checked;
        } catch (error) {
          await line(`Summary, try ${attempt + 1}, not written`, failureSummary(error), true);
        }
      }
      const { paragraphs, stoodIn } = shownSummary(best, items);
      if (stoodIn.length) await line("In the points' own words", `After ${AGAIN + 1} tries, these are shown as they were given: ${stoodIn.join(", ")}.`);
      await ctx.runMutation(internal.seoReports.markWritten, { reportId: args.reportId, paragraphs });
      await ctx.scheduler.runAfter(0, internal.seoReports.clearOldReports, {});
      const costUsd: number = await ctx.runQuery(internal.roleRuns.readRunCost, { runId: args.runId });
      await line("The summary", paragraphs.join("\n\n"));
      await finishRun(ctx, args.runId, args.workflowExecutionId, "SUCCESS", `Wrote ${host}'s SEO Report for ${body.dates.from} to ${body.dates.to}, its summary in ${plural(paragraphs.length, "paragraph", "paragraphs")}, for $${costUsd.toFixed(4)}.`);
      return null;
    } catch (error) {
      return await fail(ctx, args, `${host}'s SEO Report wasn't written: ${failureSummary(error)}`);
    }
  },
});
