import { convexTest } from "convex-test";
import { getFunctionName, type FunctionReference } from "convex/server";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { ActionCtx } from "./_generated/server";
import schema from "./schema";
import { answerPlace, type AiEngine } from "./seoAiEngines";
import { gatherMarket } from "./seoReportGatherMarket";
import { reportDates, reportWeeks, type GatherInput } from "./utils/seoReportShape";
import { useFixedDay } from "@/src/test/realTime";

/**
 * The SEO Report's AI answers (insights-seo-report-plan-2026-12-07.md, R16), read as Generative Search reads them: the
 * newest check's answers against the one before, and each question's answers before the newest check, looked up by the
 * question's words. Ronins' website, asked two questions by two assistants on two checks.
 */

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const EARLIER = "2026-08-20";
const FIRST = "2026-09-10";
const SECOND = "2026-09-23";
const SURREY = "best web designers in surrey";
const LEEDS = "web design agency leeds";
const ADDED = "seo agency near me";

beforeEach(() => useFixedDay());
afterEach(() => vi.useRealTimers());

async function hold(t: Harness, companyId: Id<"companies">, host: string, relationship: "OWNED" | "TRACKED", againstWebsiteId?: Id<"websites">) {
  return await t.run(async (ctx) => {
    const websiteId = await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: Date.now() });
    const holdId = await ctx.db.insert("companyWebsites", {
      companyId, websiteId, relationship, createdAt: Date.now(),
      ...(againstWebsiteId ? { againstWebsiteId } : {}),
      ...(relationship === "OWNED" ? { locationCode: UK } : {}),
    });
    return { websiteId, holdId };
  });
}

async function answer(t: Harness, asker: Id<"websites">, prompt: string, engine: AiEngine, day: string, named: Id<"websites">[]) {
  await t.run(async (ctx) => {
    const pullId = await ctx.db.insert("seoDataPulls", {
      operationId: "ai_llm_responses", family: "AI Optimization", mode: "LIVE", websiteId: asker, taskArgsJson: "{}",
      status: "READY", tag: `t-${Math.random()}`, attempts: 0, costUsd: 0.01, sandbox: false, submittedAt: Date.now(),
    } as never);
    await ctx.db.insert("aiAnswers", {
      prompt, engine, locationCode: answerPlace(engine, UK), day, pullId, named, recommended: [], warnedAgainst: [], createdAt: Date.now(),
    } as never);
  });
}

async function question(t: Harness, own: { websiteId: Id<"websites">; holdId: Id<"companyWebsites"> }, prompt: string) {
  await t.run(async (ctx) => await ctx.db.insert("websiteQuestions", {
    websiteId: own.websiteId, companyWebsiteId: own.holdId, prompt, engines: ["chatgpt", "perplexity"], isActive: true, createdAt: Date.now(),
  } as never));
}

/** The list's check days and counts, built as the collection builds them. */
async function filed(t: Harness, own: { websiteId: Id<"websites">; holdId: Id<"companyWebsites"> }) {
  await t.action(internal.siteListAiDays.syncWindow, { websiteId: own.websiteId, locationCode: UK, fromDay: "2026-08-01", toDay: SECOND });
  await t.action(internal.siteListAi.recountList, { holdId: own.holdId });
}

/**
 * Ronins, and a rival. ChatGPT named Ronins on Surrey at both checks and Perplexity at the newest; Leeds named only the
 * rival. An older answer, before the first check, named nobody.
 */
async function setUp(t: Harness, { extra }: { extra?: (own: { websiteId: Id<"websites">; holdId: Id<"companyWebsites"> }, rival: Id<"websites">) => Promise<void> } = {}) {
  const companyId = await t.run(async (ctx) => await ctx.db.insert("companies", { name: "Ronins", createdAt: Date.now() }));
  const otherId = await t.run(async (ctx) => await ctx.db.insert("companies", { name: "Someone Else", createdAt: Date.now() }));
  const own = await hold(t, companyId, "ronins.co.uk", "OWNED");
  const rival = await hold(t, companyId, "rival.co.uk", "TRACKED", own.websiteId);
  for (const prompt of [SURREY, LEEDS]) await question(t, own, prompt);
  await answer(t, own.websiteId, SURREY, "chatgpt", EARLIER, []);
  await answer(t, own.websiteId, SURREY, "chatgpt", FIRST, [own.websiteId]);
  await answer(t, own.websiteId, SURREY, "perplexity", FIRST, [rival.websiteId]);
  await answer(t, own.websiteId, LEEDS, "chatgpt", FIRST, [rival.websiteId]);
  await answer(t, own.websiteId, LEEDS, "perplexity", FIRST, []);
  await answer(t, own.websiteId, SURREY, "chatgpt", SECOND, [own.websiteId]);
  await answer(t, own.websiteId, SURREY, "perplexity", SECOND, [own.websiteId, rival.websiteId]);
  await answer(t, own.websiteId, LEEDS, "chatgpt", SECOND, [rival.websiteId]);
  await answer(t, own.websiteId, LEEDS, "perplexity", SECOND, []);
  await extra?.(own, rival.websiteId);
  await filed(t, own);
  return { companyId, otherId, own, rival };
}

/** An action's reads, answered by the test database. */
const actionCtx = (t: Harness) => ({
  runQuery: async (ref: FunctionReference<"query", "internal">, args: Record<string, unknown>) => {
    calls.push(getFunctionName(ref));
    return await t.query(ref, args);
  },
}) as unknown as ActionCtx;
let calls: string[] = [];

function inputFor(companyId: Id<"companies">, own: { websiteId: Id<"websites">; holdId: Id<"companyWebsites"> }): GatherInput {
  const dates = reportDates("2026-09-28");
  return { companyId, companyWebsiteId: own.holdId, websiteId: own.websiteId, host: "ronins.co.uk", dates, weeks: reportWeeks(dates.to) };
}

const rowsOf = (slice: Awaited<ReturnType<typeof gatherMarket>>) =>
  Object.fromEntries(slice.rows.flatMap((row) => (row.part === "questions" ? [[row.question, [row.named, row.asked, row.namedBefore, row.askedBefore]]] : [])));

beforeEach(() => {
  calls = [];
});

describe("the SEO Report's AI answers", () => {
  test("the newest check against the one before, and each question's newest answers before the newest check", async () => {
    const t = harness();
    const { companyId, own } = await setUp(t);
    const slice = await gatherMarket(actionCtx(t), inputFor(companyId, own));
    expect(slice.aiSearches).toBe(true);
    // Answers that named Ronins: 2 at the newest check (Surrey, both), 1 at the one before (Surrey, ChatGPT).
    expect(slice.namedInAi).toEqual({ now: 2, before: 1 });
    // The last 3 checks, oldest first.
    expect(slice.aiAnswers.checks.map((check) => check.day)).toEqual([EARLIER, FIRST, SECOND]);
    expect(slice.aiAnswers.questions).toBe(2);
    // Questions, not answers: Surrey was named, at both checks.
    expect(slice.aiAnswers.named).toEqual({ now: 1, before: 1 });
    // Two assistants answered both questions, each time.
    expect(slice.aiAnswers.answers).toEqual({ now: 4, before: 4 });
    expect(slice.aiAnswers.checks.at(-1)?.engines.reduce((sum, entry) => sum + (entry.asked ?? 0), 0)).toBe(4);
    // Surrey before: ChatGPT's answer of 10 September, never its older one of 20 August, nor the newest check's own.
    expect(rowsOf(slice)).toEqual({ [SURREY]: [2, 2, 1, 2], [LEEDS]: [0, 2, 0, 2] });
  });

  test("a question added since the check before has no Before, and isn't counted in the questions' Before", async () => {
    const t = harness();
    const { companyId, own } = await setUp(t, {
      extra: async (own) => {
        await question(t, own, ADDED);
        await answer(t, own.websiteId, ADDED, "chatgpt", SECOND, [own.websiteId]);
        await answer(t, own.websiteId, ADDED, "perplexity", SECOND, [own.websiteId]);
      },
    });
    const slice = await gatherMarket(actionCtx(t), inputFor(companyId, own));
    expect(rowsOf(slice)[ADDED]).toEqual([2, 2, null, null]);
    // Surrey and the new one named now; only Surrey and Leeds had answers before, and Surrey was named then.
    expect(slice.aiAnswers.named).toEqual({ now: 2, before: 1 });
    // So the rise isn't set against the check before: the new question adds two answers now and none before.
    expect(slice.aiAnswers.answers).toEqual({ now: 6, before: 4 });
    // The answers box counts every answer at each check as Generative Search's "Named you" does: the new question's two
    // answers are in the newest check's 4 and, never asked before, not in the 1 before.
    expect(slice.namedInAi).toEqual({ now: 4, before: 1 });
  });

  test("looks a question's earlier answers up by its words, so another company's answers to the same words count too", async () => {
    const t = harness();
    const { companyId, own } = await setUp(t, {
      extra: async (own) => {
        // A third company's website asked Leeds on 1 September, and Perplexity named Ronins.
        const third = await t.run(async (ctx) => await ctx.db.insert("websites", { host: "third.co.uk", displayHost: "third.co.uk", firstSeenAt: Date.now() }));
        await answer(t, third, LEEDS, "perplexity", "2026-09-15", [own.websiteId]);
      },
    });
    const slice = await gatherMarket(actionCtx(t), inputFor(companyId, own));
    // Answers are bought once for everyone who asks the same words: the newest before the check is the shared one.
    expect(rowsOf(slice)[LEEDS]).toEqual([0, 2, 1, 2]);
    expect(slice.aiAnswers.named).toEqual({ now: 1, before: 2 });
  });

  test("a website that isn't the company's any more stops the part, and reads nothing", async () => {
    const t = harness();
    const { otherId, own } = await setUp(t);
    await expect(gatherMarket(actionCtx(t), inputFor(otherId, own))).rejects.toThrow("The website isn't the company's any more.");
    expect(calls).toEqual(["seoReportGatherMarket:marketInternal"]);
    expect(await t.query(internal.seoReportGatherMarket.questionsBeforeInternal, { companyId: otherId, holdId: own.holdId, prompts: [{ prompt: SURREY, engines: ["chatgpt"] }], before: SECOND })).toEqual([]);
  });
});
