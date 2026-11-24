import type { SeesScreen } from "../screens";
import { MARKET_MONEY } from "./never";

/**
 * Generative Search's pages in the eye's screen list (`screens.ts`), by key
 * (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G6). Mentions is the first; the section's other
 * pages join it one by one. The writer is the AI visibility specialist, as for Visibility's AI answers pages.
 */
export const GENERATIVE_SEARCH_SCREENS: Readonly<Record<string, Partial<SeesScreen> & { about: string }>> = {
  "generativeSearch.mentions": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Mentions: where AI assistants name this website and where they name its rivals, on each question it is measured on, and how often each was named over the dates",
    parts: [
      "the chart: how many answers named this website and each rival ticked, from the assistants ticked, in each step of the dates",
      "the table: each question once, how many assistants named this website in their newest answer, and the rivals they named",
    ],
    never: [...MARKET_MONEY],
  },
};
