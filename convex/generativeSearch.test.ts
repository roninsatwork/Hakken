import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "./_generated/api";
import schema from "./schema";
import type { Id } from "./_generated/dataModel";
import { useFixedDay } from "@/src/test/realTime";
import { answerPlace, type AiEngine } from "./seoAiEngines";

// Generative Search's reads (docs/plans/active/generative-search-mentions-plan-2026-11-24.md, G3): every figure from
// the answers saved to the company's own list, and nothing from another company's.

const harness = () => convexTest(schema, import.meta.glob("./**/*.*s"));
type Harness = ReturnType<typeof harness>;
const UK = 2826;
const FIRST = "2026-09-10";
const SECOND = "2026-09-23";
const SURREY = "best web designers in surrey";
const LEEDS = "web design agency leeds";
const THEIRS = "best handles shop in york";

beforeEach(() => useFixedDay());
afterEach(() => vi.useRealTimers());

async function company(t: Harness, name: string) {
  return await t.run(async (ctx) => await ctx.db.insert("companies", { name, createdAt: Date.now() }));
}

async function member(t: Harness, companyId: Id<"companies">) {
  const userId = await t.run(async (ctx) =>
    await ctx.db.insert("users", { name: "Member", email: `m-${Math.random()}@test.com`, role: "ADMIN" as const, companyId, createdAt: Date.now() }));
  return t.withIdentity({ subject: userId });
}

async function hold(t: Harness, companyId: Id<"companies">, host: string, relationship: "OWNED" | "TRACKED", againstWebsiteId?: Id<"websites">) {
  return await t.run(async (ctx) => {
    const existing = await ctx.db.query("websites").withIndex("by_host", (q) => q.eq("host", host)).unique();
    const websiteId = existing?._id ?? await ctx.db.insert("websites", { host, displayHost: host, firstSeenAt: Date.now() });
    const holdId = await ctx.db.insert("companyWebsites", {
      companyId, websiteId, relationship, createdAt: Date.now(),
      ...(againstWebsiteId ? { againstWebsiteId } : {}),
      ...(relationship === "OWNED" ? { locationCode: UK } : {}),
    });
    return { websiteId, holdId };
  });
}

async function pull(t: Harness, websiteId: Id<"websites">) {
  return await t.run(async (ctx) => await ctx.db.insert("seoDataPulls", {
    operationId: "ai_llm_responses", family: "AI Optimization", mode: "LIVE", websiteId, taskArgsJson: "{}",
    status: "READY", tag: `t-${Math.random()}`, attempts: 0, costUsd: 0.01, sandbox: false, submittedAt: Date.now(),
  } as never));
}

async function answer(t: Harness, asker: Id<"websites">, prompt: string, engine: string, day: string, named: Id<"websites">[]) {
  const pullId = await pull(t, asker);
  await t.run(async (ctx) => await ctx.db.insert("aiAnswers", {
    // Each assistant answers from its own place, as the collection asks it (`answerPlace`).
    prompt, engine, locationCode: answerPlace(engine as AiEngine, UK), day, pullId, named, recommended: [], warnedAgainst: [], createdAt: Date.now(),
  } as never));
}

/** Morehandles and two rivals, asked two questions by two assistants on two days, and another company beside them. */
async function setUp(t: Harness) {
  const shop = await company(t, "Period House Group");
  const other = await company(t, "Someone Else");
  const own = await hold(t, shop, "morehandles.co.uk", "OWNED");
  const ironmonger = await hold(t, shop, "ironmongerydirect.co.uk", "TRACKED", own.websiteId);
  const handles = await hold(t, shop, "handles4u.co.uk", "TRACKED", own.websiteId);
  const theirs = await hold(t, other, "otherhandles.co.uk", "OWNED");
  await t.run(async (ctx) => {
    for (const prompt of [SURREY, LEEDS]) {
      await ctx.db.insert("websiteQuestions", {
        websiteId: own.websiteId, companyWebsiteId: own.holdId, prompt, engines: ["chatgpt", "perplexity"], isActive: true, createdAt: Date.now(),
      } as never);
    }
    await ctx.db.insert("websiteQuestions", {
      websiteId: theirs.websiteId, companyWebsiteId: theirs.holdId, prompt: THEIRS, engines: ["chatgpt"], isActive: true, createdAt: Date.now(),
    } as never);
  });
  // The first check: ChatGPT names morehandles on Surrey, Perplexity names the ironmonger on both.
  await answer(t, own.websiteId, SURREY, "chatgpt", FIRST, [own.websiteId]);
  await answer(t, own.websiteId, SURREY, "perplexity", FIRST, [ironmonger.websiteId]);
  await answer(t, own.websiteId, LEEDS, "chatgpt", FIRST, []);
  await answer(t, own.websiteId, LEEDS, "perplexity", FIRST, [ironmonger.websiteId]);
  // The second, the newest: both name morehandles on Surrey, and only rivals are named on Leeds.
  await answer(t, own.websiteId, SURREY, "chatgpt", SECOND, [own.websiteId, handles.websiteId]);
  await answer(t, own.websiteId, SURREY, "perplexity", SECOND, [own.websiteId]);
  await answer(t, own.websiteId, LEEDS, "chatgpt", SECOND, [handles.websiteId]);
  await answer(t, own.websiteId, LEEDS, "perplexity", SECOND, [ironmonger.websiteId, handles.websiteId]);
  // Another company's answer to its own question names the ironmonger: never Period House Group's to count.
  await answer(t, theirs.websiteId, THEIRS, "chatgpt", SECOND, [ironmonger.websiteId]);

  for (const asker of [own.websiteId, theirs.websiteId]) {
    await t.action(internal.siteListAiDays.syncWindow, { websiteId: asker, locationCode: UK, fromDay: "2026-09-01", toDay: SECOND });
  }
  for (const list of [own, theirs]) await t.action(internal.siteListAi.recountList, { holdId: list.holdId });
  return { shop, other, own, ironmonger, handles, theirs };
}

describe("Generative Search", () => {
  test("lists the company's own websites with their newest answers added up", async () => {
    const t = harness();
    const { shop, own } = await setUp(t);
    const sites = await (await member(t, shop)).query(api.generativeSearch.listGenerativeSites, {});
    expect(sites).toEqual([expect.objectContaining({ siteId: own.holdId, host: "morehandles.co.uk", questions: 2, namedYou: 2, onlyRivals: 1 })]);
  });

  test("gives each question once, with how many assistants named you and the rivals they named", async () => {
    const t = harness();
    const { shop, own, ironmonger, handles } = await setUp(t);
    const mentions = await (await member(t, shop)).query(api.generativeSearch.generativeMentions, { siteId: own.holdId });
    expect(mentions.engines).toEqual(["chatgpt", "perplexity"]);
    expect(mentions.waiting).toEqual([]);
    expect(mentions.newestDay).toBe(SECOND);
    expect(mentions.websites.map((entry) => [entry.host, entry.isYou])).toEqual([
      ["morehandles.co.uk", true], ["handles4u.co.uk", false], ["ironmongerydirect.co.uk", false],
    ].sort((left, right) => Number(right[1]) - Number(left[1])));
    const byPrompt = new Map(mentions.rows.map((row) => [row.prompt, row]));
    expect(byPrompt.get(SURREY)).toEqual({ prompt: SURREY, you: 2, rivals: [{ websiteId: handles.websiteId, count: 1 }] });
    expect(byPrompt.get(LEEDS)?.you).toBe(0);
    expect(byPrompt.get(LEEDS)?.rivals).toEqual(expect.arrayContaining([
      { websiteId: handles.websiteId, count: 2 },
      { websiteId: ironmonger.websiteId, count: 1 },
    ]));
  });

  test("draws a line for you and each rival asked for, from the assistants asked for", async () => {
    const t = harness();
    const { shop, own, ironmonger } = await setUp(t);
    const asShop = await member(t, shop);
    const lines = await asShop.query(api.generativeSearch.generativeMentionsSeries, {
      siteId: own.holdId, from: "2026-09-01", to: SECOND, step: "day",
      websites: [own.websiteId, ironmonger.websiteId], engines: ["chatgpt", "perplexity"], prompts: [],
    });
    const points = new Map(lines.map((line) => [line.websiteId, line.points.map((point) => [point.day, point.named])]));
    // Every question: morehandles named once then twice; the ironmonger twice then once. Another company's answer is left out.
    expect(points.get(own.websiteId)).toEqual([[FIRST, 1], [SECOND, 2]]);
    expect(points.get(ironmonger.websiteId)).toEqual([[FIRST, 2], [SECOND, 1]]);

    const oneAssistant = await asShop.query(api.generativeSearch.generativeMentionsSeries, {
      siteId: own.holdId, from: "2026-09-01", to: SECOND, step: "day",
      websites: [own.websiteId], engines: ["perplexity"], prompts: [],
    });
    expect(oneAssistant[0].points.map((point) => point.named)).toEqual([0, 1]);
  });

  test("counts only the ticked questions' answers when some are ticked", async () => {
    const t = harness();
    const { shop, own, ironmonger } = await setUp(t);
    const lines = await (await member(t, shop)).query(api.generativeSearch.generativeMentionsSeries, {
      siteId: own.holdId, from: "2026-09-01", to: SECOND, step: "day",
      websites: [own.websiteId, ironmonger.websiteId], engines: ["chatgpt", "perplexity"], prompts: [LEEDS],
    });
    const points = new Map(lines.map((line) => [line.websiteId, line.points.map((point) => [point.day, point.named])]));
    expect(points.get(own.websiteId)).toEqual([[FIRST, 0], [SECOND, 0]]);
    expect(points.get(ironmonger.websiteId)).toEqual([[FIRST, 1], [SECOND, 1]]);
  });

  test("adds a check's days up into weeks and months", async () => {
    const t = harness();
    const { shop, own } = await setUp(t);
    const lines = await (await member(t, shop)).query(api.generativeSearch.generativeMentionsSeries, {
      siteId: own.holdId, from: "2026-09-01", to: SECOND, step: "month",
      websites: [own.websiteId], engines: ["chatgpt", "perplexity"], prompts: [],
    });
    expect(lines[0].points).toEqual([{ day: "2026-09-01", lastDay: SECOND, named: 3 }]);
  });

  test("never reads another company's website, and draws no website outside the group", async () => {
    const t = harness();
    const { shop, other, own, theirs } = await setUp(t);
    await expect((await member(t, other)).query(api.generativeSearch.generativeMentions, { siteId: own.holdId })).rejects.toThrow();
    const lines = await (await member(t, shop)).query(api.generativeSearch.generativeMentionsSeries, {
      siteId: own.holdId, from: "2026-09-01", to: SECOND, step: "day",
      websites: [theirs.websiteId], engines: ["chatgpt"], prompts: [],
    });
    expect(lines).toEqual([]);
  });

  test("counts at most ten ticked questions at once", async () => {
    const t = harness();
    const { shop, own } = await setUp(t);
    await expect((await member(t, shop)).query(api.generativeSearch.generativeMentionsSeries, {
      siteId: own.holdId, from: "2026-09-01", to: SECOND, step: "day",
      websites: [own.websiteId], engines: ["chatgpt"], prompts: Array.from({ length: 11 }, (_, at) => `question ${at}`),
    })).rejects.toThrow(/Up to 10 questions/);
  });

  // Share of voice (generative-search-share-of-voice-plan-2026-11-24.md, S3): each website's count from each assistant at
  // each check, from the list's day rows, for the page to work its shares out of.
  test("gives Share of voice each website's count from each assistant at each check", async () => {
    const t = harness();
    const { shop, own, ironmonger, handles } = await setUp(t);
    const share = await (await member(t, shop)).query(api.generativeSearch.generativeShare, { siteId: own.holdId, from: "2026-09-01", to: SECOND, step: "day" });
    expect(share.engines).toEqual(["chatgpt", "perplexity"]);
    expect(share.asked).toEqual([4, 4]);
    expect(share.steps).toEqual([{ day: FIRST, lastDay: FIRST }, { day: SECOND, lastDay: SECOND }]);
    const named = new Map(share.lines.map((line) => [line.websiteId, line.named]));
    // [check][assistant]: ChatGPT then Perplexity. Another company's answer naming the ironmonger is left out.
    expect(named.get(own.websiteId)).toEqual([[1, 0], [1, 1]]);
    expect(named.get(ironmonger.websiteId)).toEqual([[0, 2], [0, 1]]);
    expect(named.get(handles.websiteId)).toEqual([[0, 0], [2, 1]]);
    expect(share.websites.find((entry) => entry.isYou)?.host).toBe("morehandles.co.uk");
  });

  test("adds Share of voice's checks up into months, and closes it to another company", async () => {
    const t = harness();
    const { shop, other, own } = await setUp(t);
    const share = await (await member(t, shop)).query(api.generativeSearch.generativeShare, { siteId: own.holdId, from: "2026-09-01", to: SECOND, step: "month" });
    expect(share.steps).toEqual([{ day: "2026-09-01", lastDay: SECOND }]);
    expect(share.lines.find((line) => line.websiteId === own.websiteId)?.named).toEqual([[2, 1]]);
    await expect((await member(t, other)).query(api.generativeSearch.generativeShare, { siteId: own.holdId, from: "2026-09-01", to: SECOND, step: "day" })).rejects.toThrow();
  });

  test("gives a question's every answer, newest first, with whether it named you and which rivals", async () => {
    const t = harness();
    const { shop, own, ironmonger, handles } = await setUp(t);
    const question = await (await member(t, shop)).query(api.generativeSearch.generativeQuestion, { siteId: own.holdId, prompt: LEEDS });
    expect(question?.engines).toEqual(["chatgpt", "perplexity"]);
    expect(question?.waiting).toEqual([]);
    expect(question?.cut).toBe(false);
    expect(question?.answers.map((answer) => [answer.day, answer.engine, answer.you, [...answer.rivals].sort()])).toEqual([
      [SECOND, "chatgpt", false, [handles.websiteId]],
      [SECOND, "perplexity", false, [ironmonger.websiteId, handles.websiteId].sort()],
      [FIRST, "chatgpt", false, []],
      [FIRST, "perplexity", false, [ironmonger.websiteId]],
    ]);
  });

  test("opens one answer with its words and the other businesses it named", async () => {
    const t = harness();
    const { shop, own } = await setUp(t);
    const asShop = await member(t, shop);
    const question = await asShop.query(api.generativeSearch.generativeQuestion, { siteId: own.holdId, prompt: SURREY });
    const newest = question!.answers.find((answer) => answer.engine === "chatgpt" && answer.day === SECOND)!;
    const text = "Try **morehandles.co.uk**, **Handles4U** or **Screwfix**.";
    await t.run(async (ctx) => {
      const place = answerPlace("chatgpt", UK);
      const textId = await ctx.db.insert("aiAnswerTexts", { pullId: newest.pullId, prompt: SURREY, engine: "chatgpt", locationCode: place, day: SECOND, text, sources: [], createdAt: Date.now() });
      await ctx.db.insert("aiAnswerIndex", { textId, pullId: newest.pullId, prompt: SURREY, engine: "chatgpt", locationCode: place, day: SECOND });
      await ctx.db.insert("aiAnswerExtras", { pullId: newest.pullId, prompt: SURREY, engine: "chatgpt", locationCode: place, day: SECOND, businesses: [{ name: "Toolstation" }], read: [], searches: [] });
    });
    expect(await asShop.query(api.generativeSearch.generativeAnswer, { siteId: own.holdId, prompt: SURREY, pullId: newest.pullId }))
      .toEqual({ text, others: ["Screwfix", "Toolstation"], stance: "NAMED", linked: [], app: { read: [], cards: ["Toolstation"] } });
    // An answer whose words are no longer kept still opens, with no words.
    const older = question!.answers.find((answer) => answer.day === FIRST)!;
    expect(await asShop.query(api.generativeSearch.generativeAnswer, { siteId: own.holdId, prompt: SURREY, pullId: older.pullId })).toEqual({ text: null, others: [], stance: "NAMED", linked: [], app: null });
    // An answer to another question can't be opened through this one.
    const leeds = (await asShop.query(api.generativeSearch.generativeQuestion, { siteId: own.holdId, prompt: LEEDS }))!.answers[0];
    expect(await asShop.query(api.generativeSearch.generativeAnswer, { siteId: own.holdId, prompt: SURREY, pullId: leeds.pullId })).toBeNull();
  });

  test("never opens another company's question or answer", async () => {
    const t = harness();
    const { shop, other, own, theirs } = await setUp(t);
    const asShop = await member(t, shop);
    expect(await asShop.query(api.generativeSearch.generativeQuestion, { siteId: own.holdId, prompt: THEIRS })).toBeNull();
    const mine = (await asShop.query(api.generativeSearch.generativeQuestion, { siteId: own.holdId, prompt: SURREY }))!.answers[0];
    await expect((await member(t, other)).query(api.generativeSearch.generativeQuestion, { siteId: own.holdId, prompt: SURREY })).rejects.toThrow();
    await expect((await member(t, other)).query(api.generativeSearch.generativeAnswer, { siteId: own.holdId, prompt: SURREY, pullId: mine.pullId })).rejects.toThrow();
    const asOther = await member(t, other);
    expect(await asOther.query(api.generativeSearch.generativeAnswer, { siteId: theirs.holdId, prompt: THEIRS, pullId: mine.pullId })).toBeNull();
  });

  test("is closed to a company that switched Generative Search off", async () => {
    const t = harness();
    const { shop, own } = await setUp(t);
    await t.run(async (ctx) => await ctx.db.insert("featureSwitches", { companyId: shop, featuresOff: ["generativeSearch"], updatedAt: Date.now() }));
    await expect((await member(t, shop)).query(api.generativeSearch.generativeMentions, { siteId: own.holdId })).rejects.toThrow(/switched off/);
  });
});
