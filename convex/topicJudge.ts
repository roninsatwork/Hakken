"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { prepareDecisions, runDecisions, type PreparedDecisions, type RunDecisionsDeps } from "./decisionActions";
import { decisionFor, doubtState, outcomeOf, type DoubtOutcome, type JudgedAnswer, type TopicCardForJudging } from "./utils/topicDoubts";
import { fitOf, fitState, fitWithOwn, type TopicFit, type TopicForFit } from "./utils/topicFit";
import type { Doubt } from "./utils/topicRules";

/**
 * Jev's answers for the keywords the rules can't place for sure (topical-authority-cheap-plan-2026-12-08.md, "Sort by
 * rules and Jev"), through the Decisions engine as the eye's are (`seesJudge.ts`): each question fixed in the
 * registry, each answer recorded with its cost on the build's run, each switchable in Admin → Decisions. Asked of the
 * catalogue's enabled Jev model where there is one. A Decision switched off, a provider that fails or an answer not
 * sure enough leaves the rules' answer (`utils/topicDoubts.ts`), and nothing here throws for it.
 */

export type TopicJudgeRun = { companyId: Id<"companies">; runId: Id<"agentRuns"> };

const FIT_KEY = "insights.topic-fit";
const KEYS = ["seo.keyword-intent", "insights.keyword-topic", FIT_KEY];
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

/** Each topic's fit, by its key, and why nothing was asked where nothing was. */
export type JudgedFits = { fits: Map<string, TopicFit>; notAsked?: "NO_DESCRIPTION" | "MODE_OFF" | "NO_MODEL" | "PROVIDER_FAILED" };

/**
 * Whether the business sells each topic (`utils/topicFit.ts`), each topic its own request. With no description of what
 * the business does there's nothing to judge by, so nothing is asked. Where Jev answered some topics and failed on
 * others, those are unsure: a topic nobody judged never gets a step beside topics that were.
 */
export async function judgeFits(ctx: ActionCtx, run: TopicJudgeRun, prepared: PreparedDecisions, business: { address: string; does: string }, topics: readonly TopicForFit[], deps: RunDecisionsDeps = {}): Promise<JudgedFits> {
  if (!business.does.trim()) return { fits: new Map(), notAsked: "NO_DESCRIPTION" };
  if ((prepared.modes[FIT_KEY] ?? "OFF") === "OFF") return { fits: new Map(), notAsked: "MODE_OFF" };
  const fits = new Map<string, TopicFit>();
  let why: JudgedFits["notAsked"] = "PROVIDER_FAILED";
  for (let at = 0; at < topics.length; at += AT_ONCE) {
    await Promise.all(topics.slice(at, at + AT_ONCE).map(async (topic) => {
      try {
        const result = (await runDecisions(ctx, {
          companyId: run.companyId,
          subject: { kind: "insightTopic", id: topic.key.slice(0, 200) },
          state: fitState(topic, business),
          requests: [{ key: FIT_KEY, fallback: () => ({ kind: "pick-one" as const, choice: "other" }) }],
          links: { agentRunId: run.runId },
          prepared,
        }, deps))[FIT_KEY];
        if (result?.fallbackReason) why = result.fallbackReason;
        const fit = fitOf(result ? { acted: result.verdict === "ACT", choice: result.answer.kind === "pick-one" ? result.answer.choice : null, source: result.source } : null);
        if (fit) fits.set(topic.key, fitWithOwn(fit, topic.sold));
      } catch {
        // The engine throws only for a caller's mistake: the topic is counted as one Jev didn't answer.
      }
    }));
  }
  if (!fits.size) return { fits, notAsked: why };
  for (const topic of topics) if (!fits.has(topic.key)) fits.set(topic.key, fitWithOwn("UNSURE", topic.sold));
  return { fits };
}
