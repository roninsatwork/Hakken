import { v } from "convex/values";

/**
 * Drafted fixes for what lives off the website (docs/plans/active/
 * insights-analyst-plan.md I23, phases 10 and 11, drawn as the VisLocal,
 * VisReviews and VisLinks boards): Business Profile posts, category, name and
 * description changes; a review request and replies to reviews waiting; and
 * an email to each site that links to rivals but not to the business. Each
 * carries a tagged link (I39), so Analytics' campaigns count the visits and
 * enquiries it brought and the Track record shows them beside it.
 *
 * Until Google approves Hakken's Business Profile access (I31) and while
 * nothing is emailed in alpha (I17), an approved draft is copied for the
 * person to paste or send themselves.
 */

export const DRAFT_AREAS = ["LOCAL", "REVIEWS", "LINKS"] as const;

export const DRAFT_KINDS = ["CATEGORY", "NAME", "DESCRIPTION", "POST", "REVIEW_REQUEST", "REVIEW_REPLIES", "OUTREACH"] as const;

export const DRAFT_STATUSES = ["DRAFTED", "APPROVED", "DISMISSED"] as const;

export const draftKindValidator = v.union(...DRAFT_KINDS.map((kind) => v.literal(kind)));
export const draftAreaValidator = v.union(...DRAFT_AREAS.map((area) => v.literal(area)));
export const draftStatusValidator = v.union(...DRAFT_STATUSES.map((status) => v.literal(status)));

/** How every draft is written: the business's own voice, nothing made up. */
export const DRAFT_RULES = [
  "You draft fixes a business will copy and use under its own name. Write in plain, warm British English, in the business's voice; never mention any software, AI or supplier.",
  "Never invent a figure, a client, a result, an award or a claim: use only what you are given. Leave a [square-bracketed gap] where the business must fill something in.",
  "Never write the word \"push\". Keep a post under 1,500 characters, a description under 750, an email under 150 words.",
  "Answer only with JSON: {\"drafts\": [{\"kind\": one of the kinds you are given, \"target\": what it is for, \"why\": one short sentence, \"title\": a few words saying what it is, \"body\": the words to paste or send, \"page\": the website page it should link to, from the pages given, or null}]}.",
].join("\n");
