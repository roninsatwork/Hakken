import { describe, expect, test, vi } from "vitest";

import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import type { TypesafeAskResult } from "./typesafeProviderService";
import { judgeDoubts, judgeFits, prepareTopicJudge } from "./topicJudge";
import type { Doubt } from "./utils/topicRules";
import { NOTHING_OWN } from "./utils/topicOwnPages";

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
    return { modelId: "m1", providerKey: "google-decisions", providerModelId: "judge-model", source: "default" };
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

describe("asking Jev whether the business sells each topic", () => {
  const KEY = "insights.topic-fit";
  const topics = [
    { key: "boilers", name: "Boiler repair", searches: ["boiler repair"], pages: [{ website: "plumbs.example", page: "/boilers/" }], own: NOTHING_OWN, sold: false },
    { key: "app-land", name: "App land", searches: ["app land"], pages: [{ website: "rival.example", page: "/work/land-app/" }], own: NOTHING_OWN, sold: false },
    { key: "flaky", name: "Flaky", searches: ["flaky"], pages: [], own: NOTHING_OWN, sold: false },
  ];
  const answering = (choices: Record<string, string>) => vi.fn(async (request: { state: unknown }) => {
    const choice = choices[(request.state as { topic: { name: string } }).topic.name];
    if (!choice) throw new Error("Jev is down");
    return chose(KEY, choice);
  });

  test("each topic is asked once, and one Jev failed on is unsure beside those it answered", async () => {
    const { ctx } = stubCtx({ [KEY]: "ACT" });
    const ask = answering({ "Boiler repair": "sells", "App land": "outside" });
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const judged = await judgeFits(ctx, run, await prepareTopicJudge(ctx, run), context.business, topics, { ask: ask as never });
    warn.mockRestore();
    expect(judged.notAsked).toBeUndefined();
    expect(Object.fromEntries(judged.fits)).toEqual({ boilers: "SELLS", "app-land": "OUTSIDE", flaky: "UNSURE" });
  });

  test("nothing is judged when it's off, when Jev can't be reached, or with no word of what the business does", async () => {
    const ask = answering({});
    const off = stubCtx({}).ctx;
    expect((await judgeFits(off, run, await prepareTopicJudge(off, run), context.business, topics, { ask: ask as never })).notAsked).toBe("MODE_OFF");
    const on = stubCtx({ [KEY]: "ACT" }).ctx;
    const prepared = await prepareTopicJudge(on, run);
    expect((await judgeFits(on, run, prepared, { address: "plumbs.example", does: " " }, topics, { ask: ask as never })).notAsked).toBe("NO_DESCRIPTION");
    expect(ask).not.toHaveBeenCalled();
    const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const failed = await judgeFits(on, run, prepared, context.business, topics, { ask: ask as never });
    warn.mockRestore();
    expect([failed.notAsked, failed.fits.size]).toEqual(["PROVIDER_FAILED", 0]);
  });
});
