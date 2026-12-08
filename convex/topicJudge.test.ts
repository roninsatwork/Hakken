import { describe, expect, test, vi } from "vitest";

import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import type { TypesafeAskResult } from "./typesafeProviderService";
import { judgeDoubts, prepareTopicJudge } from "./topicJudge";
import type { Doubt } from "./utils/topicRules";

/**
 * Jev asked only about the keywords the rules can't place (topical-authority-cheap-plan-2026-12-08.md, "Sort by rules
 * and Jev"), through the Decisions engine, with the rules answering when it's off or fails.
 */

const run = { companyId: "c1" as Id<"companies">, runId: "r1" as Id<"agentRuns"> };
const context = { business: { address: "plumbs.example", does: "Plumbing in Leeds" }, topics: new Map() };

function stubCtx(modes: Record<string, string>) {
  const runQuery = vi.fn(async (_ref: unknown, queryArgs: unknown) => {
    const keys = (queryArgs as { decisionKeys?: string[] })?.decisionKeys;
    if (keys) return Object.fromEntries(keys.map((key) => [key, modes[key] ?? "OFF"]));
    return { modelId: "m1", providerKey: "typesafe", providerModelId: "jev-latest", source: "default" };
  });
  const runMutation = vi.fn(async () => ({ runIds: [], costUsd: 0 }));
  return { ctx: { runQuery, runMutation } as unknown as ActionCtx, runMutation };
}

const chose = (key: string, choice: string): TypesafeAskResult => ({
  model: "jev-latest",
  answers: { [key]: { type: "choice", choice, probabilities: { [choice]: 0.95 }, confidence: 0.95 } } as TypesafeAskResult["answers"],
  usage: { inputTokens: 300, outputTokens: 0 },
});

const doubts: Doubt[] = [
  { kind: "ORPHAN", ask: "plumbs ltd", volume: 90, keywords: ["plumbs ltd"], topics: ["plumbs-ltd"] },
  { kind: "BUSINESS", ask: "game companies uk", volume: 70, keywords: ["game companies uk", "game studios"], topics: ["game-companies-uk"] },
  { kind: "TOPIC", ask: "heating help", volume: 50, keywords: ["heating help"], topics: ["boilers", "radiators"] },
];

describe("asking Jev about doubtful keywords", () => {
  test("each doubt is asked once, and its answer places its keywords", async () => {
    const { ctx, runMutation } = stubCtx({ "seo.keyword-intent": "ACT", "insights.keyword-topic": "ACT" });
    const asked: string[] = [];
    const ask = vi.fn(async (request: { state: unknown; questions: Record<string, unknown> }) => {
      const text = (request.state as { search: { text: string } }).search.text;
      asked.push(text);
      const [key] = Object.keys(request.questions);
      return chose(key as string, ({ "plumbs ltd": "branded", "game companies uk": "irrelevant", "heating help": "topic-b" } as Record<string, string>)[text] ?? "other");
    });
    const prepared = await prepareTopicJudge(ctx, run);
    const judged = await judgeDoubts(ctx, run, prepared, context, doubts, { ask: ask as never });
    expect([...asked].sort()).toEqual(["game companies uk", "heating help", "plumbs ltd"]);
    expect(judged.map((one) => [one.doubt.ask, one.outcome, one.reason])).toEqual([
      ["plumbs ltd", { leftOut: "BRAND", byJev: true }, "JEV"],
      ["game companies uk", { leftOut: "UNRELATED", byJev: true }, "JEV"],
      ["heating help", { topicKey: "radiators", byJev: true }, "JEV"],
    ]);
    // Each answer is recorded with its cost on the build's run.
    const recorded = runMutation.mock.calls.map((call) => (call as unknown[])[1] as { agentRunId?: string; usage?: { inputTokens: number } });
    expect(recorded).toHaveLength(3);
    for (const args of recorded) expect(args).toMatchObject({ agentRunId: "r1", usage: { inputTokens: 300 } });
  });

  test("switched off, nothing is asked and the rules decide", async () => {
    const { ctx } = stubCtx({});
    const ask = vi.fn();
    const prepared = await prepareTopicJudge(ctx, run);
    const judged = await judgeDoubts(ctx, run, prepared, context, doubts, { ask: ask as never });
    expect(ask).not.toHaveBeenCalled();
    expect(judged.map((one) => [one.outcome, one.reason])).toEqual([
      [{ leftOut: "UNRELATED", byJev: false }, "MODE_OFF"],
      [{ leftOut: "UNRELATED", byJev: false }, "MODE_OFF"],
      [{ topicKey: "boilers", byJev: false }, "MODE_OFF"],
    ]);
  });

  test("when Jev fails, the rules decide and nothing throws", async () => {
    const { ctx } = stubCtx({ "seo.keyword-intent": "ACT", "insights.keyword-topic": "ACT" });
    const ask = vi.fn(async () => { throw new Error("Jev is down"); });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const prepared = await prepareTopicJudge(ctx, run);
    const judged = await judgeDoubts(ctx, run, prepared, context, doubts, { ask });
    warn.mockRestore();
    expect(judged.map((one) => [one.outcome, one.reason])).toEqual([
      [{ leftOut: "UNRELATED", byJev: false }, "PROVIDER_FAILED"],
      [{ leftOut: "UNRELATED", byJev: false }, "PROVIDER_FAILED"],
      [{ topicKey: "boilers", byJev: false }, "PROVIDER_FAILED"],
    ]);
  });
});
