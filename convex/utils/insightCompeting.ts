import { v } from "convex/values";

/**
 * Keyword cannibalisation as Insights saved it (docs/plans/active/insights-intelligence-plan.md phase 3). The section
 * went on 4 December 2026 (insights-removal-2026-12-04.md); what's left is the saved group's shape, which the schema
 * keeps, and the two rules the eye's brief still reads. The rule itself is `cannibalisationRule.ts`.
 */

/**
 * Why a page should own a search, each step that narrowed the pages Google
 * shows for it, in the order they are weighed (`ownerOfSearch`).
 */
export const OWNER_WHYS = ["ARTICLE", "SELLS", "PLACE", "OTHER_PLACE", "NEAR", "NO_PLACE", "WORDS", "GOOGLE", "ENQUIRIES", "AGENT", "JEV"] as const;

const nullable = v.union(v.number(), v.null());
const nullableText = v.union(v.string(), v.null());
const decisionValidator = v.union(v.literal("OWNER"), v.literal("MERGE"), v.literal("DIFFERENTIATE"), v.literal("LINK"));
const whyValidator = v.union(...OWNER_WHYS.map((why) => v.literal(why)));

/** A group as it is kept (`insightCompetingGroups`) and read by the screens. */
export const competingGroupValidator = v.object({
  key: v.string(),
  name: v.string(),
  owner: v.string(),
  // The owner by search (12 October 2026) is optional: a group kept before it has none until the next week's run.
  pages: v.array(v.object({
    path: v.string(), kind: v.union(v.string(), v.null()), type: v.string(), visits: v.number(), enquiries: v.number(), recent: v.number(), recentBefore: nullable, shownAll: v.optional(nullable),
    clicks: v.number(), shown: v.number(), searches: v.number(), decision: decisionValidator,
    googleEnquiries: v.optional(v.number()), place: v.optional(nullableText), owns: v.optional(v.number()), ownsVolume: v.optional(nullable), into: v.optional(nullableText),
    reason: v.optional(v.string()),
  })),
  searches: v.array(v.object({
    search: v.string(), shown: v.number(), clicks: v.number(), split: v.boolean(), position: nullable, volume: nullable, top: v.string(),
    pages: v.array(v.object({ path: v.string(), shown: v.number(), clicks: v.number() })), gain: nullable,
    owner: v.optional(v.string()), why: v.optional(v.array(whyValidator)), place: v.optional(nullableText), reason: v.optional(v.string()),
    difficulty: v.optional(nullable),
    rulePage: v.optional(v.string()),
  })),
  shared: v.number(),
  split: v.number(),
  shown: v.number(),
  clicks: v.number(),
  enquiries: v.number(),
  recent: v.number(),
  recentBefore: nullable,
  gainClicks: nullable,
  gainEnquiries: nullable,
  sure: v.union(v.literal("LIKELY"), v.literal("ROUGH")),
  decidedBy: v.optional(v.union(v.literal("AGENT"), v.literal("RULE"))),
  decidedWeek: v.optional(v.string()),
  signature: v.optional(v.string()),
  // The specialist's words for the group, its figures named by key (insightCompetingAgent.summaryOf): they open its page and its finding.
  words: v.optional(v.object({ headline: v.string(), story: v.string() })),
});

/**
 * How Hakken decides which page owns a search, for the agents who write about
 * the website's pages (Anthony, 12 October 2026: "are you building these into
 * the agents so that they have this knowledge as it can be reused"): the
 * steps `ownerOfSearch` takes, in the order it takes them, so an agent never
 * gives advice the Keyword cannibalisation screens contradict.
 */
export const OWNER_RULE = [
  "Each search should have one page, chosen from the pages Google already shows for it, in this order. First the kind: a question goes to an article, any other search to a page that sells. Then the place: a search that names a place goes to that place's page, or to its county's when the town has none; a \"near me\" search goes to the page for a place where the business has an office; a search that names no place, only the country, or a place none of the pages is for goes to a page for no one place. Then the words: the page whose own words cover most of the search's. Then the page Google already sends most clicks to, then the page more people from Google's results enquired from.",
  "How often a search is searched never decides which page owns it, because the search is as big whichever page owns it; it decides which page owns the most. A page that owns searches is kept and made clearly about them. A page that owns none is merged into the page owning most of what it is shown for, with a redirect, when those searches are a third or more of all its showings, even when it brought enquiries, which the redirect carries over; an article beside a page that sells is kept and links to it; any other page is made clearly about something different.",
].join("\n");

/** The rule as the other agents are given it: the Keyword cannibalisation specialist decides, so they never do. */
export const COMPETING_RULE = [
  "Keyword cannibalisation — pages of the website competing for the same Google searches — is the Keyword cannibalisation specialist's, handed it by the Head of Strategy, and written up as its own findings. Never write a finding that merges or redirects a page, or that names the page that should own a search. If you mention competing pages, use the same rule it does:",
  OWNER_RULE,
].join("\n");
