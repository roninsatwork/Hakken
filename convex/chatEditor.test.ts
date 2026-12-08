import { convexTest } from "convex-test";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import schema from "./schema";
import { generateTextWithResolvedModel } from "./aiProviderRegistry";
import { judgeWords, prepareSeesJudge } from "./seesJudge";

/**
 * The Editor on a chat answer once it is on screen (ask-hakken-one-team-plan-2026-12-08.md, step 4; A2 and A5): every
 * typed figure is checked against what the run's tools read, a fault is written again once, and the rewrite replaces the
 * answer only if it is better, with the line under it. The model's and Jev's answers are stubbed; the checks are real.
 */
vi.mock("./aiProviderRegistry", async (importOriginal) => ({ ...(await importOriginal<typeof import("./aiProviderRegistry")>()), generateTextWithResolvedModel: vi.fn() }));
vi.mock("./seesJudge", async (importOriginal) => ({ ...(await importOriginal<typeof import("./seesJudge")>()), prepareSeesJudge: vi.fn(async () => ({ modes: {} })), judgeWords: vi.fn(async () => null) }));

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
const rewrite = vi.mocked(generateTextWithResolvedModel);
const jev = vi.mocked(judgeWords);
const prepared = vi.mocked(prepareSeesJudge);

beforeEach(() => {
  rewrite.mockReset();
  jev.mockReset();
  jev.mockResolvedValue(null);
  prepared.mockReset();
  prepared.mockResolvedValue({ modes: {} } as Awaited<ReturnType<typeof prepareSeesJudge>>);
});

const READ = JSON.stringify({ website: "ronins.co.uk", clicks: 1234, impressions: 18_900, previousClicks: 1100 });

/** An answer on ronins.co.uk's chat, with the run that wrote it and what that run's tool read. */
async function answered(t: ReturnType<typeof harness>, answer: string, read: string | null = READ) {
  return await t.run(async (ctx) => {
    const now = Date.now();
    const companyId = await ctx.db.insert("companies", { name: "Ronins", createdAt: now });
    const agentId = await ctx.db.insert("agents", { name: "Ask Hakken", systemKey: "ASSISTANT", modelId: "model-test", thinkingMode: false, isActive: true, createdAt: now, updatedAt: now });
    const threadId = await ctx.db.insert("threads", { companyId, createdAt: now, updatedAt: now });
    await ctx.db.insert("messages", { threadId, role: "user", content: "Why did clicks change?", createdAt: now - 10 });
    const messageId = await ctx.db.insert("messages", { threadId, role: "assistant", content: answer, createdAt: now });
    const runId = await ctx.db.insert("agentRuns", { agentId, triggerType: "EVENT", objective: "Why did clicks change?", title: "Ask Hakken", status: "SUCCESS", companyId, startedAt: now, updatedAt: now });
    if (read) {
      await ctx.db.insert("agentToolCalls", { runId, agentId, normalizedToolName: "search_console", handlerMapping: "searchConsole", argumentsJson: "{}", resultJson: read, status: "SUCCESS", requiredRole: "ADMIN", sideEffectLevel: "READ", confirmationRequired: false, companyId, startedAt: now });
    }
    return { runId, messageId };
  });
}

async function after(t: ReturnType<typeof harness>, ids: { runId: Id<"agentRuns">; messageId: Id<"messages"> }) {
  return await t.run(async (ctx) => ({
    message: await ctx.db.get(ids.messageId),
    lines: (await ctx.db.query("agentLogs").collect()).filter((log) => log.runId === ids.runId).map((log) => `${log.interactionType}: ${log.responseContent}`),
  }));
}

describe("checkReply", () => {
  test("an answer whose every figure was read stands, and the run says it was checked", async () => {
    const t = harness();
    const ids = await answered(t, "You got 1,234 clicks from 18,900 impressions, 134 more clicks than the 1,100 before.");
    await t.action(internal.chatEditor.checkReply, { ...ids, role: "INSIGHTS_SEARCH" });
    const { message, lines } = await after(t, ids);
    expect(rewrite).not.toHaveBeenCalled();
    expect(message?.correction).toBeUndefined();
    expect(lines).toEqual(["The Editor: Checked every figure against 1 read. Nothing to put right."]);
  });

  test("a figure no read holds is written again, and the answer is put right with its line", async () => {
    const t = harness();
    const ids = await answered(t, "You got 1,500 clicks last month.");
    rewrite.mockResolvedValue({ text: "You got 1,234 clicks last month.", inputTokens: 900, outputTokens: 20 } as Awaited<ReturnType<typeof generateTextWithResolvedModel>>);
    await t.action(internal.chatEditor.checkReply, { ...ids, role: "INSIGHTS_SEARCH" });
    const { message, lines } = await after(t, ids);
    expect(rewrite).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(rewrite.mock.calls[0][0].contents)).toContain("which no figure read in this conversation holds");
    expect(message?.content).toBe("You got 1,234 clicks last month.");
    expect(message?.correction).toBe("FIGURE");
    expect(message?.correctedAt).toBeTypeOf("number");
    expect(lines[0]).toMatch(/^The Editor: Sent back once: It gives "1,500"/);
    expect(lines.at(-1)).toBe("The Editor: Put right on screen.");
  });

  test("a rewrite no better leaves the first answer on screen", async () => {
    const t = harness();
    const ids = await answered(t, "You got 1,500 clicks last month.");
    rewrite.mockResolvedValue({ text: "You got 1,600 clicks last month." } as Awaited<ReturnType<typeof generateTextWithResolvedModel>>);
    await t.action(internal.chatEditor.checkReply, { ...ids, role: "INSIGHTS_SEARCH" });
    const { message, lines } = await after(t, ids);
    expect(message?.content).toBe("You got 1,500 clicks last month.");
    expect(message?.correction).toBeUndefined();
    expect(lines.at(-1)).toMatch(/^The Editor: The rewrite was no better/);
  });

  test("a plain-words fault with every figure read is put right as words, not as a figure", async () => {
    const t = harness();
    const ids = await answered(t, "You had 1,234 clicks and some enquiries.");
    rewrite.mockResolvedValue({ text: "You had 1,234 clicks and some conversions." } as Awaited<ReturnType<typeof generateTextWithResolvedModel>>);
    await t.action(internal.chatEditor.checkReply, ids);
    const { message } = await after(t, ids);
    expect(message?.content).toBe("You had 1,234 clicks and some conversions.");
    expect(message?.correction).toBe("WORDS");
  });

  test("an answer that read nothing took the quick path and isn't checked", async () => {
    const t = harness();
    const ids = await answered(t, "You got 1,500 clicks last month.", null);
    await t.action(internal.chatEditor.checkReply, ids);
    const { message, lines } = await after(t, ids);
    expect(rewrite).not.toHaveBeenCalled();
    expect(message?.content).toBe("You got 1,500 clicks last month.");
    expect(lines).toEqual([]);
  });

  test("Jev reads only an answer that gives advice, and its fault is put right in words", async () => {
    const t = harness();
    prepared.mockResolvedValue({ modes: {}, model: { modelId: "jev" } } as unknown as Awaited<ReturnType<typeof prepareSeesJudge>>);
    jev.mockResolvedValue("a step fits any website.");
    const report = await answered(t, "You got 1,234 clicks last month, up from 1,100.");
    await t.action(internal.chatEditor.checkReply, report);
    expect(jev).not.toHaveBeenCalled();

    const advice = await answered(t, "You got 1,234 clicks last month.\n\n- Keep building helpful pages for every search you care about.");
    rewrite.mockResolvedValue({ text: "You got 1,234 clicks last month.\n\n- Rewrite the pricing page's title to name the search it shows for." } as Awaited<ReturnType<typeof generateTextWithResolvedModel>>);
    await t.action(internal.chatEditor.checkReply, advice);
    expect(jev).toHaveBeenCalledTimes(1);
    const { message } = await after(t, advice);
    expect(message?.correction).toBe("WORDS");
  });

  test("an answer changed meanwhile is left as it was", async () => {
    const t = harness();
    const ids = await answered(t, "You got 1,500 clicks last month.");
    const changed = await t.mutation(internal.chatEditorReads.putRight, { messageId: ids.messageId, was: "Something else", content: "New", correction: "FIGURE" });
    expect(changed).toBe(false);
    const { message } = await after(t, ids);
    expect(message?.content).toBe("You got 1,500 clicks last month.");
  });
});

describe("chatSpecialist", () => {
  test("finds a role's agent, and nothing for a role that isn't the team's", async () => {
    const t = harness();
    await t.run(async (ctx) => {
      const now = Date.now();
      await ctx.db.insert("agents", { name: "Insights: Search Specialist", systemKey: "INSIGHTS_SEARCH", modelId: "model-test", thinkingMode: false, isActive: true, systemPrompt: "You read Search Console.", createdAt: now, updatedAt: now });
    });
    const member = await t.query(internal.chatEditorReads.chatSpecialist, { role: "INSIGHTS_SEARCH" });
    expect(member?.name).toBe("Insights: Search Specialist");
    expect(member?.instructions).toBe("You read Search Console.");
    expect(await t.query(internal.chatEditorReads.chatSpecialist, { role: "ASSISTANT" })).toBeNull();
  });
});
