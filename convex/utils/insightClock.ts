import { v } from "convex/values";
import { FACT_UNITS } from "./insightFacts";
import { pageFactsValidator } from "./moneyPageChecks";

const unitValidator = v.union(...FACT_UNITS.map((unit) => v.literal(unit)));

export const clockValidator = v.object({
  /** The day its days start. */
  from: v.string(),
  why: v.union(v.literal("WRITTEN"), v.literal("PAGE_CHANGED")),
  /** The span it is judged on, 30 or 90 days. */
  days: v.number(),
  /** The watched figure's key with that span, without its period: `ga.landing./guide/.conversions.90`. */
  key: v.string(),
  /** The page it is about, whose changes start its days again. */
  page: v.optional(v.string()),
});

/** The finding's page as last read, to see it change. */
export const pageSeenValidator = v.object({ day: v.string(), facts: pageFactsValidator, structured: v.array(v.string()) });

/** Its watched figure so far, as this week's run read it. */
export const progressValidator = v.object({
  day: v.string(),
  now: v.number(),
  against: v.union(v.number(), v.null()),
  /** What it is set against: the same days a year before, the days just before, or the figure when written. */
  than: v.union(v.literal("YEAR"), v.literal("BEFORE"), v.literal("WRITTEN")),
  unit: unitValidator,
  from: v.optional(v.string()),
  to: v.optional(v.string()),
});
