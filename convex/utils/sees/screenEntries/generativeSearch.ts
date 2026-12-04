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
    about: "Generative Search › Mentions: where AI assistants name this website and where they name its tracked websites, on each question it is measured on, and how often each was named over the dates",
    parts: [
      "the chart: how many answers named this website and each tracked website ticked, from the assistants ticked, in each step of the dates",
      "the table: each question once, how many assistants named this website in their newest answer, and the tracked websites they named",
    ],
    never: [...MARKET_MONEY],
  },
  // Share of voice joined on 24 November 2026 (generative-search-share-of-voice-plan-2026-11-24.md, S4).
  "generativeSearch.share": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Share of voice: when AI assistants name a business this website watches, how often it is this website, against each tracked website, over the dates",
    parts: [
      "the four boxes: this website's share and how it moved, its place among the businesses watched, the closest tracked website, and the assistant that names it most",
      "the chart: each business's share of the times a business was named, in each step of the dates, from the assistants ticked",
      "the table: each business's share over the dates, how it moved from the first check to the newest, and the answers naming it",
    ],
    never: [...MARKET_MONEY],
  },
  // A question's own page joined on 25 November 2026 (generative-search-question-plan-2026-11-25.md, Q4). It hands the
  // eye Share of voice's shape, for one question: each assistant's answers and how many named each business.
  "generativeSearch.question": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Mentions › a question: every answer each AI assistant gave one question this website is measured on, at each check, and whether each named this website or its tracked websites",
    parts: [
      "the chart: how many of the assistants ticked named this website and each tracked website ticked, at each check",
      "the three boxes: the answers that named only tracked websites, those that named this website, and those that named neither",
      "the table: each assistant's answer at each check, who it named, and the answer word for word with the other businesses it named",
    ],
    never: [...MARKET_MONEY],
  },
  // The four pages and the asking pages joined on 25 November 2026 (generative-search-four-pages-plan-2026-11-25.md, F7;
  // generative-search-ask-plan-2026-11-25.md), each with its own entry so its eye speaks of its own parts.
  "generativeSearch.businesses": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Businesses: every business AI assistants name or show as a card for this website's questions, how often it is this website against its tracked websites, and the businesses shown that it doesn't watch yet",
    parts: [
      "the four boxes: this website's share of the mentions and how it moved, its place among the businesses watched, the answers showing it as a card, and the searches where it is in Google's map box but no answer showed its card",
      "the chart: each business's share of the mentions in each step of the dates, from the assistants ticked",
      "the table: each business's share, how it moved, the answers showing it as a card, its Google rating and its place on Google's map",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.business": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Businesses › a business: how often the newest AI answers named one business or showed it as a card, beside this website",
    parts: [
      "the four boxes: its share of the mentions, the answers naming it, the answers showing it as a card, and its Google rating",
      "the chart: its share against this website's in each step of the dates",
      "the table: each newest answer that named it or showed its card, the question, the assistant, and whether it named this website too",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.yourPages": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Your pages: this website's pages that AI assistants link to or that ChatGPT read, and who gets the links when it isn't this website",
    parts: [
      "the boxes: the links AI answers gave this website's pages, the pages linked, the times ChatGPT read a page, and how often a read ended in a link",
      "the chart: the share of the links going to this website, its tracked websites and other websites at each check, or the pages ticked",
      "the table: each page, its links, the assistants linking to it, ChatGPT's reads and its link rate",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.yourPage": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Your pages › one page: every AI answer that linked to one of this website's pages or that ChatGPT read it for, and the pages linked in its place",
    parts: [
      "the boxes: its links, the times ChatGPT read it, its link rate, and the website linked in its place most",
      "the chart: its links at each check, by assistant",
      "the table: each answer that linked to it or read it, by question and assistant, or the pages linked in its place",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.fanOut": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Fan-out queries: the Google searches AI assistants ran to answer this website's questions, and where this website ranks for each",
    parts: [
      "the chart: how many of the searches the assistants ran rank in Google's top 10, from 11 to 100, or not at all",
      "the table: each search, what the searcher wants, how often the assistants ran it, and this website's place on Google",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.asked": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Ask AI assistants › a question asked: one question someone at the company asked the AI assistants, and how each answered it, as the answers come in",
    parts: [
      "the three boxes: the answers that named only tracked websites, those that named this website, and those that named neither",
      "the table: each assistant's answer, who it named and when it came in, with the answer word for word",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.tracked": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Tracked questions: the questions asked of AI assistants at every check for this website, what a check costs, and how many named this website",
    parts: [
      "the three boxes: the questions tracked out of the most the website can track, the credits a check costs, and the questions where an assistant named this website",
      "the table: each question tracked and when it was added",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.ask": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Ask AI assistants: ask the AI assistants a question now, and every question asked for this website with how many assistants answered and named it",
    parts: [
      "the box to ask a question, the assistants to ask and what it costs",
      "the table: each question asked, when, how many assistants answered, how many named this website, and whether it is tracked",
    ],
    never: [...MARKET_MONEY],
  },
  // Buyer questions joined on 4 December 2026 (generative-search-buyer-questions-plan-2026-12-04.md, B5): the questions the
  // website's customers would ask an AI assistant, asked at every check, and each one's own page.
  "generativeSearch.buyerQuestions": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Buyer questions: the questions this website's customers would ask an AI assistant, asked at every check beside its tracked questions, and which assistants named this website in their newest answers and which answered without naming it",
    parts: [
      "the three boxes: the buyer questions and the day they were written, the credits a check costs, and the questions where an assistant named this website",
      "the table: each buyer question, the searches a month for the search it was written from, the assistants that named this website in their newest answers, and those that answered without naming it",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.buyerQuestion": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Buyer questions › a question: one question this website's customers would ask an AI assistant, what it was written from, and which assistants named this website in their newest answers and which didn't",
    parts: [
      "the header: the day it was written, the day of its newest answers, and the assistants that named this website",
      "the card: what it was written from, its searches a month, and this website's position in Google and its page for that search",
      "the table: every assistant a check asks, whether its newest answer named this website, the tracked websites it named and the day it was asked; each answer opens in its row, word for word",
    ],
    never: [...MARKET_MONEY],
  },
  // Brand radar's pages joined on 26 November 2026, moved from Visibility (brand-radar-generative-search-plan-2026-11-26.md,
  // step 5). They read Google's AI Overviews once a month for real searches, not the company's own questions.
  "generativeSearch.brandRadar": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Brand radar › Overview: how often Google's AI Overviews named this website and each of its tracked websites in the newest month, for real Google searches nobody chose, and the questions behind them",
    parts: [
      "the four boxes: the times an AI Overview named this website, its share among the businesses watched, the questions that named only its tracked websites, and its pages cited",
      "the chart: the times an AI Overview named each business watched, this website lit",
      "the table: each question once, how often it's searched, where it named this website, the tracked websites it named, and a button to track it",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.brandRadarWebsites": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Brand radar › Websites AI cites: the websites Google's AI Overviews cite when they name this website or a tracked website, beside whom, in the newest month",
    parts: [
      "the four boxes: the websites cited, those cited beside this website too, those cited beside tracked websites only, and the times this website's own pages were cited",
      "the chart: the eight websites cited most, the times beside this website above the line and beside its tracked websites below",
      "the table: each website, its kind, the times cited, beside this website, and beside how many tracked websites; or the pages cited most",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.brandRadarGaps": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Brand radar › AI Overview gaps: this website's tracked Google searches at their newest check, where it ranks, and whether the AI Overview at the top cites it or others",
    parts: [
      "the four boxes: the searches showing an AI Overview, those citing this website, those in Google's top 10 that cite others, and those that cite others",
      "the chart: the searches in Google's top 10, from 11 to 100 and not in the top 100, each split by whether the AI Overview cites this website, others, or isn't shown",
      "the table: each search, this website's place at the newest check, whether the AI Overview cites it, the websites it cites, and how often it's searched",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.brandRadarQuestion": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Brand radar › a question: who Google's AI Overview named for one real Google search in the newest month, and the pages it cited",
    parts: [
      "the four boxes: the business it named first, whether it named this website, how often the question is searched, and the pages it cited",
      "the chart: the pages it cited, by the kind of website each is on",
      "the table: each page it cited, its website and that website's kind",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.brandRadarWebsite": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Brand radar › a website AI cites: how often Google's AI Overviews cited one website in the newest month, beside this website and beside each tracked website, and for which questions",
    parts: [
      "the four boxes: the times it was cited, beside this website and beside tracked websites, the questions it's cited for, and its pages cited",
      "the chart: the times it was cited beside each business watched, this website lit",
      "the table: each question it's cited for, how often it's searched, and its page the AI Overview cites",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.brandRadarPage": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Brand radar › a page AI cites: the real Google searches whose AI Overview cited one page in the newest month, and whether each named this website",
    parts: [
      "the four boxes: the times it was cited, its questions and how often they're searched, those naming this website, and those citing one of this website's pages too",
      "the chart: its questions searched most",
      "the table: each question, how often it's searched, where it named this website, and a button to track it",
    ],
    never: [...MARKET_MONEY],
  },
  "generativeSearch.brandRadarSearch": {
    writer: "INSIGHTS_AI_VISIBILITY",
    about: "Generative Search › Brand radar › one of your searches: Google's results for one tracked search at its newest check, and the websites the AI Overview at the top cites",
    parts: [
      "the four boxes: this website's place and the check before, whether the AI Overview cites it, how often it's searched, and a tracked website it cites",
      "the box: every website the AI Overview cites, and which of them are in Google's results below",
      "the table: Google's results in order, each website, its place, its page and whether the AI Overview cites it",
    ],
    never: [...MARKET_MONEY],
  },
};
