import type { MutationCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";

/**
 * Add one step to a run's timeline — what an agent's Observability shows.
 *
 * Anthony, 2026-09-23: "observability is all the steps the agent takes." The
 * model loop writes its own steps; an agent doing fixed work (the DataForSEO
 * Planner and Collector) writes them here, one per thing it did, so its
 * timeline reads like any other agent's. Numbered after the run's last step.
 */
export async function appendRunStep(
  ctx: MutationCtx,
  step: {
    runId: Id<"agentRuns">;
    agentId: Id<"agents">;
    companyId?: Id<"companies">;
    kind: Doc<"agentRunSteps">["kind"];
    status: "SUCCESS" | "FAILED" | "SKIPPED";
    input?: string;
    output?: string;
    costUsd?: number;
    /** Who was paid for the step, when it was not a model: "dataforseo". */
    providerKey?: string;
    /** A model step's model and how much text went in and came out, so a run shows where its cost went (2026-11-03). */
    modelId?: string;
    providerModelId?: string;
    inputTokens?: number;
    outputTokens?: number;
    startedAt?: number;
    error?: string;
  },
): Promise<Id<"agentRunSteps">> {
  const last = await ctx.db
    .query("agentRunSteps")
    .withIndex("by_run_step", (q) => q.eq("runId", step.runId))
    .order("desc")
    .first();
  const now = Date.now();
  // Each step marks its run as moving, so a run in many steps is judged by its
  // last one rather than its start (`roleRuns.ts`, `ROLE_RUN_LIVE_MS`).
  const run = await ctx.db.get(step.runId);
  if (run) await markRunMoving(ctx, run, now);
  return await ctx.db.insert("agentRunSteps", {
    runId: step.runId,
    agentId: step.agentId,
    ...(step.companyId ? { companyId: step.companyId } : {}),
    stepIndex: (last?.stepIndex ?? -1) + 1,
    kind: step.kind,
    status: step.status,
    ...(step.input !== undefined ? { input: step.input.slice(0, 4_000) } : {}),
    ...(step.output !== undefined ? { output: step.output.slice(0, 4_000) } : {}),
    ...(step.costUsd !== undefined ? { costUsd: step.costUsd } : {}),
    ...(step.providerKey ? { providerKey: step.providerKey } : {}),
    ...(step.modelId ? { modelId: step.modelId } : {}),
    ...(step.providerModelId ? { providerModelId: step.providerModelId } : {}),
    ...(step.inputTokens !== undefined ? { inputTokens: step.inputTokens } : {}),
    ...(step.outputTokens !== undefined ? { outputTokens: step.outputTokens } : {}),
    ...(step.error ? { error: step.error } : {}),
    startedAt: step.startedAt ?? now,
    completedAt: now,
  });
}

/**
 * How often a run's last move is written as it works (2026-12-02). Every step
 * and log line wrote it, so a run doing several things at once (Insights'
 * specialists, a collection's steps) wrote the same run from each, and Convex
 * tried 37 saves again in three days. The checks of whether a run is still
 * moving allow ten minutes or more (`ROLE_RUN_LIVE_MS`), where half a minute
 * is nothing, and the two short ones, a watch's minute or three, add it on
 * (`roleRuns.movedWithin`).
 */
export const RUN_MOVED_EVERY_MS = 30_000;

/**
 * A run marked as moving, unless it was marked within `every`: half a minute,
 * or 0 to mark it whatever its last mark (a step booked to start later).
 */
export async function markRunMoving(ctx: MutationCtx, run: Doc<"agentRuns">, now: number, every = RUN_MOVED_EVERY_MS): Promise<void> {
  if (now - run.updatedAt >= every) await ctx.db.patch(run._id, { updatedAt: now });
}
