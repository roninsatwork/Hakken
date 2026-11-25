/**
 * Generative Search's limits, said to Anthony (docs/plans/active/generative-search-mentions-plan-2026-11-24.md,
 * "Limits, said"), shared by the server and its screens.
 */

/** The most questions the Mentions chart counts alone at once, ticked in its table. Each reads its own saved answers. */
export const MOST_TICKED_QUESTIONS = 10;

/** The most saved answers read for one question from one assistant: well past a year of checks. A question's page says so past it. */
export const MOST_QUESTION_ANSWERS = 400;
