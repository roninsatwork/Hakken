import type { OwnForTopic } from "./topicOwnPages";

/**
 * Whether a topic is something the business sells (Anthony, 9 December 2026, "Fix it": What to do told a digital agency
 * to make pages for "App land", a tracked website's client project, and "Architects building"). Jev is asked about each
 * topic whole, with its most searched keywords and the pages that rank for it (`insights.topic-fit`). Asked a keyword at
 * a time, with no page shown, it wasn't sure of any of those. Pure, so tested without a model: asking is `topicJudge.ts`.
 *
 * - `SELLS`: people hire or buy the business for it. Only these topics get a step in What to do.
 * - `READS`: people read about it, and it's the business's own subject. Kept on every screen, never a step.
 * - `OUTSIDE`: nothing to do with the business. Left out of every figure, and counted as left out.
 * - `UNSURE`: Jev wasn't sure. Kept on every screen, never a step.
 *
 * A topic has no fit where nothing was asked: Jev is off, or the business has no description to judge by.
 */
export const TOPIC_FITS = ["SELLS", "READS", "OUTSIDE", "UNSURE"] as const;
export type TopicFit = (typeof TOPIC_FITS)[number];

/**
 * A topic as Jev reads it: its name, its most searched keywords, each website's page that ranks for the most of them, and
 * what the business's own website holds for it. `sold`: that shows the business sells it (`topicOwnPages.ownSells`).
 */
export type TopicForFit = { key: string; name: string; searches: readonly string[]; pages: readonly { website: string; page: string }[]; own: OwnForTopic; sold: boolean };

/** Keywords and pages shown to Jev for one topic at most. */
export const FIT_SEARCHES = 8;
export const FIT_PAGES = 4;

/** Own pages shown to Jev for one topic at most. */
const FIT_OWN_PAGES = 3;

export function fitState(topic: TopicForFit, business: { address: string; does: string }): unknown {
  return {
    business: { address: business.address, does: business.does },
    topic: { name: topic.name, searches: topic.searches.slice(0, FIT_SEARCHES), pages: topic.pages.slice(0, FIT_PAGES).map(({ website, page }) => `${website}${page}`), ownPages: topic.own.pages.slice(0, FIT_OWN_PAGES).map(({ page, title }) => (title ? `${page} (${title})` : page)), ownProducts: topic.own.products },
  };
}

const FIT_OF: Record<string, TopicFit> = { sells: "SELLS", reads: "READS", outside: "OUTSIDE" };

/** Jev's answer read: one it isn't sure of, or "other", is unsure. Null where no answer came back. */
export function fitOf(answer: { acted: boolean; choice: string | null; source: "RULES" | "TYPESAFE" | "GOOGLE_DECISIONS" | "TEXT_MODEL" } | null): TopicFit | null {
  if (!answer || answer.source === "RULES") return null;
  return (answer.acted && answer.choice && FIT_OF[answer.choice]) || "UNSURE";
}

/**
 * A topic's fit with what the business's own website shows (Anthony, 9 December 2026, "Fix it": Jev wasn't sure a door
 * hardware shop sells hinges, and left out the wood filler it ranks for). A topic the website sells is sold, whatever Jev
 * wasn't sure of, unless Jev says its searches are only to read.
 */
export const fitWithOwn = (fit: TopicFit, sold: boolean): TopicFit => (sold && fit !== "READS" ? "SELLS" : fit);

/** Whether What to do may give a topic a step: what the business sells, or any topic where nothing was asked. */
export const mayAdvise = (topic: { fit?: TopicFit }) => !topic.fit || topic.fit === "SELLS";
