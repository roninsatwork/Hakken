"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { prepareDecisions, runDecisions, type DecisionResult, type PreparedDecisions, type RunDecisionsDeps } from "./decisionActions";
import type { PageAsk, PageSaid, SearchAsk } from "./utils/topicPagePick";
import { OFFERS_CHECK, type PageCheck } from "./utils/topicPageChecks";

/**
 * Jev's answers for What to do's steps (topical-authority-points-plan-2026-12-09.md, step 2), through the Decisions engine
 * as the build's other questions are (`topicJudge.ts`): the page each topic is for, whether each search a step names belongs on
 * its page, and what each page read has (`utils/topicPageChecks.ts`). An answer of `undefined` means Jev couldn't be reached,
 * so it's asked again later; null means it's switched off or has nothing to act on.
 */

export type StepJudgeRun = { companyId: Id<"companies">; runId?: Id<"agentRuns"> };
const PAGE = "insights.topic-page";
const SEARCH = "insights.topic-search";
const CHECK = "insights.page-check";
/** Asks at once: each its own request, as one request asking several gave every one the same answer (2026-10-09). */
const AT_ONCE = 8;

async function inTurn<A, B>(asks: readonly A[], one: (ask: A) => Promise<B>): Promise<B[]> {
  const out: B[] = [];
  for (let at = 0; at < asks.length; at += AT_ONCE) out.push(...await Promise.all(asks.slice(at, at + AT_ONCE).map(one)));
  return out;
}

/** The questions' modes and the model that answers, looked up once a step: the catalogue's enabled Jev where there is one. */
export async function prepareStepJudge(ctx: ActionCtx, run: StepJudgeRun): Promise<PreparedDecisions> {
  const prepared = await prepareDecisions(ctx, { keys: [PAGE, SEARCH, CHECK], companyId: run.companyId });
  if (!prepared.model) return prepared;
  const jev = await ctx.runQuery(internal.seesFindings.seesJudgeModelInternal, { companyId: run.companyId });
  return jev ? { ...prepared, model: jev } : prepared;
}

/** Whether each kind of question is switched on to act, so nothing is asked for one that isn't. */
export const stepJudgeOn = ({ modes, model }: PreparedDecisions): { pages: boolean; searches: boolean; checks: boolean } => {
  const on = (key: string) => !!model && model.source !== "failsafe" && modes[key] === "ACT";
  return { pages: on(PAGE), searches: on(SEARCH), checks: on(CHECK) };
};

const unreached = (result: DecisionResult | undefined) => !result || result.fallbackReason === "PROVIDER_FAILED";
const likelyOf = (result: DecisionResult | undefined): number | null => (result && result.source !== "RULES" && result.mode === "ACT" && result.answer.kind === "yes-no" ? result.answer.probability ?? null : null);
const runLink = (run: StepJudgeRun) => (run.runId ? { links: { agentRunId: run.runId } } : {});
const yes = () => ({ kind: "yes-no" as const, yes: true });

/** Each topic's page as Jev answered, with how likely each answer was. */
export async function askPages(ctx: ActionCtx, run: StepJudgeRun, prepared: PreparedDecisions, asks: readonly PageAsk[], deps: RunDecisionsDeps = {}): Promise<{ key: string; said: PageSaid | null | undefined }[]> {
  return await inTurn(asks, async (ask) => {
    const result = (await runDecisions(ctx, {
      companyId: run.companyId,
      subject: { kind: "insightTopic", id: ask.key.slice(0, 200) },
      state: ask.state,
      requests: [{ key: PAGE, options: Object.fromEntries(ask.pages.map((page) => [page.page, page.title])), fallback: () => ({ kind: "pick-one" as const, choice: "" }) }],
      ...runLink(run),
      prepared,
    }, deps))[PAGE];
    if (unreached(result)) return { key: ask.key, said: undefined };
    if (!result || result.source === "RULES" || result.answer.kind !== "pick-one") return { key: ask.key, said: null };
    const likely = Object.entries(result.answer.probabilities ?? {}).filter(([, value]) => value >= 0.02).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([choice, value]) => ({ choice, value }));
    return { key: ask.key, said: { choice: result.answer.choice, sure: result.verdict === "ACT", likely } };
  });
}

/** How likely it is that each search belongs on its page, 0 to 1. */
export async function askSearches(ctx: ActionCtx, run: StepJudgeRun, prepared: PreparedDecisions, asks: readonly SearchAsk[], deps: RunDecisionsDeps = {}): Promise<{ key: string; likely: number | null | undefined }[]> {
  return await inTurn(asks, async (ask) => {
    const result = (await runDecisions(ctx, {
      companyId: run.companyId,
      subject: { kind: "topicKeyword", id: ask.key.slice(0, 200) },
      state: ask.state,
      requests: [{ key: SEARCH, fallback: yes }],
      ...runLink(run),
      prepared,
    }, deps))[SEARCH];
    return { key: ask.key, likely: unreached(result) ? undefined : likelyOf(result) };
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
