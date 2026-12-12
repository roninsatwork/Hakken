"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { prepareDecisions, runDecisions, type DecisionResult, type PreparedDecisions, type RunDecisionsDeps } from "./decisionActions";
import { toDecisionAnswer } from "./decisionRegistry";
import { OFFERS_CHECK, type PageCheck } from "./utils/topicPageChecks";

/**
 * Jev's answers through the Decisions engine, as the build's other questions are (`topicJudge.ts`): what each page or piece of
 * text has (`utils/topicPageChecks.ts`), for a key topic's short list and the topical map, and whether each search belongs in a
 * key topic's map. An answer of `undefined` means Jev couldn't be reached, so it's asked again later; null means it's switched
 * off or has nothing to act on. Which page each topic is for, and whether each search belongs on it, were asked for the monthly
 * build's What to do until it stopped being written in advance (advice-in-ask-hakken-2026-12-12.md).
 */

export type StepJudgeRun = { companyId: Id<"companies">; runId?: Id<"agentRuns"> };
const CHECK = "insights.page-check";
const MAP = "insights.map-search";
/** Asks at once: each its own request, as one request asking several gave every one the same answer (2026-10-09). */
const AT_ONCE = 8;

async function inTurn<A, B>(asks: readonly A[], one: (ask: A) => Promise<B>): Promise<B[]> {
  const out: B[] = [];
  for (let at = 0; at < asks.length; at += AT_ONCE) out.push(...await Promise.all(asks.slice(at, at + AT_ONCE).map(one)));
  return out;
}

/** The questions' modes and the model that answers, looked up once a step: the catalogue's enabled Jev where there is one. */
export async function prepareStepJudge(ctx: ActionCtx, run: StepJudgeRun): Promise<PreparedDecisions> {
  const prepared = await prepareDecisions(ctx, { keys: [CHECK, MAP], companyId: run.companyId });
  if (!prepared.model) return prepared;
  const jev = await ctx.runQuery(internal.seesFindings.seesJudgeModelInternal, { companyId: run.companyId });
  return jev ? { ...prepared, model: jev } : prepared;
}

/** Whether each kind of question is switched on to act, so nothing is asked for one that isn't. */
export const stepJudgeOn = ({ modes, model }: PreparedDecisions): { checks: boolean; maps: boolean } => {
  const on = (key: string) => !!model && model.source !== "failsafe" && modes[key] === "ACT";
  return { checks: on(CHECK), maps: on(MAP) };
};

const unreached = (result: DecisionResult | undefined) => !result || result.fallbackReason === "PROVIDER_FAILED";
const likelyOf = (result: DecisionResult | undefined): number | null => (result && result.source !== "RULES" && result.mode === "ACT" && result.answer.kind === "yes-no" ? result.answer.probability ?? null : null);
const runLink = (run: StepJudgeRun) => (run.runId ? { links: { agentRunId: run.runId } } : {});
const yes = () => ({ kind: "yes-no" as const, yes: true });

/** The question a map's searches are asked, as the registry has it: a change to its words asks every search again. */
export const MAP_SEARCH_QUESTION = MAP;

/** Jev's own answer for a figure, by the engine's rule (`toDecisionAnswer`): a yes from 0.5. */
export const jevSaysYes = (likely: number) => {
  const answer = toDecisionAnswer({ type: "noul", noul: likely });
  return answer.kind === "yes-no" && answer.yes;
};

/** A search for a key topic's map, and the business and key topic it's asked for. */
export type MapSearchAsk = { search: string; business: { address: string; does: string }; topic: { name: string; covers: string } };

/**
 * Whether each search is for the business's work in a key topic: false where Jev is sure enough it isn't, true where it is,
 * null where it isn't sure and the search is kept, undefined where it couldn't be reached. With how likely a yes was.
 */
export async function askMapSearches(ctx: ActionCtx, run: StepJudgeRun, prepared: PreparedDecisions, asks: readonly MapSearchAsk[], deps: RunDecisionsDeps = {}): Promise<{ search: string; fits: boolean | null | undefined; likely: number | null }[]> {
  return await inTurn(asks, async (ask) => {
    const result = (await runDecisions(ctx, {
      companyId: run.companyId,
      // A key topic's name and a Google search: well under the 200 characters an id may have.
      subject: { kind: "topicKeyword", id: `${ask.topic.name}|${ask.search}` },
      state: { business: ask.business, topic: ask.topic, search: ask.search },
      requests: [{ key: MAP, fallback: yes }],
      ...runLink(run),
      prepared,
    }, deps))[MAP];
    if (unreached(result)) return { search: ask.search, fits: undefined, likely: null };
    const likely = likelyOf(result);
    if (!result || likely === null || result.answer.kind !== "yes-no") return { search: ask.search, fits: null, likely: null };
    return { search: ask.search, fits: result.verdict === "ACT" ? result.answer.yes : null, likely };
  });
}

/** A page read whole, the business whose page it is, and the search asked about where it's one search and not the checks. */
export type TextAsk = { key: string; business: string; text: string; search?: string };

/**
 * Each check's answer on each whole page, 0 to 1 by its key: every check in one request, as they were tried. With a `search`, the
 * one question is whether the page offers it.
 */
export async function askTexts(ctx: ActionCtx, run: StepJudgeRun, prepared: PreparedDecisions, checks: readonly Pick<PageCheck, "key" | "asks" | "counts">[], asks: readonly TextAsk[], deps: RunDecisionsDeps = {}): Promise<{ key: string; yes: Record<string, number> | null | undefined }[]> {
  return await inTurn(asks, async (ask) => {
    const questions = ask.search === undefined ? checks : [OFFERS_CHECK];
    if (!questions.length) return { key: ask.key, yes: null };
    const results = await runDecisions(ctx, {
      companyId: run.companyId,
      subject: { kind: "topicPage", id: ask.key.slice(0, 200) },
      state: { business: ask.business, ...(ask.search === undefined ? {} : { search: ask.search }), text: ask.text },
      requests: questions.map((check) => ({ key: CHECK, id: check.key, asks: { question: check.asks, guidance: check.counts }, fallback: yes })),
      ...runLink(run),
      prepared,
    }, deps);
    const said = questions.map((check) => ({ key: check.key, result: results[check.key] }));
    if (said.every(({ result }) => unreached(result))) return { key: ask.key, yes: undefined };
    const answered = said.flatMap(({ key, result }) => { const value = likelyOf(result); return value === null ? [] : [[key, value] as const]; });
    return { key: ask.key, yes: answered.length ? Object.fromEntries(answered) : null };
  });
}
