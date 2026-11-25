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
  // Share of voice joined on 24 November 2026 (generative-search-share-of-voice-plan-2026-11-24.md, S4).
  "generativeSearch.share": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Share of voice: when AI assistants name a business this website watches, how often it is this website, against each rival, over the dates",
    parts: [
      "the four boxes: this website's share and how it moved, its place among the businesses watched, the closest rival, and the assistant that names it most",
      "the chart: each business's share of the times a business was named, in each step of the dates, from the assistants ticked",
      "the table: each business's share over the dates, how it moved from the first check to the newest, and the answers naming it",
    ],
    never: [...MARKET_MONEY],
  },
  // A question's own page joined on 25 November 2026 (generative-search-question-plan-2026-11-25.md, Q4). It hands the
  // eye Share of voice's shape, for one question: each assistant's answers and how many named each business.
  "generativeSearch.question": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Mentions › a question: every answer each AI assistant gave one question this website is measured on, at each check, and whether each named this website or its rivals",
    parts: [
      "the chart: how many of the assistants ticked named this website and each rival ticked, at each check",
      "the three boxes: the answers that named only rivals, those that named this website, and those that named neither",
      "the table: each assistant's answer at each check, who it named, and the answer word for word with the other businesses it named",
    ],
    never: [...MARKET_MONEY],
  },
};
