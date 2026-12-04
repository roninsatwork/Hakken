import { v } from "convex/values";
import { enquiryCheckValidator } from "./insightEnquiryCheck";
import { serviceValidator } from "./insightStrategy";

/**
 * The executive summary's scorecard (docs/plans/active/insights-analyst-plan.md
 * §4.1, drawn as the Main board): each measure a board reads, the last 90
 * days against the same weeks last year (I12, I43) and against the rivals
 * where there is a league for it, with a plain status. Worked out in the
 * team's run from the facts it read and saved with the week, so the summary
 * opens without reading the sources again (§8).
 */

export const SCORE_MEASURES = [
  "enquiries", "visitors", "visitorsPerEnquiry", "googleVisits", "googleClicksPerEnquiry", "googleEnquiries",
  "aiVisits", "marketShare", "aiMentions", "strength", "reviews",
] as const;

export const scoreValidator = v.object({
  measure: v.union(...SCORE_MEASURES.map((measure) => v.literal(measure))),
  now: v.union(v.number(), v.null()),
  before: v.union(v.number(), v.null()),
  /** "percent" for a share; the rest are counts. */
  unit: v.union(v.literal("count"), v.literal("percent")),
  lowerIsBetter: v.boolean(),
  place: v.union(v.number(), v.null()),
  places: v.union(v.number(), v.null()),
  status: v.union(v.literal("ON_TRACK"), v.literal("WATCH"), v.literal("BEHIND")),
});

export const monthValidator = v.object({
  month: v.string(),
  visits: v.number(),
  conversions: v.number(),
  /**
   * People that month, as Google counts a month whole: people can't be added
   * up across days, so this is asked of Analytics by month (Anthony,
   * 2026-10-12: why 18, 19 and 39 differ). Absent on weeks before it.
   */
  people: v.optional(v.number()),
});
export const shareMonthValidator = v.object({
  month: v.string(),
  you: v.number(),
  total: v.number(),
  /** Each rival's estimated Google visitors that month, by its address, so a chart shows the others too (Anthony, 2026-10-12); absent on weeks before it. */
  rivals: v.optional(v.array(v.object({ host: v.string(), value: v.number() }))),
});

export const weekSummaryValidator = v.object({
  scorecard: v.array(scoreValidator),
  /** Whether each real enquiry counts once (I42); absent on weeks before the check. */
  enquiryCheck: v.optional(enquiryCheckValidator),
  /** Each service and its call, for the quarter's strategy (§4.1); absent on weeks before it. */
  services: v.optional(v.array(serviceValidator)),
  enquiriesByMonth: v.array(monthValidator),
  shareByMonth: v.array(shareMonthValidator),
  /**
   * The Head of Strategy's summary for the managing director: two or three
   * short paragraphs, every figure filled from the facts the Editor checked
   * (Executive summary, approved 12 Oct 2026); absent on weeks before it.
   */
  paragraphs: v.optional(v.array(v.string())),
  /**
   * DataForSEO's rankings that week against the week before: searches on page
   * one, and of them how many show Google's AI overview — for the six tests
   * (insights-intelligence-plan.md, phase 8); absent on weeks before it.
   */
  rankings: v.optional(v.object({ day: v.string(), pageOne: v.number(), pageOneBefore: v.number(), aiWith: v.number(), aiOf: v.number() })),
  /** The Analyst's words on why the enquiries moved, for the period it read; absent on weeks before it. */
  why: v.optional(v.object({ period: v.string(), compare: v.union(v.literal("YEAR_AGO"), v.literal("BEFORE")), paragraph: v.string() })),
  /**
   * Keyword cannibalisation summed up (insights-intelligence-plan.md phase 3):
   * the groups of the website's pages splitting Google's searches over Search
   * Console's last 90 days, and the biggest; absent on weeks before it.
   */
  competing: v.optional(v.object({
    groups: v.number(), pages: v.number(), shared: v.number(), shown: v.number(), clicks: v.number(),
    biggest: v.object({ key: v.string(), name: v.string(), pages: v.number(), shared: v.number(), shown: v.number(), clicks: v.number() }),
  })),
  /** How many facts the team read, and explanations its specialists ruled out. */
  checked: v.number(),
  ruledOut: v.number(),
});

/**
 * A report, frozen as written (§4.1, §4.2, I6, I7): its words with the figures
 * filled in, the scorecard and the charts' figures as they were that day,
 * the findings it names, what Hakken did, and — for the board — the risks,
 * the opportunities and the decision it recommends. Never rewritten.
 */
export const reportBodyValidator = v.object({
  headline: v.string(),
  summary: v.string(),
  /** "In one minute" for the board; what happened for a month; the findings for a week. */
  points: v.array(v.string()),
  next: v.array(v.string()),
  risks: v.array(v.string()),
  opportunities: v.array(v.string()),
  decision: v.union(v.string(), v.null()),
  scorecard: v.array(scoreValidator),
  findings: v.array(v.object({ findingId: v.union(v.id("insightFindings"), v.null()), headline: v.string(), action: v.string() })),
  did: v.array(v.object({ work: v.string(), count: v.number() })),
  enquiriesByMonth: v.array(monthValidator),
  shareByMonth: v.array(shareMonthValidator),
  /** The figures the words were filled from, as read that day. */
  facts: v.array(v.object({ key: v.string(), label: v.string(), value: v.number(), unit: v.string() })),
});

export const REPORT_KINDS = ["WEEKLY", "MONTHLY", "BOARD"] as const;
