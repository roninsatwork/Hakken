/**
 * What Jev is asked about a keyword the rules can't place for sure, and what its answer means
 * (topical-authority-cheap-plan-2026-12-08.md, "Sort by rules and Jev"). Pure, so tested without a model. Asking is
 * `topicJudge.ts`.
 *
 * - A keyword whose pages or words sit in two topics alike (`TOPIC`): `insights.keyword-topic`, which of the two?
 * - A keyword nothing places (`ORPHAN`), or a topic only one tracked website ranks for, named in words the website never
 *   ranks with (`BUSINESS`): `seo.keyword-intent`, the question Visibility already asks of every search, with the
 *   business described. Branded is a brand search; irrelevant is nothing to do with the business.
 *
 * - A keyword the rules placed (`CHECK`): `seo.keyword-intent` too. Branded or irrelevant takes it out of its topic.
 *
 * Where Jev isn't asked, isn't switched on, fails or isn't sure, the rules decide: a keyword between two topics goes to
 * the one its pages pull to most, a keyword the rules placed stays there, and anything else is left out as unrelated
 * rather than guessed.
 */

import type { Doubt } from "./topicRules";

/** The answer Jev gave, as the Decisions engine hands it back: acted on only when sure enough. */
export type JudgedAnswer = { acted: boolean; choice: string | null; source: "RULES" | "TYPESAFE" | "GOOGLE_DECISIONS" | "TEXT_MODEL"; fallbackReason?: string };

/** Where a doubt's keywords go: a topic or left out, and whether Jev's answer decided it. */
export type DoubtOutcome = { topicKey?: string; leftOut?: "BRAND" | "UNRELATED"; byJev: boolean };

/** The Decision a doubt is asked as. */
export const decisionFor = (doubt: Doubt): "insights.keyword-topic" | "seo.keyword-intent" => (doubt.kind === "TOPIC" ? "insights.keyword-topic" : "seo.keyword-intent");

/** The rules' own answer: the topic its pages pull to most, or the one they placed it in, or left out. */
export function ruleOutcome(doubt: Doubt): DoubtOutcome {
  return (doubt.kind === "TOPIC" || doubt.kind === "CHECK") && doubt.topics[0] ? { topicKey: doubt.topics[0], byJev: false } : { leftOut: "UNRELATED", byJev: false };
}

/** Jev's answer read: one it isn't sure of, or a way out ("other"), leaves the rules' answer. */
export function outcomeOf(doubt: Doubt, answer: JudgedAnswer | null): DoubtOutcome {
  if (!answer || !answer.acted || answer.source === "RULES" || !answer.choice) return ruleOutcome(doubt);
  if (doubt.kind === "TOPIC") {
    const at = answer.choice === "topic-a" ? 0 : answer.choice === "topic-b" ? 1 : -1;
    const topicKey = doubt.topics[at];
    return topicKey ? { topicKey, byJev: true } : ruleOutcome(doubt);
  }
  if (answer.choice === "branded") return { leftOut: "BRAND", byJev: true };
  if (answer.choice === "irrelevant") return { leftOut: "UNRELATED", byJev: true };
  if (doubt.kind === "CHECK") return ruleOutcome(doubt);
  if ((answer.choice === "buying" || answer.choice === "researching") && doubt.topics[0]) return { topicKey: doubt.topics[0], byJev: true };
  return ruleOutcome(doubt);
}

/** A topic as Jev reads it beside a search: its name and its most searched keywords. */
export type TopicCardForJudging = { name: string; searches: readonly string[] };

/**
 * What Jev reads for a doubt, in the shape each Decision's question names: the business, the search and, for a
 * keyword between two topics, the two topics as topic-a and topic-b.
 */
export function doubtState(doubt: Doubt, business: { address: string; does: string }, topics: ReadonlyMap<string, TopicCardForJudging>): unknown {
  const said = { address: business.address, ...(business.does ? { does: business.does } : {}) };
  if (doubt.kind !== "TOPIC") return { business: said, search: { text: doubt.ask } };
  const card = (key: string | undefined) => {
    const topic = key ? topics.get(key) : undefined;
    return { name: topic?.name ?? "", searches: (topic?.searches ?? []).slice(0, 5) };
  };
  return {
    business: said,
    search: { text: doubt.ask, searchedAMonth: doubt.volume },
    topics: { "topic-a": card(doubt.topics[0]), "topic-b": card(doubt.topics[1]) },
  };
}
