import { describe, expect, test, vi } from "vitest";

import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { runDecisions } from "./decisionActions";
import { askPages, askSearches, askTexts } from "./topicStepJudge";
import type { TypesafeQuestion } from "./typesafeProviderService";

/** Jev's answers for What to do's steps, through the Decisions engine. */

const run = { companyId: "c1" as Id<"companies">, runId: "r1" as Id<"agentRuns"> };
const business = { address: "plumbs.example", does: "Plumbing in Leeds" };
const runMutation = vi.fn(async () => ({ runIds: [], costUsd: 0 }));
const ctx = { runQuery: vi.fn(), runMutation } as unknown as ActionCtx;
const prepared = (mode: "ACT" | "ASK_A_PERSON" | "OFF") => ({ modes: { "insights.topic-page": mode, "insights.topic-search": mode, "insights.page-check": mode }, model: { modelId: "m1", providerKey: "typesafe", providerModelId: "jev-latest", source: "default" } as never });
const pageAsk = { key: "boilers", state: { business, searches: ["boiler repair"] }, pages: [{ page: "/boiler-repair/", title: "Boiler Repair" }, { page: "/new-boilers/", title: null }] };
const usage = { inputTokens: 300, outputTokens: 0 };

describe("asking Jev for a topic's page", () => {
  test("the website's pages are the answers beside the question's own, and the likeliest come back", async () => {
    const asked: TypesafeQuestion[] = [];
    const ask = vi.fn(async (request: { questions: Record<string, TypesafeQuestion> }) => {
      asked.push(request.questions["insights.topic-page"] as TypesafeQuestion);
      return { model: "jev", usage, answers: { "insights.topic-page": { type: "choice" as const, choice: "/boiler-repair/", confidence: 0.9, probabilities: { "/boiler-repair/": 0.9, "/new-boilers/": 0.09, "new-page": 0.01 } } } };
    });
    const [answer] = await askPages(ctx, run, prepared("ACT"), [pageAsk], { ask });
    expect(answer).toEqual({ key: "boilers", said: { choice: "/boiler-repair/", sure: true, likely: [{ choice: "/boiler-repair/", value: 0.9 }, { choice: "/new-boilers/", value: 0.09 }] } });
    expect(Object.keys((asked[0] as { criteria: object }).criteria)).toEqual(["/boiler-repair/", "/new-boilers/", "new-page", "not-sold", "other"]);
    expect((asked[0] as { criteria: Record<string, unknown> }).criteria["/boiler-repair/"]).toBe("Boiler Repair");
  });

  test("switched off there's no answer, and out of reach it's left to ask again", async () => {
    const ask = vi.fn(async () => { throw new Error("overloaded"); });
    expect(await askPages(ctx, run, prepared("OFF"), [pageAsk], { ask })).toEqual([{ key: "boilers", said: null }]);
    expect(ask).not.toHaveBeenCalled();
    expect(await askPages(ctx, run, prepared("ACT"), [pageAsk], { ask })).toEqual([{ key: "boilers", said: undefined }]);
  });

  test("a Decision that takes no answers of the caller's refuses them", async () => {
    await expect(runDecisions(ctx, { subject: { kind: "x", id: "y" }, state: {}, prepared: prepared("ACT"), requests: [{ key: "insights.topic-fit", options: { a: null }, fallback: () => ({ kind: "pick-one", choice: "other" }) }] })).rejects.toThrow(/takes no answers/);
  });
});

test("each search is asked on its own whether it belongs on its page", async () => {
  const searchAsk = (search: string) => ({ key: search, state: { business, page: { address: "/boiler-repair/" }, search } });
  const ask = vi.fn(async (request: { state: unknown }) => ({ model: "jev", usage, answers: { "insights.topic-search": { type: "noul" as const, noul: (request.state as { search: string }).search === "boiler repair" ? 0.95 : 0.1 } } }));
  expect(await askSearches(ctx, run, prepared("ACT"), [searchAsk("boiler repair"), searchAsk("other plumber ltd")], { ask })).toEqual([{ key: "boiler repair", likely: 0.95 }, { key: "other plumber ltd", likely: 0.1 }]);
  expect(ask).toHaveBeenCalledTimes(2);
  expect(await askSearches(ctx, run, prepared("OFF"), [searchAsk("boiler repair")], { ask })).toEqual([{ key: "boiler repair", likely: null }]);
  // Set to ask a person, its answer is recorded and no search is left out on it.
  expect(await askSearches(ctx, run, prepared("ASK_A_PERSON"), [searchAsk("other plumber ltd")], { ask })).toEqual([{ key: "other plumber ltd", likely: null }]);
});

test("a page is asked every check in one request, each in its own words", async () => {
  const checks = [{ key: "says-price", asks: "Does `text` say a price?", counts: "Any price." }, { key: "says-time", asks: "Does `text` say how long it takes?", counts: "Any length of time." }];
  const ask = vi.fn(async (request: { questions: Record<string, TypesafeQuestion> }) => ({ model: "jev", usage, answers: Object.fromEntries(Object.keys(request.questions).map((id) => [id, { type: "noul" as const, noul: id === "says-price" ? 0.02 : 0.97 }])) }));
  expect(await askTexts(ctx, run, prepared("ACT"), checks, [{ key: "plumbs.example/boilers", business: "Plumbs", text: "We mend boilers." }], { ask })).toEqual([{ key: "plumbs.example/boilers", yes: { "says-price": 0.02, "says-time": 0.97 } }]);
  expect(ask).toHaveBeenCalledTimes(1);
  expect(ask.mock.calls[0]?.[0].questions["says-price"]).toEqual({ type: "noul", instructions: { question: "Does `text` say a price?", guidance: "Any price." } });
  const down = vi.fn(async () => { throw new Error("overloaded"); });
  expect(await askTexts(ctx, run, prepared("ACT"), checks, [{ key: "a", business: "Plumbs", text: "x" }], { ask: down })).toEqual([{ key: "a", yes: undefined }]);
});
