import { expect, test, vi } from "vitest";

import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { runDecisions } from "./decisionActions";
import { askTexts } from "./topicStepJudge";
import type { TypesafeQuestion } from "./typesafeProviderService";

/** Jev's answers on a page's words, through the Decisions engine. */

const run = { companyId: "c1" as Id<"companies">, runId: "r1" as Id<"agentRuns"> };
const runMutation = vi.fn(async () => ({ runIds: [], costUsd: 0 }));
const ctx = { runQuery: vi.fn(), runMutation } as unknown as ActionCtx;
const prepared = (mode: "ACT" | "OFF") => ({ modes: { "insights.page-check": mode }, model: { modelId: "m1", providerKey: "google-decisions", providerModelId: "judge-model", source: "default" } as never });
const usage = { inputTokens: 300, outputTokens: 0 };

test("a Decision that takes no answers of the caller's refuses them", async () => {
  await expect(runDecisions(ctx, { subject: { kind: "x", id: "y" }, state: {}, prepared: prepared("ACT"), requests: [{ key: "insights.topic-fit", options: { a: null }, fallback: () => ({ kind: "pick-one", choice: "other" }) }] })).rejects.toThrow(/takes no answers/);
});

test("a page is asked every check in one request, each in its own words", async () => {
  const checks = [{ key: "says-price", asks: "Does `text` say a price?", counts: "Any price." }, { key: "says-time", asks: "Does `text` say how long it takes?", counts: "Any length of time." }];
  const ask = vi.fn(async (request: { questions: Record<string, TypesafeQuestion> }) => ({ model: "jev", usage, answers: Object.fromEntries(Object.keys(request.questions).map((id) => [id, { type: "noul" as const, noul: id === "says-price" ? 0.02 : 0.97 }])) }));
  expect(await askTexts(ctx, run, prepared("ACT"), checks, [{ key: "plumbs.example/boilers", business: "Plumbs", text: "We mend boilers." }], { ask })).toEqual([{ key: "plumbs.example/boilers", yes: { "says-price": 0.02, "says-time": 0.97 } }]);
  expect(ask).toHaveBeenCalledTimes(1);
  expect(ask.mock.calls[0]?.[0].questions["says-price"]).toEqual({ type: "noul", instructions: { question: "Does `text` say a price?", guidance: "Any price." } });
  // Switched off there's no answer, and nothing is asked.
  expect(await askTexts(ctx, run, prepared("OFF"), checks, [{ key: "a", business: "Plumbs", text: "x" }], { ask })).toEqual([{ key: "a", yes: null }]);
  expect(ask).toHaveBeenCalledTimes(1);
  const down = vi.fn(async () => { throw new Error("overloaded"); });
  expect(await askTexts(ctx, run, prepared("ACT"), checks, [{ key: "a", business: "Plumbs", text: "x" }], { ask: down })).toEqual([{ key: "a", yes: undefined }]);
});
