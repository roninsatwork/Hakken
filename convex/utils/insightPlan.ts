import { v } from "convex/values";

/**
 * Opportunities and the page plan (docs/plans/active/insights-analyst-plan.md
 * §4.1, phase 9, drawn as the Opportunities and Page plan boards): the
 * searches a website nearly wins, ranked by what winning them is worth — how
 * often each is made, where the website stands and how well the page it lands
 * on turns visitors into enquiries — and which page should win which search,
 * with what to do to each page. What each page should do, never its words
 * (I22: no rewriting).
 *
 * Worked out in the team's run from Search Console, Visibility and Analytics
 * together, and kept with the website, newest only.
 */

export const opportunityValidator = v.object({
  search: v.string(),
  /** Search Console's average place over 90 days, else Google's own results'. */
  place: v.number(),
  /** Searches a month, where Google's results say. */
  volume: v.union(v.number(), v.null()),
  /** Times Google showed the website for it in 90 days. */
  shown: v.union(v.number(), v.null()),
  page: v.union(v.string(), v.null()),
  /** The page's title, as Analytics last saw it (I41). */
  title: v.optional(v.union(v.string(), v.null())),
  /** The service page it belongs to, where the page is one. */
  service: v.union(v.string(), v.null()),
  /** The page's share of visits that enquire over 12 months, a percent to one place. */
  rate: v.union(v.number(), v.null()),
  /** Enquiries a month it would bring in Google's top three, where the page's rate is known. */
  worth: v.union(v.number(), v.null()),
});

/** In the order the plan lists them: enquiries lost first, then what is within reach, then what to keep. */
export const PLAN_ACTIONS = ["REBUILD", "RESTORE", "STRENGTHEN", "CREATE", "REFRESH", "REFRESH_OR_RETIRE", "KEEP_ROUTE", "KEEP"] as const;

export const planPageValidator = v.object({
  page: v.string(),
  title: v.union(v.string(), v.null()),
  /** The searches the page should win: its biggest within reach. */
  shouldWin: v.array(v.string()),
  action: v.union(...PLAN_ACTIONS.map((action) => v.literal(action))),
  /** Why, as a code its words name, with its figures. */
  why: v.string(),
  a: v.union(v.number(), v.null()),
  b: v.union(v.number(), v.null()),
  enquiries: v.number(),
  enquiriesBefore: v.union(v.number(), v.null()),
  /** Enquiries a year at stake, for the order. */
  stake: v.number(),
});

export const planValidator = v.object({
  opportunities: v.array(opportunityValidator),
  pages: v.array(planPageValidator),
  /** The website's share of visits that enquire over 12 months, a percent to one place. */
  siteRate: v.union(v.number(), v.null()),
});
