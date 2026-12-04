import type { SeesScreen } from "../screens";

/**
 * Keyword research's pages in the eye's screen list (`screens.ts`; keyword-research-ask-hakken-plan-2026-12-03.md).
 * They sit in Visibility's section, as the pages sit in its menu and are switched with it. Each hands the eye the figures
 * it draws (`eyeData/keywordResearch.ts`), and its own rules (`own/keywordResearch.ts`) pick what stands out.
 *
 * Pressing the eye here keeps the page's own words: none is written by the team (`writes: false`), as that costs credits
 * on each press and is a step of its own (the plan's "Left out, for later"). "Ask about this page" starts its chat with
 * the page's figures, and Ask Hakken reads the rest with `read_keyword_research`.
 */

/** What Keyword research never talks about: money, and the AI's or Google's words as its own. */
const RESEARCH_NEVER = [
  "money: what a click costs advertisers, what a lookup cost, or what a keyword costs in credits. The pages never show them",
  "visits, clicks, conversions or enquiries counted by Google Analytics or Search Console: estimated visitors from Google and search volumes are our data supplier's estimates",
];

export const KEYWORD_RESEARCH_SCREENS: Readonly<Record<string, Partial<SeesScreen> & { about: string }>> = {
  "visibility.researchLookUp": {
    about: "Keyword research's Look up: a box to look up keywords on Google in a country, measured against one of the company's websites, then the newest lookups",
    parts: [
      "how many keywords were looked up and how many research lists were made",
      "the five newest lookups: each keyword with its search volume and the day it was looked up",
    ],
    never: RESEARCH_NEVER,
    writes: false,
  },
  "visibility.researchPast": {
    about: "Past lookups: every keyword the company looked up, newest first",
    parts: [
      "the table: each keyword with its search volume, keyword difficulty (KD, 0 to 100), search intent and the website's position on Google, in the country it was looked up in",
    ],
    never: RESEARCH_NEVER,
    writes: false,
  },
  "visibility.researchKeyword": {
    about: "one keyword's own page in Keyword research: how often it's searched, how hard it is to rank for, and where the website and its tracked websites sit on Google for it",
    parts: [
      "four boxes: search volume a month, keyword difficulty (KD, 0 to 100), search intent, and the website's position on Google",
      "where the website and each of its tracked websites sit in Google's top 100 for it, held from the lookup",
      "add the keyword to a research list",
      "the search volume of its last 12 months",
      "Google's top five: the pages Google showed first",
    ],
    never: RESEARCH_NEVER,
    writes: false,
  },
  "visibility.researchCompetitors": {
    about: "Keyword research's Tracked websites (Competitors until 4 December 2026): each tracked website, and the keywords it ranks for that the website doesn't",
    parts: [
      "the table: each tracked website with its organic keywords, its content gap (keywords it ranks for on Google that the website doesn't rank for at all) and gap traffic (the estimated visitors a month those keywords bring it)",
    ],
    never: RESEARCH_NEVER,
    writes: false,
  },
  "visibility.researchCompetitor": {
    about: "one tracked website's content gap: the keywords it ranks for on Google that the website doesn't rank for at all, the most searched first",
    parts: [
      "three boxes: the tracked website's organic keywords, its content gap and gap traffic",
      "the table: each keyword with the tracked website's position, search volume, keyword difficulty (KD), search intent and the estimated visitors it brings that website",
    ],
    never: RESEARCH_NEVER,
    writes: false,
  },
  "visibility.researchLists": {
    about: "Research lists: the company's lists of keywords to research, each with its keywords and how many the website tracks",
    parts: [
      "the boxes: how many lists, keywords and tracked keywords",
      "the table: each list with its keywords, their search volume added up and how many are tracked",
    ],
    never: RESEARCH_NEVER,
    writes: false,
  },
  "visibility.researchList": {
    about: "one research list's own page: its keywords, each one's figures, and whether each is worth going after",
    parts: [
      "the table: each keyword with its search volume, keyword difficulty (KD), search intent, the website's position and page, whether it's worth it (already winning, improve your page, worth a new page, too hard for now) and whether it's tracked",
    ],
    never: RESEARCH_NEVER,
    writes: false,
  },
};
