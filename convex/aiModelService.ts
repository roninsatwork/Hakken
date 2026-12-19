import type { Doc } from "./_generated/dataModel";
import { appError } from "./utils/appError";

/**
 * How many rows of the model catalogue a cost or listing read takes.
 *
 * A truncated catalogue does not fail — it prices the missing models at the
 * default — so the bound sits an order of magnitude above any real catalogue.
 * The largest provider sync in the platform lists a few hundred, and the table
 * is per-provider rather than per-tenant, so it does not grow with customers.
 */
export const MODEL_CATALOG_LIMIT = 2000;


/**
 * Last-resort model identifier, used only when the catalogue holds nothing
 * enabled at all.
 *
 * This is a compiled-in provider model ID and it pins whatever generation was
 * current when it was written — so it is reached only after every
 * catalogue-driven path has been exhausted (see `getFirstEnabledModel`). On any
 * deployment with a single enabled model it is unreachable.
 *
 * It should not exist. The correct behaviour when nothing is configured is to
 * fail with "configure and enable an AI model", because routing to a guessed ID
 * turns a clear configuration error into an opaque provider 404. That change
 * affects agent creation as well as execution and is recorded as outstanding in
 * the plan rather than made as a side effect.
 */
export const SYSTEM_FAILSAFE_MODEL_ID = "gemini-2.5-flash";
/**
 * The embedding model, and the region that serves it.
 *
 * This was `text-embedding-004`, which Google has since retired. Asking for it
 * returned a provider NOT_FOUND, and every caller wraps retrieval in a catch that
 * logs and continues — so the assistant carried on answering with no knowledge
 * attached, confidently and with no sign on any screen that it had stopped
 * consulting anything. Found while verifying company checks against the dev
 * deployment.
 *
 * `text-embedding-005` is the successor and produces 768 dimensions, so the vector
 * index keeps its shape and no schema change is needed. It is regional, though:
 * asked of Vertex, the `global` endpoint offers only `gemini-embedding-2`, while
 * `europe-west2` serves this one. Embeddings therefore pin their own location while
 * generation stays wherever it was — a single global location cannot serve both,
 * and moving generation to a region would strand the Gemini models that are
 * global-only.
 *
 * Changing this model invalidates existing vectors. Embeddings from two different
 * models are not comparable even at the same dimension count, so stored chunks must
 * be re-embedded; matching a new query vector against old stored ones returns
 * confident nonsense, which is worse than returning nothing.
 */
export const GOOGLE_VERTEX_EMBEDDING_MODEL_ID = "text-embedding-005";
export const GOOGLE_VERTEX_EMBEDDING_LOCATION = "europe-west2";
export const GOOGLE_VERTEX_EMBEDDING_DIMENSIONS = 768;
export const GOOGLE_VERTEX_PROVIDER_KEY = "google";
export const OPENAI_PROVIDER_KEY = "openai";
export const ANTHROPIC_PROVIDER_KEY = "anthropic";
export const OPENROUTER_PROVIDER_KEY = "openrouter";
/**
 * TypeSafe is a judgment provider, not a text one. Its models answer typed
 * questions (yes/no, pick-one, score) with probabilities and never write prose,
 * so it can only ever serve the `decision` job. That job takes any model —
 * Hakken must never depend on TypeSafe (Anthony, 2026-09-17); an ordinary
 * text model answers the same questions in JSON with its own estimate of
 * how sure it is. See `docs/plans/active/decisions-typesafe-plan.md`.
 */
export const TYPESAFE_PROVIDER_KEY = "typesafe";
/**
 * Google's Gemini Decision models, asked through Vertex's Decisions endpoint
 * (Anthony, 2026-12-16: "We will be using vertex only for this"; the same day
 * he moved every decision Jev handled over to Decision 2).
 * A judgment provider like TypeSafe: same three kinds of question, answers
 * with probabilities, no prose, so it serves the Decisions job and nothing
 * else. Its own key, not `google`, so no Gemini Decision model is ever
 * offered for a text job and no Gemini text model answers as one.
 */
export const GOOGLE_DECISIONS_PROVIDER_KEY = "google-decisions";
/** The provider's name on screens and in errors. Named here, once, so the name doesn't spread through the code. */
export const GOOGLE_DECISIONS_DISPLAY_NAME = "Gemini Decision";
/**
 * The name run logs give the model that answers the judge's Decisions (`seesFindings.seesJudgeModelInternal` picks
 * it): the eye's checks, Topical Authority's sort and checks, the map's checks and the report's. Jev until 16
 * December 2026. One name here, so the next change of judge is one line.
 */
export const DECISION_JUDGE_NAME = GOOGLE_DECISIONS_DISPLAY_NAME;
/** Providers whose models only answer typed questions with a measured certainty. */
export const JUDGMENT_PROVIDER_KEYS: ReadonlySet<string> = new Set([TYPESAFE_PROVIDER_KEY, GOOGLE_DECISIONS_PROVIDER_KEY]);
export const isJudgmentProvider = (providerKey: string | undefined) => !!providerKey && JUDGMENT_PROVIDER_KEYS.has(providerKey);
export const EMBEDDING_MODEL_USE_CASE = "embedding";
export const REALTIME_MODEL_USE_CASE = "realtime";
export const DECISION_MODEL_USE_CASE = "decision";
/**
 * The words of What Hakken sees on each page, as the job The Eye (Anthony, 21 November 2026: "hydrogen is the cheaper work horse and neon is
 * the thinker"). Code finds what matters on the page and the writer writes it up, which a cheaper model may do while the
 * Insights specialists' own model does their analysis. Empty is a choice, never a gap: each page's specialist then writes
 * with its own model, as before. So neither Sync nor "Set as Default" ever fills it (`JOBS_EMPTY_BY_CHOICE`).
 */
export const SEES_MODEL_USE_CASE = "the-eye";
/** How many days Undo is offered after one model is swapped for another (`modelSwap.ts`). Later, the same swap the other way does it. */
export const MODEL_SWAP_UNDO_DAYS = 7;
/** Jobs whose empty default means "the agent's own model", which only a person sets. */
export const JOBS_EMPTY_BY_CHOICE: ReadonlySet<string> = new Set([SEES_MODEL_USE_CASE]);

/**
 * Can this model actually hold a spoken conversation?
 *
 * Decided from the name by rule, not from a list of ids, so a model released
 * next month is recognised on the next catalogue sync with no code change —
 * the same reason nothing here ever hardcodes a model.
 *
 * OpenAI calls it "realtime", Google calls it "live … native-audio". A live
 * *translate* model is excluded: it renders speech between languages and
 * answers nothing, which is a different job entirely.
 *
 * This is the single rule. The catalogue uses it to decide which models may
 * be chosen for the job, and every surface that opens a spoken session uses
 * it to check what it was handed — a chat model reaching a live audio socket
 * fails at the provider with nothing readable saying why.
 */
export function isSpeechToSpeechModelId(modelId: string) {
  const normalized = modelId.toLowerCase();
  if (normalized.includes("translate")) return false;
  return (
    normalized.includes("realtime") ||
    (normalized.includes("live") && normalized.includes("audio"))
  );
}

/**
 * The jobs a model can be chosen for.
 *
 * `reasoning` was removed: it appeared on the Defaults screen and could be set,
 * but **no runtime call site ever asked for it**. Choosing a model for it did
 * nothing, which is worse than not offering the choice — a setting that appears
 * to work and does not is how a reader loses trust in the rest of the screen.
 *
 * Any `aiModelDefaults` row already written for it is simply never read. If a
 * reasoning path is added later, adding the entry back is all it takes.
 */
export const DEFAULT_MODEL_USE_CASES = [
  "chat",
  "fast-chat",
  "agent",
  "workflow",
  "report",
  "router",
  "title",
  "transcription",
  "speech",
  "vision",
  REALTIME_MODEL_USE_CASE,
  EMBEDDING_MODEL_USE_CASE,
  DECISION_MODEL_USE_CASE,
  SEES_MODEL_USE_CASE,
] as const;

export type AiModelUseCase = (typeof DEFAULT_MODEL_USE_CASES)[number] | string;

type AiModelSelection = Pick<
  Doc<"aiModels">,
  "modelId" | "isDefault" | "isEnabled" | "providerKey" | "providerModelId"
>;

export type ExecutionModelResolution = {
  modelId: string;
  providerKey: string;
  providerModelId: string;
  source: "requested" | "default" | "failsafe";
};

/**
 * The one string the catalogue search reads.
 *
 * A reader might type the friendly name they gave a model, the name the provider
 * publishes, the stable id, or the provider's own id. Those used to live in two
 * separate search indexes whose results had to be merged in memory, which is
 * what stopped the catalogue paging in the database at all.
 *
 * Duplicates are dropped so the field stays small: for a synced model the
 * display name is usually just the titleized id, so all four values collapse to
 * two or three.
 */
export function buildModelSearchText(model: {
  friendlyName?: string;
  displayName?: string;
  modelId?: string;
  providerModelId?: string;
}) {
  const parts = [model.friendlyName, model.displayName, model.modelId, model.providerModelId];
  const seen = new Set<string>();
  for (const part of parts) {
    const trimmed = part?.trim();
    if (!trimmed) continue;
    seen.add(trimmed);
    // Ids are punctuated rather than spaced, and a reader searches for the
    // words inside them. Adding the spaced form means "otter" finds
    // "openai:quiet-otter" without depending on how the index happens to split
    // punctuation.
    const spaced = trimmed.replace(/[:/_.-]+/g, " ").trim();
    if (spaced && spaced !== trimmed) seen.add(spaced);
  }
  return Array.from(seen).join(" ");
}

/**
 * Which providers can actually serve a given job.
 *
 * Phase O made most of this platform provider-neutral, but not all of it, and
 * the difference matters to whoever is choosing a model. Two capabilities are
 * genuinely Google-only:
 *
 * - **embedding**, because the knowledge vector index is built at a fixed 768
 *   dimensions and changing that means re-embedding every document;
 * - **transcription**, because there is no neutral contract for audio.
 *
 * And two jobs need a provider with an *agent* adapter — streaming plus tool
 * calls — which is a higher bar than plain text generation.
 *
 * This lives here rather than in the registries because the screens need it too,
 * and the registries are Node-only. Keeping the answer in one place is what
 * stops the picker and the runtime disagreeing, which is the failure this
 * replaces: the screen offered any model for any job, and the reader found out
 * it could not run when it did not.
 */
// Vision is Google-only the same way transcription is: the other adapters
// refuse non-text content at the boundary, so routing an image to them can
// only ever throw. When a second adapter learns to see, it leaves this set.
const GOOGLE_ONLY_USE_CASES = new Set([EMBEDDING_MODEL_USE_CASE, "transcription", "speech", "vision"]);
/**
 * Real-time voice is one live audio connection to a speech-to-speech model.
 * Both providers publish one: OpenAI's realtime family, and Google's
 * native-audio Live models — which are markedly cheaper per minute. Which is
 * chosen is a Model Defaults decision like every other job.
 */
export const REALTIME_CAPABLE_PROVIDER_KEYS = new Set([
  OPENAI_PROVIDER_KEY,
  GOOGLE_VERTEX_PROVIDER_KEY,
]);
export const AGENT_CAPABLE_USE_CASES = new Set(["agent", "workflow", SEES_MODEL_USE_CASE]);
/**
 * The providers the agent runtime has an adapter for.
 *
 * One list, shared by the registry (which throws for anything else) and the
 * screens (which must not offer what would throw). Two lists drifted once: the
 * dropdown offered a provider's model, and the run refused at its first step.
 */
export const AGENT_CAPABLE_PROVIDER_KEYS = new Set([
  GOOGLE_VERTEX_PROVIDER_KEY,
  ANTHROPIC_PROVIDER_KEY,
  OPENAI_PROVIDER_KEY,
  OPENROUTER_PROVIDER_KEY,
]);

export function canProviderServeUseCase(providerKey: string | undefined, useCase: string) {
  // A model with no provider key is a legacy row, treated as Google everywhere.
  const provider = providerKey ?? GOOGLE_VERTEX_PROVIDER_KEY;

  // TypeSafe's only job is decisions: a judgment model in a text row would
  // throw at the first call. The Decisions job itself takes any model
  // (Anthony's ruling, 2026-09-17: Hakken must never depend on TypeSafe) —
  // a text model answers the same question in JSON with its own estimate of
  // how sure it is.
  if (isJudgmentProvider(provider)) return useCase === DECISION_MODEL_USE_CASE;
  if (useCase === DECISION_MODEL_USE_CASE) return true;

  if (GOOGLE_ONLY_USE_CASES.has(useCase)) return provider === GOOGLE_VERTEX_PROVIDER_KEY;
  if (useCase === REALTIME_MODEL_USE_CASE) return REALTIME_CAPABLE_PROVIDER_KEYS.has(provider);
  if (AGENT_CAPABLE_USE_CASES.has(useCase)) return AGENT_CAPABLE_PROVIDER_KEYS.has(provider);
  return true;
}

/**
 * Why a job's model list is shorter than the catalogue, in a sentence.
 *
 * Empty when there is no restriction. A short list with no explanation reads as
 * a bug; a short list with a reason reads as a constraint.
 */
export function describeUseCaseProviderLimit(useCase: string) {
  if (useCase === EMBEDDING_MODEL_USE_CASE) {
    return "Only Google models can do this job: the searchable index of your documents is built to their shape, and changing it would mean rebuilding every one.";
  }
  if (useCase === "transcription") {
    return "Only Google models can do this job on this platform.";
  }
  if (useCase === REALTIME_MODEL_USE_CASE) {
    return "Only speech-to-speech models can do this job — OpenAI's realtime family, or Google's live native-audio models.";
  }
  if (useCase === "speech") {
    return "Only Google speech models can do this job on this platform — pick one whose name says it does text-to-speech.";
  }
  if (useCase === DECISION_MODEL_USE_CASE) {
    return "Any model can do this job. Gemini Decision and TypeSafe models measure how sure they are. Other models guess, so their answers are trusted a little less.";
  }
  if (AGENT_CAPABLE_USE_CASES.has(useCase)) {
    return "Agents need a model that can use tools while it works, which not every provider offers.";
  }
  return "";
}

export function getActiveDefaultModel(models: AiModelSelection[]) {
  return models.find((model) => model.isDefault && model.isEnabled);
}

/**
 * Any enabled model, when no default is marked.
 *
 * The catalogue is the source of truth for what this deployment can actually
 * call. Reaching past it to a compiled-in identifier means running against a
 * model nobody configured — and, because that identifier pins a generation
 * chosen when it was written, one the provider may since have retired. A
 * retired ID does not fail as "no model configured"; it fails as an opaque 404
 * from the provider, several layers from the cause.
 */
export function getFirstEnabledModel(models: AiModelSelection[]) {
  return models.find((model) => model.isEnabled);
}

export function getDefaultModelId(models: AiModelSelection[]) {
  return getActiveDefaultModel(models)?.modelId
    ?? getFirstEnabledModel(models)?.modelId
    ?? SYSTEM_FAILSAFE_MODEL_ID;
}

function resolveModelMetadata(model: AiModelSelection) {
  return {
    modelId: model.modelId,
    providerKey: model.providerKey ?? GOOGLE_VERTEX_PROVIDER_KEY,
    providerModelId: model.providerModelId ?? model.modelId,
  };
}

export function resolveExecutionModel(args: {
  requestedModelId?: string;
  requestedModel?: AiModelSelection | null;
  defaultModels: AiModelSelection[];
}): ExecutionModelResolution {
  if (args.requestedModelId && args.requestedModel?.isEnabled) {
    return {
      ...resolveModelMetadata(args.requestedModel),
      source: "requested",
    };
  }

  const defaultModel = getActiveDefaultModel(args.defaultModels);
  if (defaultModel) {
    return {
      ...resolveModelMetadata(defaultModel),
      source: "default",
    };
  }

  // Prefer anything the deployment has actually enabled over the compiled-in
  // identifier below. A catalogue with models but no default marked is a
  // configuration gap, not a reason to call a model nobody chose.
  const enabledModel = getFirstEnabledModel(args.defaultModels);
  if (enabledModel) {
    return {
      ...resolveModelMetadata(enabledModel),
      source: "default",
    };
  }

  return {
    modelId: SYSTEM_FAILSAFE_MODEL_ID,
    providerKey: GOOGLE_VERTEX_PROVIDER_KEY,
    providerModelId: SYSTEM_FAILSAFE_MODEL_ID,
    source: "failsafe",
  };
}

export function getExecutionModelPool(models: AiModelSelection[]) {
  const enabledModelIds = models
    .filter((model) => model.isEnabled)
    .map((model) => model.modelId);

  return enabledModelIds.length > 0 ? enabledModelIds : [SYSTEM_FAILSAFE_MODEL_ID];
}

/**
 * Whether a model can be asked to produce text.
 *
 * An embedding model cannot, and asking one to is a provider 404 rather than a
 * graceful refusal. This existed as an assumption in the eval graders, which chose
 * "any other enabled model" — so on a deployment where an embedding model happened
 * to sort first, every model-graded eval failed with a NOT_FOUND that read as a
 * legitimate grading failure.
 *
 * Phrased as an exclusion of embedding-only models rather than a requirement for a
 * `text` capability, because much of the catalogue has no capability metadata at
 * all and requiring it would empty the pool.
 */
export function canGenerateText(model: {
  capabilities?: string[];
  supportedUseCases?: string[];
}) {
  const capabilities = model.capabilities ?? [];
  const useCases = model.supportedUseCases ?? [];

  if (capabilities.includes("text")) return true;
  if (capabilities.includes("embeddings")) return false;
  // A judgment model answers questions with probabilities; it has no prose to
  // give, and asking it for some is a provider error dressed as a grading failure.
  if (capabilities.includes(DECISION_MODEL_USE_CASE)) return false;
  if (useCases.includes(EMBEDDING_MODEL_USE_CASE) && !useCases.includes("chat")) return false;

  return true;
}

export function getProviderQualifiedModelId(providerKey: string, providerModelId: string) {
  return `${providerKey}:${providerModelId}`;
}

export function isGoogleVertexModelId(modelId: string) {
  const normalized = modelId.toLowerCase();

  return normalized.startsWith("gemini-") ||
    normalized.startsWith("text-embedding-") ||
    normalized.startsWith("imagen-") ||
    normalized.startsWith("veo-");
}

export function getGoogleVertexProviderModelId(
  config: Pick<ExecutionModelResolution, "providerKey" | "providerModelId">,
  runtimeLabel = "runtime"
) {
  if (config.providerKey !== GOOGLE_VERTEX_PROVIDER_KEY) {
    throw appError("NOT_CONFIGURED", `AI provider '${config.providerKey}' is configured but ${runtimeLabel} requires a Google Vertex model.`);
  }

  return config.providerModelId;
}

/**
 * A Google Vertex model recorded before the provider key existed reads as
 * having no provider. The catalogue infers it from the model id rather than
 * migrating the rows, so every read of the table agrees on who serves a model.
 */
export function withInferredProvider(model: Doc<"aiModels">): Doc<"aiModels"> {
  if (model.providerKey || !isGoogleVertexModelId(model.modelId)) {
    return model;
  }

  return {
    ...model,
    providerKey: GOOGLE_VERTEX_PROVIDER_KEY,
    providerModelId: model.providerModelId ?? model.modelId,
  };
}

export function withInferredProviders(models: Doc<"aiModels">[]) {
  return models.map(withInferredProvider);
}
