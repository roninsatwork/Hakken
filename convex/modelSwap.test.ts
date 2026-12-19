import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { useFixedDay } from "@/src/test/realTime";
import { api } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { MODEL_SWAP_UNDO_DAYS } from "./aiModelService";
import schema from "./schema";

const modules = import.meta.glob("./**/*.*s");
const TEXT_JOBS = ["chat", "fast-chat", "agent", "workflow", "report", "router", "title", "transcription", "vision"];
const NO_USES: { jobIds: Id<"aiModelDefaults">[]; agentIds: Id<"agents">[] } = { jobIds: [], agentIds: [] };

/** Two priced models, one with no price, one that only chats; jobs, a company's own choice, and agents with and without a model. */
async function setUp(role: "SUPER_ADMIN" | "ADMIN" = "SUPER_ADMIN") {
  const t = convexTest(schema, modules);
  const ids = await t.run(async (ctx) => {
    const userId = await ctx.db.insert("users", { email: "boss@test.com", role });
    const model = (modelId: string, more: Record<string, unknown> = {}) => ctx.db.insert("aiModels", {
      modelId, displayName: modelId.toUpperCase(), providerKey: "google", isEnabled: true, isDefault: false, lastSyncedAt: 1,
      supportedUseCases: TEXT_JOBS, standardInputCostBelow200k: 1.5, outputResponseCost: 7.5, ...more,
    });
    await model("old-model");
    const newModel = await model("new-model");
    const oldModel = (await ctx.db.query("aiModels").withIndex("by_model_id", (q) => q.eq("modelId", "old-model")).first())!._id;
    await model("no-price", { standardInputCostBelow200k: 0, outputResponseCost: 0 });
    await model("only-chats", { supportedUseCases: ["chat"] });
    await model("switched-off", { isEnabled: false });
    const companyId = await ctx.db.insert("companies", { name: "Acme", createdAt: 1 } as never);
    const job = (useCase: string, modelId = "old-model", company?: Id<"companies">) => ctx.db.insert("aiModelDefaults", {
      scope: company ? "company" : "global", ...(company ? { companyId: company } : {}), useCase, providerKey: "google", modelId, updatedAt: 1,
    });
    const agent = (name: string, modelId: string, mode: "inherit" | "override" | undefined) => ctx.db.insert("agents", {
      name, modelId, ...(mode ? { modelSelectionMode: mode } : {}), thinkingMode: true, reasoningEffort: "HIGH", isActive: true, createdAt: 1, updatedAt: 1,
    });
    return {
      userId, oldModel, newModel,
      chat: await job("chat"),
      router: await job("router"),
      eye: await job("the-eye", "new-model"),
      embedding: await job("embedding"),
      acme: await job("chat", "old-model", companyId),
      analyst: await agent("Analyst", "old-model", "override"),
      older: await agent("Older agent", "old-model", undefined),
      follower: await agent("Follower", "old-model", "inherit"),
      label: await agent("Filing Clerk", "fast-chat (resolved at run time)", undefined),
    };
  });
  const read = () => t.run(async (ctx) => ({
    chat: await ctx.db.get(ids.chat), router: await ctx.db.get(ids.router), eye: await ctx.db.get(ids.eye), acme: await ctx.db.get(ids.acme),
    embedding: await ctx.db.get(ids.embedding), analyst: await ctx.db.get(ids.analyst), older: await ctx.db.get(ids.older), follower: await ctx.db.get(ids.follower),
    log: (await ctx.db.query("auditLogs").collect()).map((row) => row.actionType), swaps: await ctx.db.query("aiModelSwaps").collect(),
  }));
  return { t, ids, client: t.withIdentity({ subject: ids.userId }), read };
}

describe("swapping one model for another", () => {
  beforeEach(() => useFixedDay());
  afterEach(() => vi.useRealTimers());

  test("lists the jobs, companies' choices and agents that name a model, and what each could move to", async () => {
    const { client, ids } = await setUp();
    const { uses, models } = await client.query(api.modelSwap.getModelSwapChoices, {});

    // No embedding, no agent that follows its job, and no agent whose model is only a label.
    expect(uses.map((use) => use.id).sort()).toEqual([ids.chat, ids.router, ids.eye, ids.acme, ids.analyst, ids.older].sort());
    expect(uses.find((use) => use.id === ids.acme)).toMatchObject({ kind: "company", name: "Acme", useCase: "chat" });
    // A model that only chats can take Chat and not Router. One with no price can take nothing.
    expect(uses.find((use) => use.id === ids.chat)?.canMoveTo.sort()).toEqual(["new-model", "only-chats"]);
    expect(uses.find((use) => use.id === ids.router)?.canMoveTo).toEqual(["new-model"]);
    expect(models.find((model) => model.modelId === "no-price")?.canReplace).toBe(false);
    expect(models.some((model) => model.modelId === "switched-off")).toBe(false);
  });

  test("moves only what was ticked, and only the model", async () => {
    const { client, ids, read } = await setUp();
    const moved = await client.mutation(api.modelSwap.swapModel, { fromModelId: "old-model", toModelId: "new-model", jobIds: [ids.chat, ids.acme], agentIds: [ids.analyst] });

    expect(moved).toEqual({ jobs: 1, companies: 1, agents: 1 });
    const after = await read();
    expect([after.chat, after.acme, after.analyst].map((row) => row?.modelId)).toEqual(["new-model", "new-model", "new-model"]);
    expect([after.router, after.older, after.follower, after.embedding].map((row) => row?.modelId)).toEqual(["old-model", "old-model", "old-model", "old-model"]);
    // Thinking levels stay as they are.
    expect(after.analyst).toMatchObject({ reasoningEffort: "HIGH", thinkingMode: true, modelSelectionMode: "override" });
    expect(after.log).toEqual(["SWAP_AI_MODEL"]);
  });

  test("Undo puts back what the swap moved, and leaves a later change by hand", async () => {
    const { client, ids, read, t } = await setUp();
    await client.mutation(api.modelSwap.swapModel, { fromModelId: "old-model", toModelId: "new-model", jobIds: [ids.chat, ids.router], agentIds: [ids.older] });
    await t.run((ctx) => ctx.db.patch(ids.router, { modelId: "only-chats" }));

    const last = await client.query(api.modelSwap.getLastModelSwap, {});
    expect(last).toMatchObject({ from: "OLD-MODEL", to: "NEW-MODEL", stillThere: { jobs: 1, companies: 0, agents: 1 } });
    expect(await client.mutation(api.modelSwap.undoModelSwap, { id: last!.id })).toEqual({ jobs: 1, companies: 0, agents: 1 });

    const after = await read();
    expect(after.chat?.modelId).toBe("old-model");
    expect(after.older?.modelId).toBe("old-model");
    expect(after.router?.modelId).toBe("only-chats");
    // The Eye was on the new model before the swap, so it was never the swap's to move.
    expect(after.eye?.modelId).toBe("new-model");
    expect(after.log).toEqual(["SWAP_AI_MODEL", "UNDO_AI_MODEL_SWAP"]);
    expect(await client.query(api.modelSwap.getLastModelSwap, {})).toBeNull();
    await expect(client.mutation(api.modelSwap.undoModelSwap, { id: last!.id })).rejects.toThrow("undone already");
  });

  test("Undo puts back a model that couldn't do the job, as that's what was there", async () => {
    const { client, ids, read, t } = await setUp();
    await t.run((ctx) => ctx.db.patch(ids.router, { modelId: "only-chats" }));
    await client.mutation(api.modelSwap.swapModel, { fromModelId: "only-chats", toModelId: "new-model", jobIds: [ids.router], agentIds: [] });
    const last = await client.query(api.modelSwap.getLastModelSwap, {});
    await client.mutation(api.modelSwap.undoModelSwap, { id: last!.id });
    expect((await read()).router?.modelId).toBe("only-chats");
  });

  test("Undo is offered for a week, and says so if the old model was switched off", async () => {
    const { client, ids, t } = await setUp();
    await client.mutation(api.modelSwap.swapModel, { fromModelId: "old-model", toModelId: "new-model", jobIds: [ids.chat], agentIds: [] });
    const last = await client.query(api.modelSwap.getLastModelSwap, {});
    expect(last?.canUndo).toBe(true);
    await t.run((ctx) => ctx.db.patch(ids.oldModel, { isEnabled: false }));
    expect((await client.query(api.modelSwap.getLastModelSwap, {}))?.canUndo).toBe(false);
    await expect(client.mutation(api.modelSwap.undoModelSwap, { id: last!.id })).rejects.toThrow("OLD-MODEL can't run now");

    vi.setSystemTime(Date.now() + (MODEL_SWAP_UNDO_DAYS + 1) * 86_400_000);
    await expect(client.mutation(api.modelSwap.undoModelSwap, { id: last!.id })).rejects.toThrow("undone already");
  });

  test("a refused swap changes nothing at all", async () => {
    const { client, ids, read } = await setUp();
    const swap = (toModelId: string, rows: Partial<typeof NO_USES>) => client.mutation(api.modelSwap.swapModel, { fromModelId: "old-model", toModelId, ...NO_USES, ...rows });

    // Chat could move, but Router can't, so neither does.
    await expect(swap("only-chats", { jobIds: [ids.chat, ids.router] })).rejects.toThrow("ONLY-CHATS can't do one of these jobs");
    await expect(swap("no-price", { jobIds: [ids.chat] })).rejects.toThrow("no price");
    await expect(swap("switched-off", { jobIds: [ids.chat] })).rejects.toThrow("SWITCHED-OFF can't run now");
    await expect(swap("old-model", { jobIds: [ids.chat] })).rejects.toThrow("two different models");
    await expect(swap("new-model", { jobIds: [ids.embedding] })).rejects.toThrow("Embedding");
    await expect(swap("new-model", { agentIds: [ids.follower] })).rejects.toThrow("Nothing ticked");

    const after = await read();
    expect(after.chat?.modelId).toBe("old-model");
    expect(after.follower?.modelId).toBe("old-model");
    expect(after.log).toEqual([]);
    expect(after.swaps).toEqual([]);
  });

  test("only a super admin can read or swap", async () => {
    const { client, ids, read } = await setUp("ADMIN");
    await expect(client.query(api.modelSwap.getModelSwapChoices, {})).rejects.toThrow("Unauthorized");
    await expect(client.query(api.modelSwap.getLastModelSwap, {})).rejects.toThrow("Unauthorized");
    await expect(client.mutation(api.modelSwap.swapModel, { fromModelId: "old-model", toModelId: "new-model", jobIds: [ids.chat], agentIds: [] })).rejects.toThrow("Unauthorized");
    expect((await read()).chat?.modelId).toBe("old-model");
  });
});
