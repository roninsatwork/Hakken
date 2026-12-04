import { convexTest } from "convex-test";
import { describe, expect, test } from "vitest";
import type { Doc, Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";
import schema from "./schema";
import { creditCycleFinished, creditCycleLine, creditCycleLineDropped, creditPullSettled, creditQuestionChecked } from "./creditHooks";
import { creditKindOfLine, creditUnitsOfAnswer, creditUnitsOfRequest, creditUnitsUpFront, DEFAULT_CREDIT_PRICES, sectionOfWork } from "./creditKinds";

/**
 * A tracked question checked at a scheduled check is charged by the question (data-follows-features-2026-11-25.md;
 * Anthony, 26 November 2026, "Yes, build it"): 6 credits, whatever number of assistants it goes to, with the first
 * Google check of each search they ran, on one line in Generative Search. A question none of whose answers comes back
 * isn't charged.
 */

const modules = import.meta.glob("./**/*.*s");
const asCtx = (ctx: unknown) => ctx as MutationCtx;

async function seed(ctx: MutationCtx) {
  const companyId = await ctx.db.insert("companies", { name: "More Handles", createdAt: Date.now() });
  const websiteId = await ctx.db.insert("websites", { host: "morehandles.co.uk", displayHost: "morehandles.co.uk", firstSeenAt: Date.now() });
  const holdId = await ctx.db.insert("companyWebsites", { companyId, websiteId, createdAt: Date.now() });
  const cycleId = await ctx.db.insert("seoCollectionCycles", {
    companyId, trigger: "SCHEDULE", status: "SENDING", plannedCount: 0, reusedCount: 0, sentCount: 0, readyCount: 0, failedCount: 0, totalCostUsd: 0, startedAt: Date.now(),
  });
  const question = async (prompt: string) => await ctx.db.insert("websiteQuestions", { websiteId, companyWebsiteId: holdId, prompt, engines: ["chatgpt", "claude", "perplexity"], isActive: true, createdAt: Date.now() });
  return { companyId, websiteId, cycle: (await ctx.db.get(cycleId))!, question };
}

/** A request and its plan line, as the collection plans a tracked question's answer or a first check. */
async function line(
  ctx: MutationCtx,
  cycle: Doc<"seoCollectionCycles">,
  websiteId: Id<"websites">,
  request: { operationId: string; family: string; question?: Id<"websiteQuestions">; buyerQuestion?: string },
) {
  const pullId = await ctx.db.insert("seoDataPulls", {
    operationId: request.operationId, family: request.family, mode: "LIVE", companyId: cycle.companyId, cycleId: cycle._id,
    taskArgsJson: "{}", status: "PENDING", tag: `tag-${Math.random()}`, attempts: 0, costUsd: 0, sandbox: false, submittedAt: Date.now(),
  });
  const lineId = await ctx.db.insert("seoCycleLines", {
    cycleId: cycle._id, companyId: cycle.companyId, websiteId, operationId: request.operationId, pullId, reused: false,
    creditKind: "questionChecks", ...(request.question ? { question: request.question } : {}),
    ...(request.buyerQuestion ? { buyerQuestion: request.buyerQuestion } : {}), createdAt: Date.now(),
  });
  await creditCycleLine(ctx, cycle, websiteId, pullId, false, lineId, "questionChecks");
  return { pull: (await ctx.db.get(pullId))!, line: (await ctx.db.get(lineId))! };
}

const answer = { operationId: "ai_citation_claude", family: "AI Optimization" };

describe("a tracked question checked", () => {
  test("is its own price, in Generative Search, and its lines count nothing of their own", () => {
    expect(DEFAULT_CREDIT_PRICES.questionChecks).toEqual({ credits: 6, per: 1 });
    expect(sectionOfWork("questionChecks")).toBe("generativeSearch");
    expect(creditKindOfLine({ creditKind: "questionChecks" }, "SERP")).toBe("questionChecks");
    expect(creditKindOfLine({}, "AI Optimization")).toBe("aiAnswers");
    expect([creditUnitsOfRequest("questionChecks", "{}"), creditUnitsUpFront("questionChecks", "{}"), creditUnitsOfAnswer("questionChecks", "{}", 85)]).toEqual([0, 0, 0]);
  });

  test("is charged once a question with its first checks, and a question none of whose answers came back is given back", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (raw) => {
      const ctx = asCtx(raw);
      const { companyId, websiteId, cycle, question } = await seed(ctx);
      const matt = await question("Best matt black door handles for a Victorian house");
      const kitchen = await question("Who sells brass kitchen handles near me");

      // Three assistants for the first question, one of them failing, and a first check of a search they ran.
      const [claude, chatgpt, perplexity] = [
        await line(ctx, cycle, websiteId, { ...answer, question: matt }),
        await line(ctx, cycle, websiteId, { operationId: "ai_app_chatgpt", family: "AI Optimization", question: matt }),
        await line(ctx, cycle, websiteId, { operationId: "ai_citation_perplexity", family: "AI Optimization", question: matt }),
      ];
      await creditQuestionChecked(ctx, cycle, websiteId);
      const firstCheck = await line(ctx, cycle, websiteId, { operationId: "serp_google_organic", family: "SERP" });
      // Two for the second, both failing.
      const lost = [await line(ctx, cycle, websiteId, { ...answer, question: kitchen }), await line(ctx, cycle, websiteId, { operationId: "ai_app_chatgpt", family: "AI Optimization", question: kitchen })];
      await creditQuestionChecked(ctx, cycle, websiteId);

      // Each request is saved as it stands before its charge is settled, as the queue does (`settleSend`).
      const settle = async (pull: Doc<"seoDataPulls">, status: "READY" | "FAILED", costUsd: number) => {
        await ctx.db.patch(pull._id, { status, costUsd, completedAt: Date.now() });
        await creditPullSettled(ctx, pull, status, costUsd);
      };
      await settle(claude.pull, "READY", 0.0193);
      await settle(chatgpt.pull, "FAILED", 0);
      await settle(perplexity.pull, "READY", 0.0059);
      await settle(firstCheck.pull, "READY", 0.0073);
      for (const { pull } of lost) await settle(pull, "FAILED", 0);
      await creditCycleFinished(ctx, cycle._id);

      const charges = (await ctx.db.query("creditCharges").withIndex("by_company_at", (q) => q.eq("companyId", companyId)).collect()).filter((row) => row.entry === "charge");
      expect(charges).toEqual([expect.objectContaining({
        kind: "questionChecks", section: "generativeSearch", state: "charged", how: "scheduled", websiteId,
        units: 1, lines: 6, failedUnits: 1, creditsOut: 6, price: { credits: 6, per: 1 },
      })]);
      expect(charges[0].realCostUsd).toBeCloseTo(0.0325, 6);
    });
  });

  // Buyer questions are charged as tracked ones (generative-search-buyer-questions-plan-2026-12-04.md, B2).
  test("a buyer question is charged as a tracked one, and given back when none of its answers comes back", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (raw) => {
      const ctx = asCtx(raw);
      const { companyId, websiteId, cycle } = await seed(ctx);
      const ventures = "Which venture studio in London helps new founders build a product?";
      const brief = "How do I write a brief for a new app?";
      const answered = [await line(ctx, cycle, websiteId, { ...answer, buyerQuestion: ventures }), await line(ctx, cycle, websiteId, { operationId: "ai_app_gemini", family: "AI Optimization", buyerQuestion: ventures })];
      await creditQuestionChecked(ctx, cycle, websiteId);
      const lost = [await line(ctx, cycle, websiteId, { ...answer, buyerQuestion: brief }), await line(ctx, cycle, websiteId, { operationId: "ai_app_gemini", family: "AI Optimization", buyerQuestion: brief })];
      await creditQuestionChecked(ctx, cycle, websiteId);

      const settle = async (pull: Doc<"seoDataPulls">, status: "READY" | "FAILED", costUsd: number) => {
        await ctx.db.patch(pull._id, { status, costUsd, completedAt: Date.now() });
        await creditPullSettled(ctx, pull, status, costUsd);
      };
      await settle(answered[0].pull, "READY", 0.0193);
      await settle(answered[1].pull, "FAILED", 0);
      for (const { pull } of lost) await settle(pull, "FAILED", 0);
      await creditCycleFinished(ctx, cycle._id);

      const charges = (await ctx.db.query("creditCharges").withIndex("by_company_at", (q) => q.eq("companyId", companyId)).collect()).filter((row) => row.entry === "charge");
      expect(charges).toEqual([expect.objectContaining({ kind: "questionChecks", section: "generativeSearch", units: 1, failedUnits: 1, creditsOut: 6 })]);
    });
  });

  test("a question whose every line is dropped when a run is closed by hand isn't charged", async () => {
    const t = convexTest(schema, modules);
    await t.run(async (raw) => {
      const ctx = asCtx(raw);
      const { companyId, websiteId, cycle, question } = await seed(ctx);
      const matt = await question("Best matt black door handles for a Victorian house");
      const lines = [await line(ctx, cycle, websiteId, { ...answer, question: matt }), await line(ctx, cycle, websiteId, { operationId: "ai_app_chatgpt", family: "AI Optimization", question: matt })];
      await creditQuestionChecked(ctx, cycle, websiteId);
      // Dropped one at a time, as closing a run by hand drops and deletes each.
      for (const { line: dropped, pull } of lines) {
        await creditCycleLineDropped(ctx, dropped, pull._id);
        await ctx.db.delete(dropped._id);
      }
      await creditCycleFinished(ctx, cycle._id);

      const charges = await ctx.db.query("creditCharges").withIndex("by_company_at", (q) => q.eq("companyId", companyId)).collect();
      expect(charges).toEqual([expect.objectContaining({ kind: "questionChecks", state: "void", units: 0, creditsOut: 0 })]);
    });
  });
});
