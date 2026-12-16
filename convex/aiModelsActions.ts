"use node";
import { internalAction, type ActionCtx } from "./_generated/server";
import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  ANTHROPIC_PROVIDER_KEY,
  EMBEDDING_MODEL_USE_CASE,
  GOOGLE_VERTEX_PROVIDER_KEY,
  isSpeechToSpeechModelId,
  OPENAI_PROVIDER_KEY,
  OPENROUTER_PROVIDER_KEY,
  REALTIME_MODEL_USE_CASE,
  TYPESAFE_PROVIDER_KEY,
  GOOGLE_DECISIONS_PROVIDER_KEY,
  DECISION_MODEL_USE_CASE,
} from "./aiModelService";
import { listAnthropicModels } from "./anthropicProviderService";
import { listTypesafeModels } from "./typesafeProviderService";
import { GEMINI_DECISION_INPUT_PRICE_PER_MILLION, GEMINI_DECISION_MODEL_IDS, VERTEX_DECISIONS_LOCATION, vertexDecisionModelOffered } from "./vertexDecisionsService";
import { listOpenAIModels } from "./openaiProviderService";
import { listOpenRouterModels } from "./openrouterProviderService";
import { buildVertexProviderConfig, createVertexGenAIClient, isVertexTextGenerationModel, listVertexModels } from "./vertexProviderService";
import { superAdminAction } from "./tenantFunctions";
import { getErrorMessage } from "./utils/lang";
import { appError } from "./utils/appError";


function getProviderDisplayName(providerKey: string) {
  if (providerKey === GOOGLE_VERTEX_PROVIDER_KEY) return "Google Vertex AI";
  if (providerKey === OPENAI_PROVIDER_KEY) return "OpenAI";
  if (providerKey === ANTHROPIC_PROVIDER_KEY) return "Anthropic";
  if (providerKey === OPENROUTER_PROVIDER_KEY) return "OpenRouter";
  if (providerKey === TYPESAFE_PROVIDER_KEY) return "TypeSafe";
  if (providerKey === GOOGLE_DECISIONS_PROVIDER_KEY) return "Gemini Decision";
  return providerKey;
}

function titleizeModelId(modelId: string) {
  return modelId
    .replace(/[:-]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function getTextGenerationUseCases(modelId: string) {
  const normalized = modelId.toLowerCase();
  const useCases = ["chat", "fast-chat", "agent", "workflow", "report", "router", "title"];
  if (normalized.includes("reason") || normalized.startsWith("o") || normalized.includes("opus") || normalized.includes("sonnet")) {
    useCases.push("reasoning");
  }
  return useCases;
}

function getTextGenerationCapabilities(modelId: string) {
  const normalized = modelId.toLowerCase();
  const capabilities = ["text", "json-mode"];
  if (normalized.includes("reason") || normalized.startsWith("o") || normalized.includes("opus") || normalized.includes("sonnet")) {
    capabilities.push("reasoning");
  }
  if (!normalized.includes("embedding")) {
    capabilities.push("tool-calling");
  }
  return capabilities;
}

/**
 * Text generation unless the id says otherwise.
 *
 * This used to end with an allowlist of name prefixes — `gpt-`, `o1`, `o3`,
 * `o4`, `chatgpt-` — which was the curated list back in one more coat: a model
 * family with a new name would have been dropped from the catalogue without a
 * trace. A name that matches no known non-text marker is text generation, so
 * a family OpenAI names tomorrow arrives without an edit here.
 */
export function isOpenAITextGenerationModel(modelId: string) {
  const normalized = modelId.toLowerCase();
  if (!normalized) return false;
  return !(
    normalized.includes("embedding") ||
    normalized.includes("transcribe") ||
    normalized.includes("tts") ||
    normalized.includes("realtime") ||
    normalized.includes("audio") ||
    normalized.includes("image") ||
    normalized.includes("moderation") ||
    normalized.includes("sora") ||
    normalized.includes("whisper") ||
    normalized.includes("dall")
  );
}

/**
 * What a non-text model is, read off its id.
 *
 * These models used to be dropped from the sync entirely. The catalogue now
 * lists everything the provider owns up to — a model that cannot serve a text
 * job is still a fact about the account — so the id's markers become tags
 * instead of a reason to disappear.
 */
export function getMediaCapabilities(modelId: string) {
  const normalized = modelId.toLowerCase();
  const capabilities: string[] = [];
  if (normalized.includes("image") || normalized.includes("dall")) capabilities.push("image");
  if (normalized.includes("sora") || normalized.includes("veo")) capabilities.push("video");
  if (
    normalized.includes("whisper") ||
    normalized.includes("transcribe") ||
    normalized.includes("tts") ||
    normalized.includes("audio") ||
    normalized.includes("realtime") ||
    normalized.includes("live")
  ) {
    capabilities.push("audio");
  }
  if (normalized.includes("moderation")) capabilities.push("moderation");
  return capabilities;
}

/**
 * Which platform jobs a non-text model can serve, read off its id.
 *
 * Media models used to carry no use cases at all — catalogued as facts about
 * the account that no job could run on. The voice session changed that for
 * exactly one family: a Google text-to-speech model serves the `speech` job,
 * so the Model Defaults screen can offer it. Everything else stays a fact.
 */
export function getMediaModelUseCases(modelId: string) {
  const normalized = modelId.toLowerCase();
  // A speech-to-speech model is the engine behind real-time voice; a
  // text-to-speech model reads a finished answer aloud. Neither generates
  // text, so both would otherwise be catalogued as facts no job can use.
  // The speech-to-speech rule is shared with every surface that opens a
  // spoken session, so the catalogue and the runtime cannot disagree.
  if (isSpeechToSpeechModelId(normalized)) return [REALTIME_MODEL_USE_CASE];
  if (normalized.includes("tts")) return ["speech"];
  return [];
}

export async function syncGoogleVertexModelCatalogue(ctx: ActionCtx) {
  const ai = createVertexGenAIClient();
  const listed = await listVertexModels(ai);

  if (listed.length === 0) {
    throw appError("UPSTREAM_FAILURE", "Vertex AI returned no models.");
  }

  // A Gemini Decision model answers only through the Decisions endpoint, under its own provider
  // (`syncGoogleDecisionsModelCatalogue`); listed here it would be offered for text jobs it can't do.
  const formattedModels = listed.filter((model) => !model.modelId.toLowerCase().startsWith("gemini-decision")).map((model) => {
    const isEmbedding = model.modelId.toLowerCase().includes("embedding");
    const isTextGeneration = !isEmbedding && isVertexTextGenerationModel(model.modelId);
    return {
      modelId: model.modelId,
      providerModelId: model.modelId,
      // Vertex answers with the model id as its display name, so
      // "gemini-2.5-flash" would become the name on screen. Titleizing is a
      // rule applied to whatever comes back, not a table of pretty names to
      // keep in step with Google's releases.
      displayName: titleizeModelId(model.displayName || model.modelId),
      description: model.description,
      // Vertex does not report what a model can do in a form this catalogue
      // uses, so capabilities are derived from the model id — again a rule
      // rather than a list of models to maintain.
      capabilities: isEmbedding
        ? ["embeddings"]
        : isTextGeneration
          ? getTextGenerationCapabilities(model.modelId)
          : getMediaCapabilities(model.modelId),
      // Vertex text models also take audio and images, which the generic
      // text-generation list does not claim. The hardcoded catalogue this
      // replaced said so; dropping it meant no model could be chosen to turn
      // speech into text, and that row became unsettable. Image and video
      // models carry no use cases — catalogued as facts about the account —
      // but a text-to-speech model serves the `speech` job for the voice
      // session.
      supportedUseCases: isEmbedding
        ? [EMBEDDING_MODEL_USE_CASE]
        : isTextGeneration
          ? [...getTextGenerationUseCases(model.modelId), "transcription", "vision"]
          : getMediaModelUseCases(model.modelId),
      // Vertex leaves these unset on the listing. Passing undefined through
      // would clear whatever a model already had, so they are only sent when
      // Vertex actually reports them.
      ...(model.contextWindowTokens ? { contextWindowTokens: model.contextWindowTokens } : {}),
      ...(model.maxOutputTokens ? { maxOutputTokens: model.maxOutputTokens } : {}),
    };
  });

  await ctx.runMutation(internal.aiModels.internalBatchUpsert, {
    providerKey: GOOGLE_VERTEX_PROVIDER_KEY,
    providerDisplayName: "Google Vertex AI",
    models: formattedModels,
  });
  await ctx.runMutation(internal.aiModels.backfillGoogleVertexModelProviders);

  await ctx.runMutation(internal.aiModels.internalUpdateProviderHealth, {
    providerKey: GOOGLE_VERTEX_PROVIDER_KEY,
    displayName: "Google Vertex AI",
    status: "healthy",
    syncStatus: "catalog-synced",
    settings: JSON.stringify({
      lastHealthMessage: `Listed ${formattedModels.length} models from Vertex AI.`,
    }),
  });

  return formattedModels;
}

/**
 * The OpenAI catalogue, asked of OpenAI — all of it.
 *
 * A curated list of twelve model ids used to be merged into whatever the live
 * call returned, and substituted wholesale when the call failed. Same fault as
 * the Vertex list: it silently decided what existed, went stale without saying
 * so, and made a failed sync look like a successful one.
 *
 * The filter that then kept only text-generation models is gone for the same
 * reason. Every model the key can see is catalogued; what kind it is becomes
 * its tags, and models arrive switched off, so listing everything costs
 * nothing but honesty gained.
 */
export async function syncOpenAIModelCatalogue(ctx: ActionCtx) {
  const modelIds = await listOpenAIModels();

  if (modelIds.length === 0) {
    throw appError("UPSTREAM_FAILURE", "OpenAI returned no models.");
  }

  const formattedModels = modelIds.map((modelId) => {
    const base = {
      modelId,
      providerModelId: modelId,
      displayName: titleizeModelId(modelId),
    };
    if (modelId.toLowerCase().includes("embedding")) {
      return {
        ...base,
        description: "OpenAI embedding model available to this API key.",
        capabilities: ["embeddings"],
        supportedUseCases: [EMBEDDING_MODEL_USE_CASE],
      };
    }
    if (!isOpenAITextGenerationModel(modelId)) {
      return {
        ...base,
        description: "OpenAI model available to this API key.",
        capabilities: getMediaCapabilities(modelId),
        supportedUseCases: getMediaModelUseCases(modelId),
      };
    }
    return {
      ...base,
      description: "OpenAI text generation model available to this API key.",
      capabilities: getTextGenerationCapabilities(modelId),
      supportedUseCases: getTextGenerationUseCases(modelId),
    };
  });

  await ctx.runMutation(internal.aiModels.internalBatchUpsert, {
    providerKey: OPENAI_PROVIDER_KEY,
    providerDisplayName: "OpenAI",
    models: formattedModels,
  });

  await ctx.runMutation(internal.aiModels.internalUpdateProviderHealth, {
    providerKey: OPENAI_PROVIDER_KEY,
    displayName: "OpenAI",
    status: "healthy",
    syncStatus: "catalog-synced",
    settings: JSON.stringify({
      lastHealthMessage: `Listed ${formattedModels.length} models from OpenAI.`,
    }),
  });

  return formattedModels;
}

/**
 * The OpenRouter catalogue, with its prices.
 *
 * OpenRouter is the only provider of ours that reports price, context length and
 * modalities per model, so this is the one sync that leaves nothing for an admin
 * to type in. Capabilities come from what OpenRouter says rather than from the
 * shape of the model id — the id-based guess used elsewhere would tag every
 * model in the `openai/` namespace as a reasoning model, because it starts
 * with "o".
 *
 * Every model it publishes is synced. Filtering here would be a hardcoded list
 * in a different coat; models arrive switched off, and the catalogue's search
 * and paging are what make a large list navigable.
 */
export async function syncOpenRouterModelCatalogue(ctx: ActionCtx) {
  const listed = await listOpenRouterModels();

  if (listed.length === 0) {
    throw appError("UPSTREAM_FAILURE", "OpenRouter returned no models.");
  }

  const formattedModels = listed.map((model) => ({
    modelId: model.modelId,
    providerModelId: model.modelId,
    displayName: model.displayName,
    description: model.description,
    capabilities: model.capabilities,
    supportedUseCases: model.supportedUseCases,
    ...(model.contextWindowTokens ? { contextWindowTokens: model.contextWindowTokens } : {}),
    ...(model.maxOutputTokens ? { maxOutputTokens: model.maxOutputTokens } : {}),
    ...(model.inputCostPerMillion !== undefined ? { standardInputCostBelow200k: model.inputCostPerMillion } : {}),
    // OpenRouter has no long-context price tier, so the same rate serves both.
    ...(model.inputCostPerMillion !== undefined ? { standardInputCostAbove200k: model.inputCostPerMillion } : {}),
    ...(model.outputCostPerMillion !== undefined ? { outputResponseCost: model.outputCostPerMillion } : {}),
  }));

  await ctx.runMutation(internal.aiModels.internalBatchUpsert, {
    providerKey: OPENROUTER_PROVIDER_KEY,
    providerDisplayName: "OpenRouter",
    models: formattedModels,
  });

  const pricedCount = formattedModels.filter((model) => model.standardInputCostBelow200k !== undefined).length;
  await ctx.runMutation(internal.aiModels.internalUpdateProviderHealth, {
    providerKey: OPENROUTER_PROVIDER_KEY,
    displayName: "OpenRouter",
    status: "healthy",
    syncStatus: "catalog-synced",
    settings: JSON.stringify({
      lastHealthMessage: `Listed ${formattedModels.length} models from OpenRouter, ${pricedCount} with prices.`,
    }),
  });

  return formattedModels;
}

export async function syncAnthropicModelCatalogue(ctx: ActionCtx) {
  const models = await listAnthropicModels();
  const formattedModels = models.map((model) => ({
    modelId: model.id,
    providerModelId: model.id,
    displayName: model.displayName || titleizeModelId(model.id),
    description: "Anthropic Claude text generation model available to this API key.",
    capabilities: getTextGenerationCapabilities(model.id),
    supportedUseCases: getTextGenerationUseCases(model.id),
  }));

  await ctx.runMutation(internal.aiModels.internalBatchUpsert, {
    providerKey: ANTHROPIC_PROVIDER_KEY,
    providerDisplayName: "Anthropic",
    models: formattedModels,
  });

  return formattedModels;
}

/**
 * TypeSafe models are stamped by what the provider is, not by what their id
 * says. Every model it lists is a judgment model: it can serve the Decisions
 * job and nothing else, and the id-substring rules above (which decide
 * "reasoning" from an "o" or an "opus") have nothing true to say about it.
 */
export async function syncTypesafeModelCatalogue(ctx: ActionCtx) {
  const models = await listTypesafeModels();
  const formattedModels = models.map((model) => ({
    modelId: `${TYPESAFE_PROVIDER_KEY}:${model.id}`,
    providerModelId: model.id,
    displayName: titleizeModelId(model.id),
    description: model.description
      ?? "TypeSafe judgment model: answers yes-or-no, pick-one and how-much questions with a certainty.",
    capabilities: [DECISION_MODEL_USE_CASE],
    supportedUseCases: [DECISION_MODEL_USE_CASE],
  }));

  await ctx.runMutation(internal.aiModels.internalBatchUpsert, {
    providerKey: TYPESAFE_PROVIDER_KEY,
    providerDisplayName: "TypeSafe",
    models: formattedModels,
  });

  return formattedModels;
}

/**
 * Gemini Decision models, looked up by name, as Vertex lists none: each is
 * saved only where Vertex says it's offered to this project, priced at
 * Google's published rate. A judgment model, like TypeSafe's: it serves the
 * Decisions job and nothing else.
 */
export async function syncGoogleDecisionsModelCatalogue(ctx: ActionCtx) {
  const offered: string[] = [];
  for (const model of GEMINI_DECISION_MODEL_IDS) {
    if (await vertexDecisionModelOffered({ model })) offered.push(model);
  }
  if (offered.length === 0) throw appError("UPSTREAM_FAILURE", `Vertex offers no Gemini Decision model in ${VERTEX_DECISIONS_LOCATION}.`);
  const formattedModels = offered.map((model) => ({
    modelId: `${GOOGLE_DECISIONS_PROVIDER_KEY}:${model}`,
    providerModelId: model,
    displayName: titleizeModelId(model),
    description: "Google's judgment model on Vertex: answers yes-or-no, pick-one and how-much questions with a certainty.",
    capabilities: [DECISION_MODEL_USE_CASE],
    supportedUseCases: [DECISION_MODEL_USE_CASE],
    standardInputCostBelow200k: GEMINI_DECISION_INPUT_PRICE_PER_MILLION,
    standardInputCostAbove200k: GEMINI_DECISION_INPUT_PRICE_PER_MILLION,
    outputResponseCost: 0,
  }));

  await ctx.runMutation(internal.aiModels.internalBatchUpsert, {
    providerKey: GOOGLE_DECISIONS_PROVIDER_KEY,
    providerDisplayName: "Gemini Decision",
    models: formattedModels,
  });

  return formattedModels;
}

/**
 * What a sync tells the screen.
 *
 * The whole formatted catalogue used to travel back — hundreds of model records
 * the browser types as `unknown` and never opens. The count is what the screen
 * could use; the catalogue is already in the database by the time this returns.
 */
const modelSyncOutcome = v.object({ synced: v.number() });

export const syncGoogleModels = superAdminAction({
  args: {},
  returns: modelSyncOutcome,
  handler: async (ctx) => {
    try {
      return { synced: (await syncGoogleVertexModelCatalogue(ctx)).length };
    } catch (e: unknown) {
      throw appError("UPSTREAM_FAILURE", `Failed to sync Google Vertex AI models: ${getErrorMessage(e, "Unknown error")}`);
    }
  },
});

export const syncOpenAIModels = superAdminAction({
  args: {},
  returns: modelSyncOutcome,
  handler: async (ctx) => {
    try {
      return { synced: (await syncOpenAIModelCatalogue(ctx)).length };
    } catch (e: unknown) {
      throw appError("UPSTREAM_FAILURE", `Failed to sync OpenAI models: ${getErrorMessage(e, "Unknown error")}`);
    }
  },
});

export const syncOpenRouterModels = superAdminAction({
  args: {},
  returns: modelSyncOutcome,
  handler: async (ctx) => {
    try {
      return { synced: (await syncOpenRouterModelCatalogue(ctx)).length };
    } catch (e: unknown) {
      throw appError("UPSTREAM_FAILURE", `Failed to sync OpenRouter models: ${getErrorMessage(e, "Unknown error")}`);
    }
  },
});

export const syncAnthropicModels = superAdminAction({
  args: {},
  returns: modelSyncOutcome,
  handler: async (ctx) => {
    try {
      return { synced: (await syncAnthropicModelCatalogue(ctx)).length };
    } catch (e: unknown) {
      throw appError("UPSTREAM_FAILURE", `Failed to sync Anthropic models: ${getErrorMessage(e, "Unknown error")}`);
    }
  },
});

export const syncTypesafeModels = superAdminAction({
  args: {},
  returns: modelSyncOutcome,
  handler: async (ctx) => {
    try {
      return { synced: (await syncTypesafeModelCatalogue(ctx)).length };
    } catch (e: unknown) {
      throw appError("UPSTREAM_FAILURE", `Failed to sync TypeSafe models: ${getErrorMessage(e, "Unknown error")}`);
    }
  },
});

export const syncGoogleDecisionsModels = superAdminAction({
  args: {},
  returns: modelSyncOutcome,
  handler: async (ctx) => {
    try {
      return { synced: (await syncGoogleDecisionsModelCatalogue(ctx)).length };
    } catch (e: unknown) {
      throw appError("UPSTREAM_FAILURE", `Failed to sync Gemini Decision models: ${getErrorMessage(e, "Unknown error")}`);
    }
  },
});

export const syncVertexModels = superAdminAction({
  args: {},
  returns: modelSyncOutcome,
  handler: async (ctx) => {
    try {
      return { synced: (await syncGoogleVertexModelCatalogue(ctx)).length };
    } catch (e: unknown) {
      throw appError("UPSTREAM_FAILURE", `Failed to sync Vertex Models: ${getErrorMessage(e, "Unknown error")}`);
    }
  },
});

/**
 * The live provider check, without the person (seven-gaps plan, phase 2).
 * The button and the hourly probe must mean exactly the same thing, so
 * both run this one body: it contacts the provider and records what it
 * found. `testProviderConnection` is this function plus the super-admin door.
 */
export const probeProviderInternal = internalAction({
  args: {
    providerKey: v.string(),
  },
  handler: async (ctx, args): Promise<{ ok: boolean; providerKey: string; message: string }> => {
    const displayName = getProviderDisplayName(args.providerKey);

    try {
      let detail = "";

      if (args.providerKey === GOOGLE_VERTEX_PROVIDER_KEY) {
        // This used to build the credentials object and stop there, then report
        // "healthy" — so the badge meant "the environment variables parse" for
        // Vertex and "the API answered" for the other two. Same word, two very
        // different promises. It now calls Vertex, as the others call theirs.
        const config = buildVertexProviderConfig({
          env: {
            GOOGLE_CLOUD_PROJECT: process.env.GOOGLE_CLOUD_PROJECT,
            GOOGLE_CLOUD_LOCATION: process.env.GOOGLE_CLOUD_LOCATION,
            GOOGLE_CLIENT_EMAIL: process.env.GOOGLE_CLIENT_EMAIL,
            GOOGLE_PRIVATE_KEY: process.env.GOOGLE_PRIVATE_KEY,
          },
        });
        const models = await listVertexModels(createVertexGenAIClient());
        detail = `Connection ok. ${models.length.toLocaleString()} models visible in ${config.project}/${config.location}.`;
      } else if (args.providerKey === OPENAI_PROVIDER_KEY) {
        const models = await listOpenAIModels();
        detail = `Connection ok. ${models.length.toLocaleString()} models visible.`;
      } else if (args.providerKey === ANTHROPIC_PROVIDER_KEY) {
        const models = await listAnthropicModels();
        detail = `Connection ok. ${models.length.toLocaleString()} models visible.`;
      } else if (args.providerKey === OPENROUTER_PROVIDER_KEY) {
        const models = await listOpenRouterModels();
        detail = `Connection ok. ${models.length.toLocaleString()} models visible.`;
      } else if (args.providerKey === TYPESAFE_PROVIDER_KEY) {
        // Listing is free; asking a question is not. The hourly probe runs
        // this body for every enabled provider, so the check must never spend.
        const models = await listTypesafeModels();
        detail = `Connection ok. ${models.length.toLocaleString()} models visible.`;
      } else if (args.providerKey === GOOGLE_DECISIONS_PROVIDER_KEY) {
        // A request with no questions, refused before anything is read, so the check never spends.
        let offered = 0;
        for (const model of GEMINI_DECISION_MODEL_IDS) if (await vertexDecisionModelOffered({ model })) offered += 1;
        if (!offered) throw appError("UPSTREAM_FAILURE", `Vertex offers no Gemini Decision model in ${VERTEX_DECISIONS_LOCATION}.`);
        detail = `Connection ok. ${offered.toLocaleString()} Gemini Decision ${offered === 1 ? "model" : "models"} offered in ${VERTEX_DECISIONS_LOCATION}.`;
      } else {
        throw appError("INVALID_INPUT", `Unsupported provider '${args.providerKey}'.`);
      }

      await ctx.runMutation(internal.aiModels.internalUpdateProviderHealth, {
        providerKey: args.providerKey,
        displayName,
        status: "healthy",
        syncStatus: "connection-ok",
        settings: JSON.stringify({ lastHealthMessage: detail }),
        // Testing a connection used to switch the provider on. A button that
        // reads as a read-only check must not change what the platform runs;
        // enabling is the toggle's job and it is one click away.
      });

      return { ok: true, providerKey: args.providerKey, message: detail };
    } catch (error) {
      const message = getErrorMessage(error, "Unknown error");
      await ctx.runMutation(internal.aiModels.internalUpdateProviderHealth, {
        providerKey: args.providerKey,
        displayName,
        status: "error",
        syncStatus: "connection-error",
        settings: JSON.stringify({ lastHealthMessage: message }),
      });

      return { ok: false, providerKey: args.providerKey, message };
    }
  },
});

export const testProviderConnection = superAdminAction({
  args: {
    providerKey: v.string(),
  },
  returns: v.object({ ok: v.boolean(), providerKey: v.string(), message: v.string() }),
  handler: async (ctx, args): Promise<{ ok: boolean; providerKey: string; message: string }> =>
    await ctx.runAction(internal.aiModelsActions.probeProviderInternal, {
      providerKey: args.providerKey,
    }),
});
