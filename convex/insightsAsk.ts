import { v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalQuery, type ActionCtx } from "./_generated/server";
import { generateTextWithResolvedModel } from "./aiProviderRegistry";
import { failureSummary } from "./roleRuns";
import type { TeamMember } from "./insightsTeam";
import { appError } from "./utils/appError";
import { fillFacts, formatFact, type Fact } from "./utils/insightFacts";
import { typedNumbers } from "./utils/insightEditor";
import { GROUND_RULES, SHOP_RULE } from "./utils/insightTeam";
import { stableStringify } from "./utils/lang";

/**
 * How the Insights team asks a model (moved out of `insightsRun.ts` on 12
 * October 2026, when the Keyword cannibalisation agent needed it too): the
 * run's spend limit checked first, the member's own model or the lead's, and
 * every call recorded on the run with its cost — one way for every agent.
 */

/** The run a question is asked in: whose spend it is, and the website it is about. */
export type AskRun = { runId: Id<"agentRuns">; companyId: Id<"companies">; host: string };

/** A website's weekly run, as each of its steps is given it; a shop is read in sales (I40). */
export type InsightsRunArgs = AskRun & { holdId: Id<"companyWebsites">; shop?: boolean; chainBooking?: number; refreshReports?: boolean };

/** What each step of a website's week is started with (`insightsRun.ts`, `insightsRunAfter.ts`, `insightsRunSteps.ts`). */
export const insightsStepArgs = {
  runId: v.id("agentRuns"),
  workflowExecutionId: v.id("workflowExecutions"),
  holdId: v.id("companyWebsites"),
  companyId: v.id("companies"),
  host: v.string(),
  chainBooking: v.optional(v.number()),
  refreshReports: v.optional(v.boolean()),
};

/** The ground rules every brief starts from, with a shop read in sales (I40). */
export const rulesFor = (args: InsightsRunArgs) => (args.shop ? `${GROUND_RULES}\n${SHOP_RULE}` : GROUND_RULES);

/**
 * The longest one question waits for its answer. A model that hasn't
 * answered by then is given up, recorded as failed, and the step goes on
 * without it: on 12 October 2026 a model said nothing for five minutes, its
 * client asked again, and the run was stopped at Convex's ten minutes having
 * saved nothing (insights-one-voice-plan.md phase 0).
 */
export const ASK_LIMIT_MS = 3 * 60 * 1000;

/**
 * The Head of Strategy's own limit: it reads every specialist's findings and
 * calls every service, and writes the most. Its step has the room — the
 * specialists finish about two and a half minutes in — and the step still
 * ends near seven minutes, inside Convex's ten (a run on 12 October 2026 gave
 * it up at three minutes and saved the week without its verdict).
 */
export const LEAD_ASK_LIMIT_MS = 4.5 * 60 * 1000;

/** The answer, or a refusal once `limitMs` has passed. */
export async function within<T>(work: Promise<T>, limitMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(appError("UPSTREAM_FAILURE", `The model gave no answer within ${Math.round(limitMs / 1000)} seconds, so it was given up.`)), limitMs);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** The model a member works with, or the lead's, or the platform's default for agents. */
export async function modelFor(ctx: ActionCtx, args: AskRun, member: TeamMember | undefined) {
  return await ctx.runQuery(internal.aiModels.resolveModelConfigForExecution, {
    ...(member?.requestedModelId ? { requestedModelId: member.requestedModelId } : {}),
    companyId: args.companyId,
    useCase: "agent",
  });
}

/**
 * A run's full successful answer to the same question, rather than a truncated log preview, reused only inside its own
 * company's run; and how often it failed. Moved here from the weekly run's steps when the Insights section was taken
 * out (insights-removal-2026-12-04.md): the eye's writers still ask through `ask`.
 */
export const modelAnswer = internalQuery({
  args: { runId: v.id("agentRuns"), companyId: v.id("companies"), requestKey: v.string() },
  returns: v.object({ answer: v.union(v.string(), v.null()), failures: v.number() }),
  handler: async (ctx, args) => {
    const run = await ctx.db.get(args.runId);
    if (!run || run.companyId !== args.companyId) throw appError("UPSTREAM_FAILURE", "This model answer belongs to another company or run.");
    if (run.status !== "RUNNING" && run.status !== "QUEUED") throw appError("CONFLICT", "This run has stopped; no model is asked again.");
    const rows = await ctx.db.query("agentLogs").withIndex("by_run_request", (q) => q.eq("runId", args.runId).eq("requestKey", args.requestKey)).order("desc").take(3);
    return { answer: rows.find((row) => row.outcome === "SUCCESS" && row.companyId === args.companyId)?.completeResponse ?? null, failures: rows.filter((row) => row.outcome === "FAILED").length };
  },
});

/** Ask the model, record the call and its cost on the run, and give back its JSON (or null). */
export async function ask(ctx: ActionCtx, args: AskRun, member: TeamMember | undefined, what: string, system: string, prompt: string, limitMs: number = ASK_LIMIT_MS, accepts?: (answer: unknown) => boolean, cachedOnly = false, thinkingLevel?: "MINIMAL" | "LOW" | "MEDIUM" | "HIGH", maxOutputTokens?: number): Promise<unknown> {
  const model = await modelFor(ctx, args, member);
  // The system brief and resolved configuration are part of the identity: changed instructions never reuse an old answer.
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(stableStringify({ what, system, prompt, model, temperature: 0.2, ...(thinkingLevel ? { thinkingLevel } : {}), ...(maxOutputTokens ? { maxOutputTokens } : {}) })));
  const requestKey = Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
  const held = await ctx.runQuery(internal.insightsAsk.modelAnswer, { runId: args.runId, companyId: args.companyId, requestKey });
  if (held.answer !== null) {
    const answer = readJson(held.answer);
    if (!accepts || accepts(answer)) return answer;
  }
  if (held.failures >= 2) throw appError("UPSTREAM_FAILURE", `Two recorded attempts failed for ${what}; this run will not ask it again.`);
  if (cachedOnly) throw appError("CONFLICT", `The prepared answer for ${what} is missing or its inputs changed. Previous completed results are kept.`);
  const spend = await ctx.runQuery(internal.roleRuns.runSpendLeft, { runId: args.runId });
  if (spend.limitReached) throw appError("CONFLICT", `The run reached its spend limit ($${spend.spentUsd.toFixed(2)}), so ${what} was not asked.`);
  let text = "";
  let tokens = { input: 0, output: 0 };
  let failed = false;
  try {
    const response = await within(generateTextWithResolvedModel({
      model,
      systemInstruction: system,
      contents: [{ type: "text", text: prompt }],
      temperature: 0.2,
      // How long the model may think, where the caller says: left to the model otherwise.
      ...(thinkingLevel ? { thinkingLevel } : {}),
      // The most it may write, where the caller says: a model that runs on and on is stopped rather than left to fail.
      ...(maxOutputTokens ? { maxOutputTokens } : {}),
    }), limitMs);
    text = response.text ?? "";
    tokens = { input: response.inputTokens ?? 0, output: response.outputTokens ?? 0 };
  } catch (error) {
    failed = true;
    text = failureSummary(error);
  }
  let parsed = failed ? null : readJson(text);
  if (accepts && !accepts(parsed)) parsed = null;
  await ctx.runMutation(internal.roleRuns.recordRunModelCall, {
    runId: args.runId,
    companyId: args.companyId,
    actionContext: `Insights: ${what} for ${args.host}`,
    modelId: model.modelId,
    providerKey: model.providerKey,
    providerModelId: model.providerModelId,
    inputTokens: tokens.input,
    outputTokens: tokens.output,
    promptContent: prompt,
    responseContent: text,
    failed: failed || parsed === null,
    requestKey,
  });
  if (failed) throw appError("UPSTREAM_FAILURE", text);
  if (parsed === null) throw appError("UPSTREAM_FAILURE", `The model did not give a complete valid answer for ${what}.`);
  return parsed;
}

/** A model's JSON answer, its code fences taken off; null when it isn't JSON. */
export function readJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = trimmed.indexOf("{"), end = trimmed.lastIndexOf("}");
  const object = start >= 0 && end > start ? trimmed.slice(start, end + 1) : null;
  for (const candidate of [trimmed, object, object === null ? null : withInnerQuotesEscaped(object)]) {
    if (candidate === null) continue;
    try {
      return JSON.parse(candidate);
    } catch {
      // The next way of reading it.
    }
  }
  return null;
}

/**
 * A model's JSON with the quote marks inside its sentences escaped (2026-11-19): What Hakken sees on Position bands threw
 * a whole press away because the writer wrote `"Your big "door handles" search…"`. Read only when the answer isn't JSON
 * as it stands. Inside a string, a quote mark ends it only when what follows is what JSON allows after a string (a comma,
 * a colon, or the end of a list or an object); any other quote mark is the sentence's own, and is escaped.
 */
export function withInnerQuotesEscaped(text: string): string {
  let out = "";
  let inString = false;
  for (let at = 0; at < text.length; at += 1) {
    const character = text[at];
    if (inString && character === "\\") {
      out += character + (text[at + 1] ?? "");
      at += 1;
      continue;
    }
    if (character !== '"') {
      out += character;
      continue;
    }
    if (!inString) {
      inString = true;
      out += character;
      continue;
    }
    const next = text.slice(at + 1).match(/^\s*(.)/)?.[1];
    if (next === undefined || next === "," || next === ":" || next === "}" || next === "]") {
      inString = false;
      out += character;
    } else {
      out += '\\"';
    }
  }
  return out;
}

/** Facts as a model reads them: each by its key, what it is, its value written out, and its span and country. */
export function factLines(facts: readonly Fact[]) {
  return facts.map((fact) => ({
    key: fact.key,
    what: fact.label,
    value: formatFact(fact),
    ...(fact.from ? { from: fact.from } : {}),
    ...(fact.to ? { to: fact.to } : {}),
    ...(fact.country ? { country: fact.country } : {}),
  }));
}

/** A written line with its figures filled in, or null when it names a figure not held or types one. */
export function filled(text: unknown, facts: ReadonlyMap<string, Fact>): string | null {
  if (typeof text !== "string" || !text.trim()) return null;
  if (typedNumbers(text).length > 0) return null;
  const answer = fillFacts(text.trim(), facts);
  return answer.missing.length > 0 ? null : answer.text;
}

/** Why a written line was left out, for the run's log: a number typed, or a figure Hakken doesn't hold. */
export function whyNotFilled(text: string, facts: ReadonlyMap<string, Fact>): string | null {
  const typed = typedNumbers(text);
  if (typed.length > 0) return `Typed ${typed.join(", ")}.`;
  const missing = fillFacts(text.trim(), facts).missing;
  return missing.length > 0 ? `Named figures not held: ${missing.join(", ")}.` : null;
}

/** A model's lines, each with its figures filled in; those that name a figure not held, or type one, left out. */
export function lines(value: unknown, facts: ReadonlyMap<string, Fact>, most: number): string[] {
  return (Array.isArray(value) ? value : []).map((line) => filled(line, facts)).filter((line): line is string => Boolean(line)).slice(0, most);
}

/** A model's answer as words, trimmed and cut to `most` letters; nothing when it isn't text. */
export const words = (value: unknown, most = 600) => (typeof value === "string" ? value.trim().slice(0, most) : "");
