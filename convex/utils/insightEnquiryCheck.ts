import { v } from "convex/values";

/**
 * The enquiry check (docs/plans/active/insights-analyst-plan.md I42): before
 * any finding about enquiries goes out, does each real enquiry count once?
 * Three signs it doesn't, each from figures Hakken already reads — and the
 * Google Analytics work found the third on a client's website: 255 of the 271
 * people who clicked a link to another website "sent a form after it".
 *
 * - Two ways of counting rise and fall together: one enquiry counted twice.
 * - People send it again and again: repeats, or something doing it for them.
 * - Nearly everyone who leaves by a link goes on to enquire: the form counts
 *   as leaving the website, or bots fill it in.
 *
 * Small numbers say nothing either way. The result goes with the week; the
 * specialists are told, so a finding about enquiries says what is uncertain.
 */

export const enquiryProblemValidator = v.object({
  code: v.union(v.literal("countedTwice"), v.literal("repeated"), v.literal("leavesBefore")),
  event: v.string(),
  other: v.union(v.string(), v.null()),
  a: v.number(),
  b: v.number(),
});
export const enquiryCheckValidator = v.object({ ok: v.boolean(), problems: v.array(enquiryProblemValidator) });
