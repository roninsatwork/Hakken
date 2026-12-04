import { v } from "convex/values";
import { decidedFields } from "./insightDecided";

/**
 * Page decisions (docs/plans/active/insights-intelligence-plan.md phase 4,
 * "the Page plan taken further"): a verdict for every page of the website,
 * not only its money pages and guides — keep it, improve it, merge it into
 * another, redirect it, remove it — and the pages to create. Read from what
 * Hakken already holds: each page's visits and enquiries, Google's showings
 * and clicks, the links other websites point at it, the groups of pages
 * competing for one search, the monthly site audit's flags and the Page
 * plan's own actions. A page other websites link to is never removed without
 * a redirect: the links would be lost.
 */

export const VERDICTS = ["IMPROVE", "MERGE", "REDIRECT", "REMOVE", "KEEP"] as const;

export const REASONS = [
  // Improve: the Page plan's actions, a competing page made different, and the site audit's flags.
  "REBUILD", "RESTORE", "STRENGTHEN", "REFRESH", "REFRESH_OR_RETIRE", "KEEP_ROUTE", "COMPETING", "COMPETING_LINK", "REVIEW", "DUPLICATE", "THIN", "ORPHAN", "NOT_INDEXABLE",
  // Merge, redirect, remove.
  "COMPETING_MERGE", "BROKEN_LINKED", "UNUSED_LINKED", "BROKEN", "UNUSED",
  // Keep.
  "WORKING", "QUIET",
  // Any verdict the Page decisions specialist gave other than the rule's: its own sentence says why (`why`).
  "SPECIALIST",
] as const;

export const decisionValidator = v.object({
  path: v.string(),
  kind: v.union(v.string(), v.null()),
  type: v.string(),
  verdict: v.union(...VERDICTS.map((verdict) => v.literal(verdict))),
  reason: v.union(...REASONS.map((reason) => v.literal(reason))),
  /** The page a merge or a difference is read against. */
  into: v.union(v.string(), v.null()),
  visits: v.number(),
  enquiries: v.number(),
  views: v.union(v.number(), v.null()),
  shown: v.number(),
  clicks: v.number(),
  domains: v.union(v.number(), v.null()),
  flags: v.array(v.string()),
  // Who decided it and why (utils/insightDecided.ts): the rule, the Page decisions specialist, or Keyword cannibalisation's.
  ...decidedFields,
});

/** A page to create: a search rivals win and the website has no page for, or a buyer's question nothing answers. */
export const createValidator = v.object({
  search: v.string(),
  from: v.union(v.literal("GAP"), v.literal("QUESTION")),
  volume: v.union(v.number(), v.null()),
  /** Rivals ranking for it, and the best place one holds. */
  rivals: v.number(),
  best: v.union(v.number(), v.null()),
});
