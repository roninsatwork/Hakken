import type { GroupFacts, GroupTopic } from "./topicGroupAdvice";
import { mayAdvise } from "./topicFit";

/**
 * What to do for a top-level topic, such as Lighting (topical-authority-points-plan-2026-12-09.md; Anthony, 9 December 2026:
 * "Only the top level topics"). Since 12 December 2026 it's written only when someone presses the eye, by Ask Hakken
 * (`topicTeamAdvice.ts`; advice-in-ask-hakken-2026-12-12.md). Until then code planned and worded each group's steps here, in
 * advance, from the pages it read.
 *
 * Free of Convex functions, so the run and the tests share one copy.
 */

/** The topics a step may come from: what the business sells and misses searches in. */
export const stepTopics = (facts: GroupFacts): GroupTopic[] => facts.topics.filter((topic) => topic.missing > 0 && topic.missed > 0 && mayAdvise(topic));

/** A step as a What to do page shows it: its first sentence as the heading, then its paragraphs. */
export type WrittenStep = { title: string; paragraphs: string[] };
