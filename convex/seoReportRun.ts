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
import { briefFor } from "./utils/insightBriefs";
import { INSIGHTS_LEAD_ROLE } from "./utils/agentRoles";
import { SEES_MODEL_USE_CASE } from "./aiModelService";
import { judgeWords, prepareSeesJudge } from "./seesJudge";
import { GROUND_RULES } from "./utils/insightTeam";
import { assembleBody, reportDates, reportWeeks, SEARCH_CONSOLE_ENDS_ON_NEWEST, shiftDay, type GatherInput, type ReportRow, type SeoReportBody } from "./utils/seoReportShape";
import { checkSummary, keepable, pagesNamed, periodDays, READER_RULES, readerFaults, readerPrompt, readerSays, SEO_REPORT_FIXED, SEO_REPORT_TASK, SUMMARY_READING_AGE, summaryDays, summaryFacts, summaryPrompt, summarySentences, withoutWrong, type AuditProblem, type CheckedSummary, type ReaderFault, type SummaryUpdate } from "./utils/seoReportSummary";
import { MOST_READING_AGE } from "./utils/writingRules";
import { appError } from "./utils/appError";

/**
 * The Insights: SEO Report Agent's run (docs/plans/active/insights-seo-report-plan-2026-12-07.md, phases 4 to 6).
 *
 * Its row on Admin's Schedules starts `runSeoReportsNow`, which gives every owned website due its report a run of its
 * own, a few seconds apart. Each website's run has two steps, each booking the next:
 *
 * 1. **Gathering** (`gatherStep`): code reads each part's figures from where its section keeps them. The report never
 *    asks Google (R14). It saves the parts and the table rows.
 * 2. **The summary** (`summaryStep`): Ask Hakken writes the executive summary from the gathered figures alone, as R12
 *    asked: its Head of Strategy writes, on the eye's words model where Admin sets one, the Editor's rules check every
 *    figure and word, Jev reads it for guesses and advice that fits any website, and a second reader checks that each
 *    sentence says what its figures count (ask-hakken-one-team-plan-2026-12-08.md, step 2 and "The summary's rules"). Every figure it names is keyed and filled in from what was gathered, and a summary at fault is asked for
 *    again. Only a summary that passes writes the report (I6).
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

/**
 * The prompt again, with the best answer so far to mend: a paragraph that broke no rule is kept as it was. With no
 * answer to mend (none came back as a list), only what went wrong is said.
 */
const askedAgain = (prompt: string, keyed: readonly string[], faults: readonly string[]) => {
  const said = faults.slice(0, 30).join("\n");
  if (keyed.length === 0) return `${prompt}\n\nYour last answer broke these rules. Write it again, fixing each:\n${said}`;
  return [
    prompt,
    `Your best answer so far is below. It broke these rules:\n${said}`,
    "Mend only the paragraphs named. Keep every other paragraph word for word.",
    JSON.stringify({ paragraphs: keyed }),
  ].join("\n\n");
};

const untrue = (checked: CheckedSummary) => (checked.read ?? []).filter((fault) => fault.kind === "untrue").length;

/** Whether a try beats the best so far: one that may be kept, then the fewer untrue sentences, then the fewer faults. */
function betterSummary(tried: CheckedSummary, best: CheckedSummary): boolean {
  if (keepable(tried) !== keepable(best)) return keepable(tried);
  if (keepable(tried) && untrue(tried) !== untrue(best)) return untrue(tried) < untrue(best);
  if ((tried.paragraphs === null) !== (best.paragraphs === null)) return tried.paragraphs !== null;
  return best.paragraphs === null || tried.faults.length < best.faults.length;
}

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
      const updates: SummaryUpdate[] = await ctx.runQuery(internal.seoReportGatherHealth.updatesForSummary, { ids: body.coreUpdates });
      const facts = summaryFacts(body);
      const days = summaryDays(body, updates);
      const searches: string[] = await ctx.runQuery(internal.seoReports.searchesJustBelowTop, { reportId: args.reportId });
      const problems: AuditProblem[] = await ctx.runQuery(internal.seoReports.worstProblems, { reportId: args.reportId });
      const checks = { periodDays: periodDays(body, updates), pages: pagesNamed(body) };
      const system = [briefFor(INSIGHTS_LEAD_ROLE, lead.instructions), GROUND_RULES, SEO_REPORT_TASK, SEO_REPORT_FIXED].join("\n\n");
      const prompt = summaryPrompt(body, host, facts, updates, searches, problems);
      const run: AskRun = { runId: args.runId, companyId: report.companyId, host };
      // Jev reads a summary the Editor's rules passed, as it reads the eye's words: a guess stated as fact, or a step that
      // would fit any website, sends it back. Unreachable, it passes, and the rules have run.
      const judgeRun = { companyId: report.companyId, runId: args.runId };
      const prepared = await prepareSeesJudge(ctx, judgeRun);
      const figuresForJev = facts.slice(0, 60).map((fact) => ({ what: fact.label, value: fact.value }));
      const jevReads = async (checked: CheckedSummary): Promise<CheckedSummary> => {
        if (!checked.paragraphs || checked.faults.some((fault) => !checked.overAim.includes(fault))) return checked;
        const { says, steps } = summarySentences(checked.paragraphs);
        const why = await judgeWords(ctx, judgeRun, prepared, host, says, steps, figuresForJev);
        if (!why) return checked;
        // Said back like any fault, and keepable on the last try: Jev's view is weighed, never a reason to write no report.
        const fault = `Jev: ${why}`;
        return { ...checked, faults: [...checked.faults, fault], overAim: [...checked.overAim, fault] };
      };
      // The second reader: a fresh ask, told what the writer was given, reads each sentence for whether it's true, clear and
      // of use. Unreachable, the summary stands on the rules and Jev, and the run log says so.
      const secondReads = async (checked: CheckedSummary, attempt: number): Promise<CheckedSummary> => {
        if (!checked.paragraphs || !keepable(checked)) return checked;
        let read: ReaderFault[] | null = null;
        try {
          read = readerFaults(await ask(ctx, run, member, `the second read of the SEO Report's summary, try ${attempt + 1}`, READER_RULES, readerPrompt(prompt, checked, facts), SUMMARY_LIMIT_MS, undefined, false, "LOW", SUMMARY_TOKENS), checked.paragraphs);
        } catch (error) {
          await line("Not read a second time", failureSummary(error), true);
          return checked;
        }
        if (!read) {
          await line("Not read a second time", "The second reader's answer had no list of faults.", true);
          return checked;
        }
        const said = read.map(readerSays);
        return { ...checked, read, faults: [...checked.faults, ...said], overAim: [...checked.overAim, ...said] };
      };
      let best: CheckedSummary = { paragraphs: null, keyed: [], faults: ["No answer came back."], overAim: [] };
      // Whether the model answered at all, on any try: a model that couldn't be asked never broke a rule.
      let answered = false;
      for (let attempt = 0; attempt <= AGAIN && (attempt === 0 || best.faults.length > 0); attempt += 1) {
        let checked: typeof best;
        try {
          const answer = await ask(ctx, run, member, attempt === 0 ? "the SEO Report's summary" : `the SEO Report's summary, try ${attempt + 1}`, system, attempt === 0 ? prompt : askedAgain(prompt, best.keyed, best.faults), SUMMARY_LIMIT_MS, undefined, false, "LOW", SUMMARY_TOKENS);
          answered = true;
          checked = await secondReads(await jevReads(checkSummary(answer, facts, days, checks)), attempt);
        } catch (error) {
          checked = { paragraphs: null, keyed: [], faults: [failureSummary(error)], overAim: [] };
        }
        if (betterSummary(checked, best)) best = checked;
        if (checked.faults.length) await line(`Summary, try ${attempt + 1}, sent back`, checked.faults.slice(0, 12).join(" "), true);
      }
      if (!answered) return await fail(ctx, args, `${host}'s SEO Report wasn't written: the model couldn't be asked for its summary. ${best.faults.slice(0, 3).join(" ")}`);
      if (!best.paragraphs || !keepable(best)) {
        return await fail(ctx, args, `${host}'s SEO Report wasn't written: its summary broke the rules ${AGAIN + 1} times. ${best.faults.slice(0, 6).join(" ")}`);
      }
      const paragraphs = withoutWrong(best);
      if (!paragraphs) return await fail(ctx, args, `${host}'s SEO Report wasn't written: its summary still said something untrue after ${AGAIN + 1} tries. ${(best.read ?? []).map(readerSays).slice(0, 4).join(" ")}`);
      const readLeft = (best.read ?? []).map(readerSays);
      if (readLeft.length) await line("The second reader", `After ${AGAIN + 1} tries, any untrue sentence was cut and the rest kept. ${readLeft.join(" ")}`.slice(0, 1_800));
      const jevLeft = best.overAim.filter((fault) => fault.startsWith("Jev: "));
      const ageLeft = best.overAim.filter((fault) => !fault.startsWith("Jev: ") && !readLeft.includes(fault));
      if (ageLeft.length) await line(`Summary kept over age ${SUMMARY_READING_AGE}`, `Under the checks' line of ${MOST_READING_AGE} after ${AGAIN + 1} tries. ${ageLeft.join(" ")}`);
      if (jevLeft.length) await line("Jev", `Kept after ${AGAIN + 1} tries, though: ${jevLeft.join(" ")}`.slice(0, 900));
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
