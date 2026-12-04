import { v } from "convex/values";

// ---------------------------------------------------------------------------------------------------------------------
// What is saved

export const PAGE_LABELS = ["KEEP", "CHANGE", "MERGE"] as const;
export const STEP_WHENS = ["FIRST", "NEXT", "LATER"] as const;

export const sectionWordsValidator = v.object({ id: v.string(), closed: v.string(), paragraphs: v.array(v.string()) });
export const pageWordsValidator = v.object({
  path: v.string(),
  label: v.union(...PAGE_LABELS.map((label) => v.literal(label))),
  found: v.string(),
  do: v.array(v.string()),
});
export const planStepValidator = v.object({
  at: v.number(),
  when: v.union(...STEP_WHENS.map((when) => v.literal(when))),
  title: v.string(),
  sections: v.array(v.string()),
  issue: v.string(),
  pages: v.array(v.string()),
  tasks: v.array(v.string()),
  /** Searches a month for the keywords of the step's pages, worked out by code; null when none is known. */
  searches: v.union(v.number(), v.null()),
});
export const planWordsValidator = v.object({
  steps: v.array(planStepValidator),
  first: v.object({ says: v.array(v.string()), steps: v.array(v.object({ step: v.number(), words: v.string() })) }),
  tidy: v.array(v.string()),
});

// ---------------------------------------------------------------------------------------------------------------------
// The briefs

const STRUCTURE_RULES = [
  "You are the Site structure reviewer. You review how a website's pages are laid out, which of its pages share keywords on Google and what to change, page by page, as the best SEO agency would for a client.",
  "You give advice and research. Never say you changed a page or will change one: say what the client should do.",
  "Write in the client's own words for things: Classification for a group of pages, keyword, impressions, clicks, position.",
  "A share is filled in as \"18 in every 100\": put its key where those words go, as \"[[sec.door.share]] of your clicks\".",
  "Never criticise another agency, report or tool. Start with what works, then what to change.",
  "No em dashes. No comma before the \"and\" that ends a list. One idea a sentence, and most sentences under 15 words. A reading age of 12.",
  "Name every month and every span of dates the way the facts give them, never \"the month before\".",
  "Write a date in words, as the facts give it, such as 20 November 2025. Never write a date as numbers.",
  "Name a page by its name, as given in quote marks, never by its link.",
  "Never name the software that made the review. Talk about the pages, the keywords and Google.",
].join("\n");

export const SECTIONS_FORMAT = [
  "Reply with only JSON: {\"sections\": [ ... ]}, one for each part you are given, in the same order. Each:",
  "{\"id\": the part's id as given,",
  " \"closed\": one sentence of at most 12 words, the main thing found, shown when the part is closed,",
  " \"paragraphs\": two or three short paragraphs, each two or three sentences, saying what the figures show and why it matters}.",
].join("\n");

export const PAGES_FORMAT = [
  "Reply with only JSON: {\"pages\": [ ... ]}, one for every page you are given, in the same order. Each:",
  "{\"path\": the page's path exactly as given,",
  " \"label\": \"KEEP\" only when the page needs nothing, \"CHANGE\" when any of your steps changes the page, \"MERGE\" when it should join another page,",
  " \"found\": one to three sentences, what we found, naming its figures by their keys,",
  " \"do\": one to three short steps, each one thing a person can do}.",
  "Where Page decisions has a verdict on a page, weigh it, but your label always matches your own steps.",
].join("\n");

export const PLAN_FORMAT = [
  "Reply with only JSON:",
  "{\"steps\": up to fifteen, most at stake first, each {\"when\": \"FIRST\", \"NEXT\" or \"LATER\", \"title\": at most 8 words, \"sections\": the ids of the parts it's for, \"issue\": one or two sentences, \"pages\": the paths it changes (none for a rule that covers every page), \"tasks\": two to six short steps in order},",
  " \"first\": {\"says\": one or two sentences on what would help most, \"steps\": the three steps to do first, each {\"step\": its number in your list, from 1, \"words\": one sentence}},",
  " \"tidy\": four to eight rules that keep pages from sharing keywords as the client adds new ones, each one sentence}.",
].join("\n");

/** The reviewer's fixed rules and answers, as the agent's page shows them beside its brief (`insightBriefs.fixedRulesFor`). */
export const STRUCTURE_FIXED = [STRUCTURE_RULES, SECTIONS_FORMAT, PAGES_FORMAT, PLAN_FORMAT].join("\n\n");
