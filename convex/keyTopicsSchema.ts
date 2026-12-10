import { defineTable } from "convex/server";
import { v } from "convex/values";

/**
 * A website's key topics: what its owner wants people to find it for on Google, such as Web design or Branding (Anthony,
 * 10 December 2026: "should we have a screen on the settings section for the users of a website to add their key topics in
 * for us as part of the setup"). Topical Authority sorts the website's keywords into them, and leaves out what fits none.
 *
 * They're one company's own words about its own website, so they're read only through its hold (`by_hold`), and go with it.
 */

export const foundTopicValidator = v.object({ name: v.string(), covers: v.string() });
/** What the website's own pages sell, as its Key topics page names them. */
export const sellingKindValidator = v.union(v.literal("SERVICE"), v.literal("PRODUCT"));

export const keyTopicTables = {
  keyTopics: defineTable({
    companyId: v.id("companies"),
    companyWebsiteId: v.id("companyWebsites"),
    name: v.string(),
    /** The services or products in it, as a person reads them: "Web design, web development, WordPress and Webflow". */
    covers: v.string(),
    /** Read from the website's own pages and not changed since, or typed or changed by a person. */
    from: v.union(v.literal("WEBSITE"), v.literal("PERSON")),
    /** Topics a person joined to this one, so reading the website again never offers them. */
    joined: v.optional(v.array(v.string())),
    updatedAt: v.number(),
  })
    .index("by_hold", ["companyWebsiteId"]),

  /**
   * One reading of a website's own pages: for the topics it has (FIND), or for what one topic covers (SUGGEST). One row of
   * each kind a website, written over by the next press, so opening or reloading the page never reads, or charges, again.
   */
  keyTopicReads: defineTable({
    companyId: v.id("companies"),
    companyWebsiteId: v.id("companyWebsites"),
    kind: v.union(v.literal("FIND"), v.literal("SUGGEST")),
    /** Told apart from the press before it: a screen shows only the answer to its own press. */
    press: v.number(),
    status: v.union(v.literal("READING"), v.literal("DONE"), v.literal("FAILED")),
    sells: v.optional(sellingKindValidator),
    /** For FIND: what isn't on the list yet. */
    topics: v.optional(v.array(foundTopicValidator)),
    /** For SUGGEST: the topic asked about, and what it covers. Empty where the website has nothing about it. */
    name: v.optional(v.string()),
    covers: v.optional(v.string()),
    runId: v.id("agentRuns"),
    pressedBy: v.id("users"),
    startedAt: v.number(),
  })
    .index("by_hold_kind", ["companyWebsiteId", "kind"]),
};
