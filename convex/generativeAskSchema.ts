import { defineTable } from "convex/server";
import { v } from "convex/values";
import { aiEngineValidator } from "./seoAiEngines";

/**
 * A question a company asked AI assistants itself, from Generative Search's Ask AI assistants page
 * (docs/plans/active/generative-search-ask-plan-2026-11-25.md, A1). One row a question asked: the words, the
 * assistants, and the request each assistant's answer was bought by, so the page reads exactly the answers this ask
 * bought or reused. The answers themselves are filed in the shared store, as any check's are (`aiAnswers`).
 */
export const generativeAskTables = {
  generativeAsks: defineTable({
    companyId: v.id("companies"),
    /** The website's list the question belongs to (`listHold`), where Track this question puts it. */
    companyWebsiteId: v.id("companyWebsites"),
    prompt: v.string(),
    /** Each assistant asked, with the request its answer comes in by. */
    asked: v.array(v.object({ engine: aiEngineValidator, pullId: v.id("seoDataPulls") })),
    askedAt: v.number(),
    askedBy: v.optional(v.id("users")),
  }).index("by_hold_asked", ["companyWebsiteId", "askedAt"]),
};
