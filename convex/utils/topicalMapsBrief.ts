import { WHY_READING_AGE, tidySearch, type MapKind } from "./topicalMaps";
import { readingAge } from "./writingRules";

/**
 * A brief for each page on a full map to write or to improve (topical-maps-full-map-plan-2026-12-11.md, step 9), written by
 * the Topical Authority specialist and checked here: who it's for, the headings to use, Google's questions to answer as Google
 * asks them, the words to use, and proof to add for a page that sells. A page to improve also gets what to change, from its
 * own headings. A brief is kept until its searches or its page change (`writtenFor`).
 */

/** Pages briefed in one ask. */
export const BRIEFS_AT_ONCE = 8;
const HEADINGS_MOST = 10;
const QUESTIONS_MOST = 6;
const WORDS_MOST = 12;
const PROOF_MOST = 5;
const CHANGE_MOST = 6;
const HEADING_MOST = 80;
/**
 * Web builders' words a shop owner doesn't use (12 December 2026: the first paid press told Ronins to "Shorten the long
 * opening H2"). A line of who, proof or change with one is sent back. A heading may name SEO, as a page may sell it.
 */
const BUILDERS_WORDS = /\b(H[1-6]|CTAs?|SERPs?|schema( markup)?|alt text|anchor text|meta (title|description|tag)s?)\b/i;

export type BriefPage = {
  key: string; name: string; kind: MapKind; status: "IMPROVE" | "WRITE"; group: string | null; feedsName: string | null;
  searches: ReadonlyArray<{ search: string; volume?: number }>; questions: readonly string[]; related: readonly string[];
  /** For a page to improve: its address, and its headings as read this month. */
  page: string | null; headings: readonly string[];
};
export type Brief = { who: string; headings: string[]; questions: string[]; words: string[]; proof: string[]; change: string[]; writtenFor: string };

/** What a brief was written for: its status, its page and its searches. A later map keeps the brief while these hold. */
export const writtenFor = (page: { status: string; page: string | null; searches: ReadonlyArray<{ search: string }> }) =>
  `${page.status}|${page.page ?? ""}|${page.searches.map((each) => each.search).sort().join(",")}`;

export const BRIEF_FORMAT = [
  "Answer with JSON only, in this shape:",
  '{"briefs":[{"name":"Shopify agency","who":"…","headings":["…"],"questions":["…"],"words":["…"],"proof":["…"],"change":["…"]}]}',
  "- One brief for each page you're given, named exactly as given.",
  "- who: one short sentence a 12 year old could read, saying who the page is for and what they want. No dashes between ideas.",
  `- headings: 4 to ${HEADINGS_MOST} headings for the page, in order, each under ${HEADING_MOST} characters, in plain words.`,
  `- questions: up to ${QUESTIONS_MOST} of the page's Google questions it should answer, copied exactly as given. None where none are given.`,
  `- words: 5 to ${WORDS_MOST} searches and words the page should use, copied exactly from its searches and related searches.`,
  "- Write who, proof and change in a shop owner's words: never H1, H2, CTA, schema, alt text or meta. Say heading, button and the like.",
  `- proof: for a page that sells, 2 to ${PROOF_MOST} kinds of proof to add, such as a named client's result or a review. Empty for a guide or a case study.`,
  `- change: for a page to improve, 2 to ${CHANGE_MOST} changes, from what its own headings miss. Empty for a page to write.`,
].join("\n");

const kindWords = (kind: MapKind) => (kind === "SELLS" ? "a page that sells" : kind === "GUIDE" ? "a guide" : "a case study");

export function briefPrompt(business: string, topic: string, pages: readonly BriefPage[], faults: readonly string[] = []): string {
  return [
    `The business: ${business}`,
    `Key topic: ${topic}`,
    "",
    "Write the brief for each page below, by the wiki's method for a page that covers its topic in full.",
    ...pages.flatMap((page) => [
      "",
      `Page: ${page.name}, ${kindWords(page.kind)}${page.group ? `, in the group ${page.group}` : ""}. ${page.status === "WRITE" ? "To write." : `To improve: the business has it at ${page.page}.`}`,
      ...(page.feedsName ? [`It sends readers to: ${page.feedsName}`] : []),
      `Its searches, with searches a month: ${page.searches.map((each) => `${each.search} (${each.volume ?? "none"})`).join(", ") || "none"}`,
      page.questions.length ? `Google's questions for its searches: ${page.questions.join(" | ")}` : "Google's questions for its searches: none held.",
      page.related.length ? `Google's related searches: ${page.related.join(", ")}` : "Google's related searches: none held.",
      ...(page.status === "IMPROVE" ? [page.headings.length ? `Its headings now: ${page.headings.join(" | ")}` : "Its headings now: it couldn't be read."] : []),
    ]),
    ...(faults.length ? ["", "Your last answer broke these rules. Answer again, keeping to every rule:", ...faults.map((fault) => `- ${fault}`)] : []),
  ].join("\n");
}

const text = (value: unknown) => (typeof value === "string" ? value.trim().replace(/\s+/g, " ") : "");
const strings = (value: unknown, most: number) => (Array.isArray(value) ? value.map(text).filter(Boolean).slice(0, most) : []);

/**
 * The specialist's briefs read and checked: one for each page asked about, Google's questions and the words copied from
 * what was given (anything else is dropped), headings with no dashes, proof only for a page that sells, changes only for a
 * page to improve, and who it's for a 12 year old could read. `faults` say what to send back; a brief still at fault after
 * that is kept with what passed.
 */
export function checkBriefs(answer: unknown, pages: readonly BriefPage[]): { briefs: Map<string, Brief>; faults: string[] } {
  const faults: string[] = [];
  const list = answer && typeof answer === "object" && Array.isArray((answer as { briefs?: unknown }).briefs) ? (answer as { briefs: unknown[] }).briefs : [];
  const byName = new Map(pages.map((page) => [page.name.toLowerCase(), page]));
  const briefs = new Map<string, Brief>();
  for (const raw of list) {
    const row = raw && typeof raw === "object" ? (raw as Record<string, unknown>) : {};
    const page = byName.get(text(row.name).toLowerCase());
    if (!page || briefs.has(page.key)) continue;
    const who = text(row.who);
    if (!who) faults.push(`"${page.name}" says nothing in who.`);
    if (/[—–]/.test(who)) faults.push(`"${page.name}": who has a dash between ideas.`);
    const age = who ? readingAge(who) : null;
    if (age !== null && age > WHY_READING_AGE) faults.push(`"${page.name}": who reads at age ${age.toFixed(1)}, over ${WHY_READING_AGE}.`);
    const headings = strings(row.headings, HEADINGS_MOST).filter((heading) => heading.length < HEADING_MOST).map((heading) => heading.replace(/\s*[—–]\s*/g, ": "));
    if (headings.length < 4) faults.push(`"${page.name}" has ${headings.length} headings: it needs 4 to ${HEADINGS_MOST}.`);
    const asked = new Map(page.questions.map((question) => [question.toLowerCase(), question]));
    const questions = strings(row.questions, QUESTIONS_MOST).flatMap((question) => asked.get(question.toLowerCase()) ?? []);
    const allowed = new Set([...page.searches.map((each) => each.search), ...page.related.map(tidySearch)]);
    const words = [...new Set(strings(row.words, WORDS_MOST).map(tidySearch).filter((word) => allowed.has(word)))];
    if (words.length < Math.min(5, allowed.size)) faults.push(`"${page.name}" has ${words.length} words copied from its searches and related searches: it needs 5 to ${WORDS_MOST}.`);
    const proof = page.kind === "SELLS" ? strings(row.proof, PROOF_MOST) : [];
    if (page.kind === "SELLS" && proof.length < 2) faults.push(`"${page.name}" sells, so it needs 2 to ${PROOF_MOST} kinds of proof.`);
    const change = page.status === "IMPROVE" ? strings(row.change, CHANGE_MOST) : [];
    if (page.status === "IMPROVE" && change.length < 2) faults.push(`"${page.name}" is to improve, so it needs 2 to ${CHANGE_MOST} changes.`);
    for (const line of [who, ...proof, ...change]) {
      const word = BUILDERS_WORDS.exec(line)?.[0];
      if (word) faults.push(`"${page.name}" says "${word}" in "${line}". Say it in a shop owner's words, such as "heading" or "button".`);
    }
    briefs.set(page.key, { who: who.replace(/\s*[—–]\s*/g, ", "), headings, questions, words, proof, change, writtenFor: writtenFor(page) });
  }
  for (const page of pages) if (!briefs.has(page.key)) faults.push(`"${page.name}" has no brief.`);
  return { briefs, faults };
}
