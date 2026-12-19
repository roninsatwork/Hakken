import type { ReactNode } from "react";
import { PageHeader } from "@/src/ui/components/screens/PageHeader";
import { DECISION_MODEL_USE_CASE, isJudgmentProvider, SEES_MODEL_USE_CASE } from "@/convex/aiModelService";
import type { StatusTone } from "@/src/ui/components/screens/statusTone";

export type ModelStatusFilter = "active" | "inactive";
export type SyncProviderKey = "google" | "openai" | "anthropic" | "openrouter" | "typesafe" | "google-decisions";

export type GlobalDefaultRow = {
  useCase: string;
  default: {
    modelId: string;
    providerKey: string;
    model: {
      displayName: string;
      modelId: string;
      providerKey: string;
      isEnabled: boolean;
    } | null;
  } | null;
};

/**
 * Which jobs each model is actually handling, keyed by model id.
 *
 * The catalogue used to answer "is this the default?" from the `isDefault` flag
 * on the model row. That flag is real but it is the *fourth* thing the runtime
 * tries: an agent's own choice, then the company's choice for the job, then the
 * platform's choice for the job, and only then the flag. So a starred model
 * could easily be running nothing at all, while the model doing all the work
 * carried no mark.
 *
 * The platform's choices live one row per job in `aiModelDefaults`, which is
 * what `getGlobalModelDefaults` returns and what the Defaults screen edits.
 * Ten rows, so inverting them in the client is cheaper than threading them
 * through the paginated model query.
 */
export function buildDefaultJobsByModelId(
  globalDefaults: { defaults?: GlobalDefaultRow[] } | undefined | null
) {
  const jobsByModelId = new Map<string, string[]>();
  for (const row of globalDefaults?.defaults ?? []) {
    const modelId = row.default?.modelId;
    if (!modelId) continue;
    const existing = jobsByModelId.get(modelId);
    if (existing) existing.push(row.useCase);
    else jobsByModelId.set(modelId, [row.useCase]);
  }
  return jobsByModelId;
}

export function formatModelTag(value: string) {
  return value
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

/**
 * A model's name, as a person would write it.
 *
 * Screens were showing raw ids: a dropdown printed the provider's own
 * identifier while the catalogue showed a readable name for the same model. The
 * provider syncs titleize on the way in, but rows written before that fix still
 * hold the raw id, and a screen should not depend on when someone last pressed
 * Sync.
 *
 * The fallback only fires when the stored name still *looks* like an id: no
 * spaces, and punctuation where words would be. A published name such as
 * "MoonshotAI: Kimi K3" has spaces and is left exactly as it is.
 */
export function formatModelDisplayName(model: {
  friendlyName?: string;
  displayName?: string;
  modelId?: string;
}) {
  const friendly = model.friendlyName?.trim();
  if (friendly) return friendly;

  const displayName = model.displayName?.trim();
  const candidate = displayName || model.modelId?.trim() || "";
  if (!candidate) return "";

  const looksLikeAnId = !candidate.includes(" ") && /[-_/:.]/.test(candidate);
  if (!looksLikeAnId) return candidate;

  return candidate
    .split("/").at(-1)!
    .replace(/[:_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function isSyncProviderKey(value: string): value is SyncProviderKey {
  return value === "google" || value === "openai" || value === "anthropic" || value === "openrouter" || value === "typesafe" || value === "google-decisions";
}

export function getProviderHealthMessage(settings?: string) {
  if (!settings) return "";
  try {
    const parsed = JSON.parse(settings) as { lastHealthMessage?: unknown };
    return typeof parsed.lastHealthMessage === "string" ? parsed.lastHealthMessage : "";
  } catch {
    return "";
  }
}

/**
 * Whether this platform can reach the provider, in words.
 *
 * The screen used to print the stored status verbatim — "healthy", "unknown",
 * "degraded" — as a coloured badge. Those are the database's words, not a
 * reader's, and "healthy" in particular meant two different things: the API
 * answered for two providers, and the environment variables parsed for the
 * third. That second meaning is gone; this is the first.
 */
export function describeProviderStatus(isEnabled: boolean, status?: string) {
  // Catalogue keys, relative to `ai.models.shared` — the screen says the words.
  if (!isEnabled) return "providerStatus.off";
  if (status === "healthy") return "providerStatus.connected";
  if (status === "error") return "providerStatus.notConnected";
  if (status === "degraded") return "providerStatus.degraded";
  return "providerStatus.notChecked";
}

/** The `StatusLabel` tone for the same state: an icon and words, never a colour alone. */
export function describeProviderStatusTone(isEnabled: boolean, status?: string): StatusTone {
  if (!isEnabled) return "neutral";
  if (status === "healthy") return "success";
  if (status === "error") return "danger";
  if (status === "degraded") return "warning";
  return "neutral";
}

/** Returns `undefined` when there is no date — the screen says "Never" in the reader's language. */
export function formatProviderDate(value?: number, locale = "en-GB") {
  if (!value) return undefined;
  return new Intl.DateTimeFormat(locale, {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

export function modelSupportsUseCase(model: { supportedUseCases?: string[] }, useCase: string): boolean {
  // The Decisions job takes any model that can do short text work (it
  // answers in JSON) as well as a judgment model; synced catalogues never
  // list "decision" for a text model. Speech and live-audio models cannot.
  if (useCase === DECISION_MODEL_USE_CASE) {
    return (model.supportedUseCases ?? []).includes(useCase) || modelSupportsUseCase(model, "fast-chat");
  }
  // What Hakken sees: any model that can work as an agent, as the server's rule says (`convex/aiModels.ts`).
  if (useCase === SEES_MODEL_USE_CASE) {
    return (model.supportedUseCases ?? []).includes(useCase) || modelSupportsUseCase(model, "agent");
  }
  return !model.supportedUseCases || model.supportedUseCases.length === 0 || model.supportedUseCases.includes(useCase);
}

/**
 * Returns `undefined` for a record with no provider — the screen says "Legacy"
 * in the reader's language (`ai.models.shared.legacyProvider`). Provider names
 * themselves are brands and stay as configured.
 */
export function getProviderDisplayName(
  providerKey: string | undefined,
  providerNameByKey: Map<string, string> = new Map()
) {
  if (!providerKey) return undefined;
  if (providerKey === "google") return providerNameByKey.get(providerKey) || "Google Vertex AI";
  return providerNameByKey.get(providerKey) || providerKey;
}

export function ModelAdminHeader({
  children,
  icon,
  subtitle,
  title,
}: {
  children?: ReactNode;
  icon: ReactNode;
  subtitle: string;
  title: string;
}) {
  return (
    <PageHeader icon={icon} title={title} description={subtitle} action={children} divider />
  );
}

/**
 * A model's rate, as money someone can compare.
 *
 * The rate is stored **already per million tokens**. This is not a guess:
 * `calculateModelCostUsd` divides token counts by 1,000,000 before applying it,
 * the detail page's own fields are labelled "per 1M tokens", and every synced
 * record carries `inputTokenUnit: "Per 1M tokens"`.
 *
 * This function used to multiply by a million on the way out, on the assumption
 * that the stored figure was per single token. A model priced at 0.075 per
 * million therefore displayed as "£75000.00", and the same helper feeds the
 * Defaults screen, so the cost shown at the point of choosing a model was wrong
 * by the same factor.
 *
 * Dollars, because that is the currency the number is in: the record says
 * `currency: "USD"`, the pricing fields are entered from the provider's own
 * published dollar price, and nothing in the codebase converts. Printing a "£"
 * in front of a dollar figure was the second thing this got wrong. See
 * `docs/plans/active/admin-ux-plan.md` (E2) for why converting here would have
 * disagreed with every other cost figure in the product.
 */
export function formatTokenCost(costPerMillionTokens: number | undefined) {
  if (!costPerMillionTokens || costPerMillionTokens <= 0) return "—";
  // Two decimals reads as money, but the cheap models are priced in fractions of
  // a cent per million — rounding 0.075 to "0.08" would misquote the provider's
  // own published figure. So two decimals minimum, four when the number needs
  // them.
  const amount = new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(costPerMillionTokens);
  return `$${amount}`;
}

/**
 * A model's two prices, said the same wherever they stand side by side. "—" is a price nobody has given. A decision model's
 * answers cost nothing, so its price out is a real $0.00.
 */
export function formatModelPrices(model: { providerKey?: string; standardInputCostBelow200k?: number; outputResponseCost?: number } | undefined) {
  const priceIn = formatTokenCost(model?.standardInputCostBelow200k);
  const isFree = priceIn !== "—" && isJudgmentProvider(model?.providerKey) && !model?.outputResponseCost;
  return { in: priceIn, out: isFree ? "$0.00" : formatTokenCost(model?.outputResponseCost) };
}

/**
 * What each runtime job actually is, in a sentence.
 *
 * The defaults screen asked which model should handle "Router", "Title" and
 * "Transcription" without ever saying what those are. Choosing between a cheap
 * model and a clever one is a real decision, and it cannot be made by someone
 * who does not know what the job is.
 */
export const MODEL_USE_CASE_DESCRIPTION_KEYS: Record<string, string> = {
  chat: "useCases.chat",
  "fast-chat": "useCases.fastChat",
  reasoning: "useCases.reasoning",
  agent: "useCases.agent",
  workflow: "useCases.workflow",
  report: "useCases.report",
  router: "useCases.router",
  title: "useCases.title",
  transcription: "useCases.transcription",
  speech: "useCases.speech",
  realtime: "useCases.realtime",
  embedding: "useCases.embedding",
  vision: "useCases.vision",
  "tool-calling": "useCases.toolCalling",
  decision: "useCases.decision",
  [SEES_MODEL_USE_CASE]: "useCases.theEye",
};

/**
 * The catalogue key for a job's one-sentence description, relative to
 * `ai.models.shared`, or `undefined` for a job this map has never met.
 */
export function describeModelUseCase(useCase: string) {
  return MODEL_USE_CASE_DESCRIPTION_KEYS[useCase];
}
