import { describe, expect, test, vi } from "vitest";

/**
 * Gemini Decision, asked through Vertex (Anthony, 2026-12-16: "We will be using vertex only for this"). Google's
 * sign-in is faked here, as the Vertex adapter only lends its signed headers, and Vertex itself is a made-up fetch.
 */
vi.mock("./vertexProviderService", async (original) => ({
  ...(await original<typeof import("./vertexProviderService")>()),
  vertexSignedHeaders: async () => new Headers({ Authorization: "Bearer signed-in" }),
}));

import {
  askVertexDecisions,
  googleQuestionNames,
  instructionsText,
  parseVertexDecisionsPayload,
  stateText,
  vertexDecisionModelOffered,
  vertexDecisionsUrl,
} from "./vertexDecisionsService";
import type { TypesafeQuestion } from "./typesafeProviderService";

type FetchStub = (_: RequestInfo | URL, __?: RequestInit) => Promise<Response>;

const env = { GOOGLE_CLOUD_PROJECT: "hakken-test", GOOGLE_CLIENT_EMAIL: "judge@hakken-test.iam", GOOGLE_PRIVATE_KEY: "key" };
const topics = { "topic-a": "Web design", "topic-b": "SEO", none: "None of these" };
const questions: Record<string, TypesafeQuestion> = {
  "insights.map-search": {
    type: "noul",
    instructions: { task: "Is this search about the topic?", guidance: "Say no for jobs." },
  },
  "insights.key-topic": {
    type: "choice",
    instructions: "Which key topic is this?",
    criteria: topics,
  },
};
const answers = {
  mapSearch: { type: "noul", noul: 0.91 },
  keyTopic: { type: "choice", choice: "topic-b", probabilities: { "topic-a": 0.1, "topic-b": 0.85, none: 0.05 }, confidence: 0.7 },
};
// Google answers under the names it was sent, which have no dots.
const answered = { answers: { "insights-map-search": answers.mapSearch, "insights-key-topic": answers.keyTopic }, usage: { total_input_tokens: 483 } };

describe("Gemini Decision on Vertex", () => {
  test("global is asked at Google's main host, us and eu at their own", () => {
    expect(vertexDecisionsUrl("p1", "global")).toBe("https://aiplatform.googleapis.com/v1beta1/projects/p1/locations/global/decisions");
    expect(vertexDecisionsUrl("p1", "us")).toBe("https://aiplatform.us.rep.googleapis.com/v1beta1/projects/p1/locations/us/decisions");
    expect(vertexDecisionsUrl("p1", "eu")).toBe("https://aiplatform.eu.rep.googleapis.com/v1beta1/projects/p1/locations/eu/decisions");
  });

  test("a question's parts become paragraphs under their names, as Google takes instructions only as text", () => {
    expect(instructionsText("Is it spam?")).toBe("Is it spam?");
    expect(instructionsText(["Read the page.", "Is it spam?"])).toBe("Read the page.\n\nIs it spam?");
    expect(instructionsText({ task: "Is it spam?", context: { shop: "Plumbs" } })).toBe('Task: Is it spam?\n\nContext: {"shop":"Plumbs"}');
  });

  test("a question's name loses what Vertex refuses, and two names made the same are kept apart", () => {
    const names = googleQuestionNames(["insights.map-search", "insights-map-search", "has_pricing", "a b/c:d", "x".repeat(80), "x".repeat(81)]);
    expect([...names.values()]).toEqual([
      "insights-map-search",
      "insights-map-search-2",
      "has_pricing",
      "a-b-c-d",
      "x".repeat(64),
      `${"x".repeat(62)}-2`,
    ]);
  });

  test("the state goes as text, and text stays as it is", () => {
    expect(stateText({ search: "web design leeds" })).toBe('{"search":"web design leeds"}');
    expect(stateText("web design leeds")).toBe("web design leeds");
  });

  test("asks every question in one signed request and returns answers with the tokens read", async () => {
    const fetchImpl = vi.fn<FetchStub>(async () => new Response(JSON.stringify(answered), { status: 200 }));
    const result = await askVertexDecisions({ env, fetchImpl, model: "gemini-decision-2", state: { search: "seo agency" }, questions });

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    const [url, init] = fetchImpl.mock.calls[0];
    expect(String(url)).toBe("https://aiplatform.googleapis.com/v1beta1/projects/hakken-test/locations/global/decisions");
    expect(new Headers(init?.headers).get("Authorization")).toBe("Bearer signed-in");
    const body = JSON.parse(String(init?.body));
    expect(body).toEqual({
      model: "gemini-decision-2",
      input: '{"search":"seo agency"}',
      questions: {
        "insights-map-search": { type: "noul", instructions: "Task: Is this search about the topic?\n\nGuidance: Say no for jobs." },
        "insights-key-topic": { type: "choice", instructions: "Which key topic is this?", criteria: topics },
      },
    });
    // Back under Hakken's own names.
    expect(result).toEqual({
      model: "gemini-decision-2",
      answers: { "insights.map-search": answers.mapSearch, "insights.key-topic": answers.keyTopic },
      usage: { inputTokens: 483, outputTokens: 0 },
    });
  });

  test("a blocked input is an error, never an empty answer", () => {
    expect(() => parseVertexDecisionsPayload({ prompt_feedback: { block_reason: "SAFETY" } }, "gemini-decision-2", ["insights.map-search"], questions))
      .toThrow(/blocked the input \(SAFETY\)/);
  });

  test("a question left unanswered is an error naming it", () => {
    expect(() => parseVertexDecisionsPayload({ answers: {} }, "gemini-decision-2", ["insights.map-search"], questions))
      .toThrow(/no answer for 'insights.map-search'/);
  });

  test("an answer of the wrong kind is refused, as TypeSafe's are", () => {
    expect(() => parseVertexDecisionsPayload({ answers: { "insights.map-search": { type: "choice", choice: "yes" } } }, "gemini-decision-2", ["insights.map-search"], questions))
      .toThrow(/answers a 'choice' question, not the 'noul' one asked/);
  });

  test("tokens Google doesn't count are read as none", () => {
    const result = parseVertexDecisionsPayload({ answers: { "insights.map-search": { type: "noul", noul: 0.2 } } }, "gemini-decision-2", ["insights.map-search"], questions);
    expect(result.usage).toEqual({ inputTokens: 0, outputTokens: 0 });
  });

  test("no questions, no request", async () => {
    const fetchImpl = vi.fn<FetchStub>();
    await expect(askVertexDecisions({ env, fetchImpl, model: "gemini-decision-2", state: {}, questions: {} })).rejects.toThrow(/at least one question/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });

  test("whether a model is offered is asked for free: refused as empty means yes, not found means no", async () => {
    const asked = (status: number) => vi.fn<FetchStub>(async () => new Response("{}", { status }));
    const offered = asked(400);
    expect(await vertexDecisionModelOffered({ env, model: "gemini-decision-2", fetchImpl: offered })).toBe(true);
    expect(JSON.parse(String(offered.mock.calls[0][1]?.body))).toEqual({ model: "gemini-decision-2", input: "", questions: {} });
    expect(await vertexDecisionModelOffered({ env, model: "gemini-decision-1", fetchImpl: asked(404) })).toBe(false);
  });

  test("any other answer about a model is an error, never a no", async () => {
    const refused = vi.fn<FetchStub>(async () => new Response("permission denied", { status: 403 }));
    await expect(vertexDecisionModelOffered({ env, model: "gemini-decision-2", fetchImpl: refused })).rejects.toThrow(/Vertex answered 403/);
  });

  test("no Google sign-in, no request", async () => {
    const fetchImpl = vi.fn<FetchStub>();
    await expect(askVertexDecisions({ env: {}, fetchImpl, model: "gemini-decision-2", state: {}, questions })).rejects.toThrow(/GOOGLE_CLIENT_EMAIL/);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});
