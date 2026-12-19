import { defineTable } from "convex/server";
import { v } from "convex/values";

/** Which model does each job, for the platform or for one company, and each time one model was swapped for another. */
export const modelChoiceTables = {
  aiModelDefaults: defineTable({
    scope: v.union(v.literal("global"), v.literal("company")),
    companyId: v.optional(v.id("companies")),
    useCase: v.string(),
    providerKey: v.string(),
    modelId: v.string(),
    fallbackModelId: v.optional(v.string()),
    updatedAt: v.number(),
    updatedBy: v.optional(v.id("users")),
  })
    .index("by_scope_use_case", ["scope", "useCase"])
    .index("by_company_use_case", ["companyId", "useCase"])
    // Answers "what is this provider currently handling?" before someone
    // switches it off. Without it that question means reading every default row
    // in the deployment, which grows with the number of companies.
    .index("by_provider", ["providerKey"]),

  /**
   * Each time one model was swapped for another (`modelSwap.ts`), with exactly what moved, so Undo can put the same
   * jobs and agents back. One row a swap, made only when a super admin presses Swap.
   */
  aiModelSwaps: defineTable({
    fromModelId: v.string(),
    toModelId: v.string(),
    /** The platform's and companies' job choices that moved. */
    jobIds: v.array(v.id("aiModelDefaults")),
    /** The agents with a model of their own that moved. */
    agentIds: v.array(v.id("agents")),
    swappedAt: v.number(),
    /** Left out once that person's account is erased (`personalDataService.ts`). */
    swappedBy: v.optional(v.id("users")),
    undoneAt: v.optional(v.number()),
    undoneBy: v.optional(v.id("users")),
  }),
};
