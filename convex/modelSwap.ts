import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx, QueryCtx } from "./_generated/server";
import { AGENT_CATALOG_LIMIT } from "./agentInventory";
import { getDisabledProviderKeys, getEnabledModels, getModelByStableId, isModelServable, modelSupportsUseCase } from "./aiModels";
import { canProviderServeUseCase, EMBEDDING_MODEL_USE_CASE, GOOGLE_VERTEX_PROVIDER_KEY, isJudgmentProvider, MODEL_SWAP_UNDO_DAYS, withInferredProvider } from "./aiModelService";
import { superAdminMutation, superAdminQuery } from "./tenantFunctions";
import { appError } from "./utils/appError";

/**
 * Swap one AI model for another, everywhere it's chosen (docs/plans/active/swap-a-model-plan-2026-12-19.md; Anthony, 19 December
 * 2026: "a swap x model for y model and it does it for us").
 *
 * Only the model moves. An agent's thinking level is a field of its own, and the eye's is in code, so neither is ever written here
 * ("the thinking levels should stay the same we are just switching models").
 */

/** How many job choices the list reads: the platform's 14 at most, and each company's own. */
export const DEFAULT_ROWS_READ = 500;
const DAY_MS = 86_400_000;

const swapModelShape = v.object({
  modelId: v.string(),
  displayName: v.string(),
  providerKey: v.optional(v.string()),
  standardInputCostBelow200k: v.optional(v.number()),
  outputResponseCost: v.optional(v.number()),
  /** Switched on, on a provider that's on: what Undo needs of the old one. */
  isOn: v.boolean(),
  /** Switched on, on a provider that's on, and priced. */
  canReplace: v.boolean(),
});

const swapUseShape = v.object({
  /** The record that holds the choice: what `swapModel` is sent back. */
  id: v.union(v.id("aiModelDefaults"), v.id("agents")),
  kind: v.union(v.literal("job"), v.literal("company"), v.literal("agent")),
  modelId: v.string(),
  /** The job: a job's key, or the one an agent's model has to be able to do. */
  useCase: v.string(),
  /** The agent's name, or the company's. */
  name: v.optional(v.string()),
  /** The models it could move to. */
  canMoveTo: v.array(v.string()),
});

/** A price someone can weigh up. A judgment model is paid for what it reads alone, so its price out is nothing. */
function hasPrice(model: Doc<"aiModels">) {
  const pricedIn = (model.standardInputCostBelow200k ?? 0) > 0;
  return pricedIn && ((model.outputResponseCost ?? 0) > 0 || isJudgmentProvider(model.providerKey));
}

const agentJob = (agent: Doc<"agents">) => (agent.workflowId ? "workflow" : "agent");
const canDo = (model: Doc<"aiModels">, useCase: string) => modelSupportsUseCase(model, useCase) && canProviderServeUseCase(model.providerKey, useCase);

/** Every place a model is chosen by name, and the models one could be swapped for. */
export const getModelSwapChoices = superAdminQuery({
  args: {},
  returns: v.object({ models: v.array(swapModelShape), uses: v.array(swapUseShape) }),
  handler: async (ctx) => {
    const [enabled, disabledProviders, jobs, agents] = await Promise.all([
      getEnabledModels(ctx),
      getDisabledProviderKeys(ctx),
      ctx.db.query("aiModelDefaults").take(DEFAULT_ROWS_READ),
      ctx.db.query("agents").withIndex("by_name").take(AGENT_CATALOG_LIMIT),
    ]);
    const replacements = enabled.filter((model) => isModelServable(model, disabledProviders) && hasPrice(model));
    const canMoveTo = (useCase: string, modelId: string) =>
      replacements.filter((model) => model.modelId !== modelId && canDo(model, useCase)).map((model) => model.modelId);

    const companyIds = [...new Set(jobs.flatMap((row) => (row.companyId ? [row.companyId] : [])))];
    const companies = new Map((await Promise.all(companyIds.map((id) => ctx.db.get(id)))).flatMap((company) => (company ? [[company._id, company.name] as const] : [])));

    const uses = [
      // Embedding stays put: another model there means reading every document again. A choice left by a deleted company runs nothing.
      ...jobs
        .filter((row) => row.useCase !== EMBEDDING_MODEL_USE_CASE && (!row.companyId || companies.has(row.companyId)))
        .map((row) => ({
          id: row._id,
          kind: row.companyId ? ("company" as const) : ("job" as const),
          modelId: row.modelId,
          useCase: row.useCase,
          ...(row.companyId ? { name: companies.get(row.companyId) } : {}),
          canMoveTo: canMoveTo(row.useCase, row.modelId),
        })),
      // "inherit" follows the job, whatever id the record still carries. Anything else runs on its own (`agentRuntime.ts`).
      ...agents
        .filter((agent) => agent.modelSelectionMode !== "inherit")
        .map((agent) => ({ id: agent._id, kind: "agent" as const, modelId: agent.modelId, useCase: agentJob(agent), name: agent.name, canMoveTo: canMoveTo(agentJob(agent), agent.modelId) })),
    ];

    // A model in use may be switched off, and moving off it is the point. An id that's no model at all is a label the platform's
    // own agents carry ("fast-chat (resolved at run time)"), so it's left out.
    const enabledById = new Map(enabled.map((model) => [model.modelId, model]));
    const otherIds = [...new Set(uses.map((use) => use.modelId))].filter((id) => !enabledById.has(id));
    const others = (await Promise.all(otherIds.map((id) => getModelByStableId(ctx, id)))).flatMap((model) => (model ? [model] : []));
    const known = new Set([...enabledById.keys(), ...others.map((model) => model.modelId)]);
    const replaceable = new Set(replacements.map((model) => model.modelId));

    return {
      models: [...enabled, ...others].map((model) => ({
        modelId: model.modelId,
        displayName: model.displayName,
        providerKey: withInferredProvider(model).providerKey,
        standardInputCostBelow200k: model.standardInputCostBelow200k,
        outputResponseCost: model.outputResponseCost,
        isOn: isModelServable(model, disabledProviders),
        canReplace: replaceable.has(model.modelId),
      })),
      uses: uses.filter((use) => known.has(use.modelId)),
    };
  },
});

/** What moved, counted the way the screen says it. */
const movedShape = v.object({ jobs: v.number(), companies: v.number(), agents: v.number() });
type Moved = { jobs: number; companies: number; agents: number };

/**
 * Move these records to another model, leaving any that aren't on the first one now. A swap throws if the new model can't do
 * one of the jobs, and a mutation that throws saves nothing. Undo asks nothing of each job: it puts back what was there.
 */
async function moveModel(
  ctx: MutationCtx & { userId: Id<"users"> },
  args: { fromModelId: string; to: Doc<"aiModels">; jobIds: Id<"aiModelDefaults">[]; agentIds: Id<"agents">[]; now: number; undoing?: boolean },
) {
  const to = withInferredProvider(args.to);
  const check = (useCase: string) => {
    if (!args.undoing && !canDo(to, useCase)) throw appError("CONFLICT", `${to.displayName} can't do one of these jobs now. Go back and check the list.`);
  };
  const moved: Moved = { jobs: 0, companies: 0, agents: 0 };
  const jobIds: Id<"aiModelDefaults">[] = [];
  const agentIds: Id<"agents">[] = [];
  for (const id of new Set(args.jobIds)) {
    const row = await ctx.db.get(id);
    if (!row || row.modelId !== args.fromModelId) continue;
    if (row.useCase === EMBEDDING_MODEL_USE_CASE) throw appError("INVALID_INPUT", "Embedding can't be swapped. Every document would have to be read again.");
    check(row.useCase);
    await ctx.db.patch(id, { modelId: to.modelId, providerKey: to.providerKey ?? GOOGLE_VERTEX_PROVIDER_KEY, updatedAt: args.now, updatedBy: ctx.userId });
    moved[row.companyId ? "companies" : "jobs"] += 1;
    jobIds.push(id);
  }
  for (const id of new Set(args.agentIds)) {
    const agent = await ctx.db.get(id);
    if (!agent || agent.modelId !== args.fromModelId || agent.modelSelectionMode === "inherit") continue;
    check(agentJob(agent));
    await ctx.db.patch(id, { modelId: to.modelId, updatedAt: args.now });
    moved.agents += 1;
    agentIds.push(id);
  }
  return { moved, jobIds, agentIds };
}

export const swapModel = superAdminMutation({
  args: {
    fromModelId: v.string(),
    toModelId: v.string(),
    jobIds: v.array(v.id("aiModelDefaults")),
    agentIds: v.array(v.id("agents")),
  },
  returns: movedShape,
  handler: async (ctx, args) => {
    if (args.fromModelId === args.toModelId) throw appError("INVALID_INPUT", "Choose two different models.");
    const next = await getModelByStableId(ctx, args.toModelId);
    if (!next) throw appError("NOT_FOUND", "That model isn't in the list any more.");
    if (!isModelServable(next, await getDisabledProviderKeys(ctx))) throw appError("CONFLICT", `${next.displayName} can't run now. Switch on the model and its provider first.`);
    if (!hasPrice(withInferredProvider(next))) throw appError("INVALID_INPUT", "That model has no price yet. Add one on its page first.");

    const now = Date.now();
    const { moved, jobIds, agentIds } = await moveModel(ctx, { fromModelId: args.fromModelId, to: next, jobIds: args.jobIds, agentIds: args.agentIds, now });
    if (jobIds.length + agentIds.length === 0) throw appError("INVALID_INPUT", "Nothing ticked uses that model now.");

    await ctx.db.insert("aiModelSwaps", { fromModelId: args.fromModelId, toModelId: args.toModelId, jobIds, agentIds, swappedAt: now, swappedBy: ctx.userId });
    await ctx.db.insert("auditLogs", {
      actionType: "SWAP_AI_MODEL",
      actorId: ctx.userId,
      entityType: "systemConfig",
      entityId: "SYSTEM_AI_MODEL_DEFAULTS",
      timestamp: now,
      metadata: JSON.stringify({ from: args.fromModelId, to: args.toModelId, ...moved, jobIds, agentIds }),
    });
    return moved;
  },
});

/** The newest swap, while Undo can still do something about it. */
async function undoableSwap(ctx: QueryCtx) {
  const swap = await ctx.db.query("aiModelSwaps").order("desc").first();
  if (!swap || swap.undoneAt || swap.swappedAt < Date.now() - MODEL_SWAP_UNDO_DAYS * DAY_MS) return null;
  return swap;
}

export const getLastModelSwap = superAdminQuery({
  args: {},
  returns: v.union(v.null(), v.object({ id: v.id("aiModelSwaps"), from: v.string(), to: v.string(), stillThere: movedShape, canUndo: v.boolean() })),
  handler: async (ctx) => {
    const swap = await undoableSwap(ctx);
    if (!swap) return null;
    const [jobs, agents, from, to, disabledProviders] = await Promise.all([
      Promise.all(swap.jobIds.map((id) => ctx.db.get(id))),
      Promise.all(swap.agentIds.map((id) => ctx.db.get(id))),
      getModelByStableId(ctx, swap.fromModelId),
      getModelByStableId(ctx, swap.toModelId),
      getDisabledProviderKeys(ctx),
    ]);
    // Only what's still on the new model: a row changed by hand since is no longer the swap's, and Undo leaves it.
    const onIt = jobs.filter((row) => row?.modelId === swap.toModelId);
    const stillThere = {
      jobs: onIt.filter((row) => !row?.companyId).length,
      companies: onIt.filter((row) => row?.companyId).length,
      agents: agents.filter((agent) => agent?.modelId === swap.toModelId && agent.modelSelectionMode !== "inherit").length,
    };
    if (stillThere.jobs + stillThere.companies + stillThere.agents === 0) return null;
    return { id: swap._id, from: from?.displayName ?? swap.fromModelId, to: to?.displayName ?? swap.toModelId, stillThere, canUndo: isModelServable(from, disabledProviders) };
  },
});

export const undoModelSwap = superAdminMutation({
  args: { id: v.id("aiModelSwaps") },
  returns: movedShape,
  handler: async (ctx, args) => {
    const swap = await undoableSwap(ctx);
    if (!swap || swap._id !== args.id) throw appError("CONFLICT", `It was undone already, a newer swap was made or the ${MODEL_SWAP_UNDO_DAYS} days are up.`);
    const old = await getModelByStableId(ctx, swap.fromModelId);
    if (!old || !isModelServable(old, await getDisabledProviderKeys(ctx))) throw appError("CONFLICT", `${old?.displayName ?? swap.fromModelId} can't run now. Switch on the model and its provider, then undo.`);

    const now = Date.now();
    const { moved, jobIds, agentIds } = await moveModel(ctx, { fromModelId: swap.toModelId, to: old, jobIds: swap.jobIds, agentIds: swap.agentIds, now, undoing: true });
    await ctx.db.patch(swap._id, { undoneAt: now, undoneBy: ctx.userId });
    await ctx.db.insert("auditLogs", {
      actionType: "UNDO_AI_MODEL_SWAP",
      actorId: ctx.userId,
      entityType: "systemConfig",
      entityId: "SYSTEM_AI_MODEL_DEFAULTS",
      timestamp: now,
      metadata: JSON.stringify({ from: swap.toModelId, to: swap.fromModelId, ...moved, jobIds, agentIds }),
    });
    return moved;
  },
});
