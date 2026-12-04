import { v } from "convex/values";

/**
 * The standard every Insights judgement is kept to (insights-one-voice-plan.md
 * phase 1; Anthony, 12 October 2026: "we need to bring the insights section up
 * to this same standard"): a rule makes the first pick, the Head of Strategy
 * hands it to its agent when the rule reads it anew, and what was decided is
 * kept once — who decided it and in which week, the agent's sentence why, and
 * the rule's reading it was decided on, so an unchanged item keeps its
 * decision rather than being asked again. Keyword cannibalisation was first
 * (utils/insightCompetingAgent.ts); Page decisions, Strategy's service calls
 * and the screens' boxes follow.
 */

export const DECIDERS = ["AGENT", "RULE"] as const;
export const deciderValidator = v.union(...DECIDERS.map((decider) => v.literal(decider)));

/** The fields a judgement is kept with — optional, so one kept before the standard reads as the rule's. */
export const decidedFields = {
  decidedBy: v.optional(deciderValidator),
  decidedWeek: v.optional(v.string()),
  /** The agent's reason, in a sentence a client reads. */
  why: v.optional(v.string()),
  /** The rule's reading the decision was made on (`readingOf`). */
  signature: v.optional(v.string()),
};
