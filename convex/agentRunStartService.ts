import { internal } from "./_generated/api";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import { isBingWebmasterRole, isDataForSeoRole, isGoogleAnalyticsRole, isInsightsRole, isNewsRole, isResearchRole, isSearchConsoleRole } from "./utils/agentRoles";
import { OUTBOX_QUEUE_AGENT } from "./utils/outboxQueueAgent";
import { WIKI_STAFF } from "./wikiStaff";
import { TRANSLATOR } from "./utils/contentTranslator";
import { WATCHER } from "./utils/hakkenWatcher";
import { STAT_REPORTER } from "./utils/statReporter";
import { CARETAKER } from "./utils/hakkenCaretaker";
import { AUTO_CLASSIFIER } from "./utils/autoClassifyAgent";
import { AUTO_SETUP } from "./utils/autoSetupAgent";
import { CLARITY_COLLECTOR } from "./utils/clarityCollectorAgent";
import { SEO_REPORT_ROLE } from "./utils/seoReportShape";

/**
 * How an agent's run starts, once its run record exists: the one decision the
 * Run button (`scheduler.manualRunSchedule`) and a schedule
 * (`workflowEngine.scheduleDispatcher`) both make, so the two cannot drift.
 *
 * They did drift. The Run button learned that a wiki agent's run is its round
 * (`wikiStaffRunActions.ts`: on the model loop the staff "produced a paragraph
 * of text and changed nothing") and that a DataForSEO agent's run is its
 * role's fixed job (`seoAgentRuns.ts`). The schedule path kept sending both to
 * the model. The Collector's schedule was caught on 2026-09-24, when it woke at
 * 09:00 to ask a model that was not there and collected nothing; the wiki
 * staff had the same gap until 2026-09-25, found before any of them had a
 * schedule.
 *
 * - A wiki agent does its round over every wiki, with no model call about it.
 * - A DataForSEO agent does its role's fixed job, with no model call.
 * - The Keyword research agent buys what its lookups wait for (`keywordResearchRun.ts`).
 * - A News agent — the News Collector, the Weekly Digest, the Email Sender —
 *   does its role's fixed job (`newsAgentRunActions.ts`). Until 2026-10-01
 *   every role that could be given went to the DataForSEO job.
 * - The Search Console and Google Analytics Collectors start a run of their
 *   own for each connected website (`searchConsoleAgentRun.ts`,
 *   `googleAnalyticsAgentRun.ts`), with no model call.
 * - The Insights team's agents have no run of their own since the section was
 *   taken out on 4 December 2026 (`insightsRetired.ts`): a run ends at once
 *   and says why.
 * - The Translator translates whatever is still missing (`contentTranslation.ts`).
 * - Auto Classify starts a run of its own for each website with page groups
 *   and pages to sort (`autoClassifyStart.ts`).
 * - Auto Setup does nothing here and says so: it starts from a company's
 *   Websites tab (`autoSetupStart.ts`).
 * - Every other agent is given its objective on the model loop.
 */
export type AgentRunStart = "WIKI_ROUND" | "SEO_JOB" | "RESEARCH_JOB" | "NEWS_JOB" | "SEARCH_CONSOLE_JOB" | "GOOGLE_ANALYTICS_JOB" | "BING_WEBMASTER_JOB" | "INSIGHTS_JOB" | "TRANSLATION_ROUND" | "WATCH_ROUND" | "REPORT_ROUND" | "CARE_ROUND" | "OUTBOX_ROUND" | "AUTO_CLASSIFY_ROUND" | "AUTO_SETUP_FROM_COMPANY" | "CLARITY_JOB" | "MODEL";

export async function startAgentRun(
  ctx: Pick<MutationCtx, "scheduler">,
  args: {
    agent: Pick<Doc<"agents">, "_id" | "systemKey">;
    runId: Id<"agentRuns">;
    workflowExecutionId: Id<"workflowExecutions">;
    /** What the agent is told; only the model loop reads it. */
    objective: string;
    triggerType: "MANUAL" | "SCHEDULE";
    scheduleId?: Id<"schedules">;
    /** The workspace the run belongs to — the model loop's tools are scoped to it. */
    companyId?: Id<"companies">;
    userId?: Id<"users">;
  },
): Promise<AgentRunStart> {
  const { agent, runId, workflowExecutionId } = args;

  const staff = WIKI_STAFF.find((member) => member.systemKey === agent.systemKey);
  if (staff) {
    await ctx.scheduler.runAfter(0, internal.wikiStaffRunActions.runStaffNow, {
      systemKey: staff.systemKey,
      runId,
      workflowExecutionId,
    });
    return "WIKI_ROUND";
  }

  if (agent.systemKey === TRANSLATOR.systemKey) {
    await ctx.scheduler.runAfter(0, internal.contentTranslationActions.runTranslatorNow, { runId, workflowExecutionId });
    return "TRANSLATION_ROUND";
  }

  // The Hakken Watcher Agent: every alert due now (hakken-tasks-plan.md, item 1.3).
  if (agent.systemKey === WATCHER.systemKey) {
    await ctx.scheduler.runAfter(0, internal.hakkenWatcherActions.runWatcherNow, { runId, workflowExecutionId });
    return "WATCH_ROUND";
  }

  // The Caretaker Agent: the daily sweep, now (Phase 5).
  if (agent.systemKey === CARETAKER.systemKey) {
    await ctx.scheduler.runAfter(0, internal.hakkenCaretaker.careForTasks, { runId, workflowExecutionId });
    return "CARE_ROUND";
  }

  // The Outbox Queue Processing Agent: everything waiting in the Outbox, sent now (outbox-and-preferences-plan.md, A2).
  if (agent.systemKey === OUTBOX_QUEUE_AGENT.systemKey) {
    await ctx.scheduler.runAfter(0, internal.outboxQueueRun.processOutboxNow, { runId, workflowExecutionId });
    return "OUTBOX_ROUND";
  }

  // Auto Classify: each website with page groups and pages to sort, a run of its own (auto-classify-plan.md, AC6).
  if (agent.systemKey === CLARITY_COLLECTOR.systemKey) {
    await ctx.scheduler.runAfter(0, internal.clarityAgentRun.runClarityCollectorNow, { runId, workflowExecutionId });
    return "CLARITY_JOB";
  }

  if (agent.systemKey === AUTO_CLASSIFIER.systemKey) {
    await ctx.scheduler.runAfter(0, internal.autoClassifyStart.runAutoClassifyNow, { runId, workflowExecutionId });
    return "AUTO_CLASSIFY_ROUND";
  }

  // Auto Setup starts only from a company's Websites tab (auto-setup-plan.md, decision 1): here its run says so and does nothing.
  if (agent.systemKey === AUTO_SETUP.systemKey) {
    await ctx.scheduler.runAfter(0, internal.autoSetupStart.answerAgentsRun, { runId, workflowExecutionId });
    return "AUTO_SETUP_FROM_COMPANY";
  }

  // The Stat Report Agent: every report due now (item 4.1).
  if (agent.systemKey === STAT_REPORTER.systemKey) {
    await ctx.scheduler.runAfter(0, internal.hakkenStatReporter.runStatReporterNow, { runId, workflowExecutionId });
    return "REPORT_ROUND";
  }

  if (isDataForSeoRole(agent.systemKey)) {
    await ctx.scheduler.runAfter(0, internal.seoAgentRuns.runSeoRoleNow, {
      role: agent.systemKey,
      runId,
      workflowExecutionId,
    });
    return "SEO_JOB";
  }

  if (isResearchRole(agent.systemKey)) {
    await ctx.scheduler.runAfter(0, internal.keywordResearchRun.runKeywordResearchNow, { runId, workflowExecutionId });
    return "RESEARCH_JOB";
  }

  if (isNewsRole(agent.systemKey)) {
    await ctx.scheduler.runAfter(0, internal.newsAgentRunActions.runNewsRoleNow, {
      role: agent.systemKey,
      runId,
      workflowExecutionId,
    });
    return "NEWS_JOB";
  }

  if (isSearchConsoleRole(agent.systemKey)) {
    await ctx.scheduler.runAfter(0, internal.searchConsoleAgentRun.runSearchConsoleCollectorNow, { runId, workflowExecutionId });
    return "SEARCH_CONSOLE_JOB";
  }

  if (isGoogleAnalyticsRole(agent.systemKey)) {
    await ctx.scheduler.runAfter(0, internal.googleAnalyticsAgentRun.runGoogleAnalyticsCollectorNow, { runId, workflowExecutionId });
    return "GOOGLE_ANALYTICS_JOB";
  }

  if (isBingWebmasterRole(agent.systemKey)) {
    await ctx.scheduler.runAfter(0, internal.bingWebmasterAgentRun.runBingCollectorNow, { runId, workflowExecutionId });
    return "BING_WEBMASTER_JOB";
  }

  // The Insights: SEO Report Agent has a run of its own (insights-seo-report-plan-2026-12-07.md, R17): every owned
  // website due its monthly SEO Report gets one. Every other Insights agent's run still ends at once, below.
  if (agent.systemKey === SEO_REPORT_ROLE) {
    await ctx.scheduler.runAfter(0, internal.seoReportRun.runSeoReportsNow, { runId, workflowExecutionId });
    return "INSIGHTS_JOB";
  }

  // The Insights section was taken out on 4 December 2026 (insights-removal-2026-12-04.md): its agents' own runs end at once.
  if (isInsightsRole(agent.systemKey)) {
    await ctx.scheduler.runAfter(0, internal.insightsRetired.closeRetiredRun, { runId, workflowExecutionId });
    return "INSIGHTS_JOB";
  }

  await ctx.scheduler.runAfter(0, internal.agentRuntime.runTriggeredAgentObjective, {
    agentId: agent._id,
    objective: args.objective,
    triggerType: args.triggerType,
    runId,
    ...(args.scheduleId ? { scheduleId: args.scheduleId } : {}),
    workflowExecutionId,
    companyId: args.companyId,
    userId: args.userId,
  });
  return "MODEL";
}
