import { v } from "convex/values";
import { internal } from "./_generated/api";
import { internalAction, internalMutation } from "./_generated/server";
import { finishRun } from "./searchConsoleAgentRun";

/**
 * The Insights section was taken out on 4 December 2026, to be started again (docs/plans/active/
 * insights-removal-2026-12-04.md; Anthony: "i want to delete the insights section and start again"). Its weekly run,
 * its quick checks and the site structure review went with it. Two things can still reach it, and both end here:
 *
 * - A schedule or a Run button for one of the Insights team's agents. The agents stay, as their specialists write the
 *   words of What Hakken sees, but a run of their own now ends at once and says why.
 * - A step booked on the `INSIGHTS` or `STRUCTURE` chain. Their names stay in `collectionStepsSchema.ts`, as rows of
 *   both are kept, and a step on either closes every chain of theirs still open, so the watch never starts it again.
 */

export const INSIGHTS_RETIRED_SUMMARY =
  "The Insights section was taken out on 4 December 2026, so this agent has no run of its own. Its specialists still write what the eye on each page says.";

const CHAIN_GONE = "The Insights section was taken out on 4 December 2026.";
const OPEN_READ = 200;

export const closeRetiredRun = internalAction({
  args: { runId: v.id("agentRuns"), workflowExecutionId: v.optional(v.id("workflowExecutions")) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await ctx.runMutation(internal.roleRuns.markRunStarted, { runId: args.runId });
    await finishRun(ctx, args.runId, args.workflowExecutionId, "SUCCESS", INSIGHTS_RETIRED_SUMMARY);
    return null;
  },
});

export const retiredStep = internalMutation({
  args: v.any(),
  returns: v.null(),
  handler: async (ctx) => {
    const now = Date.now();
    const open = await ctx.db.query("collectionSteps").withIndex("by_open_booked", (q) => q.eq("closedAt", undefined)).take(OPEN_READ);
    for (const held of open) {
      if (held.chain === "INSIGHTS" || held.chain === "STRUCTURE") await ctx.db.patch(held._id, { closedAt: now, gaveUp: CHAIN_GONE, updatedAt: now });
    }
    return null;
  },
});
