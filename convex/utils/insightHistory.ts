import { v } from "convex/values";

/**
 * The lists kept: Search Console's pages a month, and its searches by page over the last 90 days; Analytics' landing
 * pages, sources, each landing page by source, and each event a month; people a month; the pages read in visits that
 * ended in an enquiry over the last 90 days; and the website a day.
 */
export const HISTORY_KINDS = ["SC_PAGES", "SC_SEARCH_PAGES", "GA_PAGES", "GA_SOURCES", "GA_PAGE_SOURCES", "GA_EVENTS", "GA_MONTHS", "GA_JOURNEY", "DAYS"] as const;
export const historyKindValidator = v.union(...HISTORY_KINDS.map((kind) => v.literal(kind)));

/**
 * One line of a kept list. Which figures it carries goes by its kind:
 * Search Console's pages clicks, times shown and the position summed by times
 * shown; Analytics' pages and sources visits and enquiries; the months people
 * too; a day both sources' figures side by side.
 */
export const historyRowValidator = v.object({
  key: v.string(),
  clicks: v.optional(v.number()),
  impressions: v.optional(v.number()),
  positionSum: v.optional(v.number()),
  visits: v.optional(v.number()),
  /** Visits from Google's own search: the day's to set against Search Console's clicks. */
  googleVisits: v.optional(v.number()),
  enquiries: v.optional(v.number()),
  people: v.optional(v.number()),
  /** An event's times that month, counted as an enquiry or not (`GA_EVENTS`). */
  times: v.optional(v.number()),
});
