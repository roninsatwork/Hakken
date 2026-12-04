import { v } from "convex/values";
import { decidedFields } from "./insightDecided";

/**
 * The quarter's strategy (docs/plans/active/insights-analyst-plan.md §4.1,
 * drawn as the Strategy board): each of the business's services — its
 * service pages and home page, with its articles together as its guides —
 * judged on what buyers search for, which pages bring enquiries, and how that
 * moved, as one of five calls: grow it, keep it steady, use buyers' words,
 * your call, or for readers. Worked out in the team's run, any business alike
 * (I4), from figures Hakken already holds.
 */

export const VERDICTS = ["GROW", "STEADY", "BUYERS_WORDS", "YOUR_CALL", "READERS"] as const;

export const serviceValidator = v.object({
  /** The service's page (its path), or "guides" for the articles together. */
  page: v.string(),
  title: v.union(v.string(), v.null()),
  kind: v.union(v.literal("SERVICE"), v.literal("HOME"), v.literal("GUIDES")),
  enquiries: v.number(),
  enquiriesBefore: v.union(v.number(), v.null()),
  visits: v.number(),
  people: v.number(),
  clicks: v.number(),
  clicksBefore: v.union(v.number(), v.null()),
  impressions: v.number(),
  impressionsBefore: v.union(v.number(), v.null()),
  verdict: v.union(...VERDICTS.map((verdict) => v.literal(verdict))),
  // Who called it and why (utils/insightDecided.ts): the rule, or the Head of Strategy (insights-one-voice-plan.md phase 3).
  ...decidedFields,
});

