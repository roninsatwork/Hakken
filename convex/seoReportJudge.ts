"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { prepareDecisions, runDecisions, type PreparedDecisions, type RunDecisionsDeps } from "./decisionActions";
import type { ReportPoint } from "./utils/seoReportPoints";
import type { CheckedSummary } from "./utils/seoReportSummary";

/**
 * Jev's two answers for the SEO Report's summary, through the Decisions engine as the eye's are (`seesJudge.ts`): how much
 * each point belongs in it, and whether a paragraph says only what its points say. Each is recorded on the report's run
 * and switchable in Admin → Decisions. Switched off or out of reach, the code's own order and checks stand.
 */

export type ReportJudgeRun = { companyId: Id<"companies">; runId: Id<"agentRuns"> };
const POINT_KEY = "insights.report-point";
const WORDS_KEY = "insights.report-words";
/** Points asked at once: each its own request, as one request asking several gave every one the same answer (2026-10-09). */
const AT_ONCE = 5;

/** The Decisions' modes and the model they ask: the catalogue's enabled Jev model where there is one. */
export async function prepareReportJudge(ctx: ActionCtx, run: ReportJudgeRun): Promise<PreparedDecisions> {
  const prepared = await prepareDecisions(ctx, { keys: [POINT_KEY, WORDS_KEY], companyId: run.companyId });
  if (!prepared.model) return prepared;
  const jev = await ctx.runQuery(internal.seesFindings.seesJudgeModelInternal, { companyId: run.companyId });
  return jev ? { ...prepared, model: jev } : prepared;
}

/** Each point's score, 0 to 3. Empty when Jev couldn't score them all: some scored beside some not would pick by luck. */
export async function scorePoints(ctx: ActionCtx, run: ReportJudgeRun, prepared: PreparedDecisions, report: { host: string; does: string; month: string }, points: readonly ReportPoint[], deps: RunDecisionsDeps = {}): Promise<Map<string, number>> {
  const scores = new Map<string, number>();
  if (prepared.modes[POINT_KEY] !== "ACT") return scores;
  for (let at = 0; at < points.length; at += AT_ONCE) {
    await Promise.all(points.slice(at, at + AT_ONCE).map(async (point) => {
      const result = (await runDecisions(ctx, {
        companyId: run.companyId,
        subject: { kind: "reportPoint", id: `${run.runId}:${point.id}` },
        state: { business: { website: report.host, does: report.does }, month: report.month, point: { says: point.says, ...(point.next ? { next: point.next } : {}) } },
        requests: [{ key: POINT_KEY, fallback: () => ({ kind: "score" as const, score: 0 }) }],
        links: { agentRunId: run.runId },
        prepared,
      }, deps))[POINT_KEY];
      if (result.source !== "RULES" && result.answer.kind === "score") scores.set(point.id, result.answer.score);
    }));
  }
  return scores.size === points.length ? scores : new Map();
}

/** The summary with a fault on each paragraph Jev says adds to its points or changes them. */
export async function heldToPoints(ctx: ActionCtx, run: ReportJudgeRun, prepared: PreparedDecisions, checked: CheckedSummary, attempt: number, deps: RunDecisionsDeps = {}): Promise<CheckedSummary> {
  const faults = [...checked.faults];
  const paragraphs = await Promise.all(checked.paragraphs.map(async (paragraph, at) => {
    if (paragraph.faults.length && !paragraph.soft) return paragraph;
    const result = (await runDecisions(ctx, {
      companyId: run.companyId,
      subject: { kind: "reportParagraph", id: `${run.runId}:${attempt}:${at}` },
      state: { points: paragraph.from.map((item) => item.says), paragraph: paragraph.text },
      requests: [{ key: WORDS_KEY, fallback: () => ({ kind: "yes-no" as const, yes: true }) }],
      links: { agentRunId: run.runId },
      prepared,
    }, deps))[WORDS_KEY];
    if (result.verdict !== "ACT" || result.answer.kind !== "yes-no" || result.answer.yes) return paragraph;
    const fault = "adds to its points or changes what they say. Say only what they say.";
    faults.push(`The paragraph from ${paragraph.from.map((item) => item.id).join(", ")} ${fault}`);
    return { ...paragraph, faults: [...paragraph.faults, fault], soft: false };
  }));
  return { ...checked, paragraphs, faults };
}
