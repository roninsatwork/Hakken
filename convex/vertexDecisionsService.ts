"use node";

import { GOOGLE_DECISIONS_DISPLAY_NAME, GOOGLE_DECISIONS_PROVIDER_KEY } from "./aiModelService";
import { requestProviderJson, type ProviderFetch } from "./providerHttpService";
import {
  boundedFetch,
  parseTypesafeAnswer,
  type TypesafeAnswer,
  type TypesafeAskResult,
  type TypesafeInstructions,
  type TypesafeQuestion,
} from "./typesafeProviderService";
import { buildVertexProviderConfig, vertexSignedHeaders, type VertexProviderEnv } from "./vertexProviderService";
import { appError } from "./utils/appError";

/**
 * Google's Gemini Decision models, asked through Vertex (Anthony, 2026-12-16:
 * "We will be using vertex only for this").
 *
 * The Decision engine asks it for every Decision whose model is a Gemini
 * Decision one (`decisionActions.runDecisions`), in the shape TypeSafe's
 * asker has. Google's questions are Jev's in all but two ways, both handled
 * here: a question's instructions are text only, and the state is sent as
 * text. Tested against Jev on 16 December 2026 on 1,000 of Ronins' map
 * searches and 200 of its topics, marked blind by a fresh reader.
 *
 * Google's guide, read 2026-12-16 (Preview, Pre-GA terms):
 * https://docs.cloud.google.com/gemini/platform/models/capabilities/decisions/developer-guide
 * `global` is served at `aiplatform.googleapis.com`, `us` and `eu` at their
 * own `.rep` hosts; no single region (europe-west2 and the like) is served.
 * Google's kit only gained `decisions` in 3.2 and Hakken is on 2.x, so the
 * call is made here with headers the Vertex adapter signs (`vertexSignedHeaders`).
 */

/**
 * The Gemini Decision models the catalogue sync looks for. Google lists no
 * Decision models on Vertex, so each is looked up by name and saved only
 * where Vertex says it's offered. Decision 1 isn't offered on Vertex (asked
 * 16 December 2026: "not found"), so only Decision 2 is looked for.
 */
export const GEMINI_DECISION_MODEL_IDS = ["gemini-decision-2"] as const;
export type VertexDecisionLocation = "global" | "us" | "eu";
/** Where Hakken asks: `global` answered in 0.16 seconds at the median on 16 December 2026. */
export const VERTEX_DECISIONS_LOCATION: VertexDecisionLocation = "global";
/**
 * Google's price, US dollars a million tokens read, for `global` (Vertex AI pricing, read 16 December 2026). Nothing is
 * charged for answers, and there's no premium past 200,000 tokens. Sent with the catalogue sync, as OpenRouter's are.
 */
export const GEMINI_DECISION_INPUT_PRICE_PER_MILLION = 0.1;
const PROVIDER_NAME = GOOGLE_DECISIONS_DISPLAY_NAME;

/** Same as Jev's: a Decision sits on a live path and must fail fast so the rule can answer. */
export const VERTEX_DECISIONS_TIMEOUT_MS = 20_000;
/** Same as Jev's: a reply is a few kilobytes of JSON, and anything near this is not an answer. */
export const VERTEX_DECISIONS_MAX_RESPONSE_BYTES = 256 * 1024;

function envFromProcess(): VertexProviderEnv {
  return {
    GOOGLE_CLOUD_PROJECT: process.env.GOOGLE_CLOUD_PROJECT,
    GOOGLE_CLOUD_LOCATION: process.env.GOOGLE_CLOUD_LOCATION,
    GOOGLE_CLIENT_EMAIL: process.env.GOOGLE_CLIENT_EMAIL,
    GOOGLE_PRIVATE_KEY: process.env.GOOGLE_PRIVATE_KEY,
  };
}

const hostFor = (location: VertexDecisionLocation) => (location === "global" ? "aiplatform.googleapis.com" : `aiplatform.${location}.rep.googleapis.com`);

export function vertexDecisionsUrl(project: string, location: VertexDecisionLocation) {
  return `https://${hostFor(location)}/v1beta1/projects/${project}/locations/${location}/decisions`;
}

/**
 * A question's instructions as the text Google takes. Hakken's questions are
 * written as `{ task, context, guidance }`; each part becomes a paragraph
 * under its own name, so nothing the model read from Jev is lost.
 */
export function instructionsText(instructions: TypesafeInstructions): string {
  if (typeof instructions === "string") return instructions;
  if (Array.isArray(instructions)) return instructions.map((part) => (typeof part === "string" ? part : JSON.stringify(part))).join("\n\n");
  return Object.entries(instructions)
    .map(([part, words]) => `${part[0].toUpperCase()}${part.slice(1)}: ${typeof words === "string" ? words : JSON.stringify(words)}`)
    .join("\n\n");
}

/**
 * The name Google is sent for each question. Vertex refuses a name with a dot ("Request contains an invalid
 * argument", 16 December 2026), and every Hakken Decision is named with one (`insights.map-search`), while
 * `insights-map-search` and `insights_map_search` are taken. Each name keeps its letters, digits, dashes and
 * underscores, the rest becoming dashes, and a name made twice gets a number, so the answers map back.
 */
export const VERTEX_QUESTION_NAME_LONGEST = 64;
export function googleQuestionNames(ids: readonly string[]): Map<string, string> {
  const names = new Map<string, string>();
  const taken = new Set<string>();
  for (const id of ids) {
    const plain = id.replace(/[^A-Za-z0-9_-]/g, "-").slice(0, VERTEX_QUESTION_NAME_LONGEST) || "question";
    let name = plain;
    for (let n = 2; taken.has(name); n += 1) name = `${plain.slice(0, VERTEX_QUESTION_NAME_LONGEST - String(n).length - 1)}-${n}`;
    taken.add(name);
    names.set(id, name);
  }
  return names;
}

/** The state as text: Google reads a JSON object sent as a text block as plain data. */
export function stateText(state: unknown): string {
  return typeof state === "string" ? state : JSON.stringify(state);
}

export type VertexDecisionsPayload = {
  answers?: Record<string, unknown>;
  usage?: { total_input_tokens?: unknown };
  prompt_feedback?: { block_reason?: unknown; block_reason_message?: unknown };
};

export async function askVertexDecisions(args: {
  model: string;
  state: unknown;
  questions: Record<string, TypesafeQuestion>;
  location?: VertexDecisionLocation;
  env?: VertexProviderEnv;
  fetchImpl?: ProviderFetch;
  maxAttempts?: number;
}): Promise<TypesafeAskResult> {
  const location = args.location ?? VERTEX_DECISIONS_LOCATION;
  const config = buildVertexProviderConfig({ env: args.env ?? envFromProcess(), location });
  const questionIds = Object.keys(args.questions);
  if (questionIds.length === 0) throw appError("INVALID_INPUT", "A Decisions request needs at least one question.");

  const headers = await vertexSignedHeaders(config);
  headers.set("Content-Type", "application/json");
  const names = googleQuestionNames(questionIds);
  const questions = Object.fromEntries(
    Object.entries(args.questions).map(([id, question]) => [names.get(id)!, { ...question, instructions: instructionsText(question.instructions) }]),
  );
  // 429 and 5xx are retried by the house policy; the attempts stay few, as a
  // Decision sits on a live path and the rule answering beats a long wait.
  const payload = await requestProviderJson({
    providerKey: GOOGLE_DECISIONS_PROVIDER_KEY,
    providerName: PROVIDER_NAME,
    operation: "decisions",
    fetchImpl: boundedFetch(args.fetchImpl ?? fetch, VERTEX_DECISIONS_MAX_RESPONSE_BYTES),
    url: vertexDecisionsUrl(config.project, location),
    init: {
      method: "POST",
      headers,
      body: JSON.stringify({ model: args.model, input: stateText(args.state), questions }),
      signal: AbortSignal.timeout(VERTEX_DECISIONS_TIMEOUT_MS),
    },
    retryPolicy: { maxAttempts: args.maxAttempts ?? 3 },
  }) as VertexDecisionsPayload;
  return parseVertexDecisionsPayload(payload, args.model, questionIds, args.questions, names);
}

/** Only answers the caller can act on, checked against the questions asked, as TypeSafe's are. */
export function parseVertexDecisionsPayload(
  payload: VertexDecisionsPayload,
  model: string,
  questionIds: string[],
  questions: Record<string, TypesafeQuestion>,
  /** Each question's name as Google was sent it, where it differs from Hakken's. */
  names: ReadonlyMap<string, string> = new Map(),
): TypesafeAskResult {
  // A blocked input comes back as a success with no answers, and the reason beside it.
  if (payload.prompt_feedback?.block_reason) {
    throw appError("UPSTREAM_FAILURE", `Gemini Decision blocked the input (${String(payload.prompt_feedback.block_reason)}).`);
  }
  const rawAnswers = payload.answers ?? {};
  const answers: Record<string, TypesafeAnswer> = {};
  for (const id of questionIds) {
    const sent = names.get(id) ?? id;
    if (!(sent in rawAnswers)) throw appError("UPSTREAM_FAILURE", `Gemini Decision returned no answer for '${id}'.`);
    answers[id] = parseTypesafeAnswer(id, rawAnswers[sent], questions[id]);
  }
  const inputTokens = payload.usage?.total_input_tokens;
  return {
    model,
    answers,
    usage: { inputTokens: typeof inputTokens === "number" && Number.isFinite(inputTokens) ? inputTokens : 0, outputTokens: 0 },
  };
}

/**
 * Whether Vertex offers a Gemini Decision model to this project, without
 * paying for an answer: a request with no questions, which Vertex refuses
 * before reading anything. A model it offers is refused for the empty
 * question list (400); one it doesn't is refused as not found (404).
 * Vertex has no free read of a Decision model's own record: that read says
 * "not found" for Decision 2 as well (16 December 2026).
 */
export async function vertexDecisionModelOffered(args: {
  model: string;
  location?: VertexDecisionLocation;
  env?: VertexProviderEnv;
  fetchImpl?: ProviderFetch;
}): Promise<boolean> {
  const location = args.location ?? VERTEX_DECISIONS_LOCATION;
  const config = buildVertexProviderConfig({ env: args.env ?? envFromProcess(), location });
  const headers = await vertexSignedHeaders(config);
  headers.set("Content-Type", "application/json");
  const response = await (args.fetchImpl ?? fetch)(vertexDecisionsUrl(config.project, location), {
    method: "POST",
    headers,
    body: JSON.stringify({ model: args.model, input: "", questions: {} }),
    signal: AbortSignal.timeout(VERTEX_DECISIONS_TIMEOUT_MS),
  });
  if (response.status === 400) return true;
  if (response.status === 404) return false;
  // Anything else (a sign-in refused, Google down) is no answer about the model, so it's an error, not a "no".
  throw appError("UPSTREAM_FAILURE", `Gemini Decision: Vertex answered ${response.status} when ${args.model} was looked for: ${(await response.text()).slice(0, 200)}`);
}
