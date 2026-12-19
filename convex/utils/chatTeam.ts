import type { InsightsRole } from "./agentRoles";
import { CONVERSIONS_RULE, SCALE_RULE, YOUR_ONE_RULE } from "./answerRules";
import { MODEL_ENGINES } from "../seoAiEngines";

/** The AI assistants a company's questions are asked of, by name, as the AI visibility specialist's words. */
const ASSISTANT_NAMES = new RegExp(`\\b(?:${MODEL_ENGINES.join("|")}|copilot)\\b`, "i");

/**
 * Who answers a question typed into Ask Hakken (ask-hakken-one-team-plan-2026-12-08.md, step 4). A question about a
 * website's figures is answered by the Insights team's specialist for it, picked here in code from the question's words
 * and the page the conversation started on, as the eye's screen list names the eye's writer. The Head of Strategy
 * answers what is about figures but names no one subject. A question that isn't about figures, such as "make me a task"
 * or "how do I connect Google Analytics?", stays on today's quick path (A1): null. No database here.
 */

/** A subject's words and the specialist for it, the more particular first. */
const BY_WORDS: ReadonlyArray<{ role: InsightsRole; words: RegExp }> = [
  { role: "INSIGHTS_CANNIBALISATION", words: /\bcannibali[sz]|\bcompet\w* for the same\b|\btwo pages? (?:for|on) the same\b/i },
  { role: "INSIGHTS_MEASUREMENT", words: /\btracking\b|\bgoogle tag\b|\bgtm\b|\bwhat counts as\b|\bcan i trust\b|\bdata (?:is|looks) wrong\b/i },
  { role: "INSIGHTS_BEHAVIOUR", words: /\bclarity\b|\bscroll\w*\b|\brage clicks?\b|\bangry clicks?\b|\bdead clicks?\b|\brecordings?\b|\bheat ?maps?\b/i },
  { role: "INSIGHTS_AI_VISIBILITY", words: new RegExp(`${ASSISTANT_NAMES.source}|${/\bai (?:overview|mode|answers?|assistants?|mentions?|search)\b|\bllms?\b|\bfan-?out\b|\bbuyer questions?\b|\bnamed (?:us|you|me)\b/.source}`, "i") },
  { role: "INSIGHTS_LOCAL", words: /\bgoogle business\b|\breviews?\b|\bmap pack\b|\blocal\b|\bgbp\b|\bmaps\b/i },
  { role: "INSIGHTS_LINKS", words: /\bback ?links?\b|\blinking domains?\b|\breferring domains?\b|\blinks? (?:to|from) (?:us|our|my|the)\b|\bpr\b/i },
  { role: "INSIGHTS_TECHNICAL", words: /\bsite audit\b|\baudit\b|\bindex\w*\b|\bcrawl\w*\b|\bspeed\b|\bcore web vitals\b|\bschema\b|\bstructured data\b|\bbroken\b|\bredirects?\b|\b404\b|\bhealth score\b/i },
  { role: "INSIGHTS_MARKET", words: /\bcompetitors?\b|\brivals?\b|\btracked websites?\b|\bleaderboards?\b|\bshare of (?:voice|the market)\b|\bagainst (?:them|others)\b|\bdomain rank\b/i },
  { role: "INSIGHTS_CONVERSION", words: /\bconversions?\b|\bconvert\w*\b|\benquir\w*\b|\bleads?\b|\bsales\b|\bsold\b|\bpurchases?\b|\brevenue\b|\bbasket\b|\bcheckout\b|\bforms?\b|\bsign-?ups?\b|\bvisits?\b|\bvisitors?\b|\bsessions?\b|\bbounce\w*\b|\bengage\w*\b|\blanding pages?\b|\bchannels?\b|\breferr\w*\b|\bgoogle analytics\b|\bga4?\b/i },
  { role: "INSIGHTS_SEARCH", words: /\bclicks?\b|\bimpressions?\b|\bkeywords?\b|\bsearch(?:es)?\b|\brank\w*\b|\bpositions?\b|\bgoogle\b|\bbing\b|\bseo\b|\btop (?:3|three|10|ten)\b|\bcontent\b/i },
];

/** The page the conversation started on, by its section's address, and the specialist for it. */
const BY_PAGE: ReadonlyArray<{ role: InsightsRole; path: RegExp }> = [
  { role: "INSIGHTS_AI_VISIBILITY", path: /\/app\/(?:generative-search|sites\/[^/]+\/(?:ai|mentions|radar))\b/ },
  { role: "INSIGHTS_LOCAL", path: /\/app\/sites\/[^/]+\/(?:local|reviews|google)\b/ },
  { role: "INSIGHTS_LINKS", path: /\/app\/sites\/[^/]+\/backlinks\b/ },
  { role: "INSIGHTS_TECHNICAL", path: /\/app\/sites\/[^/]+\/audit\b/ },
  { role: "INSIGHTS_MARKET", path: /\/app\/sites\/[^/]+\/competitors\b/ },
  { role: "INSIGHTS_BEHAVIOUR", path: /\/app\/clarity\b/ },
  { role: "INSIGHTS_CONVERSION", path: /\/app\/analytics\/[^/]+\/(?:conversions|funnel|products|landing)\b/ },
  { role: "INSIGHTS_SEARCH", path: /\/app\/(?:search-console|bing-webmaster|keyword-research|sites)\b/ },
  { role: "INSIGHTS_CONVERSION", path: /\/app\/analytics\b/ },
  { role: "INSIGHTS_HEAD_OF_STRATEGY", path: /\/app\/insights\b/ },
];

/**
 * Words that say a question is about a website's figures. Without one, and with no page to start from, the question
 * takes the quick path.
 */
const ABOUT_FIGURES = /\bwhy\b|\bhow (?:many|much|is|are|did|do|does|has|have)\b|\bwhat (?:happened|changed|is|are|were|was)\b|\bcompare\w*\b|\btrend\w*\b|\bwent (?:up|down)\b|\b(?:rose|fell|drop\w*|grew|grow\w*|fall\w*|declin\w*|increas\w*|decreas\w*)\b|\bperform\w*\b|\bdoing\b|\bfigures?\b|\bnumbers?\b|\bstats?\b|\bmetrics?\b|\breport\b|\bbest\b|\bworst\b|\btop\b|\bimprove\b|\bstrategy\b|\bwhat should\b|\bwhere should\b|\bmost\b|\bleast\b|\btraffic\b|\bwhich (?:pages?|searches)\b/i;

/**
 * Words that say a question is about using Hakken, not a website's figures: setting it up, tasks, people and billing.
 * These take the quick path whatever else they name: "how do I connect Google Analytics?" names Google, and no figure.
 */
const ABOUT_HAKKEN = /\bconnect\w*\b|\bset ?up\b|\bsign (?:in|up)\b|\blog ?in\b|\binvite\b|\bpassword\b|\bbilling\b|\binvoices?\b|\bcredits?\b|\btasks?\b|\bremind\w*\b|\bmake me\b|\bdelete\b|\bsettings?\b|\bschedules?\b|\bwhere (?:is|do i find|can i find)\b/i;

/** What a question to Ask Hakken is about, and who answers it: null for the quick path. */
export function teamRoleFor(question: string, startedOnPath?: string): InsightsRole | null {
  if (ABOUT_HAKKEN.test(question)) return null;
  const byWords = BY_WORDS.find((entry) => entry.words.test(question))?.role;
  const byPage = startedOnPath ? BY_PAGE.find((entry) => entry.path.test(startedOnPath))?.role : undefined;
  if (byWords) return byWords;
  // A question asked from a page's eye is about that page's figures.
  if (byPage) return byPage;
  return ABOUT_FIGURES.test(question) ? "INSIGHTS_HEAD_OF_STRATEGY" : null;
}

/**
 * The rules a specialist answering in the chat keeps, beside its own brief: the rules every Ask Hakken answer keeps
 * (`answerRules.ts`) and the Editor's, which it is checked against once it has written.
 */
export const CHAT_TEAM_RULES = [
  "Every figure you give must be one you read with your tools in this conversation, or one on the page it started on, as it was read. Never work a figure out yourself, round it differently or guess one: the Editor checks every number against what was read, and a figure it can't find is put right after you've answered.",
  // More Handles was told its blog's readers "get an answer and leave without clicking through", as if that were known (19 December 2026).
  "Say what the figures show, and offer a reason only as a possibility, as \"this may be because\". The figures never show why people did something: don't say what visitors wanted, thought or left for as if it were known.",
  "Say which dates a figure is for, as its read gives them, and never put two figures side by side from different dates without saying so.",
  "Every step to take names where: a page, a group of searches or a problem to fix. Never give general advice such as \"keep building helpful content\".",
  CONVERSIONS_RULE,
  SCALE_RULE.replace(": write its key, then the scale", ""),
  YOUR_ONE_RULE,
].join("\n");

/** Who is answering, as the chat's instructions say it, with the specialist's brief and the rules it keeps. */
export function chatTeamSection(name: string, brief: string): string {
  return [
    `You answer this question as the ${name.replace(/^Insights:\s*/, "")}, one of the team behind every answer in this chat.`,
    brief,
    CHAT_TEAM_RULES,
  ].filter(Boolean).join("\n\n");
}
