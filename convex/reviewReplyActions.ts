"use node";

import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import { generateTextWithResolvedModel } from "./aiProviderRegistry";
import { gatherInstructions } from "./assistantKnowledge";
import { REPLIER } from "./utils/reviewReplier";

/** The most of a reply that's kept, as the drafts always were. */
const MOST_REPLY_CHARS = 2_000;

/**
 * A reply in the company's own voice to one of its reviews still waiting (docs/plans/active/discovery-local-reputation-ai-
 * plan.md, step 2): what Ask Hakken is told of the company, its prompt, rules and memories, with the replier's own part,
 * through the company's own chat model. Its cost is recorded to the company under the replier's agent. Nothing is posted.
 *
 * Written only when the eye is pressed on the review's page, and kept in `reviewReplyDrafts` so the next press is free
 * (advice-in-ask-hakken-2026-12-12.md; Anthony, 12 December 2026: "no advice on screens on the user frontend only through
 * the eye"). Until then every review filed had its reply drafted in advance. Null where the replier is off or the model
 * gave nothing.
 */
export async function draftReply(ctx: ActionCtx, job: {
  companyId: Id<"companies">;
  companyWebsiteId: Id<"companyWebsites">;
  listingId: Id<"listings">;
  business: string;
  review: { id: string; stars: number; text: string; name: string | null };
}): Promise<string | null> {
  await ctx.runMutation(internal.reviewReplies.ensureReplierInternal, {});
  if (!(await ctx.runQuery(internal.reviewReplies.replierOnInternal, {}))) return null;
  const instructions = await gatherInstructions(ctx, {
    companyId: job.companyId,
    surface: "COMPANY_CHAT",
    presentation: "WRITTEN",
    agent: { systemPrompt: REPLIER.systemPrompt, skills: [], alwaysMemories: [] },
  });
  const model = await ctx.runQuery(internal.aiModels.resolveModelConfigForExecution, { useCase: "chat", companyId: job.companyId });
  const prompt = JSON.stringify({
    task: "Draft a reply to this review from the business. Reply with the draft only.",
    business: job.business,
    review: { stars: job.review.stars, reviewer: job.review.name?.split(/\s+/)[0] ?? null, words: job.review.text },
  });
  const response = await generateTextWithResolvedModel({ model, systemInstruction: instructions.systemInstruction, contents: [{ type: "text", text: prompt }] });
  await ctx.runMutation(internal.wikiStaff.recordStaffModelCallInternal, {
    systemKey: REPLIER.systemKey,
    companyId: job.companyId,
    actionContext: "Drafting a reply to a review, asked for on the eye",
    modelId: model.modelId,
    providerKey: model.providerKey,
    providerModelId: model.providerModelId,
    inputTokens: response.inputTokens ?? 0,
    outputTokens: response.outputTokens ?? 0,
    promptContent: prompt,
    responseContent: response.text ?? "",
  });
  const text = (response.text ?? "").trim().slice(0, MOST_REPLY_CHARS);
  if (!text) return null;
  await ctx.runMutation(internal.reviewReplies.writeReplyDraft, { companyWebsiteId: job.companyWebsiteId, listingId: job.listingId, reviewId: job.review.id, text });
  return text;
}
