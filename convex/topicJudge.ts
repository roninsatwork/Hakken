"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { prepareDecisions, runDecisions, type PreparedDecisions, type RunDecisionsDeps } from "./decisionActions";
import { decisionFor, doubtState, outcomeOf, type DoubtOutcome, type JudgedAnswer, type TopicCardForJudging } from "./utils/topicDoubts";
import type { Doubt } from "./utils/topicRules";

/**
 * Jev's answers for the keywords the rules can't place for sure (topical-authority-cheap-plan-2026-12-08.md, "Sort by
 * rules and Jev"), through the Decisions engine as the eye's are (`seesJudge.ts`): each question fixed in the
 * registry, each answer recorded with its cost on the build's run, each switchable in Admin → Decisions. Asked of the
 * catalogue's enabled Jev model where there is one. A Decision switched off, a provider that fails or an answer not
 * sure enough leaves the rules' answer (`utils/topicDoubts.ts`), and nothing here throws for it.
 */

export type TopicJudgeRun = { companyId: Id<"companies">; runId: Id<"agentRuns"> };

const KEYS = ["seo.keyword-intent", "insights.keyword-topic"];
/** Doubts asked at once: each its own request, as one request asking several gave every one the same answer (2026-10-09). */
const AT_ONCE = 5;

/** The Decisions' modes and the model they ask, looked up once a step. */
export async function prepareTopicJudge(ctx: ActionCtx, run: TopicJudgeRun): Promise<PreparedDecisions> {
  const prepared = await prepareDecisions(ctx, { keys: KEYS, companyId: run.companyId });
  if (!prepared.model) return prepared;
  const jev = await ctx.runQuery(internal.seesFindings.seesJudgeModelInternal, { companyId: run.companyId });
  return jev ? { ...prepared, model: jev } : prepared;
}

/** Why the rules answered a doubt, when they did: switched off, no model, a failure, or Jev not sure. */
export type JudgedDoubt = { doubt: Doubt; outcome: DoubtOutcome; reason: "JEV" | "NOT_SURE" | "MODE_OFF" | "NO_MODEL" | "PROVIDER_FAILED" };

/** Each doubt asked of Jev, a few at once, and where its keywords go. */
export async function judgeDoubts(
  ctx: ActionCtx,
  run: TopicJudgeRun,
  prepared: PreparedDecisions,
  context: { business: { address: string; does: string }; topics: ReadonlyMap<string, TopicCardForJudging> },
  doubts: readonly Doubt[],
  deps: RunDecisionsDeps = {},
): Promise<JudgedDoubt[]> {
  const out: JudgedDoubt[] = [];
  for (let at = 0; at < doubts.length; at += AT_ONCE) {
    out.push(...await Promise.all(doubts.slice(at, at + AT_ONCE).map(async (doubt) => {
      const key = decisionFor(doubt);
      try {
        const results = await runDecisions(ctx, {
          companyId: run.companyId,
          subject: { kind: "topicKeyword", id: doubt.ask.slice(0, 200) },
          state: doubtState(doubt, context.business, context.topics),
          requests: [{ key, fallback: () => ({ kind: "pick-one" as const, choice: "other" }) }],
          links: { agentRunId: run.runId },
          prepared,
        }, deps);
        const result = results[key];
        const answer: JudgedAnswer | null = result
          ? { acted: result.verdict === "ACT", choice: result.answer.kind === "pick-one" ? result.answer.choice : null, source: result.source, ...(result.fallbackReason ? { fallbackReason: result.fallbackReason } : {}) }
          : null;
        const outcome = outcomeOf(doubt, answer);
        const reason: JudgedDoubt["reason"] = outcome.byJev ? "JEV" : (result?.fallbackReason as JudgedDoubt["reason"] | undefined) ?? "NOT_SURE";
        return { doubt, outcome, reason };
      } catch {
        // The engine throws only for a caller's mistake; the rules answer all the same.
        return { doubt, outcome: outcomeOf(doubt, null), reason: "PROVIDER_FAILED" as const };
      }
    })));
  }
  return out;
}
