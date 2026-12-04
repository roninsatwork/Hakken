/**
 * The assistant's definition (docs/plans/active/assistant-foundation-plan.md,
 * item 4): the built-in agent every door answers through — Ask Hakken first,
 * Telegram later. Plain code, free of any Convex function, like the
 * Translator's (`contentTranslator.ts`), so the server and the screens can
 * both read it.
 *
 * Its own prompt starts empty on purpose. What it says it is comes from the
 * platform's prompt and the company's, exactly as typed Ask Hakken was told,
 * so moving Ask Hakken onto it changes nothing a person is told; an
 * administrator can add to it on the Agents screen like any agent's.
 */
export const HAKKEN_ASSISTANT = {
  systemKey: "ASSISTANT",
  // Its name carries the platform's — "The Hakken Assistant Agent" here
  // (hakken-tasks-plan.md, across all of it) — read from Settings each time
  // it is kept in step, so a clone that renames the platform renames it too.
  nameFor: (platformName: string) => `The ${platformName} Assistant Agent`,
  description:
    "Answers the people who ask the platform's assistant, from what the platform knows — the company's wiki and documents, the platform's own, its memories and its rules — and, as its tools grow, looks things up and does things with a person's yes. Every door answers through it: typed and spoken today, Telegram next. It answers conversations, so it has no Run of its own; switched off, the assistant says so rather than answering.",
  standingObjective: "Answer the people who ask the platform's assistant, from what the platform knows.",
  /** Its model is the chat job's, from Model Defaults, unless a conversation chooses another. */
  modelUseCase: "chat",
} as const;

/** The connector holding the Assistant's company-figures tools (item 7; `toolConnectorDefinitions.ts`). */
export const COMPANY_FIGURES_CONNECTOR_KEY = "assistant-figures";

/** The connector holding its task tools: alerts proposed for a yes (hakken-tasks-plan.md, item 1.2). */
export const TASKS_CONNECTOR_KEY = "assistant-tasks";

/** The connector holding its chart under an answer (hakken-tasks-plan.md, item 2.1). */
export const CHARTS_CONNECTOR_KEY = "assistant-charts";

/** The connector holding What Hakken sees on a website's screens (search-console-volatility-plan.md §8, HS7). */
export const ADVICE_CONNECTOR_KEY = "assistant-advice";

/** The connector holding every Google Analytics screen and Live (google-analytics-plan.md §18.6.8). */
export const ANALYTICS_CONNECTOR_KEY = "assistant-analytics";

/** The connector holding every Bing Webmaster screen (bing-webmaster-plan.md BW13). */
export const BING_CONNECTOR_KEY = "assistant-bing";

/**
 * Connectors the Assistant carried once and no longer does. Their tools come off it on its next use, as the
 * definitions are gone: Insights' findings went with the Insights section on 4 December 2026
 * (insights-removal-2026-12-04.md).
 */
export const RETIRED_ASSISTANT_CONNECTOR_KEYS = ["assistant-insights"] as const;

/** The connector holding a chart from the page a conversation started on, redrawn (ask-hakken-every-chart-page-plan-2026-11-03.md). */
export const PAGE_CHARTS_CONNECTOR_KEY = "assistant-page-charts";

/** The connector holding the company's credits, as Usage shows them (usage-for-clients-plan-2026-11-23.md). */
export const USAGE_CONNECTOR_KEY = "assistant-usage";

/** The connector holding Keyword research's seven pages, from what they have saved (keyword-research-ask-hakken-plan-2026-12-03.md). */
export const KEYWORD_RESEARCH_CONNECTOR_KEY = "assistant-keyword-research";

/** Every connector the Assistant carries, installed once and bound to it. */
export const ASSISTANT_CONNECTOR_KEYS = [COMPANY_FIGURES_CONNECTOR_KEY, TASKS_CONNECTOR_KEY, CHARTS_CONNECTOR_KEY, ADVICE_CONNECTOR_KEY, ANALYTICS_CONNECTOR_KEY, BING_CONNECTOR_KEY, PAGE_CHARTS_CONNECTOR_KEY, USAGE_CONNECTOR_KEY, KEYWORD_RESEARCH_CONNECTOR_KEY] as const;

export type AgentReasoningEffortLevel = "LOW" | "MEDIUM" | "HIGH";

/**
 * A conversation's thinking level as the agent runtime takes it. Ask Hakken
 * offers None, Low, Medium and High; the runtime's levels are the last three,
 * and none is no extra effort.
 */
export function reasoningEffortFor(thinkingLevel: string | undefined): AgentReasoningEffortLevel | undefined {
  return thinkingLevel === "LOW" || thinkingLevel === "MEDIUM" || thinkingLevel === "HIGH" ? thinkingLevel : undefined;
}
