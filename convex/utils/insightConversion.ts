import { v } from "convex/values";

/**
 * The Conversion specialist's pages (docs/plans/active/insights-analyst-plan.md
 * §4.1, phase 14, drawn as the Funnel, Page reviews, PageDetail and
 * Experiments boards): from being shown on Google to enquiring, against a year
 * before; each source's enquiry rate; each money page's review — how many
 * visitors it takes to win one enquiry, and Hakken's verdict — and the
 * changes worth making, each measured before and after.
 */

export const FUNNEL_STEPS = ["SHOWN", "CLICKED", "VISITED", "ENQUIRED"] as const;
export const funnelStepValidator = v.object({
  step: v.union(...FUNNEL_STEPS.map((step) => v.literal(step))),
  now: v.union(v.number(), v.null()),
  year: v.union(v.number(), v.null()),
  source: v.union(v.literal("searchConsole"), v.literal("analytics")),
});

export const sourceRowValidator = v.object({ channel: v.string(), visits: v.number(), enquiries: v.number(), visitsBefore: v.union(v.number(), v.null()), enquiriesBefore: v.union(v.number(), v.null()) });

export const VERDICTS = ["REWRITE_TOP", "ADD_PROOF", "MOVE_BUTTON", "ADD_PRICE", "ADD_COMPANY_FACTS", "KEEP"] as const;

export const pageReviewValidator = v.object({
  page: v.string(),
  title: v.union(v.string(), v.null()),
  kind: v.union(v.string(), v.null()),
  visits: v.number(),
  enquiries: v.number(),
  visitsBefore: v.union(v.number(), v.null()),
  enquiriesBefore: v.union(v.number(), v.null()),
  /** Where its visitors were just before, the biggest first (I36): a page of the website, another website, or none. */
  before: v.optional(v.array(v.object({ kind: v.union(v.literal("page"), v.literal("site"), v.literal("none")), label: v.string(), share: v.number() }))),
  /** Its last 90 days, for the review's chart beside the two years. */
  visits90: v.optional(v.union(v.number(), v.null())),
  enquiries90: v.optional(v.union(v.number(), v.null())),
  verdict: v.union(...VERDICTS.map((verdict) => v.literal(verdict))),
  /** Why, in a sentence; and the first steps, each a sentence. Hakken's words, never the page's (I22). */
  reason: v.string(),
  steps: v.array(v.string()),
});

export const conversionValidator = v.object({
  funnel: v.array(funnelStepValidator),
  sources: v.array(sourceRowValidator),
  pages: v.array(pageReviewValidator),
});

/** How the Conversion specialist reviews the pages. */
export const REVIEW_RULES = [
  "Review each money page you are given.",
  `Give each page one verdict: ${VERDICTS.join(", ")}. REWRITE_TOP when its opening no longer matches what its visitors came for; ADD_PROOF when it asks without showing results; MOVE_BUTTON when the first way to enquire comes late; ADD_PRICE when buyers can't tell what it costs; ADD_COMPANY_FACTS only for the home or about page whose structured data lacks Organization, LocalBusiness or ProfessionalService; KEEP when it works.`,
  "Say why in one plain sentence, and give two first steps, each a sentence saying what the page should do — never rewrite its words (I22). Never invent a figure: use only those given, and none in your sentences.",
  "Never write the word \"push\". Answer only with JSON: {\"pages\": [{\"page\": the path given, \"verdict\": one of the verdicts, \"reason\": a sentence, \"steps\": [two sentences]}]}.",
].join("\n");
