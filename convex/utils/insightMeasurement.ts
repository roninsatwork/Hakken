import { v } from "convex/values";

/**
 * The Measurement check (docs/plans/active/insights-analyst-plan.md §4.1,
 * phase 13, drawn as the Measurement board): before Hakken advises on
 * conversion, whether the figures can be trusted — each real enquiry counted
 * once (I42), every way to enquire counted, enquiries valued, every visit on a
 * page, Google and Analytics agreeing home country with home country (I33),
 * and Google tying its clicks to pages (S2).
 *
 * Analytics' own checks (google-analytics-plan.md §6) are read as they are,
 * never worked out twice (I38); the rest from the facts the team read. Worked
 * out in the run and saved with the week, so the page and the findings agree.
 */

export const MEASUREMENT_CHECKS = [
  "enquiryCounted", "everyWayCounted", "enquiryEventsCounted", "enquiriesValued", "visitsHavePage", "googleAgrees", "googleTiesPages",
  "analyticsSteady", "referralsReal", "onlyThisWebsite",
] as const;

export const MEASUREMENT_STATUSES = ["LOOK", "LIMIT", "UNKNOWN", "PASSING"] as const;

export const measurementCheckValidator = v.object({
  check: v.union(...MEASUREMENT_CHECKS.map((check) => v.literal(check))),
  status: v.union(...MEASUREMENT_STATUSES.map((status) => v.literal(status))),
  /** What it found, as a code its words name. */
  found: v.string(),
  names: v.array(v.string()),
  a: v.union(v.number(), v.null()),
  b: v.union(v.number(), v.null()),
});

export const measurementDayValidator = v.object({ day: v.string(), clicks: v.number(), visits: v.number() });

export const measurementValidator = v.object({
  checks: v.array(measurementCheckValidator),
  /** Google's clicks and Analytics' visits from Google, a day each, the main home country. */
  byDay: v.array(measurementDayValidator),
});
